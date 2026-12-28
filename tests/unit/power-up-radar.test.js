import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {PowerUps,radarMark} from '../../src/rendering/power-ups.js';

test('radar marks the power-ups that are left, within range, and only while it lasts',()=>{
 const scene=new THREE.Scene(),view=new PowerUps(scene),at=new THREE.Vector3(0,5,0);
 const run={time:10,powerUps:[{id:0,kind:'repair',x:0,s:100,takenAt:null},{id:1,kind:'cloak',x:0,s:2000,takenAt:null},{id:2,kind:'radar',x:50,s:0,takenAt:9.8}]};
 const marks=()=>view.items.map(i=>i.mark.visible);
 view.update(run,0,true);assert.deepEqual(marks(),[false,false,false]);
 view.update(run,0,true,at);assert.deepEqual(marks(),[true,false,false]);
 view.update(run,0,true,new THREE.Vector3(0,5,500));assert.equal(view.items[0].mark.visible,true);assert.equal(view.items[0].mark.getWorldScale(new THREE.Vector3()).x,1);
 view.update(run,0,true,at);
 view.update(run,0,true);assert.deepEqual(marks(),[false,false,false]);
 view.dispose();assert.equal(scene.children.length,0);
});
test('a mark dims with distance, and stays at the power-up\'s true size',()=>{
 const near=radarMark(20),far=radarMark(650);
 assert.deepEqual(near,{opacity:1});
 assert.ok(far.opacity<.4&&far.opacity>=.25);assert.equal(radarMark(701),null);
});
