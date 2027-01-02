import {WRECK} from './wreck.js';
import {ConnectedRouteCache} from './connected-route-cache.js';
import {BOSS_TANK,bossMuzzlePoses,inBossCourt,bossCourtSector} from '../game/boss-tank.js';
import {inPatrolRegion} from '../levels/patrol-region.js';
import {enemyPlanningBudget} from './planning-budget.js';
import {finishStartup} from './startup-work.js';
import {groundRoute,searchGroundRoute,GroundRoutePlanner} from './ground-routing.js';
export {groundRoute} from './ground-routing.js';
const groundPlanners=new WeakMap();
import {radioRangeFor} from '../game/communication.js';
import { returningToCarrier, groundEscortGoal, ESCORT_NAVIGATION } from './carrier-escort.js';
import {configFor} from '../game/config.js';
import {worldFor,DEFAULT_WORLD,attachWorld} from '../levels/scenario.js';
import {hearingGoal} from './hearing.js';
import {tacticalEnabled,chooseManeuver} from './tactical.js';
import {patrolChoices} from './patrol-decisions.js';
import {aimingDistance,TANK_CREW,steerTank,throttleTank,fireTank} from './tank-gunner.js';
import {trackMobility} from './part-damage.js';
import {stabilizeTurret} from './turret.js';
import {raiseAlert} from './alertness.js';
import {CARRIER,carrierFor} from '../game/carrier.js';
import {clamp,angleDelta,config} from '../game/config.js';
import {groundAt,groundUnder} from '../levels/ground.js';
import {OUTING,startOutings,outingGoal,footing,followSurface} from './tank-outings.js';
import {overDrop} from './falls.js';
import {tanksNear,steerClear,speedLimit,backOut,keepApart} from './tank-traffic.js';
import {ringKeepOut,entersCircle,outsideCircle} from './tower-clearance.js';
// A ground tank's sensors, above the ground under it (e.y; the plinth raises it).
const SENSOR_HEIGHT=3.8;
const {MAZE_INSTANCES}=DEFAULT_WORLD;
import {SENSORS,SURPRISE,predict} from './recognizers.js';
import {formationTarget} from './formation.js';
import {intercept} from './intercept.js';
import {misjudged} from './enemy-fire.js';
export const ESCORT={count:2,turnRate:TANK_CREW.turnRate,turretRate:TANK_CREW.turretRate,fireRange:TANK_CREW.fireRange,spacing:38,damageAlertSeconds:5,damageProbeDistance:80};
export const GROUND_PATROL={count:3,stuckSeconds:5};
export const GROUND_NAVIGATION=Object.freeze({cellMeters:8,maxIterations:12000,detourMazeWidths:3,exitMarginMeters:32,partialProgressMeters:12,goalShiftMeters:12});
function* patrolHasExit(p,world,config,cache){
 // The authored maze is generated as one connected corridor graph; only the
 // traced blueprint contains free-floor pockets outside that graph.
 if(world.MAZE_KIND!=='blueprint')return true;
 if(!cache.points.has(p)){
  const b=world.MAZE_INSTANCES[p.mazeId].bounds,margin=GROUND_NAVIGATION.exitMarginMeters;
  const site=world.MAZE_INSTANCES[p.mazeId];
  const goal=site.beamPosition??{x:b.minX-margin,s:b.minS-margin};
  let routes=cache.routes.get(p.mazeId);
  if(!routes){
   routes=new ConnectedRouteCache((a,b)=>world.wallIntersection({...a,y:2},{...b,y:2},config.tankRadius+.5,true)===null);
   cache.routes.set(p.mazeId,routes);
  }
  const connection=routes.connection(p);
  const path=connection?[connection]:yield* searchGroundRoute(p,goal,{world,vehicleConfig:config,longRange:true,connectedGoal:n=>routes.connection(n),cellMeters:GROUND_NAVIGATION.cellMeters,maxIterations:site.patrols?40000:GROUND_NAVIGATION.maxIterations,detourMeters:world.MAZE_LENGTH*GROUND_NAVIGATION.detourMazeWidths});
  if(path.length)routes.add([p,...path]);
  cache.points.set(p,path.length>0);
 }
 return cache.points.get(p);
}
export const GROUND_TANK_COUNT=ESCORT.count+GROUND_PATROL.count*MAZE_INSTANCES.length;
export const groundTankCount=(world=DEFAULT_WORLD)=>ESCORT.count+world.MAZE_INSTANCES.reduce((sum,m)=>sum+(m.patrols?.groundCount??GROUND_PATROL.count)+(m.patrols?BOSS_TANK.count:0),0);
export function bossTankIndices(world){
 let index=ESCORT.count;const indices=[];
 for(const m of world.MAZE_INSTANCES){
  index+=m.patrols?.groundCount??GROUND_PATROL.count;
  if(m.patrols)for(let i=0;i<BOSS_TANK.count;i++)indices.push(index++);
 }
 return indices;
}
const patrolCache=new WeakMap();
function groundPatrolCells(world,vehicleConfig=configFor(null)){return finishStartup(prepareGroundPatrolCells(world,vehicleConfig));}
function* prepareGroundPatrolCells(world,vehicleConfig){
 const cached=patrolCache.get(world);if(cached?.radius===vehicleConfig.tankRadius)return cached.cells;
 const config=vehicleConfig;
 const {OPEN_CELLS,freePosition,wallIntersection}=world;
 const cells=[];
 for(const p of OPEN_CELLS){yield;if(freePosition(p.x,p.s,config.tankRadius+1)&&wallIntersection({...p,y:2},{...p,y:2},config.tankRadius+.5)===null)cells.push(p);}
 patrolCache.set(world,{radius:config.tankRadius,cells});return cells;
}
export function escortSlot(index,time,world=DEFAULT_WORLD){const CARRIER=carrierFor(world);return {x:CARRIER.startX+CARRIER.speed*time+(index%2?100:-100),s:CARRIER.s+(index-(ESCORT.count-1)/2)*ESCORT.spacing};}
export function createGroundTanks(random=Math.random,world=DEFAULT_WORLD,config=configFor(null)){return finishStartup(prepareGroundTanks(random,world,config));}
export function* prepareGroundTanks(random,world,config){
 const {MAZE_INSTANCES}=world,patrolCells=yield* prepareGroundPatrolCells(world,config),GROUND_TANK_COUNT=groundTankCount(world),CARRIER=carrierFor(world);
 const starts=[],exitCache={points:new Map(),routes:new Map()};
 for(const m of MAZE_INSTANCES)for(let sector=0;sector<(m.patrols?.groundCount??GROUND_PATROL.count)+(m.patrols?BOSS_TANK.count:0);sector++){
  // Keep broad spawn sectors when increasing density: narrower angular
  // slices can contain only sealed pockets of the traced maze.
  const boss=!!m.patrols&&sector>=m.patrols.groundCount;
  const sectorCount=m.patrols?.groundSpawnSectors??m.patrols?.groundCount??1;
  const candidates=patrolCells.filter(p=>p.mazeId===m.id&&(boss?
   inBossCourt(p,m)&&bossCourtSector(p,m)===sector-m.patrols.groundCount:
   inPatrolRegion(p,m,m.patrols?sector%sectorCount:null,sectorCount))&&starts.every(q=>Math.hypot(p.x-q.x,p.s-q.s)>30)&&!m.wreckSites?.some(q=>Math.hypot(p.x-q.x,p.s-q.s)<WRECK.keepOutMeters));
  // Blueprint outlines include enclosed pockets. Free floor alone does not
  // make a valid patrol spawn: the tank must be able to leave its corridor.
  let p;
  while(candidates.length){
   const [candidate]=candidates.splice(Math.floor(random()*candidates.length),1);
   if(yield* patrolHasExit(candidate,world,config,exitCache)){p=candidate;break;}
  }
  if(!p)throw new Error(`No connected ground patrol spawn in maze ${m.id}`);
  starts.push({...p,boss});
 }
 return Array.from({length:GROUND_TANK_COUNT},(_,index)=>{
  const patrol=index>=ESCORT.count,position=patrol?starts[index-ESCORT.count]:escortSlot(index,0,world),speed=patrol?0:Math.min(CARRIER.speed,config.maxSpeed);
  return attachWorld({...position,index,id:100+index,kind:'ground',role:patrol?'patrol':'escort',patrolSeed:Math.floor(random()*4294967296),weaponSeed:Math.floor(random()*4294967296),patrolGoal:null,alertUntil:0,y:3.8,yaw:patrol?random()*Math.PI*2:-Math.PI/2,turretYaw:0,speed,vx:speed,vs:0,vy:0,state:patrol?'patrol':'escort',health:position.boss?BOSS_TANK.health:BOSS_TANK.normalHealth,hit:0,recoil:0,cooldown:index*.2,memory:null,canSee:false,targetGone:false,nextSense:index*.025,nextRadio:0,lastBroadcast:-Infinity,neutralizationSent:false,goal:null,nextRoute:0,path:[]},world);
 });
}
/** A tank powered down at a labyrinth dead end, facing out (dead-ends.js). It wakes on
 *  a near sighting, a sound (neither from a cloaked Clu), a radio report or a hit, then patrols like the others. */
export function createDormantTank(spot,index,world,random,{boss=false}={}){
 return attachWorld({x:spot.x,s:spot.s,mazeId:spot.mazeId,boss,index,id:100+index,kind:'ground',role:'patrol',dormant:true,deadEnd:spot.deadEnd,patrolSeed:Math.floor(random()*4294967296),weaponSeed:Math.floor(random()*4294967296),patrolGoal:null,alertUntil:0,y:3.8,yaw:spot.yaw,turretYaw:0,speed:0,vx:0,vs:0,vy:0,state:'patrol',health:boss?BOSS_TANK.health:BOSS_TANK.normalHealth,hit:0,recoil:0,cooldown:0,memory:null,canSee:false,targetGone:false,nextSense:index*.025,nextRadio:0,lastBroadcast:-Infinity,neutralizationSent:false,goal:null,nextRoute:0,path:[]},world);
}
/** A dormant tank wakes: it powers up, pauses as if surprised, and joins the patrol. */
function wake(e,run){
 e.dormant=false;e.wokeAt=run.time;e.nextRoute=0;
 e.surprisedUntil=Math.max(e.surprisedUntil||0,run.time+SURPRISE.facingSeconds);
 run.events?.push({type:'tankWake',id:e.id,x:e.x,y:2,s:e.s});
}
function patrolGoal(e,now,others){
 const world=worldFor(e),court=e.boss&&e.pocket==null?world.MAZE_INSTANCES.find(m=>m.id===e.mazeId):null;
 const patrolCells=groundPatrolCells(world,configFor(e));
 if(court&&!inBossCourt(e,court)){
  const home=patrolCells.filter(p=>p.mazeId===e.mazeId&&inBossCourt(p,court)).sort((a,b)=>Math.hypot(a.x-e.x,a.s-e.s)-Math.hypot(b.x-e.x,b.s-e.s))[0];
  if(home){e.patrolGoal=null;return home;}
 }
 if(e.patrolGoal&&Math.hypot(e.x-e.patrolGoal.x,e.s-e.patrolGoal.s)>6)return e.patrolGoal;
 const cells=patrolCells.filter(p=>p.mazeId===e.mazeId);
 const random=()=>{e.patrolSeed=(Math.imul(e.patrolSeed,1664525)+1013904223)>>>0;return e.patrolSeed/4294967296;};
 // Patrol one visible corridor segment at a time; choose again at its end.
 // This keeps exploration responsive instead of repeatedly solving long routes.
 const navigable=p=>{
  if(court&&!inBossCourt(p,court))return false;
  if(Math.hypot(p.x-e.x,p.s-e.s)>=180||!clear(e,p))return false;
  const dx=p.x-e.x,ds=p.s-e.s,length2=dx*dx+ds*ds;
  return !others.some(o=>{
   if(o===e||!length2)return false;
   const t=((o.x-e.x)*dx+(o.s-e.s)*ds)/length2;
   return t>0&&t<1&&Math.hypot(e.x+t*dx-o.x,e.s+t*ds-o.s)<12;
  });
 };
 let reachable=cells.filter(navigable);
 if(!reachable.some(p=>Math.hypot(p.x-e.x,p.s-e.s)>20)){
  reachable=[];
  for(const radius of [12,24,48])for(let i=0;i<24;i++){const angle=i*Math.PI/12,p={x:e.x+Math.cos(angle)*radius,s:e.s+Math.sin(angle)*radius};if(navigable(p))reachable.push(p);}
 }
 for(const p of patrolChoices(e,reachable,random,now,180)){
  if(Math.hypot(p.x-e.x,p.s-e.s)<8)continue;
  e.patrolGoal={x:p.x,s:p.s};e.path=[e.patrolGoal];e.nextRoute=now+2;return e.patrolGoal;
 }
 return {x:e.x,s:e.s};
}
// (`keepOut`: the MCP's shield, tower-clearance.js.)
const clear=(a,b,world=worldFor(a))=>!entersCircle(a.keepOut,a,b)&&world.wallIntersection({x:a.x,s:a.s,y:2},{x:b.x,s:b.s,y:2},configFor(a).tankRadius+.5,true)===null;
// Impact direction is a local clue, not knowledge of the hidden shooter's position.
export function reactToGroundHit(e,projectile,now){
 if(e.targetGone)return;
 raiseAlert(e,now);e.nextSense=0;
 if(Math.hypot(projectile.vx,projectile.vs)<1e-6)return;
 e.threatYaw=-Math.atan2(-projectile.vx,-projectile.vs);
 e.threatUntil=now+ESCORT.damageAlertSeconds;e.threatGoal={x:e.x,s:e.s};
 for(let d=10;d<=ESCORT.damageProbeDistance;d+=10){
  const p={x:e.x-Math.sin(e.threatYaw)*d,s:e.s+Math.cos(e.threatYaw)*d};
  if(!clear(e,p))break;e.threatGoal=p;
 }
 e.nextRoute=0;
}
/** Where to go when what it sees is too high above it to aim at: away from it, or as nearly so as there is room; null when it needn't, or can't. */
function backAway(e,pose){
 if(!e.memory||!e.canSee){e.backing=false;e.standOff=0;return null;}
 const {x,s}=e.memory,up=(e.memory.craft!=null?e.memory.y:(e.memory.level??groundAt(worldFor(e),x,s))+2.3)-pose.y,distance=Math.hypot(e.x-x,e.s-s);
 e.standOff=aimingDistance(up,Math.hypot(pose.x-e.x,pose.s-e.s))+TANK_CREW.roomMeters;   // it comes no nearer than this
 e.backing=distance<e.standOff-(e.backing?0:TANK_CREW.roomMeters);const need=e.standOff;if(!e.backing)return null;
 const away=Math.atan2(e.x-x,e.s-s);
 for(const turn of [0,.4,-.4,.8,-.8,1.2,-1.2])for(const d of [need-distance+12,14]){
  const p={x:e.x+Math.sin(away+turn)*d,s:e.s+Math.cos(away+turn)*d};
  if(Math.hypot(p.x-x,p.s-s)>distance+3&&clear(e,p)&&!overDrop(worldFor(e),p.x,p.s,groundAt(worldFor(e),e.x,e.s)))return p;
 }
 return null;
}
export function updateGroundTanks(run,dt,moveTank,cannonPose){
 const config=configFor(run);
 const {freePosition}=worldFor(run);
 const active=run.enemyTanks.filter(e=>!e.teleport&&e.state!=='destroyed');
 let planner=groundPlanners.get(run);if(!planner){planner=new GroundRoutePlanner();groundPlanners.set(run,planner);}
 planner.update(active);
 const keepOut=ringKeepOut(run);
 const level=(a,b)=>Math.abs(groundUnder(a)-groundUnder(b))<4;   // not one over the other
 startOutings(run,active);
 for(const e of active){
  if(e.dormant){
   // The sleeping super tank (super-tank.js) sleeps too deeply to hear.
   if(e.memory||!e.boss&&hearingGoal(e,run.time)||run.time<(e.threatUntil||0))wake(e,run);
   else{e.speed=0;e.vx=e.vs=0;e.hit=Math.max(0,e.hit-dt*4);continue;}
  }
  e.keepOut=keepOut;
  if(e.turretHeading==null)e.turretHeading=e.yaw+e.turretYaw;
  e.cooldown=Math.max(0,e.cooldown-dt);e.recoil=Math.max(0,e.recoil-dt*4);e.hit=Math.max(0,e.hit-dt*4);
  if(e.memory&&run.time-e.memory.seenAt>SENSORS.memorySeconds){e.memory=null;e.canSee=false;e.goal=null;}
  let goal=e.outing?{x:e.x,s:e.s}:e.role==='patrol'&&!e.memory?patrolGoal(e,run.time,active):escortSlot(e.index,run.time+1,worldFor(run));
  if(e.memory){
   e.state=e.canSee?'pursue':'investigate';goal=predict(e.memory,run.time+1,worldFor(e));
   if(!e.canSee&&Math.hypot(e.x-goal.x,e.s-goal.s)<25){e.state='search';const phase=Math.floor((run.time-e.memory.seenAt)/5)+e.index;goal={x:goal.x+Math.cos(phase*2.4)*60,s:goal.s+Math.sin(phase*2.4)*60};}
   const formation=formationTarget(e,active,goal,radioRangeFor(e),{neighborRange:180,laneSpacing:ESCORT.spacing,trailingDistance:18});
   if(formation&&freePosition(formation.x,formation.s,config.tankRadius+1)&&clear(e,formation))goal=formation;
   e.leader=formation?.leader??e.id;
  }else{e.state=e.role==='patrol'?'patrol':'escort';e.leader=null;}
  const heard=!e.memory&&hearingGoal(e,run.time);if(heard){goal=heard;e.state='investigate';}
  const reacting=!e.canSee&&run.time<(e.threatUntil||0);
  if(reacting){goal=e.threatGoal;e.state='investigate';}
  const escorting=returningToCarrier(e,run.time);
  if(escorting){e.tactical=null;goal=groundEscortGoal(e,goal);}
  // A lift up to the walls' tops, and the way round there (tank-outings.js).
  const trip=outingGoal(run,e),high=!!trip?.high;
  if(trip&&!high)goal=trip.goal;
  const tactical=tacticalEnabled(run)&&!escorting&&!trip?chooseManeuver(e,run.time,[...run.recognizers,...active],enemyPlanningBudget(run)):null;
  if(tactical)goal=tactical.goal;
  const withdrawing=tactical&&['retreat','regroup'].includes(tactical.kind);
  const backing=!trip&&!escorting&&!withdrawing?backAway(e,cannonPose(e)):null;if(backing)goal=backing;
  goal=high?trip.goal??{x:e.x,s:e.s}:outsideCircle(keepOut,goal,e);
  e.goal=goal;
  const ready=planner.take(e);
  if(high)planner.cancel(e);
  if(ready&&!high&&Math.hypot(goal.x-ready.goal.x,goal.s-ready.goal.s)<GROUND_NAVIGATION.goalShiftMeters){
   const route=ready.path;
   while(route.length>1&&clear(e,route[1]))route.shift();
   if(route.length&&clear(e,route[0])){e.path=route;e.routeGoal=ready.goal;}
   else if(!e.path.length||!clear(e,e.path[0]))e.path=[];
   if(!e.path.length&&e.role==='patrol'&&!e.memory)e.patrolGoal=null;
  }
  if(!high&&run.time>=e.nextRoute){
   const continuing=e.path.length&&e.routeGoal&&Math.hypot(goal.x-e.routeGoal.x,goal.s-e.routeGoal.s)<GROUND_NAVIGATION.goalShiftMeters&&clear(e,e.path[0]);
   if(clear(e,goal)){planner.cancel(e);e.path=[goal];e.routeGoal={x:goal.x,s:goal.s};}
   else if(!continuing){
    const shared={world:worldFor(e),vehicleConfig:configFor(e),keepOut};
    const options=escorting||trip?{...shared,longRange:true,maxIterations:12000,detourMeters:worldFor(e).MAZE_LENGTH*2}:shared;
    const fallback=e.memory?{...shared,longRange:true,cellMeters:GROUND_NAVIGATION.cellMeters,maxIterations:GROUND_NAVIGATION.maxIterations,detourMeters:worldFor(e).MAZE_LENGTH*GROUND_NAVIGATION.detourMazeWidths,allowPartial:true}:null;
    planner.request(e,goal,options,fallback);
   }
   e.nextRoute=run.time+2;
  }
  while(!high&&e.path.length&&Math.hypot(e.x-e.path[0].x,e.s-e.path[0].s)<6&&(!e.path[1]||clear(e,e.path[1])))e.path.shift();
  const mobility=trackMobility(e);
  const destination=high?trip.goal:clear(e,goal)?goal:e.path[0];
  let targetSpeed=0;
  const near=tanksNear(e,active),from={x:e.x,s:e.s,yaw:e.yaw},free=(heading,meters)=>clear(e,{x:e.x-Math.sin(heading)*meters,s:e.s+Math.cos(heading)*meters});
  if(high&&destination){
   const dx=destination.x-e.x,ds=destination.s-e.s;
   targetSpeed=steerTank(e,-Math.atan2(dx,ds),Math.hypot(dx,ds),{maxSpeed:OUTING.speed,turnRate:ESCORT.turnRate*mobility.turn},dt);
   if(e.canSee&&['roam','return'].includes(e.outing.phase))targetSpeed=0;   // it stands and fires
  }else if(destination){
   const dx=destination.x-e.x,ds=destination.s-e.s,straight=reacting?e.threatYaw:-Math.atan2(dx,ds);
   const desired=reacting?straight:steerClear(e,near,straight,Math.hypot(dx,ds),e.speed,free,run.time);
   const maxSpeed=config.maxSpeed*(escorting?ESCORT_NAVIGATION.catchupSpeedMultiplier:1);
   targetSpeed=steerTank(e,desired,Math.hypot(dx,ds),{maxSpeed,turnRate:ESCORT.turnRate*mobility.turn},dt);
   if(!clear(e,goal)&&Math.abs(angleDelta(e.yaw,desired))>.2)targetSpeed=0;
   if(!withdrawing&&!backing&&e.canSee&&Math.hypot(e.x-e.memory.x,e.s-e.memory.s)<Math.max(100,e.standOff??0))targetSpeed=0;
  }
  const back=high?null:backOut(e,near,targetSpeed,free,run.time,dt);
  targetSpeed=back??Math.min(targetSpeed,speedLimit(e,near));
  targetSpeed*=mobility.speed*(e.boss?BOSS_TANK.speedMultiplier:1);
  throttleTank(e,targetSpeed,dt);
  const x=e.x,s=e.s,moveX=-Math.sin(e.yaw)*e.speed*dt,moveS=Math.cos(e.yaw)*e.speed*dt;
  // Steering must obey the same swept margin as pathfinding, including while turning.
  // Never over a cliff edge (the canyon escape's drops: falls.js).
  const reach=Math.hypot(moveX,moveS)>1e-9?4/Math.hypot(moveX,moveS):0;
  if(high){if(footing(e,x+moveX*reach*.75,s+moveS*reach*.75))moveTank(e,moveX,moveS);else e.speed=0;}
  else if(clear(e,{x:x+moveX,s:s+moveS})&&!overDrop(worldFor(e),x+moveX*reach,s+moveS*reach,groundAt(worldFor(e),x,s)))moveTank(e,moveX,moveS);
  else {e.speed=0;e.nextRoute=Math.min(e.nextRoute,run.time+.25);}
  keepApart(e,near,from);
  if(!run.crushed&&!run.teleport&&(high?level(e,run):!run.raised)&&Math.hypot(run.x-e.x,run.s-e.s)<config.tankRadius*2){e.x=x;e.s=s;e.speed=0;}
  e.vx=(e.x-x)/dt;e.vs=(e.s-s)/dt;
  if(high&&e.outing){followSurface(run,e);if(e.state==='destroyed')continue;}
  e.y=SENSOR_HEIGHT+groundUnder(e);
  if(Math.hypot(e.vx,e.vs)<e.speed*.1)e.speed=0;
  if(e.role==='patrol'&&!e.memory){
   e.stalledSeconds=Math.hypot(e.vx,e.vs)<.5?(e.stalledSeconds||0)+dt:0;
   if(e.stalledSeconds>GROUND_PATROL.stuckSeconds){e.patrolGoal=null;e.path=[];e.nextRoute=0;e.stalledSeconds=0;}
  }
  let aim=null;
  if(e.memory){const target=predict(e.memory,run.time,worldFor(e));const craft=e.memory.craft!=null;const at={...target,y:craft?e.memory.y:(e.memory.level??groundAt(worldFor(e),target.x,target.s))+2.3};const meets=intercept(cannonPose(e),at,{x:e.memory.vx,s:e.memory.vs,y:craft?e.memory.vy||0:0});if(meets)aim=misjudged(e,at,meets);}
  const muzzle=cannonPose(e);
  // Surprised: the turret holds while the crew takes in what it saw.
  const surprised=run.time<(e.surprisedUntil||0);
  const desired=surprised?e.turretHeading:reacting?e.threatYaw:aim?-Math.atan2(aim.x-muzzle.x,aim.s-muzzle.s):e.turretHeading;
  e.turretHeading=desired;stabilizeTurret(e,desired,ESCORT.turretRate,dt);
  const pose=cannonPose(e);
  if(surprised||withdrawing||!aim||!e.canSee||run.time-e.memory.seenAt>TANK_CREW.trackSeconds)continue;
  const muzzles=e.boss?bossMuzzlePoses(e).map(m=>({...m,y:m.y+groundUnder(e)})):[pose];
  for(const shell of fireTank(e,{pose,muzzles,aim,craft:e.memory.craft!=null,trackedSeconds:run.time-(e.trackingSince??run.time),clear:(from,to)=>clearShot(e,from,to,active)})){
   run.projectiles.push({...shell,faction:'enemy',owner:e.id,...(e.memory.craft!=null&&{craft:e.memory.craft})});
   run.events.push({type:'enemyShot',emitterId:e.id,x:shell.x,y:shell.y,s:shell.s});
  }
 }
}
function clearShot(e,pose,aim,others){
 const {wallIntersection,lineOfSight}=worldFor(e);
 if(wallIntersection({x:e.x,s:e.s,y:pose.y},pose)!==null||!lineOfSight(pose,aim))return false;
 const dx=aim.x-pose.x,ds=aim.s-pose.s,length=dx*dx+ds*ds;
 return !others.some(o=>{if(o===e)return false;const t=clamp(((o.x-pose.x)*dx+(o.s-pose.s)*ds)/length,0,1);return Math.hypot(o.x-pose.x-dx*t,o.s-pose.s-ds*t)<5;});
}
