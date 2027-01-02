import {updateRecognizerTurbo,turboSpeed} from './recognizer-turbo.js';
import { returningToArena, flyArenaPatrol } from './arena-patrol.js';
import {inPatrolRegion} from '../levels/patrol-region.js';
import {enemyPlanningBudget} from './planning-budget.js';
import {coordinateAttacks,supportingAttack,attackSupportGoal} from './attack-coordination.js';
import {radioRangeFor} from '../game/communication.js';
import { returningToCarrier, flyCarrierEscort } from './carrier-escort.js';
import {configFor} from '../game/config.js';
import {worldFor,DEFAULT_WORLD,attachWorld} from '../levels/scenario.js';
import {hearingGoal} from './hearing.js';
import {tacticalEnabled,navigateTactical} from './tactical.js';
import {aircraftSweepClear,AIR_HULL} from './maneuver-geometry.js';
import {patrolChoices} from './patrol-decisions.js';
import {CARRIER,carrierFor,airEscortSlot} from '../game/carrier.js';
import {RECOGNIZER_STARTS,recognizerStarts} from '../game/recognizer-roster.js';
import {beginSpotlight,updateSpotlight,spotlightOnTarget,SEARCHLIGHT} from './spotlight.js';
import {raiseAlert,searchlightStrength} from './alertness.js';
import {formationTarget} from './formation.js';
import {retireTarget} from './target-memory.js';
import {advanceFlightToward,advanceFlight,advanceYaw,advanceLift,FLIGHT,flightFor,approachSpeed} from './flight.js';
import {beginCrush,advanceCrush,resolveCrush,CRUSH,stompTarget,stompApproach} from './crush.js';
const {MAZE_LENGTH}=DEFAULT_WORLD;
import { config, RECOGNIZER_SCALE, angleDelta, clamp } from '../game/config.js';
import {groundAt,groundUnder} from '../levels/ground.js';
import {quarryOf,suspect} from './disguise.js';
import {wreckRising} from './wreck.js';
import {aroundTower,holdOutsideTower,towerOf} from './tower-clearance.js';

// A tank that spots Clu without a fresh firsthand fix is surprised: its turret
// holds still this long (longer when Clu appears behind it) before tracking.
export const SURPRISE=Object.freeze({facingSeconds:.7,behindSeconds:1.5,freshMemorySeconds:5});
// Radio reports name an area, not a fix: the receiver gets the position blurred
// within this radius (staying on open ground) and no velocity.
export const RADIO_REPORT=Object.freeze({uncertaintyMeters:25,attempts:8});
export const SENSORS = Object.freeze({range:MAZE_LENGTH,groundNearRange:12,wallTopRange:150,fov:Math.PI*.82,interval:.2,radioRange:radioRangeFor(null),radioDelay:.45,radioInterval:1.4,memorySeconds:38,predictionSeconds:5});
function random(e) {e.seed=(Math.imul(e.seed,1664525)+1013904223)>>>0;return e.seed/4294967296;}
export function createRecognizers(rng=Math.random,world=DEFAULT_WORLD) {
 const {OPEN_CELLS,WALL_HEIGHT}=world,RECOGNIZER_STARTS=recognizerStarts(world),CARRIER=carrierFor(world);
  return RECOGNIZER_STARTS.map((start,id)=>{
    const cells=OPEN_CELLS.filter(p=>p.mazeId===(start.mazeId??0)&&inPatrolRegion(p,world.MAZE_INSTANCES[p.mazeId],start.patrolSector??null,world.MAZE_INSTANCES[p.mazeId].patrols?.airCount??1));
    const p=start.role==='patrol'?{...start,...cells[Math.floor(rng()*cells.length)]}:start;
    return attachWorld({...p,id,y:p.y??WALL_HEIGHT+22*RECOGNIZER_SCALE+12,yaw:p.yaw??(p.role==='escort'?-Math.PI/2:p.role==='patrol'?rng()*Math.PI*2:-Math.atan2(-p.x,-p.s)),
    alertUntil:0,state:p.role==='escort'?'escort':'wander',health:3,hit:0,vx:p.vx??(p.role==='escort'?CARRIER.speed:0),vs:p.vs??0,vy:0,yawVelocity:0,seed:Math.floor(rng()*4294967296),
    targetGone:false,neutralizationSent:false,attack:null,fold:0,nextAttack:0,memory:null,canSee:false,goal:null,goalUntil:0,nextSense:id*.037,nextRadio:0,lastBroadcast:-Infinity,searchIndex:0},world);});
}
// A parked Recognizer at a dead end (dead-ends.js): resting on the ground with its legs
// folded, as at the bottom of a stomp; its eye dimmed. Powered down more deeply than a
// dormant tank: it doesn't hear, and it can't see a cloaked Clu, so he can walk up and
// take it over (recognizer-pilot.js). It wakes when it sees Clu near it, gets a radio
// report, or is shot.
export const PARKED_RECOGNIZER=Object.freeze({forgetMeters:30,eyeColor:0x3a300c});
export function createParkedRecognizer(spot,id,world,random=Math.random){
 return attachWorld({x:spot.x,s:spot.s,mazeId:spot.mazeId,deadEnd:spot.deadEnd,role:'patrol',id,dormant:true,eyeColor:PARKED_RECOGNIZER.eyeColor,
  y:CRUSH.soleHeight+groundAt(world,spot.x,spot.s),yaw:spot.yaw,alertUntil:0,state:'wander',health:3,hit:0,vx:0,vs:0,vy:0,yawVelocity:0,seed:Math.floor(random()*4294967296),
  targetGone:false,neutralizationSent:false,attack:null,fold:1,nextAttack:0,memory:null,canSee:false,goal:null,goalUntil:0,nextSense:id*.037,nextRadio:0,lastBroadcast:-Infinity,searchIndex:0},world);
}
/** A parked Recognizer wakes: it brightens and rises straight up, folded, then unfolds above the walls. */
export function wakeRecognizer(e,run){
 const {WALL_HEIGHT}=worldFor(e);
 e.dormant=false;e.wokeAt=run.time;delete e.eyeColor;
 e.attack={phase:'rise',started:run.time,altitude:WALL_HEIGHT+22*RECOGNIZER_SCALE+7,velocity:0,impact:false,target:{x:e.x,s:e.s}};
 e.state='recover';e.nextAttack=run.time+CRUSH.cooldown;
 run.events?.push({type:'recognizerWake',id:e.id,x:e.x,y:e.y,s:e.s});
}
/** A parked (or abandoned) Recognizer: hold still, settle onto the ground below if there's room, wake when disturbed. */
function idleParked(e,run,dt){
 if(e.leftBehind&&Math.hypot(run.x-e.x,run.s-e.s)>PARKED_RECOGNIZER.forgetMeters)e.leftBehind=false;
 if(!e.own&&(e.memory||e.health<(e.restHealth??3))){wakeRecognizer(e,run);return false;}
 e.vx=e.vs=0;e.attack=null;e.fold=Math.min(1,(e.fold||0)+dt/CRUSH.foldSeconds);
 const floor=CRUSH.soleHeight+groundAt(worldFor(e),e.x,e.s);
 if(e.y>floor+.01){const y=Math.max(floor,e.y-8*dt);if(aircraftSweepClear(e,{...e,y}))e.y=y;}
 e.vy=0;
 return true;
}
export function canSeeClu(e,clu) {
 const {lineOfSight,MAZE_LENGTH}=worldFor(e);
  if(clu.crushed||clu.teleport)return false;
  // Nobody sees a cloaked Clu, however near. (By distance, a Recognizer above the walls saw him from 60 m and more.)
  if((clu.cloakUntil??0)>(clu.time??0))return false;
  // `clu` is his tank, on the ground, or the Recognizer he has stolen (disguise.js).
  const dx=clu.x-e.x,ds=clu.s-e.s,distance=Math.hypot(dx,ds),level=clu.craft!=null?clu.y:2.8+groundUnder(clu);
  if(Math.hypot(distance,e.y-level)>MAZE_LENGTH)return false;
  // From the ground, his tank up on the walls' tops shows only over a near edge, not as a speck far down a corridor.
  if(e.kind==='ground'&&clu.craft==null&&level-e.y>20&&distance>SENSORS.wallTopRange)return false;
  // Downward vision includes the area immediately under the craft.
  const bearing=-Math.atan2(dx,ds),nearRange=e.kind==='ground'?SENSORS.groundNearRange:Math.max(24,(e.y-CRUSH.soleHeight)*.9);
  const hullError=Math.abs(angleDelta(e.yaw,bearing));
  const turretError=e.kind==='ground'?Math.abs(angleDelta(e.yaw+(e.turretYaw||0),bearing)):Infinity;
  if(distance>nearRange&&Math.min(hullError,turretError)>SENSORS.fov/2)return false;
  // Powered-down dead-end tanks see only the near range (dead-ends.js).
  if(distance>nearRange&&e.dormant)return false;
  if(e.dormant&&e.leftBehind)return false;
  return lineOfSight({x:e.x,s:e.s,y:e.y-1},{x:clu.x,s:clu.s,y:level});
}
function remember(e,sighting,now) {
  if(e.targetGone)return;
  if(now-sighting.seenAt>SENSORS.memorySeconds||e.memory&&e.memory.seenAt>=sighting.seenAt)return;
  if(e.kind==='ground'&&(!e.memory||Math.hypot(sighting.x-e.memory.x,sighting.s-e.memory.s)>12))e.nextRoute=0;
  if(sighting.craft!=null)suspect(e,sighting.craft,now);
  raiseAlert(e,sighting.seenAt);e.memory={...sighting};e.goal=null;e.goalUntil=0;e.searchIndex=0;
}
// Synchronize at activation, after the arrival animation has finished. These
// are peer observations, not permission to read the hidden live target.
export function inheritNearbyAwareness(e,run){
  const nearby=[...run.recognizers,...(run.enemyTanks||[])].filter(other=>other!==e&&other.health>0&&!other.teleport&&other.state!=='destroyed'&&other.state!=='materializing'
    &&Math.hypot(other.x-e.x,other.s-e.s,(other.y||0)-(e.y||0))<=radioRangeFor(e));
  e.canSee=false;e.spotlight=null;
  if(e.targetGone){e.state='wander';return;}
  if(nearby.some(other=>other.targetGone)){retireTarget(e);return;}
  for(const other of nearby){
    e.alertUntil=Math.max(e.alertUntil||0,other.alertUntil||0);
    // Unconfirmed spotlight acquisitions are not shared target fixes.
    if(other.spotlight&&other.spotlight.confirmedAt==null)continue;
    if(other.memory)remember(e,other.memory,run.time);
  }
  if(e.memory&&run.time-e.memory.seenAt>SENSORS.memorySeconds)e.memory=null;
  e.goal=null;e.goalUntil=0;e.nextSense=run.time;
  e.state=e.memory?'investigate':e.kind==='ground'?(e.role==='escort'?'escort':'patrol'):'wander';
}
// Visual sensor boundary; acoustic source sampling lives separately in hearing.js.
export function perceive(e,clu,now) {
  if(e.targetGone)return;
  if(now<e.nextSense)return;
  if(clu.crushed&&canSeeClu(e,{x:clu.x,s:clu.s})){retireTarget(e);return;}
  e.nextSense=now+SENSORS.interval;
  // No searchlight is needed to know a Recognizer in the air.
  if(clu.craft!=null)e.spotlight=null;
  const visible=canSeeClu(e,clu),searching=clu.craft==null&&e.kind!=='ground'&&(e.spotlight?.phase==='acquire'||!e.spotlight&&searchlightStrength(e,now)>0);
  const observation=visible?{x:clu.x,s:clu.s,vx:-Math.sin(clu.yaw)*clu.speed,vs:Math.cos(clu.yaw)*clu.speed,seenAt:now,source:e.id,...(clu.craft!=null&&{craft:clu.craft,y:clu.y,vy:clu.vy}),...(clu.raised&&{level:clu.groundY})}:null;
  const previouslyVisible=e.canSee;
  e.canSee=false;
  if(searching){
    if(!visible){if(e.spotlight?.phase==='acquire'){e.spotlight.phase='fade';e.spotlight.fadeAt=now;e.spotlight.target=null;}return;}
    if(e.spotlight?.phase!=='acquire')beginSpotlight(e,observation,now);
    else e.spotlight.target=observation;
    if(now-e.spotlight.started<SEARCHLIGHT.minimumAcquire||!spotlightOnTarget(e,clu))return;
    e.spotlight.phase='track';e.spotlight.confirmedAt=now;
  }
  // A failed acquisition fading out still cannot turn an unlit glimpse into a fix.
  if(e.spotlight?.phase==='fade'&&e.spotlight.confirmedAt==null)return;
  if(e.kind==='ground'&&visible&&!previouslyVisible){
    const fresh=e.memory&&e.memory.source===e.id&&!e.memory.secondhand&&now-e.memory.seenAt<=SURPRISE.freshMemorySeconds;
    e.trackingSince=now;
    if(!fresh){
      const bearing=-Math.atan2(clu.x-e.x,clu.s-e.s);
      const behind=Math.abs(angleDelta(e.yaw,bearing))>SENSORS.fov/2&&Math.abs(angleDelta(e.yaw+(e.turretYaw||0),bearing))>SENSORS.fov/2;
      e.surprisedUntil=now+(behind?SURPRISE.behindSeconds:SURPRISE.facingSeconds);
    }
  }
  e.canSee=visible;
  if(visible){
    if(!previouslyVisible&&e.kind!=='ground')clu.events?.push({type:'recognized',id:e.id,meters:Math.hypot(clu.x-e.x,clu.s-e.s),raised:!!clu.raised&&clu.craft==null});
    if(e.spotlight)e.spotlight.target=observation;
    remember(e,observation,now);
  }else if(e.spotlight){e.spotlight.target=null;}

}
/** What a radio report tells its receiver: roughly where, not exactly where or how fast. */
export function radioSighting(receiver,sighting){
  const {freePosition}=worldFor(receiver);
  if(sighting.placed)return {...sighting,secondhand:true};
  let seed=(Math.imul(receiver.id+1,2654435761)^Math.round(sighting.seenAt*1000))>>>0;
  const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
  for(let i=0;i<RADIO_REPORT.attempts;i++){
    const angle=random()*Math.PI*2,radius=Math.sqrt(random())*RADIO_REPORT.uncertaintyMeters;
    const x=sighting.x+Math.cos(angle)*radius,s=sighting.s+Math.sin(angle)*radius;
    if(sighting.craft!=null||freePosition(x,s,4))return {...sighting,x,s,vx:0,vs:0,secondhand:true};
  }
  return {...sighting,vx:0,vs:0,secondhand:true};
}
export function predict(memory,now,world=DEFAULT_WORLD) {
 const {freePosition}=world;
  let x=memory.x,s=memory.s;
  const age=clamp(now-memory.seenAt,0,SENSORS.predictionSeconds),steps=Math.max(1,Math.ceil(age*30));
  for(let i=0;i<steps;i++) {
    const nx=x+memory.vx*age/steps,ns=s+memory.vs*age/steps;
    if(memory.craft==null&&!freePosition(nx,ns,3.5))break;
    x=nx;s=ns;
  }
  return {x,s};
}
function chooseSearch(e,now) {
 const {OPEN_CELLS}=worldFor(e);
  const predicted=predict(e.memory,now,worldFor(e)),age=now-e.memory.seenAt;
  const radius=90+Math.min(220,age*7);
  let choices=OPEN_CELLS.filter(p=>Math.hypot(p.x-predicted.x,p.s-predicted.s)<radius);
  if(!choices.length)choices=[predicted];
  // Try several plausible places; bias toward the last observed heading.
  let best=null,bestScore=-Infinity;
  for(let i=0;i<8;i++) {
    const p=choices[Math.floor(random(e)*choices.length)];
    const heading=(p.x-e.memory.x)*e.memory.vx+(p.s-e.memory.s)*e.memory.vs;
    const score=random(e)*150+Math.max(-80,Math.min(80,heading*.025))-Math.hypot(p.x-e.x,p.s-e.s)*.12;
    if(score>bestScore){bestScore=score;best=p;}
  }
  e.searchIndex++;return {x:best.x,s:best.s};
}
// Navigation receives only the craft's own memory and the fixed map, never Clu.
export function navigate(e,now,dt,others) {
 const FLIGHT=flightFor(e);
 const config=configFor(e);
 const {OPEN_CELLS,WALL_HEIGHT,freePosition}=worldFor(e),CARRIER=carrierFor(worldFor(e));
  if(e.spotlight?.phase==='acquire'){e.state='search';advanceYaw(e,dt);advanceLift(e,dt,e.spotlight.hoverAltitude??=e.y);advanceFlight(e,dt,0,1);return;}
  if(advanceCrush(e,now,dt))return;
  beginCrush(e,now);if(e.attack){advanceCrush(e,now,dt);return;}
  if(e.memory&&now-e.memory.seenAt>SENSORS.memorySeconds){e.memory=null;e.goal=null;e.canSee=false;}
  if(e.memory) {
    const age=now-e.memory.seenAt;
    if(e.canSee) {e.state='pursue';e.goal=stompApproach(e,now,config.enemySpeed*1.15);e.goalUntil=now+1;}
    else if(!e.goal) {e.state='investigate';e.goal=predict(e.memory,now+SENSORS.predictionSeconds,worldFor(e));e.goalUntil=now+12;}
    else if(e.state==='pursue'){e.state='investigate';e.goal=predict(e.memory,now+SENSORS.predictionSeconds,worldFor(e));e.goalUntil=now+12;}
    if(!e.canSee&&(Math.hypot(e.goal.x-e.x,e.goal.s-e.s)<24||now>e.goalUntil||age>16&&e.state==='investigate')) {
      e.state='search';e.goal=chooseSearch(e,now);e.goalUntil=now+8;
    }
  } else if(hearingGoal(e,now)){
    e.state='investigate';e.goal=hearingGoal(e,now);e.goalUntil=now+1;
  } else if(e.role==='escort'){
    e.state='escort';e.goal=airEscortSlot(e.escortIndex,now+2,worldFor(e));e.goalUntil=now+3;
  } else {
    e.state='wander';
    if(!e.goal||Math.hypot(e.goal.x-e.x,e.goal.s-e.s)<25||now>e.goalUntil) {
      const cells=OPEN_CELLS.filter(p=>p.mazeId===(e.mazeId??0));
      const p=patrolChoices(e,cells,()=>random(e),now,450)[0];
      e.goal={x:p.x,s:p.s};e.goalUntil=now+24;
    }
  }
  const formation=!e.attackAssignment&&(e.state==='pursue'||e.state==='investigate')?formationTarget(e,others,e.goal,radioRangeFor(e)):null;
  const destination=aroundTower(towerOf(worldFor(e)),e,supportingAttack(e)&&e.memory?attackSupportGoal(e,e.memory):formation||e.goal);
  const dx=destination.x-e.x,ds=destination.s-e.s,distance=Math.hypot(dx,ds);
  if(supportingAttack(e)&&distance<18){advanceYaw(e,dt);advanceFlight(e,dt,0,1);advanceLift(e,dt,WALL_HEIGHT+22*RECOGNIZER_SCALE+7);return;}
  const observedDistance=e.memory?Math.hypot(e.memory.x-e.x,e.memory.s-e.s):Infinity;
  // Avoidance used to compete with pursuit around the same point, continually
  // reversing the requested heading. Yield the close approach to a nearer craft.
  const yielding=!e.attackAssignment&&e.memory&&observedDistance<70&&others.some(other=>{
    if(other===e||other.state==='destroyed')return false;
    const otherDistance=Math.hypot(other.x-e.memory.x,other.s-e.memory.s);
    return otherDistance<50&&(otherDistance<observedDistance-1
      ||Math.abs(otherDistance-observedDistance)<=1&&other.id<e.id);
  });
  // Roof clearance gates the drop, not hover stability. A blocked strike should
  // leave the aircraft hovering, rather than spinning above a narrow passage.
  const strikePoint=e.memory&&e.canSee?stompTarget(e,now):null;
  const strikeDistance=strikePoint?Math.hypot(strikePoint.x-e.x,strikePoint.s-e.s):observedDistance;
  const settling=!supportingAttack(e)&&e.memory&&!formation&&strikeDistance<CRUSH.triggerDistance;
  const closeApproach=!supportingAttack(e)&&e.memory&&Math.min(distance,strikeDistance)<70;
  let headingX=dx-(closeApproach?0:e.vx*1.5),headingS=ds-(closeApproach?0:e.vs*1.5);
  const length=Math.hypot(headingX,headingS)||1;headingX/=length;headingS/=length;
  // The close approach is handled by yielding and physical clearance. Keep
  // directional avoidance for cruising, where there is room to turn.
  if(!closeApproach)for(const other of others)if(other!==e&&other.state!=='destroyed'&&Math.abs(other.y-e.y)<20) {
    const ox=e.x-other.x,os=e.s-other.s,d=Math.hypot(ox,os);
    if(d>0&&d<FLIGHT.avoidanceRadius) {
      const weight=2.5*(1-d/FLIGHT.avoidanceRadius);
      headingX+=ox/d*weight;headingS+=os/d*weight;
    }
  }
  const desired=-Math.atan2(headingX,headingS);
  advanceYaw(e,dt,settling||yielding?null:desired);
  const cruise=e.state==='escort'?CARRIER.speed+8:config.enemySpeed*(e.state==='pursue'?1.15:e.turbo?1.15:e.state==='wander'?.57:.7)*(formation?.speedScale??1);
  // A visible moving intercept point needs velocity matching plus closure.
  // Distance-only arrival settles behind it at the target's cruising speed.
  const targetMotion=e.canSee&&e.memory&&distance>0
    ?Math.max(0,((e.memory.vx||0)*dx+(e.memory.vs||0)*ds)/distance):0;
  const targetSpeed=Math.min(turboSpeed(e,cruise),targetMotion+distance*.6);
  const hold=settling||yielding;
  advanceFlightToward(e,dt,headingX,headingS,hold?0:targetSpeed);
  // Feet clear the slabs, so patrols can physically fly across the whole maze.
  let altitude=WALL_HEIGHT+22*RECOGNIZER_SCALE+7+(e.state==='wander'?7:0)+Math.sin(now*.4+e.id)*1.8;
  // Above a stolen Recognizer, to stomp it.
  if(e.memory?.craft!=null)altitude=Math.max(altitude,Math.min(WALL_HEIGHT+110,e.memory.y+AIR_HULL.bottom+AIR_HULL.top+5));
  advanceLift(e,dt,altitude);
}
export function updateRecognizers(run,dt) {
  // A Recognizer Clu is flying (recognizer-pilot.js) is his, not the enemy's.
  const now=run.time,active=[...run.recognizers,...(run.enemyTanks||[])].filter(e=>!e.teleport&&!e.piloted&&e.state!=='destroyed'&&e.state!=='materializing');
  // Deliver immutable, delayed observations without refreshing their timestamps.
  const waiting=[];
  for(const message of run.radio) {
    if(message.deliverAt>now){waiting.push(message);continue;}
    const receiver=active.find(e=>e.id===message.to);
    if(receiver){if(message.kind==='neutralized')retireTarget(receiver);else remember(receiver,radioSighting(receiver,message.sighting),now);}
  }
  run.radio=waiting;
  // While the wreck comes together nobody finds Clu, and its round wall keeps them out (wreck.js).
  const wall=wreckRising(run)?run.wreck:null;if(wall)for(const e of active){e.memory=null;e.canSee=false;}
  for(const e of active){updateSpotlight(e,now,dt);if(!wall)perceive(e,quarryOf(run,e),now);}
  // Share confirmed destruction through the same delayed, range-limited radio.
  for(const e of active)if(e.targetGone&&!e.neutralizationSent){
    for(const other of active)if(other!==e&&!other.targetGone&&Math.hypot(other.x-e.x,other.s-e.s,other.y-e.y)<=radioRangeFor(e))
      run.radio.push({kind:'neutralized',to:other.id,deliverAt:now+SENSORS.radioDelay});
    e.neutralizationSent=true;
  }
  // Only firsthand sightings recruit neighbors; received reports do not cascade.
  for(const e of active)if((!e.spotlight||e.spotlight.confirmedAt!=null)&&e.memory&&e.memory.source===e.id&&e.memory.seenAt>e.lastBroadcast&&now>=e.nextRadio) {
    for(const other of active)if(other!==e&&Math.hypot(other.x-e.x,other.s-e.s,other.y-e.y)<=radioRangeFor(e)) {
      run.radio.push({to:other.id,deliverAt:now+SENSORS.radioDelay,sighting:{...e.memory}});
    }
    e.lastBroadcast=e.memory.seenAt;e.nextRadio=now+SENSORS.radioInterval;
  }
  coordinateAttacks(active,now);
  const tower=towerOf(worldFor(run));
  for(const e of active.filter(e=>e.kind!=='ground')){
    if(e.dormant&&idleParked(e,run,dt))continue;
    const toCarrier=returningToCarrier(e,now),toArena=returningToArena(e,now);
    updateRecognizerTurbo(e,now,dt,!toCarrier&&!toArena);
    if(toArena){flyArenaPatrol(e,now,dt);holdOutsideTower(tower,e,dt);continue;}
    e.arenaPatrolling=false;
    (toCarrier?flyCarrierEscort:tacticalEnabled(run)?navigateTactical:navigate)(e,now,dt,active,enemyPlanningBudget(run));holdOutsideTower(tower,e,dt);resolveCrush(run,e);}
  // Physical clearance backs up steering avoidance when several observers converge.
  // Shoulder width and physical spacing grow together with model scale.
  const separation=48*RECOGNIZER_SCALE;
  for(let pass=0;pass<8;pass++)for(let i=0;i<active.length;i++)for(let j=i+1;j<active.length;j++) {
    const a=active[i],b=active[j];if(a.kind==='ground'||b.kind==='ground'||a.dormant||b.dormant)continue;const dx=a.x-b.x,ds=a.s-b.s,d=Math.hypot(dx,ds);
    if(d>=separation||Math.abs(a.y-b.y)>20||a.attack&&b.attack)continue;
    const nx=d>1e-8?dx/d:Math.cos(i*17+j*7),ns=d>1e-8?ds/d:Math.sin(i*17+j*7);
    const correction=(separation-d+.001)/2;
    if(!a.attack&&b.attackAssignment?.leaderId!==a.id){const weight=b.attack||a.attackAssignment?.leaderId===b.id?2:1;const p={...a,x:a.x+nx*correction*weight,s:a.s+ns*correction*weight};if(!tacticalEnabled(run)||aircraftSweepClear(a,p)){a.x=p.x;a.s=p.s;}}
    if(!b.attack&&a.attackAssignment?.leaderId!==b.id){const weight=a.attack||b.attackAssignment?.leaderId===a.id?2:1;const p={...b,x:b.x-nx*correction*weight,s:b.s-ns*correction*weight};if(!tacticalEnabled(run)||aircraftSweepClear(b,p)){b.x=p.x;b.s=p.s;}}
  }
  // Not pushed into the tower by one another either.
  if(tower)for(const e of active)if(e.kind!=='ground'&&!e.dormant)holdOutsideTower(tower,e,dt);
  if(wall)for(const e of active)if(e.kind!=='ground'&&!e.dormant)holdOutsideTower(wall,e,dt,wall.radius+14);
}
