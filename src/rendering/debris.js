// Wreckage that falls, bounces, slides and comes to rest: a few dozen rigid bodies against
// fixed ground, for show only (the simulation is over by then). Bodies don't touch each other.
// The same every time: fixed steps from fixed throws. Any length unit; seconds; y up.
//
// `ground(point, out)` says how deep a point is in something solid: it returns the depth (> 0 when
// inside) and sets `out` to the way out, a unit vector.
import * as T from 'three';

export const DEBRIS=Object.freeze({
 step:1/120,iterations:4,
 bounce:.36,bounceFrom:5,friction:.55,     // `bounceFrom`: slower contacts than this don't bounce
 correct:.3,slop:.04,correctMost:.6,       // how much of the overlap goes per step, and what is let be
 rollDrag:.7,slideDrag:.9,                // 1/s, only while touching
 restSpeed:1.3,restTurn:.14,restFor:.3,    // slower than this for so long (s): it lies still
 points:44,
});
const D=DEBRIS;

/** Up to `most` of the points, spread as widely as can be: [[x,y,z]...] */
export function spreadPoints(points,most=D.points){
 if(points.length<=most)return points;
 const far=points.map(()=>Infinity),chosen=[];
 let next=0,best=-1;const mid=[0,1,2].map(k=>points.reduce((s,p)=>s+p[k],0)/points.length);
 points.forEach((p,i)=>{const d=(p[0]-mid[0])**2+(p[1]-mid[1])**2+(p[2]-mid[2])**2;if(d>best){best=d;next=i;}});
 while(chosen.length<most){
  const c=points[next];chosen.push(c);let widest=-1;
  points.forEach((p,i)=>{far[i]=Math.min(far[i],(p[0]-c[0])**2+(p[1]-c[1])**2+(p[2]-c[2])**2);if(far[i]>widest){widest=far[i];next=i;}});
  if(widest<=1e-6)break;
 }
 return chosen;
}

const r=new T.Vector3(),n=new T.Vector3(),v=new T.Vector3(),j=new T.Vector3(),turnQ=new T.Quaternion(),inverse=new T.Quaternion(),a=new T.Vector3();

export class DebrisBody{
 /** `points` about the body's own origin; `position` and `quaternion` place that origin at the start. */
 constructor({points,position,quaternion,velocity,spin}){
  const box=new T.Box3().setFromPoints(points.map(p=>new T.Vector3(...p))),size=box.getSize(new T.Vector3());
  this.centre=box.getCenter(new T.Vector3());
  this.points=spreadPoints(points).map(p=>new T.Vector3(...p).sub(this.centre));
  this.reach=Math.max(...this.points.map(p=>p.length()));
  const {x,y,z}=size;this.inverseInertia=new T.Vector3(12/(y*y+z*z),12/(x*x+z*z),12/(x*x+y*y));   // per unit of mass
  this.quaternion=quaternion.clone();
  this.position=this.centre.clone().applyQuaternion(quaternion).add(position);
  this.velocity=velocity.clone();this.spin=spin.clone();
  this.contacts=[];this.quiet=0;this.still=false;
 }
 /** Where the body's own origin is. */
 origin(out){return out.copy(this.centre).applyQuaternion(this.quaternion).negate().add(this.position);}
 turnBy(torque,out){inverse.copy(this.quaternion).conjugate();return out.copy(torque).applyQuaternion(inverse).multiply(this.inverseInertia).applyQuaternion(this.quaternion);}
 /** 1/mass felt by a push along `way` at `arm`. */
 give(arm,way){a.crossVectors(arm,way);const t=this.turnBy(a,new T.Vector3());return 1+t.cross(arm).dot(way);}
 push(arm,impulse){this.velocity.add(impulse);a.crossVectors(arm,impulse);this.spin.add(this.turnBy(a,v));}
 step(dt,{gravity,drag,ground,highest=Infinity}){
  if(this.still)return;
  this.velocity.y-=gravity*dt;this.velocity.multiplyScalar(Math.exp(-drag*dt));
  this.position.addScaledVector(this.velocity,dt);
  const turn=this.spin.length();
  if(turn>1e-6)this.quaternion.premultiply(turnQ.setFromAxisAngle(a.copy(this.spin).divideScalar(turn),turn*dt)).normalize();
  this.contacts.length=0;
  if(this.position.y-this.reach>highest)return;
  let deepest=null;
  for(const point of this.points){
   r.copy(point).applyQuaternion(this.quaternion);
   const depth=ground(v.copy(r).add(this.position),n);
   if(!(depth>0))continue;
   const c={arm:r.clone(),out:n.clone(),depth,total:0};
   const speed=this.speedAt(c.arm).dot(c.out);
   c.leave=speed<-D.bounceFrom?-speed*D.bounce:0;c.mass=1/this.give(c.arm,c.out);
   this.contacts.push(c);if(!deepest||depth>deepest.depth)deepest=c;
  }
  if(!deepest)return;
  for(let i=0;i<D.iterations;i++)for(const c of this.contacts){
   const before=c.total;
   c.total=Math.max(0,before+(c.leave-this.speedAt(c.arm).dot(c.out))*c.mass);
   this.push(c.arm,j.copy(c.out).multiplyScalar(c.total-before));
   const slide=this.speedAt(c.arm).clone();slide.addScaledVector(c.out,-slide.dot(c.out));
   const fast=slide.length();if(fast<1e-5)continue;
   slide.divideScalar(fast);
   this.push(c.arm,j.copy(slide).multiplyScalar(-Math.min(fast/this.give(c.arm,slide),D.friction*Math.max(0,c.total-before)+D.friction*c.total/D.iterations)));
  }
  this.position.addScaledVector(deepest.out,Math.min(D.correctMost,Math.max(0,deepest.depth-D.slop)*D.correct));
  this.spin.multiplyScalar(Math.exp(-D.rollDrag*dt));this.velocity.multiplyScalar(Math.exp(-D.slideDrag*dt));
  this.quiet=this.velocity.length()<D.restSpeed&&this.spin.length()<D.restTurn?this.quiet+dt:0;
  if(this.quiet>D.restFor)this.still=true;
 }
 speedAt(arm){return v.crossVectors(this.spin,arm).add(this.velocity);}
}

/** A small cube: bounces as a ball, then lies flat on a side. */
export class DebrisCube{
 constructor({size,position,velocity,spin}){Object.assign(this,{size,position,velocity,spin,quaternion:new T.Quaternion(),still:false,landed:false});}
 step(dt,{gravity,drag,ground}){
  if(this.still)return;
  this.velocity.y-=gravity*dt;this.velocity.multiplyScalar(Math.exp(-drag*dt));this.position.addScaledVector(this.velocity,dt);
  const turn=this.spin.length();
  if(turn>1e-6)this.quaternion.premultiply(turnQ.setFromAxisAngle(a.copy(this.spin).divideScalar(turn),turn*dt)).normalize();
  const half=this.size/2,depth=ground(v.copy(this.position).setY(v.y-half),n);
  if(!(depth>0)){if(this.landed)this.settle(dt);return;}
  this.position.addScaledVector(n,Math.min(depth,D.correctMost));
  const into=this.velocity.dot(n);
  if(into<0)this.velocity.addScaledVector(n,-into*(into<-D.bounceFrom?1+D.bounce:1));
  this.velocity.multiplyScalar(into<-D.bounceFrom?.75:Math.exp(-5*dt));
  if(n.y>.5&&into>=-D.bounceFrom)this.landed=true;
  if(this.landed){this.settle(dt);if(this.velocity.length()<D.restSpeed*.5&&this.level>.9995)this.still=true;}
 }
 settle(dt){
  this.spin.multiplyScalar(Math.exp(-14*dt));
  // The side most nearly upwards comes to lie level.
  let best=null;this.level=0;
  for(const axis of [[1,0,0],[0,1,0],[0,0,1]]){r.set(...axis).applyQuaternion(this.quaternion);if(Math.abs(r.y)>this.level){this.level=Math.abs(r.y);best=r.clone().multiplyScalar(Math.sign(r.y));}}
  const level=turnQ.setFromUnitVectors(best,a.set(0,1,0));
  this.quaternion.premultiply(new T.Quaternion().slerp(level,1-Math.exp(-14*dt))).normalize();
 }
}

/** Moves bodies in fixed steps up to a time; going back starts again. */
export class Debris{
 constructor(make,world){this.make=make;this.world=world;this.restart();}
 restart(){this.bodies=this.make();this.steps=0;}
 to(time){
  const target=Math.floor(Math.max(0,time)/D.step+1e-6);
  if(target<this.steps)this.restart();
  for(;this.steps<target;this.steps++)for(const body of this.bodies)body.step(D.step,this.world);
 }
}
