// What waits at the dead ends of the central labyrinth (src/levels/labyrinth-dead-ends.js).
// Each game rolls a die for every dead end: half are empty, a quarter hold a dormant enemy
// tank, a quarter a power-up. The roll uses its own stream from the run seed, so the rest of
// the run's seeded draws (tank patrols, Recognizers) are unchanged and replays match.
//
// Dormant tanks sit powered down at the end of their corridor, facing out. They see only
// within the near range all around (SENSORS.groundNearRange) and wake when they see Clu
// there, hear Clu, get a radio report, or are shot; then they patrol like the rest.
//
// Power-ups (picked up by driving through them):
//   repair     cube         restores health; healing beyond full becomes shield (absorbs hits)
//   rapidFire  tetrahedron  halves the reload and stored-shot recharge
//   radar      octahedron   shows every enemy through walls
//   cloak      icosahedron  enemies see Clu only within the near range; firing ends it
import {LABYRINTH_DEAD_ENDS} from '../levels/labyrinth-dead-ends.js';
import {seededRandom} from '../game/random.js';
import {CLU_HEALTH} from '../game/config.js';

export const DEAD_ENDS=Object.freeze({
  chances:Object.freeze({empty:.5,tank:.25,powerUp:.25}),
  maxTanks:12,               // extra rendered tanks are reserved for these (view.js)
  spawnClearanceMeters:120,  // nothing within this of Clu's start
  tankSpacingMeters:30,      // from other tanks' starts
  seedSalt:0x6d2b79f5,
});
export const POWER_UPS=Object.freeze({
  kinds:Object.freeze(['repair','rapidFire','radar','cloak']),
  pickupRadiusMeters:6,
  repair:Object.freeze({amount:CLU_HEALTH.max,maxShield:2}),
  rapidFire:Object.freeze({seconds:15,rechargeScale:.5}),
  radar:Object.freeze({seconds:8}),
  cloak:Object.freeze({seconds:10}),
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

/** Rolls every dead end. Returns {tanks:[{x,s,yaw,mazeId,deadEnd}], powerUps:[{id,kind,x,s,deadEnd}]}. */
export function rollDeadEnds(seed,world,{spawn=world.SPAWN,tankRadius=3.5,occupied=[]}={}){
  const random=seededRandom((seed^DEAD_ENDS.seedSalt)>>>0),{chances}=DEAD_ENDS;
  const tanks=[],powerUps=[],taken=[...occupied];
  for(const site of deadEndSites(world)){
    const roll=random(),kindRoll=random(); // two draws per site whatever the outcome, so sites stay independent
    if(spawn&&Math.hypot(site.x-spawn.x,site.s-spawn.s)<DEAD_ENDS.spawnClearanceMeters)continue;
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
  return {tanks,powerUps};
}

export const effectActive=(run,key)=>(run[key]??0)>run.time;

/** Picks up any power-up Clu drives through. */
export function collectPowerUps(run){
  if(run.crushed||run.teleport||!run.powerUps?.length)return;
  for(const p of run.powerUps){
    if(p.takenAt!=null||Math.hypot(run.x-p.x,run.s-p.s)>POWER_UPS.pickupRadiusMeters)continue;
    p.takenAt=run.time;
    if(p.kind==='repair'){
      const healed=Math.min(CLU_HEALTH.max-run.health,POWER_UPS.repair.amount);
      run.health+=healed;
      run.shield=Math.min(POWER_UPS.repair.maxShield,(run.shield??0)+POWER_UPS.repair.amount-healed);
    }
    else if(p.kind==='rapidFire')run.rapidFireUntil=run.time+POWER_UPS.rapidFire.seconds;
    else if(p.kind==='radar')run.radarUntil=run.time+POWER_UPS.radar.seconds;
    else if(p.kind==='cloak')run.cloakUntil=run.time+POWER_UPS.cloak.seconds;
    run.events.push({type:'powerUp',kind:p.kind,id:p.id,x:p.x,y:3,s:p.s});
  }
}

/** A shot that reaches Clu: the shield takes it first. Returns true when absorbed. */
export function shieldAbsorbs(run){
  if(!(run.shield>0))return false;
  run.shield--;return true;
}
