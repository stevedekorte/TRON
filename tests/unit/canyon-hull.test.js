import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {loadCraft} from '../../src/canyon/craft.js';
import {Hull} from '../../src/canyon/hull.js';
import {createCraft} from '../../src/canyon/flight.js';

globalThis.self??=globalThis;
GLTFLoader.prototype.loadAsync=async function(file){const b=fs.readFileSync(file);return this.parseAsync(b.buffer.slice(b.byteOffset,b.byteOffset+b.length),'');};
const model=await loadCraft(new URL('../../assets/runtime/models/recognizer_canyon_look.glb',import.meta.url).pathname);
// Shots from ahead, straight at a place `x` across and `y` up from the craft's middle.
const scene=(state={},shards=null)=>{const hull=new Hull(model,shards),e=Object.assign(createCraft({x:100,s:50,yaw:0}),{y:30},state);hull.follow(e);return {hull,e,shot:(x,y)=>hull.struck({x:100+x,y:30+y,s:60},{x:100+x,y:30+y,s:40})};};

test('a shell meets the head, the body and the legs, and nothing between or beside them',()=>{
 const {shot}=scene();
 for(const [x,y] of [[0,6],[3,3.5],[-3,3.5],[7,-3],[-7,-3],[0,1.5]])assert.ok(shot(x,y)>.3&&shot(x,y)<.6,`${x}, ${y}`);
 for(const [x,y] of [[0,0],[0,-4],[3,-3],[-3,-6],[8,6.5],[-8,6.5],[0,8]])assert.equal(shot(x,y),null,`${x}, ${y}`);
});
test('folded legs are where they are seen',()=>{
 const {shot}=scene({fold:1});assert.equal(shot(7.9,-3),null);assert.ok([-3,-2,-1,1,2,3].some(x=>shot(x,-3)!==null));
});
test('it tilts with the craft',()=>{
 const {hull,e,shot}=scene();assert.ok(shot(8,3.5)!==null);e.roll=.6;hull.follow(e);hull.follow(e);assert.equal(shot(8,3.5),null);
});
test('neither passes through the other between two steps',()=>{
 const {hull,e}=scene();e.s+=6;hull.follow(e);   // flown over a shell that hardly moved
 assert.ok(hull.struck({x:100,y:33.5,s:53},{x:100,y:33.5,s:52.9})!==null);
});
test('blocks knocked away are met where they are',()=>{
 const {shot}=scene({},{apart:true,pose:(i,_,part)=>{part.position.copy(model.parts[i].centre);part.position.y+=20;part.quaternion.identity();}});
 assert.equal(shot(0,6),null);assert.ok(shot(0,26)!==null);
});
