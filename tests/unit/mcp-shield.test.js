import test from 'node:test';
import assert from 'node:assert/strict';
import {createScenario} from '../../src/levels/scenario.js';
import {createRun,step} from '../../src/simulation/run.js';
import {MCP_SHIELD,createMcpShield,plateAt,steerMcpShield,shieldImpact,touchesShield,hitShieldPlate,shellMeetsShield,updateMcpShield} from '../../src/simulation/mcp-shield.js';

const cluWorld=()=>createScenario({layout:'blueprint',layoutSeed:7,siteCount:4,centralLabyrinth:true}).world;
const deg=Math.PI/180;
// A point in world (x, s) at a bearing (tower frame) and radius from the tower's axis.
function at(shield,theta,radius){
 const tx=Math.sin(theta)*radius,tz=Math.cos(theta)*radius,c=Math.cos(shield.yaw),n=Math.sin(shield.yaw);
 const dx=tx*c+tz*n,dz=-tx*n+tz*c;   // inverse of the tower turn
 return {x:shield.x+dx,s:shield.s-dz};
}

test('only the tower world has a shield; twelve plates with narrow gaps',()=>{
 assert.equal(createMcpShield(createScenario({layout:'authored',siteCount:1}).world),null);
 const shield=createMcpShield(cluWorld());
 assert.equal(shield.plates.length,12);
 assert.equal(plateAt(shield,0),0);assert.equal(plateAt(shield,30*deg),1);assert.equal(plateAt(shield,-30*deg),11);
 assert.equal(plateAt(shield,15*deg),-1,'gap between plates 0 and 1');
 shield.angle=15*deg;assert.equal(plateAt(shield,15*deg),0);
});

test('shells stop at a living plate and pass a gap, a broken plate and the beam unharmed',()=>{
 const shield=createMcpShield(cluWorld()),y=3;
 const from=at(shield,0,30),beyond=at(shield,180*deg,30);
 const hit=shieldImpact(shield,{...from,y},{...beyond,y});
 assert.equal(hit.index,0);
 assert.ok(Math.abs(hit.t*60-(30-11.6))<1e-6,'outer face at 11.6 m');
 assert.equal(hitShieldPlate(shield,0,1),true,'one shell breaks a plate');assert.equal(hitShieldPlate(shield,0,2),false,'already gone');
 assert.equal(shieldImpact(shield,{...from,y},{...at(shield,0,0),y}),null,'through the broken plate, into the beam: nothing');
 const gap=at(shield,15*deg,30);
 assert.equal(shieldImpact(shield,{...gap,y},{...at(shield,0,0),y}),null,'through a gap');
 assert.equal(shieldImpact(shield,{...from,y:12},{...beyond,y:12}),null,'over the plates');
});

test('the ring turns a living plate to face Clu, no faster than its spin limit',()=>{
 const shield=createMcpShield(cluWorld()),clu=at(shield,15*deg,40);
 const run={...clu,crushed:false};
 let maxSpin=0;
 for(let t=0;t<4;t+=1/60){steerMcpShield(shield,run,1/60);maxSpin=Math.max(maxSpin,Math.abs(shield.spin));}
 assert.ok(maxSpin<=MCP_SHIELD.maxSpin+1e-9);
 assert.ok(plateAt(shield,15*deg)>=0,'a plate now covers Clu');
});

test('a tank touching a plate is destroyed; one circling at 17 m is not',()=>{
 const shield=createMcpShield(cluWorld());
 const near=at(shield,0,11.6+3.4),gap=at(shield,15*deg,13),far=at(shield,0,17);
 assert.equal(touchesShield(shield,near.x,near.s),true);
 assert.equal(touchesShield(shield,far.x,far.s),false);
 // In the middle of a 6° gap at 13 m the tank still overlaps both neighbouring plates.
 assert.equal(touchesShield(shield,gap.x,gap.s),true);
 const inside=at(shield,0,4);assert.equal(touchesShield(shield,inside.x,inside.s),false,'inside the ring, by the beam');
});

test('in a run: shells never win; driving through a broken gap into the beam and stopping does',()=>{
 const world=cluWorld(),run=createRun(1982,world),shield=run.mcpShield;
 run.enemyTanks=[];run.recognizers=[];
 const beam=run.dataBeams.find(b=>Math.hypot(b.x-shield.x,b.s-shield.s)<1);assert.ok(beam,'the tower holds the beam');
 // Firing straight at the beam from the chamber does nothing to it.
 const spot=at(shield,0,22);
 Object.assign(run,{x:spot.x,s:spot.s,speed:0,turretYaw:0,aimPitch:0,turretHeading:null});
 run.yaw=Math.atan2(-(shield.x-run.x),shield.s-run.s);
 shield.plates.forEach(p=>{p.alive=false;});
 for(let i=0;i<120;i++)step(run,{fire:i%30===5},1/60);
 assert.equal(beam.collectedAt,null);assert.equal(run.won,false);
 // Stopping in the beam starts the transfer, which wins.
 Object.assign(run,{x:shield.x+1,s:shield.s,speed:0});
 for(let i=0;i<60*20&&!run.won;i++)step(run,{},1/60);
 assert.equal(run.crushed,false);assert.equal(run.won,true);assert.notEqual(beam.collectedAt,null);
});

test('the MCP speaks each line once: on entry, first hit, first break, a gap opening, and striking Clu',()=>{
 const run=createRun(1982,cluWorld()),shield=run.mcpShield;
 run.enemyTanks=[];run.events=[];
 const lines=()=>run.events.filter(e=>e.type==='mcpVoice').map(e=>e.line);
 const outside=at(shield,0,70);Object.assign(run,{x:outside.x,s:outside.s});
 updateMcpShield(run,1/60);assert.deepEqual(lines(),[]);
 const inside=at(shield,0,22);Object.assign(run,{x:inside.x,s:inside.s});
 updateMcpShield(run,1/60);updateMcpShield(run,1/60);assert.deepEqual(lines(),['enter']);
 // Shells along +Z toward the axis, aimed at a plate's centre.
 const shoot=index=>{const th=shield.angle+index*30*deg,a=at(shield,th,20),b=at(shield,th,5);
  assert.ok(shellMeetsShield(run,{faction:'clu'},{...a,y:3},{...b,y:3}));};
 shoot(0);assert.deepEqual(lines(),['enter','firstHit']);
 shoot(2);assert.deepEqual(lines(),['enter','firstHit','firstBreak'],'not neighbours: no gap yet');
 shoot(1);assert.deepEqual(lines(),['enter','firstHit','firstBreak','opened']);
 // Enemy shells don't make it speak.
 run.events=[];shellMeetsShield(run,{faction:'enemy'},{...at(shield,shield.angle+6*30*deg,20),y:3},{...at(shield,shield.angle+6*30*deg,5),y:3});assert.deepEqual(lines(),[]);
 // Struck by a plate.
 shield.spin=0;shield.dart=null;const close=at(shield,shield.angle+6*30*deg,14);Object.assign(run,{x:close.x,s:close.s});
 updateMcpShield(run,1/60);assert.equal(run.crushed,true);assert.deepEqual(lines(),['struck']);
});

test('the ring moves in darts, as in the film: it waits, whirls round fast, stops dead and rests',()=>{
 const shield=createMcpShield(cluWorld()),run={...at(shield,13*deg,40),crushed:false},dt=1/60;
 const settle=()=>{let steps=0,peak=0,turned=0;for(;steps<240&&(steps<2||shield.dart||shield.exposedFor>0||shield.whirl);steps++){const a=shield.angle;steerMcpShield(shield,run,dt);peak=Math.max(peak,Math.abs(shield.spin));turned+=Math.abs(Math.atan2(Math.sin(shield.angle-a),Math.cos(shield.angle-a)));}return {seconds:steps*dt,peak,turned};};
 // Uncovered: a rest first, then a dart of under a quarter second.
 for(let i=0;i<20;i++)steerMcpShield(shield,run,dt);
 assert.equal(shield.angle,0,'still at rest');
 settle();assert.ok(Math.abs(shield.angle-13*deg)<1e-6);assert.equal(shield.spin,0);
 // A small move by Clu leaves him covered: nothing stirs.
 Object.assign(run,at(shield,20*deg,40));for(let i=0;i<120;i++)steerMcpShield(shield,run,dt);
 assert.ok(Math.abs(shield.angle-13*deg)<1e-6);
 // A broken plate is answered with a whole turn at full speed, ending with a plate before Clu.
 hitShieldPlate(shield,0,1);const whirl=settle();
 assert.ok(whirl.peak>11,`peak ${whirl.peak}`);assert.ok(whirl.turned>2*Math.PI-30*deg-1e-6,`turned ${whirl.turned}`);assert.ok(whirl.seconds<1.5,`${whirl.seconds} s`);
 assert.ok(shield.plates[plateAt(shield,20*deg)]?.alive);
});

test('both of Clu\'s tanks break plates with a level shot: his own and a super tank he has taken',()=>{
 const world=cluWorld();
 for(const boss of [false,true])for(const meters of [22,35]){
  const run=createRun(1,world),h=run.mcpShield;run.recognizers=[];run.enemyTanks=[];
  Object.assign(run,{x:h.x,s:h.s-meters,yaw:0,turretYaw:0,speed:0,boss});
  step(run,{},1/60);step(run,{fire:true,firePressed:true},1/60);
  for(let i=0;i<60;i++)step(run,{},1/60);
  assert(h.plates.some(p=>!p.alive),`${boss?'super tank':'own tank'} from ${meters} m`);
 }
});
