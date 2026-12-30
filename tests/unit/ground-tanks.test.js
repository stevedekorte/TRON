import test from 'node:test';
import assert from 'node:assert/strict';
import {createRun,step,updateWeapons,cannonTarget} from '../../src/simulation/run.js';
import {updateRecognizers,canSeeClu,SENSORS,SURPRISE,RADIO_REPORT,radioSighting} from '../../src/simulation/recognizers.js';
import {aimSpreadMultiplier,AIM_SETTLE} from '../../src/simulation/enemy-fire.js';
import {escortSlot,groundRoute,updateGroundTanks} from '../../src/simulation/ground-tanks.js';
import {WALLS,wallIntersection} from '../../src/levels/maze.js';
import {config} from '../../src/game/config.js';
const dt=1/60;
function encounter(){const r=createRun(1982);Object.assign(r,{x:-5000,s:-5000,yaw:0,speed:0});r.recognizers=[];r.enemyTanks=r.enemyTanks.slice(0,1);Object.assign(r.enemyTanks[0],{x:-5000,s:-4800,yaw:Math.PI,speed:0,vx:0,vs:0,nextSense:0});return r;}
test('two escorts keep pace beneath the moving carrier',()=>{const r=createRun();r.recognizers=[];for(let i=0;i<1200;i++)step(r,{},dt);assert.equal(r.enemyTanks.length,14);for(const e of r.enemyTanks.filter(e=>e.role==='escort')){const goal=escortSlot(e.index,r.time);assert.ok(Math.hypot(e.x-goal.x,e.s-goal.s)<45);assert.equal(e.memory,null);}});
test('ground sight obeys range, facing and wall occlusion',()=>{const r=encounter(),e=r.enemyTanks[0];assert.ok(canSeeClu(e,r));assert.equal(canSeeClu({...e,yaw:0},r),false);assert.equal(canSeeClu({...e,s:r.s+SENSORS.range+1},r),false);const w=WALLS[0],a=w.points[0],b=w.points[1],mx=(a.x+b.x)/2,ms=(a.s+b.s)/2,dx=b.x-a.x,ds=b.s-a.s,len=Math.hypot(dx,ds);const p={x:mx-ds/len*25,s:ms+dx/len*25},q={x:mx+ds/len*25,s:ms-dx/len*25};assert.equal(canSeeClu({...e,...p,yaw:-Math.atan2(q.x-p.x,q.s-p.s)},q),false);});
test('tank/aircraft radio works in both directions, preserves age and respects range',()=>{for(const senderGround of [true,false]){const r=createRun();r.recognizers=r.recognizers.slice(0,1);r.enemyTanks=r.enemyTanks.slice(0,2);const ground=r.enemyTanks[0],air=r.recognizers[0],far=r.enemyTanks[1];Object.assign(ground,{x:-5000,s:-5000,nextSense:Infinity});Object.assign(air,{x:-5000,s:-4900,nextSense:Infinity,nextAttack:Infinity});Object.assign(far,{x:-5000-SENSORS.radioRange-100,s:-5000,nextSense:Infinity});const sender=senderGround?ground:air,receiver=senderGround?air:ground;sender.memory={x:-4900,s:-4900,vx:2,vs:0,seenAt:1,source:sender.id};r.time=2;updateRecognizers(r,dt);assert.equal(receiver.memory,null);r.time=2.5;updateRecognizers(r,dt);assert.equal(receiver.memory.seenAt,1);assert.equal(receiver.memory.source,sender.id);assert.equal(far.memory,null);}});
test('turret acquires and enemy rounds destroy Clu; observers retire the target',()=>{const r=encounter();for(let i=0;i<2400&&!r.crushed;i++)step(r,{},dt);assert.ok(r.events.some(e=>e.type==='enemyShot'));assert.ok(r.crushed);assert.ok(r.events.some(e=>e.subject==='tank'));for(let i=0;i<30;i++)step(r,{},dt);assert.ok(r.enemyTanks[0].targetGone);});
test('Clu can aim at and destroy a ground tank',()=>{const r=encounter();r.enemyTanks[0].s=-4900;assert.ok(cannonTarget(r).lock);for(let i=0;i<180;i++)updateWeapons(r,{fire:true},dt);assert.equal(r.enemyTanks[0].state,'destroyed');assert.ok(r.events.some(e=>e.subject==='enemyTank'));});
test('hidden live Clu positions cannot steer ground pursuit',()=>{const a=encounter();a.enemyTanks[0].nextSense=Infinity;a.enemyTanks[0].memory={x:-5000,s:-5000,vx:10,vs:0,seenAt:0,source:100};const b=structuredClone(a);b.x=-7000;b.s=-7000;for(let i=0;i<120;i++){step(a,{},dt);step(b,{},dt);}assert.deepEqual(a.enemyTanks,b.enemyTanks);assert.equal(a.projectiles.length,0);});
test('ground routes have swept clearance around a slab',()=>{const start={x:148.15,s:-393.68},goal={x:311.65,s:-393.68};assert.notEqual(wallIntersection({...start,y:2},{...goal,y:2},4),null);const path=groundRoute(start,goal);assert.ok(path.length>1);let p=start;for(const q of path){assert.equal(wallIntersection({...p,y:2},{...q,y:2},4),null);p=q;}});
test('ground support forms lanes and replaces a destroyed leader',()=>{const r=encounter(),template=r.enemyTanks[0];r.enemyTanks=[-40,0,40].map((offset,i)=>({...structuredClone(template),id:100+i,index:i,x:-5000+offset,s:-4800,canSee:true,nextSense:Infinity,memory:{x:-5000,s:-5000,vx:0,vs:0,seenAt:0,source:100},path:[]}));step(r,{},dt);assert.equal(r.enemyTanks[0].leader,101);assert.equal(r.enemyTanks[2].leader,101);assert.notEqual(r.enemyTanks[0].goal.x,r.enemyTanks[2].goal.x);r.enemyTanks[1].state='destroyed';step(r,{},dt);assert.notEqual(r.enemyTanks[0].leader,101);assert.notEqual(r.enemyTanks[2].leader,101);});

test('enemy pursuit reaches Clu normal top speed and never inherits turbo',()=>{
 const r=encounter(),e=r.enemyTanks[0];
 e.memory={x:e.x,s:e.s-2000,vx:0,vs:0,seenAt:0,source:e.id};
 const move=(tank,dx,ds)=>{tank.x+=dx;tank.s+=ds;};
 const pose=tank=>({...tank,y:3,yaw:tank.yaw+tank.turretYaw});
 for(const turboRemaining of [0,10]){
  r.turboRemaining=turboRemaining;
  for(let i=0;i<240;i++){
   updateGroundTanks(r,dt,move,pose);
   assert.ok(e.speed<=config.maxSpeed);
  }
  assert.equal(e.speed,config.maxSpeed);
 }
});

test('three maze tanks patrol clear routes independently of the two carrier escorts',()=>{
 const r=createRun();r.recognizers=[];r.x=-9000;r.s=-9000;
 const patrols=r.enemyTanks.filter(e=>e.role==='patrol');assert.equal(patrols.length,12);
 const positions=patrols.map(e=>({x:e.x,s:e.s}));
 for(let i=0;i<900;i++)step(r,{},dt);
 for(const [i,e] of patrols.entries()){
  assert.equal(e.state,'patrol');assert.equal(e.memory,null);assert.ok(e.patrolGoal);
  assert.ok(Math.hypot(e.x-positions[i].x,e.s-positions[i].s)>5);
  assert.equal(wallIntersection({...e,y:2},{...e,y:2},3.5),null);
 }
});

test('maze patrol detects Clu right behind its hull, holds its turret while surprised, then fires',()=>{
 const r=createRun();Object.assign(r,{x:-5000,s:-5000,speed:0,health:100});r.recognizers=[];
 const e=r.enemyTanks.find(e=>e.role==='patrol');r.enemyTanks=[e];
 Object.assign(e,{x:r.x,s:r.s+SENSORS.groundNearRange-2,yaw:0,speed:0,vx:0,vs:0});
 let seenAt=null,heading=null;
 for(let i=0;i<360;i++){
  step(r,{},dt);
  if(e.canSee&&seenAt===null){seenAt=r.time;heading=e.turretHeading;}
  if(seenAt!==null&&r.time<e.surprisedUntil){assert.equal(e.turretHeading,heading);assert.ok(!r.events.some(e=>e.type==='enemyShot'));}
 }
 assert.ok(seenAt!==null);assert.ok(e.surprisedUntil-seenAt>=SURPRISE.behindSeconds-1e-9);
 assert.equal(e.canSee,true);assert.equal(e.state,'pursue');assert.ok(r.events.some(e=>e.type==='enemyShot'));
});
test('a still Clu 20 m behind a maze patrol is neither seen nor heard',()=>{
 const r=createRun();Object.assign(r,{x:-5000,s:-5000,speed:0,health:100});r.recognizers=[];
 const e=r.enemyTanks.find(e=>e.role==='patrol');r.enemyTanks=[e];
 Object.assign(e,{x:r.x,s:r.s+20,yaw:0,speed:0,vx:0,vs:0,turretYaw:0});
 for(let i=0;i<120;i++){step(r,{},dt);e.patrolGoal={x:e.x,s:e.s};}
 assert.equal(e.canSee,false);assert.equal(e.memory,null);
 assert.ok(!(e.hearing||[]).some(h=>h.affiliation!=='friendly'));
});
test('radio reports blur the position and drop the velocity',()=>{
 const r=createRun(),receiver=r.enemyTanks[0];
 const sighting={x:receiver.x,s:receiver.s,vx:30,vs:0,seenAt:1,source:999};
 const report=radioSighting(receiver,sighting);
 assert.equal(report.vx,0);assert.equal(report.vs,0);assert.equal(report.secondhand,true);
 assert.ok(Math.hypot(report.x-sighting.x,report.s-sighting.s)<=RADIO_REPORT.uncertaintyMeters+1e-9);
 assert.deepEqual(radioSighting(receiver,sighting),report);
});
test('first shots scatter wider and settle to normal spread',()=>{
 assert.equal(aimSpreadMultiplier(0),AIM_SETTLE.initialSpreadMultiplier);
 assert.equal(aimSpreadMultiplier(AIM_SETTLE.settleSeconds),1);
 assert.ok(aimSpreadMultiplier(1)>aimSpreadMultiplier(2));
});
test('a single turret hit destroys a maze patrol without reporting the hidden attacker',()=>{
 const r=encounter(),e=r.enemyTanks[0];e.yaw=0;
 r.projectiles=[{x:e.x,s:e.s,y:2,vx:0,vs:0,vy:0,life:1}];updateWeapons(r,{},dt);
 assert.equal(e.health,0);assert.equal(e.state,'destroyed');assert.equal(e.memory,null);assert.equal(r.radio.length,0);
});

test('idle enemy turrets hold world direction while their hulls turn, within their motor limit',()=>{
 const r=encounter(),e=r.enemyTanks[0];Object.assign(e,escortSlot(e.index,0));e.yaw=0;e.turretYaw=.7;e.memory=null;e.nextSense=Infinity;
 const move=(tank,dx,ds)=>{tank.x+=dx;tank.s+=ds;};const pose=tank=>({...tank,y:3,yaw:tank.yaw+tank.turretYaw});
 for(let i=0;i<240;i++){
  const before=e.turretYaw;r.time+=dt;updateGroundTanks(r,dt,move,pose);
  const delta=Math.atan2(Math.sin(e.turretYaw-before),Math.cos(e.turretYaw-before));assert.ok(Math.abs(delta)<=1.3*dt+1e-9);
  assert.ok(Math.abs(Math.atan2(Math.sin(e.yaw+e.turretYaw-.7),Math.cos(e.yaw+e.turretYaw-.7)))<1e-8);
 }
 assert.ok(Math.abs(e.yaw)>.2);
});

 test('patrol seeds vary between games and reproduce when explicitly supplied',()=>{
  const a=createRun(123),b=createRun(456),again=createRun(123);
  assert.deepEqual(a,again);
  for(const key of ['recognizers','enemyTanks']){
   const patrols=r=>r[key].filter(e=>e.role==='patrol');
   assert.notDeepEqual(patrols(a).map(e=>[e.x,e.s]),patrols(b).map(e=>[e.x,e.s]));
   assert.deepEqual(a[key].filter(e=>e.role!=='patrol').map(e=>[e.x,e.s]),b[key].filter(e=>e.role!=='patrol').map(e=>[e.x,e.s]));
  }
  assert.notEqual(createRun().seed,createRun().seed);
 });
 test('air escorts follow the carrier and resume escort after stale contact expires',()=>{
  const r=createRun(123);r.x=-20000;r.s=-20000;r.enemyTanks=[];
  r.recognizers=r.recognizers.filter(e=>e.role==='escort');assert.equal(r.recognizers.length,2);
  for(let i=0;i<1200;i++)step(r,{},dt);
  for(const e of r.recognizers){assert.equal(e.state,'escort');assert.equal(e.memory,null);assert.ok(Math.hypot(e.x-e.goal.x,e.s-e.goal.s)<65);}
  const e=r.recognizers[0];e.memory={x:e.x+200,s:e.s+200,vx:0,vs:0,seenAt:r.time,source:e.id};e.goal=null;step(r,{},dt);assert.notEqual(e.state,'escort');
  e.memory.seenAt=r.time-40;step(r,{},dt);assert.equal(e.state,'escort');
 });

test('one hit destroys an enemy tank through either track or its hull',()=>{
 for(const x of [-3,0,3]){
  const r=encounter(),e=r.enemyTanks[0];e.yaw=0;
  r.projectiles=[{x:e.x+x,s:e.s,y:1,vx:0,vs:0,vy:0,life:1}];updateWeapons(r,{},dt);
  assert.equal(e.health,0);assert.equal(e.state,'destroyed');assert.equal(r.kills,1);
 }
});

test('enemy fire is slower, varied and reproducible, with bounded aim spread',async()=>{
 const {enemyShot,ENEMY_FIRE}=await import('../../src/simulation/enemy-fire.js');
 const enemy={id:100,weaponSeed:123},copy={...enemy},pose={x:0,y:3,s:0},target={x:0,y:3,s:200};
 const shots=Array.from({length:100},()=>enemyShot(enemy,pose,target));
 assert.deepEqual(shots,Array.from({length:100},()=>enemyShot(copy,pose,target)));
 assert.ok(new Set(shots.map(s=>s.vx)).size>90);
 for(const shot of shots){
  assert.ok(shot.cooldown>=3.4&&shot.cooldown<=4.2);
  assert.ok(Math.abs(Math.hypot(shot.vx,shot.vs,shot.vy)-165)<1e-8);
  assert.ok(Math.abs(Math.atan2(shot.vx,shot.vs))<=ENEMY_FIRE.yawSpread);
  assert.equal(shot.vy,0,'level enemy aim must never scatter vertically');
  assert.ok(Math.abs(Math.atan2(shot.vy,Math.hypot(shot.vx,shot.vs)))<=ENEMY_FIRE.pitchSpread);
 }
});

test('live enemy firing obeys the slower cooldown between shots',()=>{
 const r=encounter();r.health=100;const times=[];let count=0;
 for(let i=0;i<1200;i++){
  step(r,{},dt);const next=r.events.filter(e=>e.type==='enemyShot').length;
  if(next>count){times.push(r.time);count=next;}
 }
 assert.ok(times.length>=3&&times.length<=6);
 for(let i=1;i<times.length;i++)assert.ok(times[i]-times[i-1]>=3.4-dt-1e-8);
});

test('blueprint patrols spawn in corridors connected to the exterior',async()=>{
 const {createScenario}=await import('../../src/levels/scenario.js');
 const {GROUND_NAVIGATION}=await import('../../src/simulation/ground-tanks.js');
 const {world}=createScenario({layout:'blueprint',layoutSeed:1982});
 const r=createRun(1982,world);
 for(const e of r.enemyTanks.filter(e=>e.role==='patrol')){
  const b=world.MAZE_INSTANCES[e.mazeId].bounds;
  const goal={x:b.minX-GROUND_NAVIGATION.exitMarginMeters,s:b.minS-GROUND_NAVIGATION.exitMarginMeters};
  const path=groundRoute(e,goal,{longRange:true,cellMeters:8,maxIterations:12000,detourMeters:world.MAZE_LENGTH*3});
  assert.ok(path.length,`tank ${e.id} has an exit`);
  let before=e;for(const p of path){assert.equal(world.wallIntersection({...before,y:2},{...p,y:2},config.tankRadius+.5),null);before=p;}
 }
});
test('maze tanks follow a Recognizer radio contact without seeing hidden Clu',async()=>{
 const {createScenario}=await import('../../src/levels/scenario.js');
 const {GameSession}=await import('../../src/simulation/game-session.js');
 const {world}=createScenario({layout:'blueprint',layoutSeed:1982});
 for(const aiMode of ['classic','local','jev']){
  const session=new GameSession({world,settings:{vehicle:{aiMode}}}),r=session.run;
  try{
   const target=world.OPEN_CELLS.find(p=>p.mazeId===0),sender=r.recognizers[0];
   Object.assign(r,{x:-30000,s:-30000,recognizers:[sender],enemyTanks:r.enemyTanks.filter(e=>e.mazeId===0).slice(0,1),dataBeams:[]});
   Object.assign(sender,{...target,y:100,nextSense:Infinity,nextAttack:Infinity,stompDisabled:true,canSee:true,memory:{x:target.x,s:target.s,vx:0,vs:0,seenAt:0,source:sender.id}});
   // The observed target may be distant; transmit from inside the newly
   // reduced radio radius of the receiving patrols.
   sender.x=r.enemyTanks.reduce((sum,e)=>sum+e.x,0)/r.enemyTanks.length;
   sender.s=r.enemyTanks.reduce((sum,e)=>sum+e.s,0)/r.enemyTanks.length;
   const starts=r.enemyTanks.map(e=>({x:e.x,s:e.s}));
   for(const e of r.enemyTanks){e.nextSense=Infinity;assert.equal(e.memory,null);}
   for(let i=0;i<900;i++)session.advance({},dt);
   for(const [i,e] of r.enemyTanks.entries()){
    assert.equal(e.memory?.source,sender.id);assert.equal(e.memory.seenAt,0);assert.equal(e.canSee,false);
    assert.ok(Math.hypot(e.x-starts[i].x,e.s-starts[i].s)>10,`${aiMode}: tank ${e.id} follows radio contact`);
    assert.ok(e.path.length,`${aiMode}: tank ${e.id} retains route`);
   }
  }finally{session.dispose();}
 }
});
test('an unreachable contact permits bounded partial progress without crossing a wall',async()=>{
 const {createScenario}=await import('../../src/levels/scenario.js');
 const {world}=createScenario({layout:'blueprint',layoutSeed:1982});
 const start={x:264.73333333333335,s:-41.799999999999955},goal=world.OPEN_CELLS.find(p=>p.mazeId===0);
 assert.equal(groundRoute(start,goal,{world}).length,0);
 const path=groundRoute(start,goal,{world,cellMeters:8,maxIterations:12000,detourMeters:4000,allowPartial:true});
 assert.ok(path.length);
 assert.ok(Math.hypot(path.at(-1).x-goal.x,path.at(-1).s-goal.s)<Math.hypot(start.x-goal.x,start.s-goal.s)-12);
 let before=start;for(const p of path){assert.equal(world.wallIntersection({...before,y:2},{...p,y:2},config.tankRadius+.5),null);before=p;}
});

test('a crew misjudges how far to lead a moving target, anew with each shot, but not one that stands still',async()=>{
 const {misjudged,MISJUDGE}=await import('../../src/simulation/enemy-fire.js'),{fireTank}=await import('../../src/simulation/tank-gunner.js');
 const e={id:1,weaponSeed:9,x:0,s:0,yaw:0,turretYaw:0,cooldown:0},target={x:0,s:100,y:3},aim={x:20,s:100,y:3,time:.6},seen=new Set();
 for(let i=0;i<200;i++){
  const p=misjudged(e,target,aim);assert.deepEqual(misjudged(e,target,aim),p,'the same until it has fired');
  assert.ok(Math.abs(p.x-20)<=20*MISJUDGE.lead+1e-9);assert.equal(p.s,100);seen.add(p.x>20);
  assert.deepEqual(misjudged(e,target,{...target}),target);
  const pose={x:0,s:0,y:3,yaw:-Math.atan2(p.x,p.s)};e.cooldown=0;
  assert.equal(fireTank(e,{pose,muzzles:[pose],aim:p,trackedSeconds:9,clear:()=>true}).length,1);
 }
 assert.equal(seen.size,2,'too much and too little');
});
