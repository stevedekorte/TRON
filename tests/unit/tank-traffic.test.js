import test from 'node:test';
import assert from 'node:assert/strict';
import {browserScenario} from '../../src/game/browser-scenario.js';
import {createRun,step} from '../../src/simulation/run.js';
import {createDormantTank} from '../../src/simulation/ground-tanks.js';
import {hullGap} from '../../src/simulation/tank-traffic.js';

const world=browserScenario({pathname:'/',search:'?layoutSeed=1982'}).world,DT=1/60;
// The open Grid, far from the maze and its walls.
const X=-9000,S=-9000;
/** Tanks that each drive to their own place: [x, s, yaw, goal x, goal s]. */
function driving(...tanks){
 const run=createRun(1982,world);Object.assign(run,{recognizers:[],inspection:true,nextOuting:1e9,bitNextAt:1e9,x:9000,s:9000});
 run.enemyTanks=tanks.map(([x,s,yaw,gx,gs,asleep],i)=>{
  const e=createDormantTank({x:X+x,s:S+s,yaw,mazeId:0},i,world,Math.random);
  return Object.assign(e,{dormant:!!asleep,role:'patrol',nextSense:Infinity,patrolGoal:{x:X+gx,s:S+gs},goalAt:{x:X+gx,s:S+gs},nextRoute:0});
 });
 return run;
}
function go(run,seconds){
 let least=Infinity;const arrived=new Set();
 for(let i=0;i<seconds*60;i++){
  for(const e of run.enemyTanks)if(!e.dormant){e.patrolGoal=e.goalAt;if(Math.hypot(e.x-e.goalAt.x,e.s-e.goalAt.s)<9)arrived.add(e.index);}
  step(run,{},DT);
  const t=run.enemyTanks;for(let a=0;a<t.length;a++)for(let b=a+1;b<t.length;b++)least=Math.min(least,hullGap(t[a],t[b]));
 }
 return {least,arrived:arrived.size};
}
test('two tanks that meet head-on pass each other and arrive',()=>{
 const {least,arrived}=go(driving([0,0,0,0,120],[0,120,Math.PI,0,0]),16);assert.ok(least>0,`${least} m`);assert.equal(arrived,2);
});
test('two whose ways cross don\'t meet',()=>{
 const {least,arrived}=go(driving([0,0,0,0,120],[60,60,Math.PI/2,-60,60]),18);assert.ok(least>0,`${least} m`);assert.equal(arrived,2);
});
test('one goes round a tank that stands in its way',()=>{
 const {least,arrived}=go(driving([0,0,0,0,110],[0,55,1,0,55,true]),16);assert.ok(least>0,`${least} m`);assert.equal(arrived,1);
});
test('two that stand nose to nose get free of each other',()=>{
 const run=driving([0,0,0,0,90],[0,10.2,Math.PI,0,-80]),close=hullGap(...run.enemyTanks),{least,arrived}=go(run,22);assert.ok(least>=close-1e-6,`${least} m: no closer than at first`);assert.equal(arrived,2);
});
