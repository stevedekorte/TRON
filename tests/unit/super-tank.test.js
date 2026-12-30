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

test('cloaked, Clu drives up to it unnoticed and touching it puts him in it',()=>{
 const {run,e}=scene(11,true);
 steps(run,{},1);
 assert.ok(e.dormant,'still asleep');assert.deepEqual(tankOffer(run),{tank:e,ready:false});
 const at={x:e.x,s:e.s};let old;
 for(let i=0;i<180&&!run.boss;i++){old={x:run.x,s:run.s};step(run,{throttle:1},1/60);}
 assert.ok(run.boss);assert.ok(!run.enemyTanks.includes(e));
 assert.deepEqual({x:run.x,s:run.s},at);assert.ok(Math.hypot(old.x-at.x,old.s-at.s)>=7);assert.deepEqual({x:run.leftTank.x,s:run.leftTank.s},old);
 assert.equal(run.health,BOSS_TANK.health);assert.equal(run.maxHealth,BOSS_TANK.health);
 step(run,{fire:true,firePressed:true},1/60);
 assert.equal(run.projectiles.filter(p=>p.faction!=='enemy').length,2,'both barrels');
 const s=run.s,x=run.x;steps(run,{throttle:1},2);assert.ok(Math.hypot(run.x-x,run.s-s)>5,'drives out');
});

test('uncloaked, it wakes, and neither touch nor Enter takes it',()=>{
 const {run,e}=scene(10,false);
 step(run,{takeCraft:true},1/60);assert.ok(!run.boss);
 steps(run,{},1);assert.equal(e.dormant,false);assert.ok(e.memory,'it knows where Clu is');
 steps(run,{takeCraft:true,throttle:1},.5);assert.ok(!run.boss);
});

// Every sleeping tank of several games, driven up to from where it can first be seen, by the controls alone.
const approach=(seed,pick,cloak,extra={})=>{
 const run=createRun(seed,world),e=run.enemyTanks.filter(pick)[0];if(!e)return null;
 let d=9;while(d<45&&world.freePosition(e.x-Math.sin(e.yaw)*(d+1),e.s+Math.cos(e.yaw)*(d+1),4))d++;
 run.enemyTanks=run.enemyTanks.filter(t=>t.dormant);run.recognizers=[];run.powerUps=[];
 Object.assign(run,{x:e.x-Math.sin(e.yaw)*d,s:e.s+Math.cos(e.yaw)*d,yaw:e.yaw+Math.PI,speed:0,time:100,cloakUntil:cloak?Infinity:0,...extra});
 for(let i=0;i<60*8&&run.takenTankId==null&&e.dormant;i++)step(run,{throttle:1},1/60);
 return {run,e,d};
};
test('cloaked, he takes an ordinary sleeping tank by touch too: his engine does not wake it',()=>{
 let far=0;
 for(let seed=1;seed<=12;seed++){
  const s=approach(seed,t=>t.dormant&&!t.boss,true);if(!s)continue;
  if(s.d>20)far++;
  assert.equal(s.run.takenTankId,s.e.id,`seed ${seed}`);assert.equal(s.run.boss,false);assert.equal(s.run.health,3);assert.equal(s.run.cloakUntil,0);
  assert.ok(!s.run.enemyTanks.includes(s.e));
 }
 assert.ok(far>=3,`${far} from afar`);
});
test('uncloaked, an ordinary one wakes; from a super tank he takes no other',()=>{
 const pick=t=>t.dormant&&!t.boss,plain=approach(1982,pick,false);
 assert.equal(plain.run.takenTankId,undefined);assert.equal(plain.e.dormant,false);
 const boss=approach(1982,pick,true,{boss:true,takenTankId:null,superTankHealth:9,maxHealth:12,health:12});
 assert.ok(boss.run.boss);assert.equal(boss.run.takenTankId,null);assert.ok(boss.e.dormant);
});
