import test from 'node:test';
import assert from 'node:assert/strict';
import {browserScenario} from '../../src/game/browser-scenario.js';
import {createRun,step} from '../../src/simulation/run.js';
import {passage,STORY} from '../../src/game/story.js';
import {WRECK,RISE_SECONDS,wreckCraft,wayToCanyon} from '../../src/simulation/wreck.js';
import {CANYON_MOUTH,mouthOf,intoCanyon,toCanyonGame,canyonPiece} from '../../src/levels/canyon-mouth.js';
import {TOWER_MESSAGE,nextAim} from '../../src/simulation/io-tower.js';
import {bitTargets} from '../../src/simulation/bit-guide.js';
import {bitFacts} from '../../src/simulation/bit-facts.js';
import {searchGroundRoute} from '../../src/simulation/ground-routing.js';
import {wayToWreck} from '../../src/briefing/journey-lines.js';
import {configFor} from '../../src/game/config.js';
const worldOf=search=>browserScenario({pathname:'/',search}).world,story=worldOf('?layoutSeed=1982'),usual=worldOf('?layoutSeed=1982&mcp=1'),maze=story.MAZE_INSTANCES[0];
const alone=run=>Object.assign(run,{recognizers:[],enemyTanks:[],nextOuting:1e9});
const route=(run,goal)=>{const search=searchGroundRoute({x:run.x,s:run.s},goal,{longRange:true,cellMeters:8,maxIterations:60000,detourMeters:1500,world:story,vehicleConfig:configFor(run)});let r;do r=search.next();while(!r.done);return r.value;};

test('Clu\'s game has the I/O tower in the maze\'s middle and a wreck elsewhere; with ?mcp=1 the MCP stands there',()=>{
 const a=createRun(3,usual),b=createRun(3,story);
 assert.ok(a.mcpShield&&a.dataBeams.length&&!a.wreck&&!a.ioTower);assert.ok(b.wreck&&b.ioTower&&!b.mcpShield&&!b.dataBeams.length);
 assert.equal(b.ioTower.x,a.mcpShield.x);assert.equal(b.ioTower.s,a.mcpShield.s);
 assert.ok(Math.hypot(b.wreck.x-b.ioTower.x,b.wreck.s-b.ioTower.s)>600);
 assert.equal(story.groundAt(b.ioTower.x+90,b.ioTower.s),0);assert.ok(usual.groundAt(b.ioTower.x+90,b.ioTower.s)>1);
});
test('the wreck lies in another of the large clearings from game to game, with room to go round it and a way there',()=>{
 const seen=new Set();for(let seed=0;seed<80;seed++)seen.add(createRun(seed,story).wreck.site);
 assert.equal(seen.size,maze.wreckSites.length);assert.equal(createRun(5,story).wreck.site,createRun(5,story).wreck.site);
 const run=alone(createRun(3,story)),start={x:run.ioTower.x,s:run.ioTower.s-TOWER_MESSAGE.gateMeters};
 for(const p of maze.wreckSites){
  assert.ok(story.freePosition(p.x,p.s,WRECK.keepOutMeters+30),`${p.x},${p.s}`);
  assert.equal(story.surfaceAt(p.x,p.s,200),0);
  Object.assign(run,start);run.wreck={...p,reachedAt:null};run.ioTower.heardAt=0;
  assert.ok(route(run,bitTargets(run).at(-1)).length,`no way to ${p.x},${p.s}`);
  assert.ok(wayToWreck(story.toLocal(p,maze)).length>2);
 }
});
test('tanks start clear of every place the wreck may lie',()=>{
 for(const e of createRun(7,story).enemyTanks)for(const p of maze.wreckSites)assert.ok(Math.hypot(e.x-p.x,e.s-p.s)>=WRECK.keepOutMeters);
});
test('Clu drives to the tower: the message, once; he can go on; the tower is solid',()=>{
 const run=alone(createRun(3,story)),t=run.ioTower;Object.assign(run,{x:t.x,s:t.s-180,yaw:0});
 assert.ok(route(Object.assign(alone(createRun(3,story)),{}),bitTargets(alone(createRun(3,story))).at(-1)).length);
 assert.equal(nextAim(run).kind,'ioTower');assert.match(bitFacts(run),/message from Alan-1/);
 let heard=0;const drive=n=>{for(let i=0;i<n;i++){run.events.length=0;step(run,{throttle:1},1/60);heard+=run.events.filter(e=>e.type==='alanMessage').length;}};
 drive(60*15);assert.equal(heard,1);assert.equal(passage(run),null);assert.equal(nextAim(run).kind,'wreck');assert.match(bitFacts(run),/broken Recognizer/);
 const near=t.s-run.s;assert.ok(near>0&&near<TOWER_MESSAGE.reachMeters-20,`drove on, and stopped at the fin: ${near}`);
});
test('Clu drives up to the wreck; it comes together, and he flies it into the canyon, where its own game goes on',()=>{
 const run=alone(createRun(3,story)),w=run.wreck;Object.assign(run,{x:w.x,s:w.s-60,yaw:0});
 assert.equal(passage(run),null);
 for(let i=0;i<60*12&&w.reachedAt==null;i++)step(run,{throttle:1},1/60);
 assert.ok(w.reachedAt!=null);const s=run.s;for(let i=0;i<60;i++)step(run,{throttle:1,fire:true},1/60);
 assert.equal(run.s,s);assert.ok(w.s-s>WRECK.heapMeters,'outside the heap');assert.equal(passage(run),null);
 // Nobody steers it until it is whole; then he does, and his tank waits at the rubble.
 const e=()=>wreckCraft(run);assert.equal(w.flownAt,null);assert.equal(run.pilot.id,e().id);
 for(let i=0;i<60*RISE_SECONDS;i++)step(run,{throttle:1},1/60);
 assert.ok(w.flownAt!=null);assert.equal(run.s,s);
 const m=mouthOf(story),before=wayToCanyon(run).meters;assert.ok(before>800);assert.equal(nextAim(run).kind,'canyon');assert.match(bitFacts(run),/where a canyon begins/);
 for(let i=0;i<60*60&&!passage(run);i++){
  const c=e(),{along}=intoCanyon(m,c),b=Math.atan2(-((along<-340?m.x+335:m.x-400)-c.x),m.s-c.s)-c.yaw,turn=-Math.atan2(Math.sin(b),Math.cos(b));
  step(run,{throttle:1,steer:Math.max(-1,Math.min(1,turn*3)),lift:along<-330&&c.y<100?1:0},1/60);assert.notEqual(c.state,'destroyed');
 }
 assert.equal(passage(run)?.to,'canyons');assert.equal(wayToCanyon(run),null);assert.equal(run.won,false);
 // The same place in the canyons' game: between that canyon's walls, heading along it.
 const at=toCanyonGame(m,e(),30),[a,...rest]=canyonPiece().line,z=rest.at(-1),l=Math.hypot(z.x-a.x,z.s-a.s),u={x:(z.x-a.x)/l,s:(z.s-a.s)/l};
 const along=(at.x-a.x)*u.x+(at.s-a.s)*u.s,off=(at.s-a.s)*u.x-(at.x-a.x)*u.s;assert.ok(along>=CANYON_MOUTH.crossing&&along<CANYON_MOUTH.crossing+5&&Math.abs(off)<12,`${along}, ${off}`);
 assert.ok(-Math.sin(at.yaw)*u.x+Math.cos(at.yaw)*u.s>.95);assert.ok(at.speed>30);
});
test('the Recognizer from the wreck can be left, and taken again without a cloak; FIRE cuts its coming together short',()=>{
 const run=alone(createRun(3,story)),w=run.wreck;Object.assign(run,{x:w.x,s:w.s-26,yaw:0});step(run,{},1/60);assert.ok(w.reachedAt!=null);
 for(let i=0;i<60;i++)step(run,{},1/60);step(run,{firePressed:true},1/60);assert.ok(w.flownAt!=null&&run.time<3);
 const s=run.s;step(run,{},1/60);
 for(let i=0;i<60*12&&run.pilot;i++)step(run,{leaveCraft:i%30===5,lift:-1},1/60);
 assert.equal(run.pilot,null);assert.equal(run.s,s);assert.equal(run.inspection,false);
 for(let i=0;i<60*12&&!run.pilot;i++)step(run,{throttle:i%90<70?1:-1,takeCraft:i%10===0},1/60);
 assert.equal(run.pilot?.id,w.craft);assert.equal(run.inspection,true);
});
test('nobody sees Clu while the wreck comes together, and its round wall keeps the others out',()=>{
 const run=createRun(3,story),w=run.wreck;Object.assign(run,{x:w.x,s:w.s-26,yaw:0});const other=run.recognizers.find(e=>!e.dormant);Object.assign(other,{x:w.x+20,s:w.s+30,y:60});
 const health=run.health;for(let i=0;i<60*8;i++){step(run,{},1/60);if(i)for(const e of run.recognizers)if(!e.own)assert.equal(e.memory,null);}
 const now=run.recognizers.find(e=>e.id===other.id);assert.ok(Math.hypot(now.x-w.x,now.s-w.s)>=w.radius);assert.equal(run.health,health);
});
test('a race won leads to the maze; one lost, or still on, does not',()=>{
 const run=createRun(3,story),race={playerId:0,cycles:[{team:1,alive:true}],phase:'racing',winner:null};Object.assign(run,{playerVehicle:'cycle',cycleRace:race});
 assert.equal(passage(run),null);Object.assign(race,{phase:'result',winner:0});assert.equal(passage(run),null);
 race.winner=1;assert.equal(passage(run).to,'maze');assert.equal(passage(run,false),null,'only with ?story=1');
 Object.assign(race,{phase:'racing',winner:null});race.cycles[0].escaped=true;assert.equal(passage(run),null);
 const b=maze.bounds;Object.assign(run,{x:(b.minX+b.maxX)/2,s:b.minS-STORY.mazeMeters/2});assert.equal(passage(run).to,'maze');
});
