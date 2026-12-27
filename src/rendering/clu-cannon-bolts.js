import * as T from 'three';
import {CLU_WEAPON} from '../game/config.js';
// Tank shots as in the film (6:21, from Clu's sight, frame by frame): a solid pale caret, thick
// and swept back like an arrowhead, and behind it a streak of copies of itself, close enough to
// overlap, so that its edge is stepped like a saw. Sizes in m.
export const CLU_BOLT=Object.freeze({
 capacity:80,
 widthMeters:1,riseMeters:.42,thicknessMeters:.17,   // the caret: its span, the peak's height over its feet, the slab
 headLengthMeters:1.15,tipScale:.45,                 // from the small blunt tip to its full-sized back
 copies:8,trailLengthMeters:7.5,lastCopyScale:1.25,  // the streak: evenly spaced, each a little larger
 headColor:0xe6ece4,trailColor:0x93a3b2,
});
const LIGHT=new T.Vector3(-.35,.9,.3).normalize();
/**
 * Adds one caret, its tip at z = 0 pointing along +z, `scale` times full size, to the
 * position and color arrays. Its faces are shaded here, as the film's are: pale on top,
 * dark at the sides, the tip the brightest.
 */
function addCaret(positions,colors,z,scale,length){
 const c=CLU_BOLT;
 const ring=(k,at)=>{
  const w=c.widthMeters/2*k*scale,r=c.riseMeters*k*scale,t=c.thicknessMeters*(.5+.5*k)*scale,low=-r*.5;
  // Outline of the ^: over the top from left to right, and back underneath.
  return [[-w,low+t,at],[0,low+r+t,at],[w,low+t,at],[w,low,at],[0,low+r,at],[-w,low,at]].map(p=>new T.Vector3(...p));
 };
 const front=ring(c.tipScale,z),back=ring(1,z-length);
 const a=new T.Vector3(),b=new T.Vector3(),n=new T.Vector3();
 const triangle=(p,q,r,bright=0)=>{
  n.crossVectors(a.subVectors(q,p),b.subVectors(r,p)).normalize();
  const shade=Math.min(1,.42+.58*Math.max(0,n.dot(LIGHT))+bright);
  for(const v of [p,q,r]){positions.push(v.x,v.y,v.z);colors.push(shade,shade,shade);}
 };
 const quad=(p,q,r,s,bright)=>{triangle(p,q,r,bright);triangle(p,r,s,bright);};
 for(let i=0;i<6;i++){const j=(i+1)%6;quad(front[i],front[j],back[j],back[i]);}
 // The two ends, each a left and a right slab.
 quad(front[0],front[5],front[4],front[1],.5);quad(front[1],front[4],front[3],front[2],.5);
 quad(back[1],back[4],back[5],back[0],.12);quad(back[2],back[3],back[4],back[1],.12);
}
function geometry(add){
 const positions=[],colors=[];add(positions,colors);
 const g=new T.BufferGeometry();
 g.setAttribute('position',new T.Float32BufferAttribute(positions,3));g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
 g.computeVertexNormals();return g;
}
const head=(p,c)=>addCaret(p,c,0,1,CLU_BOLT.headLengthMeters);
/** The copies behind the head; the last one ends trailLengthMeters behind the tip. */
function streak(positions,colors,copies=CLU_BOLT.copies,total=CLU_BOLT.trailLengthMeters){
 const length=CLU_BOLT.headLengthMeters,step=(total-length)/copies;
 for(let i=1;i<=copies;i++)addCaret(positions,colors,-i*step,1+(CLU_BOLT.lastCopyScale-1)*i/copies,length);
}
/** An enemy's shot: the same caret with a shorter streak, all in one piece (its own color comes from the material). */
export const enemyBoltGeometry=()=>geometry((p,c)=>{head(p,c);streak(p,c,3,3.6);});

/** Every enemy shell in flight, in Clu's maze and in the canyons. */
export class EnemyBolts {
 constructor(scene,capacity=80){
  this.mesh=new T.InstancedMesh(enemyBoltGeometry(),new T.MeshBasicMaterial({color:new T.Color(0xffb070).multiplyScalar(2.4),vertexColors:true}),capacity);
  this.mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);this.mesh.frustumCulled=false;this.mesh.count=0;this.capacity=capacity;this.pose=new T.Object3D();scene.add(this.mesh);
 }
 /** `origin`: what is drawn at the scene's middle. */
 update(shells,origin={x:0,s:0}){
  this.mesh.count=Math.min(this.capacity,shells.length);
  for(let i=0;i<this.mesh.count;i++){
   const p=shells[i],{position}=this.pose;position.set(p.x-origin.x,p.y,-(p.s-origin.s));
   this.pose.lookAt(position.x+p.vx,position.y+p.vy,position.z-p.vs);this.pose.updateMatrix();this.mesh.setMatrixAt(i,this.pose.matrix);
  }
  this.mesh.instanceMatrix.needsUpdate=true;
 }
}

export class CluCannonBolts {
 constructor(scene){
  const c=CLU_BOLT;this.root=new T.Group();this.root.name='Clu caret cannon shots';scene.add(this.root);
  this.heads=new T.InstancedMesh(geometry(head),new T.MeshBasicMaterial({color:new T.Color(c.headColor).multiplyScalar(1.5),vertexColors:true}),c.capacity);
  this.trails=new T.InstancedMesh(geometry(streak),new T.MeshBasicMaterial({color:c.trailColor,vertexColors:true}),c.capacity);
  for(const m of [this.heads,this.trails]){m.frustumCulled=false;m.count=0;m.instanceMatrix.setUsage(T.DynamicDrawUsage);this.root.add(m);}
  this.forward=new T.Vector3();this.right=new T.Vector3();this.up=new T.Vector3();this.position=new T.Vector3();this.basis=new T.Matrix4();this.matrix=new T.Matrix4();this.scale=new T.Vector3();this.rotation=new T.Quaternion();
 }
 update(projectiles){
  const c=CLU_BOLT;let count=0;
  for(const p of projectiles){
   if(p.faction==='enemy'||p.life<=0||count>=c.capacity)continue;
   const speed=this.forward.set(p.vx,p.vy,-p.vs).length();if(speed<1e-6)continue;
   this.forward.multiplyScalar(1/speed);this.position.set(p.x,p.y,-p.s);
   // A solid thing in the world: its peak stays up, whichever way the camera looks.
   this.right.crossVectors(this.up.set(0,1,0),this.forward);
   if(this.right.lengthSq()<1e-8)this.right.set(1,0,0);
   this.right.normalize();this.up.crossVectors(this.forward,this.right).normalize();this.basis.makeBasis(this.right,this.up,this.forward);this.rotation.setFromRotationMatrix(this.basis);
   this.scale.set(1,1,1);this.matrix.compose(this.position,this.rotation,this.scale);this.heads.setMatrixAt(count,this.matrix);
   // Grow behind the muzzle only as far as the shot has actually travelled.
   const travel=Math.max(0,(CLU_WEAPON.lifetime-p.life)*speed),length=Math.min(c.trailLengthMeters,travel);
   this.scale.set(1,1,length/c.trailLengthMeters);this.matrix.compose(this.position,this.rotation,this.scale);this.trails.setMatrixAt(count,this.matrix);count++;
  }
  this.heads.count=this.trails.count=count;this.heads.instanceMatrix.needsUpdate=this.trails.instanceMatrix.needsUpdate=true;
 }
}
