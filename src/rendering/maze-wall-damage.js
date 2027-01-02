import {subtractReliefCuts,clipReliefEdge} from './maze-wall-pattern.js';
import {applyWallSelfShade} from './wall-self-shade.js';
import * as T from 'three';
import {PatchedGeometry} from './patched-geometry.js';
import {contains,subtractAll,edgeCuts} from './wall-cut-polygons.js';
import {seededRandom} from '../game/random.js';
export const MAZE_WALL_DAMAGE=Object.freeze({radiusMeters:1.7,sizeScaleMin:1,sizeScaleMax:3,maxRadiusMeters:4.5,depthMeters:1.05,maxDepthMeters:1.8,growthMeters:.45,edgeMarginMeters:.12,maxCavities:96,spareWallVertices:24576,spareLineVertices:8192,fragmentsPerHit:7,maxFragments:84,fragmentSeconds:2.8,gravityMetersPerSecondSquared:9.81});
const local=(face,p)=>({x:(p.x-face.a.x)*face.ux+(p.z+face.a.s)*face.uz,y:p.y});
const world=(face,x,y,depth=0)=>[face.a.x+face.ux*x-face.nx*depth,y,-face.a.s+face.uz*x+face.ns*depth];
/** Shallow presentation-only cavities: the solid maze collision prisms stay intact. */
export class MazeWallDamage{
 constructor(scene,slabs,seams){
  this.scene=scene;this.slabs=slabs;this.seams=seams;this.faces=slabs.userData.damageFaces;
  this.original=slabs.geometry;this.originalSeams=seams.geometry;this.cavities=[];this.fragments=[];this.revision=0;this.dirty=false;
  this.changed=new Set();this.faceLines=new Map();this.lineFaces=new Map();this.cutLines=new Map();this.walls=this.lines=null;
  this.fragmentGeometry=new T.BoxGeometry(1.7,1.3,1.5);
  this.fragmentMaterial=new T.MeshStandardMaterial({color:0x172339,roughness:.85,flatShading:true});
 }
 hit(event){
  if(event.subject!=='surface'||Math.abs(event.normal?.y??1)>.1)return false;
  const p={x:event.x,y:event.y,z:-event.s},C=MAZE_WALL_DAMAGE;
  let face,point;
  for(const candidate of this.faces){
   const plane=(p.x-candidate.a.x)*candidate.nx+(p.z+candidate.a.s)*-candidate.ns;
   if(Math.abs(plane)>.08||candidate.nx*event.normal.x-candidate.ns*event.normal.z<.99)continue;
   const q=local(candidate,p);
   if(q.x<0||q.x>candidate.length||q.y<0||q.y>candidate.height)continue;
   face=candidate;point=q;break;
  }
  if(!face)return false;
  const same=this.cavities.filter(c=>c.face===face);
  let cavity=same.find(c=>Math.hypot(c.x-point.x,c.y-point.y)<c.radius+C.radiusMeters);
  if(!cavity){
   if(this.cavities.length>=C.maxCavities)return false;
   const radius=Math.min(C.radiusMeters,point.x-C.edgeMarginMeters,face.length-point.x-C.edgeMarginMeters,point.y-C.edgeMarginMeters,face.height-point.y-C.edgeMarginMeters);
   if(radius<.25)return false;
   cavity={face,x:point.x,y:point.y,radius:0,depth:0,hits:0,cuts:[]};
   const random=seededRandom((Math.round(event.x*31)^Math.round(event.s*73)^Math.round(event.y*101))>>>0);
   // Overlapping square and elongated hexagonal prisms, each at its own angle.
   cavity.cuts=Array.from({length:3},(_,i)=>{
    const angle=(random()-.5)*Math.PI,co=Math.cos(angle),si=Math.sin(angle);
    const w=.35+random()*.15,h=.48+random()*.22,cx=(random()-.5)*.45,cy=(i-1)*.48;
    const vertices=i===1?[[-w,-h],[w,-h],[w,h],[-w,h]]:
     [[-w,-h*.55],[0,-h],[w,-h*.55],[w,h*.55],[0,h],[-w,h*.55]];
    return {shape:vertices.map(([x,y])=>[cx+x*co-y*si,cy+x*si+y*co]),depthScale:.65+i*.16};
   });
   const bound=Math.max(...cavity.cuts.flatMap(c=>c.shape.map(([x,y])=>Math.hypot(x,y))));
   for(const cut of cavity.cuts)cut.shape=cut.shape.map(([x,y])=>[x/bound,y/bound]);
   cavity.sizeScale=C.sizeScaleMin+random()*(C.sizeScaleMax-C.sizeScaleMin);
   this.cavities.push(cavity);
  }
  const limit=Math.min(C.maxRadiusMeters*cavity.sizeScale,cavity.x-C.edgeMarginMeters,face.length-cavity.x-C.edgeMarginMeters,cavity.y-C.edgeMarginMeters,face.height-cavity.y-C.edgeMarginMeters,...same.filter(c=>c!==cavity).map(c=>Math.hypot(c.x-cavity.x,c.y-cavity.y)-c.radius-C.edgeMarginMeters));
  cavity.radius=Math.min(limit,cavity.hits?cavity.radius+C.growthMeters*cavity.sizeScale:C.radiusMeters*cavity.sizeScale);
  cavity.depth=Math.min(C.maxDepthMeters,cavity.hits?cavity.depth+.18:C.depthMeters,cavity.radius*.7);
  cavity.hits++;this.dirty=true;this.changed.add(face);this.spawnFragments(event,cavity.hits);return true;
 }
 spawnFragments(event,hit){
  const C=MAZE_WALL_DAMAGE,random=seededRandom((Math.round(event.x*123)^Math.round(event.s*321)^hit)>>>0);
  for(let i=0;i<C.fragmentsPerHit;i++){
   if(this.fragments.length>=C.maxFragments){const old=this.fragments.shift();old.mesh.removeFromParent();}
   const mesh=new T.Mesh(this.fragmentGeometry,this.fragmentMaterial),size=.12+random()*.27;
   mesh.scale.set(size,size*(.6+random()),size*(.5+random()));mesh.position.set(event.x,event.y,-event.s);mesh.rotation.set(random()*6,random()*6,random()*6);
   const speed=2+random()*5,n=event.normal;
   this.scene.add(mesh);this.fragments.push({mesh,age:0,velocity:new T.Vector3(n.x*speed+(random()-.5)*3,2+random()*4,n.z*speed+(random()-.5)*3),spin:new T.Vector3(random()*4,random()*4,random()*4)});
  }
 }
 /** What one damaged face looks like now, as a mesh of its own. */
 cutFace(face){
  const positions=[],colors=[],ids=[],selfNormals=[],patches=this.patchesOf(face);
  const emit=(points,tone,id,selfNormal=[0,0,0])=>{for(const p of points){positions.push(...p);colors.push(...tone);ids.push(id);selfNormals.push(...selfNormal);}};
  const cavities=this.cavities.filter(c=>c.face===face),outer=[{x:0,y:0},{x:face.length,y:0},{x:face.length,y:face.height},{x:0,y:face.height}];
  const cuts=cavities.flatMap(c=>c.cuts.map(cut=>({depth:c.depth*cut.depthScale,ring:cut.shape.map(([x,y])=>({x:c.x+x*c.radius,y:c.y+y*c.radius}))})));
  const emitPolygon=(polygon,depth,tone)=>{
   for(let j=1;j<polygon.length-1;j++)emit([polygon[0],polygon[j],polygon[j+1]].map(p=>world(face,p.x,p.y,depth)),tone,face.shadowId);
  };
  for(const polygon of subtractAll([outer],cuts.map(c=>c.ring)))emitPolygon(polygon,0,face.tone);
  for(let i=0;i<cuts.length;i++){
   const cut=cuts[i],others=cuts.filter((_,j)=>j!==i);
   // Flat bottoms; deeper overlapping prisms remove the shallower floor.
   const deeper=others.filter(c=>c.depth>cut.depth).map(c=>c.ring);
   for(const polygon of subtractAll([cut.ring],deeper))emitPolygon(polygon,cut.depth,face.tone.map(v=>v*.13));
   for(let j=0;j<cut.ring.length;j++){
    const a=cut.ring[j],b=cut.ring[(j+1)%cut.ring.length],splits=edgeCuts(a,b,others.map(c=>c.ring));
    const at=t=>({x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t});
    for(let k=1;k<splits.length;k++){
     const mid=at((splits[k-1]+splits[k])/2);
     const startDepth=Math.max(0,...others.filter(c=>contains(c.ring,mid)).map(c=>c.depth));
     if(startDepth>=cut.depth-1e-8)continue;
     const p=at(splits[k-1]),q=at(splits[k]),u=world(face,p.x,p.y,startDepth),v=world(face,q.x,q.y,startDepth),w=world(face,q.x,q.y,cut.depth),z=world(face,p.x,p.y,cut.depth);
     const shelf=Math.abs(b.x-a.x)/Math.hypot(b.x-a.x,b.y-a.y);
     emit([u,v,w,u,w,z],face.tone.map(v=>v*(.22+shelf)),face.shadowId);
    }
   }
  }
  // Cut the same footprint through raised ribs/molding so relief cannot
  // conceal the existing impact cavity. Keep the solid collision wall intact.
  const emitRelief=(polygon,tone,kind)=>{for(let i=1;i<polygon.length-1;i++)emit([polygon[0],polygon[i],polygon[i+1]].map(p=>world(face,p.x,p.y,-p.out)),tone,face.shadowId,kind==='molding'?[face.nx,0,-face.ns]:[0,0,0]);};
  for(const patch of patches)for(const polygon of subtractReliefCuts(patch.vertices,cuts.map(c=>c.ring)))emitRelief(polygon,patch.tone,patch.kind);
  for(const box of face.reliefBoxes||[])for(let i=0;i<cuts.length;i++){
   const cut=cuts[i];
   for(let j=0;j<cut.ring.length;j++){
    const edge=clipReliefEdge(cut.ring[j],cut.ring[(j+1)%cut.ring.length],box);if(!edge)continue;
    const [a,b]=edge,side=[{...a,out:0},{...b,out:0},{...b,out:box.out},{...a,out:box.out}];
    for(const polygon of subtractReliefCuts(side,cuts.filter((_,k)=>k!==i).map(c=>c.ring)))emitRelief(polygon,box.tone.map(v=>v*.35),box.kind);
   }
  }
  const geometry=new T.BufferGeometry();
  for(const [name,values,size] of [['position',positions,3],['color',colors,3],['shadowWallId',ids,1],['shadowSelfShadeNormal',selfNormals,3]])geometry.setAttribute(name,new T.Float32BufferAttribute(values,size));
  geometry.computeVertexNormals();geometry.setAttribute('shadowReceiverNormal',geometry.attributes.normal.clone());applyWallSelfShade(geometry);
  const mesh=new T.Mesh(geometry);mesh.matrix.copy(this.slabs.matrix);mesh.matrixAutoUpdate=false;return mesh;
 }
 patchesOf(face){return (this.slabs.userData.reliefPatches||[]).filter(p=>p.face===face);}
 /** Makes the copies that damage is drawn in, so that the first hit needn't. */
 prepare(){
  if(this.walls)return;
  const source=this.original,all=new T.BufferGeometry();
  for(const [name,attribute] of Object.entries(source.attributes))all.setAttribute(name,attribute);
  all.boundingSphere=source.boundingSphere;
  if(!all.attributes.normal)all.computeVertexNormals();
  if(!all.attributes.shadowReceiverNormal)all.setAttribute('shadowReceiverNormal',all.attributes.normal);
  if(!all.attributes.shadowSelfShadeNormal)all.setAttribute('shadowSelfShadeNormal',new T.BufferAttribute(new Float32Array(all.attributes.position.array.length),3));
  if(!all.attributes.wallSelfShade)applyWallSelfShade(all);
  this.walls=new PatchedGeometry(all,MAZE_WALL_DAMAGE.spareWallVertices);this.lines=new PatchedGeometry(this.originalSeams,MAZE_WALL_DAMAGE.spareLineVertices);
 }
 /** Only the faces hit since the last time are cut anew. */
 rebuild(){
  this.prepare();
  const removed=this.slabs.userData.damagedSourceTriangles??=new Set(),receivers=this.slabs.userData.damageReceivers??=new Map();
  for(const face of this.changed){
   if(!receivers.has(face))for(const start of [face.start,...this.patchesOf(face).map(p=>p.start)]){this.walls.hide(start,6);removed.add(start/3);removed.add(start/3+1);}
   receivers.get(face)?.geometry.dispose();receivers.set(face,this.cutFace(face));
  }
  this.walls.replace([...receivers.values()].map(mesh=>mesh.geometry));this.slabs.geometry=this.walls.geometry;
  this.rebuildSeams();this.changed.clear();this.revision++;this.dirty=false;
 }
 /** The lines along a face: near its plane, and beside it. */
 linesOf(face){
  const p=this.originalSeams.attributes.position.array,reach=Math.max(.4,...(face.reliefBoxes||[]).map(box=>box.out+.1)),found=[];
  for(let i=0;i<p.length;i+=6){
   let beside=0,near=true;
   for(const k of [i,i+3]){
    const x=p[k]-face.a.x,z=p[k+2]+face.a.s;if(Math.abs(x*face.nx-z*face.ns)>reach){near=false;break;}
    const u=x*face.ux+z*face.uz;beside+=u<0?-1:u>face.length?1:0;
   }
   if(near&&Math.abs(beside)<2)found.push(i/3);
  }
  return found;
 }
 rebuildSeams(){
  const source=this.originalSeams,position=source.attributes.position,again=new Set();
  for(const face of this.changed){
   let lines=this.faceLines.get(face);
   if(!lines){this.faceLines.set(face,lines=this.linesOf(face));for(const i of lines){if(!this.lineFaces.has(i))this.lineFaces.set(i,[]);this.lineFaces.get(i).push(face);}}
   for(const i of lines)again.add(i);
  }
  for(const i of again){
   const a=new T.Vector3().fromBufferAttribute(position,i),b=new T.Vector3().fromBufferAttribute(position,i+1);let spans=[[0,1]];
   for(const c of this.cavities)if(this.lineFaces.get(i).includes(c.face))for(const cut of c.cuts){
    const f=c.face;
    const u=local(f,a),v=local(f,b),ring=cut.shape.map(([x,y])=>({x:c.x+x*c.radius,y:c.y+y*c.radius}));
    // Split at every boundary crossing: stepped outlines are concave.
    const dx=v.x-u.x,dy=v.y-u.y,cuts=[0,1];
    for(let j=0;j<ring.length;j++){
     const a=ring[j],b=ring[(j+1)%ring.length],ex=b.x-a.x,ey=b.y-a.y,den=dx*ey-dy*ex;
     if(Math.abs(den)<1e-9)continue;
     const ax=a.x-u.x,ay=a.y-u.y,t=(ax*ey-ay*ex)/den,q=(ax*dy-ay*dx)/den;
     if(t>0&&t<1&&q>=0&&q<=1)cuts.push(t);
    }
    cuts.sort((a,b)=>a-b);
    const inside=(x,y)=>{
     let result=false;
     for(let j=0,k=ring.length-1;j<ring.length;k=j++){
      const a=ring[j],b=ring[k];
      if((a.y>y)!==(b.y>y)&&x<(b.x-a.x)*(y-a.y)/(b.y-a.y)+a.x)result=!result;
     }
     return result;
    };
    for(let j=1;j<cuts.length;j++){
     const enter=cuts[j-1],leave=cuts[j],mid=(enter+leave)/2;
     if(!inside(u.x+dx*mid,u.y+dy*mid))continue;
     spans=spans.flatMap(([lo,hi])=>leave<=lo||enter>=hi?[[lo,hi]]:[[lo,Math.max(lo,enter)],[Math.min(hi,leave),hi]].filter(([x,y])=>y-x>1e-8));
    }

   }
   if(spans.length===1&&spans[0][0]===0&&spans[0][1]===1)continue;
   this.lines.hide(i,2);const part={attributes:{}};
   for(const [name,{array,itemSize:n}] of Object.entries(source.attributes))part.attributes[name]={array:spans.flatMap(span=>span.flatMap(t=>Array.from({length:n},(_,k)=>array[i*n+k]*(1-t)+array[(i+1)*n+k]*t)))};
   this.cutLines.set(i,part);
  }
  this.lines.replace([...this.cutLines.values()]);this.seams.geometry=this.lines.geometry;
 }
 update(dt){
  if(this.dirty)this.rebuild();
  const C=MAZE_WALL_DAMAGE;
  for(const f of this.fragments){f.age+=dt;f.velocity.y-=C.gravityMetersPerSecondSquared*dt;f.mesh.position.addScaledVector(f.velocity,dt);f.mesh.rotation.x+=f.spin.x*dt;f.mesh.rotation.y+=f.spin.y*dt;
   if(f.mesh.position.y<.1){f.mesh.position.y=.1;f.velocity.y=Math.abs(f.velocity.y)*.25;f.velocity.x*=.7;f.velocity.z*=.7;}
   f.mesh.scale.multiplyScalar(f.age>C.fragmentSeconds-.4?Math.exp(-dt*10):1);
  }
  this.fragments=this.fragments.filter(f=>{if(f.age<C.fragmentSeconds)return true;f.mesh.removeFromParent();return false;});
 }
 clear(){
  for(const mesh of this.slabs.userData.damageReceivers?.values()??[])mesh.geometry.dispose();
  this.slabs.userData.damageReceivers=this.slabs.userData.damagedSourceTriangles=null;
  for(const f of this.fragments)f.mesh.removeFromParent();this.fragments=[];this.cavities=[];this.dirty=false;
  this.changed.clear();this.faceLines.clear();this.lineFaces.clear();this.cutLines.clear();
  if(this.slabs.geometry!==this.original){
   this.slabs.geometry=this.original;this.seams.geometry=this.originalSeams;this.revision++;
   this.walls.dispose();this.lines.dispose();this.walls=this.lines=null;
  }
 }
 dispose(){this.clear();this.walls?.dispose();this.lines?.dispose();this.fragmentGeometry.dispose();this.fragmentMaterial.dispose();}
}
