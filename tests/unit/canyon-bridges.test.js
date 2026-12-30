// A Recognizer through a bridge: src/canyon/bridges.js, rubble.js.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {canyon,linksFrom,CRAFT} from '../../src/canyon/generate.js';
import {Surroundings,createCraft,fly} from '../../src/canyon/flight.js';
import {planCut,areaOf,inside,SLICE} from '../../src/canyon/bridges.js';
import {Rubble} from '../../src/canyon/rubble.js';
import {TankForce,tanksOf,runLength,TANKS} from '../../src/canyon/tanks.js';
import {seededRandom} from '../../src/game/random.js';
const SEED=1982,bridged=[];for(let i=-12;i<=12;i++)for(let j=-12;j<=12;j++)for(const [d,yes] of Object.entries(linksFrom(SEED,i,j)))if(yes){const c=canyon(SEED,i,j,d);if(c.solids.some(b=>b.bridge))bridged.push(c);}
const middle=b=>({x:(b.points[0].x+b.points[2].x)/2,s:(b.points[0].s+b.points[2].s)/2});
/** `back` m before a bridge at height y, `beside` m off its middle, turned `angle` from square to it. */
function scene(c,b,{back=30,y=b.y1+3,beside=0,angle=0,speed=40,at=middle(b),tanks=()=>false,seed=1}={}){
 const [p,q]=b.points,l=Math.hypot(q.x-p.x,q.s-p.s),yaw=-Math.atan2((q.x-p.x)/l,(q.s-p.s)/l)+angle,f={x:-Math.sin(yaw),s:Math.cos(yaw)};
 const around=new Surroundings(SEED),e=Object.assign(createCraft({x:at.x-f.x*back+f.s*beside,s:at.s-f.s*back-f.x*beside,yaw}),{y,speed}),force=new TankForce(SEED),rubble=new Rubble(seededRandom(seed));
 around.update(e.x,e.s,Infinity,300,900);force.sync(around);for(const t of [...force.tanks.values()])if(!tanks(t))force.tanks.delete(t.id);else t.cooldown=1e9;
 const events=[],run=(seconds,input={},each=()=>{})=>{for(let i=0;i<Math.round(seconds*60);i++){fly(around,e,input,1/60);rubble.step(around,e,force,1/60);force.step(around,e,1/60);events.push(...e.events.splice(0),...rubble.events.splice(0),...force.events.splice(0));each();}};
 return {around,e,force,rubble,events,run,piece:around.pieces.get(c.id)};
}
const some=bridged.flatMap(c=>c.solids.filter(b=>b.bridge).slice(0,1).map(b=>[c,b]));
const high=some.filter(([,b])=>b.y1>=25),low=some.filter(([,b])=>b.y1===15);
const depthIn=(i)=>{const n=new T.Vector3();return Math.max(...i.body.points.map(p=>i.ground(p.clone().applyQuaternion(i.body.quaternion).add(i.body.position),n)));};

test('the legs slice a bridge: the ends stay on their ledges, the middle falls and lies on the floor',()=>{
 for(const [c,b] of [...high.slice(0,8),...low.slice(0,8)]){
  const s=scene(c,b);const before=s.piece.solids.length;
  s.run(6,{});
  const cuts=s.events.filter(v=>v.type==='slice');assert.ok(cuts.length>=1);assert.equal(cuts[0].body,false);
  const stubs=s.piece.solids.filter(q=>q.ends);assert.ok(stubs.length>=2);assert.ok(s.piece.solids.length>=before+1);
  assert.ok(s.e.health>.8,`${s.e.health}`);assert.equal(s.e.apart,null);assert.equal(s.events.filter(v=>v.type==='break').length,0);
  const whole=s.rubble.items.filter(i=>i.whole);assert.ok(whole.length>=1);
  for(const i of whole){assert.ok(i.landed);assert.ok(i.body.position.y<6,`${i.body.position.y}`);assert.ok(depthIn(i)<.5,`${depthIn(i)} deep`);}
  assert.ok(s.events.some(v=>v.type==='land'));
 }
});
test('nothing of a bridge is lost or doubled in the cutting, straight, slanting or at its end',()=>{
 let fell=0;
 for(const [c,b] of some.slice(0,30))for(const angle of [0,.5,-.8])for(const beside of [0,9,-16]){
  const m=middle(b),e=Object.assign(createCraft({x:m.x,s:m.s,yaw:0}),scene(c,b,{angle,beside,back:10}).e),plan=planCut(b,e);
  const sum=[...plan.stubs,...plan.fallen].reduce((n,q)=>n+areaOf(q.points),0),all=areaOf(b.points);
  assert.ok(sum<=all+1e-6&&sum>all-6,`${sum} of ${all}`);for(const q of plan.fallen)assert.ok(q.delay>=0&&q.delay<3);
  if(plan.fallen.filter(q=>q.whole).length>1)fell++;
 }
 assert.ok(fell<270);
});
test('with its body it smashes through, over its whole width, and comes apart; slowly it is stopped as by a wall',()=>{
 for(const [c,b] of high.slice(0,6)){
  const s=scene(c,b,{y:b.y0-1});s.run(1.2,{});
  assert.ok(s.events.some(v=>v.type==='slice'&&v.body)&&s.events.some(v=>v.type==='break'));
  assert.ok(s.e.health<.8&&s.e.health>.4,`${s.e.health}`);assert.ok(s.rubble.items.length>6&&!s.rubble.items.some(i=>i.whole));assert.ok(s.e.speed>10);
  const slow=scene(c,b,{speed:8,back:9,y:b.y1+3});slow.run(3,{});assert.equal(slow.around.rubble.length,0);assert.ok(!slow.events.some(v=>v.type==='slice'));assert.ok(slow.piece.solids.every(q=>!q.ends));
 }
});
const manned=[];for(const c of bridged)for(const t of tanksOf(c,SEED))if(t.y>0){const b=c.solids.find(b=>b.bridge&&Math.hypot(middle(b).x-t.x,middle(b).s-t.s)<20);if(b)manned.push([c,b,t]);}
test('a tank between the legs goes down with its section and is lost there; the craft is repaired',()=>{
 let n=0;
 for(const [c,b,t] of manned.slice(0,14)){
  const s=scene(c,b,{at:t,y:b.y1+4,back:22,tanks:v=>v.id===t.id}),own=s.force.tanks.get(t.id);Object.assign(own,{run:null});if(!own)continue;
  let last=own.y,rose=0,seconds=0;s.run(5,{},()=>{if(s.force.tanks.has(t.id)&&own.falling){seconds+=1/60;rose=Math.max(rose,own.y-last);last=own.y;}});
  assert.ok(seconds>.8&&seconds<3.5,`${seconds} s`);assert.ok(rose<.3);assert.ok(s.force.crushed.has(t.id));
  const end=s.events.find(v=>v.type==='crush');assert.ok(end.y<b.y1-6,`lost at ${end.y}`);assert.equal(s.events.filter(v=>v.type==='crush').length,1);n++;
 }
 assert.ok(n>=8,`${n}`);
});
test('a tank on an end that stays keeps to it, and one under the falling section is struck',()=>{
 let kept=0;
 for(const [c,b,t] of manned.slice(0,40)){
  const s=scene(c,b,{at:middle(b),y:b.y1+4,back:22,tanks:v=>v.id===t.id}),own=s.force.tanks.get(t.id),[,p0,p1]=own.run,l=Math.hypot(p1.x-p0.x,p1.s-p0.s),u={x:(p1.x-p0.x)/l,s:(p1.s-p0.s)/l};
  Object.assign(own,{x:p0.x+u.x*9,s:p0.s+u.s*9});const was={x:own.x,s:own.s};s.run(.6,{});s.e.x+=400;
  if(!s.force.tanks.has(t.id)||own.falling)continue;
  own.last={x:p1.x,s:p1.s,left:1e9};for(let i=0;i<60*4;i++)s.force.step(s.around,{...s.e,lost:1},1/60);
  const m=middle(b);assert.ok((own.x-m.x)*-u.x+(own.s-m.s)*-u.s>SLICE.legs.outer,'on its side of the gap');assert.ok(Math.hypot(own.x-was.x,own.s-was.s)<12);kept++;
 }
 assert.ok(kept>=5,`${kept}`);
 const [c,b]=high[0],m=middle(b),s=scene(c,b,{back:22}),under={id:'below',x:m.x,s:m.s,y:0,yaw:0,run:null,boss:false,piece:c.id,turretYaw:0,pitch:0,speed:0,recoil:0,seen:0,last:null,cooldown:1e9,towards:1,weaponSeed:1};
 s.force.tanks.set('below',under);s.run(5,{});assert.ok(s.force.crushed.has('below'));
});
test('it flies over what has fallen without a jerk, and through the gap again without a touch',()=>{
 for(const [c,b] of high.slice(0,5)){
  const s=scene(c,b,{back:22});s.run(5,{});const top=Math.max(...s.around.rubble.map(r=>r.top));assert.ok(top>1&&top<=4);
  const [p,q]=b.points,l=Math.hypot(q.x-p.x,q.s-p.s),f={x:(q.x-p.x)/l,s:(q.s-p.s)/l},m=middle(b);
  Object.assign(s.e,{x:m.x-f.x*50,s:m.s-f.s*50,yaw:-Math.atan2(f.x,f.s),y:CRAFT.halfHeight+1,speed:40,slide:0,vy:0,turn:0});s.events.length=0;let last=s.e.y,jump=0,highest=0;
  s.run(2,{throttle:1},()=>{jump=Math.max(jump,Math.abs(s.e.y-last));last=s.e.y;highest=Math.max(highest,s.e.y);});
  assert.ok(jump<.6,`${jump}`);assert.ok(highest>CRAFT.halfHeight+1.2);
 }
});
/** Drives a tank its whole way, up and down, and checks that all of it stays on what carries it. Returns the way's length. */
function patrol(c,t){
 const decks=c.solids.filter(b=>(b.bridge||b.ledge)&&b.y1===t.y),around=new Surroundings(SEED),{halfWidth:w,halfLength:h}=TANKS.size;around.update(t.x,t.s,Infinity,300,900);
 const force=new TankForce(SEED);force.sync(around);for(const v of [...force.tanks.values()])if(v.id!==t.id)force.tanks.delete(v.id);
 const own=force.tanks.get(t.id),far={x:t.x+300,s:t.s,y:20,yaw:0,speed:0,vy:0,lost:1},end=runLength(own.run),seen=[1e9,-1e9];
 for(let i=0;i<60*70;i++){
  force.step(around,far,1/60);if(own.on!==undefined){seen[0]=Math.min(seen[0],own.on);seen[1]=Math.max(seen[1],own.on);}
  const f={x:-Math.sin(own.yaw),s:Math.cos(own.yaw)};
  if(i%6===0)for(const [a,b] of [[0,0],[w,h],[w,-h],[-w,h],[-w,-h]])assert.ok(decks.some(d=>inside(d.points,own.x+f.x*b+f.s*a,own.s+f.s*b-f.x*a)),`${t.id} ${a}, ${b} at ${own.on} of ${end}`);
 }
 assert.ok(seen[0]<2&&seen[1]>end-2,`${t.id}: ${seen} of ${end}`);return end;
}
test('the ledges of a bridge with a tank are wide enough for it: it drives from one over the bridge to the other, never over an edge or into a wall',()=>{
 const ways=manned.slice(0,40).map(([c,,t])=>{assert.ok(c.ledge.road);return patrol(c,t);});assert.ok(ways.length>10&&Math.min(...ways)>50);
});
test('on the cliffs tanks drive along the ledge and out onto the ends that stand out, never over an edge; the ends leave room to fly by',()=>{
 let tanks=0,ends=0;
 for(let i=-9;i<=9;i++)for(let j=-9;j<=9;j++)for(const [d,yes] of Object.entries(linksFrom(SEED,i,j)))if(yes){
  const c=canyon(SEED,i,j,d);if(c.kind!=='cliffs')continue;
  for(const b of c.solids.filter(b=>b.spur)){
   ends++;const across=Math.min(...b.points.slice(2).flatMap(p=>c.line.slice(1).map((q,k)=>{const a=c.line[k],dx=q.x-a.x,ds=q.s-a.s,t=Math.max(0,Math.min(1,((p.x-a.x)*dx+(p.s-a.s)*ds)/(dx*dx+ds*ds)));return Math.hypot(a.x+dx*t-p.x,a.s+ds*t-p.s);})));
   assert.ok(across>CRAFT.halfWidth+4,`${across}`);
  }
  if(tanks<24)for(const t of tanksOf(c,SEED).filter(t=>t.y>0)){patrol(c,t);tanks++;}
 }
 assert.ok(tanks>=20&&ends>60,`${tanks} ${ends}`);
});
test('after the bridge is cut, a tank on a ledge has only its own side left',()=>{
 let n=0;
 for(const [c,b,t] of manned.slice(0,12)){
  const s=scene(c,b,{at:middle(b),y:b.y1+4,back:22,tanks:v=>v.id===t.id}),own=s.force.tanks.get(t.id),before=runLength(own.run),[,p]=own.run;Object.assign(own,{x:p.x,s:p.s,on:undefined});
  s.run(1.2,{});assert.ok(s.force.tanks.has(t.id));if(!s.events.some(v=>v.type==='slice'))continue;
  assert.ok(runLength(own.run)<before-20);const m=middle(b);s.e.x+=400;
  for(let i=0;i<60*40;i++){s.force.step(s.around,{...s.e,lost:1},1/60);assert.ok(Math.hypot(own.x-m.x,own.s-m.s)>SLICE.legs.outer);}n++;
 }
 assert.ok(n>6,`${n}`);
});
