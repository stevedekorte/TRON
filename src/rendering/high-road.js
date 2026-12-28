// The ramps and bridges up on the maze's walls (src/levels/high-road.js): plain solids
// in the walls' own tones, with their edge lines and no ornament.
import * as T from 'three';
import {RAMPS,BRIDGES,rampHeight} from '../levels/high-road.js';
import {distantFog,WALL_FACE_TONE} from './world.js';
import {MAZE_WALL_EDGE_STYLE} from './maze-wall-pattern.js';

const TOP_TONE=[.035,.075,.19],RAMP_TONE=[.05,.105,.25];   // linear: the walls' roofs; a little lighter where it faces Clu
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
export function createHighRoad(scene,world){
 const feature=world.features?.find(f=>f.kind==='highRoad');if(!feature)return null;
 const root=new T.Group();root.name='High road';root.position.set(feature.x,0,-feature.s);root.rotation.y=feature.angle;
 const parts=[...RAMPS.map(r=>block(r,()=>0,(x,s)=>rampHeight(r,x,s),RAMP_TONE)),...BRIDGES.map(r=>block(r,()=>r.top-r.depth,()=>r.top,TOP_TONE))];
 const material=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1});
 material.onBeforeCompile=shader=>distantFog(shader,120);
 root.add(new T.Mesh(solidGeometry(parts.flatMap(p=>p.quads)),material));
 const line=new T.LineBasicMaterial({color:MAZE_WALL_EDGE_STYLE.color,transparent:true,opacity:MAZE_WALL_EDGE_STYLE.opacity,depthWrite:false,toneMapped:false});
 line.onBeforeCompile=shader=>distantFog(shader,120);
 const lines=new T.LineSegments(new T.BufferGeometry().setFromPoints(parts.flatMap(p=>p.edges).map(p=>new T.Vector3(...p))),line);lines.renderOrder=1;
 root.add(lines);scene.add(root);
 return root;
}
