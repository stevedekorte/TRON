import test from 'node:test';
import assert from 'node:assert/strict';
import {createScenario} from '../../src/levels/scenario.js';
import {createRun,step} from '../../src/simulation/run.js';
import {CRUSH} from '../../src/simulation/crush.js';
import {PILOT,pilotedRecognizer} from '../../src/simulation/recognizer-pilot.js';

const cluWorld=()=>createScenario({layout:'blueprint',layoutSeed:7,siteCount:4,centralLabyrinth:true}).world;
// A run with a parked Recognizer, everything else out of the way.
function parkedRun(){
 const world=cluWorld();
 for(let seed=1;seed<60;seed++){
  const run=createRun(seed,world),parked=run.recognizers.filter(e=>e.dormant);
  if(!parked.length)continue;
  run.recognizers=parked.slice(0,1);run.enemyTanks=[];run.powerUps=[];
  return {run,e:run.recognizers[0]};
 }
 throw new Error('no parked Recognizer in 60 seeds');
}
// Put Clu's tank a few metres in front of the Recognizer, facing it.
function faceIt(run,e,distance){
 const ahead={x:-Math.sin(e.yaw),s:Math.cos(e.yaw)};   // the Recognizer faces out of its dead end
 Object.assign(run,{x:e.x+ahead.x*distance,s:e.s+ahead.s*distance,yaw:e.yaw+Math.PI,speed:0,turretYaw:0,turretHeading:null});
}
const steps=(run,input,seconds)=>{for(let i=0;i<Math.round(seconds*60);i++)step(run,input,1/60);};

test('parked Recognizers rest folded on the ground at wide dead ends, and stay put',()=>{
 const world=cluWorld();let total=0;
 for(const seed of [1,2,3,4,5]){
  const run=createRun(seed,world),parked=run.recognizers.filter(e=>e.dormant);
  total+=parked.length;
  for(const e of parked){assert.equal(e.fold,1);assert.ok(Math.abs(e.y-CRUSH.soleHeight)<1e-9);assert.ok(e.deadEnd!=null);}
 }
 assert.ok(total>0,'some games have them');
 const {run,e}=parkedRun(),before={x:e.x,s:e.s,y:e.y};
 Object.assign(run,{x:e.x+400,s:e.s+400});
 steps(run,{},3);
 assert.deepEqual({x:e.x,s:e.s,y:e.y},before);assert.ok(e.dormant);
});

test('a shot wakes a parked Recognizer: it rises folded and unfolds above the walls',()=>{
 const {run,e}=parkedRun();
 Object.assign(run,{x:e.x+400,s:e.s+400});
 e.health=2;
 steps(run,{},6);
 assert.equal(e.dormant,false);
 assert.ok(e.y>run.world.WALL_HEIGHT,`risen to ${e.y}`);
});

test('its folded legs are solid; uncloaked, Clu wakes it; cloaked, he takes it over by touching them',async()=>{
 const {moveTank}=await import('../../src/simulation/run.js');
 let {run,e}=parkedRun();
 faceIt(run,e,12);
 const forward={x:-Math.sin(run.yaw),s:Math.cos(run.yaw)};
 moveTank(run,forward.x*10,forward.s*10);
 assert.ok(Math.hypot(run.x-e.x,run.s-e.s)>=3.5+PILOT.columnRadius-.01,'blocked by the legs');
 faceIt(run,e,14);
 steps(run,{throttle:1},2);
 assert.equal(run.pilot,undefined,'not cloaked: no takeover');
 assert.equal(e.dormant,false,'it saw Clu and woke');
 ({run,e}=parkedRun());
 faceIt(run,e,14);run.cloakUntil=Infinity;
 steps(run,{throttle:1},2);
 assert.equal(pilotedRecognizer(run),e);
 assert.ok(e.piloted&&!e.dormant);
});

test('Clu flies it, climbs, stomps an enemy tank and goes back to his tank',async()=>{
 const {run,e}=parkedRun();
 faceIt(run,e,7);run.cloakUntil=Infinity;
 steps(run,{},.1);
 assert.ok(run.pilot);
 const tank={x:run.x,s:run.s};
 // Climb above the walls, fly forward.
 steps(run,{lift:1},5);
 assert.ok(e.y-CRUSH.soleHeight>run.world.WALL_HEIGHT,`above the walls: ${e.y}`);
 assert.ok(e.fold<.01,'legs open above the walls');
 const start={x:e.x,s:e.s};
 steps(run,{throttle:1},3);
 assert.ok(Math.hypot(e.x-start.x,e.s-start.s)>40,'flies');
 assert.deepEqual({x:run.x,s:run.s},tank,'the tank waits');
 // An enemy tank on open ground under it: stomp.
 const {createDormantTank}=await import('../../src/simulation/ground-tanks.js');
 const below=run.world.OPEN_CELLS.find(p=>Math.hypot(p.x-e.x,p.s-e.s)<400&&run.world.freePosition(p.x,p.s,16));
 Object.assign(e,{x:below.x,s:below.s,vx:0,vs:0,pilotSpeed:0});
 const enemy=createDormantTank({x:below.x+2,s:below.s,yaw:0,mazeId:0},0,run.world,Math.random);
 run.enemyTanks=[enemy];
 steps(run,{fire:true},.1);steps(run,{},3);
 assert.equal(enemy.state,'destroyed');
 assert.ok(run.events.length>=0);
 // Leave: back in the tank; the Recognizer stays, parked.
 steps(run,{leaveCraft:true},.1);
 assert.equal(run.pilot,null);
 assert.ok(e.dormant&&!e.piloted);
 assert.deepEqual({x:run.x,s:run.s},tank);
});

test('a sleeping Recognizer approached uncloaked wakes, hunts Clu and stomps',()=>{
 const {run,e}=parkedRun();
 faceIt(run,e,20);
 const events=[];
 for(let i=0;i<60*40&&!run.crushed;i++){step(run,{},1/60);events.push(...run.events.splice(0));}
 assert.ok(events.some(v=>v.type==='recognizerWake'));
 assert.equal(e.dormant,false);
 assert.ok(run.crushed||e.attack||e.memory,'it goes after Clu');
 assert.equal(run.killedBy,e.id,'its stomp lands on a Clu who stays put');
});

test('leaving a Recognizer beside the tank does not take it straight back',()=>{
 const {run,e}=parkedRun();
 faceIt(run,e,7);run.cloakUntil=Infinity;
 steps(run,{},.1);assert.ok(run.pilot);
 steps(run,{leaveCraft:true},.1);steps(run,{},1);
 assert.equal(run.pilot,null);
 faceIt(run,e,14);steps(run,{},.1);faceIt(run,e,7);steps(run,{},.1);
 assert.ok(run.pilot,'driving away and back takes it again');
});

test('J and L strafe the stolen Recognizer: it neither turns nor leans, still or at speed',()=>{
 const flown=(input,speed)=>{
  const {run,e}=parkedRun();faceIt(run,e,5);run.cloakUntil=1e9;steps(run,{},.1);assert.equal(pilotedRecognizer(run),e);
  Object.assign(e,{y:120,fold:0,pilotSpeed:speed});const from={x:e.x,s:e.s,yaw:e.yaw};steps(run,input,1.5);
  const dx=e.x-from.x,ds=e.s-from.s;assert.ok(Math.abs(e.yaw-from.yaw)<1e-9);
  return {e,ahead:-Math.sin(e.yaw)*dx+Math.cos(e.yaw)*ds,right:Math.cos(e.yaw)*dx+Math.sin(e.yaw)*ds};
 };
 const right=flown({strafe:1},0),left=flown({strafe:-1},0),fast=flown({strafe:1,throttle:1},45);
 assert.ok(right.right>12&&Math.abs(right.ahead)<1e-6);assert.ok(Math.abs(left.right+right.right)<1e-6);assert.ok(Math.abs(right.e.roll)<1e-9);
 assert.ok(fast.right>12&&fast.ahead>60);assert.ok(Math.abs(fast.e.roll)<1e-9);
 assert.ok(Math.abs(Math.hypot(right.e.vx,right.e.vs)-right.e.pilotSlide)<1e-9);
});
