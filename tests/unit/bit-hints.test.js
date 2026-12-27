import test from 'node:test';
import assert from 'node:assert/strict';
import {createScenario} from '../../src/levels/scenario.js';
import {createRun} from '../../src/simulation/run.js';
import {deadEndSites} from '../../src/simulation/dead-ends.js';
import {bitHint,BIT_HINTS} from '../../src/simulation/bit-hints.js';
import {updateBitGuide,BIT} from '../../src/simulation/bit-guide.js';
const world=createScenario({layout:'blueprint',centralLabyrinth:true,outerMazes:false}).world;
const site=deadEndSites(world).filter(d=>d.depthMeters>50).sort((a,b)=>b.depthMeters-a.depthMeters)[0];
// Clu driving into that dead end, alone in the maze.
function entering(){
 const run=createRun(1982,world),back=40;
 return Object.assign(run,{enemyTanks:[],recognizers:[],powerUps:[],time:100,speed:12,events:[],bitNextAt:1e9,
  x:site.x-Math.sin(site.yaw)*back,s:site.s+Math.cos(site.yaw)*back,yaw:site.yaw+Math.PI});
}
test('"no" at an empty dead end, once; nothing if something is there or he is leaving',()=>{
 const run=entering();assert.deepEqual(bitHint(run),{kind:'deadEnd',word:'no'});
 run.time+=60;assert.equal(bitHint(run),null,'once');
 const stocked=entering();stocked.powerUps=[{id:0,kind:'radar',x:site.x,s:site.s,takenAt:null}];assert.equal(bitHint(stocked),null);
 const leaving=entering();leaving.yaw=site.yaw;assert.equal(bitHint(leaving),null);
});
test('"yes" by the sleeping super tank when cloaked, "no" when not',()=>{
 const at=cloak=>{const run=entering();run.enemyTanks=[{boss:true,dormant:true,kind:'ground',x:site.x,s:site.s,state:'patrol',health:12}];run.cloakUntil=cloak?Infinity:0;return bitHint(run);};
 assert.deepEqual(at(true),{kind:'superTank',word:'yes'});assert.deepEqual(at(false),{kind:'superTank',word:'no'});
});
test('"no" when a hunting Recognizer comes up behind, not when it is in view or unaware',()=>{
 const at=(behind,memory)=>{const run=entering();run.speed=0;const d=behind?-60:60;
  run.recognizers=[{id:1,x:run.x-Math.sin(run.yaw)*d,s:run.s+Math.cos(run.yaw)*d,y:80,health:3,state:'pursue',memory}];return bitHint(run);};
 assert.deepEqual(at(true,{x:0,s:0,seenAt:99}),{kind:'threat',word:'no'});
 assert.equal(at(false,{x:0,s:0,seenAt:99}),null);assert.equal(at(true,null),null);
});
test('Bit comes out, says it and goes, and its guiding visits go on as before',()=>{
 const run=entering();run.bitNextAt=300;updateBitGuide(run,1/60);
 assert.equal(run.bit.hint,'deadEnd');assert.equal(run.bit.answer,'no');
 for(let i=0;i<60*(BIT.greetSeconds+BIT.leaveSeconds+3);i++){run.time+=1/60;updateBitGuide(run,1/60);}
 assert.equal(run.bit,null);assert.equal(run.bitNextAt,300);
 assert.equal(run.events.filter(e=>e.type==='bitAnswer').length,1);
});
