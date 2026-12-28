import test from 'node:test';
import assert from 'node:assert/strict';
import {createScenario} from '../../src/levels/scenario.js';
import {createRun,step} from '../../src/simulation/run.js';
import {navigate} from '../../src/simulation/recognizers.js';
import {navigateTactical} from '../../src/simulation/tactical.js';
import {towerOf,towerGap,TOWER_CLEARANCE as T} from '../../src/simulation/tower-clearance.js';
const world=createScenario({layout:'blueprint',centralLabyrinth:true,outerMazes:false}).world,tower=towerOf(world);
function craft(seed=5){const run=createRun(seed,world),e=run.recognizers.find(e=>e.role==='patrol'&&!e.dormant);Object.assign(run,{recognizers:[e],enemyTanks:[],bitNextAt:1e9,inspection:true});return {run,e};}
test('Recognizers fly round the MCP\'s tower, never through it, however they steer',()=>{
 for(const [name,fly] of [['plain',navigate],['tactical',navigateTactical]])for(const seed of [1,2,3]){
  // Clu is on the far side of the tower: straight on is through it.
  const {run,e}=craft(seed),a=seed*2;
  Object.assign(e,{x:tower.x+Math.cos(a)*230,s:tower.s+Math.sin(a)*230,y:80,vx:0,vs:0});
  const goal={x:tower.x-Math.cos(a)*215,s:tower.s-Math.sin(a)*215};let least=Infinity,near=Infinity;
  for(let i=0;i<60*40;i++){
   const now=run.time+=1/60;e.memory={...goal,vx:0,vs:0,seenAt:now,source:e.id};e.canSee=false;e.attack=null;
   fly(e,now,1/60,[e]);least=Math.min(least,towerGap(tower,e));near=Math.min(near,Math.hypot(e.x-goal.x,e.s-goal.s));
  }
  assert.ok(least>0,`${name} ${seed}: ${least} m`);assert.ok(near<90,`${name} ${seed}: came within ${near} m of where it was going`);
 }
});
test('in a run none is ever in the tower, with Clu inside it and the maze called',()=>{
 const run=createRun(1,world);Object.assign(run,{x:tower.x+Math.sin(tower.yaw)*32,s:tower.s-Math.cos(tower.yaw)*32,time:60,inspection:true,bitNextAt:1e9});let least=Infinity;
 for(let i=0;i<60*45;i++){
  if(i%300===0)for(const e of run.recognizers)if(!e.dormant)e.memory={x:run.x,s:run.s,vx:0,vs:0,seenAt:run.time,source:e.id};
  step(run,{},1/60);for(const e of run.recognizers)if(e.state!=='destroyed'&&!e.teleport)least=Math.min(least,towerGap(tower,e));
 }
 assert.ok(least>=0,`${least} m`);
});
test('the one Clu flies meets the tower as a wall',()=>{
 const {run,e}=craft();Object.assign(e,{x:tower.x+200,s:tower.s,y:85,yaw:Math.PI/2,piloted:true,state:'piloted',pilotSpeed:0,pilotTurn:0});run.pilot={id:e.id,since:0};
 let least=Infinity;for(let i=0;i<60*8&&e.state!=='destroyed';i++){step(run,{throttle:1},1/60);least=Math.min(least,towerGap(tower,e));}
 assert.ok(least>=0&&least<3,`${least} m`);assert.ok(e.health<3||e.state==='destroyed','flown into at speed, it is damaged');
});
