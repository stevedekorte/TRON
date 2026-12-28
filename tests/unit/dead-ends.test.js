import test from 'node:test';
import assert from 'node:assert/strict';
import {browserScenario} from '../../src/game/browser-scenario.js';
import {createScenario} from '../../src/levels/scenario.js';
import {addCloak,cloakLayers} from '../../src/simulation/cloak.js';
import {createRun,updateWeapons} from '../../src/simulation/run.js';
import {groundTankCount,reactToGroundHit} from '../../src/simulation/ground-tanks.js';
import {canSeeClu,SENSORS} from '../../src/simulation/recognizers.js';
import {LABYRINTH_DEAD_ENDS} from '../../src/levels/labyrinth-dead-ends.js';
import {deadEndSites,rollDeadEnds,collectPowerUps,DEAD_ENDS,POWER_UPS} from '../../src/simulation/dead-ends.js';
import {CLU_HEALTH,CLU_WEAPON,configFor} from '../../src/game/config.js';
import {step} from '../../src/simulation/run.js';

const {world}=createScenario({layout:'blueprint',centralLabyrinth:true,outerMazes:false});

test('dead ends: the labyrinth has dozens, each on open floor facing back down its corridor',()=>{
 assert.ok(LABYRINTH_DEAD_ENDS.length>=30,`${LABYRINTH_DEAD_ENDS.length} dead ends`);
 const sites=deadEndSites(world);
 assert.equal(sites.length,LABYRINTH_DEAD_ENDS.length);
 for(const d of sites){
  assert.ok(world.freePosition(d.x,d.s,3),`dead end ${d.index} is clear of walls`);
  // Ahead (out of the dead end) is open; behind is the closed end.
  const ahead={x:d.x-Math.sin(d.yaw)*8,s:d.s+Math.cos(d.yaw)*8,y:2};
  assert.ok(world.wallIntersection({x:d.x,s:d.s,y:2},ahead,0,true)===null,`dead end ${d.index} faces out`);
 }
 assert.deepEqual(deadEndSites(createScenario({layout:'authored'}).world),[],'other layouts have none');
});

test('dead ends: the roll is seeded, about half empty, a quarter tanks, a quarter power-ups',()=>{
 assert.deepEqual(rollDeadEnds(7,world),rollDeadEnds(7,world));
 let tanks=0,powerUps=0,sites=0;const kinds=new Set();
 for(let seed=1;seed<=60;seed++){
  const roll=rollDeadEnds(seed,world,{spawn:null});
  tanks+=roll.tanks.length;powerUps+=roll.powerUps.length;sites+=deadEndSites(world).length;
  roll.powerUps.forEach(p=>kinds.add(p.kind));powerUps-=roll.powerUps.filter(p=>p.pocket).length;
  assert.ok(roll.tanks.length<=DEAD_ENDS.maxTanks);
 }
 assert.ok(Math.abs(powerUps/sites-.25)<.04,`power-ups ${powerUps/sites}`);
 assert.ok(tanks/sites>.18&&tanks/sites<=.25,`tanks ${tanks/sites}`);
 assert.deepEqual([...kinds].sort(),[...POWER_UPS.kinds].sort());
 const near=rollDeadEnds(3,world).powerUps.concat(rollDeadEnds(3,world).tanks);
 assert.ok(near.every(p=>Math.hypot(p.x-world.SPAWN.x,p.s-world.SPAWN.s)>=DEAD_ENDS.spawnClearanceMeters));
});

test('dead ends: a run adds dormant tanks after the usual roster and leaves the roster unchanged',()=>{
 const run=createRun(1982,world),count=groundTankCount(world);
 const dormant=run.enemyTanks.filter(e=>e.dormant);
 assert.ok(dormant.length>0&&run.powerUps.length>0);
 assert.deepEqual(run.enemyTanks.slice(count).map(e=>e.dormant),dormant.map(()=>true),'dormant tanks come last');
 assert.equal(new Set(run.enemyTanks.map(e=>e.id)).size,run.enemyTanks.length);
 const other=createRun(1982,world);
 assert.deepEqual(other.enemyTanks.map(e=>[e.x,e.s]),run.enemyTanks.map(e=>[e.x,e.s]),'deterministic');
});

function dormantScene(offsetMeters,{facing=true}={}){
 const run=createRun(1982,world);
 const e=run.enemyTanks.find(t=>t.dormant);
 // Clu straight out along the corridor the tank faces, within its line of sight.
 const yaw=facing?e.yaw:e.yaw+Math.PI;
 Object.assign(run,{x:e.x-Math.sin(yaw)*offsetMeters,s:e.s+Math.cos(yaw)*offsetMeters,speed:0,yaw:e.yaw,time:100,radio:[]});
 for(const other of [...run.enemyTanks,...run.recognizers])if(other!==e&&!other.dormant)other.state='destroyed';
 return {run,e};
}

test('dormant tanks: stay put beyond the near range, wake up close with a surprise pause',()=>{
 const far=dormantScene(SENSORS.groundNearRange+6);
 if(world.lineOfSight({x:far.e.x,s:far.e.s,y:2.8},{x:far.run.x,s:far.run.s,y:2.8})){
  const start={x:far.e.x,s:far.e.s};
  for(let i=0;i<120;i++)step(far.run,{},1/60);
  assert.ok(far.e.dormant,'not woken by a sighting beyond the near range');
  assert.deepEqual({x:far.e.x,s:far.e.s},start,'does not move');
 }
 const near=dormantScene(SENSORS.groundNearRange-4);
 for(let i=0;i<30&&near.e.dormant;i++)step(near.run,{},1/60);
 assert.equal(near.e.dormant,false,'woken by a near sighting');
 assert.ok(near.e.surprisedUntil>near.e.wokeAt);
 assert.ok(near.run.events.some(ev=>ev.type==='tankWake'&&ev.id===near.e.id));
});

test('dormant tanks: a hit wakes them',()=>{
 const {run,e}=dormantScene(60);
 // The weapon code reacts to a surviving hit with reactToGroundHit (run.js).
 reactToGroundHit(e,{vx:0,vs:200},run.time);
 step(run,{},1/60);
 assert.equal(e.dormant,false);
});

function atPowerUp(kind){
 const run=createRun(1982,world);
 const p={id:99,kind,x:run.x+2,s:run.s,deadEnd:0,takenAt:null};run.powerUps=[p];run.events=[];
 collectPowerUps(run);
 return {run,p};
}

test('power-ups: repair raises max health by one filled hit, up to the limit, for the rest of the run',()=>{
 const {run,p}=atPowerUp('repair');
 assert.equal(p.takenAt,run.time);assert.equal(run.maxHealth,CLU_HEALTH.max+1);assert.equal(run.health,CLU_HEALTH.max+1);
 assert.deepEqual(run.events.map(e=>e.type),['powerUp']);
 const damaged=createRun(1982,world);damaged.health=1;damaged.powerUps=[{...p,takenAt:null,x:damaged.x,s:damaged.s}];collectPowerUps(damaged);
 assert.equal(damaged.maxHealth,CLU_HEALTH.max+1);assert.equal(damaged.health,2,'the new hit arrives filled; the rest heals as before');
 for(let i=0;i<10;i++){run.powerUps=[{...p,id:i,takenAt:null,x:run.x,s:run.s}];collectPowerUps(run);}
 assert.equal(run.maxHealth,POWER_UPS.repair.maxHealthLimit);assert.equal(run.health,POWER_UPS.repair.maxHealthLimit);
 run.projectiles.push({x:run.x,s:run.s-5,y:2,vx:0,vs:300,vy:0,life:1,faction:'enemy',owner:100});
 for(let i=0;i<20;i++)updateWeapons(run,{},1/60);
 assert.equal(run.health,POWER_UPS.repair.maxHealthLimit-1);
});

test('power-ups: rapid fire adds two stored shots for good; radar and cloak last until Clu fires',()=>{
 const fast=atPowerUp('rapidFire').run;
 assert.equal(fast.maxExtraShots,CLU_WEAPON.maxExtraShots+2);assert.equal(fast.extraShots,CLU_WEAPON.maxExtraShots+2);
 updateWeapons(fast,{fire:true,firePressed:true},1/60);
 assert.ok(Math.abs(fast.cooldown-CLU_WEAPON.recharge)<1e-9,'the reload is unchanged');
 updateWeapons(fast,{fire:true,firePressed:true},1/60);updateWeapons(fast,{fire:false},1/60);updateWeapons(fast,{fire:true,firePressed:true},1/60);
 assert.equal(fast.extraShots,CLU_WEAPON.maxExtraShots);
 for(let i=0;i<Math.round(CLU_WEAPON.reserveRecharge*60)+2;i++)updateWeapons(fast,{},1/60);
 assert.equal(fast.extraShots,CLU_WEAPON.maxExtraShots+1,'one shot per reserveRecharge, as before');
 for(let i=0;i<10;i++){fast.powerUps=[{id:i,kind:'rapidFire',x:fast.x,s:fast.s,takenAt:null}];collectPowerUps(fast);}
 assert.equal(fast.maxExtraShots,POWER_UPS.rapidFire.storedShotsLimit);
 const scout=atPowerUp('radar').run;
 updateWeapons(scout,{fire:true,firePressed:true},1/60);assert.ok(scout.radarUntil>scout.time,'firing no longer ends the radar');
 scout.time+=239;assert.ok(scout.radarUntil>scout.time,'radar lasts 4 minutes');
 scout.time+=2;assert.ok(scout.radarUntil<=scout.time,'and then ends');
 const {run}=atPowerUp('cloak');
 assert.ok(run.cloakUntil>run.time+600,'cloak has no time limit');
 const watcher={...run.enemyTanks.find(e=>!e.dormant),x:run.x,s:run.s-30,yaw:0,turretYaw:0,kind:'ground',y:3.8};
 Object.defineProperty(watcher,'world',{value:world});
 const sees=()=>canSeeClu(watcher,run);
 const open=world.lineOfSight({x:watcher.x,s:watcher.s,y:2.8},{x:run.x,s:run.s,y:2.8});
 if(open)assert.equal(sees(),false,'cloaked');
 updateWeapons(run,{fire:true,firePressed:true},1/60);
 assert.equal(run.cloakUntil,0,'firing ends the cloak');
 if(open)assert.equal(sees(),true);
});

test('cloaks stack: each shot takes one layer, and the last ends it',()=>{
 const {run}=atPowerUp('cloak'),shoot=()=>{run.cooldown=0;updateWeapons(run,{fire:false},1/60);updateWeapons(run,{fire:true,firePressed:true},1/60);};
 run.powerUps=[1,2].map(id=>({id,kind:'cloak',x:run.x,s:run.s,takenAt:null}));collectPowerUps(run);
 assert.equal(cloakLayers(run),3);
 shoot();assert.equal(cloakLayers(run),2);assert.ok(run.cloakUntil>run.time);shoot();assert.equal(cloakLayers(run),1);assert.ok(run.cloakUntil>run.time);
 shoot();assert.equal(cloakLayers(run),0);assert.equal(run.cloakUntil,0);
 addCloak(run);assert.equal(cloakLayers(run),1,'a new one starts again at one');
});

test('dead ends: nothing waits where no tank can drive',()=>{
 const game=browserScenario({pathname:'/',search:'?layoutSeed=1982'}).world,start=game.SPAWN,cell=4,radius=configFor(null).tankRadius,sites=deadEndSites(game);
 const at=(i,j)=>({x:start.x+i*cell,s:start.s+j*cell,y:2}),seen=new Set(['0,0']),queue=[[0,0]],far=Math.max(...sites.map(d=>Math.hypot(d.x-start.x,d.s-start.s)))+300;
 const middle=sites.reduce((m,d)=>({x:m.x+d.x/sites.length,s:m.s+d.s/sites.length}),{x:0,s:0}),reach=Math.max(...sites.map(d=>Math.hypot(d.x-middle.x,d.s-middle.s)))+300;
 for(let k=0;k<queue.length;k++){
  const [i,j]=queue[k];
  for(const [u,v] of [[1,0],[-1,0],[0,1],[0,-1]]){
   const key=`${i+u},${j+v}`,p=at(i+u,j+v);if(seen.has(key)||Math.hypot(p.x-start.x,p.s-start.s)>far||Math.hypot(p.x-middle.x,p.s-middle.s)>reach&&p.s>start.s+800)continue;
   if(game.wallIntersection(at(i,j),p,radius,true)!==null)continue;
   seen.add(key);queue.push([i+u,j+v]);
  }
 }
 const reached=p=>{const i=Math.round((p.x-start.x)/cell),j=Math.round((p.s-start.s)/cell);for(let u=-1;u<=1;u++)for(let v=-1;v<=1;v++)if(seen.has(`${i+u},${j+v}`)&&Math.hypot(at(i+u,j+v).x-p.x,at(i+u,j+v).s-p.s)<POWER_UPS.pickupRadiusMeters)return true;return false;};
 assert.deepEqual(sites.filter(d=>!reached(d)).map(d=>d.index),sites.filter(d=>d.sealed).map(d=>d.index));
 for(let seed=1;seed<=40;seed++){
  const roll=rollDeadEnds(seed,game);
  for(const p of [...roll.tanks,...roll.powerUps,...roll.recognizers,...roll.superTanks].filter(p=>!p.pocket))assert.ok(!sites[p.deadEnd].sealed);
 }
});
