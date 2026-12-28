import test from 'node:test';
import assert from 'node:assert/strict';
import {browserScenario} from '../../src/game/browser-scenario.js';
import {createRun,step} from '../../src/simulation/run.js';
import {LIFTS,fromMouth} from '../../src/levels/high-road.js';
import {OUTING,outingCall,prepareTops} from '../../src/simulation/tank-outings.js';
import {enemyHitPart} from '../../src/simulation/hit-parts.js';
import {damageVehicle} from '../../src/simulation/vehicle-damage.js';
import {canSeeClu} from '../../src/simulation/recognizers.js';
import {attachWorld} from '../../src/levels/scenario.js';
const world=browserScenario({pathname:'/',search:'?layoutSeed=1982'}).world,road=world.features.find(f=>f.kind==='highRoad');
const at=(x,s)=>world.toWorld({x,s},road),EAST=LIFTS[1],eastS=(EAST.s0+EAST.s1)/2;
/** One enemy tank before the eastern lift, about to go up; Clu far off, not to be seen. */
function trip(more={}){
 const run=createRun(5,world),e=run.enemyTanks.find(e=>e.role==='patrol'&&!e.boss&&!e.dormant);
 Object.assign(run,{enemyTanks:[e],recognizers:[],bitNextAt:1e9,nextOuting:1e9,inspection:true,...at(-1500,-1300)});
 Object.assign(e,{...at(EAST.x1+40,eastS),yaw:Math.PI/2,turretHeading:null,speed:0,path:[],nextRoute:0,outing:{lift:1,phase:'approach',since:0},...more});
 return {run,e};
}
function until(run,done,seconds,each){for(let i=0;i<seconds*60&&!done();i++){step(run,{},1/60);run.events=run.events.filter(e=>e.type==='destroyed'||e.type==='enemyShot');each?.();}assert.ok(done(),`not within ${seconds} s: ${JSON.stringify(run.enemyTanks[0]?.outing)}`);}
test('a tank on an outing calls the lift, rides up, drives round on the walls, comes down and patrols on',()=>{
 const {run,e}=trip(),phases=[];let roamed=0,last=null;
 const watch=()=>{
  if(e.outing&&phases.at(-1)!==e.outing.phase)phases.push(e.outing.phase);
  if(e.outing?.phase==='roam'){if(last)roamed+=Math.hypot(e.x-last.x,e.s-last.s);last={x:e.x,s:e.s};assert.equal(e.groundY,54);
   for(let a=0;a<8;a++)assert.equal(world.surfaceAt(e.x+2*Math.cos(a),e.s+2*Math.sin(a),54),54,'clear of the edges');}
  if(e.groundY!=null)assert.ok(Math.abs(e.y-e.groundY-3.8)<.01);
 };
 until(run,()=>!e.outing,240,watch);
 assert.deepEqual(phases,['approach','board','up','off','roam','return','enter','down','leave']);
 assert.ok(roamed>60,`${roamed} m`);assert.equal(e.groundY,null);assert.equal(e.health>0,true);assert.ok(!world.wallAt(e.x,e.s));
 const from={x:e.x,s:e.s};until(run,()=>Math.hypot(e.x-from.x,e.s-from.s)>25,40);assert.ok(!e.outing);
});
test('up there it is hit, seen and struck at its height; destroyed, it breaks up there',()=>{
 const {run,e}=trip();until(run,()=>e.outing.phase==='roam'&&e.speed>1,60);
 assert.ok(enemyHitPart(e,{x:e.x,s:e.s,y:55}));assert.equal(enemyHitPart(e,{x:e.x,s:e.s,y:1}),null);
 damageVehicle(run,e,99,{x:e.x,y:55,s:e.s});assert.equal(run.events.find(q=>q.type==='destroyed').y,54);
 assert.equal(outingCall(run,1),null,'its lift is free');
});
test('seeing Clu ends an approach; up on the walls it stops and fires at him',()=>{
 const {run,e}=trip();step(run,{},1/60);e.memory={x:e.x,s:e.s-50,vx:0,vs:0,seenAt:run.time,source:e.id};step(run,{},1/60);assert.equal(e.outing,null);
 const up=trip();until(up.run,()=>up.e.outing.phase==='roam'&&up.e.outing.way.length>0&&up.e.speed>3,60);
 // Clu up there too, in front of it.
 const {x,s}=up.e,target=[...prepareTops(world)[1].values()].filter(c=>Math.hypot(c.x-x,c.s-s)>25).sort((a,b)=>Math.hypot(a.x-x,a.s-s)-Math.hypot(b.x-x,b.s-s))[0];
 Object.assign(up.run,{x:target.x,s:target.s,groundY:54,raised:true});Object.assign(up.e,{yaw:-Math.atan2(target.x-x,target.s-s),nextSense:0});
 until(up.run,()=>up.run.events.some(q=>q.type==='enemyShot'),20);assert.ok(up.e.speed<.1);assert.ok(up.run.events.find(q=>q.type==='enemyShot').y>54);
});
test('a lift is held for a tank that is getting on or riding, and is otherwise Clu\'s',()=>{
 const {run,e}=trip();until(run,()=>e.outing.phase==='up'&&run.lifts[1].y>10,60);
 // Clu drives up below: it goes on to the top first, then comes for him.
 Object.assign(run,{...at(EAST.x1+60,eastS),yaw:Math.PI/2,cloakUntil:1e9});
 let y=run.lifts[1].y;until(run,()=>run.lifts[1].y===54,10,()=>{assert.ok(run.lifts[1].y>=y);y=run.lifts[1].y;});assert.equal(e.groundY,54);
 until(run,()=>run.lifts[1].y===0,40);assert.ok(e.groundY===54&&!e.fall);
 // While he stays there it can't come down, and doesn't fall into the open shaft.
 until(run,()=>e.outing?.phase==='return',200);for(let i=0;i<60*20;i++){step(run,{},1/60);run.events=[];}
 assert.equal(run.lifts[1].y,0);assert.equal(e.groundY,54);assert.ok(e.health>0);
});
test('outings begin by themselves, seldom, and never for sleeping or super tanks',()=>{
 const run=createRun(2,world);Object.assign(run,{inspection:true,...at(-1500,-1300)});const begun=[];let most=0;const known=new Set();
 for(let i=0;i<60*150;i++){step(run,{},1/60);run.events=[];const out=run.enemyTanks.filter(e=>e.outing);most=Math.max(most,out.length);for(const e of out){assert.ok(!e.boss&&!e.dormant);if(!known.has(e.outing.since)&&e.outing.phase==='approach'){known.add(e.outing.since);begun.push(run.time);}}}
 assert.ok(begun.length>=1&&begun.length<=3,`${begun.length} in 150 s`);assert.ok(begun[0]>=OUTING.firstSeconds);assert.ok(most<=OUTING.most);
 assert.doesNotThrow(()=>structuredClone(run.enemyTanks));
});
test('from the ground, Clu up on the walls is seen only from near',()=>{
 const open={lineOfSight:()=>true,MAZE_LENGTH:world.MAZE_LENGTH,surfaceAt:(x,s,y)=>y,groundAt:()=>0};
 const e=attachWorld({kind:'ground',x:0,s:0,y:3.8,yaw:0,turretYaw:0},open),clu=(s,more)=>attachWorld({x:0,s,time:0,groundY:54,raised:true,...more},open);
 assert.equal(canSeeClu(e,clu(100)),true);assert.equal(canSeeClu(e,clu(300)),false);
 assert.equal(canSeeClu(e,clu(300,{groundY:0,raised:false})),true);assert.equal(canSeeClu(e,clu(300,{craft:1,y:80})),true);
 assert.equal(canSeeClu({...e,kind:undefined,y:80,world:undefined,...attachWorld({},open)},clu(300)),true);
});
