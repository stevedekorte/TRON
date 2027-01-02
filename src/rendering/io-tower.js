// Draws the I/O tower in the middle of Clu's maze (src/simulation/io-tower.js): the model fitted to the
// film, in the colors of the maze's own walls. Its beam is plain red; as Clu comes near to talk with
// Alan-1, light comes down it.
import * as T from 'three';
import modelUrl from '../../assets/runtime/models/io_tower.glb?url';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {IO_TOWER,MAZE_TOWER,beamPoint} from '../levels/io-tower.js';
import {createIoTower} from '../simulation/io-tower.js';
import {WALL_FACE_TONE,WALL_ROOF_TONE,tintMazeWall,distantFog} from './world.js';
import {MAZE_WALL_EDGE_STYLE} from './maze-wall-pattern.js';
import {LineSegments2} from 'three/addons/lines/LineSegments2.js';
import {LineSegmentsGeometry} from 'three/addons/lines/LineSegmentsGeometry.js';
import {LineMaterial} from 'three/addons/lines/LineMaterial.js';
const PULSE=Object.freeze({count:5,every:170,length:26,speed:210,wide:1.5,color:0xffb0a0,
 near:220,far:260,from:420});   // m, m/s; wide: times the beam; near, far: Clu's distance when they start and stop; from: the first one's height
const EDGE_DEGREES=25;
// Its corners are thin lines of blue light with a soft glow round them, as in the canyon shots (0:57:38).
// Both stay under the picture's bloom (bloom.js), which lit them in patches and turned the beam pink.
// The line is as bright as the edges of the maze's walls, the glow fainter still.
const OUTLINE=Object.freeze({pixels:1.3,color:MAZE_WALL_EDGE_STYLE.color,opacity:MAZE_WALL_EDGE_STYLE.opacity}),
 GLOW=Object.freeze({meters:7,color:0x2a4fd8,bright:.1,nearer:2.5});   // nearer: m towards the eye, so that the walls it lies on don't cut it
/** The glow: brightest on the line, dying away to its sides. Where pieces overlap the brighter one counts, so a curve has no beads. */
function glowMaterial(){
 const m=new LineMaterial({color:GLOW.color,linewidth:GLOW.meters,worldUnits:true,transparent:true,depthWrite:false,toneMapped:false,fog:false,
  blending:T.CustomBlending,blendEquation:T.MaxEquation,blendSrc:T.OneFactor,blendDst:T.OneFactor});
 m.onBeforeCompile=shader=>{
  shader.vertexShader=shader.vertexShader.replace('gl_Position = clip;',`gl_Position = clip;
   float nearW=max(.5,clip.w-${GLOW.nearer.toFixed(1)});
   gl_Position.z=(projectionMatrix[2][2]*-nearW+projectionMatrix[3][2])/nearW*clip.w;`);
  shader.fragmentShader=shader.fragmentShader.replace('float norm = len / linewidth;','float norm = len / linewidth; soft=max(0.,1.-2.*norm);')
   .replace('float alpha = opacity;','float alpha = opacity; float soft=1.;')
   .replace('gl_FragColor = vec4( diffuseColor.rgb, alpha );',`gl_FragColor = vec4( diffuseColor.rgb*soft*soft*${GLOW.bright.toFixed(2)}, 0. );`);
 };
 return m;
}
/** The maze's wall colors on a part of the tower: blue on top, near-black on its sides; its corners glow. */
function asMazeWall(mesh,turn,enclosure){
 const g=mesh.geometry=mesh.geometry.index?mesh.geometry.toNonIndexed():mesh.geometry.clone(),n=g.attributes.normal,color=new Float32Array(n.count*3),v=new T.Vector3();
 for(let i=0;i<n.count;i++){
  v.fromBufferAttribute(n,i).applyMatrix3(turn).normalize();
  const shade=1+v.x*.25+v.z*.12;
  color.set(v.y>.7?WALL_ROOF_TONE:WALL_FACE_TONE.map(c=>c*shade),i*3);
 }
 g.setAttribute('color',new T.BufferAttribute(color,3));
 mesh.material=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide,polygonOffset:true,polygonOffsetFactor:1,polygonOffsetUnits:1});
 mesh.material.onBeforeCompile=shader=>{distantFog(shader,120);tintMazeWall(shader,enclosure,'(modelMatrix*vec4(position,1.)).xyz');};
 const lines=new LineSegmentsGeometry().fromEdgesGeometry(new T.EdgesGeometry(g,EDGE_DEGREES));
 const line=new LineSegments2(lines,new LineMaterial({color:OUTLINE.color,linewidth:OUTLINE.pixels,transparent:true,opacity:OUTLINE.opacity,depthWrite:false,toneMapped:false,fog:false}));
 const glow=new LineSegments2(lines,glowMaterial());
 line.renderOrder=2;glow.renderOrder=1;mesh.add(glow,line);
}
export class IoTower{
 constructor(root=null){Object.assign(this,{root,pulses:[],since:null});}
 static async create(scene,world,canyonEnclosure={value:0}){
  const site=createIoTower(world);if(!site)return new IoTower();
  const {scene:model}=await new GLTFLoader().loadAsync(modelUrl),root=new T.Group(),tower=new IoTower(root),M=MAZE_TOWER.meters;
  const old=[];model.traverse(o=>{if(/Edges|Beam/.test(o.name))old.push(o);});for(const o of old)o.removeFromParent();
  model.scale.setScalar(M/IO_TOWER.meters);root.add(model);
  // Its beam, far up into the sky.
  const foot=new T.Vector3(...beamPoint(0)).multiplyScalar(M),up=new T.Vector3(...beamPoint(1)).multiplyScalar(M).sub(foot).normalize(),turn=new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),up);
  const rod=(radius,length,color)=>{const o=new T.Mesh(new T.CylinderGeometry(radius,radius,length,12,1,true).translate(0,length/2,0),new T.MeshBasicMaterial({color,fog:false}));o.quaternion.copy(turn);o.position.copy(foot);root.add(o);return o;};
  const r=IO_TOWER.beam.radius*M;rod(r,MAZE_TOWER.beamMeters,0xff2524);
  tower.pulses=Array.from({length:PULSE.count},()=>rod(r*PULSE.wide,PULSE.length,PULSE.color));
  Object.assign(tower,{foot,up});root.name='I/O tower';root.position.set(site.x,0,-site.s);root.rotation.y=site.yaw;
  root.updateMatrixWorld(true);const parts=[];model.traverse(o=>{if(o.isMesh)parts.push(o);});
  for(const part of parts)asMazeWall(part,new T.Matrix3().getNormalMatrix(part.matrixWorld),canyonEnclosure);
  scene.add(root);return tower;
 }
 update(run){
  if(!this.root)return;
  const t=run.ioTower,away=t&&t.heardAt==null&&run.playerVehicle!=='cycle'?Math.hypot(run.x-t.x,run.s-t.s):Infinity,span=PULSE.every*PULSE.count;
  if(away>PULSE.far||run.time<this.since)this.since=null;
  if(away<PULSE.near)this.since??=run.time;
  this.pulses.forEach((p,i)=>{
   p.visible=this.since!=null;if(!p.visible)return;
   const d=PULSE.from+i*PULSE.every-(run.time-this.since)*PULSE.speed;
   p.position.copy(this.up).multiplyScalar(d<0?((d%span)+span)%span:d).add(this.foot);
  });
 }
}
