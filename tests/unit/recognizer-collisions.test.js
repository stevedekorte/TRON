import test from 'node:test';
import assert from 'node:assert/strict';
import {RECOGNIZER_FLIGHT} from '../../src/simulation/recognizer-dynamics.js';
import {createScenario} from '../../src/levels/scenario.js';
import {createRun,step,boostTank} from '../../src/simulation/run.js';
import {CRUSH} from '../../src/simulation/crush.js';
import {PILOT} from '../../src/simulation/recognizer-pilot.js';
import {createDormantTank} from '../../src/simulation/ground-tanks.js';
import {TURBO} from '../../src/game/config.js';

const {world}=createScenario({layout:'blueprint',layoutSeed:7,siteCount:4,centralLabyrinth:true});
// Clu flying a Recognizer over open ground, his tank far away, nothing else about.
function flying(pose={}){
 const run=createRun(1,world),e=run.recognizers.find(r=>r.role==='patrol'&&!r.dormant);
 run.recognizers=[e];run.enemyTanks=[];run.powerUps=[];
 const open=world.OPEN_CELLS.find(p=>world.freePosition(p.x,p.s,30)&&Math.hypot(p.x-run.mcpShield.x,p.s-run.mcpShield.s)>200);
 Object.assign(e,{x:open.x,s:open.s,y:120,yaw:0,fold:0,vx:0,vs:0,vy:0,piloted:true,state:'piloted',pilotSpeed:0,stomp:null,memory:null,...pose});
 run.pilot={id:e.id,since:0};
 return {run,e};
}
function run60(run,input,seconds,until=()=>false){for(let i=0;i<seconds*60&&!until();i++)step(run,input,1/60);}
const other=(run,e,pose)=>{const o=createRun(2,world).recognizers.find(r=>r.role==='patrol'&&!r.dormant);Object.assign(o,{id:777,x:e.x,s:e.s,y:e.y,yaw:0,vx:0,vs:0,vy:0,...pose});run.recognizers.push(o);return o;};

test('turbo: faster than the normal top speed from the tank\'s reserve, then eases back',()=>{
 const {run,e}=flying();
 run60(run,{throttle:1},4);assert.ok(Math.abs(e.pilotSpeed-PILOT.maxSpeed)<1e-6);
 assert.ok(boostTank(run));run60(run,{throttle:1},3);
 assert.ok(Math.abs(e.pilotSpeed-PILOT.maxSpeed*TURBO.speedMultiplier)<1e-6,`${e.pilotSpeed}`);
 assert.ok(run.turboRemaining<TURBO.duration-2.9);
 run60(run,{throttle:1},TURBO.duration+3);
 assert.equal(run.turboRemaining,0);assert.ok(Math.abs(e.pilotSpeed-PILOT.maxSpeed)<1e-6);
});

test('at rest, a turn is about the craft\'s own middle',()=>{
 const {run,e}=flying(),{x,s}=e;
 run60(run,{steer:1},2);
 assert.deepEqual({x:e.x,s:e.s},{x,s});const F=RECOGNIZER_FLIGHT;assert.ok(Math.abs(e.yaw+(2-1/F.turnResponse)*F.turnRate)<.03,`${e.yaw}`);   // it eases into the turn
});

test('a head-on collision in the air destroys both; Clu is lost with his',()=>{
 const {run,e}=flying(),o=other(run,e,{s:e.s+60,dormant:false,nextSense:Infinity});
 e.pilotSpeed=45;
 run60(run,{throttle:1},2,()=>o.state==='destroyed');
 assert.equal(o.state,'destroyed');assert.equal(e.state,'destroyed');assert.equal(run.kills,1);
 step(run,{},1/60);assert.equal(run.crushed,true);
});

test('a slower collision leaves both severely damaged and apart; a nudge only stops them',()=>{
 for(const [speed,damaged] of [[9,true],[3,false]]){
  const {run,e}=flying(),o=other(run,e,{s:e.s+6.2,goal:{x:e.x,s:e.s},nextSense:Infinity,dormant:true,health:3});
  o.y=e.y;e.pilotSpeed=speed;
  const start=e.s;run60(run,{},.4,()=>e.health<3);
  if(damaged){for(const v of [e,o])assert.ok(v.health>0&&v.health<=1,`health ${v.health}`);}
  else{assert.equal(e.health,3);assert.equal(o.health,3);assert.ok(e.s-start<.7);}
 }
});

test('landing on a tank without stomping damages both; a stomp spares the Recognizer',()=>{
 for(const stomp of [false,true]){
  const {run,e}=flying({y:CRUSH.soleHeight+12,fold:1});
  const tank=createDormantTank({x:e.x+1,s:e.s,yaw:0,mazeId:0},0,world,Math.random);run.enemyTanks=[tank];
  if(stomp){step(run,{fire:true},1/60);run60(run,{},2);assert.equal(tank.state,'destroyed');assert.equal(e.health,3);}
  else{run60(run,{lift:-1},2,()=>e.health<3);assert.ok(e.health<=1,`${e.health}`);assert.ok(tank.health<=1);}
 }
});

test('boarding beside Clu\'s own tank and climbing away harms neither',()=>{
 const {run,e}=flying({y:CRUSH.soleHeight,fold:1});
 Object.assign(run,{x:e.x,s:e.s+6.6,speed:0});
 run60(run,{lift:1},3);
 assert.equal(run.health,3);assert.equal(e.health,3);assert.ok(e.y>CRUSH.soleHeight+20);
});

test('walls: half its health gone at top speed, destroyed at turbo speed, unhurt when slow',()=>{
 // Find open ground with a wall ahead of the hull, low down.
 const probe=flying().e;let spot=null;
 for(const p of world.OPEN_CELLS){if(!world.freePosition(p.x,p.s,20))continue;
  if(world.wallIntersection({x:p.x,s:p.s,y:20},{x:p.x,s:p.s+90,y:20},0,true)!==null){spot=p;break;}}
 assert.ok(spot&&probe);
 for(const [speed,check] of [[10,h=>h===3],[45,h=>h>0&&h<2.7],[112,h=>h===0]]){
  const {run,e}=flying({x:spot.x,s:spot.s,y:CRUSH.soleHeight+5,fold:1});
  e.pilotSpeed=speed;if(speed>45)boostTank(run);
  run60(run,{throttle:speed>10?1:0},speed>10?3:12,()=>e.wallContactAt!=null);
  assert.ok(e.wallContactAt!=null,'met a wall');assert.ok(check(e.health),`${speed} m/s: health ${e.health}`);
 }
});

test('the MCP\'s beam destroys a Recognizer at any height until every plate is broken',()=>{
 for(const open of [false,true])for(const y of [75,130]){
  const {run,e}=flying(),shield=run.mcpShield;
  if(open)shield.plates.forEach(p=>{p.alive=false;});
  // Put there: the tower round the beam is solid (tower-solid.test.js).
  Object.assign(e,{x:shield.x,s:shield.s-3,y});
  run60(run,{},.1);
  assert.equal(e.state==='destroyed',!open,`plates ${open?'gone':'standing'}, height ${y}`);
  assert.equal(run.crushed,!open);
 }
 const {run,e}=flying(),o=other(run,e,{x:run.mcpShield.x+17,s:run.mcpShield.s,dormant:false});
 step(run,{},1/60);assert.equal(o.state,'destroyed','the enemy\'s too, by a wing tip');assert.equal(run.kills,0);
});
