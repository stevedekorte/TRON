import test from 'node:test';
import assert from 'node:assert/strict';
import {createScenario} from '../../src/levels/scenario.js';
import {createRun,step} from '../../src/simulation/run.js';
import {rollDeadEnds,DEAD_ENDS} from '../../src/simulation/dead-ends.js';
import {superTankIndices} from '../../src/simulation/super-tank.js';
import {tankOffer} from '../../src/simulation/tank-takeover.js';
import {BOSS_TANK} from '../../src/game/boss-tank.js';

const {world}=createScenario({layout:'blueprint',centralLabyrinth:true,outerMazes:false});
function scene(distance,cloak){
 const run=createRun(1982,world),e=run.enemyTanks.find(t=>t.boss&&t.dormant);
 run.enemyTanks=run.enemyTanks.filter(t=>t.dormant);run.recognizers=[];run.powerUps=[];
 Object.assign(run,{x:e.x-Math.sin(e.yaw)*distance,s:e.s+Math.cos(e.yaw)*distance,yaw:e.yaw+Math.PI,speed:0,time:100,cloakUntil:cloak?Infinity:0});
 return {run,e};
}
const steps=(run,input,seconds)=>{for(let i=0;i<seconds*60;i++)step(run,input,1/60);};

test('every game has two to four sleeping super tanks, most in walled-off places, and a cloak in a dead end to reach them with',()=>{
 const counts=new Set(),pockets=new Set();let all=0,hidden=0,spotsWithPowerUp=0;
 for(let seed=1;seed<=200;seed++){
  const roll=rollDeadEnds(seed,world),{superTanks}=roll;
  assert.deepEqual(superTanks,rollDeadEnds(seed,world).superTanks);
  counts.add(superTanks.length);all+=superTanks.length;
  assert.ok(roll.powerUps.some(p=>p.kind==='cloak'&&!p.pocket));
  assert.equal(new Set(roll.powerUps.map(p=>p.id)).size,roll.powerUps.length);
  const inPockets=superTanks.filter(t=>t.pocket);hidden+=inPockets.length;inPockets.forEach(t=>pockets.add(t.pocket));
  assert.equal(new Set(inPockets.map(t=>t.pocket)).size,inPockets.length,'one to a place');
  const things=[...superTanks,...roll.tanks,...roll.powerUps,...roll.recognizers];
  for(const [i,a] of things.entries())for(const b of things.slice(i+1))assert.ok(Math.hypot(a.x-b.x,a.s-b.s)>10,`seed ${seed}: two things in one place`);
  for(const p of roll.powerUps.filter(p=>p.pocket)){spotsWithPowerUp++;assert.ok(DEAD_ENDS.pocketKinds.includes(p.kind));}
 }
 assert.deepEqual([...counts].sort(),[2,3,4]);assert.equal(pockets.size,3);
 assert.ok(hidden/all>.5&&hidden/all<.75,`${hidden/all} in walled-off places`);assert.ok(spotsWithPowerUp>200&&spotsWithPowerUp<500,`${spotsWithPowerUp}`);
 const run=createRun(5,world),supers=run.enemyTanks.filter(e=>e.boss&&e.dormant);
 assert.deepEqual(supers.map(e=>e.id),superTankIndices(world).slice(0,supers.length).map(i=>100+i));
 assert.equal(new Set(run.enemyTanks.map(e=>e.id)).size,run.enemyTanks.length);
});

test('cloaked, Clu drives up to it unnoticed and Enter puts him in it',()=>{
 const {run,e}=scene(11,true);
 steps(run,{throttle:1},.2);steps(run,{},1);
 assert.ok(e.dormant,'still asleep');assert.deepEqual(tankOffer(run),{tank:e,ready:true});
 const at={x:e.x,s:e.s},old={x:run.x,s:run.s};
 step(run,{takeCraft:true},1/60);
 assert.ok(run.boss);assert.ok(!run.enemyTanks.includes(e));
 assert.deepEqual({x:run.x,s:run.s},at);assert.deepEqual({x:run.leftTank.x,s:run.leftTank.s},old);
 assert.equal(run.health,BOSS_TANK.health);assert.equal(run.maxHealth,BOSS_TANK.health);
 step(run,{fire:true,firePressed:true},1/60);
 assert.equal(run.projectiles.filter(p=>p.faction!=='enemy').length,2,'both barrels');
 const s=run.s,x=run.x;steps(run,{throttle:1},2);assert.ok(Math.hypot(run.x-x,run.s-s)>5,'drives out');
});

test('uncloaked, it wakes and Enter does nothing',()=>{
 const {run,e}=scene(10,false);
 step(run,{takeCraft:true},1/60);assert.ok(!run.boss);
 steps(run,{},1);assert.equal(e.dormant,false);assert.ok(e.memory,'it knows where Clu is');
 steps(run,{takeCraft:true},.1);assert.ok(!run.boss);
});
