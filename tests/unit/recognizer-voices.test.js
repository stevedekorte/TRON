import test from 'node:test';
import assert from 'node:assert/strict';
import {engineHeard} from '../../src/audio/recognizer-voices.js';
import {createScenario} from '../../src/levels/scenario.js';
import {createRun} from '../../src/simulation/run.js';
test('a parked Recognizer makes no sound; one that wakes does',()=>{
 const world=createScenario({layout:'blueprint',layoutSeed:7,siteCount:4,centralLabyrinth:true}).world;
 const parked=[1,2,3].flatMap(seed=>createRun(seed,world).recognizers.filter(e=>e.dormant));assert.ok(parked.length);
 for(const e of parked){assert.equal(engineHeard(e,10,true),0);assert.equal(engineHeard(e,10,false),0);}
 assert.equal(engineHeard({...parked[0],dormant:false,state:'recover',attack:{phase:'rise'}},10,true),1);
});
test('behind walls a wandering one fades away; one after Clu is heard from afar',()=>{
 const wandering={state:'wander',fold:0},hunting={state:'investigate',fold:0};
 assert.equal(engineHeard(wandering,40,false),.4);assert.ok(engineHeard(wandering,130,false)<.25);assert.equal(engineHeard(wandering,220,false),0);
 assert.equal(engineHeard(wandering,100,true),1);assert.equal(engineHeard(wandering,500,true),0);assert.equal(engineHeard(hunting,500,true),1);assert.equal(engineHeard(hunting,500,false),.4);assert.equal(engineHeard(hunting,950,true),0);
});
