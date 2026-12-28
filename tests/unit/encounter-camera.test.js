import test from 'node:test';
import assert from 'node:assert/strict';
import {Vector3} from 'three';
import {CameraRig} from '../../src/rendering/camera-rig.js';
import {config} from '../../src/game/config.js';
// Clu at (0, 0) facing away from the Recognizer, his turret turned back at it.
function chase({distance,y=88,wall=null,seconds=3}){
 const seen={clear:true},world={lineOfSight:()=>seen.clear,wallIntersection:(a,b)=>wall===null||b.s>=-wall?null:Math.max(0,Math.min(1,(a.s+wall)/(a.s-b.s)))};
 const rig=new CameraRig(world);rig.camera.aspect=16/9;
 const e={id:3,x:0,s:distance,y,state:'pursue'},run={x:0,s:0,yaw:Math.PI,turretYaw:Math.PI,speed:22,time:0,impact:0,recognizers:[e],enemyTanks:[],gunner:false,gunnerZoom:0,aimPitch:0};
 const step=n=>{for(let i=0;i<n*60;i++){rig.begin(run,1/60,'running');rig.update(run,run,1,1/60,'running',{x:0,s:0,yaw:run.yaw,turretYaw:run.turretYaw});}
  rig.camera.updateMatrixWorld();rig.camera.matrixWorldInverse.copy(rig.camera.matrixWorld).invert();
  const at=(x,s,h)=>new Vector3(x,h,-s).project(rig.camera).y;return {crown:at(0,e.s,e.y+5),tank:at(0,0,2),fov:rig.camera.fov};};
 return {step,run,seen,rig,first:step(seconds)};
}
test('a Recognizer behind the fleeing tank stays in the picture, near and far, with the tank',()=>{
 for(const distance of [70,90,110,125,140,160,200]){const {crown,tank}=chase({distance}).first;assert.ok(crown<.95&&crown>0,`${distance} m: ${crown}`);assert.ok(tank>-1,`${distance} m: tank ${tank}`);}
});
test('with a wall close behind the camera it stays in the picture too',()=>{
 for(const distance of [90,130]){const {crown}=chase({distance,wall:9}).first;assert.ok(crown<.97,`${distance} m: ${crown}`);}
});
test('the view holds when something comes between for a moment, and then settles back',()=>{
 const c=chase({distance:130});c.seen.clear=false;const held=c.step(.4),later=c.step(4);
 assert.ok(Math.abs(held.crown-c.first.crown)<.02);assert.ok(later.crown>1);assert.ok(Math.abs(later.fov-config.fov)<.1);
});
