// The endless canyon's tanks: the models, lights, shells and break-up of Clu's game
// (src/rendering), with the canyon's own cast shadows in place of those painted on its floor.
import * as T from 'three';
import {createTank,cloneEnemyTank} from '../rendering/models.js';
import {createBossTank} from '../rendering/boss-tank.js';
import {EnemyBolts} from '../rendering/clu-cannon-bolts.js';
import {createGameLights} from '../rendering/game-lighting.js';

const LOOK=Object.freeze({flash:0xffe2b0,burstSeconds:.35,halo:Object.freeze({color:0xff9a50,size:4.5,opacity:.5})});
// Clu's game lets bright things glow (bloom); here a soft disc behind each shell does.
function haloTexture(){
 const n=64,data=new Uint8Array(n*n*4);
 for(let y=0;y<n;y++)for(let x=0;x<n;x++){const v=Math.round(255*(1-Math.min(1,Math.hypot(x-n/2+.5,y-n/2+.5)/(n/2)))**2.5),i=(y*n+x)*4;data[i]=data[i+1]=data[i+2]=v;data[i+3]=255;}
 const t=new T.DataTexture(data,n,n);t.magFilter=t.minFilter=T.LinearFilter;t.needsUpdate=true;return t;
}
function prepare(tank){
 const painted=[];
 tank.root.traverse(o=>{if(o.isMesh&&o.material.isShaderMaterial&&!o.material.depthTest)painted.push(o);else if(o.isMesh&&!o.material.isMeshBasicMaterial)o.castShadow=o.receiveShadow=true;});
 for(const o of painted){o.removeFromParent();o.material.dispose();}
 return tank;
}
export async function loadTanks(){const [tank,superTank]=await Promise.all([createTank(),createBossTank()]);return {tank:prepare(tank),superTank:prepare(superTank)};}
export class TankView{
 constructor(scene,models){
  Object.assign(this,{scene,models,shown:new Map(),spare:{tank:[],superTank:[]},bursts:[],halos:[],shells:new EnemyBolts(scene)});
  scene.add(createGameLights({key:false}));
  this.burst=new T.IcosahedronGeometry(1,0);
  this.halo=new T.SpriteMaterial({map:haloTexture(),color:LOOK.halo.color,opacity:LOOK.halo.opacity,blending:T.AdditiveBlending,transparent:true,depthWrite:false,toneMapped:false});
  // The break-up brings a physics engine with it: fetched meanwhile, not waited for.
  void Promise.all([import('../rendering/breakup.js'),import('../simulation/debris-physics-js.js')]).then(([{Breakups},{JavascriptDebrisPhysics}])=>{
   this.physics=new JavascriptDebrisPhysics((x,s)=>this.under(x,s));this.breakups=new Breakups(scene,{nearbyWalls:()=>[]},this.physics);
  }).catch(e=>console.warn('No break-up',e));
  this.decks=[];
 }
 // What a wreck comes to rest on: the bridge it stood on; the floor is always there.
 under(){return this.decks;}
 take(kind){
  const v=this.spare[kind].pop()??cloneEnemyTank(this.models[kind]);v.kind=kind;v.root.visible=true;this.scene.add(v.root);return v;
 }
 pose(v,t,origin){
  v.root.position.set(t.x-origin.x,t.y,-(t.s-origin.s));v.root.rotation.set(0,t.yaw,0);
  v.turret.rotation.y=t.turretYaw;v.barrel.rotation.x=t.pitch;v.barrel.position.z=t.recoil*.35;v.flash.visible=t.recoil>.75;
 }
 event(e,origin,around){
  if(e.type==='fire')return;
  if(e.type==='crush'){
   const v=this.shown.get(e.tank.id)??this.take(e.tank.boss?'superTank':'tank');this.pose(v,{...e.tank,recoil:0},origin);
   if(this.breakups){
    this.decks=around.near(e.x,e.s,1).flatMap(p=>p.solids).filter(b=>b.bridge&&Math.abs(b.y1-e.y)<.5).map(b=>deck(b,origin));
    const x=e.x-origin.x,s=e.s-origin.s;
    this.breakups.spawn(v,{subject:'enemyTank',x,y:e.y,s,yaw:e.tank.yaw,turretYaw:e.tank.turretYaw,vx:0,vs:0,hit:{x,y:e.y+2,z:-s}});
    for(const {group} of this.breakups.bursts.at(-1)?.pieces??[]){const painted=[];group.traverse(o=>{if(o.name==='debris-ground-shadow')painted.push(o);else if(o.isMesh)o.castShadow=true;});for(const o of painted)o.removeFromParent();}
   }
   this.put(e.tank.id,v);return;
  }
  const mesh=new T.Mesh(this.burst,new T.MeshBasicMaterial({color:LOOK.flash,transparent:true,fog:false,toneMapped:false}));mesh.userData={at:e,time:0,size:e.craft?2.6:1.5};this.scene.add(mesh);this.bursts.push(mesh);
 }
 put(id,v){this.scene.remove(v.root);this.shown.delete(id);this.spare[v.kind].push(v);}
 /** The scene's middle has moved: what is in flight there goes. */
 moved(){this.breakups?.clear();}
 update(force,origin,dt){
  for(const [id,v] of this.shown)if(!force.tanks.has(id))this.put(id,v);
  for(const [id,t] of force.tanks){let v=this.shown.get(id);if(!v)this.shown.set(id,v=this.take(t.boss?'superTank':'tank'));this.pose(v,t,origin);}
  this.shells.update(force.bolts,origin);
  while(this.halos.length<force.bolts.length){const h=new T.Sprite(this.halo);h.scale.setScalar(LOOK.halo.size);this.scene.add(h);this.halos.push(h);}
  this.halos.forEach((h,i)=>{const b=force.bolts[i];h.visible=!!b;if(b)h.position.set(b.x-origin.x,b.y,-(b.s-origin.s));});
  if(dt){this.physics?.update(dt);this.breakups?.update(dt);}
  this.bursts=this.bursts.filter(mesh=>{
   const u=mesh.userData;u.time+=dt;const k=u.time/LOOK.burstSeconds;if(k>=1){this.scene.remove(mesh);mesh.material.dispose();return false;}
   mesh.position.set(u.at.x-origin.x,u.at.y,-(u.at.s-origin.s));mesh.scale.setScalar(u.size*(.4+k));mesh.rotation.set(k*2,k*3,0);mesh.material.opacity=1-k;return true;
  });
 }
}
// A bridge as the debris meets it: a wall as high as its top, its edges facing outward.
function deck(b,origin){
 let p=b.points.map(v=>({x:v.x-origin.x,s:v.s-origin.s})),area=0;p.forEach((v,i)=>{const w=p[(i+1)%4];area+=v.x*w.s-w.x*v.s;});if(area<0)p=p.reverse();
 return {height:b.y1,edges:p.map((a,i)=>({a,b:p[(i+1)%4]}))};
}
