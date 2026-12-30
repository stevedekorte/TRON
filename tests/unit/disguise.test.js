import test from 'node:test';
import assert from 'node:assert/strict';
import {createScenario} from '../../src/levels/scenario.js';
import {createRun,step} from '../../src/simulation/run.js';
import {createParkedRecognizer} from '../../src/simulation/recognizers.js';
import {deadEndSites} from '../../src/simulation/dead-ends.js';
import {CRUSH} from '../../src/simulation/crush.js';
import {hostileAct,hunters,suspects,DISGUISE} from '../../src/simulation/disguise.js';

const world=createScenario({layout:'blueprint',centralLabyrinth:true,outerMazes:false}).world;
// Clu flies a stolen Recognizer on the open Grid, his tank parked far off, with the given
// enemies placed relative to him: [kind, dx, ds].
function scene(...others){
 const run=createRun(1982,world),b=world.MAZE_INSTANCES[0].bounds,at={x:(b.minX+b.maxX)/2,s:b.minS-500};
 const air=run.recognizers.find(e=>e.role==='patrol'&&!e.dormant),ground=run.enemyTanks.filter(e=>!e.boss&&!e.dormant&&e.role==='patrol');
 const craft=createParkedRecognizer({...at,yaw:0,mazeId:0,deadEnd:0},900,world);
 Object.assign(craft,{dormant:false,piloted:true,state:'piloted',pilotSpeed:0,y:CRUSH.soleHeight+70,fold:0});
 const placed=others.map(([kind,dx,ds],i)=>{
  const e=kind==='air'?air:ground[i];
  Object.assign(e,{x:at.x+dx,s:at.s+ds,yaw:Math.atan2(dx,-ds)+Math.PI*0,path:[],patrolGoal:null,memory:null,nextSense:0});
  e.yaw=-Math.atan2(-dx,-ds);if(kind==='air')e.y=CRUSH.soleHeight+66;return e;
 });
 Object.assign(run,{x:at.x+2500,s:at.s,speed:0,time:100,recognizers:[craft,...placed.filter(e=>e.kind!=='ground')],enemyTanks:placed.filter(e=>e.kind==='ground'),
  powerUps:[],pilot:{id:craft.id,since:0},bitNextAt:1e9,events:[]});
 return {run,craft,placed};
}
const steps=(run,input,seconds)=>{const events=[];for(let i=0;i<Math.round(seconds*60);i++){step(run,input,1/60);events.push(...run.events);run.events=[];}return events;};

test('nobody minds a stolen Recognizer until it attacks',()=>{
 const {run,craft}=scene(['ground',0,120],['air',60,150]);
 steps(run,{},6);
 assert.equal(hunters(run).length,0);assert.equal(craft.health,3);
});

test('a witnessed attack turns the witnesses and, by radio, those near them; an unseen one costs nothing',()=>{
 const {run,craft,placed:[seer,far]}=scene(['ground',0,200],['ground',0,440]);
 hostileAct(run,craft);
 assert.ok(suspects(run,seer));assert.ok(!suspects(run,far),`over ${DISGUISE.witnessMeters} m away`);
 assert.equal(run.events.filter(e=>e.type==='disguiseBlown').length,1);
 steps(run,{},3);
 assert.equal(seer.memory.craft,craft.id);assert.ok(suspects(run,far),'told by radio');
 const alone=scene(['ground',0,900]);hostileAct(alone.run,alone.craft);
 assert.equal(hunters(alone.run).length,0);assert.deepEqual(alone.run.events,[]);
});

test('tanks shoot it down, and Clu with it',()=>{
 const {run,craft}=scene(['ground',0,160],['ground',40,170]);
 hostileAct(run,craft);
 // They first back away to where their barrels reach so high, and miss more from there.
 const events=[];for(let i=0;i<18&&craft.state!=='destroyed';i++)events.push(...steps(run,{},10));
 assert.ok(events.some(e=>e.type==='hit'&&e.id===craft.id&&e.source==='cannon'));
 assert.equal(craft.state,'destroyed');assert.ok(run.crushed);
});

test('a Recognizer rises over it and stomps it',()=>{
 const {run,craft}=scene(['air',0,150]);
 hostileAct(run,craft);
 const events=steps(run,{},40);
 assert.ok(events.some(e=>e.type==='hit'&&e.id===craft.id&&e.source==='collision'),'struck from above');
 assert.ok(run.recognizers.find(e=>!e.piloted&&e.state!=='destroyed'),'the attacker lives');
});

test('a cloak hides it; they forget; another craft is not suspected',()=>{
 const {run,craft,placed:[seer]}=scene(['ground',0,200]);
 hostileAct(run,craft);steps(run,{},1);assert.ok(seer.canSee);
 craft.cloakUntil=Infinity;steps(run,{},1);assert.equal(seer.canSee,false);
 run.time+=DISGUISE.rememberSeconds+1;assert.ok(!suspects(run,seer));
 hostileAct(run,craft);assert.equal(craft.cloakUntil,0,'an attack ends the cloak');assert.ok(suspects(run,seer));
 run.pilot={id:craft.id+1,since:run.time};assert.ok(!suspects(run,seer));
});

test('stomping a tank in front of another gives it away',()=>{
 const {run,craft,placed:[victim,witness]}=scene(['ground',0,0],['ground',0,150]);
 steps(run,{fire:true,firePressed:true},1/60);steps(run,{},3);
 assert.equal(victim.state,'destroyed');assert.ok(suspects(run,witness));assert.ok(craft.health>0);
});
