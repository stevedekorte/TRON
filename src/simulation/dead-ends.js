// What waits at the dead ends of the central labyrinth (src/levels/labyrinth-dead-ends.js).
// Each game rolls a die for every dead end: half are empty, a quarter hold a dormant enemy
// tank, a quarter a power-up. A quarter of them (taken from the empty half, where a dead
// end is wide enough) hold a parked Recognizer: resting on the ground with its legs folded,
// as at the bottom of a stomp. It wakes like the tanks (sight, sound, radio, a hit) and rises
// to hunt; Clu, cloaked, can take it over by touching it (recognizer-pilot.js). The roll uses its own stream from the run seed, so the rest of
// the run's seeded draws (tank patrols, Recognizers) are unchanged and replays match.
//
// One more dead end in every game holds the sleeping super tank: a double-turret tank that
// Clu, cloaked, can take over (super-tank.js). A game that has one always has a cloak too.
//
// Dormant tanks sit powered down at the end of their corridor, facing out. They see only
// within the near range all around (SENSORS.groundNearRange) and wake when they see Clu
// there, hear Clu, get a radio report, or are shot; then they patrol like the rest.
//
// Power-ups (picked up by driving through them):
//   repair     cube         Clu's maximum health rises by one hit, for the rest of the run
//   rapidFire  tetrahedron  Clu stores two more shots (filled at once) for the rest of the run;
//                           each stored shot still takes CLU_WEAPON.reserveRecharge to refill
//   radar      octahedron   shows every enemy and power-up through walls for 4 minutes
//   cloak      icosahedron  no enemy sees Clu, however near, until Clu fires (they can still hear him)
//
// A power-up belongs to the vehicle that touches it, not to Clu: his tank's are kept in the
// run's fields, a Recognizer's on the Recognizer. A Recognizer he flies (recognizer-pilot.js)
// takes one by coming down onto it: repair is a hit more, rapidFire quickens its stomp and
// climb, radar is the same, and a cloak hides it from those who know it is stolen
// (disguise.js) until it stomps.
import {addCloak} from './cloak.js';
import {POCKETS} from '../levels/pockets.js';
import {LABYRINTH_DEAD_ENDS} from '../levels/labyrinth-dead-ends.js';
import {seededRandom} from '../game/random.js';
import {CLU_HEALTH,CLU_WEAPON} from '../game/config.js';
import {AIR_HULL} from './maneuver-geometry.js';
import {RECOGNIZER_HEALTH} from './vehicle-damage.js';
import {worldFor} from '../levels/scenario.js';
import {groundAt} from '../levels/ground.js';

// How long a timed power-up lasts (radar no longer ends when Clu fires).
export const POWER_UP_SECONDS=Object.freeze({radar:240});
export const DEAD_ENDS=Object.freeze({
  chances:Object.freeze({empty:.5,tank:.25,powerUp:.25,recognizer:.25}),   // recognizer: part of empty
  maxTanks:12,               // extra rendered tanks are reserved for these (view.js)
  maxRecognizers:8,
  spawnClearanceMeters:120,  // nothing within this of Clu's start
  tankSpacingMeters:30,      // from other tanks' starts
  seedSalt:0x6d2b79f5,
  superTankSalt:0x3c6ef372,  // its own stream, so the other rolls don't change
  minSuperTanks:2,maxSuperTanks:4,
  // The walled-off places (levels/pockets.js): how likely each super tank is to sleep in one while any is
  // left, one to a place; and how likely each spot still empty then is to hold one of these power-ups.
  pocketSuperTank:.65,pocketPowerUp:.7,pocketKinds:Object.freeze(['cloak','repair','rapidFire']),
});
export const POWER_UPS=Object.freeze({
  kinds:Object.freeze(['repair','rapidFire','radar','cloak']),
  pickupRadiusMeters:6,
  // From a flown Recognizer: under its hull or this close to it, with its soles this low.
  flying:Object.freeze({marginMeters:1.3,soleHeightMeters:4}),
  stompQuickening:.25,       // per rapidFire: added to a flown Recognizer's stomp and climb rate
  recognizerLimit:3,         // of each kind, per Recognizer
  repair:Object.freeze({maxHealthGain:1,maxHealthLimit:CLU_HEALTH.max+3}),
  rapidFire:Object.freeze({storedShotsGain:2,storedShotsLimit:CLU_WEAPON.maxExtraShots+6}),
  noticeSeconds:4,           // the pickup's line on the HUD
});

const labyrinthOf=world=>world.MAZE_INSTANCES?.find(m=>m.kind==='labyrinth');

/** The labyrinth's dead ends in world coordinates (empty for other layouts). */
export function deadEndSites(world){
  const maze=labyrinthOf(world);if(!maze||!world.toWorld)return [];
  return LABYRINTH_DEAD_ENDS.map((d,index)=>({index,...world.toWorld(d,maze),yaw:d.yaw+maze.angle,depthMeters:d.depthMeters,sealed:!!d.sealed,mazeId:maze.id}));
}

/** The spots in the walled-off places, in world coordinates. */
export function pocketSpots(world){
  const maze=labyrinthOf(world),lifts=new Set((world.features??[]).map(f=>f.source.LIFT?.pocket));if(!maze||!world.toWorld)return [];
  return POCKETS.filter(p=>lifts.has(p.name)).flatMap(p=>p.spots.map(q=>({...world.toWorld(q,maze),yaw:q.yaw+maze.angle,mazeId:maze.id,deadEnd:null,pocket:p.name})));
}

/** A tank-sized free spot at the dead end: the end itself, or a little way back down the corridor. */
function tankSpot(site,world,tankRadius){
  for(let back=0;back<=Math.min(30,site.depthMeters);back+=2){
    const p={x:site.x-Math.sin(site.yaw)*back,s:site.s+Math.cos(site.yaw)*back};
    if(world.freePosition(p.x,p.s,tankRadius+1))return p;
  }
  return null;
}

/** Room for a parked Recognizer (its hull spans the corridor): the end or a little way back. */
function recognizerSpot(site,world){
  for(let back=0;back<=Math.min(40,site.depthMeters);back+=2){
    const p={x:site.x-Math.sin(site.yaw)*back,s:site.s+Math.cos(site.yaw)*back};
    if(world.freePosition(p.x,p.s,AIR_HULL.halfWidth+.5))return p;
  }
  return null;
}

/**
 * Rolls every dead end. Returns {tanks:[{x,s,yaw,mazeId,deadEnd}], powerUps:[{id,kind,x,s,deadEnd}],
 * recognizers:[{x,s,yaw,mazeId,deadEnd}], superTanks:[{x,s,yaw,mazeId,deadEnd,pocket}]}.
 * What is in a walled-off place has `pocket`, its name, and no dead end (null).
 */
export function rollDeadEnds(seed,world,{spawn=world.SPAWN,tankRadius=3.5,occupied=[]}={}){
  const random=seededRandom((seed^DEAD_ENDS.seedSalt)>>>0),{chances}=DEAD_ENDS;
  const tanks=[],powerUps=[],recognizers=[],taken=[...occupied];
  for(const site of deadEndSites(world)){
    const roll=random(),kindRoll=random(); // two draws per site whatever the outcome, so sites stay independent
    if(site.sealed)continue;   // no tank can get there
    if(spawn&&Math.hypot(site.x-spawn.x,site.s-spawn.s)<DEAD_ENDS.spawnClearanceMeters)continue;
    if(roll<chances.recognizer&&recognizers.length<DEAD_ENDS.maxRecognizers){
      const spot=recognizerSpot(site,world);
      if(spot&&!taken.some(q=>Math.hypot(q.x-spot.x,q.s-spot.s)<DEAD_ENDS.tankSpacingMeters)){taken.push(spot);recognizers.push({...spot,yaw:site.yaw,mazeId:site.mazeId,deadEnd:site.index});}
      continue;
    }
    if(roll<chances.empty)continue;
    if(roll<chances.empty+chances.tank){
      if(tanks.length>=DEAD_ENDS.maxTanks)continue;
      const spot=tankSpot(site,world,tankRadius);
      if(!spot||taken.some(q=>Math.hypot(q.x-spot.x,q.s-spot.s)<DEAD_ENDS.tankSpacingMeters))continue;
      taken.push(spot);tanks.push({...spot,yaw:site.yaw,mazeId:site.mazeId,deadEnd:site.index});
    }else{
      const kind=POWER_UPS.kinds[Math.floor(kindRoll*POWER_UPS.kinds.length)];
      powerUps.push({id:powerUps.length,kind,x:site.x,s:site.s,deadEnd:site.index,takenAt:null});
    }
  }
  // The super tanks: in walled-off places, or at dead ends the roll left empty, or else in place of a dormant tank.
  const pick=seededRandom((seed^DEAD_ENDS.superTankSalt)>>>0),used=new Set([...tanks,...powerUps,...recognizers].map(p=>p.deadEnd));
  const free=deadEndSites(world).flatMap(site=>{
    if(site.sealed||used.has(site.index)||spawn&&Math.hypot(site.x-spawn.x,site.s-spawn.s)<DEAD_ENDS.spawnClearanceMeters)return [];
    const spot=tankSpot(site,world,tankRadius);
    return spot&&!taken.some(q=>Math.hypot(q.x-spot.x,q.s-spot.s)<DEAD_ENDS.tankSpacingMeters)?[{...spot,yaw:site.yaw,mazeId:site.mazeId,deadEnd:site.index}]:[];
  });
  pick();   // the first draw hardly differs between neighbouring seeds
  const spots=pocketSpots(world),superTanks=[],takeOne=list=>list.splice(Math.floor(pick()*list.length),1)[0];
  for(let n=DEAD_ENDS.minSuperTanks+Math.floor(pick()*(DEAD_ENDS.maxSuperTanks-DEAD_ENDS.minSuperTanks+1));n>0;n--){
    const inPocket=pick()<DEAD_ENDS.pocketSuperTank,open=spots.filter(p=>!superTanks.some(t=>t.pocket===p.pocket));
    const apart=free.filter(p=>!superTanks.some(t=>Math.hypot(t.x-p.x,t.s-p.s)<DEAD_ENDS.tankSpacingMeters));
    const spot=inPocket&&open.length?takeOne(open):apart.length?takeOne(apart):tanks.pop();
    if(spot)superTanks.push(spot);
  }
  if(superTanks.length&&powerUps.length&&!powerUps.some(p=>p.kind==='cloak'))powerUps[Math.floor(pick()*powerUps.length)].kind='cloak';
  for(const p of spots)if(!superTanks.includes(p)){
    const roll=pick(),kind=DEAD_ENDS.pocketKinds[Math.floor(pick()*DEAD_ENDS.pocketKinds.length)];
    if(roll<DEAD_ENDS.pocketPowerUp)powerUps.push({id:powerUps.length,kind,x:p.x,s:p.s,deadEnd:null,pocket:p.pocket,takenAt:null});
  }
  return {tanks,powerUps,recognizers,superTanks};
}

export const effectActive=(run,key)=>(run[key]??0)>run.time;
/** Clu's health and stored-shot capacity, raised by power-ups during a run. */
export const maxHealth=run=>run.maxHealth??CLU_HEALTH.max;
export const maxStoredShots=run=>run.maxExtraShots??CLU_WEAPON.maxExtraShots;

/** The Recognizer Clu flies, or null. */
const flown=run=>run.pilot?run.recognizers.find(e=>e.id===run.pilot.id&&e.state!=='destroyed')??null:null;
/** Whether the vehicle Clu is in has radar. */
export const radarActive=run=>((flown(run)??run).radarUntil??0)>run.time;
/** How much faster than normal a Recognizer stomps and climbs. */
export const stompRate=e=>1+POWER_UPS.stompQuickening*(e.quickenings??0);

function recognizerTouches(e,p){
  const world=worldFor(e),{marginMeters,soleHeightMeters}=POWER_UPS.flying;
  if(e.y-AIR_HULL.bottom-(p.y??groundAt(world,e.x,e.s))>soleHeightMeters||p.y!=null&&e.y-AIR_HULL.bottom<p.y-soleHeightMeters)return false;
  const dx=p.x-e.x,ds=p.s-e.s,c=Math.cos(e.yaw),n=Math.sin(e.yaw);
  return Math.hypot(Math.max(0,Math.abs(dx*c+ds*n)-AIR_HULL.halfWidth),Math.max(0,Math.abs(ds*c-dx*n)-AIR_HULL.halfDepth))<=marginMeters;
}
/** Gives the power-up to a Recognizer. Returns false if it has no use for it. */
function giveRecognizer(run,e,kind){
  const limit=POWER_UPS.recognizerLimit;
  if(kind==='repair'){
    const more=Math.min(limit,(e.repairs??0)+1)-(e.repairs??0);
    e.repairs=(e.repairs??0)+more;e.health=Math.min(RECOGNIZER_HEALTH+e.repairs,e.health+POWER_UPS.repair.maxHealthGain);
  }
  else if(kind==='rapidFire')e.quickenings=Math.min(limit,(e.quickenings??0)+1);
  else if(kind==='radar')e.radarUntil=run.time+POWER_UP_SECONDS.radar;
  else if(kind==='cloak')addCloak(e);
  else return false;
  return true;
}
function giveTank(run,kind){
  if(kind==='repair'){
    // The new hit point arrives filled; the rest heals as before.
    const before=maxHealth(run);run.maxHealth=Math.min(POWER_UPS.repair.maxHealthLimit+(run.superTankHealth??0),before+POWER_UPS.repair.maxHealthGain);
    run.health=Math.min(run.maxHealth,run.health+run.maxHealth-before);
  }
  else if(kind==='rapidFire'){
    run.maxExtraShots=Math.min(POWER_UPS.rapidFire.storedShotsLimit,maxStoredShots(run)+POWER_UPS.rapidFire.storedShotsGain);
    run.extraShots=run.maxExtraShots;run.shotRest=0;
  }
  else if(kind==='radar')run.radarUntil=run.time+POWER_UP_SECONDS.radar;
  // Each lasts one shot (run.js).
  else if(kind==='cloak')addCloak(run);
  return true;
}

/** Picks up any power-up touched by the vehicle Clu is in. */
export function collectPowerUps(run){
  if(run.crushed||run.teleport||!run.powerUps?.length)return;
  const craft=flown(run);
  if(run.pilot&&!craft)return;
  for(const p of run.powerUps){
    if(p.takenAt!=null||!(craft?recognizerTouches(craft,p):!!p.y===!!run.raised&&Math.hypot(run.x-p.x,run.s-p.s)<=POWER_UPS.pickupRadiusMeters))continue;
    if(!(craft?giveRecognizer(run,craft,p.kind):giveTank(run,p.kind)))continue;
    p.takenAt=run.time;
    run.powerUpNotice={kind:p.kind,at:run.time};
    run.events.push({type:'powerUp',kind:p.kind,id:p.id,x:p.x,y:(p.y??0)+3,s:p.s});
  }
}
