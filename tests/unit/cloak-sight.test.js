import test from 'node:test';
import assert from 'node:assert/strict';
import {createRun} from '../../src/simulation/run.js';
import {canSeeClu} from '../../src/simulation/recognizers.js';
import {createCarrierSearch,updateCarrierSearch} from '../../src/simulation/carrier-search.js';
import {carrierFor} from '../../src/game/carrier.js';
import {DEFAULT_WORLD} from '../../src/levels/scenario.js';

test('no Recognizer or tank sees a cloaked Clu, near or far, high or low',()=>{
 const run=createRun(1982),sky=run.recognizers[0],ground=run.enemyTanks[0];run.time=10;
 for(const [e,off,y] of [[sky,4,90],[sky,45,90],[sky,4,40],[ground,6,ground.y]]){
  Object.assign(e,{x:run.x,s:run.s+off,y,yaw:0,dormant:false});
  run.cloakUntil=0;assert.ok(canSeeClu(e,run),`seen without it, ${off} m off`);
  run.cloakUntil=Infinity;assert.equal(canSeeClu(e,run),false,`${off} m off`);
 }
});
test('nor do the carrier\'s searchlights',()=>{
 const carrier=carrierFor(DEFAULT_WORLD),follow=cloakUntil=>{
  const run={time:10,x:carrier.startX+carrier.speed*10,s:carrier.s,yaw:0,speed:0,groundY:0,cloakUntil,carrierHealth:100,carrierSearch:createCarrierSearch(),recognizers:[],enemyTanks:[],radio:[]};
  updateCarrierSearch(run,1/60);return run.carrierSearch.lights.some(l=>l.tracking);
 };
 if(carrier.searchlightsEnabled)assert.equal(follow(0),true);
 assert.equal(follow(Infinity),false);
});
