import test from 'node:test';
import assert from 'node:assert/strict';
import {createScenario} from '../../src/levels/scenario.js';
import {createRun,step} from '../../src/simulation/run.js';
import {CRUSH} from '../../src/simulation/crush.js';
import {groundAt} from '../../src/levels/ground.js';
import {aircraftPoseClear} from '../../src/simulation/maneuver-geometry.js';
import {TACTICAL} from '../../src/game/tactical.js';
import {radarActive} from '../../src/simulation/dead-ends.js';
import {tankOffer} from '../../src/simulation/tank-takeover.js';

const {world}=createScenario({layout:'blueprint',centralLabyrinth:true,outerMazes:false});
const steps=(run,input,seconds)=>{for(let i=0;i<Math.round(seconds*60);i++)step(run,input,1/60);};
// Clu, uncloaked, flying a Recognizer `height` above the ground in front of a sleeping tank.
function scene({boss=false,height=0,seed=1982}={}){
 const run=createRun(seed,world),e=run.enemyTanks.find(t=>t.dormant&&!!t.boss===boss);
 const craft=run.recognizers[0];
 let spot=null;
 // Broadside to the corridor: its wide hull seldom fits between the walls the other way.
 for(let d=9;d<=18&&!spot;d++)for(const across of [0,-2,2,-4,4]){
  const c=Math.cos(e.yaw),n=Math.sin(e.yaw),p={x:e.x-n*d+c*across,s:e.s+c*d+n*across,yaw:e.yaw+Math.PI/2,fold:1};p.y=CRUSH.soleHeight+groundAt(world,p.x,p.s);
  if(aircraftPoseClear(p,null,TACTICAL.clearance,world))spot??=p;
 }
 assert.ok(spot,'room to land');
 Object.assign(craft,spot,{y:spot.y+height,piloted:true,dormant:false,state:'piloted',pilotSpeed:0,stomp:null,vx:0,vs:0,vy:0,attack:null,memory:null});
 run.recognizers=[craft];run.enemyTanks=[e];run.powerUps=[];
 Object.assign(run,{time:100,cloakUntil:0,pilot:{id:craft.id,since:0}});
 return {run,e,craft};
}

test('landed beside a sleeping tank, Clu takes it over with Enter, without a cloak',()=>{
 const {run,e,craft}=scene({height:12}),old={x:run.x,s:run.s};
 assert.deepEqual(tankOffer(run),{tank:e,ready:false},'still in the air');
 step(run,{takeCraft:true},1/60);assert.ok(run.pilot,'not from the air');
 steps(run,{lift:-1},2);
 assert.equal(e.health,3);assert.ok(e.dormant,'landing leaves it asleep');assert.deepEqual(tankOffer(run),{tank:e,ready:true});
 step(run,{takeCraft:true},1/60);
 assert.equal(run.pilot,null);assert.ok(!run.boss);assert.equal(run.takenTankId,e.id);assert.equal(run.enemyTanks.length,0);
 assert.ok(Math.hypot(run.x-e.x,run.s-e.s)<.5);assert.equal(run.health,3);
 assert.equal(run.leftTank.x,old.x);assert.equal(craft.piloted,false);assert.equal(craft.state==='destroyed',false);
});

test('a sleeping super tank too; power-ups stay with the old tank',()=>{
 const {run}=scene({boss:true});Object.assign(run,{maxHealth:5,health:1,maxExtraShots:8,radarUntil:1e9,cloakUntil:Infinity});
 step(run,{takeCraft:true},1/60);
 assert.ok(run.boss);assert.equal(run.maxHealth,12);assert.equal(run.health,12);
 assert.equal(run.maxExtraShots,4);assert.equal(run.radarUntil,0);assert.equal(run.cloakUntil,0);
});

test('from the super tank into an ordinary one gives up its armour and second cannon',()=>{
 const {run}=scene();Object.assign(run,{boss:true,takenTankId:140,superTankHealth:9,maxHealth:13,health:13});
 step(run,{takeCraft:true},1/60);
 assert.equal(run.boss,false);assert.equal(run.maxHealth,3);assert.equal(run.health,3);assert.equal(run.leftTank.id,140);
});

test('a Recognizer takes the power-ups it touches, for itself only',()=>{
 const {run,craft}=scene({height:20}),at={x:craft.x+5,s:craft.s},give=(kind,p=at)=>{run.powerUps=[{id:0,kind,...p,takenAt:null}];step(run,{},1/60);return run.powerUps[0].takenAt!=null;};
 run.enemyTanks=[];
 assert.equal(give('repair'),false,'too high');
 steps(run,{lift:-1},2);
 assert.equal(craft.health,4);assert.equal(run.maxHealth,3,"the tank's stays with the tank");assert.equal(run.health,3);
 assert.equal(give('radar',{x:run.x,s:run.s}),false,'the parked tank picks up nothing');
 assert.equal(radarActive(run),false);assert.ok(give('radar'));assert.ok(radarActive(run));assert.equal(run.radarUntil,0);
 assert.ok(give('cloak'));assert.equal(craft.cloakUntil,Infinity);assert.equal(run.cloakUntil,0,'the craft\'s, not the tank\'s');
 const cycle=()=>{step(run,{fire:true,firePressed:true},1/60);let n=0;while(craft.stomp&&n<600){step(run,{},1/60);n++;}return n;};
 const normal=cycle();assert.ok(give('rapidFire'));assert.equal(run.maxExtraShots,4);
 assert.ok(cycle()<normal*.9,'quicker stomp');
 step(run,{leaveCraft:true},1/60);step(run,{},1/60);
 assert.equal(run.pilot,null);assert.equal(craft.health,4);assert.equal(craft.repairs,1);assert.equal(radarActive(run),false);
});

test('a Recognizer left beside the new tank sleeps until Clu has gone and comes back uncloaked, or it is hit',()=>{
 const {run,craft}=scene();craft.health=2;
 step(run,{takeCraft:true},1/60);steps(run,{},2);
 assert.ok(craft.dormant,'even damaged');
 const near={x:run.x,s:run.s};Object.assign(run,{x:run.x+400,s:run.s+400});steps(run,{},.2);
 Object.assign(run,near);steps(run,{},1);assert.equal(craft.dormant,false);
 const other=scene();step(other.run,{takeCraft:true},1/60);other.craft.health-=1;steps(other.run,{},.1);assert.equal(other.craft.dormant,false);
});

test('not while it is awake, moving or stomping',()=>{
 for(const change of [({e})=>{e.dormant=false;},({craft})=>{craft.pilotSpeed=10;},({craft})=>{craft.stomp={phase:'hold',started:100};}]){
  const s=scene();change(s);assert.ok(!tankOffer(s.run)?.ready);
 }
});

test('cloaked, he can drive out past the Recognizer, or take it again',()=>{
 const {run,e,craft}=scene();
 step(run,{takeCraft:true},1/60);run.cloakUntil=Infinity;assert.equal(run.takenTankId,e.id);
 steps(run,{throttle:1},4);
 assert.ok(run.pilot||Math.hypot(run.x-craft.x,run.s-craft.s)>15);assert.ok(run.health>0);
});
