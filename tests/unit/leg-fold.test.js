import test from 'node:test';
import assert from 'node:assert/strict';
import {LEG_FOLD,RECOGNIZER_FLIGHT,RecognizerFlight,foldTurn} from '../../src/simulation/recognizer-dynamics.js';
import {CRUSH} from '../../src/simulation/crush.js';

test('the legs fold before a stomp in the time the film takes, whoever flies',()=>{
 assert.equal(CRUSH.foldSeconds,LEG_FOLD.seconds);assert.equal(RECOGNIZER_FLIGHT.stomp.foldSeconds,LEG_FOLD.seconds);
 const flight=new RecognizerFlight(),craft={stomp:{phase:'fold'},fold:0,vy:0};let steps=0;
 while(craft.stomp.phase==='fold'){flight.stomping(craft,1/60,()=>null);steps++;}
 assert.ok(Math.abs(steps/60-33/(24000/1001))<.04,`${steps/60} s`);
});
test('as they fold it keeps over the tank it was over, and over no other',()=>{
 const flight=new RecognizerFlight(),craft={x:0,s:0,vy:0,fold:0,stomp:{phase:'fold'}},tank={x:3,s:1};flight.follow(craft,()=>tank,1/60);
 for(let i=0;i<60;i++){tank.x+=14/60;Object.assign(craft,flight.follow(craft,()=>tank,1/60));}
 assert.ok(Math.abs(tank.x-craft.x-3)<.01&&Math.abs(tank.s-craft.s-1)<.01);
 craft.stomp.phase='drop';assert.ok(Math.abs(flight.follow(craft,()=>null,1).x-craft.x-14)<.01,'it drops on as it was moving');
 craft.stomp={phase:'fold'};assert.equal(flight.follow(craft,()=>null,1/60),null);assert.equal(flight.follow(craft,()=>tank,1/60),null,'chosen once');
});
test('they start gently and are fastest as they meet',()=>{
 assert.equal(foldTurn(0),0);assert.equal(foldTurn(1),1);assert.ok(Math.abs(foldTurn(.62)-.5)<.01);
 for(let i=1,last=0;i<=20;i++){const by=foldTurn(i/20)-foldTurn((i-1)/20);assert.ok(by>last);last=by;}
});
