import test from 'node:test';
import assert from 'node:assert/strict';
import {holdAt} from '../../src/audio/audio-param.js';
test('holdAt uses cancelAndHoldAtTime when present, else holds the current value (Firefox)',()=>{
 const calls=[];
 holdAt({cancelAndHoldAtTime:t=>calls.push(['hold',t])},2);
 const firefox={value:.4,cancelScheduledValues:t=>calls.push(['cancel',t]),setValueAtTime:(v,t)=>calls.push(['set',v,t])};
 holdAt(firefox,3);
 assert.deepEqual(calls,[['hold',2],['cancel',3],['set',.4,3]]);
});
