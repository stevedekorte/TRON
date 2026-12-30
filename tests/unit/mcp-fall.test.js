import test from 'node:test';
import assert from 'node:assert/strict';
import {createScenario} from '../../src/levels/scenario.js';
import {createRun,step} from '../../src/simulation/run.js';
import {mcpBeam,mcpFell} from '../../src/simulation/mcp-shield.js';
import {MCP_FALL,fallState,clipToSector} from '../../src/rendering/mcp-fall.js';
import {MCP_BLAST,blastState,blastGround,McpBlast} from '../../src/rendering/mcp-blast.js';
import {MCP_ENDING,MCP_ENDINGS} from '../../src/rendering/mcp-ending.js';
import * as T from 'three';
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
test('the game plays the short end: the tower whole until the blast, then every piece flies off and nothing of it wobbles first',()=>{
 assert.equal(MCP_ENDING,MCP_ENDINGS.blast);assert.equal(MCP_ENDINGS.film.seconds,MCP_FALL.seconds,'the film\'s is kept');
 assert.equal(MCP_ENDING.soundFrom+MCP_BLAST.fling,MCP_FALL_SOUND.blast,'heard as it is seen');
 assert.ok(!blastState(MCP_BLAST.fling-.01).apart&&blastState(MCP_BLAST.fling).apart&&blastState(MCP_BLAST.seconds).done);
 const root=new T.Group(),pieces=new McpBlast(root,null),far=()=>pieces.pieces.map(({hinge,home})=>hinge.position.distanceTo(home));
 pieces.update(MCP_BLAST.fling-.01);assert.equal(pieces.group.visible,false);
 pieces.update(MCP_BLAST.fling);assert.ok(pieces.group.visible&&far().every(d=>d<1e-6),'from where they were');
 pieces.update(MCP_BLAST.fling+1);assert.ok(far().every(d=>d>8));
 pieces.dispose();assert.equal(root.children.length,0);
});
test('the pieces bounce and come to rest on the ground: none sinks through it or leaves the courtyard, and it is the same each time',()=>{
 const pieces=new McpBlast(new T.Group(),null),out=new T.Vector3(),p=new T.Vector3();
 assert.ok(pieces.pieces.length>10);
 for(let age=0;age<=12;age+=.25){
  pieces.update(MCP_BLAST.fling+age);
  for(const body of pieces.debris.bodies)for(const point of body.points){
   p.copy(point).applyQuaternion(body.quaternion).add(body.position);
   // A corner may catch the side of a ramp for a frame or three before it is put out.
   assert.ok(blastGround(p,out)<(age>=8?.2:4),`${age} s: ${p.toArray().map(v=>v.toFixed(1))}`);assert.ok(p.y>-.6);
  }
  for(const c of pieces.shower.bodies)assert.ok(c.position.y>c.size*.5-.6);
 }
 assert.ok(pieces.debris.bodies.every(b=>b.still),'all lie still');assert.ok(pieces.shower.bodies.every(b=>b.velocity.length()<3),'a cube may still slide down a ramp');
 const rest=pieces.debris.bodies.map(b=>b.position.toArray());
 pieces.update(MCP_BLAST.fling+1);pieces.update(MCP_BLAST.fling+12);
 assert.deepEqual(pieces.debris.bodies.map(b=>b.position.toArray()),rest);
});
