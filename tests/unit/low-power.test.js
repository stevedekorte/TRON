import test from 'node:test';
import assert from 'node:assert/strict';
import {AdaptiveAA} from '../../src/rendering/adaptive-aa.js';
import {LOW_POWER,lowPowerDevice,applyLowPowerSettings} from '../../src/rendering/low-power.js';

test('low power caps the quality ladder at 1x and 4x MSAA without POV-Ray, starting at 1x without MSAA, aiming for 30 fps',()=>{
 const aa=new AdaptiveAA([0,2,4,8]);aa.limit(LOW_POWER);
 assert.ok(aa.levels.every(l=>l.ratio<=1&&l.samples<=4&&!l.pov));
 assert.deepEqual(aa.levels.map(l=>[l.ratio,l.samples]),[[.5,0],[.6,0],[.7,0],[.75,0],[.8,0],[.85,0],[.9,0],[.95,0],[1,0],[1,2],[1,4]]);
 assert.deepEqual([aa.quality.ratio,aa.quality.samples],[1,0]);
 aa.reset();assert.deepEqual([aa.quality.ratio,aa.quality.samples],[1,0],'reset keeps the low-power start');
 // 20 fps frames are slow against 30 fps: it steps down; 45 fps frames are not.
 const slow=new AdaptiveAA([0,2,4]);slow.limit(LOW_POWER);let changed=false;
 for(let t=0;t<8;t+=1/20)changed||=slow.sample(1/20);assert.ok(changed&&slow.quality.ratio<1);
 const steady=new AdaptiveAA([0,2,4]);steady.limit(LOW_POWER);
 for(let t=0;t<8;t+=1/45)steady.sample(1/45);assert.deepEqual([steady.quality.ratio,steady.quality.samples],[1,0]);
 const normal=new AdaptiveAA([0,2,4,8]);assert.equal(normal.quality.ratio,1.5,'other devices unchanged');
});

test('low power applies only when flagged, and turns off diffuse shadows and the solar sailer',()=>{
 const config={diffuseGroundShadows:true},sailer={enabled:true};
 delete globalThis.tronLowPower;
 assert.equal(lowPowerDevice(),false);assert.equal(applyLowPowerSettings(config,sailer),false);
 assert.equal(config.diffuseGroundShadows,true);
 globalThis.tronLowPower=true;
 try{assert.equal(applyLowPowerSettings(config,sailer),true);assert.equal(config.diffuseGroundShadows,false);assert.equal(sailer.enabled,false);}
 finally{delete globalThis.tronLowPower;}
});
