import test from 'node:test';
import assert from 'node:assert/strict';
import {browserScenario} from '../../src/game/browser-scenario.js';
import {createRun} from '../../src/simulation/run.js';
import {engineHeard} from '../../src/audio/recognizer-voices.js';
import {mazeMusicCue,SLEEPER_HUSH_METERS} from '../../src/audio/music-selection.js';
const world=browserScenario({pathname:'/',search:'?layoutSeed=1982'}).world;
test('beside a sleeping Recognizer there is neither an engine nor the maze\'s quiet music',()=>{
 const run=createRun(7,world),sleepers=run.recognizers.filter(e=>e.dormant);assert(sleepers.length);
 for(const e of sleepers){
  assert.equal(engineHeard(e,10,true),0);
  Object.assign(run,{x:e.x+15,s:e.s});assert.equal(mazeMusicCue(run,()=>false,false),null);
 }
 const far=world.OPEN_CELLS.find(p=>sleepers.every(e=>Math.hypot(p.x-e.x,p.s-e.s)>SLEEPER_HUSH_METERS+20));
 Object.assign(run,{x:far.x,s:far.s});assert.equal(mazeMusicCue(run,()=>false,false).category,'exploration','elsewhere the music plays');
});
test('a wandering Recognizer in plain view fades with distance; one after Clu is heard from afar',()=>{
 const e={state:'wander',role:'patrol',fold:0};
 assert.equal(engineHeard(e,100,true),1);assert.equal(engineHeard(e,450,true),0);
 assert.equal(engineHeard({...e,state:'pursue'},450,true),1);
});
