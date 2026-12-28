// How a Recognizer flies under a pilot's hand, wherever it is: the stolen one in Clu's game
// (recognizer-pilot.js) and the one in the canyons (src/canyon/flight.js). Each game makes a
// RecognizerFlight, and keeps for itself what depends on its own ground: what is solid, and
// what a blow does. The craft stay plain data, which can be copied from step to step.
//
// `input`: {throttle, steer, strafe (sideways, + right), lift}: -1 to 1.
import {clamp} from '../game/config.js';

export const RECOGNIZER_FLIGHT=Object.freeze({
 maxSpeed:45,reverseSpeed:10,acceleration:28,drag:.6,stopSpeed:.5,   // m/s, m/s, m/s², 1/s; coasting slower than this is standing still
 turboSpeed:2.5,turboAcceleration:2.5,turboEase:45,                  // times the normal; back to it after a turbo, m/s²
 turnRate:1.1,turnResponse:5,                                        // rad/s; how promptly it answers, 1/s
 strafeSpeed:16,strafeResponse:2.6,                                   // m/s; 1/s
 climbRate:18,climbResponse:4,                                       // m/s; 1/s
 lean:Object.freeze({roll:.34,strafe:.24,most:.45,pitch:.16,response:2.6}),   // rad, into turns, into strafing, both at the most, and with thrust; 1/s: no rocking
 stomp:Object.freeze({foldSeconds:.3,dropAcceleration:85,holdSeconds:.5,unfoldSeconds:.5}),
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
 /** How it hangs, {roll, pitch}: into its turns and the way it strafes, the more the faster it flies on (standing still it stays level), and with its thrust. `room`: 0 held straight, to 1. */
 lean({roll=0,pitch=0},{rudder,speed,acceleration,slide=0},dt,room=1){
  const L=this.leaning,k=1-Math.exp(-L.response*dt),pace=Math.min(1,Math.abs(speed)/this.maxSpeed),into=clamp(rudder*L.roll+slide/this.strafeSpeed*L.strafe,-L.most,L.most);
  return {roll:roll+(-into*pace*room-roll)*k,pitch:pitch+(-clamp(acceleration/this.acceleration,-1,1)*L.pitch*room-pitch)*k};
 }
 /**
  * One step of a stomp: the legs fold, it drops, it stays a moment. `craft`: {stomp, fold, vy};
  * `drop(dy)`: lets it down by up to dy, and says 'landed' or 'stopped' (on something else) when it is.
  * Returns 'landed' in the step in which it comes down. craft.stomp is null once it is over.
  */
 stomping(craft,dt,drop,quick=1){
  const S=this.stomp,st=craft.stomp;
  if(st.phase==='fold'){craft.fold=Math.min(1,(craft.fold||0)+dt*quick/S.foldSeconds);if(craft.fold>=1)st.phase='drop';return null;}
  if(st.phase==='drop'){
   const before=craft.vy;craft.vy-=S.dropAcceleration*dt;
   const end=drop(-(before+craft.vy)*.5*dt);if(!end)return null;
   st.phase='hold';st.time=0;craft.vy=0;return end;
  }
  st.time+=dt;if(st.time>=S.holdSeconds/quick)craft.stomp=null;
  return null;
 }
}
