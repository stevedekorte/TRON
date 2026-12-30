// The small glowing fragments thrown up by a hit, and sparks from damaged parts.
import * as T from 'three';
export const IMPACT_FRAGMENTS=Object.freeze({capacity:140,color:0xf67556,brightness:1.6,gravity:14});
const F=IMPACT_FRAGMENTS;
export class ImpactFragments{
 constructor(scene){
  this.mesh=new T.InstancedMesh(new T.BoxGeometry(1,1,1),new T.MeshBasicMaterial({color:new T.Color(F.color).multiplyScalar(F.brightness)}),F.capacity);
  this.mesh.frustumCulled=false;this.mesh.count=0;scene.add(this.mesh);this.particles=[];this.pose=new T.Object3D();
 }
 add(particle){if(this.particles.length<F.capacity)this.particles.push({age:0,...particle});}
 /** At a hit (or, more and larger, where something was destroyed): x, y, s as in the simulation. */
 spawn({type,x,y,s}){
  const destroyed=type==='destroyed';
  for(let i=0;i<(destroyed?80:12);i++)this.add({x,y,z:-s,
   vx:Math.sin(i*5.7)*(destroyed?20:8),vy:5+(i%9)*1.8,vz:Math.cos(i*8.3)*18,
   life:1+(i%7)*.23,scale:destroyed?.8+(i%4)*.5:.25});
 }
 update(dt){
  this.particles=this.particles.filter(p=>p.age<p.life);this.mesh.count=this.particles.length;
  this.particles.forEach((p,i)=>{
   p.age+=dt;p.x+=p.vx*dt;p.y+=p.vy*dt;p.z+=p.vz*dt;p.vy-=dt*F.gravity;
   this.pose.position.set(p.x,Math.max(.1,p.y),p.z);this.pose.rotation.set(p.age*3,i+p.age,p.age*2);
   this.pose.scale.setScalar(p.scale*Math.max(.02,1-p.age/p.life));this.pose.updateMatrix();this.mesh.setMatrixAt(i,this.pose.matrix);
  });
  this.mesh.instanceMatrix.needsUpdate=true;
 }
 clear(){this.particles.length=0;this.mesh.count=0;}
}
