import test from 'node:test';
import assert from 'node:assert/strict';
import {createScenario} from '../../src/levels/scenario.js';
import {createRun,step} from '../../src/simulation/run.js';
import {shellMeetsShield} from '../../src/simulation/mcp-shield.js';
import {calledUnits,alarmRaised,nearestCalledTank,MCP_ALARM} from '../../src/simulation/mcp-alarm.js';
import {entersCircle,outsideCircle,aroundTower,ringKeepOut,TOWER_CLEARANCE as T} from '../../src/simulation/tower-clearance.js';
const world=createScenario({layout:'blueprint',centralLabyrinth:true,outerMazes:false}).world;
function inChamber(){
 const run=createRun(1982,world),sh=run.mcpShield;
 Object.assign(run,{x:sh.x+Math.sin(sh.yaw)*32,s:sh.s-Math.cos(sh.yaw)*32,time:60,inspection:true,bitNextAt:1e9});
 return {run,sh,shoot:faction=>shellMeetsShield(run,{faction},{x:run.x,s:run.s,y:3},{x:sh.x,s:sh.s,y:3})};
}
test("Clu's first shell on the shield calls the maze; an enemy's does not",()=>{
 const {run,shoot}=inChamber(),called=calledUnits(run);
 assert.ok(called.length>30);assert.ok(called.every(e=>!['escort','arena-patrol'].includes(e.role)));
 const sleeper=run.enemyTanks.find(e=>e.boss&&e.dormant);assert.ok(sleeper&&!called.includes(sleeper));
 shoot('enemy');assert.ok(!alarmRaised(run));
 shoot();assert.ok(alarmRaised(run));assert.equal(run.events.filter(e=>e.type==='mcpAlarm').length,1);
 assert.ok(Number.isFinite(nearestCalledTank(run)));
 for(let i=0;i<60*(MCP_ALARM.firstSeconds+MCP_ALARM.staggerSeconds+1);i++)step(run,{},1/60);
 assert.ok(called.filter(e=>e.state!=='destroyed').every(e=>e.memory&&!e.dormant),'all awake and told');
 assert.ok(sleeper.dormant,'the super tank sleeps on');
 for(let i=0;i<60*20;i++)step(run,{},1/60);
 const t=run.mcpShield;
 assert.ok(run.enemyTanks.filter(e=>e.state!=='destroyed').every(e=>Math.hypot(e.x-t.x,e.s-t.s)>T.ringMeters-1),'clear of the plates');
});
test('the calls stop when Clu runs',()=>{
 const {run,sh,shoot}=inChamber();shoot();
 run.s=sh.s-MCP_ALARM.holdMeters-50;run.time=200;run.radio=[];const calls=sh.alarm.calls;
 step(run,{},1/60);assert.equal(sh.alarm.calls,calls);
});
test('going round the ring and the tower',()=>{
 const c={x:0,s:0,radius:22};
 assert.ok(entersCircle(c,{x:-50,s:0},{x:50,s:0}));assert.ok(!entersCircle(c,{x:-50,s:30},{x:50,s:30}));
 assert.ok(!entersCircle(c,{x:5,s:0},{x:9,s:0}),'out is allowed');assert.ok(entersCircle(c,{x:9,s:0},{x:5,s:0}));
 assert.deepEqual(outsideCircle(c,{x:0,s:3},{x:9,s:9}),{x:0,s:T.goalMeters});
 const {run}=inChamber();assert.ok(ringKeepOut(run));for(const p of run.mcpShield.plates)p.alive=false;assert.equal(ringKeepOut(run),null);
 // A flight from the far side to Clu inside comes round to the gate without crossing the tower.
 const tower={x:0,s:0,yaw:0},e={id:3,x:0,s:300};let nearest=Infinity;
 for(let i=0;i<2000;i++){const g=aroundTower(tower,e,{x:0,s:-30}),d=Math.hypot(g.x-e.x,g.s-e.s);if(d<2)break;e.x+=(g.x-e.x)/d;e.s+=(g.s-e.s)/d;nearest=Math.min(nearest,Math.hypot(e.x,e.s));}
 assert.ok(nearest>T.airMeters,`${nearest} m`);assert.ok(e.s<0,'before the gate');
});
