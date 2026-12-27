import test from 'node:test';
import assert from 'node:assert/strict';
import {createScenario} from '../../src/levels/scenario.js';
import {createRun,step} from '../../src/simulation/run.js';
import {SWING,swungPosition,updateRecognizerSwing} from '../../src/simulation/recognizer-swing.js';
import {isParked} from '../../src/simulation/recognizer-pilot.js';
import {CRUSH} from '../../src/simulation/crush.js';
import {groundAt} from '../../src/levels/ground.js';
import {enemyHitPart} from '../../src/simulation/hit-parts.js';
import {RECOGNIZER_SCALE} from '../../src/game/config.js';

const {world}=createScenario({layout:'blueprint',centralLabyrinth:true,outerMazes:false});
function flying(speed,y=110){
 const run=createRun(1982,world),e=run.recognizers[0];
 Object.assign(e,{x:run.x,s:run.s,y,yaw:0,fold:0,dormant:false,piloted:true,state:'piloted',pilotSpeed:speed,vx:0,vs:0,vy:0,attack:null,memory:null});
 run.recognizers=[e];run.enemyTanks=[];run.powerUps=[];run.pilot={id:e.id,since:0};
 return {run,e};
}
const steps=(run,input,seconds,each)=>{for(let i=0;i<Math.round(seconds*60);i++){step(run,input,1/60);each?.();}};

test('in a fast turn the body leans outward, then comes level without rocking',()=>{
 for(const steer of [-1,1]){
  const {run,e}=flying(45);let before=0,jump=0;
  const watch=()=>{jump=Math.max(jump,Math.abs(e.roll-before));before=e.roll;};
  steps(run,{throttle:1,steer},.2,watch);assert.ok(Math.abs(e.roll)<.1,'it lags the turn');
  steps(run,{throttle:1,steer},1.3,watch);
  assert.equal(Math.sign(e.roll),-steer);assert.ok(Math.abs(e.roll)>.25&&Math.abs(e.roll)<=SWING.maxRadians,`${e.roll}`);
  // Outward: away from the side it turns to, and up, as on a string.
  const at=swungPosition(e),right=(at.x-e.x)*Math.cos(e.yaw)+(at.s-e.s)*Math.sin(e.yaw);
  assert.equal(Math.sign(right),-steer);assert.ok(at.y>e.y);
  let back=0;steps(run,{throttle:1},4,()=>{watch();back=Math.max(back,e.roll*steer);});
  assert.ok(back<.01,`it rocks past level: ${back}`);assert.ok(jump<.03,`${jump} a step`);
  steps(run,{throttle:1},8);assert.ok(Math.abs(e.roll)<.01);
 }
});
test('slow, or stomping, it hangs straight',()=>{
 const {run,e}=flying(0);steps(run,{steer:1},1.5);assert.equal(e.roll,0);
 const fast=flying(45);steps(fast.run,{throttle:1,steer:1},1.5);step(fast.run,{fire:true,firePressed:true},1/60);steps(fast.run,{},1.5);
 assert.ok(Math.abs(fast.e.roll)<.02);
});
test('shots meet the swinging craft where it is drawn',()=>{
 const e={kind:'air',x:0,y:100,s:0,yaw:.7,fold:0,roll:.45},at=swungPosition(e),tip=16*RECOGNIZER_SCALE;
 const c=Math.cos(e.roll)*tip,p={x:at.x+Math.cos(e.yaw)*c,s:at.s+Math.sin(e.yaw)*c,y:at.y+Math.sin(e.roll)*tip};
 assert.equal(enemyHitPart(e,p),'right-shoulder');assert.equal(enemyHitPart({...e,roll:0},p),null);
});
test('no lean below high speed; a pursuing enemy has some',()=>{
 for(const [speed,least,most] of [[20,0,0],[34,.03,.45],[45,.2,SWING.maxRadians]]){
  const {e}=flying(speed);Object.assign(e,{piloted:false,state:'wander',roll:0,rollVelocity:0,vx:0,vs:speed});
  for(let i=0;i<90;i++){e.yaw+=.62/60;e.vx=-Math.sin(e.yaw)*speed;e.vs=Math.cos(e.yaw)*speed;updateRecognizerSwing([e],1/60);}
  assert.ok(e.roll>=least&&e.roll<=most,`${speed}: ${e.roll}`);
 }
});
test('parked means folded, down and idle, flown or not',()=>{
 const {run,e}=flying(0,CRUSH.soleHeight+groundAt(world,0,0));
 const down={y:CRUSH.soleHeight+groundAt(world,e.x,e.s),fold:1};Object.assign(e,down);
 assert.ok(isParked(e));
 for(const change of [{fold:.5},{y:down.y+5},{pilotSpeed:10},{stomp:{phase:'hold'}},{piloted:false}])assert.equal(isParked({...e,...change}),false,JSON.stringify(change));
 assert.ok(isParked({...e,piloted:false,dormant:true}));
 assert.equal(isParked({...e,piloted:false,dormant:false,attack:{phase:'impact'}}),false);
});
