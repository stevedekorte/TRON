import {SPOTS} from '../../src/levels/high-road.js';
import {syncLifts} from '../../src/simulation/lifts.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {createScenario} from '../../src/levels/scenario.js';
import {browserScenario} from '../../src/game/browser-scenario.js';
import {createRun,step} from '../../src/simulation/run.js';
import {deadEndSites} from '../../src/simulation/dead-ends.js';
import {BIT,bitTargets,updateBitGuide,pointAlong,nearestAlong} from '../../src/simulation/bit-guide.js';

const cluWorld=()=>createScenario({layout:'blueprint',layoutSeed:7,siteCount:4,centralLabyrinth:true}).world;
const gap=(a,b)=>Math.hypot(a.x-b.x,a.s-b.s),dt=1/60;
// Clu back in a corridor, with one power-up at its dead end.
function corridor(){
 const world=cluWorld(),run=createRun(1982,world);
 run.enemyTanks=[];run.recognizers=[];
 const site=deadEndSites(world).filter(d=>d.depthMeters>50).sort((a,b)=>b.depthMeters-a.depthMeters)[0],back=Math.min(120,site.depthMeters);
 Object.assign(run,{x:site.x-Math.sin(site.yaw)*back,s:site.s+Math.cos(site.yaw)*back,yaw:site.yaw+Math.PI,speed:0,time:0});
 run.powerUps=[{id:0,kind:'radar',x:site.x,s:site.s,deadEnd:site.index,takenAt:null}];
 run.bitNextAt=0;run.events=[];
 return {run,world,site};
}
const answers=run=>run.events.filter(e=>e.type==='bitAnswer').map(e=>e.answer);

test('points along a way, and the nearest place on it',()=>{
 const way=[{x:0,s:0},{x:0,s:10},{x:10,s:10}];
 assert.deepEqual(pointAlong(way,15),{x:5,s:10});assert.deepEqual(pointAlong(way,99),{x:10,s:10});
 assert.deepEqual(nearestAlong(way,{x:5,s:13}),{along:15,off:3});
});

test('Bit leads to a power-up close by; to the tower only when all are taken',()=>{
 const {run}=corridor();
 assert.equal(bitTargets(run)[0].kind,'powerUp');assert.equal(bitTargets(run).length,1);
 const far={...run.powerUps[0],id:1,x:run.x+900};run.powerUps.push(far);run.powerUps[0].takenAt=1;
 assert.deepEqual(bitTargets(run),[],'one is left, far away');far.takenAt=1;
 run.powerUps[0].takenAt=1;assert.equal(bitTargets(run)[0].kind,'tower');
});

test('it greets Clu, zooms ahead and waits, follows his progress, says yes at the end and goes',()=>{
 const {run,world}=corridor(),goal=run.powerUps[0];
 for(let i=0;i<60*20&&!run.bit;i++){run.time+=dt;updateBitGuide(run,dt);}
 assert.equal(run.bit?.phase,'greet');assert.deepEqual(answers(run),['yes']);assert.ok(gap(run.bit,run)<12);
 for(let i=0;i<60*5;i++){run.time+=dt;updateBitGuide(run,dt);}
 assert.equal(run.bit.phase,'lead');
 const ahead=nearestAlong(run.bit.way,run.bit).along-nearestAlong(run.bit.way,run).along;
 assert.ok(ahead>BIT.leadMeters-4&&ahead<BIT.leadMeters+4,`waits ${ahead} m ahead`);
 // Clu follows.
 const way=run.bit.way;let along=0;const total=way.reduce((d,p,i)=>i?d+gap(p,way[i-1]):0,0);
 for(let i=0;i<60*60&&run.bit?.phase==='lead';i++){
  along=Math.min(total,along+14*dt);Object.assign(run,pointAlong(way,along));run.time+=dt;updateBitGuide(run,dt);
  if(run.bit)assert.ok(!world.wallAt(run.bit.x,run.bit.s),'never inside a wall');
 }
 assert.ok(gap(run,goal)<BIT.arriveMeters+1);assert.deepEqual(answers(run),['yes','yes']);
 for(let i=0;i<60*4&&run.bit;i++){run.time+=dt;updateBitGuide(run,dt);}
 assert.equal(run.bit,null);assert.ok(run.bitNextAt>=run.time+BIT.restSeconds-1);
});

test('it keeps its distance ahead of a moving tank',()=>{
 const {run}=corridor();
 for(let i=0;i<60*20&&run.bit?.phase!=='lead';i++){run.time+=dt;updateBitGuide(run,dt);}
 const way=run.bit.way;run.speed=18;
 for(let i=0;i<60*3;i++){Object.assign(run,pointAlong(way,18*i*dt));run.time+=dt;updateBitGuide(run,dt);}
 const ahead=run.bit.along-nearestAlong(way,run).along;
 assert.ok(Math.abs(ahead-BIT.leadMeters)<2,`${ahead} m ahead`);
});

test('it beckons while it waits, close to its place, and flies smoothly',()=>{
 const {run}=corridor();let old=null,worst=0;const xs=[];
 for(let i=0;i<60*30&&!(run.bit?.phase==='lead'&&run.time-run.bit.since>6);i++){
  run.time+=dt;updateBitGuide(run,dt);
  if(run.bit&&old)worst=Math.max(worst,Math.hypot(run.bit.x-old.x,run.bit.y-old.y,run.bit.s-old.s)/dt);
  old=run.bit;
  if(run.bit?.phase==='lead'&&run.time-run.bit.since>3)xs.push(gap(run.bit,pointAlong(run.bit.way,run.bit.along)));
 }
 assert.ok(Math.max(...xs)>.4&&Math.max(...xs)<=BIT.beckonMeters+.01,`${Math.max(...xs)} m`);
 assert.ok(worst<BIT.maxSpeed,`${worst} m/s`);
});

test('straying brings a no and a new way; Bit leaves when Clu is destroyed',()=>{
 const {run,world}=corridor();
 for(let i=0;i<60*20&&run.bit?.phase!=='lead';i++){run.time+=dt;updateBitGuide(run,dt);}
 const start={x:run.x,s:run.s};
 // Somewhere open, off the way.
 search:for(let r=35;r<120;r+=5)for(let a=0;a<360;a+=15){const p={x:start.x+Math.cos(a*Math.PI/180)*r,s:start.s+Math.sin(a*Math.PI/180)*r};
  if(world.freePosition(p.x,p.s,6)&&nearestAlong(run.bit.way,p).off>BIT.strayMeters+4){Object.assign(run,p);break search;}}
 assert.ok(gap(run,start)>1);
 for(let i=0;i<60*8&&nearestAlong(run.bit.way,run).off>BIT.strayMeters;i++){run.time+=dt;updateBitGuide(run,dt);}
 assert.ok(answers(run).includes('no'));assert.ok(nearestAlong(run.bit.way,run).off<2,'a way from here');
 run.crushed=true;for(let i=0;i<120&&run.bit;i++){run.time+=dt;updateBitGuide(run,dt);}
 assert.equal(run.bit,null);
});

test('in a whole game Bit comes, and the search never holds up a step',()=>{
 const run=createRun(1982,cluWorld());let seen=false,worst=0;
 for(let i=0;i<60*(BIT.firstSeconds+25)&&!seen;i++){const at=performance.now();updateBitGuide(run,dt);worst=Math.max(worst,performance.now()-at);step(run,{},dt);seen=!!run.bit;run.events=[];if(run.crushed)break;}
 assert.ok(seen||run.crushed);assert.ok(worst<60,`${worst} ms`);
 assert.doesNotThrow(()=>structuredClone(run.bit));
});

for(const place of [0,8,24])test(`it shows the way up the lift and along the walls to a power-up there (place ${place})`,()=>{
 const world=browserScenario({pathname:'/',search:'?layoutSeed=1982'}).world,run=createRun(1982,world),road=world.features.find(f=>f.kind==='highRoad'),{x,s,lift,way:[foot,on]}=SPOTS[place],prize={id:0,kind:'radar',spot:place,...world.toWorld({x,s},road),y:54,takenAt:null};
 const out=.9*40/gap(foot,on);
 Object.assign(run,{enemyTanks:[],recognizers:[],powerUps:[prize],...world.toWorld({x:foot.x+(foot.x-on.x)*out,s:foot.s+(foot.s-on.s)*out},road),time:0,bitNextAt:0,events:[],speed:0});
 for(let i=0;i<60*20&&run.bit?.phase!=='lead';i++){run.time+=dt;updateBitGuide(run,dt);}
 assert.equal(run.bit?.target.id,prize.id);
 run.lifts=run.lifts.map((l,i)=>i!==lift?l:{...l,y:0});syncLifts(run);
 let top=0,lifted=false;const way=run.bit.way,total=way.reduce((d,p,i)=>i?d+gap(p,way[i-1]):0,0);
 for(let d=0;d<total&&run.bit?.phase==='lead';d+=16*dt){
  Object.assign(run,pointAlong(way,d));run.groundY=world.surfaceAt(run.x,run.s,run.groundY);run.raised=run.groundY>1;
  // Onto the lift: Bit waits there, and goes up with him.
  if(!lifted&&d>=run.bit.liftAt){lifted=true;assert.ok(gap(run.bit,run)<3,`waits on the lift, not ${gap(run.bit,run)} m off`);
   for(let y=0;y<54;y+=10*dt){run.lifts=run.lifts.map((l,i)=>i!==lift?l:{...l,y});syncLifts(run);run.groundY=y;run.raised=true;run.time+=dt;updateBitGuide(run,dt);assert.ok(run.bit.y>y+.5);}
   run.lifts=run.lifts.map(l=>({...l,y:54}));syncLifts(run);run.groundY=54;}run.time+=dt;updateBitGuide(run,dt);top=Math.max(top,run.bit.y);
  const under=world.surfaceAt(run.bit.x,run.bit.s,100);assert.ok(run.bit.y>under+.5,`${run.bit.y} over ${under}`);
 }
 assert.ok(top>54&&gap(run,prize)<BIT.arriveMeters+1,`${gap(run,prize)} m short`);assert.ok(!answers(run).includes('no'));
 // Up there already, it goes on from where Clu is.
 Object.assign(run,{...pointAlong(way,total-150),bit:null,bitNextAt:0,groundY:54,raised:true});updateBitGuide(run,dt);
 assert.ok(run.bit.way.length>1&&gap(run.bit.way.at(-1),prize)<1);
});
