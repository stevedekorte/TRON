import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {tracesTower} from '../../src/rendering/graphics-kind.js';
import {drawUnseen} from '../../src/rendering/shader-warmup.js';
const windows='Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/159.0.0.0',mac='Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Chrome/159.0.0.0';
test('the MCP tower is ray-cast except on Direct3D, software rendering, and after a loss while loading',()=>{
  const search='',amd='ANGLE (AMD, Radeon RX 5500 XT (0x00007340) Direct3D11 vs_5_0 ps_5_0, D3D11)',m1='ANGLE (Apple, ANGLE Metal Renderer: Apple M1, Unspecified Version)';
  assert.equal(tracesTower({renderer:amd,userAgent:windows,search}),false);
  assert.equal(tracesTower({renderer:'',userAgent:windows,search}),false);
  assert.equal(tracesTower({renderer:'Google SwiftShader',userAgent:mac,search}),false);
  assert.equal(tracesTower({renderer:m1,userAgent:mac,search}),true);
  assert.equal(tracesTower({renderer:m1,userAgent:mac,gentle:true,search}),false);
  assert.equal(tracesTower({renderer:amd,userAgent:windows,search:'?tower=ray'}),true);
});
test('drawing unseen draws only what it is given, hidden or not, lit, and leaves everything as it was',()=>{
  const scene=new THREE.Scene(),camera=new THREE.PerspectiveCamera(),group=new THREE.Group(),mesh=new THREE.Mesh(),other=new THREE.Mesh(),light=new THREE.PointLight();
  group.visible=false;group.add(mesh);scene.add(group,other,light);let drawn=null,target='game';
  const renderer={shadowMap:{autoUpdate:true,needsUpdate:true},getRenderTarget:()=>target,setRenderTarget:t=>{target=t;},render(s,c){drawn=[];s.traverseVisible(o=>{if((o.isMesh||o.isLight)&&o.layers.test(c.layers))drawn.push(o);});assert.equal(target,'tiny');assert.equal(this.shadowMap.autoUpdate,false);}};
  const before=[camera,mesh,other,light].map(o=>o.layers.mask);
  drawUnseen(renderer,[mesh],camera,scene,'tiny');
  assert.deepEqual(drawn,[mesh,light]);assert.deepEqual([camera,mesh,other,light].map(o=>o.layers.mask),before);
  assert.equal(group.visible,false);assert.equal(mesh.frustumCulled,true);assert.equal(target,'game');assert.deepEqual(renderer.shadowMap,{autoUpdate:true,needsUpdate:true});
});
