import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {mouseTarget,barrelAimAt} from '../../src/rendering/mouse-target.js';
import {createRun,cannonPose} from '../../src/simulation/run.js';
test('mouse view ray selects nearest visible surface and aims the barrel line at it',()=>{
 const r=createRun();Object.assign(r,{x:0,s:0,yaw:0,turretYaw:.5});
 const box=z=>{const m=new THREE.Mesh(new THREE.BoxGeometry(10,10,2),new THREE.MeshBasicMaterial());m.position.set(0,4,z);return m;};
 const near=box(-20),far=box(-80),hidden=box(-10);hidden.visible=false;
 const v={mouseLook:{yaw:0,pitch:0},camera:new THREE.PerspectiveCamera(),world:{slabs:near,floor:far},carrier:hidden,recognizers:[],enemyTanks:[]};v.camera.position.set(0,4,0);
 v.mouseTarget=mouseTarget(r,v.mouseLook,v.camera,[v.world.slabs,v.world.floor,v.carrier,...v.recognizers.map(c=>c.root),...v.enemyTanks.map(c=>c.root)]);
 const expected=barrelAimAt(r,{x:0,y:4,s:19});
 assert.ok(Math.abs(v.mouseTarget.yaw-expected.yaw)<1e-9);
 const first=v.mouseTarget.yaw;near.visible=false;v.mouseTarget=mouseTarget(r,v.mouseLook,v.camera,[v.world.slabs,v.world.floor,v.carrier,...v.recognizers.map(c=>c.root),...v.enemyTanks.map(c=>c.root)]);assert.notEqual(v.mouseTarget.yaw,first);
 far.visible=false;v.mouseTarget=mouseTarget(r,v.mouseLook,v.camera,[v.world.slabs,v.world.floor,v.carrier,...v.recognizers.map(c=>c.root),...v.enemyTanks.map(c=>c.root)]);assert.ok(Number.isFinite(v.mouseTarget.pitch));assert.ok(Math.abs(v.mouseTarget.yaw)<.001);
});
test('mouse target is fixed by the aimed point, not by where the turret points now',()=>{
 const r=createRun();Object.assign(r,{x:3,s:7,yaw:.3,turretYaw:0});
 const wall=new THREE.Mesh(new THREE.BoxGeometry(200,40,2),new THREE.MeshBasicMaterial());wall.position.set(3,4,-7-25);
 const camera=new THREE.PerspectiveCamera();camera.position.set(3,4,-7);
 const look={yaw:.5,pitch:.05};
 const aims=[0,.6,-1.2,2.5].map(turretYaw=>{r.turretYaw=turretYaw;return mouseTarget(r,look,camera,[wall]);});
 for(const a of aims){assert.ok(Math.abs(a.yaw-aims[0].yaw)<1e-12);assert.ok(Math.abs(a.pitch-aims[0].pitch)<1e-12);}
 // With the turret turned to the answer, the offset barrel's line of fire passes through the aimed point.
 const hit=new THREE.Raycaster(camera.position,new THREE.Vector3(-Math.sin(look.yaw)*Math.cos(look.pitch),Math.sin(look.pitch),-Math.cos(look.yaw)*Math.cos(look.pitch))).intersectObject(wall)[0].point;
 r.turretYaw=aims[0].yaw-r.yaw;const m=cannonPose(r),h=m.yaw,p=aims[0].pitch;
 const d=new THREE.Vector3(-Math.sin(h)*Math.cos(p),Math.sin(p),-Math.cos(h)*Math.cos(p)),o=new THREE.Vector3(m.x,m.y,-m.s);
 const t=hit.clone().sub(o).dot(d);assert.ok(t>0);assert.ok(o.addScaledVector(d,t).distanceTo(hit)<1e-6,'line of fire meets the aimed point');
 assert.ok(Math.abs(look.range-t)<1e-6,'gun marker range matches');
});
