import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {warmupTasks} from '../../src/rendering/shader-warmup.js';
test('warm-up compiles one representative per material and object variant, hidden objects included',()=>{
 const root=new THREE.Group(),geometry=new THREE.BoxGeometry(),a=new THREE.MeshStandardMaterial(),b=new THREE.MeshBasicMaterial();
 const hidden=new THREE.Group();hidden.visible=false;root.add(hidden);
 const m1=new THREE.Mesh(geometry,a),m2=new THREE.Mesh(geometry,a),m3=new THREE.Mesh(geometry,b),m4=new THREE.Mesh(geometry,a);m4.receiveShadow=true;
 const inst=new THREE.InstancedMesh(geometry,a,4);
 root.add(m1,m2);hidden.add(m3,m4,inst,new THREE.Group());
 const names=new Map([[m1,"m1"],[m2,"m2"],[m3,"m3"],[m4,"m4"],[inst,"inst"]]);
 assert.deepEqual(warmupTasks(root).map(o=>names.get(o)),["m3","m4","inst","m1"]);
 assert.deepEqual(warmupTasks(null),[]);
});
