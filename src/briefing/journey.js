// The parts of Alan-1's message before the MCP, as moving line drawings: {scene, camera} at a moment.
import * as T from 'three';
import {LineSegments2} from 'three/addons/lines/LineSegments2.js';
import {LineSegmentsGeometry} from 'three/addons/lines/LineSegmentsGeometry.js';
import craftUrl from '../../assets/runtime/models/recognizer_canyon_look.glb?url';
import {loadCraft,poseCraft} from '../canyon/craft.js';
import {poseOpening,risen,OPENING} from '../canyon/opening.js';
import {FLIGHT} from '../canyon/flight.js';
import {SOLAR_SAILER_DEFAULTS as SAILER} from '../game/solar-sailer.js';
import {MESSAGE} from './message.js';
import {JOURNEY,towerLines,mazeLines,wayToWreck,towerInMaze,mouthLines,canyonLines,seaLines,sailerLines,peakLines,BEAM_HEIGHT} from './journey-lines.js';
export const SHOTS=Object.freeze({
 cut:.12,                                     // s: from a part to black, and out of it
 lens:Object.freeze({tower:.5,maze:.55,out:.55,canyon:.62,sea:.6,peaks:.62}),   // half the picture's width, seen from 1 away
 blue:0x235cce,                               // as the MCP's lines look where they lie together; one of them alone is darker
 heapSeed:7,chase:Object.freeze({back:50,up:12,speed:FLIGHT.maxSpeed,start:150}),     // m; the game's own speed, m/s
 sailing:SAILER.speedMetersPerSecond/SAILER.scale,   // the sailer's in the game, for its size here, m/s
 passing:Object.freeze({from:235,camera:[82,-16]})  // the sailer comes, goes by and leaves: m; the camera beside the beam and above it, m
});
const smooth=(t,a=0,b=1)=>T.MathUtils.smoothstep(t,a,b),J=MESSAGE.journey;
/** Which part shows at a moment, its own time, how long it lasts and how bright it is; null once the MCP has begun. */
export function partAt(seconds){
 if(seconds>=MESSAGE.picturesAt)return null;
 const starts=[['tower',J.tower],['maze',J.maze],['out',J.out],['canyon',J.canyon],['sea',J.sea],['peaks',J.peaks]],i=starts.findLastIndex(([,from])=>seconds>=from),[name,from]=starts[i],length=(starts[i+1]?.[1]??MESSAGE.picturesAt)-from,t=seconds-from;
 return {name,t,length,light:Math.min(1,name==='tower'?1:t/SHOTS.cut,(length-t)/SHOTS.cut)};
}
export class Journey{
 constructor(material,wreck=JOURNEY.wreck){
  this.site=wreck;
  this.camera=new T.PerspectiveCamera(50,1,1,90000);this.parts={};this.materials=[];
  const like=(color,fog=false,wide=1)=>{const m=material.clone();m.userData={wide};m.color.set(color);m.depthTest=true;m.fog=fog;this.materials.push(m);return m;};
  this.line=like(SHOTS.blue,true);this.bold=like(0x8fc0ff,false,3);
  this.guide=like(0x8fc0ff,false,2.5);this.guide.depthTest=false;   // the way shows through the walls, as on a map
  this.beam=like(SHOTS.blue);
  // What lies behind a wall or a block is hidden by it, without its being seen itself.
  this.hides=new T.MeshBasicMaterial({colorWrite:false,side:T.DoubleSide,polygonOffset:true,polygonOffsetFactor:2,polygonOffsetUnits:6});
 }
 /** `wreck`: where the Recognizer lies, {x, s} in the maze's own m. */
 static async create(material,wreck){const j=new Journey(material,wreck);await j.build();return j;}
 lines(positions,material){const o=new LineSegments2(new LineSegmentsGeometry().setPositions(positions),material);o.frustumCulled=false;o.userData.count=positions.length/6;return o;}
 solid(positions){const o=new T.Mesh(new T.BufferGeometry().setAttribute('position',new T.Float32BufferAttribute(positions,3)),this.hides);o.renderOrder=-1;o.frustumCulled=false;return o;}
 scene(name,fog,...objects){const s=new T.Scene();if(fog)s.fog=new T.Fog(0,...fog);s.add(...objects);this.parts[name]=s;}
 async build(){
  const craft=await loadCraft(craftUrl);
  // The Recognizer, block by block, in lines.
  const wire=()=>{
   const root=new T.Group(),parts=craft.parts.map(({part,centre,index})=>{
    const [body,edges]=part.children,own=new T.Group(),hide=new T.Mesh(body.geometry,this.hides);
    hide.renderOrder=-1;hide.frustumCulled=false;own.add(hide,this.lines([...edges.geometry.attributes.position.array],this.line));own.position.copy(centre);root.add(own);return {part:own,centre,index};
   });
   return {root,parts,legs:[]};
  };
  const tower=towerLines();this.along=tower.along;
  this.tower=this.lines(tower.tower,this.line);this.pulses=[0,1,2].map(()=>this.lines([0,0,0,0,1,0],this.bold));
  this.scene('tower',null,this.solid(tower.hides),this.tower,this.lines(tower.beam,this.beam),...this.pulses);
  const W=this.site,maze=mazeLines(W),way=wayToWreck(W),middle=towerInMaze();
  const walls=new T.ExtrudeGeometry(maze.outlines.map(p=>new T.Shape(p.map(({x,s})=>new T.Vector2(x,s)))),{depth:maze.height,bevelEnabled:false}).rotateX(-Math.PI/2);
  const hideWalls=new T.Mesh(walls,this.hides);hideWalls.renderOrder=-1;hideWalls.frustumCulled=false;
  this.walls=this.lines(maze.walls,this.line);
  this.way=this.lines(way.slice(1).flatMap((b,i)=>[way[i].x,1,-way[i].s,b.x,1,-b.s]),this.guide);
  this.wreck=wire();this.wreck.root.position.set(W.x,0,-W.s);
  this.ring=this.lines(Array.from({length:48},(_,i)=>[i,i+1].flatMap(k=>[Math.cos(k*Math.PI/24),0,Math.sin(k*Math.PI/24)])).flat(),this.line);this.ring.position.set(W.x,1,-W.s);
  this.scene('maze',[1600,5200],hideWalls,this.solid(middle.hides),this.lines(middle.tower,this.line),this.lines(middle.beam,this.beam),this.walls,this.way,this.ring,this.wreck.root);
  // Out over the walls to the canyon.
  const mouth=mouthLines(),M=this.mouth=mouth.at,into=this.lines(mouth.lines,this.line);into.position.set(M.x,0,-M.s);
  const hidden=new T.Mesh(walls,this.hides),again=new T.Group();hidden.renderOrder=-1;hidden.frustumCulled=false;again.add(hidden,this.lines(maze.walls,this.line));
  const legs=Array.from({length:61},(_,i)=>[W.x+(M.x-W.x)*i/60,80-45*i/60,-(W.s+(M.s-W.s)*smooth(i/60,0,.8))]);
  this.out=this.lines(legs.slice(1).flatMap((b,i)=>[...legs[i],...b]),this.bold);
  this.scene('out',[1600,5200],again,into,this.out);
  const c=canyonLines();this.path=new T.CatmullRomCurve3(c.middle.map(p=>new T.Vector3(p.x,0,-p.s)),false,'centripetal');this.pathLength=this.path.getLength();
  this.craft=wire();poseCraft(this.craft);
  this.scene('canyon',[140,800],this.solid(c.faces.flatMap(f=>{const a=[f.ax,f.y0,-f.as],b=[f.bx,f.y0,-f.bs],d=[f.ax,f.y1,-f.as],e=[f.bx,f.y1,-f.bs];return [...a,...b,...e,...a,...e,...d];})),this.lines(c.walls,this.line),this.craft.root);
  const sea=seaLines();this.sailer=this.lines(sailerLines(),this.line);
  this.scene('sea',[200,5200],this.lines(sea.sea,this.line),this.lines(sea.beam,this.beam),this.sailer);
  const peaks=peakLines(),h=BEAM_HEIGHT;this.flyer=this.lines(sailerLines(),this.line);
  const beam=this.lines([[-.45,0],[.45,0],[0,.45],[0,-.45]].flatMap(([x,y])=>[x,h+y,2500,x,h+y,-9000]),this.beam);
  this.scene('peaks',[260,1300],this.solid(peaks.hides),this.lines(peaks.lines,this.line),beam,this.flyer);
  for(const {part} of craft.parts){for(const o of part.children)o.material.dispose();part.children[1].geometry.dispose();}
 }
 draws(o,k){o.geometry.instanceCount=Math.max(0,Math.ceil(o.userData.count*Math.min(1,k)));o.visible=k>0;}
 look(x,y,z,ax,ay,az,near=1){const c=this.camera;c.near=near;c.position.set(x,y,z);c.up.set(0,1,0);c.lookAt(ax,ay,az);}
 towerShot(t,length){
  this.draws(this.tower,smooth(t,.1,1.5)*1.01);
  this.pulses.forEach((p,i)=>{   // the message, coming down the beam
   const k=((t-.5)/1.1+i/3)%1,y=3.2*(1-k)+.02,a=this.along(y),b=this.along(y+.5);p.visible=t>.5+.37*(2-i);
   p.position.set(...a);p.quaternion.setFromUnitVectors(UP,V.set(b[0]-a[0],b[1]-a[1],b[2]-a[2]).normalize());p.scale.setScalar(.22);
  });
  const k=t/length,a=.8-.45*k,r=5.4-.9*k;this.look(Math.sin(a)*r,1.5+.5*k,.5+Math.cos(a)*r,0,.95,.6,.5);
 }
 mazeShot(t,length){
  const W=this.site,[from,to]=J.joins.map(v=>v-J.maze),x=W.x,z=-W.s;
  this.draws(this.walls,smooth(t,-.8,.45)*1.01);this.draws(this.way,smooth(t,.2,1.5)*1.01);
  const joined=Math.max(0,Math.min(1,(t-from)/(to-from))),o=joined*(OPENING.first+14*OPENING.between+OPENING.flight),up=risen(o);
  poseOpening(this.wreck,o,SHOTS.heapSeed);this.wreck.root.position.y=joined?up.y*.8:0;this.wreck.root.rotation.y=up.turn;
  this.guide.opacity=1-smooth(t,from-.5,from);
  const beat=(t*1.1)%1;this.ring.visible=t>1&&t<from+.3;this.ring.scale.set(25+70*beat,1,25+70*beat);
  // Down from over the whole maze, then round the craft as it comes together.
  const down=smooth(t,.5,from+.15),far=(1-down)**1.5,turn=-.5+1.05*smooth(t,0,length),reach=62+1250*far,height=24+2150*far,mid=.716*far;   // that much nearer the maze's middle
  this.look(x+Math.sin(turn)*reach-x*mid,height,z+Math.cos(turn)*reach+20*far-z*mid,x-x*mid,8+7*joined-8*far,z-z*mid,2);
 }
 outShot(t,length){
  const W=this.site,M=this.mouth,k=smooth(t,.15,length);this.draws(this.out,smooth(t,-.1,length*.75)*1.01);
  // From over the wreck to before the canyon's mouth.
  const x=W.x+(M.x-W.x)*k,z=-(W.s+(M.s-W.s)*k),far=(1-k)**1.3;
  this.look(x+260+700*far,95+900*far,z,x-260-500*far,20,z,2);
 }
 canyonShot(t){
  const C=SHOTS.chase,at=d=>this.path.getPointAt(Math.max(0,Math.min(1,d/this.pathLength))),d=C.start+C.speed*t,p=at(d),q=at(d+12),b=at(d-C.back),y=17;
  const yaw=Math.atan2(p.x-q.x,p.z-q.z),n=at(d+45),m=at(d+33),turn=Math.atan2(m.x-n.x,m.z-n.z)-yaw,bank=Math.atan2(Math.sin(turn),Math.cos(turn));
  this.craft.root.position.set(p.x,y,p.z);this.craft.root.rotation.set(.1,yaw,bank*.55,'YXZ');
  const e=at(d+30);this.look(b.x,y*.9+C.up+2,b.z,(p.x+e.x)/2,y*.92+1,(p.z+e.z)/2);
 }
 seaShot(t,length){
  const k=t/length,z=-60-SHOTS.sailing*t,h=JOURNEY.sea.beam;this.sailer.position.set(0,h,z);
  const near=1-.55*smooth(k);this.look(60*near+5,h+17*near+5,62-95*k,0,h,z*.5-140-700*k);
 }
 /** As in the film (1:11:38 to 1:11:42): it comes up between the smooth peaks, goes by, and is off among the craggy ones. */
 peaksShot(t){
  const P=SHOTS.passing,h=BEAM_HEIGHT,z=P.from-SHOTS.sailing*t;this.flyer.position.set(0,h,z);
  this.look(P.camera[0],h+P.camera[1],0,0,h+4,z-18);
 }
 resize(aspect,narrow,width){this.aspect=aspect;this.narrow=narrow;for(const m of this.materials)m.linewidth=width*m.userData.wide;}
 frame(part){
  const across=SHOTS.lens[part.name]*this.narrow,c=this.camera,scene=this.parts[part.name];
  c.aspect=this.aspect;c.fov=2*Math.atan(across/this.aspect)*180/Math.PI;c.far={sea:60000,tower:120}[part.name]??12000;
  this[`${part.name}Shot`](part.t,part.length);c.updateProjectionMatrix();return {scene,camera:c};
 }
 dispose(){for(const s of Object.values(this.parts))s.traverse(o=>o.geometry?.dispose());for(const m of this.materials)m.dispose();this.hides.dispose();}
}
const UP=new T.Vector3(0,1,0),V=new T.Vector3();
