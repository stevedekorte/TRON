import test from 'node:test';
import assert from 'node:assert/strict';
import {Vector3} from 'three';
import {CameraRig} from '../../src/rendering/camera-rig.js';
import {createRun,updateWeapons} from '../../src/simulation/run.js';
import {attachWorld} from '../../src/levels/scenario.js';
import {barrelAimAt} from '../../src/rendering/mouse-target.js';

const degrees=Math.PI/180;
function sight(state){
 const run=createRun();Object.assign(run,{x:-5000,s:-5000,gunner:true,recognizers:[],enemyTanks:[],impact:0,...state});
 const rig=new CameraRig({wallIntersection:()=>null,lineOfSight:()=>true});
 for(let i=0;i<90;i++){rig.begin(run,1/60,'running');rig.update(run,run,1,1/60,'running',run);}   // past the move into the turret
 return {run,eye:rig.camera.position.clone(),ahead:rig.camera.getWorldDirection(new Vector3())};
}
/** How far the shells' middle passes from the line down the centre of the sight, in m. */
function miss({run,eye,ahead}){
 updateWeapons(run,{fire:true},0);assert.ok(run.projectiles.length);
 const middle=k=>run.projectiles.reduce((sum,p)=>sum+p[k],0)/run.projectiles.length;
 const from=new Vector3(middle('x'),middle('y'),-middle('s')).sub(eye),path=new Vector3(middle('vx'),middle('vy'),-middle('vs')).normalize();
 assert.ok(path.distanceTo(ahead)<1e-6,'parallel');
 return from.sub(ahead.clone().multiplyScalar(from.dot(ahead))).length();
}
test('shells fly along the centre of the turret sight, whichever way hull and turret face',()=>{
 for(const boss of [false,true])for(const yaw of [0,1,-2.5])for(const turretYaw of [0,.8,-2])for(const pitch of [-20,-8,0,5,9])
  assert.ok(miss(sight({boss,yaw,turretYaw,aimPitch:pitch*degrees}))<.01,`boss ${boss}, ${yaw}, ${turretYaw}, ${pitch}°`);
});
test('the sight stays above the floor when aimed high',()=>{
 for(const boss of [false,true])assert.ok(sight({boss,aimPitch:45*degrees}).eye.y>.6);
});
test('mouse aim allows for the height Clu stands at',()=>{
 const world={surfaceAt:(x,s,y)=>y};
 const at=y=>barrelAimAt(attachWorld({x:0,s:0,yaw:0,turretYaw:0,groundY:y},world),{x:0,y:y+10,s:200}).pitch;
 assert.ok(Math.abs(at(54)-at(0))<1e-9);
});
