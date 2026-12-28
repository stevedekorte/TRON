// Recognizers are solid to other vehicles: tanks (Clu's and the enemy's) and each
// other. A collision above a walking pace leaves both severely damaged or destroyed.
// A stomping Recognizer is braced for it: it takes no damage, only what it lands on
// does. (A stomp on Clu's tank is resolveCrush's, in crush.js; Clu's own stomp on
// tanks is impact's, in recognizer-pilot.js.)
import {worldFor} from '../levels/scenario.js';
import {groundAt} from '../levels/ground.js';
import {RECOGNIZER_SCALE,clamp} from '../game/config.js';
import {damageVehicle,fullHealth,isLive} from './vehicle-damage.js';
import {TANK_BOXES,recognizerBoxes} from './debris-damage.js';
import {hostileAct} from './disguise.js';

export const COLLISION=Object.freeze({
 minSpeed:6,                // m/s of closing speed: below it the vehicles only block each other
 destroySpeed:30,           // m/s: at and above it both are destroyed outright
 minDamage:2/3,             // of full health, at minSpeed; rises to all of it at destroySpeed
 recontactSeconds:1,
 bounce:.25,                // of the closing speed, back the way it came
 reachMeters:20*RECOGNIZER_SCALE+8,   // centres farther apart than this can't touch a tank
});

const stomping=e=>!!e.stomp||['fold','drop','hold'].includes(e.attack?.phase);
const dropping=e=>e.stomp?.phase==='drop'||e.attack?.phase==='drop';

// A vehicle as upright boxes: each a rectangle in (x, s) and a height range.
function solids(run,v){
 const ground=v===run||v.kind==='ground',base=ground?groundAt(worldFor(run),v.x,v.s,v.groundY??null):v.y;
 const c=Math.cos(v.yaw),n=Math.sin(v.yaw);
 return (ground?TANK_BOXES:recognizerBoxes(v)).map(({center:[x,y,z],half:[hx,hy,hz]})=>({
  x:v.x+c*x+n*z,s:v.s+n*x-c*z,axes:[[c,n],[n,-c]],half:[hx,hz],bottom:base+y-hy,top:base+y+hy}));
}
function boxesOverlap(a,b){
 if(a.top<b.bottom||b.top<a.bottom)return false;
 const dx=b.x-a.x,ds=b.s-a.s,reach=(box,[ax,as])=>box.axes.reduce((sum,[x,s],i)=>sum+Math.abs(x*ax+s*as)*box.half[i],0);
 return [...a.axes,...b.axes].every(axis=>Math.abs(dx*axis[0]+ds*axis[1])<=reach(a,axis)+reach(b,axis));
}
/** Where two vehicles touch ({x, y, s}), or null. */
export function vehicleContact(run,a,b){
 for(const p of solids(run,a))for(const q of solids(run,b))if(boxesOverlap(p,q))
  return {x:(p.x+q.x)/2,s:(p.s+q.s)/2,y:(Math.max(p.bottom,q.bottom)+Math.min(p.top,q.top))/2};
 return null;
}
const velocity=(run,v)=>v===run?{x:-Math.sin(run.yaw)*run.speed,s:Math.cos(run.yaw)*run.speed,y:0}:{x:v.vx||0,s:v.vs||0,y:v.kind==='ground'?0:v.vy||0};
const middle=(run,v)=>v===run||v.kind==='ground'?groundAt(worldFor(run),v.x,v.s,v.groundY??null)+1.5:v.y-7*RECOGNIZER_SCALE;

function collide(run,e,other){
 const ram=other===run&&run.recognizerRam?.id===e.id?run.recognizerRam.speed:0;
 const at=vehicleContact(run,e,other);if(!at)return;
 // Clu's stomped tank is resolveCrush's.
 if(other===run&&stomping(e))return;
 const a=velocity(run,e),b=velocity(run,other);
 const dx=other.x-e.x,ds=other.s-e.s,dy=middle(run,other)-middle(run,e),length=Math.hypot(dx,ds,dy)||1;
 const approaching=((a.x-b.x)*dx+(a.s-b.s)*ds+(a.y-b.y)*dy)/length;
 if(approaching<=.01&&!ram)return;
 const closing=Math.max(ram,Math.hypot(a.x-b.x,a.s-b.s,a.y-b.y));
 const braced=[stomping(e),stomping(other)];
 if(closing>=COLLISION.minSpeed&&run.time>=(e.nextCollisionAt||0)&&run.time>=(other.nextCollisionAt||0)){
  e.nextCollisionAt=other.nextCollisionAt=run.time+COLLISION.recontactSeconds;
  const share=clamp(COLLISION.minDamage+(1-COLLISION.minDamage)*(closing-COLLISION.minSpeed)/(COLLISION.destroySpeed-COLLISION.minSpeed),0,1);
  // Anything Clu drives or flies into is his kill.
  const credit=other===run||!!e.piloted||!!other.piloted;
  if(!braced[0])damageVehicle(run,e,share*fullHealth(run,e),at,{source:'collision',credit});
  if(!braced[1])damageVehicle(run,other,share*fullHealth(run,other),at,{source:'collision',credit});
  if(e.piloted||other.piloted)run.impact=1;
  // Ramming one of the enemy gives the stolen craft away; being stomped by one is no news to them.
  const stolen=e.piloted?e:other.piloted?other:null;
  if(stolen&&other!==run&&!stomping(stolen===e?other:e))hostileAct(run,stolen);
 }
 // Survivors stop each other. A dropping Recognizer goes through what it crushes.
 if(!dropping(e))stop(run,e,-dx/length,-ds/length,closing);
 if(!dropping(other))stop(run,other,dx/length,ds/length,closing);
}
// Hold a vehicle where it was before this step, and send it back the way it came.
function stop(run,v,awayX,awayS,closing){
 if(!isLive(run,v))return;
 if(v===run){run.speed=0;return;}
 if(v.kind==='ground'){v.x-=(v.vx||0)*run.collisionStep;v.s-=(v.vs||0)*run.collisionStep;v.speed=0;v.vx=v.vs=0;return;}
 if(v.piloted){
  if(v.pilotFrom)Object.assign(v,v.pilotFrom);
  for(const part of ['pilotSpeed','pilotSlide'])v[part]=-Math.sign(v[part]||0)*Math.min(PILOT_REBOUND,Math.abs(v[part]||0)*COLLISION.bounce);
  v.vy=0;return;
 }
 if(v.dormant)return;
 v.vx=awayX*closing*COLLISION.bounce;v.vs=awayS*closing*COLLISION.bounce;
}
const PILOT_REBOUND=10;

/** Every step, after all vehicles have moved. */
export function updateRecognizerCollisions(run,dt){
 run.collisionStep=dt;
 const craft=run.recognizers.filter(e=>isLive(run,e));
 for(let i=0;i<craft.length;i++){
  const e=craft[i];
  for(const other of [run,...run.enemyTanks,...craft.slice(i+1)]){
   if(!isLive(run,e))break;
   if(!isLive(run,other)||Math.abs(other.x-e.x)>2*COLLISION.reachMeters||Math.abs(other.s-e.s)>2*COLLISION.reachMeters)continue;
   if(stomping(other)&&!stomping(e))collide(run,other,e);else collide(run,e,other);
  }
 }
 run.recognizerRam=null;
}
