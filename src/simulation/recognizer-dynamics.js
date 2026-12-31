// How a Recognizer flies under a pilot's hand, wherever it is: the stolen one in Clu's game
// (recognizer-pilot.js) and the one in the canyons (src/canyon/flight.js). Each game makes a
// RecognizerFlight, and keeps for itself what depends on its own ground: what is solid, and
// what a blow does. The craft stay plain data, which can be copied from step to step.
//
// `input`: {throttle, steer, strafe (sideways, + right), lift}: -1 to 1.
import {clamp} from '../game/config.js';

// The legs' fold before a stomp, as in the film's first one, over Clu (0:06:45–0:06:46): 33 frames.
// They set off gently, turn ever faster and stop dead as they meet; half round after 62% of the time.
export const LEG_FOLD=Object.freeze({seconds:1.38,quickening:1.45});
/** How far round the legs are, 0–1, when `fold` (0–1) of the time has passed. */
export const foldTurn=fold=>clamp(fold,0,1)**LEG_FOLD.quickening;
export const RECOGNIZER_FLIGHT=Object.freeze({
 maxSpeed:45,reverseSpeed:10,acceleration:28,drag:.6,stopSpeed:.5,   // m/s, m/s, m/s², 1/s; coasting slower than this is standing still
 turboSpeed:2.5,turboAcceleration:2.5,turboEase:45,                  // times the normal; back to it after a turbo, m/s²
 turnRate:1.1,turnResponse:5,                                        // rad/s; how promptly it answers, 1/s
 strafeSpeed:16,strafeResponse:2.6,                                   // m/s; 1/s
 climbRate:18,climbResponse:4,                                       // m/s; 1/s
 lean:Object.freeze({roll:.34,pitch:.16,response:2.6}),              // rad, into turns and with thrust; 1/s: no rocking. Strafing leaves it level
 // While its legs fold it keeps over the tank it was over when it began, and drops on as it then moves, at up to `followSpeed`, m/s: as the film's glides on.
 stomp:Object.freeze({foldSeconds:LEG_FOLD.seconds,dropAcceleration:85,holdSeconds:.5,unfoldSeconds:.5,followSpeed:25,
  // Begun in flight it doesn't stop: it flies on as the legs fold and it drops, and on again from the ground.
  moving:Object.freeze({
   fromSpeed:6,        // m/s: slower than this, and with no thrust, it is done standing, as above
   dropControl:.35,    // of its thrust and steering while it drops
   homeWithin:14,      // m: a tank it would miss by less than this it is drawn to
   homeSpeed:16,       // m/s: how fast, at most
   keep:.8,            // of its speed, after the blow
   holdSeconds:.12,    // on the ground
  })}),
});
export class RecognizerFlight{
 constructor(settings={}){const {lean,stomp,...rest}=RECOGNIZER_FLIGHT;Object.assign(this,rest,{leaning:lean,stomp},settings);Object.freeze(this);}
 /** The rudder after a step: -1 to 1. + turns right. Heading changes by -rudder*turnRate*dt. */
 rudder(now,input,dt,control=1){
  const want=clamp(input.steer||0,-1,1)*control;
  return now+(want-now)*Math.min(1,this.turnResponse*dt);
 }
 /** Its speed after a step. */
 speed(now,input,dt,{boosting=false,control=1}={}){
  const throttle=clamp(input.throttle||0,-1,1)*control,boost=boosting&&throttle>0;
  let v=now+throttle*this.acceleration*(boost?this.turboAcceleration:1)*dt;
  if(!throttle){v*=Math.exp(-this.drag*dt);if(Math.abs(v)<this.stopSpeed)v=0;}
  return clamp(v,-this.reverseSpeed,boost?this.maxSpeed*this.turboSpeed:Math.max(this.maxSpeed,now-this.turboEase*dt));
 }
 /** Its speed sideways after a step, + to the right. */
 strafe(now,input,dt,control=1){
  const v=now+(clamp(input.strafe||0,-1,1)*this.strafeSpeed*control-now)*(1-Math.exp(-this.strafeResponse*dt));
  return !input.strafe&&Math.abs(v)<.05?0:v;
 }
 /** Its climb after a step, m/s. `quick`: how much faster than normal it climbs. */
 climb(now,input,dt,quick=1){
  const lift=clamp(input.lift||0,-1,1);return now+(lift*this.climbRate*(lift>0?quick:1)-now)*Math.min(1,this.climbResponse*dt);
 }
 /** How it hangs, {roll, pitch}: into its turns, the more the faster it flies on (standing still it stays level), and with its thrust; not into strafing. `room`: 0 held straight, to 1. */
 lean({roll=0,pitch=0},{rudder,speed,acceleration},dt,room=1){
  const L=this.leaning,k=1-Math.exp(-L.response*dt),pace=Math.min(1,Math.abs(speed)/this.maxSpeed),into=rudder*L.roll;
  return {roll:roll+(-into*pace*room-roll)*k,pitch:pitch+(-clamp(acceleration/this.acceleration,-1,1)*L.pitch*room-pitch)*k};
 }
 /** Where a craft whose legs fold is after a step, {x, s}, to keep over the tank found `under()` it as it began; null: where it was. It drops with the speed it then has. */
 follow(craft,under,dt){
  const st=craft.stomp;if(st?.moving)return null;if(st?.phase==='drop'&&st.glide)return {x:craft.x+st.glide.x*dt,s:craft.s+st.glide.s*dt};if(st?.phase!=='fold')return null;
  if(st.over===undefined){const tank=under();st.over=tank?{tank,dx:craft.x-tank.x,ds:craft.s-tank.s}:null;}
  if(!st.over)return null;
  const {tank,dx,ds}=st.over,x=tank.x+dx-craft.x,s=tank.s+ds-craft.s,l=Math.hypot(x,s),k=Math.min(1,this.stomp.followSpeed*dt/(l||1));
  st.glide={x:x*k/dt,s:s*k/dt};return {x:craft.x+x*k,s:craft.s+s*k};
 }
 /** A stomp begins, standing or in flight. */
 beginStomp(craft,input,speed){craft.stomp={phase:'fold',moving:speed>=this.stomp.moving.fromSpeed||!!input.throttle||!!input.strafe};}
 /** Its thrust and steering in a stomp in flight, as a share of normal. */
 stompControl(craft){return craft.stomp?.phase==='drop'?this.stomp.moving.dropControl:1;}
 /** How long until it lands `height` m below, if it stomps now or is stomping, s. */
 landsIn(craft,height,quick=1){
  const S=this.stomp,falling=craft.stomp?.phase==='drop',v=falling?Math.max(0,-craft.vy):0;
  return (falling?0:(1-(craft.fold||0))*S.foldSeconds/quick)+(Math.sqrt(v*v+2*S.dropAcceleration*Math.max(0,height))-v)/S.dropAcceleration;
 }
 /**
  * How far a stomp in flight is drawn aside in this step, {x, s}, to come down on a tank it would
  * nearly hit; or null. `velocity`: its own, {x, s}; `tanks`: [{x, s, vx, vs, height (below its soles)}].
  */
 home(craft,velocity,tanks,dt,quick=1){
  const st=craft.stomp,M=this.stomp.moving;if(!st?.moving||st.phase==='hold')return null;
  let best=null;
  for(const t of tanks){
   if(t.height<0)continue;
   const time=Math.max(dt,this.landsIn(craft,t.height,quick)),x=t.x+t.vx*time-craft.x-velocity.x*time,s=t.s+t.vs*time-craft.s-velocity.s*time,miss=Math.hypot(x,s);
   if(miss<=M.homeWithin&&(!best||miss<best.miss))best={x,s,miss,time};
  }
  if(!best||!best.miss)return null;
  const k=Math.min(1/best.time,M.homeSpeed/best.miss)*dt;return {x:best.x*k,s:best.s*k};
 }
 /**
  * One step of a stomp: the legs fold, it drops, it stays a moment. `craft`: {stomp, fold, vy};
  * `drop(dy)`: lets it down by up to dy, and says 'landed' or 'stopped' (on something else) when it is.
  * Returns 'landed' in the step in which it comes down. craft.stomp is null once it is over.
  */
 stomping(craft,dt,drop,quick=1){
  const S=this.stomp,st=craft.stomp;
  if(st.phase==='fold'){craft.fold=Math.min(1,(craft.fold||0)+dt*quick/S.foldSeconds);if(craft.fold>=1){st.phase='drop';craft.vy=Math.min(0,craft.vy);}return null;}
  if(st.phase==='drop'){
   const before=craft.vy;craft.vy-=S.dropAcceleration*dt;
   const end=drop(-(before+craft.vy)*.5*dt);if(!end)return null;
   st.phase='hold';st.time=0;craft.vy=0;return end;
  }
  st.time+=dt;if(st.time>=(st.moving?S.moving:S).holdSeconds/quick)craft.stomp=null;
  return null;
 }
}
