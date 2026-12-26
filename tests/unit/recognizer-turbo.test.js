import test from 'node:test';
import assert from 'node:assert/strict';
import {createScenario} from '../../src/levels/scenario.js';
import {createRun,step} from '../../src/simulation/run.js';
import {RECOGNIZER_TURBO,updateRecognizerTurbo} from '../../src/simulation/recognizer-turbo.js';

const {world}=createScenario({layout:'blueprint',centralLabyrinth:true,outerMazes:false});
function craft(change={}){
 const e=createRun(1982,world).recognizers.find(r=>!r.dormant);
 return Object.assign(e,{x:0,s:0,y:90,yaw:0,attack:null,spotlight:null,health:3,memory:{x:0,s:400,vx:0,vs:0,seenAt:0,source:e.id}},change);
}
test('it rushes a distant, fresh sighting it faces, runs out and recharges',()=>{
 const e=craft();updateRecognizerTurbo(e,1,1/60);assert.ok(e.turbo);
 let t=0;while(e.turbo&&t<60){t+=1/60;updateRecognizerTurbo(e,1,1/60);}
 assert.ok(Math.abs(t-RECOGNIZER_TURBO.seconds)<.1);
 let wait=0;while(!e.turbo&&wait<60){wait+=1/60;updateRecognizerTurbo(e,1,1/60);}
 assert.ok(Math.abs(wait-15)<.2,`${wait}`);
 e.memory.s=60;updateRecognizerTurbo(e,1,1/60);assert.equal(e.turbo,false,'stops short of him');
});
test('its searchlight following him does not hold it back',()=>{
 const e=craft({spotlight:{phase:'track'}});updateRecognizerTurbo(e,1,1/60);assert.ok(e.turbo);
});
test('not without a fresh sighting, facing away, near, stomping, low, badly damaged or off duty',()=>{
 for(const change of [{memory:null},{yaw:Math.PI},{memory:{x:0,s:100,seenAt:0}},{attack:{phase:'fold'}},{y:30},{health:1},{targetGone:true},{spotlight:{phase:'acquire'}}]){
  const e=craft(change);updateRecognizerTurbo(e,1,1/60);assert.equal(e.turbo,false,JSON.stringify(change));
 }
 const old=craft();updateRecognizerTurbo(old,30,1/60);assert.equal(old.turbo,false);
 const off=craft();updateRecognizerTurbo(off,1,1/60,false);assert.equal(off.turbo,false);
});
test('in a run it flies faster than normal, and only then',()=>{
 const run=createRun(1982,world),e=run.recognizers.find(r=>!r.dormant);
 run.recognizers=[e];run.enemyTanks=[];
 Object.assign(e,{x:run.x-Math.sin(run.yaw)*500,s:run.s+Math.cos(run.yaw)*500,y:90,yaw:run.yaw+Math.PI,vx:0,vs:0});
 let top=0,normal=0;
 for(let i=0;i<60*12;i++){step(run,{},1/60);const v=Math.hypot(e.vx,e.vs);if(e.turbo)top=Math.max(top,v);else if(e.turboCharge===RECOGNIZER_TURBO.seconds)normal=Math.max(normal,v);}
 assert.ok(top>42&&top<56,`${top}`);assert.ok(normal<36,`${normal}`);
});
