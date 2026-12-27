import test from 'node:test';
import assert from 'node:assert/strict';
import {createScenario} from '../../src/levels/scenario.js';
import {arenaSite} from '../../shared/simulation/levels/arena.js';
import {ARENA_WALL} from '../../shared/simulation/config/arena-breaches.js';
import {ARENA_WALL_HEIGHT} from '../../src/levels/arena-walls.js';
import {createRun,step} from '../../src/simulation/run.js';
import {cycleCameraWorld} from '../../src/rendering/arena-camera-collision.js';
const world=createScenario({layout:'blueprint',centralLabyrinth:true,outerMazes:false}).world,site=arenaSite(world);
test("the arena's walls stop Clu's shots and his tank, from every side",()=>{
 for(const [nx,ns] of [[1,0],[-1,0],[0,1],[0,-1]]){
  const run=createRun(1982,world),out=ARENA_WALL.outerMeters+40;
  Object.assign(run,{enemyTanks:[],recognizers:[],powerUps:[],bitNextAt:1e9,x:site.x+nx*out,s:site.s+ns*out,yaw:-Math.atan2(-nx,-ns),speed:0,turretYaw:0,turretHeading:null,events:[]});
  step(run,{fire:true,firePressed:true},1/60);assert.equal(run.projectiles.length,1);
  for(let i=0;i<60;i++)step(run,{},1/60);
  const hit=run.events.find(e=>e.type==='hit'&&e.subject==='surface');assert.ok(hit,'it strikes the wall');
  assert.ok(Math.abs(Math.max(Math.abs(hit.x-site.x),Math.abs(hit.s-site.s))-ARENA_WALL.outerMeters)<.1);
  assert.ok(Math.abs(hit.normal.x-nx)+Math.abs(-hit.normal.z-ns)<1e-6,'its face');
  for(let i=0;i<60*8;i++)step(run,{throttle:1},1/60);
  assert.ok(Math.max(Math.abs(run.x-site.x),Math.abs(run.s-site.s))>ARENA_WALL.outerMeters+2,'the tank stays outside');
 }
});
test('shots pass over the walls; cycles keep their own, with breaches',()=>{
 const a={x:site.x-480,s:site.s,y:ARENA_WALL_HEIGHT+1},b={...a,x:site.x+480};
 assert.equal(world.wallIntersection(a,b),null);assert.notEqual(world.wallIntersection({...a,y:58},{...b,y:58}),null);
 assert.equal(world.withoutFeature('arena').wallIntersection({...a,y:2},{...b,y:2}),null);
 // The cycle camera's own test of the arena's walls opens where they are breached; the world's must not close them again.
 const asked=[];cycleCameraWorld({WALL_HEIGHT:54,wallIntersection:(...args)=>{asked.push(args);return null;}},{site,breaches:[],cycles:[]}).wallIntersection({x:site.x,y:2,s:site.s},{x:site.x+5,y:2,s:site.s},1);
 assert.equal(asked[0][4],'arena');
});
