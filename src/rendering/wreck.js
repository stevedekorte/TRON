// Draws the wrecked Recognizer in Clu's maze (src/simulation/wreck.js): the canyons' craft, its blocks lying in
// rubble as at the start of that game's opening (src/canyon/opening.js). When Clu gets there a round wall and a rim
// rise out of the floor about it, and it comes together as there; then they sink, and he flies it.
import * as T from 'three';
import craftUrl from '../../assets/runtime/models/recognizer_canyon_look.glb?url';
import {loadCraft,stageCraft,poseCraft} from '../canyon/craft.js';
import {OPENING,poseOpening,openingLight,openingLit,openingView,risen} from '../canyon/opening.js';
import {moundMesh,roundWallMesh} from '../canyon/mesh.js';
import {WRECK,RISE_SECONDS,createWreck,wreckCraft,flownCraft,wreckRising,openingTime,craftScale} from '../simulation/wreck.js';
import {CAMERA} from '../canyon/camera.js';
import {mouthOf,intoCanyon} from '../levels/canyon-mouth.js';
import {CRUSH} from '../simulation/crush.js';
const HEAP_SEED=7,MOUND=Object.freeze({height:7,radius:28,above:.2}),   // m; its blocks: that much over the rubble round them
 RIM=Object.freeze({radius:32,height:8.2}),
 VIEW=Object.freeze({wall:9,enter:1.3,canyon:Object.freeze([-260,120])});   // the camera stays so far inside the wall, m; it gets there from Clu's tank in, s
// Near the top of the rubble that far from the middle (src/canyon/mesh.js, heap).
const rubbleTop=d=>MOUND.height-2.2-(MOUND.height+1)*(d/MOUND.radius)**2;
const ease=T.MathUtils.smoothstep;
export class Wreck{
 constructor(craft=null){Object.assign(this,{craft,wall:null,from:null});}
 static async create(scene,world){
  if(!createWreck(world))return new Wreck();
  const craft=await loadCraft(craftUrl),wreck=new Wreck(craft);
  poseOpening(craft,0,HEAP_SEED);
  // How much higher each lies than in the pit, where the rubble is lower.
  wreck.lift=craft.parts.map(({part})=>Math.max(.8,rubbleTop(Math.hypot(part.position.x,part.position.z))+MOUND.above)-part.position.y);
  wreck.mound=moundMesh(MOUND.height,MOUND.radius);wreck.scene=scene;
  craft.root.name='Wrecked Recognizer';wreck.mound.name='Rubble';scene.add(wreck.mound,craft.root);
  return wreck;
 }
 /** The wall for this game's clearing. */
 wallFor(w,yaw){
  if(this.wall?.userData.key===w.site)return this.wall;
  if(this.wall){this.wall.removeFromParent();for(const o of this.wall.children)o.geometry.dispose();}
  this.wall=roundWallMesh(w.radius,WRECK.wall.height,RIM,yaw);this.wall.userData.key=w.site;this.wall.name='Round wall';this.scene.add(this.wall);return this.wall;
 }
 /** `pose`: of the craft Clu flies, between two steps. */
 update(run,camera,visible,pose=null){
  if(!this.craft)return;
  const w=run.wreck,{root,parts}=this.craft;
  root.visible=this.mound.visible=visible&&!!w;if(!root.visible){if(this.wall)this.wall.visible=false;return;}
  this.mound.position.set(w.x,0,-w.s);
  const yaw=w.craft==null?0:this.yaw??=pose?.yaw??0;if(w.craft==null)this.yaw=null;
  // The wall: made while Clu drives up, so that it isn't felt.
  const near=w.reachedAt==null&&Math.hypot(run.x-w.x,run.s-w.s)<160,age=w.reachedAt==null?0:run.time-w.reachedAt,W=WRECK.wall;
  if(near||w.reachedAt!=null&&!this.wall)this.wallFor(w,0);
  if(this.wall){
   const end=w.flownAt==null?RISE_SECONDS:w.flownAt-w.reachedAt,up=ease(age,0,WRECK.wallSeconds)*(1-ease(age,end-W.sinkFrom,end-W.sinkFrom+W.sinkSeconds));
   this.wall.visible=w.reachedAt!=null&&up>0;this.wall.position.set(w.x,-(W.height+1)*(1-up),-w.s);
  }
  const e=w.craft==null?null:wreckCraft(run);
  if(w.craft!=null&&!e){root.visible=false;return;}
  if(!e||wreckRising(run)){
   const t=w.reachedAt==null?0:openingTime(run),k=e?craftScale(run,e):1;
   poseOpening(this.craft,t,HEAP_SEED);
   parts.forEach((p,i)=>{p.part.position.y+=this.lift[i]*(1-Math.min(1,p.joined*2))*(1-ease(t,0,4));});
   root.position.set(w.x,risen(t).y*k,-w.s);root.rotation.set(0,(e?.yaw??0)+(e?risen(t).turn:OPENING.turn),0);root.scale.setScalar(k);
   stageCraft(this.craft,openingLit(t),openingLight(e?.yaw??0),camera);return;
  }
  const p=pose??e,k=craftScale(run,e);
  poseCraft(this.craft,null,1,p.fold||0);
  root.position.set(p.x,p.y-CRUSH.soleHeight+WRECK.halfHeight*k,-p.s);root.rotation.set(p.pitch||0,p.yaw,p.roll||0,'YXZ');root.scale.setScalar(k);
  if(this.craft.stage.value)stageCraft(this.craft,0);
 }
 /** Into the canyon the view passes to that of its own game (src/canyon/camera.js), so that nothing jumps where that takes over. */
 follow(run,camera,{look,pose,yaw}){
  const mouth=mouthOf(run.world);if(!flownCraft(run)||!mouth||!pose)return false;
  const at=intoCanyon(mouth,pose),k=Math.abs(at.off)<60?ease(at.along,...VIEW.canyon):0;if(k<=0)return false;
  const C=CAMERA,y=pose.y-CRUSH.soleHeight+WRECK.halfHeight,way=yaw??pose.yaw,bx=Math.sin(way),bz=Math.cos(way);
  camera.position.lerp(new T.Vector3(pose.x+bx*C.back,Math.max(y+2,Math.min(C.ceiling,y+C.up)),-pose.s+bz*C.back),k);
  camera.lookAt(look.clone().lerp(new T.Vector3(pose.x-bx*C.ahead,y+5,-pose.s-bz*C.ahead),k));
  camera.fov+=(C.fov-camera.fov)*k;camera.updateProjectionMatrix();camera.updateMatrixWorld();return true;
 }
 /** While it comes together: the opening's view, from wherever the camera was. `behind`: where the game's own camera would be. */
 view(run,camera,behind){
  if(!this.craft||!run.wreck)return false;
  if(!wreckRising(run)){this.from=null;return this.follow(run,camera,behind);}
  const e=wreckCraft(run);if(!e)return false;
  this.from??={position:camera.position.clone(),turn:camera.quaternion.clone()};
  const w=run.wreck,t=openingTime(run),look=new T.Vector3(),at=new T.Vector3(w.x,risen(t).y*craftScale(run,e),-w.s);
  openingView(t,at,e.yaw,behind,camera.position,look,Math.min(1,(w.radius-VIEW.wall)/OPENING.camera.distance));
  camera.lookAt(look);
  const k=ease(run.time-w.reachedAt,0,VIEW.enter);
  if(k<1){camera.position.lerpVectors(this.from.position,camera.position.clone(),k);camera.quaternion.slerpQuaternions(this.from.turn,camera.quaternion.clone(),k);}
  camera.updateMatrixWorld();return true;
 }
}
