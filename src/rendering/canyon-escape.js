// The canyon escape in Clu's game (src/levels/canyon-escape.js): Astra's model,
// redrawn in the game's style, standing in its pit in the Grid.
// - The model's walls and tops take the mazes' near-black blue and roof blue, shaded
//   by facing, with the mazes' edge lines. Roads and the lower grid carry the Grid's
//   4 m lines.
// - Below the roads, foundations drop to the pit floor 48 m down, so the canyon
//   stands as a mesa; the pit has its own floor and walls. The Grid's floor is cut
//   away over the pit (src/rendering/world.js).
import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import canyonUrl from '../../assets/runtime/models/canyon_escape.glb?url';
import {DECKS,WALL_OUTLINES,SHELF,BASIN,PIT,BASIN_DEPTH,SHELF_DEPTH,toLocal} from '../levels/canyon-escape.js';
import {MAZE_WALL_EDGE_STYLE} from './maze-wall-pattern.js';
import {GROUND_GRID_METERS,GROUND_GRID_LINE_HALF_WIDTH,GROUND_GRID_AA_SCALE} from '../levels/ground-grid.js';

const WALL=new T.Color(0x111423),ROOF=new T.Color().setRGB(.035,.075,.19),NOTCH=new T.Color(0x020204);
const STRIPE=new T.Color(0x35618f);
// A road or floor with the Grid's lines, darker further down.
function gridMaterial(color,lines){
 const m=new T.MeshBasicMaterial({color});
 m.onBeforeCompile=shader=>{
  shader.vertexShader='varying vec3 vGround;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvGround=(modelMatrix*vec4(position,1.)).xyz;');
  shader.fragmentShader='varying vec3 vGround;\n'+shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
   vec2 cell=abs(fract(vGround.xz/${GROUND_GRID_METERS.toFixed(1)}+.5)-.5)*${GROUND_GRID_METERS.toFixed(1)};
   vec2 aa=fwidth(vGround.xz)*${GROUND_GRID_AA_SCALE.toFixed(1)};
   float grid=1.-min(smoothstep(${GROUND_GRID_LINE_HALF_WIDTH.toFixed(2)},${GROUND_GRID_LINE_HALF_WIDTH.toFixed(2)}+aa.x,cell.x),smoothstep(${GROUND_GRID_LINE_HALF_WIDTH.toFixed(2)},${GROUND_GRID_LINE_HALF_WIDTH.toFixed(2)}+aa.y,cell.y));
   float fade=1.-smoothstep(160.,650.,length(cameraPosition-vGround));
   diffuseColor.rgb=mix(diffuseColor.rgb,vec3(${lines.r.toFixed(3)},${lines.g.toFixed(3)},${lines.b.toFixed(3)}),grid*fade);`);
 };
 return m;
}
const LOWER=gridMaterial(new T.Color(0x101a2c),new T.Color().setRGB(.3,.4,.6));
const PIT_FLOOR=gridMaterial(new T.Color(0x080d18),new T.Color().setRGB(.18,.25,.42));
const ROAD=new T.Color(0x2b4362),ROAD_LINES=new T.Color().setRGB(.65,.76,.95);
// Faces shaded by which way they face, like the mazes' walls; faces at the Grid's
// level facing up are road, with the Grid's lines (attribute `road`).
const shaded=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide});
shaded.onBeforeCompile=shader=>{
 shader.vertexShader='attribute float road;\nvarying float vRoad;\nvarying vec3 vGround;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvRoad=road;vGround=(modelMatrix*vec4(position,1.)).xyz;');
 shader.fragmentShader='varying float vRoad;\nvarying vec3 vGround;\n'+shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
  if(vRoad>.5){
   vec2 cell=abs(fract(vGround.xz/${GROUND_GRID_METERS.toFixed(1)}+.5)-.5)*${GROUND_GRID_METERS.toFixed(1)};
   vec2 aa=fwidth(vGround.xz)*${GROUND_GRID_AA_SCALE.toFixed(1)};
   float grid=1.-min(smoothstep(${GROUND_GRID_LINE_HALF_WIDTH.toFixed(2)},${GROUND_GRID_LINE_HALF_WIDTH.toFixed(2)}+aa.x,cell.x),smoothstep(${GROUND_GRID_LINE_HALF_WIDTH.toFixed(2)},${GROUND_GRID_LINE_HALF_WIDTH.toFixed(2)}+aa.y,cell.y));
   float fade=1.-smoothstep(160.,650.,length(cameraPosition-vGround));
   diffuseColor.rgb=mix(diffuseColor.rgb,vec3(${ROAD_LINES.r.toFixed(3)},${ROAD_LINES.g.toFixed(3)},${ROAD_LINES.b.toFixed(3)}),grid*fade);
  }`);
};
function shade(geometry,color){
 const g=geometry.index?geometry.toNonIndexed():geometry.clone();
 g.computeVertexNormals();
 const n=g.attributes.normal,p=g.attributes.position,colors=new Float32Array(n.count*3),road=new Float32Array(n.count);
 for(let i=0;i<n.count;i+=3){
  const up=n.getY(i)>.7,level=up&&[0,1,2].every(k=>Math.abs(p.getY(i+k))<.05)&&color!==NOTCH;
  const k=up?1:1+n.getX(i)*.25+n.getZ(i)*.12;
  const c=level?ROAD:up&&color===WALL?ROOF:color;
  for(let j=0;j<3;j++){colors.set([c.r*k,c.g*k,c.b*k],(i+j)*3);road[i+j]=level?1:0;}
 }
 g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
 g.setAttribute('road',new T.Float32BufferAttribute(road,1));
 return g;
}
const EDGES=new T.LineBasicMaterial({color:MAZE_WALL_EDGE_STYLE.color,transparent:true,opacity:MAZE_WALL_EDGE_STYLE.opacity,depthWrite:false,toneMapped:false});

// Survey (x, y) at height h to the model's frame (glTF X, Y, Z = -S).
const point=([x,y],h)=>{const [X,S]=toLocal([x,y]);return [X,h,-S];};
// Side faces of a footprint from `bottom` up to `top`.
function sides(positions,outline,bottom,top){
 for(let i=0;i<outline.length;i++){
  const a=outline[i],b=outline[(i+1)%outline.length];
  const p=[point(a,bottom),point(b,bottom),point(b,top),point(a,top)];
  for(const k of [0,1,2,0,2,3])positions.push(...p[k]);
 }
}
function foundations(){
 const positions=[];
 for(const d of DECKS)sides(positions,d,-PIT.depth,0);
 for(const w of WALL_OUTLINES)sides(positions,w.outline,-PIT.depth,0);
 sides(positions,SHELF,-PIT.depth,-SHELF_DEPTH);
 sides(positions,BASIN,-PIT.depth,-BASIN_DEPTH);
 // The pit's own walls, from its floor up to the Grid.
 sides(positions,[[PIT.x0,PIT.y0],[PIT.x1,PIT.y0],[PIT.x1,PIT.y1],[PIT.x0,PIT.y1]],-PIT.depth,0);
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(positions,3));
 return new T.Mesh(shade(g,WALL),shaded);
}
export class CanyonEscape{
 constructor(){this.roots=[];}
 static async create(scene,world){
  const canyon=new CanyonEscape(),sites=(world.features||[]).filter(f=>f.kind==='canyonEscape');
  if(!sites.length)return canyon;
  const {scene:model}=await new GLTFLoader().loadAsync(canyonUrl);
  model.traverse(o=>{
   if(!o.isMesh)return;
   const name=o.material?.name??'';
   if(name==='Canyon_GridFloor'){o.material=LOWER;return;}
   if(name==='Canyon_Stripe'){o.material=new T.MeshBasicMaterial({color:STRIPE});return;}
   o.geometry=shade(o.geometry,name==='Canyon_Notch'?NOTCH:name==='Canyon_Floor'?ROAD:WALL);o.material=shaded;
   if(name!=='Canyon_Floor')o.add(new T.LineSegments(new T.EdgesGeometry(o.geometry,25),EDGES));
  });
  for(const site of sites){
   const root=new T.Group();root.name='CanyonEscape';
   root.add(model.clone(),foundations());
   // The pit's floor.
   const a=point([PIT.x1,PIT.y1],-PIT.depth),b=point([PIT.x0,PIT.y0],-PIT.depth);
   const floor=new T.Mesh(new T.PlaneGeometry(Math.abs(b[0]-a[0]),Math.abs(b[2]-a[2])),PIT_FLOOR);
   floor.rotation.x=-Math.PI/2;floor.position.set((a[0]+b[0])/2,-PIT.depth,(a[2]+b[2])/2);
   root.add(floor);
   root.position.set(site.x,0,-site.s);root.rotation.y=site.angle;
   scene.add(root);canyon.roots.push(root);
  }
  return canyon;
 }
}
