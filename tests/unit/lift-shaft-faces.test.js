import test from 'node:test';
import assert from 'node:assert/strict';
import {browserScenario} from '../../src/game/browser-scenario.js';
import {LIFTS,shaftFaces} from '../../src/levels/high-road.js';
test('the sides of the lifts\' shafts, and only they, are left without the walls\' ornaments',()=>{
 const world=browserScenario({pathname:'/',search:'?layoutSeed=1982'}).world,f=world.features.find(f=>f.kind==='highRoad'),inShaft=shaftFaces(world),at=(x,s)=>({x:f.x+x,s:f.s+s});
 assert.equal(f.angle,0);
 for(const r of LIFTS){
  assert.ok(inShaft({a:at(r.x0,r.s0),b:at(r.x0,r.s1)}));assert.ok(inShaft({a:at(r.x0,r.s1),b:at(r.x1,r.s1)}));
  assert.ok(!inShaft({a:at(r.x1,r.s0),b:at(r.x1+30,r.s0)}));
 }
 assert.ok(!shaftFaces({features:[]})({a:{x:0,s:0},b:{x:1,s:0}}));
});
