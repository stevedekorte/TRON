import {spendCloak} from './cloak.js';
import {tankHullContact,constrainHullTurn} from './tank-hull-collision.js';
import {tankContactPose,resolveTurretMotion,holdLodgedTurret,damageWallFromTank} from './turret-collision.js';
import {bossMuzzlePoses} from '../game/boss-tank.js';
import {surfaceImpact} from './surface-impact.js';
import {configFor,attachSettings} from '../game/config.js';
import {createActiveTeleportPads as createTeleportPads} from '../levels/teleporters.js';
import {worldFor,DEFAULT_WORLD,attachWorld} from '../levels/scenario.js';
import {updateHearing} from './hearing.js';
import {TELEPORT_PADS,updateTeleporters} from './teleporters.js';
import {updateReinforcements} from './reinforcements.js';
import {createCarrierSearch,updateCarrierSearch} from './carrier-search.js';
import {createDataBeams,beginDataTransfer,collectData} from './data-beams.js';
import {createMcpShield,updateMcpShield,shellMeetsShield} from './mcp-shield.js';
import {createIoTower,updateIoTower} from './io-tower.js';
import {createWreck,updateWreck,wreckRising} from './wreck.js';
import {applyPartDamage} from './part-damage.js';
import {enemyHitPart,recordEnemyHit} from './hit-parts.js';
import {randomSeed,seededRandom} from '../game/random.js';
import {updateMouseAim,accelerateMouseAim} from './mouse-aim.js';
import {stabilizeTurret} from './turret.js';
import {finishStartup,finishStartupAsync} from './startup-work.js';
import {prepareGroundTanks,updateGroundTanks,reactToGroundHit,createDormantTank} from './ground-tanks.js';
import {updateBitGuide,BIT} from './bit-guide.js';
import {rollDeadEnds,POWER_UPS,collectPowerUps,maxHealth,maxStoredShots,DEAD_ENDS} from './dead-ends.js';
import {intercept} from './intercept.js';
import {groundAt,groundPitch,groundUnder} from '../levels/ground.js';
import {startFall,advanceFall} from './falls.js';
import {drivesOver} from './tank-hull-collision.js';
import {rollTops,TOPS} from '../levels/high-road.js';
import {prepareTops} from './tank-outings.js';
import {createLifts,syncLifts,updateLifts,holdOnLift} from './lifts.js';
import { TANK } from '../game/tank.js';
import { config, CLU_HEALTH, CLU_WEAPON, GUNNER, gunnerAimScale, TURBO, RECOGNIZER_SCALE, clamp, damp, angleDelta } from '../game/config.js';
import { createRecognizers, updateRecognizers, perceive, createParkedRecognizer } from './recognizers.js';
import {createSuperTank} from './super-tank.js';
import {updateRecognizerSwing} from './recognizer-swing.js';
import {muzzleOf} from './tank-gunner.js';
import {startTurbo,stopTurbo,rechargeTurbo,useTurbo} from './turbo.js';
import {takeTank} from './tank-takeover.js';
import {updateRecognizerCollisions} from './recognizer-collisions.js';
import {tryCapture,flyRecognizer,leaveRecognizer,groundedRecognizers,pilotedRecognizer,PILOT} from './recognizer-pilot.js';
import {damageVehicle} from './vehicle-damage.js';

export function createRun(seed=randomSeed(),world=DEFAULT_WORLD,settings=null){return finishStartup(prepareRun(seed,world,settings));}
export function createRunAsync(seed=randomSeed(),world=DEFAULT_WORLD,settings=null,yieldControl){return finishStartupAsync(prepareRun(seed,world,settings),yieldControl);}
function* prepareRun(seed,world,settings) {
  const config=settings?.vehicle||configFor(null);
  const {SPAWN}=world;
  const random=seededRandom(seed);
  const run={...SPAWN,seed,groundY:0,raised:false,inspection:false,teleportPads:createTeleportPads(world.MAZE_INSTANCES,world.WALL_HEIGHT),teleport:null,teleportArrival:null,teleportRevision:0,pursuitSeconds:0,reinforcementsSpawned:0,cruiseThrottle:false,gunner:false,mouseAim:null,turretLocked:false,gunnerLeveling:false,gunnerYawMotion:0,gunnerPitchMotion:0,gunnerZoom:GUNNER.minZoom,aimPitch:0,turretYaw:0,turretHeading:null,turretCentering:false,turboRemaining:0,turboCooldown:0,speed:0,steer:0,time:0,impact:0,status:'running',
    barrelJam:null,nextWallRamAt:-Infinity,carrierHealth:100,carrierHitAt:-Infinity,transferActive:false,carrierSearch:createCarrierSearch(),dataBeams:createDataBeams(random,world),mcpShield:createMcpShield(world),ioTower:createIoTower(world),wreck:createWreck(world,seed),dataCollected:0,enemyTanks:yield* prepareGroundTanks(random,world,config),health:CLU_HEALTH.max,won:false,crushed:false,killedBy:null,cooldown:0,extraShots:CLU_WEAPON.maxExtraShots,shotRest:0,fireWasDown:false,recoil:0,shots:0,kills:0,projectiles:[],events:[],recognizers:createRecognizers(random,world),radio:[]};
  if(config.aiMode!=='classic'&&config.aiSmallEncounter){run.recognizers=run.recognizers.slice(0,2);run.enemyTanks=run.enemyTanks.filter(e=>e.role==='patrol'&&e.mazeId===0).slice(0,1);if(run.enemyTanks[0])Object.assign(run.enemyTanks[0],{id:100,index:0});}
  // Dead ends of the central labyrinth: dormant tanks and power-ups (dead-ends.js).
  const smallEncounter=config.aiMode!=='classic'&&config.aiSmallEncounter;
  const deadEnds=smallEncounter?{tanks:[],powerUps:[],recognizers:[],superTanks:[]}:rollDeadEnds(seed,world,{spawn:SPAWN,tankRadius:config.tankRadius,occupied:run.enemyTanks});
  const dormantRandom=seededRandom((seed^DEAD_ENDS.seedSalt^0x1b873593)>>>0);
  for(const spot of deadEnds.tanks)run.enemyTanks.push(createDormantTank(spot,run.enemyTanks.length,world,dormantRandom));
  for(const spot of deadEnds.recognizers)run.recognizers.push(createParkedRecognizer(spot,run.recognizers.length,world,dormantRandom));
  deadEnds.superTanks.forEach((spot,i)=>run.enemyTanks.push(createSuperTank(spot,i,world,dormantRandom)));
  Object.assign(run,{powerUps:deadEnds.powerUps,maxHealth:CLU_HEALTH.max,maxExtraShots:CLU_WEAPON.maxExtraShots,radarUntil:0,cloakUntil:0,cloakLayers:0,powerUpNotice:null,bit:null,bitNextAt:BIT.firstSeconds});
  // On the walls' tops (levels/high-road.js). Their own stream, so that the other rolls don't change.
  const highRoad=smallEncounter?null:world.features?.find(f=>f.kind==='highRoad');
  if(highRoad)for(const p of rollTops(seededRandom((seed^TOPS.salt)>>>0),POWER_UPS.kinds))run.powerUps.push({id:run.powerUps.length,...p,...world.toWorld(p,highRoad),deadEnd:null,takenAt:null});
  run.scenario={...world.spec,runSeed:seed,configuration:settings?structuredClone(settings):null};
  if(settings){attachSettings(run,settings);for(const e of [...run.recognizers,...run.enemyTanks])attachSettings(e,settings);}
  run.lifts=createLifts(world);attachWorld(run,world);syncLifts(run);
  if(run.lifts.length)prepareTops(world);
  return run;
}

export const boostTank=run=>!run.crushed&&!run.teleport&&!run.transferActive&&startTurbo(run);
export const stopTankTurbo=stopTurbo;

// Opening pursuit is a real initial sighting, not a scripted tracking target.
export function startPursuit(run){
 const config=configFor(run);
  const forward={x:-Math.sin(run.yaw),s:Math.cos(run.yaw)};
  for(const [i,side,behind] of [[0,-340,320],[1,-170,310],[2,0,300],[3,170,310],[4,340,320]]){
    const e=run.recognizers[i];if(!e)continue;
    Object.assign(e,{x:run.x-forward.x*behind+Math.cos(run.yaw)*side,
      s:run.s-forward.s*behind+Math.sin(run.yaw)*side,yaw:run.yaw,
      vx:forward.x*config.enemySpeed,vs:forward.s*config.enemySpeed,nextSense:0});
    perceive(e,run,run.time);
    if(e.canSee)e.state='pursue';
  }
}

/** Are these two tanks on the same surface, not one over the other (the high road)? */
export const sameLevel=(a,b)=>Math.abs(groundUnder(a)-groundUnder(b))<4;

// Sweep in substeps smaller than the hull radius, with circle/box wall sliding.
export function moveTank(run,dx,ds) {
 const config=configFor(run);
 const {nearbyWalls,insideWall,closestWallPoint}=worldFor(run);
  const steps=Math.max(1,Math.ceil(Math.hypot(dx,ds)/.45)),radius=config.tankRadius;
  let hit=false;
  for(let i=0;i<steps;i++) {
    const oldX=run.x,oldS=run.s;run.x+=dx/steps;run.s+=ds/steps;
    if(run.enemyTanks?.some(e=>sameLevel(run,e)&&!e.teleport&&e.state!=='destroyed'&&Math.hypot(e.x-run.x,e.s-run.s)<radius*2)){run.x=oldX;run.s=oldS;hit=true;continue;}
    // A Recognizer standing on the ground (parked, or at the bottom of a stomp): its folded legs are solid.
    const legs=run.recognizers&&groundedRecognizers(run).find(e=>!run.raised&&Math.hypot(e.x-run.x,e.s-run.s)<radius+PILOT.columnRadius);
    if(legs){run.recognizerRam={id:legs.id,speed:Math.abs(run.speed)};run.x=oldX;run.s=oldS;hit=true;continue;}
    if(run.enemyTanks){
      for(let pass=0;pass<6;pass++){
        const contact=tankHullContact(run);if(!contact)break;hit=true;
        const incoming=Math.max(0,-(dx*contact.normal.x-ds*contact.normal.z)/Math.max(1e-8,Math.hypot(dx,ds)))*Math.abs(run.speed);
        damageWallFromTank(run,contact,incoming);
        run.x+=contact.nx*(contact.penetration+1e-5);run.s+=contact.ns*(contact.penetration+1e-5);
      }
      continue;
    }
    for(let pass=0;pass<3;pass++)for(const w of nearbyWalls(run.x,run.s,radius)) {
      if(run.groundY!=null&&drivesOver(w,run.groundY))continue;   // an enemy up on the walls (tank-outings.js)
      const point=closestWallPoint(w,run.x,run.s),inside=insideWall(w,run.x,run.s);
      if(!inside&&point.distance>=radius)continue;
      hit=true;
      if(inside){run.x=point.x+point.nx*(radius+1e-6);run.s=point.s+point.ns*(radius+1e-6);}
      else if(point.distance>1e-8){run.x+=(run.x-point.x)/point.distance*(radius-point.distance+1e-6);run.s+=(run.s-point.s)/point.distance*(radius-point.distance+1e-6);}

    }
  }
  return hit;
}

// Match the current model adapter's turret pivot and level muzzle in meters.
export function cannonPose(run) {
  const world=worldFor(run),ground=groundUnder(run);
  if(run.boss){const [a,b]=bossMuzzlePoses(run);return {...a,x:(a.x+b.x)/2,s:(a.s+b.s)/2,y:a.y+ground};}
  const {x,s,yaw}=muzzleOf(run);
  // On a slope (the MCP's plinth) the muzzle rises or falls with the hull.
  const reach=-(x-run.x)*Math.sin(yaw)+(s-run.s)*Math.cos(yaw);
  return {x,s,y:TANK.muzzle[1]+ground+Math.tan(groundPitch(world,run.x,run.s,yaw,run.groundY??null))*reach,yaw};
}

export function cannonTarget(run) {
 const {lineOfSight}=worldFor(run);
  const pose=cannonPose(run);
  if(run.gunner)return {manual:true,lock:false,id:null,distance:160,x:pose.x-Math.sin(pose.yaw)*Math.cos(run.aimPitch)*160,s:pose.s+Math.cos(pose.yaw)*Math.cos(run.aimPitch)*160,y:pose.y+Math.sin(run.aimPitch)*160};
  let best=null;
  for(const e of [...run.recognizers,...run.enemyTanks]) {
    if(e.teleport||e.piloted||e.state==='destroyed'||e.state==='materializing')continue;
    const targetY=e.kind==='ground'?groundUnder(e)+TANK.muzzle[1]:e.y+1;
    const dx=e.x-pose.x,ds=e.s-pose.s,distance=Math.hypot(dx,ds);
    const error=Math.abs(angleDelta(pose.yaw,-Math.atan2(dx,ds)));
    if(distance>CLU_WEAPON.assistRange||error>=Math.min(.4,Math.atan2(e.kind==='ground'?3.5:18*RECOGNIZER_SCALE,Math.max(1,distance))))continue;
    if(!lineOfSight(pose,{x:e.x,s:e.s,y:targetY}))continue;
    const aim=intercept(pose,{x:e.x,s:e.s,y:targetY},{x:e.vx,y:e.kind==='ground'?0:e.vy,s:e.vs},CLU_WEAPON.speed,CLU_WEAPON.lifetime);
    if(!aim||!lineOfSight(pose,aim))continue;
    // Beyond the gun's travel: too high, or (from the top of a wall) too close below.
    const aimPitch=Math.atan2(aim.y-pose.y,Math.hypot(aim.x-pose.x,aim.s-pose.s));
    if(aimPitch>GUNNER.maxPitch||aimPitch<GUNNER.minPitch)continue;
    if(!best||error<best.error)best={...aim,id:e.id,distance,error,lock:true,verticalAssist:e.kind!=='ground'};
  }
  // Unaimed shots leave along the barrel: level, or tilted with the hull on a slope.
  return best||{id:null,x:pose.x-Math.sin(pose.yaw)*160,s:pose.s+Math.cos(pose.yaw)*160,y:pose.y+Math.tan(groundPitch(worldFor(run),run.x,run.s,pose.yaw,run.groundY??null))*160,distance:160,lock:false};
}

export function updateWeapons(run,input,dt) {
 const {wallIntersection,lineOfSight}=worldFor(run);
  for(const e of run.recognizers)e.hit=Math.max(0,e.hit-dt*4);
  run.cooldown=Math.max(0,run.cooldown-dt);run.recoil=Math.max(0,run.recoil-dt*4);
  // Stored shots: the rapid fire power-up raises the capacity (dead-ends.js), not the refill time.
  const reserveRecharge=CLU_WEAPON.reserveRecharge,storedLimit=maxStoredShots(run);
  if(!run.crushed&&run.extraShots<storedLimit){
    run.shotRest+=dt;
    while(run.shotRest+1e-8>=reserveRecharge&&run.extraShots<storedLimit){
      run.extraShots++;
      run.shotRest=Math.max(0,run.shotRest-reserveRecharge);
    }
  }
  if(run.extraShots>=storedLimit)run.shotRest=0;
  // Held fire keeps its normal cadence; fresh presses can spend stored shots.
  const pressed=input.firePressed??(input.fire&&!run.fireWasDown);
  run.fireWasDown=!!input.fire;
  const spendExtra=run.cooldown>0&&pressed&&run.extraShots>0;
  if(!run.crushed&&!run.teleport&&input.fire&&(run.cooldown<=0||spendExtra)) {
    if(spendExtra)run.extraShots--;
    run.shotRest=0;
    const target=cannonTarget(run),pose=cannonPose(run),{x,s,y,yaw}=pose;
    const distance=target.lock?Math.max(1,target.distance):160;
    let dx=(target.lock||target.manual)?target.x-x:-Math.sin(yaw)*distance,ds=(target.lock||target.manual)?target.s-s:Math.cos(yaw)*distance;
    let dy=target.y-y;
    if(!run.gunner&&target.lock){
      // Independent per-shot randomness preserves seeded encounters. Spread never
      // points below the horizon on the level; an unassisted level shot stays exactly level.
      const random=seededRandom((run.seed^Math.imul(run.shots+1,2654435761))>>>0);
      const spreadScale=target.verticalAssist?CLU_WEAPON.recognizerSpreadScale:1;
      const yawSpread=CLU_WEAPON.assistYawSpread*spreadScale;
      const pitchSpread=CLU_WEAPON.assistPitchSpread*spreadScale;
      const shotYaw=-Math.atan2(dx,ds)+(random()*2-1)*yawSpread;
      const pitch=Math.atan2(dy,Math.hypot(dx,ds));
      // Down only at what is below the floor Clu stands on, as from the top of a wall.
      const lowest=target.y<groundUnder(run)?GUNNER.minPitch:0;
      const shotPitch=clamp(pitch+(target.verticalAssist&&Math.abs(pitch)>1e-8?(random()*2-1)*pitchSpread:0),lowest,GUNNER.maxPitch);
      dx=-Math.sin(shotYaw)*Math.cos(shotPitch);ds=Math.cos(shotYaw)*Math.cos(shotPitch);dy=Math.sin(shotPitch);
    }
    const length=Math.hypot(dx,ds,dy);
    // A muzzle poking into a wall cannot fire through it.
    if(lineOfSight({x:run.x,s:run.s,y},pose)){
      // The super tank fires both barrels at once, side by side.
      const muzzles=run.boss?bossMuzzlePoses(run).map(m=>({x:m.x,s:m.s})):[{x,s}];
      for(const muzzle of muzzles)run.projectiles.push({...muzzle,y,vx:dx/length*CLU_WEAPON.speed,vs:ds/length*CLU_WEAPON.speed,vy:dy/length*CLU_WEAPON.speed,life:CLU_WEAPON.lifetime});
    }
    run.cooldown=CLU_WEAPON.recharge;spendCloak(run);run.recoil=1;run.shots++;run.events.push({type:'shot',x,y,s});
  }
  for(const p of run.projectiles) {
    const steps=Math.max(1,Math.ceil(Math.hypot(p.vx,p.vs,p.vy)*dt/.8));
    for(let i=0;i<steps&&p.life>0;i++) {
      const next={x:p.x+p.vx*dt/steps,s:p.s+p.vs*dt/steps,y:p.y+p.vy*dt/steps};
      const surface=surfaceImpact(worldFor(run),p,next);
      if(surface){run.events.push(surface);p.life=0;break;}
      if(shellMeetsShield(run,p,p,next)){p.life=0;break;}
      const shotFrom={x:p.x,y:p.y,z:-p.s};
      Object.assign(p,next);
      if(p.faction==='enemy'){
        // Shot at the Recognizer Clu has stolen (disguise.js).
        const craft=p.craft!=null&&p.craft===run.pilot?.id?pilotedRecognizer(run):null;
        if(craft&&enemyHitPart(craft,p)){p.life=0;run.impact=1;damageVehicle(run,craft,1,{x:p.x,y:p.y,s:p.s},{source:'cannon'});continue;}
        const under=groundUnder;
        if(run.enemyTanks.some(e=>e.id!==p.owner&&!e.teleport&&e.state!=='destroyed'&&Math.hypot(p.x-e.x,p.s-e.s)<3.5&&p.y<under(e)+3.5&&p.y>under(e)-1)){p.life=0;continue;}
        if(!run.crushed&&!run.teleport&&Math.hypot(p.x-run.x,p.s-run.s)<3.5&&p.y<under(run)+3.5&&p.y>under(run)-1){
          p.life=0;if(run.inspection)continue;
          run.health=Math.max(0,run.health-1);run.impact=1;run.events.push({type:'hit',subject:'tank',shotFrom,fatal:run.health<=0,x:p.x,y:p.y,s:p.s});
          if(run.health<=0){const speed=run.speed;run.killedBy=p.owner??null;run.crushed=true;run.speed=0;run.events.push({type:'destroyed',subject:'tank',x:run.x,y:groundUnder(run),s:run.s,yaw:run.yaw,turretYaw:run.turretYaw,vx:-Math.sin(run.yaw)*speed,vs:Math.cos(run.yaw)*speed,hit:{x:p.x,y:p.y,z:-p.s}});}
        }
        continue;
      }
      for(const e of [...run.recognizers,...run.enemyTanks]) {
        if(e.teleport||e.state==='destroyed'||e.state==='materializing')continue;
        const hitPart=enemyHitPart(e,p);
        if(hitPart) {
          recordEnemyHit(e,p,hitPart,run.time);
          const {critical,damage}=applyPartDamage(e,hitPart);e.hit=1;p.life=0;
          if(e.kind==='ground'&&e.health>0)reactToGroundHit(e,p,run.time);run.events.push({type:'hit',subject:e.kind==='ground'?'enemyTank':'recognizer',id:e.id,shotFrom,hitPart,critical,damage,fatal:e.health===0,x:p.x,y:p.y,s:p.s});
          if(e.health===0){e.state='destroyed';e.canSee=false;e.memory=null;run.kills++;run.events.push({type:'destroyed',subject:e.kind==='ground'?'enemyTank':undefined,turretYaw:e.turretYaw,id:e.id,hitPart,critical,x:e.x,y:e.kind==='ground'?groundUnder(e):e.y,s:e.s,yaw:e.yaw,fold:e.fold||0,vx:e.vx,vy:e.vy,vs:e.vs,hit:{x:p.x,y:p.y,z:-p.s}});}
          break;
        }
      }
    }
    p.life-=dt;
  }
  run.projectiles=run.projectiles.filter(p=>p.life>0);
}

export function step(run,input,dt) {
 if(run.won)return;
 if(run.teleport||run.crushed)run.barrelJam=null;
 const config=configFor(run);
  if(run.crushed){run.gunnerLeveling=false;run.gunnerYawMotion=0;run.gunnerPitchMotion=0;run.cruiseThrottle=false;input={};run.speed=0;run.steer=0;run.turretCentering=false;run.turboRemaining=0;}
  updateTeleporters(run);updateHearing(run);
  if(run.teleport){input={};run.speed=0;run.steer=0;run.cruiseThrottle=false;run.gunnerYawMotion=0;run.gunnerPitchMotion=0;run.turretCentering=false;run.turretLocked=false;}
  const skipRising=wreckRising(run)&&!!(input.firePressed||input.takeCraft);
  if(wreckRising(run)){input={};run.speed=0;run.steer=0;run.cruiseThrottle=false;}
  // Flying a stolen Recognizer (recognizer-pilot.js): the controls are its; the tank waits.
  if(run.pilot&&run.crushed)leaveRecognizer(run);
  // A sleeping tank: by touch from Clu's tank, with Enter from a Recognizer (tank-takeover.js).
  if((!run.pilot||input.takeCraft)&&takeTank(run))input={};
  const pilotInput=run.pilot&&!run.crushed?input:null;
  // Going over a cliff (falls.js): no control; the fall carries the tank.
  const falling=!!run.fall&&!run.crushed;
  if(falling){input={};run.speed=0;run.steer=0;run.cruiseThrottle=false;run.turboRemaining=0;}
  if(pilotInput){if(pilotInput.turbo&&pilotInput.throttle>0)boostTank(run);input={};run.speed=0;run.steer=0;run.cruiseThrottle=false;run.gunnerYawMotion=0;run.gunnerPitchMotion=0;}
  if(!pilotInput)run.leaveWasDown=!!input.leaveCraft;
  if(!run.teleport)beginDataTransfer(run);
  if(run.transferActive&&!run.crushed){input={...input,throttle:0,steer:0};run.speed=0;run.steer=0;run.turboRemaining=0;run.cruiseThrottle=false;}
  rechargeTurbo(run,dt);
  run.time+=dt;run.impact=Math.max(0,run.impact-dt*2.5);
  updateLifts(run,dt);
  const contactPoseBefore=tankContactPose(run);
  const hullYawBefore=run.yaw,aimScale=run.gunner?gunnerAimScale(run.gunnerZoom):1;
  const turretInput=clamp(input.turret||0,-1,1),pitchInput=clamp(input.aimPitch||0,-1,1);
  const manualAim=turretInput||pitchInput||input.mouseTarget;
  if(manualAim){
    if(run.turretLocked){run.turretCentering=false;run.gunnerLeveling=false;}
    run.turretLocked=false;
    if(input.mouseTarget){run.turretCentering=false;run.gunnerLeveling=false;}
  }
  if(pitchInput)run.gunnerLeveling=false;
  if(turretInput)run.turretCentering=false;
  const centering=run.turretCentering||run.turretLocked,leveling=run.gunnerLeveling||run.turretLocked;
  const yawBefore=angleDelta(0,run.turretYaw),pitchBefore=run.aimPitch;
  const mouseAim=updateMouseAim(run,input,aimScale);
  const yawCommand=centering?Math.sign(yawBefore):mouseAim?.yaw??turretInput;
  const pitchCommand=leveling?-Math.sign(pitchBefore):mouseAim?.pitch??pitchInput;
  let yawMotion=yawCommand,pitchMotion=pitchCommand;
  if(run.gunner){
    const ease=(current,target)=>{const value=damp(current||0,target,target?GUNNER.aimResponse:GUNNER.aimBrakeResponse,dt);return !target&&Math.abs(value)<.0001?0:value;};
    run.gunnerYawMotion=mouseAim?accelerateMouseAim(run.gunnerYawMotion,yawCommand,dt):ease(run.gunnerYawMotion,yawCommand);
    run.gunnerPitchMotion=mouseAim?accelerateMouseAim(run.gunnerPitchMotion,pitchCommand,dt):ease(run.gunnerPitchMotion,pitchCommand);
    yawMotion=run.gunnerYawMotion;pitchMotion=run.gunnerPitchMotion;
  }else{run.gunnerYawMotion=0;run.gunnerPitchMotion=0;}
  let yawStep=yawMotion*config.turretSpeed*dt*aimScale;
  const worldHeading=hullYawBefore+yawBefore;
  if(run.turretHeading==null||run.crushed)run.turretHeading=worldHeading;
  // Input steers from the actual sight, avoiding queued rotation when the motor saturates.
  if(!centering&&yawMotion!==0)run.turretHeading=worldHeading-yawStep;
  if(centering&&(yawBefore===0||yawBefore*yawStep>0&&Math.abs(yawStep)>=Math.abs(yawBefore))){
    run.turretYaw=0;run.turretCentering=false;run.gunnerYawMotion=0;
  }else run.turretYaw=angleDelta(0,yawBefore-yawStep);
  if(run.gunner||leveling){
    let pitchStep=pitchMotion*GUNNER.pitchRate*dt*aimScale;
    if(leveling&&(pitchBefore===0||pitchBefore*pitchStep<0&&Math.abs(pitchStep)>=Math.abs(pitchBefore))){
      run.aimPitch=0;run.gunnerLeveling=false;run.gunnerPitchMotion=0;
    }else{
      const pitch=pitchBefore+pitchStep;
      run.aimPitch=clamp(pitch,GUNNER.minPitch,GUNNER.maxPitch);
      if(pitch!==run.aimPitch)run.gunnerPitchMotion=0;
    }
  }
  if(input.turbo&&input.throttle>0)boostTank(run);
  const boosting=run.turboRemaining>0,previousSpeed=run.speed;
  const speedLimit=config.maxSpeed*(boosting?TURBO.speedMultiplier:1);
  const throttle=input.throttle||0;
  if(throttle<0)run.cruiseThrottle=false;
  const acceleration=config.acceleration*(boosting?TURBO.accelerationMultiplier:1);
  useTurbo(run,dt);
  if(throttle>0)run.speed+=(run.speed<0?config.braking:acceleration)*dt;
  else if(throttle<0)run.speed-=(run.speed>0?config.braking:acceleration*.6)*dt;
  else run.speed=Math.sign(run.speed)*Math.max(0,Math.abs(run.speed)-config.drag*dt);
  // Ease back to cruise speed at the end instead of snapping downward.
  const limit=boosting?speedLimit:Math.max(speedLimit,previousSpeed-config.braking*dt);
  const reverseLimit=boosting?speedLimit*TURBO.reverseRatio:Math.max(config.reverseSpeed,-previousSpeed-config.braking*dt);
  run.speed=clamp(run.speed,-reverseLimit,limit);
  run.steer=damp(run.steer,input.steer||0,8,dt);
  const turnFactor=.65+.35*(1-Math.min(1,Math.abs(run.speed)/config.maxSpeed));
  run.yaw-=run.steer*config.steering*turnFactor*(run.speed<-.5?-1:1)*dt;
  constrainHullTurn(run,hullYawBefore);
  if(centering)run.turretHeading=run.yaw+run.turretYaw;
  else{
    run.turretYaw=yawBefore;
    stabilizeTurret(run,run.turretHeading,config.turretSpeed,dt);
  }
  const beforeX=run.x,beforeS=run.s;
  if(!run.barrelJam&&moveTank(run,-Math.sin(run.yaw)*run.speed*dt,Math.cos(run.yaw)*run.speed*dt)) {
    const travel=Math.hypot(run.x-beforeX,run.s-beforeS);
    const lostSpeed=Math.max(0,Math.abs(run.speed)-travel/dt);
    if(lostSpeed>2)run.impact=Math.max(run.impact,Math.min(1,lostSpeed/14));
    // Preserve tangential travel; only stop drive speed when actually blocked.
    // This also allows immediate reverse instead of braking stored wall pressure.
    if(travel<Math.abs(run.speed)*dt*.05)run.speed=0;
  }
  if(!holdLodgedTurret(run,input,dt))resolveTurretMotion(run,contactPoseBefore,dt);
  holdOnLift(run);
  if(wreckRising(run));else if(pilotInput)flyRecognizer(run,pilotInput,dt);else tryCapture(run);
  if(falling)advanceFall(run,dt);else startFall(run);
  updateCarrierSearch(run,dt);updateRecognizers(run,dt);updateReinforcements(run,dt);updateGroundTanks(run,dt,moveTank,cannonPose);updateRecognizerCollisions(run,dt);updateRecognizerSwing(run.recognizers,dt);updateMcpShield(run,dt);updateIoTower(run);updateWreck(run,skipRising);updateWeapons(run,input,dt);collectData(run,dt);collectPowerUps(run);updateBitGuide(run,dt);updateTeleporters(run);updateHearing(run);
  if(run.crushed)run.health=0;
  else if(run.health>0&&run.health<maxHealth(run))run.health=Math.min(maxHealth(run),run.health+CLU_HEALTH.max*dt/CLU_HEALTH.rechargeSeconds);
}

/** Resume the outside world without advancing the tank controller or objectives. */
export function stepCycleWorld(run,dt){
 updateHearing(run);
 updateCarrierSearch(run,dt);updateRecognizers(run,dt);updateReinforcements(run,dt);updateRecognizerSwing(run.recognizers,dt);
 updateGroundTanks(run,dt,moveTank,cannonPose);updateWeapons(run,{},dt);updateHearing(run);
}
