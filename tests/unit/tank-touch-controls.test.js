import test from 'node:test';
import assert from 'node:assert/strict';
import {aimAxes,TANK_AIM_PAD} from '../../src/ui/tank-touch-controls.js';

test('the aim pad ignores small drifts, scales with distance, and caps at full rate',()=>{
 assert.deepEqual(aimAxes(0,0),{turret:0,aimPitch:-0});
 assert.equal(aimAxes(TANK_AIM_PAD.deadPixels,0).turret,0);
 const half=(TANK_AIM_PAD.deadPixels+TANK_AIM_PAD.fullPixels)/2;
 assert.ok(Math.abs(aimAxes(half,0).turret-.5)<1e-9);
 assert.equal(aimAxes(TANK_AIM_PAD.fullPixels*3,0).turret,1);
 assert.equal(aimAxes(-TANK_AIM_PAD.fullPixels*3,0).turret,-1);
});
test('sliding up raises the gun and sliding down lowers it',()=>{
 assert.equal(aimAxes(0,-TANK_AIM_PAD.fullPixels).aimPitch,1);
 assert.equal(aimAxes(0,TANK_AIM_PAD.fullPixels).aimPitch,-1);
});
