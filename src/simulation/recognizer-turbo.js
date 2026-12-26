// Enemy Recognizers' turbo: a short burst to close a long gap to Clu, then a recharge.
// It is decided from the craft's own memory of him (a sighting or a radio report), never
// from where he really is. (A Recognizer Clu flies uses his tank's turbo: recognizer-pilot.js.)
import {angleDelta,clamp} from '../game/config.js';
import {worldFor} from '../levels/scenario.js';
import {AIR_HULL} from './maneuver-geometry.js';

export const RECOGNIZER_TURBO=Object.freeze({
 speedMultiplier:1.6,          // 34 to 55 m/s in pursuit: about Clu's own turbo
 thrustMultiplier:2,turnMultiplier:1.35,
 seconds:5,rechargeSeconds:25,
 startSeconds:3,               // charge needed before it starts another burst
 startMeters:150,stopMeters:80,// from where it believes Clu is; it brakes in good time for a stomp
 freshSeconds:8,               // age of the sighting it will rush to
 startAngle:.6,                // rad: it faces him, more or less
});

/** Each step, before the craft steers. `pursuing`: it is free to chase. */
export function updateRecognizerTurbo(e,now,dt,pursuing=true){
 const c=RECOGNIZER_TURBO,charge=e.turboCharge??c.seconds,m=e.memory;
 const distance=m?Math.hypot(m.x-e.x,m.s-e.s):0;
 const able=pursuing&&m&&!e.targetGone&&!e.attack&&e.spotlight?.phase!=='acquire'&&now-m.seenAt<=c.freshSeconds&&e.health>1
  &&e.y-AIR_HULL.bottom>=worldFor(e).WALL_HEIGHT;
 e.turbo=!!able&&(e.turbo
  ?charge>0&&distance>c.stopMeters
  :charge>=c.startSeconds&&distance>c.startMeters&&Math.abs(angleDelta(e.yaw,-Math.atan2(m.x-e.x,m.s-e.s)))<c.startAngle);
 e.turboCharge=clamp(charge+(e.turbo?-dt:dt*c.seconds/c.rechargeSeconds),0,c.seconds);
}
/** Top speed, with the turbo if it is on. */
export const turboSpeed=(e,speed)=>e.turbo?speed*RECOGNIZER_TURBO.speedMultiplier:speed;
/** The craft's flight settings with the turbo's thrust and turning. */
export const turboFlight=flight=>({...flight,acceleration:flight.acceleration*RECOGNIZER_TURBO.thrustMultiplier,
 turnRate:flight.turnRate*RECOGNIZER_TURBO.turnMultiplier,turnAcceleration:flight.turnAcceleration*RECOGNIZER_TURBO.turnMultiplier});
