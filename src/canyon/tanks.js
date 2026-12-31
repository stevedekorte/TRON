// Enemy tanks in the endless canyon: on bridges (as the one Flynn runs into, 1:00:31), on
// canyon floors and in chambers, a super tank among them. Their crews are those of Clu's game
// (simulation/tank-gunner.js): how they drive, aim, lead and fire. Here is what is the
// canyon's own: where they stand, what hides the Recognizer from them, and barrels that rise
// to it. A Recognizer coming down on one crushes it. No rendering.
import {CANYON,CRAFT,offsetLine} from './generate.js';
import {seededRandom} from '../game/random.js';
import {misjudged} from '../simulation/enemy-fire.js';
import {aimingDistance,TANK_CREW,muzzlesOf,steerTank,throttleTank,fireTank} from '../simulation/tank-gunner.js';
import {stabilizeTurret} from '../simulation/turret.js';
import {intercept} from '../simulation/intercept.js';
import {keepOver,wound,repair} from './flight.js';
import {inside} from './bridges.js';

export const TANKS=Object.freeze({
 // Chances: of a tank on each bridge, at each end that stands out from a cliff's ledge, on a canyon's floor, in a chamber. None by the start.
 onBridge:.4,onCliff:.6,onFloor:.55,inChamber:.45,superTank:Object.freeze({chamber:.5,floor:.12}),
 size:Object.freeze({halfWidth:3.25,halfLength:4.6,height:2.6}),muzzle:Object.freeze({height:2.3,reach:7}),
 road:Object.freeze({from:[14,26],end:8}),              // how far along the ledges it drives, to each side of its bridge; it keeps so far from their bends, m
 patrolSpeed:7,pursueSpeed:14,closeEnough:90,         // m/s; m from it there is no need to come nearer
 elevate:.8,                                          // rad/s
 ring:Object.freeze({reach:1.3,step:.13,clear:6}),    // a chamber's tank drives round it: rad to each side; a corner every so many; m from its blocks
 sight:130,                                           // m from one, the Recognizer's laser dot shows on the floor below it
 sees:300,notice:.9,remembers:6,                      // m; s before it answers; s it watches where it lost it
 aimAbove:3.2,                                        // m over the craft's middle, which is the gap between its legs: its body
 harm:.07,                                            // of the Recognizer's health, a shell
 crush:Object.freeze({above:3,repair:.12,superRepair:.25}),   // feet no more than this over its tracks, m; health regained
});
/** The way round a chamber from where its tank stands, both ways, as far as nothing is in it. */
function ringRun(piece,a,d){
 const {reach,step,clear}=TANKS.ring,at=u=>({x:piece.x+Math.cos(a+u)*d,s:piece.s+Math.sin(a+u)*d});
 const free=({x,s})=>!piece.solids.some(b=>b.points.some((p,i)=>{const q=b.points[(i+1)%b.points.length],dx=q.x-p.x,ds=q.s-p.s,k=Math.max(0,Math.min(1,((x-p.x)*dx+(s-p.s)*ds)/(dx*dx+ds*ds)));return Math.hypot(p.x+dx*k-x,p.s+ds*k-s)<clear;})||inside(b.points,x,s));
 const way=side=>{const out=[];for(let u=step;u<=reach;u+=step){const p=at(side*u);if(!free(p))break;out.push(p);}return out;};
 const run=[...way(-1).reverse(),at(0),...way(1)];return run.length>1?run:null;
}
/** The tanks that belong to a piece, always the same: [{x, s, y, yaw, run: [point, …] | null, boss}]. `run`: the way it drives up and down; one that `stands` only when it has to. */
export function tanksOf(piece,seed){
 const home=piece.type==='chamber'?[[piece.i,piece.j]]:[[piece.i,piece.j],piece.to];
 if(home.some(([i,j])=>i===0&&j===0))return [];
 let h=seed>>>0;for(const c of piece.id)h=Math.imul(h^c.charCodeAt(0),16777619)>>>0;
 const r=seededRandom(h);r();const out=[],add=t=>out.push({boss:false,...t,id:`${piece.id}#${out.length}`,weaponSeed:(h+out.length*7919)>>>0});
 if(piece.type==='chamber'){if(piece.kind!=='wreck'&&piece.kind!=='pit'&&r()<TANKS.inChamber){const a=r()*6.283,d=piece.radius*.72;add({x:piece.x+Math.cos(a)*d,s:piece.s+Math.sin(a)*d,y:0,yaw:r()*6.283,run:ringRun(piece,a,d),stands:true,boss:r()<TANKS.superTank.chamber});}return out;}
 for(const b of piece.solids){
  if(!b.bridge||r()>=TANKS.onBridge||!piece.ledge.road)continue;   // only where the ledges have room for it
  const [p0,p1,q1,q0]=b.points,p={x:(p0.x+p1.x)/2,s:(p0.s+p1.s)/2},q={x:(q0.x+q1.x)/2,s:(q0.s+q1.s)/2},at=t=>({x:p.x+(q.x-p.x)*t,s:p.s+(q.s-p.s)*t}),t=.3+.4*r();
  // From one ledge over the bridge to the other, and a way along both.
  const l=Math.hypot(q.x-p.x,q.s-p.s),mid=CANYON.shelf.reach/2/l,a=at(-mid),z=at(1+mid),e=Math.hypot(p1.x-p0.x,p1.s-p0.s),v={x:(p1.x-p0.x)/e,s:(p1.s-p0.s)/e};
  const along=c=>{const on=r()<.5?1:0,d=Math.max(0,Math.min(b.room[on]-TANKS.road.end,TANKS.road.from[0]+(TANKS.road.from[1]-TANKS.road.from[0])*r()))*(on?1:-1);return {x:c.x+v.x*d,s:c.s+v.s*d};};
  add({...at(t),y:b.y1,yaw:-Math.atan2(q.x-p.x,q.s-p.s),run:[along(a),a,z,along(z)]});
 }
 for(const b of piece.solids){
  if(!b.spur||r()>=TANKS.onCliff)continue;
  // Along the ledge, and out onto the end.
  const {lane,tip,along,room}=b.spur,on=r()<.5?1:0,d=Math.max(0,Math.min(room[on],30+30*r()))*(on?1:-1),t=.3+.6*r();
  add({x:lane.x+(tip.x-lane.x)*t,s:lane.s+(tip.s-lane.s)*t,y:b.y1,yaw:-Math.atan2(tip.x-lane.x,tip.s-lane.s),run:[{x:lane.x+along.x*d,s:lane.s+along.s*d},lane,tip]});
 }
 if(piece.kind!=='slabs'&&r()<TANKS.onFloor){
  // On the longest straight run, to one side of the middle.
  const lane=offsetLine(piece.line,r()<.5?1:-1,piece.kind==='cliffs'?-38:-12);let k=1;
  for(let i=1;i<lane.length-2;i++)if(Math.hypot(lane[i+1].x-lane[i].x,lane[i+1].s-lane[i].s)>Math.hypot(lane[k+1].x-lane[k].x,lane[k+1].s-lane[k].s))k=i;
  const p=lane[k],q=lane[k+1],at=t=>({x:p.x+(q.x-p.x)*t,s:p.s+(q.s-p.s)*t}),t=.35+.3*r();
  if(piece.kind!=='columns')add({...at(t),y:0,yaw:-Math.atan2(q.x-p.x,q.s-p.s),run:[at(Math.max(.1,t-.15)),at(Math.min(.9,t+.15))],boss:r()<TANKS.superTank.floor});
 }
 return out;
}
/** How far along a straight way (0–1) something solid is met, or null. */
export const blocked=(around,a,b)=>met(around,a,b)?.t??null;
/** What is met first on a straight way: {t: 0–1, normal: {x, y, z} of its face, towards a}, or null. */
export function met(around,a,b){
 let first=null;const take=(t,x,y,s)=>{if(t>=0&&t<=1&&(first===null||t<first.t)){const l=Math.hypot(x,y,s),side=x*dx+y*dy+s*ds>0?-l:l;first={t,normal:{x:x/side,y:y/side,z:-s/side}};}},dx=b.x-a.x,ds=b.s-a.s,dy=b.y-a.y;
 if(b.y<0&&a.y>=0)take(a.y/(a.y-b.y),0,1,0);
 const cx=(a.x+b.x)/2,cs=(a.s+b.s)/2,r=Math.hypot(dx,ds)/2+1;
 for(const piece of around.near(cx,cs,r)){
  for(const f of piece.faces){
   const ex=f.bx-f.ax,es=f.bs-f.as,det=dx*es-ds*ex;if(Math.abs(det)<1e-9)continue;
   const t=((f.ax-a.x)*es-(f.as-a.s)*ex)/det,u=((f.ax-a.x)*ds-(f.as-a.s)*dx)/det;
   if(t<0||t>1||u<0||u>1)continue;const y=a.y+dy*t;if(y>f.y0&&y<f.y1)take(t,es,0,-ex);
  }
  // The tops and undersides of blocks and bridges.
  for(const b2 of piece.solids)for(const y of [b2.y0,b2.y1]){
   if(!y||(a.y-y)*(b.y-y)>=0)continue;const t=(y-a.y)/dy,x=a.x+dx*t,s=a.s+ds*t;
   if(inside(b2.points,x,s))take(t,0,1,0);
  }
 }
 return first;
}
/** The craft's box, met by a shot from a to b: 0–1, or null. */
function strikes(e,a,b){
 const c=Math.cos(e.yaw),n=Math.sin(e.yaw),local=p=>[(p.x-e.x)*c+(p.s-e.s)*n,p.y-e.y,-(p.x-e.x)*n+(p.s-e.s)*c],p=local(a),q=local(b),half=[CRAFT.halfWidth,CRAFT.halfHeight,CRAFT.halfDepth+.6];
 let from=0,to=1;
 for(let i=0;i<3;i++){const d=q[i]-p[i];if(Math.abs(d)<1e-9){if(Math.abs(p[i])>half[i])return null;continue;}const u=(-half[i]-p[i])/d,v=(half[i]-p[i])/d;from=Math.max(from,Math.min(u,v));to=Math.min(to,Math.max(u,v));}
 return from<=to?from:null;
}
const headingTo=(t,p)=>-Math.atan2(p.x-t.x,p.s-t.s);
/** The nearest place to `p` on a tank's run, and how far along it: {x, s, on}. */
export function alongRun(run,p){
 let best=null,before=0;
 for(let i=0;i<run.length-1;i++){
  const a=run[i],b=run[i+1],dx=b.x-a.x,ds=b.s-a.s,l=Math.hypot(dx,ds),k=Math.max(0,Math.min(1,((p.x-a.x)*dx+(p.s-a.s)*ds)/(l*l||1))),x=a.x+dx*k,s=a.s+ds*k,away=Math.hypot(p.x-x,p.s-s);
  if(!best||away<best.away-1e-9)best={x,s,on:before+l*k,away};before+=l;
 }
 return best;
}
export const runLength=run=>run.slice(1).reduce((n,b,i)=>n+Math.hypot(b.x-run[i].x,b.s-run[i].s),0);
/** The place `on` metres along a run, and the way it goes there: {x, s, ux, us}. */
export function placeOn(run,on){
 for(let i=0;i<run.length-1;i++){
  const a=run[i],b=run[i+1],l=Math.hypot(b.x-a.x,b.s-a.s);if(on>l&&i<run.length-2){on-=l;continue;}
  const k=l?Math.max(0,Math.min(1,on/l)):0;return {x:a.x+(b.x-a.x)*k,s:a.s+(b.s-a.s)*k,ux:l?(b.x-a.x)/l:0,us:l?(b.s-a.s)/l:0};
 }
 return {...run[0],ux:0,us:0};
}
/** The part of a run from `from` to `to` metres along it. */
export function partOf(run,from,to){
 const at=on=>{const {x,s}=placeOn(run,on);return {x,s};},out=[at(from)];let d=0;
 for(let i=1;i<run.length-1;i++){d+=Math.hypot(run[i].x-run[i-1].x,run[i].s-run[i-1].s);if(d>from+.01&&d<to-.01)out.push(run[i]);}
 return [...out,at(to)];
}
/** Where its shells leave it, with its barrel raised: in the canyon's coordinates. */
function raisedMuzzles(t){
 const {reach}=TANKS.muzzle,back=reach*(1-Math.cos(t.pitch));
 return muzzlesOf(t).map(m=>({...m,x:m.x+Math.sin(m.yaw)*back,s:m.s-Math.cos(m.yaw)*back,y:t.y+m.y+Math.sin(t.pitch)*reach}));
}
export class TankForce{
 /** `hull`: the craft's own faces, for shells to meet (hull.js); without them, its box. */
 constructor(seed,hull=null){Object.assign(this,{seed,hull,tanks:new Map(),bolts:[],events:[],crushed:new Set(),known:new Set()});}
 /** Follows the pieces that exist. */
 sync(around){
  for(const id of this.known)if(!around.pieces.has(id)){this.known.delete(id);for(const [k,t] of this.tanks)if(t.piece===id)this.tanks.delete(k);}
  for(const piece of around.pieces.values()){
   if(this.known.has(piece.id))continue;this.known.add(piece.id);
   for(const t of tanksOf(piece,this.seed))if(!this.crushed.has(t.id))this.tanks.set(t.id,{...t,piece:piece.id,turretYaw:0,pitch:0,speed:0,recoil:0,seen:0,last:null,cooldown:1+t.weaponSeed%100/100,towards:1});
  }
 }
 step(around,e,dt){
  if(this.known.size!==around.pieces.size||[...around.pieces.keys()].some(id=>!this.known.has(id)))this.sync(around);
  keepOver(around,e,()=>this.under(e),dt,e.stomp?.moving?[...this.tanks.values()].filter(t=>!t.falling).map(t=>({x:t.x,s:t.s,vx:-Math.sin(t.yaw)*(t.speed||0),vs:Math.cos(t.yaw)*(t.speed||0),height:e.y-CRAFT.halfHeight-t.y})):[]);
  this.hull?.follow(e);
  for(const t of this.tanks.values()){
   if(t.falling)continue;   // with a part of its bridge (rubble.js)
   const dx=e.x-t.x,ds=e.s-t.s,distance=Math.hypot(dx,ds);if(distance>TANKS.sees*1.5&&!t.last)continue;
   if(this.crushes(e,t,dx,ds)){this.crush(e,t);continue;}
   t.cooldown=Math.max(0,t.cooldown-dt);t.recoil=Math.max(0,t.recoil-dt*4);
   const sees=!e.lost&&distance<TANKS.sees&&blocked(around,{x:t.x,s:t.s,y:t.y+TANKS.muzzle.height},{x:e.x,s:e.s,y:e.y})===null;
   t.seen=sees?t.seen+dt:0;if(sees)t.last={x:e.x,s:e.s,left:TANKS.remembers};else if(t.last&&(t.last.left-=dt)<=0)t.last=null;
   this.drive(t,distance,sees,dt,e);
   if(!sees){stabilizeTurret(t,t.last?headingTo(t,t.last):t.yaw,TANK_CREW.turretRate*(t.last?1:.5),dt);if(!t.last)raise(t,0,dt);continue;}
   if(t.seen<TANKS.notice)continue;
   // Where a shell fired now would meet it, if it flies on as it does.
   const muzzles=raisedMuzzles(t),mean=k=>muzzles.reduce((sum,m)=>sum+m[k],0)/muzzles.length,pose={x:mean('x'),s:mean('s'),y:mean('y'),yaw:t.yaw+t.turretYaw};
   const meets=intercept(pose,{x:e.x,s:e.s,y:e.y+TANKS.aimAbove},{x:-Math.sin(e.yaw)*e.speed,s:Math.cos(e.yaw)*e.speed,y:e.apart?0:e.vy});if(!meets)continue;
   const aim=misjudged(t,e,meets);
   const pitch=Math.max(-.1,Math.min(TANK_CREW.maxPitch,Math.atan2(aim.y-pose.y,Math.hypot(aim.x-pose.x,aim.s-pose.s))));
   stabilizeTurret(t,headingTo(pose,aim),TANK_CREW.turretRate,dt);raise(t,pitch,dt);
   if(Math.abs(pitch-t.pitch)>TANK_CREW.aimWithin)continue;
   const shells=fireTank(t,{pose,muzzles,aim,craft:true,trackedSeconds:t.seen-TANKS.notice,clear:(from,to)=>blocked(around,from,to)===null});
   this.bolts.push(...shells);if(shells.length)this.events.push({type:'fire',x:t.x,s:t.s,y:t.y,boss:t.boss});
  }
  this.bolts=this.bolts.filter(b=>{
   const to={...b,x:b.x+b.vx*dt,s:b.s+b.vs*dt,y:b.y+b.vy*dt},surface=met(around,b,to),wall=surface?.t??null,craft=e.lost?null:this.hull?this.hull.struck(b,to):strikes(e,b,to);
   const t=craft!==null&&(wall===null||craft<=wall)?craft:wall;
   if(t!==null){
    const at={x:b.x+(to.x-b.x)*t,s:b.s+(to.s-b.s)*t,y:b.y+(to.y-b.y)*t};this.events.push({type:'hit',craft:t===craft,...at,from:{x:b.x,s:b.s,y:b.y},normal:t===craft?null:surface.normal});
    if(t===craft)wound(e,TANKS.harm,Math.sign((at.x-e.x)*Math.cos(e.yaw)+(at.s-e.s)*Math.sin(e.yaw)));return false;
   }
   Object.assign(b,{x:to.x,s:to.s,y:to.y});b.life-=dt;return b.life>0;
  });
 }
 /** The end of a tank, by the craft: under its feet, or with a bridge. */
 crush(e,t){
  this.tanks.delete(t.id);this.crushed.add(t.id);if(!e.lost)repair(e,t.boss?TANKS.crush.superRepair:TANKS.crush.repair);this.events.push({type:'crush',tank:t,x:t.x,s:t.s,y:t.y});
 }
 /** Up and down its run on patrol; as near as the run goes to what it is after. */
 drive(t,distance,sees,dt,e){
  let want=0;
  if(t.run){
   // `on`: how far along its run it is, and wants to be. It turns at each corner on the way.
   const end=runLength(t.run),on=t.on??=alongRun(t.run,t).on;
   const standOff=aimingDistance(e.y+TANKS.aimAbove-t.y-TANKS.muzzle.height,TANKS.muzzle.reach)+TANK_CREW.roomMeters;
   let goal=t.last&&!t.stands&&!(sees&&distance<Math.max(TANKS.closeEnough,standOff))?alongRun(t.run,t.last).on:t.last||t.stands?null:t.towards*end;
   // Too high above it to aim at: away, to the end of its run that is farther off.
   if(sees&&distance<standOff-(t.backing?0:TANK_CREW.roomMeters)){
    t.backing=true;const [a,z]=[t.run[0],t.run.at(-1)].map(p=>Math.hypot(p.x-e.x,p.s-e.s));goal=z>a?end:0;
   }else t.backing=false;
   if(goal!==null&&!t.last&&Math.abs(goal-on)<1.5){t.towards=1-t.towards;goal=t.towards*end;}
   if(goal!==null&&Math.abs(goal-on)>1.5){
    let d=0,next=goal;for(let i=1;i<t.run.length-1;i++){d+=Math.hypot(t.run[i].x-t.run[i-1].x,t.run[i].s-t.run[i-1].s);if((d-on)*(goal-on)>0&&Math.abs(d-on)>.3&&Math.abs(d-on)<Math.abs(next-on))next=d;}
    const p=placeOn(t.run,next),corner=next!==goal;
    want=steerTank(t,headingTo(t,p),Math.abs(next-on)+(corner?1.5:0),{maxSpeed:t.last?TANKS.pursueSpeed:TANKS.patrolSpeed},dt);
   }
  }
  throttleTank(t,want,dt);
  if(!t.speed)return;
  // Never off its run: a bridge has edges.
  const to=alongRun(t.run,{x:t.x-Math.sin(t.yaw)*t.speed*dt,s:t.s+Math.cos(t.yaw)*t.speed*dt});t.x=to.x;t.s=to.s;t.on=to.on;
 }
 /** The highest tank a stomp from here would come down on, or null. */
 under(e){
  let best=null;for(const t of this.tanks.values())if(!t.falling&&t.y<=e.y-CRAFT.halfHeight+1&&(!best||t.y>best.y)&&this.covers(e,t,e.x-t.x,e.s-t.s))best=t;return best;
 }
 crushes(e,t,dx,ds){
  if(e.lost||e.apart)return false;const feet=e.y-CRAFT.halfHeight-t.y;if(feet<-1||feet>TANKS.crush.above)return false;
  return this.covers(e,t,dx,ds);
 }
 covers(e,t,dx,ds){
  const across=dx*Math.cos(e.yaw)+ds*Math.sin(e.yaw),along=-dx*Math.sin(e.yaw)+ds*Math.cos(e.yaw);
  return Math.abs(across)<CRAFT.halfWidth+TANKS.size.halfWidth*.5&&Math.abs(along)<CRAFT.halfDepth+TANKS.size.halfLength;
 }
}
function raise(t,pitch,dt){const most=TANKS.elevate*dt;t.pitch+=Math.max(-most,Math.min(most,pitch-t.pitch));}
