// The Recognizer as shells meet it: the very faces it is drawn with, wherever its blocks are
// now — tilted, legs folded, or knocked apart. What flies between its legs misses.
// World coordinates: x, y up, z = -s. Meters.
import * as T from 'three';
import {poseCraft} from './craft.js';

const REACH=60,JUMP=20;   // of its blocks from its middle, however scattered; farther than this in one step it was put there, not flown
const one=new T.Vector3(1,1,1),euler=new T.Euler(),place=new T.Vector3(),turn=new T.Quaternion(),matrix=new T.Matrix4(),inverse=new T.Matrix4(),
 from=new T.Vector3(),to=new T.Vector3(),a=new T.Vector3(),b=new T.Vector3(),ray=new T.Vector3();
export class Hull{
 /** `craft`: of loadCraft (craft.js). `shards`: where its blocks are while it is apart. */
 constructor({parts,legs},shards=null){
  this.shards=shards;this.now=new T.Matrix4();this.before=new T.Matrix4();this.at=null;
  this.blocks=parts.map(({centre,index,points})=>({centre,index,part:{position:centre.clone(),quaternion:new T.Quaternion()},box:new T.Box3().setFromPoints(points.map(p=>new T.Vector3(...p))),corners:new Float32Array(points.flat())}));
  this.legs=legs.map(leg=>({...leg,own:leg.own.map(p=>this.blocks[parts.indexOf(p)])}));
 }
 /** Once a step, when the craft has moved. */
 follow(e){
  const jumped=!this.at||Math.hypot(e.x-this.at.x,e.y-this.at.y,e.s-this.at.s)>JUMP;this.at={x:e.x,y:e.y,s:e.s,fold:e.fold};
  this.before.copy(this.now);this.now.compose(place.set(e.x,e.y,-e.s),turn.setFromEuler(euler.set(e.pitch,e.yaw,e.roll,'YXZ')),one);if(jumped)this.before.copy(this.now);
  this.posed=false;
 }
 /** Where a shell that flew from p to q ({x, y, s}) in this step met it: 0–1, or null. */
 struck(p,q){
  if(Math.hypot((p.x+q.x)/2-this.at.x,(p.y+q.y)/2-this.at.y,(p.s+q.s)/2-this.at.s)>REACH)return null;
  if(!this.posed){poseCraft({parts:this.blocks,legs:this.legs},this.shards,1,this.at.fold);this.posed=true;}
  // As the craft sees it, so that neither passes through the other between two steps.
  from.set(p.x,p.y,-p.s).applyMatrix4(inverse.copy(this.before).invert());to.set(q.x,q.y,-q.s).applyMatrix4(inverse.copy(this.now).invert());
  let first=null;
  for(const {part,box,corners} of this.blocks){
   matrix.compose(part.position,part.quaternion,one).invert();a.copy(from).applyMatrix4(matrix);b.copy(to).applyMatrix4(matrix);
   if(!crosses(box,a,b))continue;
   ray.subVectors(b,a);
   for(let i=0;i<corners.length;i+=9){const t=meets(corners,i,a,ray);if(t!==null&&(first===null||t<first))first=t;}
  }
  return first;
 }
}
function crosses(box,a,b){
 let near=0,far=1;
 for(const k of ['x','y','z']){const d=b[k]-a[k];if(Math.abs(d)<1e-9){if(a[k]<box.min[k]||a[k]>box.max[k])return false;continue;}const u=(box.min[k]-a[k])/d,v=(box.max[k]-a[k])/d;near=Math.max(near,Math.min(u,v));far=Math.min(far,Math.max(u,v));}
 return near<=far+1e-9;
}
/** A line from `o` along `d` and the triangle at `i`, from either side (Möller–Trumbore): 0–1, or null. */
function meets(c,i,o,d){
 const ux=c[i+3]-c[i],uy=c[i+4]-c[i+1],uz=c[i+5]-c[i+2],vx=c[i+6]-c[i],vy=c[i+7]-c[i+1],vz=c[i+8]-c[i+2];
 const px=d.y*vz-d.z*vy,py=d.z*vx-d.x*vz,pz=d.x*vy-d.y*vx,det=ux*px+uy*py+uz*pz;if(Math.abs(det)<1e-12)return null;
 const sx=o.x-c[i],sy=o.y-c[i+1],sz=o.z-c[i+2],u=(sx*px+sy*py+sz*pz)/det;if(u<0||u>1)return null;
 const qx=sy*uz-sz*uy,qy=sz*ux-sx*uz,qz=sx*uy-sy*ux,v=(d.x*qx+d.y*qy+d.z*qz)/det;if(v<0||u+v>1)return null;
 const t=(vx*qx+vy*qy+vz*qz)/det;return t>=0&&t<=1?t:null;
}
