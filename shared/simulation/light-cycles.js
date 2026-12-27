import {gridSpeedAt,applyGridSpeed} from './cycle-speed-ramp.js';
import {planCycleAI,usesBoundedAI,resetCycleAI} from './cycle-ai/controller.js';
import {nextCycleSpeed} from './cycle-ai/speed.js';
import {rewardCycleWallOwner} from './cycle-reserve-reward.js';
import {cycleReactionProfile,sampleCycleReaction} from './cycle-reaction.js';
import {cycleReactionClearance} from './cycle-ai-clearance.js';
import {continuousCycle,turnContinuousCycle,advanceContinuousCycles,cycleCollisionTrails,sweepCycleSegment} from './cycle-continuous.js';
import {damageCycleTrail,expireDamagedTrails} from './cycle-trail-damage.js';
import {cycleWallContact} from './cycle-wall-contact.js';
import {trimCycleTrails,rebuildTrailOccupancy} from './cycle-trails.js';
import {enterRoadMode,advanceRoadCycle,setRoadSpeedControl} from './cycle-road.js';
import {ARENA_WALL,arenaWallBlocked,wallImpact,breachContains} from './config/arena-breaches.js';
import { LIGHT_CYCLES as C, CYCLE_JEV, CYCLE_TESTING, CYCLE_DIRECTIONS as DIR, cycleTrailState, cycleFraction } from './config/light-cycles.js';
import { arenaSite } from './levels/arena.js';
const raceWorlds=new WeakMap();
// The exit route's collision (outside-route.js), installed only while the route is
// switched on (src/game/exit-route.js), so the simulation never loads it otherwise.
let outsideRouteContact=null;
export const installOutsideRouteContact=contact=>{outsideRouteContact=contact;};
// Cycles have their own arena walls, with breaches (arena-breaches.js), not the world's solid ones.
export const attachCycleWorld=(race,world)=>raceWorlds.set(race,world?.withoutFeature?.('arena')??world);
const side=C.halfCells*2+1;
const cell=(x,z)=>(Math.round(z)+C.halfCells)*side+Math.round(x)+C.halfCells;
const inside=(x,z)=>Math.abs(x)<=C.halfCells&&Math.abs(z)<=C.halfCells;
const occupant=(r,x,z)=>inside(Math.round(x),Math.round(z))?r.occupied[cell(x,z)]:(r.outerOccupied?.[`${Math.round(x)},${Math.round(z)}`]??0);
const outsideClear=(r,x,z)=>{
 if(Math.max(Math.abs(x),Math.abs(z))*C.cellMeters<ARENA_WALL.outerMeters)return true;
 const world=raceWorlds.get(r);if(!world)return true;
 const p={x:r.site.x+x*C.cellMeters,s:r.site.s-z*C.cellMeters,y:1};
 return world.wallIntersection(p,p,ARENA_WALL.cycleRadiusMeters)===null;
};
export const cycleCellFree=(r,x,z)=>!arenaWallBlocked(r,x,z)&&occupant(r,x,z)===0&&outsideClear(r,x,z);
const free=cycleCellFree;
// Teammates conserve boost until racing a nearby opponent in the same direction.
function hasTurboReason(r,b){
 const player=r.cycles.find(c=>c.id===r.playerId);
 if(!player||b.team!==player.team)return true;
 const [fx,fz]=b.escaped?[-Math.sin(b.yaw),-Math.cos(b.yaw)]:DIR[b.dir];
 const lead=b.boosting?C.teammateTurboReleaseLeadMeters:C.teammateTurboLeadMeters;
 return r.cycles.some(other=>{
  if(!other.alive||other.team===b.team||!!other.escaped!==!!b.escaped)return false;
  const [ox,oz]=other.escaped?[-Math.sin(other.yaw),-Math.cos(other.yaw)]:DIR[other.dir];
  if(fx*ox+fz*oz<C.teammateRaceHeadingDot)return false;
  const dx=(other.x-b.x)*C.cellMeters,dz=(other.z-b.z)*C.cellMeters;
  return Math.hypot(dx,dz)<=C.teammateRaceRangeMeters&&Math.abs(dx*fz-dz*fx)<=C.teammateRaceLaneMeters&&dx*fx+dz*fz>=-lead;
 });
}
function random(r){r.seed=(Math.imul(r.seed,1664525)+1013904223)>>>0;return r.seed/4294967296;}
export function createCycleRace(world,seed=1982){
  const site=arenaSite(world);
  if(!site)return null;
  const r={site,seed:seed>>>0,round:0,scores:[0,0,0,0],time:0};
  attachCycleWorld(r,world);resetCycleRound(r);return r;
}
export function configureCycleMatch(r,matchIndex){
 r.teamCount=matchIndex===0?2:2+Math.floor(random(r)*3);
 r.cyclesPerTeam=matchIndex===0?3:1+Math.floor(random(r)*3);
}
export function resetCycleRound(r){
  resetCycleAI(r);
  r.continuousTrails=false;r.arenaPaused=false;r.attemptResolved=false;r.pendingTurns=[];r.round++;r.phase='countdown';r.remaining=C.countdownSeconds;r.elapsed=0;r.accumulator=0;r.winner=null;
  r.occupied=new Uint8Array(side*side);r.outerOccupied={};r.breaches??=[];
  // Breaches outlive a round, then heal; the count survives session resets with the breaches.
  r.breachRounds=(r.breachRounds??0)+1;if(C.breachHealRounds>0&&r.breachRounds>C.breachHealRounds){r.breaches=[];r.breachRounds=1;}r.trails=[];r.crashes=[];
  if((r.startWithBreach??CYCLE_TESTING.startWithBreach)&&r.playerId!==undefined&&!r.breaches.some(b=>b.axis==='z'&&b.sign===-1&&b.along===0))r.breaches.push({axis:'z',sign:-1,along:0,id:r.breaches.length,time:r.time});
  const startRow=(ARENA_WALL.innerMeters-C.lengthMeters/2-C.lengthMeters*C.startWallClearanceLengths)/C.cellMeters;
  const teams=r.teamCount??2,count=r.cyclesPerTeam??3;
  r.cycles=Array.from({length:teams*count},(_,id)=>{
    const team=Math.floor(id/count),slot=id%count;
    const lane=(slot-(count-1)/2)*(r.formationSpacingCells??(r.entranceFormation&&team===0?C.entranceFormationSpacingCells:12));
    const north=r.entranceFormation?team===0:team===1;
    const x=team<2?lane:(team===2?-startRow:startRow),z=team<2?(north?-startRow:startRow):lane;
    const dir=team<2?(north?2:0):(team===2?1:3);
    const active=!((r.hideMiddleOpponent??CYCLE_TESTING.hideMiddleOpponent)&&r.playerId!==undefined&&id===4);
    if(active)r.occupied[cell(x,z)]=id+1;
    return {reactionTiming:{...cycleReactionProfile({team})},id,team,x,z,previousX:x,previousZ:z,dir,alive:active,turns:0,straight:0,progress:0,speedMultiplier:1,turboCharge:1,boosting:false,brakeCharge:1,braking:false};
  });
  if(r.randomizePlayer){
    const gold=r.cycles.filter(b=>b.team===0&&b.alive);
    r.playerId=gold[Math.floor(random(r)*gold.length)].id;
  }
  if(r.startOutside&&r.playerId!==undefined){
    const b=r.cycles[r.playerId];
    r.occupied[cell(b.x,b.z)]=0;
    b.x=b.previousX=0;
    b.z=b.previousZ=-(ARENA_WALL.outerMeters+CYCLE_TESTING.outsideStartClearanceMeters)/C.cellMeters;
    b.dir=0;enterRoadMode(b);b.roadSpeed=0;b.targetRoadSpeed=0;
    r.phase='racing';r.remaining=0;r.arenaPaused=true;
  }
}
function room(r,x,z){
  const seen=new Set([`${x},${z}`]),queue=[[x,z]];
  for(let i=0;i<queue.length&&queue.length<C.floodCells;i++){
    const [px,pz]=queue[i];
    for(const [dx,dz] of DIR){const nx=px+dx,nz=pz+dz,k=`${nx},${nz}`;if(free(r,nx,nz)&&!seen.has(k)){seen.add(k);queue.push([nx,nz]);}}
  }
  return queue.length;
}
function startCycleTrails(r){
 for(const b of r.cycles){
  if(!b.alive||b.escaped)continue;
  const [dx,dz]=DIR[b.dir];
  const distance=C.lengthMeters/2/C.cellMeters;
  const x1=b.x-dx*distance,z1=b.z-dz*distance;
  b.segment=r.trails.length;
  r.trails.push({bikeId:b.id,team:b.team,dir:b.dir,x1,z1,x2:b.x,z2:b.z,initial:true});
  for(let d=1;d<=Math.ceil(distance);d++){
   const x=b.x-dx*d,z=b.z-dz*d;if(inside(x,z))r.occupied[cell(x,z)]=b.id+1;
  }
 }
}
export function chooseCycleDirection(r,bike){
  let best=bike.dir,bestScore=-Infinity;
  const barriers=cycleCollisionTrails(r);
  for(const d of [bike.dir,(bike.dir+1)%4,(bike.dir+3)%4]){
    const [dx,dz]=DIR[d],x=bike.x+dx,z=bike.z+dz;
    if(!free(r,x,z))continue;
    let clear=1;
    while(clear<C.lookAheadCells&&free(r,bike.x+dx*(clear+1),bike.z+dz*(clear+1)))clear++;
    const space=room(r,x,z);
    let score=Math.min(space,90)*.9+Math.min(clear,16)*.6+(d===bike.dir?5:0)+random(r)*3;
    if(space<25)score-=200;
    const safety=cycleReactionClearance(r,bike,d,barriers);
    if(safety<1)score-=C.aiUnsafeDirectionPenalty*(2-safety);
    const goal=bike.jevGoal;
    if(goal&&r.time<goal.expiresAt&&space>=25){
      const gx=goal.x-bike.x,gz=goal.z-bike.z,distance=Math.hypot(gx,gz);
      if(distance>CYCLE_JEV.minGoalCells)score+=CYCLE_JEV.directionWeight*(dx*gx+dz*gz)/distance;
    }
    for(const other of r.cycles){
      if(!other.alive||other===bike)continue;
      const [ox,oz]=DIR[other.dir],distance=Math.hypot(other.x-x,other.z-z);
      if(distance<3)score-=other.team===bike.team?120:65;
      // Approach the lane ahead of opponents, while keeping friendly lanes clear.
      if(other.team!==bike.team){const aheadX=other.x+ox*6,aheadZ=other.z+oz*6;score-=Math.min(180,Math.hypot(x+dx*8-aheadX,z+dz*8-aheadZ))*.65;}
      if(x===other.x+ox&&z===other.z+oz)score-=180;
    }
    if(score>bestScore){bestScore=score;best=d;}
  }
  return best;
}
/** Simultaneous grid crossing prevents update-order advantages and tunneling. */
export function tickCycleRace(r,decide=chooseCycleDirection,moving=r.cycles){
  const proposals=moving.filter(b=>b.alive&&!b.escaped).map(b=>{const dir=decide(r,b),[dx,dz]=DIR[dir];return {b,dir,x:b.x+dx,z:b.z+dz};});
  const crashes=new Set(),trailHits=[];
  for(const p of proposals){
    if(!free(r,p.x,p.z)){
      crashes.add(p.b.id);
      const owner=occupant(r,p.x,p.z)-1;
      if(owner>=0&&owner!==p.b.id)trailHits.push({owner,x:p.x,z:p.z,victim:p.b});
    }
    const world=raceWorlds.get(r);
    if(world&&Math.max(Math.abs(p.x),Math.abs(p.z))*C.cellMeters>ARENA_WALL.outerMeters){
      const from={x:r.site.x+p.b.x*C.cellMeters,s:r.site.s-p.b.z*C.cellMeters,y:1};
      const to={x:r.site.x+p.x*C.cellMeters,s:r.site.s-p.z*C.cellMeters,y:1};
      if(world.wallIntersection(from,to,ARENA_WALL.cycleRadiusMeters)!==null)crashes.add(p.b.id);
    }
    for(const q of proposals)if(p!==q&&p.x===q.x&&p.z===q.z){crashes.add(p.b.id);crashes.add(q.b.id);}
  }
  for(const p of proposals){
    const b=p.b;b.previousX=b.x;b.previousZ=b.z;
    if(crashes.has(b.id)){
      if(!r.closedArena&&arenaWallBlocked(r,p.x,p.z)){
        const hit=wallImpact(p.x*C.cellMeters,p.z*C.cellMeters);
        r.breaches.push({...hit,id:r.breaches.length,time:r.time});
      }
      b.alive=false;r.crashes.push({id:b.id,x:b.x,z:b.z,team:b.team,dir:p.dir,time:r.time});continue;}
    if(Math.max(Math.abs(b.x),Math.abs(b.z))*C.cellMeters>ARENA_WALL.outerMeters+ARENA_WALL.cycleRadiusMeters){
      enterRoadMode(b);
      if(b.trailStopped)rebuildTrailOccupancy(r,[b]);
      const tail=r.trails[b.segment];
      if(tail){
        const trim=Math.min(C.lengthMeters/2/C.cellMeters,Math.hypot(tail.x2-tail.x1,tail.z2-tail.z1));
        tail.x2=b.x+Math.sin(b.yaw)*trim;tail.z2=b.z+Math.cos(b.yaw)*trim;
      }
      if(b.id===r.playerId)r.pendingTurns=[];
      continue;
    }
    const mouth=wallImpact(p.x*C.cellMeters,p.z*C.cellMeters);
    if(!b.trailStopped&&Math.max(Math.abs(p.x),Math.abs(p.z))>Math.max(Math.abs(b.x),Math.abs(b.z))
      &&Math.max(Math.abs(p.x),Math.abs(p.z))*C.cellMeters+C.lengthMeters/2>=ARENA_WALL.innerMeters
      &&r.breaches.some(gap=>gap.axis===mouth.axis&&gap.sign===mouth.sign&&breachContains(gap,mouth.along))){
      // The open inner face ends the emitter, not the far side of the thick wall.
      const tail=r.trails[b.segment];
      if(tail){
        const length=Math.hypot(tail.x2-tail.x1,tail.z2-tail.z1),trim=Math.min(length,C.lengthMeters*.347/C.cellMeters);
        if(length>0){tail.x2-=(tail.x2-tail.x1)*trim/length;tail.z2-=(tail.z2-tail.z1)*trim/length;}
      }
      for(const t of r.trails)if(t.bikeId===b.id)t.dyingAt=Math.min(t.dyingAt??Infinity,r.time);
      b.trailStopped=true;b.segment=-1;rebuildTrailOccupancy(r,[b]);
    }
    if(b.trailStopped){
      if(inside(b.x,b.z)){if(r.occupied[cell(b.x,b.z)]===b.id+1)r.occupied[cell(b.x,b.z)]=0;}
      else if(r.outerOccupied[`${b.x},${b.z}`]===b.id+1)delete r.outerOccupied[`${b.x},${b.z}`];
    }
    if(p.dir!==b.dir){b.turns++;b.straight=0;}else b.straight++;
    if(!b.trailStopped){
    const last=r.trails[b.segment];
    if(last&&!last.joining&&last.dir===p.dir){last.x2=p.x;last.z2=p.z;last.initial=false;}
    else{b.segment=r.trails.length;r.trails.push({bikeId:b.id,team:b.team,dir:p.dir,x1:b.x,z1:b.z,x2:p.x,z2:p.z});}
    }
    b.x=p.x;b.z=p.z;b.dir=p.dir;if(inside(b.x,b.z))r.occupied[cell(b.x,b.z)]=b.id+1;else r.outerOccupied[`${b.x},${b.z}`]=b.id+1;

  }
  for(const hit of trailHits){rewardCycleWallOwner(r,hit.owner,hit.victim);damageCycleTrail(r,hit.owner,hit.x,hit.z);}
  trimCycleTrails(r);
  const teams=[...new Set(r.cycles.filter(b=>b.alive).map(b=>b.team))];
  if(teams.length<2){r.phase='result';r.remaining=C.restartSeconds;r.winner=teams[0]??null;if(r.winner!==null)r.scores[r.winner]++;}
}
export function updateCycleRace(r,dt,turn=0,turbo=false,slow=false,roadInput={},humanInputs=null){
  if(!r||r.phase==='idle')return;
  const player=r.cycles[r.playerId];if(player?.escaped)setRoadSpeedControl(player,roadInput,r.roadConfig);
  for(const b of r.cycles){
    const f=cycleFraction(r,b);
    b.renderPrevious={x:b.previousX+(b.x-b.previousX)*f,z:b.previousZ+(b.z-b.previousZ)*f,dir:b.dir,yaw:b.yaw,lean:b.lean};
    b.renderTravel=0;
  }
  if(turn&&r.playerId!==undefined&&!r.cycles[r.playerId].escaped&&r.phase!=='result'&&r.pendingTurns.length<2)r.pendingTurns.push(Math.sign(turn));
  r.time+=dt;
  expireDamagedTrails(r);
  if(r.playerId!==undefined&&r.cycles[r.playerId].escaped)r.arenaPaused=true;
  for(const crash of r.crashes){
    if(crash.trailCleared||cycleTrailState(r.time-crash.time).height>0)continue;
    for(let i=0;i<r.occupied.length;i++)if(r.occupied[i]===crash.id+1)r.occupied[i]=0;
    for(const key of Object.keys(r.outerOccupied))if(r.outerOccupied[key]===crash.id+1)delete r.outerOccupied[key];
    crash.trailCleared=true;
  }
  if(r.arenaPaused){updateEscapedCycles(r,dt,roadInput,true);return;}
  if(r.phase!=='racing'){
    updateEscapedCycles(r,dt,roadInput);
    r.remaining-=dt;
    if(r.remaining<=0){if(r.phase==='result'){if(r.playerId===undefined)resetCycleRound(r);}else {r.phase='racing';startCycleTrails(r);}}
    return;
  }
  for(const b of r.cycles)if(b.alive&&!b.escaped)continuousCycle(r,b);
  if(humanInputs)for(const b of r.cycles){const control=humanInputs.get(b.id);if(b.alive&&control?.turn)turnContinuousCycle(r,b,control.turn);}
  if(player?.alive&&!player.escaped&&r.pendingTurns.length)turnContinuousCycle(r,player,r.pendingTurns.shift());
  r.elapsed+=dt;r.accumulator+=dt;
  const interval=C.cellMeters/C.speedMetersPerSecond;
  r.accumulator%=interval;
  // Continuous movement at bounded 120 Hz steps, independent of the AI map grid.
  let remaining=dt;
  while(remaining>1e-9&&r.phase==='racing'){
    const alive=r.cycles.filter(b=>b.alive&&!b.escaped);
    let slice=Math.min(remaining,C.speedStepSeconds);
    const gridSpeed=gridSpeedAt(r.elapsed-remaining);
    for(const b of alive)applyGridSpeed(b,gridSpeed);
    const boundedAI=usesBoundedAI(r);
    if(boundedAI){
      const commands=planCycleAI(r,r.elapsed-remaining+slice);
      for(const b of alive){const command=commands.get(b.id);if(command&&!b.human&&b.aiController!=='classic'&&b.id!==r.playerId&&command.turn)turnContinuousCycle(r,b,command.turn);}
    }
    for(const b of alive){
      let wantsTurbo=turbo,wantsBrake=slow;
      if(humanInputs&&b.human){
        const control=humanInputs.get(b.id);wantsTurbo=!!control?.turbo;wantsBrake=!!control?.brake;
      }else if(b.id!==r.playerId){
        b.nextReactionAt??=0;
        if((!boundedAI||b.aiController==='classic')&&r.elapsed>=b.nextReactionAt){
          b.reactionDelaySeconds=sampleCycleReaction(b,()=>random(r));
          const dir=chooseCycleDirection(r,b),delta=(dir-b.dir+4)%4;
          if(delta===1||delta===3)turnContinuousCycle(r,b,delta===1?1:-1);
          // Assess reserves along the selected heading, not the old corridor.
          const [dx,dz]=DIR[b.dir];let clear=0;
          while(clear<C.aiTurboClearCells&&free(r,b.x+dx*(clear+1),b.z+dz*(clear+1)))clear++;
          const safe=cycleReactionClearance(r,b,b.dir)>=1;
          b.aiBrake=(!safe||clear<C.aiBrakeClearCells)&&(b.braking||b.brakeCharge>=C.aiReserveStartCharge);
          b.aiTurbo=safe&&hasTurboReason(r,b)&&clear>=C.aiTurboClearCells&&(b.boosting||b.turboCharge>=C.aiReserveStartCharge);
          b.nextReactionAt=r.elapsed+b.reactionDelaySeconds;
        }
        wantsBrake=!!b.aiBrake;wantsTurbo=!!b.aiTurbo;
      }
      b.brakeCharge??=1;
      b.braking=wantsBrake&&b.brakeCharge>1e-9;
      b.boosting=wantsTurbo&&!wantsBrake&&b.turboCharge>1e-9;
      b.reserveTurboRequested=wantsTurbo;b.reserveBrakeRequested=wantsBrake;
      b.targetSpeedMultiplier=gridSpeed*(b.braking?C.slowSpeedMultiplier:b.boosting?C.turboSpeedMultiplier:1);
      b.travelRate=(b.speedMultiplier??1)/interval;

      if(b.braking)slice=Math.min(slice,b.brakeCharge*C.brakeDurationSeconds);
      if(b.boosting)slice=Math.min(slice,b.turboCharge*C.turboDurationSeconds);
    }
    for(const b of alive){
      b.renderTravel+=slice*b.travelRate;
      if(b.braking){b.brakeCharge=Math.max(0,b.brakeCharge-slice/C.brakeDurationSeconds);if(b.brakeCharge<1e-9)b.brakeCharge=0;}
      else if(!b.reserveBrakeRequested)b.brakeCharge=Math.min(1,b.brakeCharge+slice/C.brakeRechargeSeconds);
      b.speedMultiplier=nextCycleSpeed(b.speedMultiplier??1,b.targetSpeedMultiplier,b.boosting,slice);
      if(b.boosting){b.turboCharge=Math.max(0,b.turboCharge-slice/C.turboDurationSeconds);if(b.turboCharge<1e-9)b.turboCharge=0;}
      else if(!b.reserveTurboRequested||b.reserveBrakeRequested)b.turboCharge=Math.min(1,b.turboCharge+slice/C.turboRechargeSeconds);
    }
    updateEscapedCycles(r,slice,roadInput);
    remaining-=slice;
    advanceContinuousCycles(r,alive,slice,raceWorlds.get(r));
  }
  trimCycleTrails(r);
  for(const b of r.cycles)if(!b.alive||r.phase!=='racing'||b.brakeCharge<=1e-9)b.braking=false;
  for(const b of r.cycles)if(!b.alive||r.phase!=='racing'||b.turboCharge<=1e-9)b.boosting=false;

}

export function cyclePlayerPose(r){
 const b=r.cycles.find(b=>b.id===r.playerId)||r.cycles[1];
 const fraction=cycleFraction(r,b);
 return {x:r.site.x+(b.previousX+(b.x-b.previousX)*fraction)*C.cellMeters,
  s:r.site.s-(b.previousZ+(b.z-b.previousZ)*fraction)*C.cellMeters,yaw:b.yaw??-b.dir*Math.PI/2};
}

function reenterArena(r,b,clear){
 // Wait until the whole bike has passed the inner face of the enclosure.
 if(Math.max(Math.abs(b.x),Math.abs(b.z))*C.cellMeters+C.lengthMeters/2>=ARENA_WALL.innerMeters)return;
 const heading=b.yaw+(b.roadSpeed<0?Math.PI:0);
 const dir=((Math.round(-heading/(Math.PI/2))%4)+4)%4,[dx,dz]=DIR[dir];
 const start={x:b.x,z:b.z},next={x:Math.round(b.x)+dx,z:Math.round(b.z)+dz};
 const blocked=clear(b,next)!==true;
 b.escaped=false;b.continuousArena=false;b.trailStopped=false;b.dir=dir;delete b.yaw;
 b.lean=0;b.cornerLean=0;b.steering=0;b.reverseGear=false;b.roadSpeed=0;b.targetRoadSpeed=0;
 b.speedMultiplier=1;b.boosting=false;b.roadEntryCell=null;b.segment=undefined;
 if(b.id===r.playerId){
  r.arenaPaused=false;r.pendingTurns=[];
  if(r.phase==='result'){r.phase='racing';r.winner=null;r.remaining=0;r.elapsed=0;}
 }
 if(blocked){b.alive=false;r.crashes.push({id:b.id,...start,team:b.team,dir,time:r.time});return;}
 // Join the nearest cardinal lane over the first span instead of teleporting
 // sideways. Subsequent endpoints lie on the normal integer collision grid.
 b.previousX=start.x;b.previousZ=start.z;b.x=next.x;b.z=next.z;b.progress=0;
 b.renderPrevious={...start,dir};b.renderTravel=0;
 b.segment=r.trails.length;
 r.trails.push({bikeId:b.id,team:b.team,dir,x1:start.x,z1:start.z,x2:next.x,z2:next.z,startsRun:true,joining:true});
 r.occupied[cell(Math.round(start.x),Math.round(start.z))]=b.id+1;
 r.occupied[cell(next.x,next.z)]=b.id+1;
}

function updateEscapedCycles(r,dt,input,playerOnly=false){
 const world=raceWorlds.get(r);
 const clear=(b,to)=>{
  const from={x:r.site.x+b.x*C.cellMeters,s:r.site.s-b.z*C.cellMeters,y:1};
  const end={x:r.site.x+to.x*C.cellMeters,s:r.site.s-to.z*C.cellMeters,y:1};
  // Development review route (tunnel block, study wall, apron pits).
  if(r.outsideRoute&&outsideRouteContact){const contact=outsideRouteContact({x:b.x*C.cellMeters,z:b.z*C.cellMeters},{x:to.x*C.cellMeters,z:to.z*C.cellMeters},ARENA_WALL.cycleRadiusMeters);if(contact)return contact;}
  const wallContact=world&&cycleWallContact(world,from,end,ARENA_WALL.cycleRadiusMeters);
  if(wallContact)return wallContact;
  const n=Math.max(1,Math.ceil(Math.hypot(to.x-b.x,to.z-b.z)*C.cellMeters/ARENA_WALL.cycleRadiusMeters));
  for(let i=1;i<=n;i++){
   const x=b.x+(to.x-b.x)*i/n,z=b.z+(to.z-b.z)*i/n;
   const key=`${Math.round(x)},${Math.round(z)}`,occupied=occupant(r,Math.round(x),Math.round(z));
   if(arenaWallBlocked(r,x,z)){
    const axis=Math.abs(x)>Math.abs(z)?'x':'z';return {normal:{x:axis==='x'?1:0,z:axis==='z'?1:0}};
   }
   if(!r.continuousTrails&&occupied&&!(occupied===b.id+1&&key===b.roadEntryCell)){
    const cx=Math.round(x),cz=Math.round(z),dx=b.x-cx,dz=b.z-cz;
    return {normal:Math.abs(dx)>Math.abs(dz)?{x:1,z:0}:{x:0,z:1},trailHit:occupied!==b.id+1?{owner:occupied-1,x:cx,z:cz}:null};
   }
  }
  if(r.continuousTrails){
   for(const {trail,a,end:tail} of cycleCollisionTrails(r)){
    const hit=sweepCycleSegment({x:b.x,z:b.z},to,a,tail);
    if(hit)return {normal:{x:b.x-hit.x,z:b.z-hit.z},trailHit:trail.bikeId!==b.id?{owner:trail.bikeId,x:hit.x,z:hit.z}:null};
   }
  }
  // Sweep against live cycle bodies as well as walls and stored trails.
  const dx=to.x-b.x,dz=to.z-b.z,length2=dx*dx+dz*dz;
  for(const other of r.cycles){
   if(other===b||!other.alive)continue;
   const f=cycleFraction(r,other),ox=other.previousX+(other.x-other.previousX)*f,oz=other.previousZ+(other.z-other.previousZ)*f;
   const t=length2?Math.max(0,Math.min(1,((ox-b.x)*dx+(oz-b.z)*dz)/length2)):0;
   if(Math.hypot(b.x+t*dx-ox,b.z+t*dz-oz)*C.cellMeters<ARENA_WALL.cycleRadiusMeters*2)return {normal:{x:b.x-ox,z:b.z-oz}};
  }
  return true;
 };
 let remaining=dt;
 while(remaining>1e-9){const step=Math.min(remaining,C.speedStepSeconds);remaining-=step;
  for(const b of r.cycles.filter(b=>b.alive&&b.escaped&&(!playerOnly||b.id===r.playerId))){
   let control=input;
   if(b.id!==r.playerId){
    const probe={x:b.x-Math.sin(b.yaw)*Math.max(20,b.roadSpeed)/C.cellMeters,z:b.z-Math.cos(b.yaw)*Math.max(20,b.roadSpeed)/C.cellMeters};
    const safe=clear(b,probe)===true;control={throttle:safe&&b.roadSpeed<C.speedMetersPerSecond,brake:!safe,turbo:safe&&hasTurboReason(r,b)&&(b.boosting||b.turboCharge>=C.aiReserveStartCharge),steer:safe?0:1};
   }
   let trailHit=null;
   const actualClear=(bike,to)=>{const contact=clear(bike,to);trailHit=contact?.trailHit??null;return contact;};
   if(!advanceRoadCycle(b,step,control,actualClear,r.roadConfig))r.crashes.push({id:b.id,x:b.x,z:b.z,...(b.fallY?{y:b.fallY}:{}),team:b.team,dir:b.dir,time:r.time});
   if(trailHit){if(!b.alive)rewardCycleWallOwner(r,trailHit.owner,b);damageCycleTrail(r,trailHit.owner,trailHit.x,trailHit.z);}
   if(`${Math.round(b.x)},${Math.round(b.z)}`!==b.roadEntryCell)b.roadEntryCell=null;
   if(b.alive)reenterArena(r,b,clear);
  }
 }
}
