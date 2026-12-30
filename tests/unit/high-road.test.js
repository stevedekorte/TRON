import test from 'node:test';
import assert from 'node:assert/strict';
import {browserScenario} from '../../src/game/browser-scenario.js';
import {createRun,step} from '../../src/simulation/run.js';
import {LIFT as FIRST,BRIDGE,SPOTS,TOPS,LIFTS,BRIDGES,fromMouth} from '../../src/levels/high-road.js';
import {LIFT,liftUnder} from '../../src/simulation/lifts.js';
import {POCKETS} from '../../src/levels/pockets.js';
import {pocketSpots} from '../../src/simulation/dead-ends.js';
import {createSuperTank} from '../../src/simulation/super-tank.js';
import {CRUSH} from '../../src/simulation/crush.js';
const world=browserScenario({pathname:'/',search:'?layoutSeed=1982'}).world,road=world.features.find(f=>f.kind==='highRoad');
const at=(x,s)=>world.toWorld({x,s},road),liftX=(FIRST.x0+FIRST.x1)/2,face=FIRST.s0,bridgeX=(BRIDGE.x0+BRIDGE.x1)/2;
const alone=(p,more={})=>Object.assign(createRun(1982,world),{enemyTanks:[],recognizers:[],bitNextAt:1e9,...p,...more});
const steps=(run,input,seconds)=>{const events=[];for(let i=0;i<Math.round(seconds*60);i++){step(run,input,1/60);events.push(...run.events);run.events=[];}return events;};
function drive(run,points,done=()=>false,most=30){
 for(const p of points){
  for(let i=0;i<60*60&&Math.hypot(p.x-run.x,p.s-run.s)>4;i++){
   const error=Math.atan2(Math.sin(-Math.atan2(p.x-run.x,p.s-run.s)-run.yaw),Math.cos(-Math.atan2(p.x-run.x,p.s-run.s)-run.yaw));
   step(run,{throttle:Math.abs(error)>.3&&run.speed>4||run.speed>most?-1:1,steer:Math.max(-1,Math.min(1,-error*3))},1/60);
   if(run.crushed||run.fall)return p;
   if(done())return null;
  }
 }
 return null;
}
/** Runs until `done`, at most `seconds`. */
const until=(run,input,done,seconds=20)=>{const events=[];for(let i=0;i<seconds*60&&!done(run);i++){step(run,input,1/60);events.push(...run.events);run.events=[];}assert.ok(done(run),`not within ${seconds} s`);return events;};
const top=run=>run.groundY===54&&run.lifts[0].v===0;
test("Clu drives from his start onto the lift, over the bridge and takes a power-up up there",()=>{
 const run=alone({}),yaw=run.yaw,prize={x:578,s:-744};run.powerUps=[{id:0,kind:'rapidFire',...at(prize.x,prize.s),y:54,takenAt:null}];assert.equal(run.x,at(liftX,0).x,'the lift is straight ahead');assert.equal(yaw,0);
 assert.equal(run.lifts[0].y,54,'one with the wall');
 let early=null;
 until(run,{throttle:1},run=>{if(run.lifts[0].y===0)early??=at(0,face).s-run.s;return run.s>at(0,face).s+2;},90);
 assert.ok(early>5,`down ${early.toFixed(1)} m before he is there`);
 // It takes him up with the throttle held, and he drives on.
 until(run,{throttle:1},top);assert.ok(run.s<at(0,FIRST.s1).s,'held on it all the way');assert.ok(run.impact<.6,`a jolt of ${run.impact}`);
 assert.equal(drive(run,[at(liftX,FIRST.s1+8),at(bridgeX,BRIDGE.s0-20),at(bridgeX,(BRIDGE.s0+BRIDGE.s1)/2)]),null);
 assert.equal(run.groundY,54);
 assert.equal(drive(run,[at(bridgeX,-745),at(prize.x,prize.s)]),null);
 assert.equal(run.health,3);assert.ok(run.powerUps[0].takenAt!=null);
});
test('a tank passes under the bridge while Clu is on it, and neither touches the other',()=>{
 const mid=at(bridgeX,(BRIDGE.s0+BRIDGE.s1)/2),run=alone({...mid,s:mid.s+2,groundY:54,raised:true});
 steps(run,{},.5);assert.equal(run.groundY,54);
 const under=alone({...at(bridgeX-50,-908),yaw:-Math.PI/2});
 assert.equal(drive(under,[at(bridgeX+30,-908)]),null);assert.equal(under.groundY,0);
 run.enemyTanks=[Object.assign(createRun(1,world).enemyTanks.find(e=>!e.boss),{...mid,dormant:true})];
 const before=run.s;steps(run,{throttle:1},.5);assert.ok(run.s>before+.5,'not held by the tank below');
});
test('the bridge stops shots and sight between above and below; a lift does as high as it stands',()=>{
 const p=at(bridgeX,-908);
 assert.equal(world.lineOfSight({...p,y:60},{...p,y:3}),false);
 assert.ok(world.lineOfSight({...p,x:p.x-60,y:3},{...p,x:p.x+30,y:3}),'open below');
 // Up, it is a piece of wall: to shots, sight and a tank that gets there before it is down.
 const run=alone({...at(liftX,face-30)}),before={...at(liftX,face-5)},inside={...at(liftX,face+10)};
 assert.equal(world.lineOfSight({...before,y:3},{...inside,y:3}),false);
 const events=steps(run,{fire:true,firePressed:true},.3),hit=events.find(e=>e.type==='hit');
 assert.ok(Math.abs(hit.s-at(0,face).s)<.1);assert.deepEqual(hit.normal,{x:0,y:0,z:1});
 Object.assign(run,{...at(liftX,face-6)});run.lifts=run.lifts.map(l=>({...l,y:40}));steps(run,{throttle:1},.5);
 assert.ok(run.lifts[0].y>4&&run.s<at(0,face-4.5).s,'not under it');assert.equal(run.groundY,0);
 until(run,{},run=>run.lifts[0].y===0);
 assert.ok(world.lineOfSight({...before,y:3},{...inside,y:3}),'open when down');assert.equal(world.lineOfSight({...before,y:3},{...at(liftX,face+25),y:3}),false,'to the wall behind');
});
test('driving off the wall is fatal, also into the hole of a lift that is down',()=>{
 const high=alone({...at(liftX+25,face+8),yaw:Math.PI,groundY:54,raised:true});
 const events=steps(high,{throttle:1},14);
 assert.ok(high.crushed);assert.ok(events.some(e=>e.type==='destroyed'&&e.source==='fall'&&e.y===0));
});
test('a lift comes up for Clu on the walls, takes him down when he stops on it, and up again only after he has left it',()=>{
 for(const [i,r] of LIFTS.entries()){
  const into={S:[0,1],N:[0,-1],E:[-1,0],W:[1,0]}[r.mouth],mx=(r.x0+r.x1)/2,ms=(r.s0+r.s1)/2,heading=-Math.atan2(into[0],into[1]);
  const run=alone({...at(mx+into[0]*28,ms+into[1]*28),yaw:heading+Math.PI,groundY:54,raised:true});
  run.lifts=run.lifts.map((l,j)=>j===i?{...l,y:0,to:0}:l);
  until(run,{},run=>run.lifts[i].y===54,8);
  // Straight over it at speed: it stays.
  const over=structuredClone({x:run.x,s:run.s,yaw:run.yaw});Object.assign(run,{...at(mx+into[1]*24,ms+into[0]*24),yaw:-Math.atan2(-into[1],-into[0]),speed:15});
  until(run,{throttle:1},run=>{const p=world.toLocal(run,road);return Math.hypot(p.x-mx,p.s-ms)>16&&Math.hypot(p.x-(mx+into[1]*24),p.s-(ms+into[0]*24))>30;},6);assert.equal(run.lifts[i].y,54);assert.equal(run.groundY,54);
  Object.assign(run,{...over,speed:0});
  until(run,{throttle:.5},run=>{const p=world.toLocal(run,road);return fromMouth(r,p.x,p.s).out>-15;});
  const events=until(run,{throttle:-1},run=>run.speed<=0,3);
  events.push(...until(run,{},run=>run.groundY===0,12));
  assert.deepEqual(events.filter(e=>e.type==='lift').map(e=>e.moving),[true,false]);assert.equal(run.health,3);
  assert.equal(liftUnder(run),i);steps(run,{},3);assert.equal(run.lifts[i].y,0,'waits for him to leave');
  until(run,{throttle:1},run=>{const p=world.toLocal(run,road);return fromMouth(r,p.x,p.s).out>12;});
  until(run,{throttle:-1},run=>run.groundY===54&&run.lifts[i].v===0);assert.ok(!run.fall&&!run.crushed);
 }
});
test('a tank half on, aslant or lodged turbo-fast is taken up whole; turning on the way does not drop it',()=>{
 for(const [dx,yaw,speed] of [[3,.2,8],[-3,-.25,10],[0,0,55]]){
  const run=alone({...at(liftX+dx,face-14),yaw,speed});run.lifts=run.lifts.map(l=>({...l,y:0,to:0}));
  until(run,{throttle:1},run=>run.lifts[0].y>1);
  until(run,{throttle:-1,steer:1,turret:.5},run=>run.lifts[0].v===0);
  assert.equal(run.groundY,54);assert.equal(liftUnder(run),0);assert.ok(!run.fall&&!run.crushed&&!run.barrelJam);assert.equal(run.health,3);
 }
});
test('enemy tanks neither call a lift nor get into its place; a new game has them up',()=>{
 const run=alone({}),full=createRun(1,world),e=full.enemyTanks.find(e=>!e.boss&&!e.dormant);
 run.enemyTanks=[Object.assign(e,{...at(liftX,face-20)})];steps(run,{},4);assert.equal(run.lifts[0].y,54);
 Object.assign(run,at(liftX,face-60));run.enemyTanks=[];until(run,{},run=>run.lifts[0].y===0);
 const p=at(liftX,face+10);assert.equal(world.freePosition(p.x,p.s,3),false);
 const again=createRun(2,world);assert.equal(again.lifts[0].y,54);assert.equal(world.surfaceAt(p.x,p.s,54),54);
});
test('a Recognizer stomps Clu on the walls',()=>{
 const p=at(bridgeX,-1000),run=alone({...p,groundY:54,raised:true},{inspection:false}),full=createRun(1982,world);
 const e=full.recognizers.find(e=>e.role==='patrol'&&!e.dormant);
 Object.assign(e,{x:p.x,s:p.s+120,y:54+CRUSH.soleHeight+12,yaw:Math.PI,memory:null,nextSense:0,alertUntil:1e9});run.recognizers=[e];
 steps(run,{},40);assert.ok(run.crushed);assert.equal(run.killedBy,e.id);
});
test('every lift is a piece of its wall, every bridge joins two, and all of it can be driven, from any lift to the wall over the gate',()=>{
 createRun(1982,world);
 const roof=(x,s)=>{const p=at(x,s);return world.surfaceAt(p.x,p.s,54);};
 for(const r of LIFTS){
  const [dx,ds]={S:[0,1],N:[0,-1],E:[-1,0],W:[1,0]}[r.mouth],mx=(r.x0+r.x1)/2,ms=(r.s0+r.s1)/2;
  for(let d=-9;d<=30;d++)for(const k of [-12,-7,0,7,12])assert.equal(roof(mx+dx*d+ds*k,ms+ds*d+dx*k),54);
  const foot=at(mx-dx*25,ms-ds*25);assert.equal(world.surfaceAt(foot.x,foot.s,0),0);assert.ok(world.freePosition(foot.x,foot.s,8),'room before it');
 }
 for(const b of BRIDGES)for(const [x,s] of [[b.x0,b.s0],[b.x1,b.s0],[b.x1,b.s1],[b.x0,b.s1]])assert.equal(roof(x,s),54);
 // A flood over the tops, 5 m from every edge.
 const memo=new Map(),ok=(a,b)=>{const k=`${a},${b}`;if(!memo.has(k))memo.set(k,[[0,0],[5,0],[-5,0],[0,5],[0,-5]].every(([p,q])=>roof(a*4+p,b*4+q)>=50));return memo.get(k);};
 const queue=[[Math.round((FIRST.x0+FIRST.x1)/8),-255]],seen=new Set([queue[0].join()]);
 while(queue.length){const [a,b]=queue.pop();for(const [p,q] of [[1,0],[-1,0],[0,1],[0,-1]]){const k=`${a+p},${b+q}`;if(!seen.has(k)&&ok(a+p,b+q)){seen.add(k);queue.push([a+p,b+q]);}}}
 for(const [x,s] of [...SPOTS.map(p=>[p.x,p.s]).filter((_,i)=>![3,4].includes(SPOTS[i].lift)),[0,-248],[800,-488],[-1040,-452],[704,-285],[4,-278],[16,-868]])assert.ok(seen.has(`${Math.round(x/4)},${Math.round(s/4)}`),`${x}, ${s}`);
});
test('no enemy starts in a lift, and tanks still find their way past them',()=>{
 for(let seed=1;seed<6;seed++)for(const t of createRun(seed,world).enemyTanks)assert.ok(world.freePosition(t.x,t.s,3),`seed ${seed}`);
});
// From the lift outside to the one down into each place: points on the tops, in the maze's coordinates.
const DOWN={yard:[1,[[776,-488],[790,-400],[788,-335],[756,-321],[708,-321],[706,-285]]],'long room':[3,[[628,540],[620,566]]],'small room':[4,[[-926,856],[-901,862]]]};
for(const place of POCKETS)test(`the ${place.name}: closed all round, but Clu can take the lifts there, take what sleeps there, and drive out in it`,()=>{
 const [first,way]=DOWN[place.name],i=LIFTS.findIndex(r=>r.pocket===place.name),r=LIFTS[i],spots=pocketSpots(world).filter(p=>p.pocket===place.name);
 assert.equal(spots.length,place.spots.length);
 const before=(r,d)=>{const mx=(r.x0+r.x1)/2,ms=(r.s0+r.s1)/2;return {S:[mx,r.s0-d],N:[mx,r.s1+d],E:[r.x1+d,ms],W:[r.x0-d,ms]}[r.mouth];};
 const heading=(r,out)=>{const [x,s]=before(r,0),[x1,s1]=before(r,out?1:-1);return -Math.atan2(x1-x,s1-s)+road.angle;};
 // A flood over the floor from the lift's mouth, 3.5 m from the walls: it ends, and has every spot in it.
 createRun(1982,world);
 const free=(x,s)=>{const p=at(x,s);return world.freePosition(p.x,p.s,3.5);},[fx,fs]=before(r,14),seen=new Set(['0,0']),queue=[[0,0]];
 while(queue.length){const [a,b]=queue.pop();assert.ok(seen.size<4000,'closed');for(const [p,q] of [[1,0],[-1,0],[0,1],[0,-1]]){const k=`${a+p},${b+q}`;if(!seen.has(k)&&free(fx+(a+p)*2,fs+(b+q)*2)){seen.add(k);queue.push([a+p,b+q]);}}}
 for(const p of place.spots)assert.ok(seen.has(`${Math.round((p.x-fx)/2)},${Math.round((p.s-fs)/2)}`),`${p.x}, ${p.s}`);
 // The way there, by the controls alone.
 const start=LIFTS[first],run=alone({...at(...before(start,18)),yaw:heading(start,false)});
 until(run,{throttle:1},run=>run.groundY===54&&run.lifts[first].v===0,30);
 assert.equal(drive(run,way.map(([x,s])=>at(x,s))),null,'over the tops');
 const board=()=>drive(run,[at((r.x0+r.x1)/2,(r.s0+r.s1)/2)],()=>run.lifts[i].riding,5);
 board();until(run,{},run=>run.groundY===0&&run.lifts[i].v===0,20);
 // Cloaked, up to a sleeping super tank, into it, and up again.
 const spot=spots.at(-1),e=createSuperTank(spot,0,world,()=>.5);run.enemyTanks=[e];run.cloakUntil=Infinity;
 const near=Math.hypot(spot.x-run.x,spot.s-run.s)-7;
 if(near>0)assert.equal(drive(run,[{x:run.x+(spot.x-run.x)*near/(near+7),s:run.s+(spot.s-run.s)*near/(near+7)}],undefined,8),null);
 until(run,{},run=>Math.abs(run.speed)<.1,5);
 assert.ok(e.dormant,'not woken');step(run,{takeCraft:true},1/60);assert.ok(run.boss,`in it (${Math.hypot(spot.x-run.x,spot.s-run.s)} m)`);
 assert.equal(drive(run,[at(...before(r,14))],undefined,5),null);board();
 until(run,{},run=>run.groundY===54&&run.lifts[i].v===0,20);assert.ok(!run.fall&&!run.crushed);
});
test('each game has a few power-ups on the walls, elsewhere and of other kinds, each off another lift',()=>{
 const seen=new Set(),kinds=new Set();
 for(let seed=1;seed<=60;seed++){
  const ups=createRun(seed,world).powerUps.filter(p=>p.y);assert.equal(ups.length,TOPS.count,`seed ${seed}`);
  assert.equal(new Set(ups.map(p=>SPOTS[p.spot].lift)).size,TOPS.count);assert.equal(new Set(ups.map(p=>p.kind)).size,4);
  for(const p of ups){seen.add(p.spot);kinds.add(`${p.spot} ${p.kind}`);for(const q of ups)if(p!==q)assert.ok(Math.hypot(p.x-q.x,p.s-q.s)>=TOPS.apartMeters-1e-6);}
 }
 assert.equal(seen.size,SPOTS.length,'all of them in use');assert.ok(kinds.size>60);
 const again=createRun(5,world).powerUps;assert.deepEqual(createRun(5,world).powerUps,again,'the same game again has the same');
});
for(const part of [0,1,2,3])test(`every place on the walls for a power-up can be driven to from its lift (${part+1} of 4)`,()=>{
 SPOTS.forEach((p,i)=>{
  if(i%4!==part)return;
  const run=alone({...at(p.way[1].x,p.way[1].s),groundY:54,raised:true}),next=at(p.way[2].x,p.way[2].s);
  run.yaw=-Math.atan2(next.x-run.x,next.s-run.s);run.powerUps=[{id:0,kind:'radar',...at(p.x,p.s),y:54,spot:i,takenAt:null}];
  assert.equal(drive(run,p.way.slice(2).map(q=>at(q.x,q.s)),undefined,12),null,`place ${i}`);
  assert.equal(run.groundY,54);assert.ok(run.powerUps[0].takenAt!=null,`place ${i} taken`);
 });
});
