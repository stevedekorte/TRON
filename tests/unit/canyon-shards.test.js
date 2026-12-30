import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {Surroundings,createCraft,fly,strike,startOf} from '../../src/canyon/flight.js';
import {Shards,groundOf} from '../../src/canyon/shards.js';
import {seededRandom} from '../../src/game/random.js';
import {linksFrom,canyon} from '../../src/canyon/generate.js';
const box=(x,y,z,a,b,c)=>({centre:new T.Vector3(x,y,z),points:[-1,1].flatMap(i=>[-1,1].flatMap(j=>[-1,1].map(k=>[i*a,j*b,k*c])))});
const blocks=()=>[box(0,5,0,1.5,1.5,1.5),box(-5,5,0,4,.6,1.5),box(5,5,0,4,.6,1.5),box(-8,-2,0,1,5,1.5),box(8,-2,0,1,5,1.5)];
/** Flies at `angle` from straight ahead until it strikes; follows the blocks until it is whole. */
function crash(angle,seed=1,speed=40){
 const c=Object.entries(linksFrom(1982,1,0)).filter(([,y])=>y).map(([d])=>canyon(1982,1,0,d))[0],[a,b]=c.line.slice(1),around=new Surroundings(1982);
 const e=Object.assign(createCraft({x:(a.x+b.x)/2,s:(a.s+b.s)/2,yaw:-Math.atan2(b.x-a.x,b.s-a.s)+angle}),{y:20,speed}),shards=new Shards(blocks(),seededRandom(seed)),path=[];around.update(e.x,e.s);
 let farthest=0,deepest=0,jump=0,wild=0;
 for(let i=0;i<60*14;i++){
  const was=!!e.apart;fly(around,e,{throttle:e.hits?0:1},1/60);shards.step(around,e,1/60);if(was&&!e.apart)break;
  if(!e.apart)continue;
  for(const q of shards.blocks){
   assert.ok(Number.isFinite(q.position.x+q.quaternion.w));farthest=Math.max(farthest,q.position.distanceTo(q.centre));
   if(e.apart.time<1.5){const ground=groundOf(around,e),n=new T.Vector3();for(const p of q.body.points)deepest=Math.max(deepest,ground(p.clone().applyQuaternion(q.body.quaternion).add(q.body.position),n));}
  }
  path.push(shards.blocks.map(q=>q.position.clone()));jump=Math.max(...shards.blocks.map(q=>q.position.distanceTo(q.centre)));wild=Math.max(wild,...shards.blocks.map(q=>q.position.distanceTo(q.before.position)));
 }
 return {e,shards,path,farthest,deepest,jump,wild};
}
test('knocked apart, blocks are turned by the walls and find their way back exactly',()=>{
 for(const angle of [1.2,-.8,.5])for(let seed=1;seed<=5;seed++){
  const r=crash(angle,seed);assert.ok(r.e.hits>0,'it struck');assert.equal(r.e.apart,null);
  assert.ok(r.farthest>1.5&&r.farthest<16,`farthest ${r.farthest}`);assert.ok(r.jump<.1,`last step in place ${r.jump}`);assert.ok(r.wild<1.2,`no jumps ${r.wild}`);assert.ok(r.deepest<1.6,`deepest ${r.deepest}`);
  for(const b of r.shards.blocks){assert.ok(b.position.equals(b.centre));assert.equal(b.quaternion.w,1);}
 }
});
test('no two blows look the same',()=>{
 const paths=[[1.2,1],[1.2,2],[1.2,3],[-.8,1],[.5,1]].map(([a,seed])=>crash(a,seed).path[50]);
 for(let i=0;i<paths.length;i++)for(let j=0;j<i;j++)assert.ok(paths[i].some((p,k)=>p.distanceTo(paths[j][k])>.8),`${i} ${j}`);
});
test('lost, the blocks fall and stay above the floor; a new craft gathers itself from scattered ones',()=>{
 const around=new Surroundings(7),e=createCraft(startOf(7)),shards=new Shards(blocks(),seededRandom(5));around.update(e.x,e.s);strike(e,80,1);
 let gathered=0;for(let i=0;i<60*9&&(e.lost||e.apart);i++){fly(around,e,{},1/60);shards.step(around,e,1/60);if(e.lost&&e.lost<.4)for(const b of shards.blocks)assert.ok(b.body.position.y>0&&b.body.position.y<12,`${b.body.position.y}`);if(e.apart?.gather&&!gathered)gathered=Math.max(...shards.blocks.map(b=>b.position.distanceTo(b.centre)));}
 assert.ok(gathered>5);assert.equal(e.apart,null);shards.step(around,e,1/60);assert.ok(shards.blocks.every(b=>b.position.equals(b.centre)));
});
