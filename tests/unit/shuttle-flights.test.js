import test from 'node:test';
import assert from 'node:assert/strict';
import {createScenario} from '../../src/levels/scenario.js';
import {createShuttleFlights,SHUTTLE_FLIGHT,SHUTTLE_ROUTE} from '../../src/game/shuttle-flights.js';
import {carrierFor} from '../../src/game/carrier.js';

const cluWorld=()=>createScenario({layout:'blueprint',layoutSeed:42,siteCount:4,centralLabyrinth:true}).world;
const angle=(a,b)=>Math.abs(Math.atan2(Math.sin(a-b),Math.cos(a-b)));

test('only worlds with the MCP tower get shuttle trips',()=>{
 assert.equal(createShuttleFlights(createScenario({layout:'authored',siteCount:1}).world),null);
 assert.ok(createShuttleFlights(cluWorld()));
});

test('the shuttle stays docked until its first trip and comes back to the exact dock pose',()=>{
 const flights=createShuttleFlights(cluWorld());
 const docked=flights.poseAt(SHUTTLE_FLIGHT.firstLaunch-.01);
 assert.equal(docked.docked,true);assert.deepEqual(docked.position,[...SHUTTLE_ROUTE.dock]);
 flights.extendTo(1500);
 assert.ok(flights.sorties.length>=1);
 const first=flights.sorties[0];
 assert.equal(first.launch,SHUTTLE_FLIGHT.firstLaunch);
 const back=flights.poseAt(first.end-1e-6);
 for(let k=0;k<3;k++)assert.ok(Math.abs(back.position[k]-SHUTTLE_ROUTE.dock[k])<1e-3);
 assert.ok(angle(back.yaw,SHUTTLE_ROUTE.dockYaw)<1e-3);
 assert.equal(flights.poseAt(first.end+1).docked,true);
 // Trips are minutes apart.
 for(let i=1;i<flights.sorties.length;i++)assert.ok(flights.sorties[i].launch-flights.sorties[i-1].end>=SHUTTLE_FLIGHT.restSeconds);
});

test('the schedule is a pure function of the clock',()=>{
 const a=createShuttleFlights(cluWorld()),b=createShuttleFlights(cluWorld());
 const late=a.poseAt(700),early=a.poseAt(150);
 assert.deepEqual(b.poseAt(150),early);assert.deepEqual(b.poseAt(700),late);assert.deepEqual(a.poseAt(150),early);
});

test('every trip moves smoothly, lands for a minute on the pad and keeps its clearances',()=>{
 const world=cluWorld(),flights=createShuttleFlights(world),carrier=carrierFor(world);
 flights.extendTo(2000);
 const keel=carrier.altitude-(220.686-119.706);   // the carrier's lowest point, world m
 const dt=.02;
 for(const sortie of flights.sorties){
  let previous=flights.poseAt(sortie.launch),landed=0;
  for(let t=sortie.launch+dt;t<=sortie.end;t+=dt){
   const pose=flights.poseAt(t);
   // No jumps: under 260 m/s (relative to the carrier) and 3 rad/s of turn.
   const step=Math.hypot(...pose.position.map((v,k)=>v-previous.position[k]));
   assert.ok(step<(260+carrier.speed)*dt,`${pose.state} at ${t}: ${step} m`);
   assert.ok(angle(pose.yaw,previous.yaw)<3*dt,`${pose.state} at ${t}: turn`);
   if(pose.world){
    const [x,y,z]=pose.world,axis=Math.hypot(x-flights.axis[0],z-flights.axis[2]);
    // Clear of the tower's beam and body; at the pad only straight up and down.
    assert.ok(axis>80,`${pose.state} at ${t}: ${axis} m from the tower`);
    if(/flying/.test(pose.state)){
     assert.ok(y<keel-60,`${pose.state} below the carrier`);
     assert.ok(y>150,`${pose.state} above the walls, tower and Recognizers`);
    }
    if(/landing|landed|lifting/.test(pose.state))assert.ok(Math.hypot(x-flights.padTop[0],z-flights.padTop[2])<1e-6);
    if(pose.state==='landed'){landed+=dt;assert.deepEqual(pose.world,flights.padTop);}
   }
   // Near the carrier it never goes deeper into the bay than the dock, and
   // beside the superstructure (z < 170 in the model) it stays level with the bay.
   const nearCarrier=['undocking','leaving','descending from the carrier','climbing to the carrier','approaching the bay','turning to dock','docking'].includes(pose.state);
   if(nearCarrier)assert.ok(pose.position[0]>=SHUTTLE_ROUTE.dock[0]-1e-6);
   if(nearCarrier&&pose.position[2]<170)assert.ok(Math.abs(pose.position[1]-SHUTTLE_ROUTE.dock[1])<1e-6,`${pose.state}: level beside the superstructure`);
   previous=pose;
  }
  assert.ok(Math.abs(landed-SHUTTLE_FLIGHT.groundSeconds)<.1);
 }
});
