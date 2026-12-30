import test from 'node:test';
import assert from 'node:assert/strict';
import {browserScenario} from '../../src/game/browser-scenario.js';
import {createRun,cannonPose,cannonTarget,updateWeapons} from '../../src/simulation/run.js';
import {gunnerSolution} from '../../src/simulation/gunner-solution.js';
import {GUNNER} from '../../src/game/config.js';
const fire=run=>{updateWeapons(run,{fire:true},0);const hits=[];for(let i=0;i<120&&run.projectiles.length;i++){updateWeapons(run,{},1/60);hits.push(...run.events.filter(e=>e.type==='hit'));run.events=[];}return hits;};
function flat(aimPitch){const run=createRun();Object.assign(run,{x:-5000,s:-5000,yaw:0,gunner:true,recognizers:[],enemyTanks:[],aimPitch});return run;}
test('a shell fired below level strikes the floor ahead of the tank, and nothing beyond it is marked as a target',()=>{
 const run=flat(GUNNER.minPitch),pose=cannonPose(run),reach=pose.y/Math.tan(-GUNNER.minPitch);
 const enemy={...createRun().enemyTanks[0],boss:false,health:3,vx:0,vs:0,groundY:null,state:'patrol',x:pose.x,s:pose.s+reach+60};
 run.enemyTanks=[enemy];
 assert.equal(gunnerSolution(run),null,'not through the floor');
 const [hit]=fire(run);assert.equal(hit.subject,'surface');assert.equal(hit.normal.y,1);assert.ok(Math.abs(hit.s-pose.s-reach)<.1);
 enemy.s=pose.s+reach;assert.equal(gunnerSolution(run)?.id,enemy.id,'near enough to be hit');
});
test('from the top of the maze walls Clu can hit a tank on the ground',()=>{
 const world=browserScenario({pathname:'/',search:'?layoutSeed=1982'}).world,run=createRun(1,world);
 const enemy=run.enemyTanks.find(e=>!e.boss&&!e.dormant);
 Object.assign(run,{x:680,s:1304,yaw:Math.PI,groundY:54,raised:true,gunner:true,recognizers:[],enemyTanks:[enemy]});
 assert.ok(Math.abs(cannonPose(run).y-56.28)<.05,'the drop ahead does not tip the gun');
 const pose=cannonPose(run),aim=-.33,away=(pose.y-1.4)/Math.tan(-aim);
 Object.assign(enemy,{x:pose.x,s:pose.s-away,yaw:0,vx:0,vs:0,groundY:null});
 run.aimPitch=0;assert.equal(gunnerSolution(run),null);
 run.aimPitch=aim;assert.equal(gunnerSolution(run)?.id,enemy.id);
 assert.equal(fire(run)[0].subject,'enemyTank');
});
test('from the top of the walls the driver\'s aim assist fires down at a tank on the ground, unless it is too close below',()=>{
 const world=browserScenario({pathname:'/',search:'?layoutSeed=1982'}).world;
 const above=(away,shots=0)=>{const run=createRun(1,world),enemy=run.enemyTanks.find(e=>!e.boss&&!e.dormant);
  Object.assign(run,{x:680,s:1304,yaw:Math.PI,groundY:54,raised:true,gunner:false,recognizers:[],enemyTanks:[enemy]});
  const pose=cannonPose(run);Object.assign(enemy,{x:pose.x,s:pose.s-away,yaw:0,vx:0,vs:0,groundY:null});run.shots=shots;return run;};
 for(const away of [160,200,300]){
  let hits=0;for(let shots=0;shots<20;shots++){const run=above(away,shots);assert.equal(cannonTarget(run).lock,true);if(fire(run)[0]?.subject==='enemyTank')hits++;}
    assert.ok(hits>=5,`${hits} of 20 at ${away} m`);
 }
 const near=above(100);assert.equal(cannonTarget(near).lock,false);
 updateWeapons(near,{fire:true},0);assert.equal(near.projectiles[0].vy,0);
});
