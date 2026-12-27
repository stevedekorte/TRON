import test from 'node:test';
import assert from 'node:assert/strict';
import {createScenario} from '../../src/levels/scenario.js';
import {createRun,step,cannonPose,cannonTarget} from '../../src/simulation/run.js';
import {plinthHeight,discHeight,plinthWalls,MCP_PLINTH,MCP_TOWER_SCALE} from '../../src/levels/mcp-plinth-ground.js';
import {groundAt,groundPose} from '../../src/levels/ground.js';
import {surfaceImpact} from '../../src/simulation/surface-impact.js';

const STEP=2*Math.PI/32;
const cluWorld=()=>createScenario({layout:'blueprint',layoutSeed:7,siteCount:4,centralLabyrinth:true}).world;
const site=world=>world.MAZE_INSTANCES.find(m=>m.mcpTower);
// Radii and heights below are the model's metres; the tower stands at K times that.
const K=MCP_TOWER_SCALE;
// Tower frame (x, z; +z towards the gate, at -s) to world (x, s); the labyrinth isn't turned.
const towerToWorld=(world,[x,z])=>{const c=site(world).courtCenter;return {x:c.x+x,s:c.s-z};};
const radial=(i,r)=>[r*K*Math.sin(i*STEP),r*K*Math.cos(i*STEP)];
const yawAlong=([dx,dz])=>Math.atan2(-dx,-dz);   // world forward (-sin yaw, cos yaw) = (dx, -dz)

test('the plinth: a stepped disc, two ramps beside a level lane, and a level chamber',()=>{
 assert.equal(plinthHeight(0,80*K),0,'outside');
 assert.equal(plinthHeight(0,10*K),0,'the chamber');
 assert.equal(plinthHeight(0,50*K),0,'the lane to the gate');
 assert.ok(Math.abs(plinthHeight(...radial(8,70-1e-6))-.24*K)<1e-6,'the rim');
 assert.ok(Math.abs(plinthHeight(...radial(8,30))-discHeight(30*K))<1e-9);
 assert.ok(discHeight(30*K)>6*K&&discHeight(30*K)<7.29*K);
 // The ramp rises from the rim to the ridge (11.82 m at 36.7 m).
 const foot=plinthHeight(...radial(1.75,69.5)),middle=plinthHeight(...radial(2.3,53)),top=plinthHeight(...radial(2.4,37.5));
 assert.ok(foot<1*K&&middle>5*K&&middle<8*K&&top>11*K,`${foot} ${middle} ${top}`);
 for(const [x,z] of [radial(2.3,53),radial(2.4,40)])assert.equal(plinthHeight(x,z),plinthHeight(-x,z),'the ramps mirror');
 // Kerbs stand at least 2.5 m tall, and higher than the ramp beside them.
 for(const w of plinthWalls())assert.ok((w.height??54)>=2.5);
});

test('Clu drives up a ramp beside the gate to its ridge, held on by the kerbs',()=>{
 const world=cluWorld(),run=createRun(5,world);
 run.recognizers=[];run.enemyTanks=[];
 const footMiddle=radial(1.75,70),topMiddle=[(12.6*K+radial(3,36.7)[0])/2,(34.5*K+radial(3,36.7)[1])/2];
 const axis=[topMiddle[0]-footMiddle[0],topMiddle[1]-footMiddle[1]],length=Math.hypot(...axis),dir=axis.map(v=>v/length);
 const start=towerToWorld(world,[footMiddle[0]-dir[0]*14,footMiddle[1]-dir[1]*14]),goal=towerToWorld(world,topMiddle);
 Object.assign(run,start,{yaw:yawAlong(dir)});
 let previous=groundAt(world,run.x,run.s),highest=previous;
 for(let i=0;i<60*20;i++){
  // Steer for the top of the ramp.
  const want=Math.atan2(-(goal.x-run.x),goal.s-run.s),error=Math.atan2(Math.sin(want-run.yaw),Math.cos(want-run.yaw));
  step(run,{throttle:1,steer:Math.max(-1,Math.min(1,-error*4))},1/60);
  const ground=groundAt(world,run.x,run.s);
  assert.ok(ground>previous-1.05,`no drop off the ramp (${previous.toFixed(2)} → ${ground.toFixed(2)})`);
  previous=ground;highest=Math.max(highest,ground);
  if(Math.hypot(run.x-goal.x,run.s-goal.s)<6)break;
 }
 // Its nose reaches the ridge (11.82 m) and the shoulder above the gate; its centre is a half-hull lower.
 assert.ok(highest>9*K,`reached the top: ${highest}`);
 assert.ok(!run.crushed);
 // Its gun is raised with it.
 assert.ok(cannonPose(run).y>highest);
});

test('Clu drives up the disc to the drum, tilted with the slope, and its shots fly along the barrel',()=>{
 const world=cluWorld(),run=createRun(5,world);
 run.recognizers=[];run.enemyTanks=[];
 // Straight in from outside, from the side (the shuttle's pad is opposite the gate).
 const [sx,sz]=radial(10,80);
 Object.assign(run,towerToWorld(world,[sx,sz]),{yaw:yawAlong([-sx,-sz])});
 for(let i=0;i<60*8;i++)step(run,{throttle:1},1/60);
 const p=towerToWorld(world,[0,0]),r=Math.hypot(run.x-p.x,run.s-p.s);
 assert.ok(r<MCP_PLINTH.ringWall+7&&r>MCP_PLINTH.ringWall,`stopped at the ring wall: ${r}`);
 const ground=groundAt(world,run.x,run.s);
 assert.ok(ground>5.5*K,`up on the disc: ${ground}`);
 const pose=groundPose(world,run.x,run.s,run.yaw);
 assert.ok(pose.pitch>.05,'nose up the slope');
 // An unaimed shot follows the barrel up the slope instead of hitting the disc in front.
 const target=cannonTarget(run),muzzle=cannonPose(run);
 assert.ok(target.y>muzzle.y);
 // Turn round: a shot down the slope clears the disc for at least 20 m.
 run.yaw+=Math.PI;run.turretYaw=0;
 const down=cannonPose(run),aim=cannonTarget(run),d=Math.hypot(aim.x-down.x,aim.s-down.s,aim.y-down.y);
 const end={x:down.x+(aim.x-down.x)/d*20,s:down.s+(aim.s-down.s)/d*20,y:down.y+(aim.y-down.y)/d*20};
 assert.equal(surfaceImpact(world,down,end),null);
});

test('shells strike the plinth and sight lines are blocked by it, but not by the slope a tank stands on',()=>{
 const world=cluWorld();
 const from={...towerToWorld(world,radial(8,110)),y:2.3},to={...towerToWorld(world,radial(8,0)),y:2.3};
 const hit=surfaceImpact(world,from,to);
 assert.ok(hit,'a level shot from the courtyard hits the disc');
 const r=Math.hypot(...[hit.x-to.x,hit.s-to.s]);
 assert.ok(r<70*K&&r>40*K&&hit.normal.y>.9,`on the disc's face at ${r} m`);
 // A tank on the disc sees out to the courtyard, and is seen.
 const onDisc=towerToWorld(world,radial(8,45));
 assert.ok(world.lineOfSight({...onDisc,y:groundAt(world,onDisc.x,onDisc.s)+2.8},{...towerToWorld(world,radial(8,120)),y:2.8}));
 // Two tanks on opposite sides of the tower don't see each other.
 const far=towerToWorld(world,radial(24,45));
 assert.ok(!world.lineOfSight({...onDisc,y:groundAt(world,onDisc.x,onDisc.s)+2.8},{...far,y:groundAt(world,far.x,far.s)+2.8}));
});

test('a tank on a ramp cannot drive off its sides',()=>{
 const world=cluWorld();
 for(const [label,direction] of [['into the lane',[-1,0]],['onto the disc',[1,-.3]]]){
  const run=createRun(5,world);run.recognizers=[];run.enemyTanks=[];
  Object.assign(run,towerToWorld(world,radial(2.2,50)),{yaw:yawAlong(direction)});
  const start=groundAt(world,run.x,run.s);
  for(let i=0;i<60*3;i++)step(run,{throttle:1},1/60);
  assert.ok(groundAt(world,run.x,run.s)>start-1,`${label}: ${start} → ${groundAt(world,run.x,run.s)}`);
 }
});
