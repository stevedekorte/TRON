import test from 'node:test';
import assert from 'node:assert/strict';
import {createRun,step} from '../../src/simulation/run.js';
import {createDormantTank} from '../../src/simulation/ground-tanks.js';
import {CRUSH} from '../../src/simulation/crush.js';
import {createCraft,fly,landing,Surroundings} from '../../src/canyon/flight.js';
import {CRAFT} from '../../src/canyon/generate.js';
import {TankForce} from '../../src/canyon/tanks.js';

const DT=1/60;
/** Clu's Recognizer in flight at 45 m/s, over open ground, with a tank where a stomp would land, `aside` m off. */
function flying(aside=0,ahead=null){
 const run=createRun(1982),e=run.recognizers[0];run.enemyTanks=[];run.recognizers=[e];
 const reach=ahead??90,clear=p=>[0,.25,.5,.75,1,1.25].every(k=>run.world.freePosition(p.x,p.s+reach*k,16));
 const at=run.world.OPEN_CELLS.find(clear)??{x:-3000,s:-3000};
 Object.assign(e,{x:at.x,s:at.s,y:CRUSH.soleHeight+70,yaw:0,fold:0,vx:0,vs:45,vy:0,piloted:true,dormant:false,state:'piloted',pilotSpeed:45,pilotSlide:0,pilotTurn:0,stomp:null,attack:null,memory:null});
 run.pilot={id:e.id,since:0};
 return {run,e,at,add(x,s){const t=createDormantTank({x,s,yaw:0,mazeId:0},0,run.world,Math.random);run.enemyTanks.push(t);return t;}};
}
function stompIn(run,e){
 let slowest=Infinity,n=0;step(run,{throttle:1,fire:true,firePressed:true},DT);
 while(e.stomp&&n++<400){slowest=Math.min(slowest,Math.hypot(e.vx,e.vs));step(run,{throttle:1},DT);}
 return {slowest,seconds:n*DT};
}
test('in Clu\'s game a stomp in flight never stops, and flies on from the ground',()=>{
 const {run,e,at}=flying(),{slowest}=stompIn(run,e);
 assert.ok(slowest>30,`${slowest} m/s`);assert.ok(e.s-at.s>70);assert.equal(e.health>0,true);assert.ok(e.pilotSpeed>30);
});
test('it is drawn onto a tank it would nearly miss, and not to one far off',()=>{
 const free=flying();stompIn(free.run,free.e);const reach=free.e.s-free.at.s;
 for(const [aside,hit] of [[0,true],[11,true],[-11,true],[40,false]]){
  const {run,e,at,add}=flying(),t=add(at.x+aside,at.s+reach-4);const health=e.health;stompIn(run,e);
  assert.equal(t.state==='destroyed',hit,`${aside} m aside`);assert.equal(e.health,health);
 }
});
test('standing still it stomps as before, straight down',()=>{
 const {run,e,at}=flying();Object.assign(e,{pilotSpeed:0,vs:0});step(run,{fire:true,firePressed:true},DT);assert.equal(e.stomp.moving,false);
 for(let i=0;i<400&&e.stomp;i++)step(run,{},DT);assert.ok(Math.hypot(e.x-at.x,e.s-at.s)<.01);
});
test('in the canyon too: it lands where the dot says, crushes the tank there and flies on',()=>{
 for(const aside of [0,10]){
  const open=new Surroundings(1);open.near=()=>[];const e=Object.assign(createCraft(),{speed:45,y:24}),force=new TankForce(1),at=landing(open,e);
  force.tanks.set('t',{id:'t',x:at.x+aside,s:at.s,y:0,yaw:0,run:[{x:at.x+aside,s:at.s-1},{x:at.x+aside,s:at.s+1}],turretYaw:0,pitch:0,speed:0,recoil:0,seen:-99,last:null,cooldown:99,towards:1,weaponSeed:1});
  let slowest=99,landed=null,last=e.y,jump=0;
  for(let i=0;i<200;i++){const was=!!e.stomp;fly(open,e,{throttle:1,stomp:i===0},DT);force.step(open,e,DT);slowest=Math.min(slowest,e.speed);if(!landed&&e.y<=CRAFT.halfHeight+.01)landed={x:e.x,s:e.s};if(!was)jump=Math.max(jump,e.y-last);last=e.y;}
  assert.ok(slowest>30,`${slowest}`);assert.ok(Math.hypot(landed.x-at.x-aside,landed.s-at.s)<3,JSON.stringify({landed,at}));assert.ok(force.crushed.has('t'));assert.equal(e.stomp,null);assert.equal(e.fold,0);assert.equal(e.health,1);assert.ok(jump<.4);
 }
});
