import test from 'node:test';
import assert from 'node:assert/strict';
import {TANK_CREW,aimingDistance,fireTank} from '../../src/simulation/tank-gunner.js';
import {chamber} from '../../src/canyon/generate.js';
import {TankForce,tanksOf,TANKS} from '../../src/canyon/tanks.js';
import {createCraft} from '../../src/canyon/flight.js';

test('a crew does not fire at anything steeper than its barrel can be raised',()=>{
 const up=40,fired=d=>fireTank({x:0,s:0,cooldown:0,weaponSeed:7,turretHeading:0,yaw:0},{pose:{x:0,s:0,y:2.3,yaw:0,pitch:Math.atan2(up,d)},muzzles:[{x:0,s:0,y:2.3,yaw:0}],aim:{x:0,s:d,y:2.3+up},trackedSeconds:9,clear:()=>true}).length;
 assert.equal(fired(aimingDistance(up)-3),0);assert.ok(fired(aimingDistance(up)+3)>0);
});

test('a canyon tank under a Recognizer backs away until it can aim, then stands and fires',()=>{
 let seen=0,could=0;
 for(let i=1;i<40&&seen<6;i++){
  const piece=chamber(1982,i%8+1,2+Math.floor(i/8)),[own]=tanksOf(piece,1982);if(!own?.run)continue;seen++;
  // Only this chamber, with nothing in the way of its view.
  const around={pieces:new Map([[piece.id,piece]]),near:()=>[],faces:[]},force=new TankForce(1982);force.sync(around);
  const t=force.tanks.get(own.id),from=Math.hypot(t.x-piece.x,t.s-piece.s);
  const e=Object.assign(createCraft({x:t.x,s:t.s,yaw:0}),{y:t.y+TANKS.muzzle.height+22-TANKS.aimAbove,speed:0}),need=aimingDistance(22,TANKS.muzzle.reach);
  let steep=0,shots=0;const far=[];
  for(let k=0;k<60*30;k++){
   force.step(around,e,1/60);e.health=1;steep=Math.max(steep,t.pitch);shots+=force.events.splice(0).filter(v=>v.type==='fire').length;
   if(k>60*20)far.push(Math.hypot(t.x-e.x,t.s-e.s));
  }
  assert.ok(steep<=TANK_CREW.maxPitch+1e-9);
  if(t.backing&&Math.max(...far)<need){assert.equal(shots,0);continue;}   // it has no room
  could++;assert.ok(Math.min(...far)>=need-1,`${Math.min(...far)} of ${need} m`);
  assert.ok(Math.max(...far)-Math.min(...far)<.5,'it stands');assert.ok(shots>0,'it fires');
  assert.ok(Math.abs(Math.hypot(t.x-piece.x,t.s-piece.s)-from)<2,'on its way round the chamber');
 }
 assert.ok(seen>3&&could>3,`${could} of ${seen}`);
});
