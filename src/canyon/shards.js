// The Recognizer knocked apart, for show: each of its blocks is a rigid body (rendering/debris.js)
// that keeps the speed it had, is stopped and turned by the walls, bridges and floor it runs into,
// and is drawn back to its own place. With some chance in the blow, no two look the same. How long it lasts and what it
// costs is flight.js's; nothing here is read back by it.
// World coordinates: x, y up, z = -s. Meters, seconds, radians.
import * as T from 'three';
import {DebrisBody,spreadPoints} from '../rendering/debris.js';
import {HARM,gathering} from './flight.js';

export const SHARDS=Object.freeze({
 points:14,substeps:2,near:26,              // of each block, for contacts; per step; m round the craft where walls count
 carry:30,                                  // m/s: of the speed before the blow, no more than this is kept
 kick:Object.freeze({out:8,any:6,up:4,spin:2.6}),  // at the full strength of a blow: outward, any way, up, m/s; rad/s
 // Pull to its place: `pull` 1/s², `drag` 1/s, the same for turning. Blocks that have touched something are loose.
 firm:Object.freeze({pull:9,drag:2.2}),loose:Object.freeze({pull:3,drag:1.4}),cockpit:Object.freeze({pull:160,drag:22}),
 home:Object.freeze({pull:75,drag:15}),     // at the end of its way back
 late:.35,                                  // some set out later than others, by up to this part of the time
 last:.45,                                  // in the last part of the way they are led exactly into place
 scatter:Object.freeze({wide:15,deep:9,low:-6,high:9}),   // where a new craft's blocks come from, m
 lost:Object.freeze({gravity:14,out:9,any:7,up:6,spin:3}),
 deepest:5,                                 // farther inside than this it is let through, m
});
const smooth=t=>{t=Math.max(0,Math.min(1,t));return t*t*(3-2*t);};
const root=new T.Matrix4(),inverse=new T.Matrix4(),rootQ=new T.Quaternion(),rootP=new T.Vector3(),one=new T.Vector3(1,1,1),euler=new T.Euler(),
 homeP=new T.Vector3(),pulling=new T.Vector3(),dq=new T.Quaternion(),v=new T.Vector3(),identity=new T.Quaternion();

/** Solid things round a place (the craft) in the open, for debris: how deep a point is in one, and the way out. */
export function groundOf(around,e,R=SHARDS.near){
 const pieces=around.near(e.x,e.s,R),
  close=(ax,as,bx,bs)=>Math.min(ax,bx)<e.x+R&&Math.max(ax,bx)>e.x-R&&Math.min(as,bs)<e.s+R&&Math.max(as,bs)>e.s-R,
  solids=pieces.flatMap(p=>p.solids).filter(b=>close(Math.min(...b.points.map(p=>p.x)),Math.min(...b.points.map(p=>p.s)),Math.max(...b.points.map(p=>p.x)),Math.max(...b.points.map(p=>p.s)))).map(b=>{
   const cx=b.points.reduce((n,p)=>n+p.x,0)/b.points.length,cs=b.points.reduce((n,p)=>n+p.s,0)/b.points.length;
   return {y0:b.y0,y1:b.y1,sides:b.points.map((p,i)=>{const q=b.points[(i+1)%b.points.length],l=Math.hypot(q.x-p.x,q.s-p.s)||1;let nx=(q.s-p.s)/l,ns=-(q.x-p.x)/l;if((cx-p.x)*nx+(cs-p.s)*ns>0){nx=-nx;ns=-ns;}return {x:p.x,s:p.s,nx,ns};})};
  }),
  // The canyon's own walls have no thickness: what is beyond one, seen from the craft, is in it.
  walls=pieces.flatMap(p=>p.faces).filter(f=>f.y1>1e3&&close(f.ax,f.as,f.bx,f.bs));
 return (at,out)=>{
  const x=at.x,s=-at.z,y=at.y;let depth=0;
  if(y<0){depth=-y;out.set(0,1,0);}
  for(const b of solids){
   if(y<=b.y0||y>=b.y1)continue;
   let least=b.y1-y,nx=0,ny=1,ns=0;if(b.y0>0&&y-b.y0<least){least=y-b.y0;ny=-1;}
   for(const f of b.sides){const d=-((x-f.x)*f.nx+(s-f.s)*f.ns);if(d<=0){least=0;break;}if(d<least){least=d;nx=f.nx;ny=0;ns=f.ns;}}
   if(least>depth){depth=least;out.set(nx,ny,-ns);}
  }
  const dx=x-e.x,ds=s-e.s;
  for(const f of walls){
   const ex=f.bx-f.ax,es=f.bs-f.as,det=dx*es-ds*ex;if(Math.abs(det)<1e-9)continue;
   const t=((f.ax-e.x)*es-(f.as-e.s)*ex)/det,u=((f.ax-e.x)*ds-(f.as-e.s)*dx)/det;if(t<0||t>1||u<0||u>1)continue;
   const l=Math.hypot(ex,es);let nx=es/l,ns=-ex/l;let d=(x-f.ax)*nx+(s-f.as)*ns;if((e.x-f.ax)*nx+(e.s-f.as)*ns<0){nx=-nx;ns=-ns;d=-d;}
   if(-d>depth&&-d<SHARDS.deepest){depth=-d;out.set(nx,0,-ns);}
  }
  return depth;
 };
}
export class Shards{
 /** `random`: () => 0 to 1. `blocks`: [{centre: Vector3, points: [[x, y, z]…] about it}], in the craft's own frame. */
 constructor(blocks,random=Math.random){
  this.random=random;
  this.blocks=blocks.map(({centre,points})=>({centre,points:spreadPoints(points,SHARDS.points),cockpit:Math.abs(centre.x)<1&&centre.y>4,body:null,
   position:centre.clone(),quaternion:new T.Quaternion(),before:{position:centre.clone(),quaternion:new T.Quaternion()}}));
  this.apart=null;
 }
 reset(){
  this.apart=null;for(const b of this.blocks){b.body=null;b.position.copy(b.centre);b.quaternion.identity();b.before.position.copy(b.centre);b.before.quaternion.identity();}
 }
 place(e){rootP.set(e.x,e.y,-e.s);rootQ.setFromEuler(euler.set(e.pitch,e.yaw,e.roll,'YXZ'));root.compose(rootP,rootQ,one);inverse.copy(root).invert();}
 begin(e){
  const a=this.apart=e.apart,S=SHARDS,r=this.random,any=()=>r()*2-1,K=e.lost?S.lost:S.kick,strength=a.strength;
  const speed=a.velocity??{x:0,s:0},l=Math.hypot(speed.x,speed.s),keep=Math.min(1,S.carry/(l||1));
  for(const b of this.blocks){
   if(a.gather){const w=S.scatter;b.position.set(any()*w.wide,w.low+r()*(w.high-w.low),any()*w.deep);b.quaternion.set(any(),any(),any(),any()).normalize();b.before.position.copy(b.position);b.before.quaternion.copy(b.quaternion);}
   const position=b.position.clone().applyMatrix4(root),quaternion=rootQ.clone().multiply(b.quaternion),velocity=new T.Vector3(),spin=new T.Vector3();
   if(!a.gather){
    velocity.set(speed.x*keep,0,-speed.s*keep);
    const part=(b.cockpit&&!e.lost?.15:1)*strength,out=v.copy(b.centre).normalize().applyQuaternion(rootQ);
    velocity.addScaledVector(out,K.out*part*(.4+r())).add(v.set(any(),any(),any()).multiplyScalar(K.any*part));velocity.y+=K.up*part*any();
    spin.set(any(),any(),any()).multiplyScalar(K.spin*part*(.4+r()));
   }
   b.body=new DebrisBody({points:b.points,position,quaternion,velocity,spin});b.touched=false;b.late=r()*S.late;b.home=null;
  }
 }
 /** One step of the simulation, after the craft's own. */
 step(around,e,dt){
  if(!e.apart){if(this.apart)this.reset();return;}
  this.place(e);if(e.apart!==this.apart)this.begin(e);
  const S=SHARDS,h=dt/S.substeps,back=gathering(e),ground=groundOf(around,e),world={gravity:e.lost?S.lost.gravity:0,drag:e.lost?.1:0,ground};
  for(const b of this.blocks){
   const {body}=b,home=homeP.copy(b.centre).applyMatrix4(root),moving=pulling.copy(home).sub(b.home??home).divideScalar(dt);b.home=(b.home??new T.Vector3()).copy(home);
   if(moving.length()>150)moving.set(0,0,0);
   const mine=smooth((back-b.late)/(1-S.late)),from=b.cockpit?S.cockpit:b.touched?S.loose:S.firm,pull=from.pull+(Math.max(from.pull,S.home.pull)-from.pull)*mine,drag=from.drag+(Math.max(from.drag,S.home.drag)-from.drag)*mine,free=e.apart.gather&&!mine;
   const mx=moving.x,my=moving.y,mz=moving.z;
   for(let i=0;i<S.substeps;i++){
    if(!e.lost){
     const k=free?0:pull*h,c=1-Math.exp(-(free?1:drag)*h),{velocity:w,spin}=body;
     // `home` is where the block's own middle belongs; its box may lie a little off it.
     body.origin(v);w.x+=(home.x-v.x)*k+(mx-w.x)*c;w.y+=(home.y-v.y)*k+(my-w.y)*c;w.z+=(home.z-v.z)*k+(mz-w.z)*c;
     dq.copy(body.quaternion).conjugate().premultiply(rootQ);if(dq.w<0)dq.set(-dq.x,-dq.y,-dq.z,-dq.w);
     const half=Math.hypot(dq.x,dq.y,dq.z),angle=2*Math.atan2(half,dq.w);if(half>1e-6)spin.addScaledVector(v.set(dq.x,dq.y,dq.z),angle/half*k);
     spin.multiplyScalar(1-c);body.quiet=0;body.still=false;
    }
    body.step(h,world);if(body.contacts.length)b.touched=true;
   }
   b.before.position.copy(b.position);b.before.quaternion.copy(b.quaternion);
   body.origin(b.position).applyMatrix4(inverse);b.quaternion.copy(rootQ).conjugate().multiply(body.quaternion).normalize();
   const led=smooth((back-(1-S.last))/S.last);if(led){b.position.lerp(b.centre,led);b.quaternion.slerp(identity,led);}
  }
 }
 /** Puts block `i` where it is, in the craft's frame, `alpha` of a step on. */
 pose(i,alpha,part){const b=this.blocks[i];part.position.lerpVectors(b.before.position,b.position,alpha);part.quaternion.slerpQuaternions(b.before.quaternion,b.quaternion,alpha);}
}
