// The lifts in the maze's walls and the bridges up on them (src/levels/high-road.js): plain solids
// in the walls' own tones, with their edge lines and no ornament.
import * as T from 'three';
import {LIFTS,BRIDGES} from '../levels/high-road.js';
import {distantFog,WALL_FACE_TONE} from './world.js';
import {MAZE_WALL_EDGE_STYLE} from './maze-wall-pattern.js';

const TOP_TONE=[.035,.075,.19];   // linear: the walls' roofs
function solidGeometry(quads){
 const positions=[],colors=[];
 for(const {points:[a,b,c,d],tone} of quads)for(const p of [a,b,c,a,c,d]){positions.push(...p);colors.push(...tone);}
 const g=new T.BufferGeometry();
 g.setAttribute('position',new T.Float32BufferAttribute(positions,3));g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
 return g;
}
/** A block over a rectangle (x, s), between two heights, each a function of (x, s). */
function block({x0,x1,s0,s1},low,high,top){
 const side=WALL_FACE_TONE,corners=[[x0,s0],[x1,s0],[x1,s1],[x0,s1]];
 const [a,b,c,d]=corners.map(([x,s])=>[x,low(x,s),-s]),[e,f,g,h]=corners.map(([x,s])=>[x,high(x,s),-s]);
 return {quads:[{points:[e,f,g,h],tone:top},{points:[a,d,c,b],tone:side},{points:[a,b,f,e],tone:side},{points:[c,d,h,g],tone:side},{points:[b,c,g,f],tone:side},{points:[d,a,e,h],tone:side}],
  edges:[a,b,b,c,c,d,d,a,e,f,f,g,g,h,h,e,a,e,b,f,c,g,d,h]};
}
const SEAM_METERS=.06,   // between a lift and the wall round it
 LIP_METERS=.07,         // its top reaches that far over the wall's
 RIM_BELOW_METERS=.1;    // its top's edges show from that far down
export function createHighRoad(scene,world){
 const feature=world.features?.find(f=>f.kind==='highRoad');if(!feature)return null;
 const root=new T.Group();root.name='High road';root.position.set(feature.x,0,-feature.s);root.rotation.y=feature.angle;
 const material=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1});
 const sideMaterial=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide});
 for(const m of [material,sideMaterial])m.onBeforeCompile=shader=>distantFog(shader,120);
 const line=new T.LineBasicMaterial({color:MAZE_WALL_EDGE_STYLE.color,transparent:true,opacity:MAZE_WALL_EDGE_STYLE.opacity,depthWrite:false,toneMapped:false});
 line.onBeforeCompile=shader=>distantFog(shader,120);
 const lineOf=points=>{const lines=new T.LineSegments(new T.BufferGeometry().setFromPoints(points.map(p=>new T.Vector3(...p))),line);lines.renderOrder=1;return lines;};
 const add=(parent,parts)=>parent.add(new T.Mesh(solidGeometry(parts.flatMap(p=>p.quads)),material),lineOf(parts.flatMap(p=>p.edges)));
 add(root,BRIDGES.map(r=>block(r,()=>r.top-r.depth,()=>r.top,TOP_TONE)));
 // A lift's origin is in its top, so that its height is the lift's. It goes down through the floor.
 const lifts=LIFTS.map((r,i)=>{
  const group=new T.Group(),e=SEAM_METERS;group.name=`Lift ${i}`;
  const {quads:[,...sides],edges}=block({x0:r.x0+e,x1:r.x1-e,s0:r.s0+e,s1:r.s1-e},()=>-r.top,()=>.02,TOP_TONE);
  // Its top covers the seam and the line along the shaft's edge. Its sides aren't drawn nearer than they are: they showed through the wall's top beside it.
  const l=LIP_METERS,lip=block({x0:r.x0-l,x1:r.x1+l,s0:r.s0-l,s1:r.s1+l},()=>-r.top,()=>.02,TOP_TONE),top=lip.quads[0],rim=lineOf(lip.edges.slice(8,16));rim.position.y=.02;
  group.add(new T.Mesh(solidGeometry([top]),material),new T.Mesh(solidGeometry(sides),sideMaterial),lineOf([...edges.slice(0,8),...edges.slice(16)]),rim);
  group.userData.rim=rim;group.userData.top=r.top;group.position.y=r.top;rim.visible=false;root.add(group);return group;
 });
 scene.add(root);
 const receivers=[];root.traverse(o=>{if(o.isMesh)o.userData.shadowLitFacesOnly=true;if(o.isMesh||o.isLineSegments)receivers.push(o);});
 return {root,lifts,
  /** What shadows can fall on. */
  receivers,
  /** Puts the lifts between their last two steps' places. */
  update(run,previous,alpha){lifts.forEach((group,i)=>{const now=run.lifts?.[i];if(!now)return;const y=previous.lifts?.[i]?.y??now.y;group.position.y=y+(now.y-y)*alpha;
   // Up, it is a part of the wall's top: no edges round it.
   group.userData.rim.visible=group.position.y<group.userData.top-RIM_BELOW_METERS;});},
 };
}
