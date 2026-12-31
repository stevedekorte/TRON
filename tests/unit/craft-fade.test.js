import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {setCraftOpacity} from '../../src/rendering/craft-fade.js';
import {Materialization} from '../../src/rendering/materialization.js';
test('a see-through vehicle stays so for every picture, though its materialization runs before each',()=>{
 const root=new THREE.Group(),material=new THREE.MeshStandardMaterial({side:THREE.DoubleSide}),mesh=new THREE.Mesh(new THREE.BoxGeometry(),material);root.add(mesh);
 const craft={root,rez:new Materialization(root)},children=mesh.children.length;
 setCraftOpacity(craft,.3);const version=material.version;
 // The same opacity twice running: a picture drawn between two steps of the clock.
 for(let i=0;i<5;i++){craft.rez.update(null,null);assert.equal(material.transparent,true);setCraftOpacity(craft,.3);assert.equal(material.opacity,.3);}
 assert.equal(material.version,version,'nothing compiles again');assert.equal(material.forceSinglePass,true);assert.equal(mesh.children.length,children+1);
 setCraftOpacity(craft,1);craft.rez.update(null,null);
 assert.equal(material.transparent,false);assert.equal(material.opacity,1);assert.equal(mesh.renderOrder,0);assert.equal(mesh.children.length,children);
});
test('its ground shadow is drawn before the walls and lifts, which cover it, cloaked or not',()=>{
 const root=new THREE.Group(),shadow=new THREE.ShaderMaterial({depthTest:false});root.add(new THREE.Mesh(new THREE.BoxGeometry(),new THREE.MeshStandardMaterial()),new THREE.Mesh(new THREE.BoxGeometry(),shadow));
 const craft={root,rez:new Materialization(root)};
 for(const opacity of [1,.3,.3,1]){setCraftOpacity(craft,opacity);craft.rez.update(null,null);assert.equal(shadow.transparent,false);}
});
