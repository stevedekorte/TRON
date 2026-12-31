// Fast Recognizers lean into turns as if they hung on a string from a point a little above
// them: the centrifugal force carries the body outward, a moment behind the turn. The
// motion is fully damped: it comes back level without rocking. Slower ones stay level.
//
// `e.roll` (radians, positive: swung to its right, as in a left turn) is the string's angle.
// It shapes where the craft is drawn and where shots hit it, not how it flies: e.x, e.y,
// e.s stay the hanging-straight position. Collisions with walls and vehicles use that
// level hull, so a craft is held straight where the swinging one would not fit.
import {clamp} from '../game/config.js';
import {leanPiloted} from './recognizer-pilot.js';
import {worldFor} from '../levels/scenario.js';
import {groundAt} from '../levels/ground.js';
import {AIR_HULL,aircraftPoseClear} from './maneuver-geometry.js';

// The pivot is the film's (docs/_index.md, 0:45:19-0:45:21). The film's craft rocks once past
// level; here that read as a pendulum, so the damping is full.
export const SWING=Object.freeze({
 pivotMeters:6,                // the string's top, above the craft's origin: just over its crown (5.2 m)
 straightSpeed:24,fullSpeed:45,// m/s: level below the first, all of the lean from the second
 pull:.6,                      // share of the real centrifugal force; hard turns ease towards maxRadians
 maxRadians:.49,               // 28 degrees
 frequency:2.6,                // rad/s: how promptly it leans and levels
 damping:1,                    // of critical: no rocking back and forth
 heldFrequency:5,              // held straight (stomping, landing, between walls): quickly
 maxAcceleration:60,           // m/s^2: harder than this is a crash or a jump, not flight
 wallMeters:10,dipMeters:3,    // room the swinging legs need beyond the level hull
 groundMeters:8,               // soles this high: room for the whole swing; none on the ground
});
const GRAVITY=9.81;

/** How far the craft is from hanging straight below its pivot: {across (to its right), up}, in metres. */
export const swingOffset=roll=>({across:SWING.pivotMeters*Math.sin(roll||0),up:SWING.pivotMeters*(1-Math.cos(roll||0))});
/** Where a swinging craft's origin is in the world. */
export function swungPosition(e){
 const {across,up}=swingOffset(e.roll);
 return {x:e.x+Math.cos(e.yaw)*across,y:e.y+up,s:e.s+Math.sin(e.yaw)*across};
}

// How much of the swing there is room for, 0 to 1.
function freedom(e){
 if(e.attack||(e.stomp&&!e.stomp.moving)||e.dormant)return 0;
 const world=worldFor(e);
 const soles=e.y-AIR_HULL.bottom;
 // Above the walls there is always room; lower down, only well clear of them.
 if(soles-SWING.dipMeters<world.WALL_HEIGHT&&!aircraftPoseClear(e,null,SWING.wallMeters,world))return 0;
 return clamp((soles-groundAt(world,e.x,e.s))/SWING.groundMeters,0,1);
}

/** Once every step, after the Recognizers have moved. */
export function updateRecognizerSwing(recognizers,dt){
 for(const e of recognizers){
  const vx=e.vx||0,vs=e.vs||0,last=e.swingVelocity??{x:vx,s:vs};e.swingVelocity={x:vx,s:vs};
  if(e.state==='destroyed'||e.teleport)continue;
  // Under a pilot's hand it leans as he steers it.
  if(e.piloted){leanPiloted(e,dt,freedom(e));e.rollVelocity=0;continue;}
  e.pitch=0;
  const ax=(vx-last.x)/dt,as=(vs-last.s)/dt,speed=Math.hypot(vx,vs);
  const t=clamp((speed-SWING.straightSpeed)/(SWING.fullSpeed-SWING.straightSpeed),0,1);
  let pull=0;
  // Accelerating to its left throws the body to its right.
  if(t&&Math.hypot(ax,as)<=SWING.maxAcceleration)pull=-(ax*Math.cos(e.yaw)+as*Math.sin(e.yaw))*SWING.pull*t*t*(3-2*t);
  const roll=e.roll||0,rate=e.rollVelocity||0;
  if(Math.abs(pull)<.01&&Math.abs(roll)<1e-4&&Math.abs(rate)<1e-4){e.roll=e.rollVelocity=0;continue;}
  const room=freedom(e),held=room===0,target=SWING.maxRadians*Math.tanh(pull/GRAVITY/SWING.maxRadians)*room;
  const w=held?SWING.heldFrequency:SWING.frequency,damping=held?1:SWING.damping;
  e.rollVelocity=rate+(w*w*(target-roll)-2*damping*w*rate)*dt;
  e.roll=roll+e.rollVelocity*dt;
  if(Math.abs(e.roll)>SWING.maxRadians){e.roll=Math.sign(e.roll)*SWING.maxRadians;e.rollVelocity=0;}
 }
}
