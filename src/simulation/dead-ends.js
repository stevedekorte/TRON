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
//   radar      octahedron   shows every enemy through walls for 4 minutes
//   cloak      icosahedron  enemies see Clu only within the near range until Clu fires
import {LABYRINTH_DEAD_ENDS} from '../levels/labyrinth-dead-ends.js';
import {seededRandom} from '../game/random.js';
import {CLU_HEALTH,CLU_WEAPON} from '../game/config.js';
import {AIR_HULL} from './maneuver-geometry.js';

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
});
export const POWER_UPS=Object.freeze({
  kinds:Object.freeze(['repair','rapidFire','radar','cloak']),
  pickupRadiusMeters:6,
  repair:Object.freeze({maxHealthGain:1,maxHealthLimit:CLU_HEALTH.max+3}),
  rapidFire:Object.freeze({storedShotsGain:2,storedShotsLimit:CLU_WEAPON.maxExtraShots+6}),
  noticeSeconds:4,           // the pickup's line on the HUD
});

const labyrinthOf=world=>world.MAZE_INSTANCES?.find(m=>m.kind==='labyrinth');

/** The labyrinth's dead ends in world coordinates (empty for other layouts). */
export function deadEndSites(world){
  const maze=labyrinthOf(world);if(!maze||!world.toWorld)return [];
  return LABYRINTH_DEAD_ENDS.map((d,index)=>({index,...world.toWorld(d,maze),yaw:d.yaw+maze.angle,depthMeters:d.depthMeters,mazeId:maze.id}));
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
 * recognizers:[{x,s,yaw,mazeId,deadEnd}], superTank:{x,s,yaw,mazeId,deadEnd}|null}.
 */
export function rollDeadEnds(seed,world,{spawn=world.SPAWN,tankRadius=3.5,occupied=[]}={}){
  const random=seededRandom((seed^DEAD_ENDS.seedSalt)>>>0),{chances}=DEAD_ENDS;
  const tanks=[],powerUps=[],recognizers=[],taken=[...occupied];
  for(const site of deadEndSites(world)){
    const roll=random(),kindRoll=random(); // two draws per site whatever the outcome, so sites stay independent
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
  // The super tank: at a dead end the roll left empty, or else in place of a dormant tank.
  const pick=seededRandom((seed^DEAD_ENDS.superTankSalt)>>>0),used=new Set([...tanks,...powerUps,...recognizers].map(p=>p.deadEnd));
  const free=deadEndSites(world).flatMap(site=>{
    if(used.has(site.index)||spawn&&Math.hypot(site.x-spawn.x,site.s-spawn.s)<DEAD_ENDS.spawnClearanceMeters)return [];
    const spot=tankSpot(site,world,tankRadius);
    return spot&&!taken.some(q=>Math.hypot(q.x-spot.x,q.s-spot.s)<DEAD_ENDS.tankSpacingMeters)?[{...spot,yaw:site.yaw,mazeId:site.mazeId,deadEnd:site.index}]:[];
  });
  const superTank=free.length?free[Math.floor(pick()*free.length)]:tanks.pop()??null;
  if(superTank&&powerUps.length&&!powerUps.some(p=>p.kind==='cloak'))powerUps[Math.floor(pick()*powerUps.length)].kind='cloak';
  return {tanks,powerUps,recognizers,superTank};
}

export const effectActive=(run,key)=>(run[key]??0)>run.time;
/** Clu's health and stored-shot capacity, raised by power-ups during a run. */
export const maxHealth=run=>run.maxHealth??CLU_HEALTH.max;
export const maxStoredShots=run=>run.maxExtraShots??CLU_WEAPON.maxExtraShots;

/** Picks up any power-up Clu drives through. */
export function collectPowerUps(run){
  if(run.crushed||run.teleport||!run.powerUps?.length)return;
  for(const p of run.powerUps){
    if(p.takenAt!=null||Math.hypot(run.x-p.x,run.s-p.s)>POWER_UPS.pickupRadiusMeters)continue;
    p.takenAt=run.time;
    if(p.kind==='repair'){
      // The new hit point arrives filled; the rest heals as before.
      const before=maxHealth(run);run.maxHealth=Math.min(POWER_UPS.repair.maxHealthLimit+(run.superTankHealth??0),before+POWER_UPS.repair.maxHealthGain);
      run.health=Math.min(run.maxHealth,run.health+run.maxHealth-before);
    }
    else if(p.kind==='rapidFire'){
      run.maxExtraShots=Math.min(POWER_UPS.rapidFire.storedShotsLimit,maxStoredShots(run)+POWER_UPS.rapidFire.storedShotsGain);
      run.extraShots=run.maxExtraShots;run.shotRest=0;
    }
    // Radar and cloak last until Clu fires (run.js).
    else if(p.kind==='radar')run.radarUntil=run.time+POWER_UP_SECONDS.radar;
    else if(p.kind==='cloak')run.cloakUntil=Infinity;
    run.powerUpNotice={kind:p.kind,at:run.time};
    run.events.push({type:'powerUp',kind:p.kind,id:p.id,x:p.x,y:3,s:p.s});
  }
}
