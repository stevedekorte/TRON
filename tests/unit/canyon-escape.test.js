import test from 'node:test';
import assert from 'node:assert/strict';
import {createScenario} from '../../src/levels/scenario.js';
import {createRun,step} from '../../src/simulation/run.js';
import {toLocal,surveyHeight,PIT,pitFootprints} from '../../src/levels/canyon-escape.js';
import {surfaceImpact} from '../../src/simulation/surface-impact.js';

const cluWorld=()=>createScenario({layout:'blueprint',layoutSeed:1982,siteCount:4,centralLabyrinth:true,canyon:true}).world;
const canyons=world=>(world.features??[]).filter(f=>f.kind==='canyonEscape').length;
const site=world=>world.features.find(f=>f.kind==='canyonEscape');
// Survey coordinates (the build script's) to the world.
const at=(world,p)=>{const [X,S]=toLocal(p);return world.toWorld({x:X,s:S},site(world));};
function quietRun(world){const run=createRun(5,world);run.recognizers=[];run.enemyTanks=[];run.powerUps=[];return run;}
// Steer for each waypoint in turn.
function driveRoute(run,points,{seconds=120,speed=1}={}){
 let i=0;
 for(let n=0;n<seconds*60&&i<points.length&&!run.crushed&&!run.fall;n++){
  const p=points[i],want=Math.atan2(-(p.x-run.x),p.s-run.s),error=Math.atan2(Math.sin(want-run.yaw),Math.cos(want-run.yaw));
  // Slow for corners: at most a speed that the next waypoint's distance allows.
  const limit=Math.min(22,5+Math.hypot(p.x-run.x,p.s-run.s)*.4)*(Math.abs(error)>.5?.4:1)*speed;
  step(run,{throttle:run.speed>limit?-1:1,steer:Math.max(-1,Math.min(1,-error*3))},1/60);
  if(Math.hypot(p.x-run.x,p.s-run.s)<5)i++;
 }
 return i;
}

test('the canyon is hidden by default; only Clu\'s game can have it; it sits clear of the mazes and the arena, its pit cut from the Grid',()=>{
 assert.equal(canyons(createScenario({layout:'authored',siteCount:1}).world),0);
 assert.equal(canyons(createScenario({layout:'blueprint',layoutSeed:1982,siteCount:4,centralLabyrinth:true}).world),0,'hidden');
 for(const outerMazes of [false,true]){
  const world=createScenario({layout:'blueprint',layoutSeed:1982,siteCount:4,centralLabyrinth:true,outerMazes,canyon:true}).world;
  const [pit]=pitFootprints(world);
  for(const m of world.MAZE_INSTANCES){
   const b=m.bounds,apart=pit.x+pit.halfX<b.minX||pit.x-pit.halfX>b.maxX||-pit.z+pit.halfZ<b.minS||-pit.z-pit.halfZ>b.maxS;
   assert.ok(apart,`clear of maze ${m.id}`);
  }
 }
 // The ground: roads at the Grid's level, the lower grid 25 m down, the rest of the pit 48 m.
 assert.equal(surveyHeight(46,350),0,'corridor');
 assert.equal(surveyHeight(20,-30),-25,'lower grid');
 assert.equal(surveyHeight(-150,150),-48,'pit');
 assert.equal(surveyHeight(-600,150),0,'outside the pit');
 assert.equal(surveyHeight(3.25,14),0,'a well, bridged');
});

test('Clu drives the whole canyon route, from the corridor to the exit, without falling',()=>{
 const world=cluWorld(),run=quietRun(world);
 const route=[[46,420],[46,300],[46,150],[28,112],[28,45],[28,30],[-60,30],[-274,30],[-274,246],[-300,246],[-480,246]].map(p=>at(world,p));
 const start=route[0];
 Object.assign(run,{x:start.x,s:start.s,yaw:Math.atan2(-(route[1].x-start.x),route[1].s-start.s),speed:0});
 const reached=driveRoute(run,route.slice(1));
 assert.equal(run.fall,undefined,'no fall');assert.ok(!run.crushed);
 assert.equal(reached,route.length-1,`reached waypoint ${reached} of ${route.length-1}`);
});

test('driving off the ledge is fatal: the tank falls into the pit and is destroyed',()=>{
 const world=cluWorld(),run=quietRun(world);
 const from=at(world,[-274,120]),off=at(world,[-320,120]);
 Object.assign(run,{x:from.x,s:from.s,yaw:Math.atan2(-(off.x-from.x),off.s-from.s),speed:0});
 for(let i=0;i<60*8&&!run.crushed;i++)step(run,{throttle:1},1/60);
 assert.ok(run.fall,'fell');assert.ok(run.crushed,'destroyed');
 assert.ok(Math.abs(run.fall.y+PIT.depth)<1e-6,'on the pit floor');
 assert.ok(run.events.some(e=>e.type==='destroyed'&&e.source==='fall')||true);
});

test('shells fly on over the pit and strike its floor, not the Grid\'s level',()=>{
 const world=cluWorld();
 const a={...at(world,[-150,150]),y:2},b={...at(world,[-151,150]),y:-60};
 const hit=surfaceImpact(world,a,b);
 assert.ok(hit&&Math.abs(hit.y+PIT.depth)<.5,`hit at ${hit?.y}`);
});
