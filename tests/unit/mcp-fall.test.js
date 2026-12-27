import test from 'node:test';
import assert from 'node:assert/strict';
import {createScenario} from '../../src/levels/scenario.js';
import {createRun,step} from '../../src/simulation/run.js';
import {mcpBeam,mcpFell} from '../../src/simulation/mcp-shield.js';
import {MCP_FALL,fallState} from '../../src/rendering/mcp-fall.js';
import {MCP_FALL_SOUND,mcpFallSamples} from '../../src/audio/mcp-fall.js';

test('the tower falls only when Clu wins by taking the data from its own beam',()=>{
 const run=createRun(1982,createScenario({layout:'blueprint',layoutSeed:7,siteCount:4,centralLabyrinth:true}).world);
 assert.ok(mcpBeam(run));assert.equal(mcpFell(run),false);
 run.won=true;assert.equal(mcpFell(run),false,'won some other way');
 run.won=false;mcpBeam(run).collectedAt=1;step(run,{},1/60);
 assert.equal(run.won,true);assert.equal(mcpFell(run),true);
});
test('the order of the fall: pale beam, glow, yellow sky, dark, and a blue dusk at the end',()=>{
 const rest=fallState(0);assert.equal(rest.shot,null);assert.equal(rest.glow+rest.yellow+rest.dusk+rest.pale,0);
 assert.equal(fallState(1.15).pale,1);
 const late=fallState(9);assert.ok(late.glow>.9&&late.yellow===0);
 assert.equal(fallState(12).yellow,1);assert.equal(fallState(15).yellow,0);
 const end=fallState(MCP_FALL.seconds);assert.ok(end.done&&end.dusk===1&&end.pale===0&&end.glow===0&&end.thin===1);
 const cuts=MCP_FALL.shots.map(s=>s[0]);assert.deepEqual(cuts,[...cuts].sort((a,b)=>a-b));
});
test('its sound: rises to a blast as the pieces are flung, then dies away, unclipped',()=>{
 const rate=8000,[left,right]=mcpFallSamples(rate),rms=(from,to)=>{let e=0;for(let i=from*rate|0;i<to*rate;i++)e+=left[i]**2+right[i]**2;return Math.sqrt(e/((to-from)*rate*2));};
 assert.ok(left.reduce((m,v)=>Math.max(m,Math.abs(v)),0)<=MCP_FALL_SOUND.peak+1e-6);
 assert.equal(MCP_FALL_SOUND.blast,MCP_FALL.fling);
 assert.ok(rms(10,11)>rms(7,8)&&rms(7,8)>rms(2,3)&&rms(14,15)<rms(10,11)/4);
});
