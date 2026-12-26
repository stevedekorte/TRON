import test from 'node:test';
import assert from 'node:assert/strict';
import {BufferGeometry,Float32BufferAttribute,MeshStandardMaterial} from 'three';
import {tagRecognizerTrim,configureRecognizerTrim} from '../../src/rendering/recognizer-trim.js';

const mesh=(name,points)=>({material:{name},geometry:new BufferGeometry().setAttribute('position',new Float32BufferAttribute(points.flat(),3))});
// A strip 0.16 wide and 5 long along x, with a black panel on one side of it.
const a=[0,0,0],b=[5,0,0],c=[0,.16,0],d=[5,.16,0];
test('strip borders move apart from their middle, and the panels sharing them move along',()=>{
 const light=mesh('Light',[a,b,c,b,d,c]),base=mesh('Base',[c,d,[0,4,0]]);
 assert.equal(tagRecognizerTrim([base,light]),2);
 const offsets=m=>[...m.geometry.attributes.trimOffset.array].map(v=>+v.toFixed(3));
 assert.deepEqual(offsets(light),[0,-.08,0, 0,-.08,0, 0,.08,0, 0,-.08,0, 0,.08,0, 0,.08,0]);
 assert.deepEqual(offsets(base),[0,.08,0, 0,.08,0, 0,0,0]);
});
test('it extends the materials\' own shader changes; only the strips dim',()=>{
 for(const name of ['Base','Light']){
  const m=new MeshStandardMaterial({name});let earlier=0;m.onBeforeCompile=()=>{earlier++;};
  configureRecognizerTrim(m);
  const shader={uniforms:{},vertexShader:'#include <begin_vertex>',fragmentShader:'#include <emissivemap_fragment>'};
  m.onBeforeCompile(shader);
  assert.equal(earlier,1);assert.match(shader.vertexShader,/trimOffset\*vTrimWiden/);assert.equal(/dim/.test(shader.fragmentShader),name==='Light');
  assert.ok(shader.uniforms.trimViewportHeight&&shader.uniforms.trimMinHalfWidth);
 }
});
