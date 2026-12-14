// Clu takes over a Recognizer (Clu's game). While cloaked (the cloak power-up,
// dead-ends.js), driving the tank into a Recognizer whose feet are on the ground
// (a parked one at a dead end, or one at the bottom of a stomp) puts Clu at its
// controls. His tank waits, powered down, where he left it.
//
// Flying it, with the tank's keys:
//   forward / reverse    thrust along its heading
//   turn left / right    turn
//   aim up / aim down    climb / descend (I / K)
//   fire                 stomp: fold the legs and drop, crushing enemy tanks underneath
//   leave (E)            Clu goes back to his tank; the Recognizer is left parked where it is
//
// The enemy don't notice a stolen Recognizer: it isn't one of theirs to watch any
// more (recognizers.js skips it), and they keep hunting for Clu's tank. If the
// Recognizer is destroyed with Clu in it, Clu is lost; if his tank is destroyed,
// he is lost too (the round ends as usual).
import {worldFor} from '../levels/scenario.js';
import {groundAt} from '../levels/ground.js';
import {CRUSH} from './crush.js';
import {aircraftPoseClear} from './maneuver-geometry.js';
import {TACTICAL} from '../game/tactical.js';
import {RECOGNIZER_TINTS} from '../game/recognizer-appearance.js';
import {PARKED_RECOGNIZER} from './recognizers.js';
import {clamp,RECOGNIZER_SCALE} from '../game/config.js';

export const PILOT=Object.freeze({
 touchMeters:8,              // tank centre to the Recognizer's folded legs, to take it over
 columnRadius:3,             // the folded legs on the ground: solid for the tank
 groundedMeters:3,           // feet this close to the ground count as touchable
 maxSpeed:45,reverseSpeed:10,acceleration:28,drag:.6,
 turnRate:1.1,               // rad/s
 climbRate:18,climbResponse:4,
 ceilingAboveWalls:70,       // highest the soles may go above the wall tops
 foldSeconds:.5,stompFoldSeconds:.3,stompHoldSeconds:.5,
 tint:RECOGNIZER_TINTS.red,eyeColor:0xff4a1c,
});

const cloaked=run=>(run.cloakUntil??0)>run.time;
const floorUnder=e=>CRUSH.soleHeight+groundAt(worldFor(e),e.x,e.s);
const grounded=e=>e.y-floorUnder(e)<=PILOT.groundedMeters;
const available=e=>!e.teleport&&!e.piloted&&!['destroyed','materializing'].includes(e.state);
/** Recognizers standing on the ground, solid to the tank. */
export const groundedRecognizers=run=>(run.recognizers||[]).filter(e=>available(e)&&grounded(e));
export const pilotedRecognizer=run=>run.pilot?run.recognizers.find(e=>e.id===run.pilot.id)??null:null;

/** Cloaked Clu touching a grounded Recognizer takes it over. Returns it, or null. */
export function tryCapture(run){
 if(run.pilot||run.crushed||run.teleport||run.transferActive||!cloaked(run))return null;
 const e=groundedRecognizers(run).find(e=>Math.hypot(e.x-run.x,e.s-run.s)<=PILOT.touchMeters);
 if(!e)return null;
 run.pilot={id:e.id,since:run.time};
 Object.assign(e,{piloted:true,dormant:false,attack:null,memory:null,canSee:false,spotlight:null,goal:null,state:'piloted',
  tintColor:PILOT.tint,eyeColor:PILOT.eyeColor,pilotSpeed:0,pilotStomp:null,vx:0,vs:0,vy:0,yawVelocity:0});
 run.speed=0;run.cruiseThrottle=false;run.turboRemaining=0;run.leaveWasDown=true;run.stompWasDown=true;
 run.events.push({type:'recognizerCaptured',id:e.id,x:e.x,y:e.y,s:e.s});
 return e;
}

/** Clu leaves the Recognizer: back in his tank; it stays parked where it is. */
export function leaveRecognizer(run){
 const e=pilotedRecognizer(run);run.pilot=null;
 if(!e)return;
 Object.assign(e,{piloted:false,dormant:e.state!=='destroyed',state:e.state==='destroyed'?'destroyed':'wander',eyeColor:PARKED_RECOGNIZER.eyeColor,
  pilotSpeed:0,pilotStomp:null,memory:null,canSee:false,vx:0,vs:0,vy:0,nextAttack:run.time+CRUSH.cooldown});
 delete e.tintColor;
 run.events.push({type:'recognizerLeft',id:e.id,x:e.x,y:e.y,s:e.s});
}

// Move to a pose if the hull has room there (walls below the craft's feet don't matter).
// Each step is under a metre, less than any wall's thickness. Climbing is always
// allowed: it can only lift the hull clear of walls (a parked Recognizer can sit
// closer to a dead end's walls than the flying clearance).
function tryMove(e,p){
 const next={x:e.x,s:e.s,y:e.y,yaw:e.yaw,...p};
 const climbing=next.x===e.x&&next.s===e.s&&next.yaw===e.yaw&&next.y>=e.y;
 if(climbing||aircraftPoseClear(next,null,TACTICAL.clearance,worldFor(e))){Object.assign(e,p);return true;}
 return false;
}

function stomp(run,e,dt){
 const st=e.pilotStomp,floor=floorUnder(e);
 e.vx=e.vs=0;e.pilotSpeed=0;
 if(st.phase==='fold'){
  e.fold=Math.min(1,e.fold+dt/PILOT.stompFoldSeconds);
  if(e.fold>=1)st.phase='drop';
  return;
 }
 if(st.phase==='drop'){
  const before=e.vy;e.vy-=CRUSH.dropAcceleration*dt;
  const y=Math.max(floor,e.y+(before+e.vy)*.5*dt);
  // Over a wall the drop ends on its top, harmlessly.
  if(!tryMove(e,{y})){st.phase='hold';st.started=run.time;e.vy=0;return;}
  if(e.y<=floor+1e-6){st.phase='hold';st.started=run.time;e.vy=0;impact(run,e);}
  return;
 }
 if(run.time-st.started>=PILOT.stompHoldSeconds)e.pilotStomp=null;
}

// The stomp lands: enemy tanks under the feet are crushed.
function impact(run,e){
 const ground=groundAt(worldFor(e),e.x,e.s);
 run.events.push({type:'hit',subject:'surface',x:e.x,y:ground+.2,s:e.s,normal:{x:0,y:1,z:0},source:'stomp'});
 for(const t of run.enemyTanks){
  if(t.teleport||t.state==='destroyed'||t.state==='materializing')continue;
  if(Math.hypot(t.x-e.x,t.s-e.s)>=CRUSH.hitRadius+3.5)continue;
  t.health=0;t.state='destroyed';t.canSee=false;t.memory=null;run.kills++;
  run.events.push({type:'destroyed',subject:'enemyTank',id:t.id,x:t.x,y:groundAt(worldFor(t),t.x,t.s),s:t.s,yaw:t.yaw,turretYaw:t.turretYaw,vx:0,vs:0,hit:{x:t.x,y:ground+2,z:-t.s},source:'stomp'});
 }
}

/** One step of Clu flying the Recognizer, from the tank's input. */
export function flyRecognizer(run,input,dt){
 const e=pilotedRecognizer(run);
 if(!e){run.pilot=null;return;}
 if(e.state==='destroyed'){
  // Lost with the Recognizer.
  leaveRecognizer(run);
  run.health=0;run.crushed=true;run.speed=0;
  run.events.push({type:'destroyed',subject:'tank',x:run.x,y:groundAt(worldFor(run),run.x,run.s),s:run.s,yaw:run.yaw,turretYaw:run.turretYaw,vx:0,vs:0});
  return;
 }
 const leave=!!input.leaveCraft,leavePressed=leave&&!run.leaveWasDown;run.leaveWasDown=leave;
 const fire=!!input.fire,firePressed=(input.firePressed??(fire&&!run.stompWasDown));run.stompWasDown=fire;
 if(leavePressed&&!e.pilotStomp){leaveRecognizer(run);return;}
 e.hit=Math.max(0,(e.hit||0)-dt*4);
 if(!e.pilotStomp&&firePressed)e.pilotStomp={phase:'fold',started:run.time};
 if(e.pilotStomp){stomp(run,e,dt);return;}
 const world=worldFor(e);
 // Turn and thrust.
 tryMove(e,{yaw:e.yaw-clamp(input.steer||0,-1,1)*PILOT.turnRate*dt});
 const throttle=clamp(input.throttle||0,-1,1);
 e.pilotSpeed=(e.pilotSpeed||0)+throttle*PILOT.acceleration*dt;
 e.pilotSpeed*=Math.exp(-PILOT.drag*dt*(throttle?0:1));
 e.pilotSpeed=clamp(e.pilotSpeed,-PILOT.reverseSpeed,PILOT.maxSpeed);
 const dx=-Math.sin(e.yaw)*e.pilotSpeed*dt,ds=Math.cos(e.yaw)*e.pilotSpeed*dt;
 // Slide along walls: try the whole move, then each axis.
 if(!tryMove(e,{x:e.x+dx,s:e.s+ds})&&!tryMove(e,{x:e.x+dx})&&!tryMove(e,{s:e.s+ds}))e.pilotSpeed*=.5;
 e.vx=-Math.sin(e.yaw)*e.pilotSpeed;e.vs=Math.cos(e.yaw)*e.pilotSpeed;
 // Climb and descend.
 const lift=clamp(input.lift||0,-1,1),floor=floorUnder(e),ceiling=world.WALL_HEIGHT+CRUSH.soleHeight+PILOT.ceilingAboveWalls;
 e.vy+=(lift*PILOT.climbRate-e.vy)*Math.min(1,PILOT.climbResponse*dt);
 const y=clamp(e.y+e.vy*dt,floor,ceiling);
 if(!tryMove(e,{y}))e.vy=0;
 if(e.y<=floor+1e-6&&e.vy<0)e.vy=0;
 // Legs folded below the wall tops (to fit the corridors), open above them.
 const low=e.y-CRUSH.soleHeight<world.WALL_HEIGHT+2;
 e.fold=clamp(e.fold+(low?1:-1)*dt/PILOT.foldSeconds,0,1);
}

/** The camera's view of the stolen Recognizer: its position, heading and height. */
export function pilotPose(run){
 const e=pilotedRecognizer(run);
 return e?{x:e.x,s:e.s,y:e.y,yaw:e.yaw,scale:RECOGNIZER_SCALE}:null;
}
