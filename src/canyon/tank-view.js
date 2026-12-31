// The endless canyon's tanks: the models, lights, shells, impacts, glow and break-up of Clu's
// game (src/rendering), with the canyon's own cast shadows in place of those painted on its floor.
import * as T from 'three';
import {createTank,cloneEnemyTank} from '../rendering/models.js';
import {createBossTank} from '../rendering/boss-tank.js';
import {EnemyBolts} from '../rendering/clu-cannon-bolts.js';
import {SurfaceImpacts} from '../rendering/surface-impacts.js';
import {ImpactFragments} from '../rendering/impact-fragments.js';
import {glowing} from '../rendering/glow-overlay.js';
import {landing} from './flight.js';
import {LaserDot} from '../rendering/laser-dot.js';
import {TANKS,blocked,met} from './tanks.js';
import {createGameLights} from '../rendering/game-lighting.js';

function prepare(tank){
 const painted=[];
 tank.root.traverse(o=>{if(o.isMesh&&o.material.isShaderMaterial&&!o.material.depthTest)painted.push(o);else if(o.isMesh&&!o.material.isMeshBasicMaterial)o.castShadow=o.receiveShadow=true;});
 for(const o of painted){o.removeFromParent();o.material.dispose();}
 return tank;
}
export async function loadTanks(){const [tank,superTank]=await Promise.all([createTank(),createBossTank()]);return {tank:prepare(tank),superTank:prepare(superTank)};}
export class TankView{
 /** `craft`: the Recognizer's model, for shells to burst on. */
 constructor(scene,models,craft){
  Object.assign(this,{scene,models,craft,shown:new Map(),spare:{tank:[],superTank:[]},shells:new EnemyBolts(scene),impacts:new SurfaceImpacts(scene),fragments:new ImpactFragments(scene),dot:new LaserDot(scene)});
  glowing(this.shells.mesh);glowing(this.fragments.mesh);glowing(this.dot.mesh);this.down=new T.Raycaster();
  scene.add(createGameLights({key:false}));
  // The break-up brings a physics engine with it: fetched meanwhile, not waited for.
  void Promise.all([import('../rendering/breakup.js'),import('../simulation/debris-physics-js.js')]).then(([{Breakups},{JavascriptDebrisPhysics}])=>{
   this.physics=new JavascriptDebrisPhysics((x,s)=>this.under(x,s));this.breakups=new Breakups(scene,{nearbyWalls:()=>[]},this.physics);
  }).catch(e=>console.warn('No break-up',e));
  this.decks=[];
 }
 // What a wreck comes to rest on: the bridge it stood on; the floor is always there.
 under(){return this.decks;}
 take(kind){
  const v=this.spare[kind].pop()??cloneEnemyTank(this.models[kind]);v.kind=kind;v.root.visible=true;glowing(v.flash);this.scene.add(v.root);return v;
 }
 pose(v,t,origin){
  v.root.position.set(t.x-origin.x,t.y,-(t.s-origin.s));if(t.tumble)v.root.quaternion.copy(t.tumble);else v.root.rotation.set(0,t.yaw,0);
  v.turret.rotation.y=t.turretYaw;v.barrel.rotation.x=t.pitch;v.barrel.position.z=t.recoil*.35;v.flash.visible=t.recoil>.75;
 }
 event(e,origin,around){
  if(e.type==='fire')return;
  if(e.type==='crush'){
   const v=this.shown.get(e.tank.id)??this.take(e.tank.boss?'superTank':'tank');this.pose(v,{...e.tank,recoil:0},origin);
   if(this.breakups){
    this.decks=around.near(e.x,e.s,1).flatMap(p=>p.solids).filter(b=>(b.bridge||b.ledge)&&Math.abs(b.y1-e.y)<.5).map(b=>deck(b,origin));
    const x=e.x-origin.x,s=e.s-origin.s;
    this.breakups.spawn(v,{subject:'enemyTank',x,y:e.y,s,yaw:e.tank.yaw,turretYaw:e.tank.turretYaw,vx:0,vs:0,hit:{x,y:e.y+2,z:-s}});
    const burst=this.breakups.bursts.at(-1);if(burst)glowing(burst.flash);
    for(const {group} of this.breakups.bursts.at(-1)?.pieces??[]){const painted=[];group.traverse(o=>{if(o.name==='debris-ground-shadow')painted.push(o);else if(o.isMesh)o.castShadow=true;});for(const o of painted)o.removeFromParent();}
   }
   this.put(e.tank.id,v);return;
  }
  // A shell's: on the Recognizer, where it meets the model; or on the canyon.
  const at={type:'hit',x:e.x-origin.x,y:e.y,s:e.s-origin.s},from={x:e.from.x-origin.x,y:e.from.y,z:-(e.from.s-origin.s)};
  if(!e.craft)this.impact({...at,normal:e.normal});
  else if(!this.impact({...at,shotFrom:from},this.craft))this.impact({...at,normal:new T.Vector3(from.x-at.x,from.y-at.y,from.z+at.s)});
  this.fragments.spawn(at);
 }
 impact(event,object){
  if(!this.impacts.spawn(event,object))return false;
  const {mesh,sparks}=this.impacts.effects.at(-1).effect;glowing(mesh);glowing(sparks);return true;
 }
 /** The Recognizer's end: the same blast as when one is shot down in Clu's game, before it, facing the camera. */
 lost(craft,origin,camera){
  const at=new T.Vector3(craft.x-origin.x,craft.y,-(craft.s-origin.s)),normal=camera.position.clone().sub(at).normalize();at.addScaledVector(normal,9);
  this.impact({x:at.x,y:at.y,s:-at.z,normal});
 }
 /** Whether there is anything to draw on the glow layer. */
 get glows(){return this.dot.visible||this.shells.mesh.count>0||this.impacts.effects.length>0||this.fragments.particles.length>0||!!this.breakups?.bursts.some(b=>b.flash.visible)||[...this.shown.values()].some(v=>v.flash.visible);}
 /** With a tank near, a laser dot where a stomp begun now would land (straight below it, if it hardly moves): on the floor, a bridge, or the tank itself. */
 sight(craft,force,around,origin,camera){
  this.dot.hide();if(craft.lost||craft.apart)return;
  let near=false,over=null;const at=landing(around,craft),wall=blocked(around,craft,{...at,y:craft.y});
  if(wall!==null){at.x=craft.x+(at.x-craft.x)*wall;at.s=craft.s+(at.s-craft.s)*wall;}   // no farther than a wall in its way
  for(const [id,t] of force.tanks){const d=Math.hypot(t.x-craft.x,t.s-craft.s);if(d<TANKS.sight)near=true;if(Math.hypot(t.x-at.x,t.s-at.s)<TANKS.muzzle.reach+2&&t.y<craft.y)over=this.shown.get(id);}
  if(!near)return;
  const x=at.x-origin.x,z=-(at.s-origin.s),surface=met(around,{...at,y:craft.y},{...at,y:-1});if(!surface)return;
  let y=craft.y-(craft.y+1)*surface.t;
  if(over){over.root.updateMatrixWorld(true);this.down.set(new T.Vector3(x,craft.y,z),new T.Vector3(0,-1,0));y=Math.max(y,this.down.intersectObject(over.root,true)[0]?.point.y??y);}
  this.dot.show(x,y,z,camera);
 }
 put(id,v){this.scene.remove(v.root);this.shown.delete(id);this.spare[v.kind].push(v);}
 /** The scene's middle has moved: what is in flight there goes. */
 moved(){this.breakups?.clear();this.impacts.clear();this.fragments.clear();}
 update(force,origin,dt){
  for(const [id,v] of this.shown)if(!force.tanks.has(id))this.put(id,v);
  for(const [id,t] of force.tanks){let v=this.shown.get(id);if(!v)this.shown.set(id,v=this.take(t.boss?'superTank':'tank'));this.pose(v,t,origin);}
  this.shells.update(force.bolts,origin);
  if(dt){this.physics?.update(dt);this.breakups?.update(dt);}
  this.impacts.update(dt);this.fragments.update(dt);
 }
}
// A bridge as the debris meets it: a wall as high as its top, its edges facing outward.
function deck(b,origin){
 let p=b.points.map(v=>({x:v.x-origin.x,s:v.s-origin.s})),area=0;p.forEach((v,i)=>{const w=p[(i+1)%p.length];area+=v.x*w.s-w.x*v.s;});if(area<0)p=p.reverse();
 return {height:b.y1,edges:p.map((a,i)=>({a,b:p[(i+1)%p.length]}))};
}
