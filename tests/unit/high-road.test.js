import test from 'node:test';
import assert from 'node:assert/strict';
import {browserScenario} from '../../src/game/browser-scenario.js';
import {createRun,step} from '../../src/simulation/run.js';
import {RAMP,BRIDGE,PRIZE,RAMPS,BRIDGES} from '../../src/levels/high-road.js';
import {CRUSH} from '../../src/simulation/crush.js';
const world=browserScenario({pathname:'/',search:'?layoutSeed=1982'}).world,road=world.features.find(f=>f.kind==='highRoad');
const at=(x,s)=>world.toWorld({x,s},road),rampX=(RAMP.x0+RAMP.x1)/2,bridgeX=(BRIDGE.x0+BRIDGE.x1)/2;
const alone=(p,more={})=>Object.assign(createRun(1982,world),{enemyTanks:[],recognizers:[],bitNextAt:1e9,...p,...more});
const steps=(run,input,seconds)=>{const events=[];for(let i=0;i<Math.round(seconds*60);i++){step(run,input,1/60);events.push(...run.events);run.events=[];}return events;};
function drive(run,points){
 for(const p of points){
  for(let i=0;i<60*60&&Math.hypot(p.x-run.x,p.s-run.s)>4;i++){
   const error=Math.atan2(Math.sin(-Math.atan2(p.x-run.x,p.s-run.s)-run.yaw),Math.cos(-Math.atan2(p.x-run.x,p.s-run.s)-run.yaw));
   step(run,{throttle:Math.abs(error)>.3&&run.speed>4?-1:1,steer:Math.max(-1,Math.min(1,-error*3))},1/60);
   if(run.crushed||run.fall)return p;
  }
 }
 return null;
}
test("Clu drives from his start up the ramp, over the bridge and takes the reward",()=>{
 const run=alone({}),yaw=run.yaw;assert.equal(run.x,at(rampX,0).x,'the ramp is straight ahead');assert.equal(yaw,0);
 assert.equal(drive(run,[at(rampX,RAMP.s0-10),at(rampX,(RAMP.s0+RAMP.s1)/2)]),null);
 assert.ok(Math.abs(run.groundY-27)<2,`halfway up at ${run.groundY}`);
 assert.equal(drive(run,[at(rampX,RAMP.s1+30),at(bridgeX,BRIDGE.s0-20),at(bridgeX,(BRIDGE.s0+BRIDGE.s1)/2)]),null);
 assert.equal(run.groundY,54);
 assert.equal(drive(run,[at(bridgeX,-745),at(PRIZE.x,PRIZE.s)]),null);
 assert.equal(run.health,3);assert.ok(run.powerUps.find(p=>p.y===54).takenAt!=null);
});
test('a tank passes under the bridge while Clu is on it, and neither touches the other',()=>{
 const mid=at(bridgeX,(BRIDGE.s0+BRIDGE.s1)/2),run=alone({...mid,s:mid.s+2,groundY:54,raised:true});
 steps(run,{},.5);assert.equal(run.groundY,54);
 const under=alone({...at(bridgeX-50,-908),yaw:-Math.PI/2});
 assert.equal(drive(under,[at(bridgeX+30,-908)]),null);assert.equal(under.groundY,0);
 run.enemyTanks=[Object.assign(createRun(1,world).enemyTanks.find(e=>!e.boss),{...mid,dormant:true})];
 const before=run.s;steps(run,{throttle:1},.5);assert.ok(run.s>before+.5,'not held by the tank below');
});
test('the bridge stops shots and sight between above and below; the ramp is solid from its sides',()=>{
 const p=at(bridgeX,-908);
 assert.equal(world.lineOfSight({...p,y:60},{...p,y:3}),false);
 assert.ok(world.lineOfSight({...p,x:p.x-60,y:3},{...p,x:p.x+30,y:3}),'open below');
 const beside=at(RAMP.x1+20,RAMP.s1-40),run=alone({...beside,yaw:Math.PI/2});steps(run,{throttle:1},4);
 assert.ok(run.x>at(RAMP.x1,0).x+3);assert.equal(run.groundY,0);
 run.x=beside.x;run.projectiles=[];const events=steps(run,{fire:true,firePressed:true},.5),hit=events.find(e=>e.type==='hit');
 assert.ok(Math.abs(hit.x-at(RAMP.x1,0).x)<.1);assert.deepEqual(hit.normal,{x:1,y:0,z:-0});
});
test('driving off the wall is fatal; off the low end of the ramp is not',()=>{
 const high=alone({...at(rampX,RAMP.s1+15),yaw:Math.PI/2,groundY:54,raised:true});
 const events=steps(high,{throttle:1},14);
 assert.ok(high.crushed);assert.ok(events.some(e=>e.type==='destroyed'&&e.source==='fall'&&e.y===0));
 const low=alone({...at(rampX,RAMP.s0+14),yaw:Math.PI/2,groundY:4,raised:true});steps(low,{throttle:1},5);
 assert.ok(!low.crushed&&!low.fall);assert.equal(low.groundY,0);assert.equal(low.health,3);
});
test('a Recognizer stomps Clu on the walls',()=>{
 const p=at(bridgeX,-1000),run=alone({...p,groundY:54,raised:true},{inspection:false}),full=createRun(1982,world);
 const e=full.recognizers.find(e=>e.role==='patrol'&&!e.dormant);
 Object.assign(e,{x:p.x,s:p.s+120,y:54+CRUSH.soleHeight+12,yaw:Math.PI,memory:null,nextSense:0,alertUntil:1e9});run.recognizers=[e];
 steps(run,{},40);assert.ok(run.crushed);assert.equal(run.killedBy,e.id);
});
test('every ramp meets its wall, every bridge joins two, and all of it can be driven, from any ramp to the wall over the gate',()=>{
 const roof=(x,s)=>{const p=at(x,s);return world.surfaceAt(p.x,p.s,54);},ground=(x,s)=>{const p=at(x,s);return world.surfaceAt(p.x,p.s,0);};
 for(const r of RAMPS){
  const [dx,ds]={N:[0,1],S:[0,-1],E:[1,0],W:[-1,0]}[r.up],mx=(r.x0+r.x1)/2,ms=(r.s0+r.s1)/2,l=dx?r.x1-r.x0:r.s1-r.s0;
  for(let d=-l/2;d<l/2;d+=5)assert.ok(Math.abs(roof(mx+dx*d,ms+ds*d)-54*(d/l+.5))<.01);
  for(const k of [-7,0,7])assert.equal(roof(mx+dx*(l/2+1)+ds*k,ms+ds*(l/2+1)+dx*k),54,'onto the wall');
  assert.equal(ground(mx-dx*(l/2+15),ms-ds*(l/2+15)),0);const foot=at(mx-dx*(l/2+15),ms-ds*(l/2+15));assert.ok(world.freePosition(foot.x,foot.s,8),'room before it');
 }
 for(const b of BRIDGES)for(const [x,s] of [[b.x0,b.s0],[b.x1,b.s0],[b.x1,b.s1],[b.x0,b.s1]])assert.equal(roof(x,s),54);
 // A flood over the tops, 5 m from every edge.
 const memo=new Map(),ok=(a,b)=>{const k=`${a},${b}`;if(!memo.has(k))memo.set(k,[[0,0],[5,0],[-5,0],[0,5],[0,-5]].every(([p,q])=>roof(a*4+p,b*4+q)>=50));return memo.get(k);};
 const queue=[[Math.round((RAMP.x0+RAMP.x1)/8),-261]],seen=new Set([queue[0].join()]);
 while(queue.length){const [a,b]=queue.pop();for(const [p,q] of [[1,0],[-1,0],[0,1],[0,-1]]){const k=`${a+p},${b+q}`;if(!seen.has(k)&&ok(a+p,b+q)){seen.add(k);queue.push([a+p,b+q]);}}}
 for(const [x,s] of [[PRIZE.x,PRIZE.s],[0,-248],[800,-488],[-1040,-452]])assert.ok(seen.has(`${Math.round(x/4)},${Math.round(s/4)}`),`${x}, ${s}`);
});
test('no enemy starts in a ramp, and tanks still find their way past them',()=>{
 for(let seed=1;seed<6;seed++)for(const t of createRun(seed,world).enemyTanks)assert.ok(world.freePosition(t.x,t.s,3),`seed ${seed}`);
});
