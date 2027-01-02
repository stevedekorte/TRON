// Clu takes over a Recognizer (Clu's game). While cloaked (the cloak power-up,
// dead-ends.js), driving the tank into a Recognizer whose feet are on the ground
// (a parked one at a dead end, or one at the bottom of a stomp) puts Clu at its
// controls. His tank waits, powered down, where he left it.
//
// How it flies is recognizer-dynamics.js, shared with the canyons' Recognizer.
// Flying it, with the tank's keys:
//   forward / reverse    thrust along its heading
//   turbo                faster, from the tank's turbo reserve
//   turn left / right    turn
//   turret left / right  strafe (J / L)
//   aim up / aim down    climb / descend (I / K)
//   fire                 stomp: fold the legs and drop, crushing enemy tanks underneath; in flight it flies on
//   leave (E)            Clu goes back to his tank; the Recognizer is left parked where it is
//
// It is solid: running into a wall at speed damages it, and running into another
// vehicle damages both (recognizer-collisions.js).
//
// The enemy take a stolen Recognizer for their own, and keep hunting for Clu's tank,
// until one sees it stomp or ram another of them: then they turn on it (disguise.js). If the
// Recognizer is destroyed with Clu in it, Clu is lost; if his tank is destroyed,
// he is lost too (the round ends as usual).
import {worldFor} from '../levels/scenario.js';
import {groundAt,groundUnder} from '../levels/ground.js';
import {CRUSH} from './crush.js';
import {aircraftPoseClear} from './maneuver-geometry.js';
import {TACTICAL} from '../game/tactical.js';
import {RECOGNIZER_TINTS} from '../game/recognizer-appearance.js';
import {PARKED_RECOGNIZER} from './recognizers.js';
import {clamp,RECOGNIZER_SCALE,TURBO} from '../game/config.js';
import {damageVehicle} from './vehicle-damage.js';
import {stompRate} from './dead-ends.js';
import {RecognizerFlight} from './recognizer-dynamics.js';
import {hostileAct} from './disguise.js';
import {towerOf,towerGap} from './tower-clearance.js';
import {canyonCeiling} from './wreck.js';
import {CANYON_MOUTH} from '../levels/canyon-mouth.js';

const FLIGHT=new RecognizerFlight({turboSpeed:TURBO.speedMultiplier,turboAcceleration:TURBO.accelerationMultiplier});
/** Hangs into its turns and with its thrust, as the canyons' does (recognizer-swing.js calls this). */
export const leanPiloted=(e,dt,room)=>Object.assign(e,FLIGHT.lean(e,{rudder:e.pilotTurn||0,speed:e.pilotSpeed||0,acceleration:e.pilotAcceleration||0},dt,room));

export const PILOT=Object.freeze({
 touchMeters:8,              // tank centre to the Recognizer's folded legs, to take it over
 columnRadius:3,             // the folded legs on the ground: solid for the tank
 groundedMeters:3,           // feet this close to the ground count as touchable
 maxSpeed:FLIGHT.maxSpeed,
 stepMeters:.75,             // longest move between wall checks
 landedSpeed:2,              // m/s: slower than this on the ground has landed
 ceilingAboveWalls:70,       // highest the soles may go above the wall tops
 foldSeconds:FLIGHT.stomp.unfoldSeconds,
 reboardMeters:11,           // after leaving, Clu's tank must get this far away before he can take it again
 tint:RECOGNIZER_TINTS.red,eyeColor:0xff4a1c,
});

// Flying into a wall: damage grows with the square of the speed into it, taking half
// of a Recognizer's health at its normal top speed and all of it at a turbo's.
export const WALL_CRASH=Object.freeze({minSpeed:15,damageAtMaxSpeed:1.5,recontactSeconds:.5,rebound:.15});

const cloaked=run=>(run.cloakUntil??0)>run.time;
const floorUnder=e=>CRUSH.soleHeight+groundAt(worldFor(e),e.x,e.s);
const grounded=e=>e.y-floorUnder(e)<=PILOT.groundedMeters;
const available=e=>!e.teleport&&!e.piloted&&!['destroyed','materializing'].includes(e.state);
/** The flown Recognizer is standing on the ground: down, still and not stomping. */
export const hasLanded=e=>grounded(e)&&!e.stomp&&Math.hypot(e.pilotSpeed||0,e.pilotSlide||0)<=PILOT.landedSpeed&&e.state!=='destroyed';
/** Fully parked, flown or not: sitting on the ground, legs folded, doing nothing. */
export const isParked=e=>e.fold>=.99&&!e.attack&&(e.piloted?hasLanded(e):!!e.dormant&&grounded(e));
/** Recognizers standing on the ground, solid to the tank. */
export const groundedRecognizers=run=>(run.recognizers||[]).filter(e=>available(e)&&grounded(e));
export const pilotedRecognizer=run=>run.pilot?run.recognizers.find(e=>e.id===run.pilot.id)??null:null;

/** Cloaked Clu touching a grounded Recognizer takes it over. Returns it, or null. */
export function tryCapture(run){
 if(run.pilot||run.crushed||run.teleport||run.transferActive)return null;
 // Just left one beside the tank: don't step straight back in.
 const left=run.leftRecognizer!=null&&run.recognizers.find(e=>e.id===run.leftRecognizer);
 if(!left||Math.hypot(left.x-run.x,left.s-run.s)>PILOT.reboardMeters)run.leftRecognizer=null;
 // His own, from the wreck, he gets back into as he is.
 const e=groundedRecognizers(run).find(e=>(e.own||cloaked(run))&&e.id!==run.leftRecognizer&&Math.hypot(e.x-run.x,e.s-run.s)<=PILOT.touchMeters);
 if(!e)return null;
 run.pilot={id:e.id,since:run.time};
 Object.assign(e,{piloted:true,dormant:false,attack:null,memory:null,canSee:false,spotlight:null,goal:null,state:'piloted',
  tintColor:PILOT.tint,eyeColor:PILOT.eyeColor,pilotSpeed:0,pilotSlide:0,pilotTurn:0,pilotAcceleration:0,stomp:null,vx:0,vs:0,vy:0,yawVelocity:0});
 run.speed=0;run.cruiseThrottle=false;run.turboRemaining=0;run.leaveWasDown=true;run.stompWasDown=true;
 run.events.push({type:'recognizerCaptured',id:e.id,x:e.x,y:e.y,s:e.s});
 return e;
}

/** Clu leaves the Recognizer: back in his tank; it stays parked where it is. */
export function leaveRecognizer(run){
 const e=pilotedRecognizer(run);run.pilot=null;
 if(!e)return;
 run.leftRecognizer=e.id;
 // It sleeps on until Clu has gone and comes back uncloaked, or it is hit (idleParked, recognizers.js).
 e.leftBehind=true;e.restHealth=e.health;
 Object.assign(e,{piloted:false,dormant:e.state!=='destroyed',state:e.state==='destroyed'?'destroyed':'wander',eyeColor:PARKED_RECOGNIZER.eyeColor,
  pilotSpeed:0,pilotSlide:0,pilotTurn:0,pilotAcceleration:0,stomp:null,memory:null,canSee:false,vx:0,vs:0,vy:0,nextAttack:run.time+CRUSH.cooldown});
 delete e.tintColor;
 run.events.push({type:'recognizerLeft',id:e.id,x:e.x,y:e.y,s:e.s});
}

// Move to a pose if the hull has room there (walls below the craft's feet don't matter).
// Climbing is always
// allowed: it can only lift the hull clear of walls (a parked Recognizer can sit
// closer to a dead end's walls than the flying clearance).
function tryMove(e,p){
 const next={x:e.x,s:e.s,y:e.y,yaw:e.yaw,...p};
 const climbing=next.x===e.x&&next.s===e.s&&next.yaw===e.yaw&&next.y>=e.y;
 // The MCP's tower is solid, all the way up; from inside it (it never should be) the way out is open.
 const tower=towerOf(worldFor(e)),gap=towerGap(tower,next);
 if(gap<0&&gap<towerGap(tower,e)+1e-9&&!climbing)return false;
 if(climbing||aircraftPoseClear(next,null,TACTICAL.clearance,worldFor(e))){Object.assign(e,p);return true;}
 return false;
}

// A stomp in flight: only its height is the stomp's; flyRecognizer moves it on.
function stompOn(run,e,dt){
 const tanks=run.enemyTanks.filter(t=>!t.teleport&&t.state!=='destroyed'&&t.state!=='materializing').map(t=>({x:t.x,s:t.s,vx:t.vx||0,vs:t.vs||0,height:e.y-CRUSH.soleHeight-groundUnder(t)}));
 const aside=FLIGHT.home(e,{x:e.vx,s:e.vs},tanks,dt,stompRate(e));if(aside)tryMove(e,{x:e.x+aside.x,s:e.s+aside.s});
 const floor=floorUnder(e),end=drop(e,floor,dt);
 if(e.stomp?.phase==='hold'&&e.y<floor)tryMove(e,{y:floor});
 if(!end)return;
 e.pilotSpeed*=FLIGHT.stomp.moving.keep;e.pilotSlide*=FLIGHT.stomp.moving.keep;
 if(end==='landed')impact(run,e);
}
const drop=(e,floor,dt)=>FLIGHT.stomping(e,dt,by=>{
 // Over a wall the drop ends on its top, harmlessly.
 if(!tryMove(e,{y:Math.max(floor,e.y-by)}))return 'stopped';
 return e.y<=floor+1e-6?'landed':null;
},stompRate(e));
function stomp(run,e,dt){
 const floor=floorUnder(e);e.vx=e.vs=0;e.pilotSpeed=0;e.pilotSlide=0;e.pilotTurn=0;
 const at=FLIGHT.follow(e,()=>under(run,e),dt);if(at)tryMove(e,at);
 const end=drop(e,floor,dt);
 if(end==='landed')impact(run,e);
}

// Whether a stomp there crushes a tank, and the nearest it would.
const beneath=(e,t,ground)=>!t.teleport&&t.state!=='destroyed'&&t.state!=='materializing'&&Math.hypot(t.x-e.x,t.s-e.s)<CRUSH.hitRadius+3.5&&!(t.groundY!=null&&Math.abs(t.groundY-ground)>4);
function under(run,e){
 const ground=groundAt(worldFor(e),e.x,e.s);let best=null;
 for(const t of run.enemyTanks)if(beneath(e,t,ground)&&(!best||Math.hypot(t.x-e.x,t.s-e.s)<Math.hypot(best.x-e.x,best.s-e.s)))best=t;
 return best;
}
// The stomp lands: enemy tanks under the feet are crushed.
function impact(run,e){
 const ground=groundAt(worldFor(e),e.x,e.s);let struck=false;
 run.events.push({type:'hit',subject:'surface',x:e.x,y:ground+.2,s:e.s,normal:{x:0,y:1,z:0},source:'stomp'});
 for(const t of run.enemyTanks){
  if(!beneath(e,t,ground))continue;
  struck=true;t.health=0;t.state='destroyed';t.canSee=false;t.memory=null;run.kills++;
  run.events.push({type:'destroyed',subject:'enemyTank',id:t.id,x:t.x,y:groundUnder(t),s:t.s,yaw:t.yaw,turretYaw:t.turretYaw,vx:0,vs:0,hit:{x:t.x,y:ground+2,z:-t.s},source:'stomp'});
 }
 if(struck)hostileAct(run,e);
}

// The craft met a wall: `into` is the speed it lost there. Only the first contact
// counts, not scraping along the wall after it.
function crash(run,e,into){
 const touching=run.time-(e.wallContactAt??-Infinity)<WALL_CRASH.recontactSeconds;
 e.wallContactAt=run.time;
 if(touching||into<WALL_CRASH.minSpeed||['drop','hold'].includes(e.stomp?.phase))return;   // coming down it is braced
 run.impact=Math.min(1,into/PILOT.maxSpeed);
 damageVehicle(run,e,WALL_CRASH.damageAtMaxSpeed*(into/PILOT.maxSpeed)**2,{x:e.x,y:e.y,s:e.s},{source:'wall'});
}

// Fly dx, ds in steps shorter than any wall is thick, sliding along walls. `part`: the speed it is
// flown with, pilotSpeed or pilotSlide, which a wall square across it takes away.
function travel(run,e,dx,ds,dt,part){
 const steps=Math.max(1,Math.ceil(Math.hypot(dx,ds)/PILOT.stepMeters)),mx=dx/steps,ms=ds/steps;
 for(let i=0;i<steps;i++){
  if(tryMove(e,{x:e.x+mx,s:e.s+ms}))continue;
  const slidX=tryMove(e,{x:e.x+mx}),slidS=!slidX&&tryMove(e,{s:e.s+ms});
  crash(run,e,(slidX?Math.abs(ms):slidS?Math.abs(mx):Math.hypot(mx,ms))*steps/dt);
  if(e.state==='destroyed')return;
  if(!slidX&&!slidS){e[part]*=-WALL_CRASH.rebound;return;}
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
  run.events.push({type:'destroyed',subject:'tank',x:run.x,y:groundAt(worldFor(run),run.x,run.s,run.groundY??null),s:run.s,yaw:run.yaw,turretYaw:run.turretYaw,vx:0,vs:0});
  return;
 }
 const leave=!!input.leaveCraft,leavePressed=leave&&!run.leaveWasDown;run.leaveWasDown=leave;
 const fire=!!input.fire,firePressed=(input.firePressed??(fire&&!run.stompWasDown));run.stompWasDown=fire;
 if(leavePressed&&!e.stomp){leaveRecognizer(run);return;}
 e.pilotFrom={x:e.x,s:e.s,y:e.y,yaw:e.yaw};   // where a collision this step puts it back
 if(!e.stomp&&firePressed)FLIGHT.beginStomp(e,input,Math.hypot(e.pilotSpeed||0,e.pilotSlide||0));
 if(e.stomp&&!e.stomp.moving){stomp(run,e,dt);return;}
 const control=FLIGHT.stompControl(e);
 const world=worldFor(e);
 // Turn and thrust.
 const boosting=run.turboRemaining>0,before=e.pilotSpeed||0;
 e.pilotTurn=FLIGHT.rudder(e.pilotTurn||0,input,dt,control);
 if(!tryMove(e,{yaw:e.yaw-e.pilotTurn*FLIGHT.turnRate*dt}))e.pilotTurn=0;
 e.pilotSpeed=FLIGHT.speed(before,input,dt,{boosting,control});e.pilotAcceleration=(e.pilotSpeed-before)/dt;
 e.pilotSlide=FLIGHT.strafe(e.pilotSlide||0,input,dt,control);
 // Ahead and sideways apart, so that a wall beside it doesn't stop its flight.
 const fx=-Math.sin(e.yaw),fs=Math.cos(e.yaw);
 travel(run,e,fx*e.pilotSpeed*dt,fs*e.pilotSpeed*dt,dt,'pilotSpeed');
 if(e.state!=='destroyed'&&e.pilotSlide)travel(run,e,fs*e.pilotSlide*dt,-fx*e.pilotSlide*dt,dt,'pilotSlide');
 if(e.state==='destroyed')return;
 e.vx=fx*e.pilotSpeed+fs*e.pilotSlide;e.vs=fs*e.pilotSpeed-fx*e.pilotSlide;
 if(e.stomp){stompOn(run,e,dt);return;}
 // Climb and descend.
 const floor=floorUnder(e),canyon=canyonCeiling(world,e),ceiling=Math.min(world.WALL_HEIGHT+CRUSH.soleHeight+PILOT.ceilingAboveWalls,canyon);
 e.vy=FLIGHT.climb(e.vy,input,dt,stompRate(e));
 // Into the canyon it is brought down, not dropped.
 const y=clamp(e.y+e.vy*dt,floor,Math.max(ceiling,e.y-CANYON_MOUTH.ceiling.fall*dt));
 if(!tryMove(e,{y}))e.vy=0;
 if(e.y<=floor+1e-6&&e.vy<0)e.vy=0;
 // Legs folded below the wall tops (to fit the corridors), open above them.
 const low=canyon===Infinity&&e.y-CRUSH.soleHeight<world.WALL_HEIGHT+2;
 e.fold=clamp(e.fold+(low?1:-1)*dt/PILOT.foldSeconds,0,1);
}

/** The camera's view of the stolen Recognizer: its position, heading and height. */
export function pilotPose(run){
 const e=pilotedRecognizer(run);
 return e?{x:e.x,s:e.s,y:e.y,yaw:e.yaw,scale:RECOGNIZER_SCALE}:null;
}
