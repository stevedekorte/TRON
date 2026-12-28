import test from 'node:test';
import assert from 'node:assert/strict';
import {createScenario} from '../../src/levels/scenario.js';
import {createRun,step} from '../../src/simulation/run.js';
import {mcpBeam,mcpFell} from '../../src/simulation/mcp-shield.js';
import {MCP_FALL,fallState,clipToSector} from '../../src/rendering/mcp-fall.js';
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
 assert.deepEqual(MCP_FALL.shots.map(s=>s[1]),['close','above','close','burst','dawn']);
 assert.equal(MCP_FALL.shots[3][0],MCP_FALL.fling,'cuts to the burst as the pieces are flung');assert.ok(fallState(14.3).glow===0&&fallState(14.3).dusk===0,'dark before the sparks run');
 const cuts=MCP_FALL.shots.map(s=>s[0]);assert.deepEqual(cuts,[...cuts].sort((a,b)=>a-b));
});
test('its sound: rises to a blast as the pieces are flung, then dies away, unclipped',()=>{
 const rate=8000,[left,right]=mcpFallSamples(rate),rms=(from,to)=>{let e=0;for(let i=from*rate|0;i<to*rate;i++)e+=left[i]**2+right[i]**2;return Math.sqrt(e/((to-from)*rate*2));};
 assert.ok(left.reduce((m,v)=>Math.max(m,Math.abs(v)),0)<=MCP_FALL_SOUND.peak+1e-6);
 assert.equal(MCP_FALL_SOUND.blast,MCP_FALL.fling);
 assert.ok(rms(10,11)>rms(7,8)&&rms(7,8)>rms(2,3)&&rms(14,15)<rms(10,11)/4);
});
test('the shell is cut clean along the arches: a triangle over several petals is shared out whole',()=>{
 const triangle=[[3,0,30],[-20,5,25],[25,40,22]].map(p=>({p,n:[0,0,1]})),step=2*Math.PI/MCP_FALL.petals;
 const area=shape=>{let sum=0;for(let i=2;i<shape.length;i++){const [a,b,c]=[shape[0],shape[i-1],shape[i]].map(v=>v.p),u=b.map((v,k)=>v-a[k]),w=c.map((v,k)=>v-a[k]);sum+=Math.hypot(u[1]*w[2]-u[2]*w[1],u[2]*w[0]-u[0]*w[2],u[0]*w[1]-u[1]*w[0])/2;}return sum;};
 const parts=Array.from({length:MCP_FALL.petals},(_,k)=>clipToSector(triangle,k*step,(k+1)*step));
 assert.ok(parts.filter(p=>p.length).length>=4);
 assert.ok(Math.abs(parts.reduce((s,p)=>s+area(p),0)-area(triangle))<1e-6);
});
