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

test('boot warm-up targets Direct3D: every Windows browser, not software or other back ends',async()=>{
 const {direct3DRenderer}=await import('../../src/app/menu-warmup.js');
 const win='Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/154.0.0.0 Safari/537.36';
 assert.equal(direct3DRenderer('ANGLE (NVIDIA, NVIDIA GeForce GTX 1650 SUPER (0x00002187) Direct3D11 vs_5_0 ps_5_0, D3D11)',win),true);
 assert.equal(direct3DRenderer('ANGLE (NVIDIA, NVIDIA GeForce RTX 5080), or similar','Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:161.0) Gecko/20100101 Firefox/161.0'),true,'Firefox hides the back end; Windows means Direct3D');
 assert.equal(direct3DRenderer('ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero)), SwiftShader driver)',win),false);
 assert.equal(direct3DRenderer('ANGLE (Microsoft, Microsoft Basic Render Driver Direct3D11 vs_5_0 ps_5_0, D3D11)',win),false);
 assert.equal(direct3DRenderer('ANGLE (NVIDIA, Vulkan 1.3)',win),false,'a Vulkan back end chosen in flags');
 assert.equal(direct3DRenderer('ANGLE (Apple, ANGLE Metal Renderer: Apple M5 Max, Unspecified Version)','Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)'),false);
 assert.equal(direct3DRenderer('ANGLE (Qualcomm, Adreno (TM) 740, OpenGL ES 3.2)','Mozilla/5.0 (Linux; Android 10; K)'),false);
});
