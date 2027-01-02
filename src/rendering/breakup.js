import {swungPosition} from '../simulation/recognizer-swing.js';
import {occludeProjectedShadow} from './maze-light-visibility.js';
import {DEFAULT_WORLD,worldFor} from '../levels/scenario.js';
import * as THREE from 'three';
import {DEBRIS_PHYSICS,DebrisPhysics} from '../simulation/debris-physics.js';
import {createBlast} from './blast.js';

// Blast impulses and effect lifetimes; all detached parts use shared Earth gravity.
const BREAKUP_MOTION={
 recognizer:{impulseScale:18,spinScale:2.2,delay:.04,flash:.1,life:5,lifeVariation:1,fade:1},
 // A tank's wreckage clears three times as fast as it used to (10–12 s, 2 s fade), and is harmless.
 tank:{impulseScale:1,spinScale:1,lift:3,liftVariation:5,delay:.12,flash:.22,life:10/3,lifeVariation:2/3,fade:2/3,harmless:true},
};


// A tank breaks as if cut by knives: each shard is the region nearest its seed (a
// Voronoi cell, bounded by flat planes), and triangles that cross a plane are cut
// exactly along it, every vertex attribute interpolated. Recognizers (whole blocks)
// and unstruck parts keep whole triangles, each to its nearest seed of its part.
// Returns, per seed, its vertex data and the cut segments (positions) on its surface.
function knifeCut(surface,seeds,parts,cut){
 const attributes=Object.entries(surface.geometry.attributes),position=surface.geometry.attributes.position;
 const owners=seeds.map((_,i)=>i).filter(i=>parts[i]===surface.part);
 const buckets=seeds.map(()=>({count:0,cuts:[],planeCuts:{},data:Object.fromEntries(attributes.map(([name])=>[name,[]]))}));
 const vertex=index=>({values:attributes.map(([,a])=>Array.from({length:a.itemSize},(_,k)=>a.array[index*a.itemSize+k]))});
 const positionIndex=attributes.findIndex(([name])=>name==='position'),normalIndex=attributes.findIndex(([name])=>name==='normal');
 const point=v=>new THREE.Vector3(...v.values[positionIndex]);
 const emit=(bucket,vs)=>{
  for(let k=1;k+1<vs.length;k++)for(const v of [vs[0],vs[k],vs[k+1]]){attributes.forEach(([name],a)=>bucket.data[name].push(...v.values[a]));bucket.count++;}
 };
 // Plane between seeds i and j (i's side negative), unit normal.
 const planes=new Map();
 // Coincident seeds have no plane between them: the first keeps the space.
 const plane=(i,j)=>{const key=i*1000+j;let p=planes.get(key);if(p===undefined){const n=seeds[j].clone().sub(seeds[i]),length=n.length();p=length<1e-6?null:{n:n.divideScalar(length),d:(seeds[j].lengthSq()-seeds[i].lengthSq())/(2*length)};planes.set(key,p);}return p;};
 const lerp=(a,b,t)=>{const values=a.values.map((v,k)=>v.map((x,c)=>x+(b.values[k][c]-x)*t));
  if(normalIndex>=0){const n=values[normalIndex],l=Math.hypot(...n)||1;values[normalIndex]=n.map(x=>x/l);}
  return {values,cut:true};};
 // The fast path (nearly every triangle): copy it whole, straight from the arrays.
 const P=position.array,sx=owners.map(i=>seeds[i].x),sy=owners.map(i=>seeds[i].y),sz=owners.map(i=>seeds[i].z);
 const home=(x,y,z)=>{let best=0,d=Infinity;for(let k=0;k<owners.length;k++){const dx=x-sx[k],dy=y-sy[k],dz=z-sz[k],e=dx*dx+dy*dy+dz*dz;if(e<d){d=e;best=k;}}return owners[best];};
 const copy=(bucket,first)=>{
  for(const [name,a] of attributes){const out=bucket.data[name],size=a.itemSize,array=a.array;for(let k=first*size,end=(first+3)*size;k<end;k++)out.push(array[k]);}
  bucket.count+=3;
 };
 const triangles=surface.triangles,total=triangles?.length??position.count/3;
 for(let t=0;t<total;t++){
  const tri=triangles?.[t],i=tri?tri.i:t*3;
  if(!cut){copy(buckets[home(tri.center.x,tri.center.y,tri.center.z)],i);continue;}
  const h0=home(P[i*3],P[i*3+1],P[i*3+2]),h1=home(P[i*3+3],P[i*3+4],P[i*3+5]),h2=home(P[i*3+6],P[i*3+7],P[i*3+8]);
  // Cells are convex: a triangle whose corners share a cell lies wholly inside it.
  if(h0===h1&&h1===h2){copy(buckets[h0],i);continue;}
  const vs=[vertex(i),vertex(i+1),vertex(i+2)];
  for(const i of owners){
   let polygon=vs;
   for(const j of owners){
    if(j===i||!polygon.length)continue;
    const cutPlane=plane(i,j);if(!cutPlane){if(j<i)polygon=[];continue;}
    const {n,d}=cutPlane,side=v=>point(v).dot(n)-d,next=[];
    for(let k=0;k<polygon.length;k++){
     const a=polygon[k],b=polygon[(k+1)%polygon.length],sa=side(a),sb=side(b);
     if(sa<=0)next.push(a);
     if((sa<0&&sb>0)||(sa>0&&sb<0))next.push(lerp(a,b,sa/(sa-sb)));
    }
    polygon=next;
   }
   if(polygon.length<3)continue;
   emit(buckets[i],polygon);
   // Edges on one of the cell's planes are the knife's cut through this triangle.
   for(let k=0;k<polygon.length;k++){
    const a=polygon[k],b=polygon[(k+1)%polygon.length];if(!a.cut||!b.cut)continue;
    const pa=point(a),pb=point(b);
    const on=owners.find(j=>{const q=j===i?null:plane(i,j);if(!q)return false;const {n,d}=q;return Math.abs(pa.dot(n)-d)<1e-4&&Math.abs(pb.dot(n)-d)<1e-4;});
    if(on!==undefined){buckets[i].cuts.push(pa.x,pa.y,pa.z,pb.x,pb.y,pb.z);(buckets[i].planeCuts[on]??=[]).push(pa,pb);}
   }
  }
 }
 return buckets;
}

// The cut faces of one shard: on each of its planes, the cut segments joined into
// connected outlines (separate parts stay separate), each filled with its convex
// hull. The tank's skin isn't closed everywhere, so the outlines needn't be closed
// loops; a hull still covers the section. Faces point out of the shard.
function capGeometry(planes,seeds,i){
 const positions=[],normals=[],key=p=>`${Math.round(p.x*500)},${Math.round(p.y*500)},${Math.round(p.z*500)}`;
 for(const [j,segments] of Object.entries(planes)){
  const n=seeds[j].clone().sub(seeds[i]);if(n.lengthSq()<1e-12)continue;n.normalize();
  const u=new THREE.Vector3(Math.abs(n.x)<.9?1:0,Math.abs(n.x)<.9?0:1,0).cross(n).normalize(),v=new THREE.Vector3().crossVectors(n,u);
  // Union-find over segment endpoints.
  const parent=new Map(),find=k=>{while(parent.get(k)!==k){parent.set(k,parent.get(parent.get(k)));k=parent.get(k);}return k;};
  const points=new Map();
  for(const p of segments){const k=key(p);if(!parent.has(k)){parent.set(k,k);points.set(k,p);}}
  for(let s=0;s+1<segments.length;s+=2){const a=find(key(segments[s])),b=find(key(segments[s+1]));if(a!==b)parent.set(a,b);}
  const components=new Map();
  for(const [k,p] of points){const root=find(k);if(!components.has(root))components.set(root,[]);components.get(root).push(p);}
  for(const component of components.values()){
   if(component.length<3)continue;
   const origin=component[0],flat=component.map(p=>{const d=p.clone().sub(origin);return {x:d.dot(u),y:d.dot(v),p};});
   const hull=convexHull(flat);if(hull.length<3)continue;
   let area=0;for(let k=1;k+1<hull.length;k++)area+=((hull[k].x-hull[0].x)*(hull[k+1].y-hull[0].y)-(hull[k+1].x-hull[0].x)*(hull[k].y-hull[0].y))/2;
   if(area<.01)continue;
   // Counter-clockwise in (u, v), and u × v = n: the fan faces out along n.
   for(let k=1;k+1<hull.length;k++)for(const q of [hull[0],hull[k],hull[k+1]]){positions.push(q.p.x,q.p.y,q.p.z);normals.push(n.x,n.y,n.z);}
  }
 }
 if(!positions.length)return null;
 const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));g.setAttribute('normal',new THREE.Float32BufferAttribute(normals,3));return g;
}
// Andrew's monotone chain: counter-clockwise, no collinear points.
function convexHull(points){
 const p=[...points].sort((a,b)=>a.x-b.x||a.y-b.y);if(p.length<3)return p;
 const cross=(o,a,b)=>(a.x-o.x)*(b.y-o.y)-(a.y-o.y)*(b.x-o.x),lower=[],upper=[];
 for(const q of p){while(lower.length>=2&&cross(lower[lower.length-2],lower[lower.length-1],q)<=1e-9)lower.pop();lower.push(q);}
 for(let k=p.length-1;k>=0;k--){const q=p[k];while(upper.length>=2&&cross(upper[upper.length-2],upper[upper.length-1],q)<=1e-9)upper.pop();upper.push(q);}
 return lower.slice(0,-1).concat(upper.slice(0,-1));
}

const BREAKUP_SEAM_ANGLE_DEGREES=40;
// Edges shared by two faces that meet at more than `angle` degrees. Unlike
// EdgesGeometry, a shard's open (cut) boundary is left out.
function hardEdges(geometry,angle){
 const p=geometry.attributes.position.array,count=p.length/9|0,limit=Math.cos(THREE.MathUtils.degToRad(angle));
 // Places a millimetre apart or less are one: each has a number.
 const places=new Map(),at=i=>{const k=((Math.round(p[i]*1e3)+65536)*131072+Math.round(p[i+1]*1e3)+65536)*131072+Math.round(p[i+2]*1e3)+65536;let n=places.get(k);if(n===undefined)places.set(k,n=places.size);return n;};
 const faces=new Map(),normals=new Float32Array(count*3),corners=[0,0,0],out=[];
 for(let t=0;t<count;t++){
  const i=t*9,ax=p[i]-p[i+3],ay=p[i+1]-p[i+4],az=p[i+2]-p[i+5],cx=p[i+6]-p[i+3],cy=p[i+7]-p[i+4],cz=p[i+8]-p[i+5];
  const x=cy*az-cz*ay,y=cz*ax-cx*az,z=cx*ay-cy*ax,l2=x*x+y*y+z*z;if(l2<1e-12)continue;
  const l=Math.sqrt(l2),n=t*3;normals[n]=x/l;normals[n+1]=y/l;normals[n+2]=z/l;
  for(let j=0;j<3;j++)corners[j]=at(i+j*3);
  for(let j=0;j<3;j++){
   const a=corners[j],b=corners[(j+1)%3],edge=a<b?a*1048576+b:b*1048576+a,other=faces.get(edge);
   if(other===undefined){faces.set(edge,n);continue;}
   if(normals[other]*normals[n]+normals[other+1]*normals[n+1]+normals[other+2]*normals[n+2]<=limit)for(const v of [i+j*3,i+(j+1)%3*3])out.push(p[v],p[v+1],p[v+2]);
   faces.delete(edge);
  }
 }
 if(!out.length)return null;
 const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(out,3));return g;
}

// Recognizers detach as intact blocks; tanks retain their fractured impact effect.
// Preserve posed surfaces and trim, with fresh impulses for each explosion.
const CUT_MILLISECONDS=6;   // a frame, while a tank is cut into its shards
export class Breakups {
 constructor(scene,world=DEFAULT_WORLD,physics=null){const {nearbyWalls}=world;this.scene=scene;this.bursts=[];this.jobs=[];this.ownsPhysics=!physics;this.physics=physics||new DebrisPhysics(nearbyWalls);}
 /** `sliced`: a tank's cutting is spread over the next frames (update), with the tank as it was in its place till then. */
 spawn(craft,event){
  const steps=this.cut(craft,event);let step=steps.next();
  if(step.done)return;
  if(this.sliced){this.jobs.push({steps,...step.value,age:0});return;}
  while(!step.done)step=steps.next();
 }
 /** Goes on with the cutting for about `ms`; a job's first step gave the tank standing in. */
 work(ms){
  const end=performance.now()+ms;
  while(this.jobs.length&&performance.now()<end){const [job]=this.jobs;if(!job.steps.next(job.age).done)continue;this.jobs.shift();}
 }
 *cut(craft,event){
  const motion=BREAKUP_MOTION[['tank','enemyTank'].includes(event.subject)?'tank':'recognizer'];
  const fracture=motion===BREAKUP_MOTION.tank;
  if(this.bursts.length>=5)this.remove(this.bursts[0]);
  // A Recognizer breaks up as it was last drawn, swung out or not.
  const at=fracture?event:swungPosition({...event,roll:craft.root.rotation.z});
  craft.root.position.set(at.x,at.y,-at.s);craft.root.rotation.y=event.yaw;
  craft.pose?.(event.fold);craft.root.updateMatrixWorld(true);
  const impact=new THREE.Vector3(event.hit?.x??event.x,event.hit?.y??event.y,event.hit?.z??-event.s);
  // The cutting works on a copy, as the craft itself may be elsewhere by the next frame.
  let root=craft.root;
  if(fracture){root=craft.root.clone(true);root.visible=true;root.userData.breakupStand=true;this.scene.add(root);root.updateMatrixWorld(true);}
  const flash=new THREE.Mesh(new THREE.IcosahedronGeometry(1,0),new THREE.MeshBasicMaterial({color:new THREE.Color(5,4.4,1.7),transparent:true,depthWrite:false}));
  flash.position.copy(impact);this.scene.add(flash);let age=0;
  if(fracture)yield {stand:root,flash};
  const surfaces=[],centers=[];
  let hitPart='body',nearestDistance=Infinity;
  const triangle=new THREE.Triangle(),closest=new THREE.Vector3();
  const meshes=[];root.traverse(mesh=>{if(mesh.isMesh)meshes.push(mesh);});
  for(const mesh of meshes){
   if(mesh.userData.breakupExclude||mesh.material.visible===false&&fracture)continue;
   let part=['tank','enemyTank'].includes(event.subject)?'tank':'body';
   for(let parent=mesh.parent;parent&&parent!==root;parent=parent.parent){
    if(parent.name==='left-leg'||parent.name==='right-leg'){part=parent.name;break;}
   }
   const geometry=mesh.geometry.index?mesh.geometry.toNonIndexed():mesh.geometry.clone();
   geometry.applyMatrix4(mesh.matrixWorld);
   // A tank is all one part: nothing to look for triangle by triangle.
   if(fracture&&part==='tank'){surfaces.push({geometry,triangles:null,material:mesh.material,part});hitPart=part;yield;continue;}
   const position=geometry.attributes.position,sections=new Map();
   const local=mesh.geometry.attributes.position;
   for(let i=0;i<position.count;i+=3){
    const center=new THREE.Vector3();
    for(let j=0;j<3;j++)center.add(new THREE.Vector3().fromBufferAttribute(position,i+j));
    center.multiplyScalar(1/3);
    // The rig's "body" includes the crown, crossbar and both shoulder blocks.
    // Keep these separate so a crown hit cannot also shred both shoulders.
    let section=part;
    const block=geometry.attributes.breakupBlock;
    if(!fracture&&block){section=`block-${block.getX(i)}`;}
    else if(part==='body'){
     let lx=0,ly=0;
     for(let j=0;j<3;j++){const k=mesh.geometry.index?.getX(i+j)??i+j;lx+=local.getX(k)/3;ly+=local.getY(k)/3;}
     section=Math.abs(lx)>9?(lx<0?'left-shoulder':'right-shoulder'):(ly>1?'crown':'crossbar');
    }
    if(!sections.has(section))sections.set(section,[]);
    sections.get(section).push({i,center});centers.push({center,part:section});
    triangle.a.fromBufferAttribute(position,i);triangle.b.fromBufferAttribute(position,i+1);triangle.c.fromBufferAttribute(position,i+2);
    triangle.closestPointToPoint(impact,closest);
    const distance=closest.distanceToSquared(impact);
    if(distance<nearestDistance){nearestDistance=distance;hitPart=section;}
   }
   for(const [section,triangles] of sections)surfaces.push({geometry,triangles,material:mesh.material,part:section});
  }
  const total=surfaces.reduce((n,{geometry})=>n+geometry.attributes.position.count/3,0);
  if(fracture?!total:!centers.length){if(fracture)this.scene.remove(root);this.scene.remove(flash);return;}
  /** The middle of any one triangle of the tank. */
  const anyCenter=()=>{
   let t=Math.floor(Math.random()*total);
   for(const {geometry:{attributes:{position:p}}} of surfaces){
    if(t>=p.count/3){t-=p.count/3;continue;}
    const a=p.array,i=t*9;return new THREE.Vector3((a[i]+a[i+3]+a[i+6])/3,(a[i+1]+a[i+4]+a[i+7])/3,(a[i+2]+a[i+5]+a[i+8])/3);
   }
  };
  const seeds=fracture?[anyCenter()]:[],count=fracture?8+Math.floor(Math.random()*6):0;
  for(let n=1;n<count;n++){
   let best=null,score=-1;
   for(let j=0;j<80;j++){
    const c=anyCenter();
    const d=Math.min(...seeds.map(s=>s.distanceToSquared(c)))*(.6+Math.random()*.8);
    if(d>score){score=d;best=c;}
   }
   seeds.push(best.clone());
  }
  const parts=seeds.map(()=>hitPart);
  for(const part of new Set(centers.map(c=>c.part))){
   if(fracture&&part===hitPart)continue;
   const points=centers.filter(c=>c.part===part),center=new THREE.Vector3();
   for(const point of points)center.add(point.center);
   seeds.push(center.divideScalar(points.length));parts.push(part);
  }
  const groups=seeds.map(seed=>{const group=new THREE.Group();group.position.copy(seed);return group;});
  const materials=[],copies=new Map();
  const cellCuts=[];
  for(const surface of surfaces){
   const buckets=knifeCut(surface,seeds,parts,fracture&&surface.part===hitPart);
   buckets.forEach((bucket,i)=>{for(const [j,segments] of Object.entries(bucket.planeCuts))((cellCuts[i]??={})[j]??=[]).push(...segments);});
   let material=copies.get(surface.material);
   if(!material){
    material=surface.material.clone();material.transparent=true;material.side=THREE.DoubleSide;material.visible=true;
    // Do not bake the final damage flash into every falling fragment.
    if(material.name==='Base')material.emissive.setHex(0x000000);
    copies.set(surface.material,material);materials.push(material);
   }
   buckets.forEach((bucket,index)=>{
    if(!bucket.count)return;
    const geometry=new THREE.BufferGeometry();
    for(const [name,values] of Object.entries(bucket.data))geometry.setAttribute(name,new THREE.Float32BufferAttribute(values,surface.geometry.attributes[name].itemSize));
    const seed=seeds[index];
    geometry.translate(-seed.x,-seed.y,-seed.z);geometry.computeBoundingSphere();
    const mesh=new THREE.Mesh(geometry,material);
    if(bucket.cuts.length){const cuts=new THREE.BufferGeometry();cuts.setAttribute('position',new THREE.Float32BufferAttribute(bucket.cuts,3));cuts.translate(-seed.x,-seed.y,-seed.z);mesh.userData.knifeCuts=cuts;}
    groups[index].add(mesh);
   });
   if(fracture)yield;
  }
  for(const geometry of new Set(surfaces.map(s=>s.geometry)))geometry.dispose();
  // Fill each knife cut so the shards read as solid: the cut faces in the hull's
  // own glossy black (its upper hull material, cyan highlights), solid through.
  if(fracture){
   const black=surfaces.map(s=>s.material).find(m=>/^Upper.*Body_Black/.test(m.name))??surfaces.map(s=>s.material).find(m=>/Body_Black/.test(m.name));
   const interior=black?black.clone():new THREE.MeshPhongMaterial({color:0x070b10,specular:0x7ed9f2,shininess:48});
   interior.name='KnifeCut';interior.side=THREE.DoubleSide;interior.transparent=true;interior.emissive?.setHex(0);
   materials.push(interior);
   cellCuts.forEach((planes,i)=>{
    if(!planes)return;
    const cap=capGeometry(planes,seeds,i);if(!cap)return;
    cap.translate(-seeds[i].x,-seeds[i].y,-seeds[i].z);cap.computeBoundingSphere();
    groups[i].add(new THREE.Mesh(cap,interior));
   });
  }
  // A shard's lines are the hull's own hard edges and the knife's straight cuts, in
  // its surface's colour (red trim, gold wheels, steel blue on the black hull).
  const seamMaterials=new Map();
  const seamMaterial=surface=>{
   const key=surface.color?.getHex?.()??0;
   if(!seamMaterials.has(key)){
    const color=new THREE.Color(key),hsl=color.getHSL({});
    // Dark (the hull): the cyan of its highlights, dimmed; coloured trim: brighter.
    const line=hsl.l<.08?new THREE.Color(0x2c6274):color.clone().offsetHSL(0,0,.12);
    const m=new THREE.LineBasicMaterial({color:line,transparent:true,opacity:1,depthWrite:false});
    seamMaterials.set(key,m);materials.push(m);
   }
   return seamMaterials.get(key);
  };
  for(let i=0;i<groups.length;i++)if(fracture&&parts[i]===hitPart){
   for(const mesh of [...groups[i].children]){
    const edges=hardEdges(mesh.geometry,BREAKUP_SEAM_ANGLE_DEGREES);
    if(edges)mesh.add(new THREE.LineSegments(edges,seamMaterial(mesh.material)));
    // The knife's straight cuts through the paint.
    if(mesh.userData.knifeCuts)mesh.add(new THREE.LineSegments(mesh.userData.knifeCuts,seamMaterial(mesh.material)));
    age=(yield)??age;
   }
  }
  const groundShadow=new THREE.ShaderMaterial({
   depthTest:false,depthWrite:false,side:THREE.DoubleSide,
   // Minimum blending is idempotent: overlapping projected triangles cannot
   // darken one another during the fade. Keep opaque-pass ordering.
   blending:THREE.CustomBlending,blendEquation:THREE.MinEquation,blendSrc:THREE.OneFactor,blendDst:THREE.OneFactor,
   uniforms:{fade:{value:1}},
   vertexShader:`void main(){vec4 world=modelMatrix*vec4(position,1.);world.xz+=vec2(.5)*max(0.,world.y);world.y=.025;gl_Position=projectionMatrix*viewMatrix*world;}`,
   fragmentShader:`uniform float fade;void main(){gl_FragColor=vec4(mix(vec3(0.,.001,.004),vec3(1.),pow(1.-fade,2.)),1.);}`
  });materials.push(groundShadow);
  if(this.mazeOcclusion)occludeProjectedShadow(groundShadow,this.mazeOcclusion);
  for(const group of groups)for(const mesh of [...group.children]){
   if(!mesh.isMesh)continue;
   const shadow=new THREE.Mesh(mesh.geometry,groundShadow);shadow.name='debris-ground-shadow';shadow.frustumCulled=false;shadow.renderOrder=-1;shadow.userData.breakupExclude=true;mesh.add(shadow);
  }
  const inheritedVelocity=new THREE.Vector3(event.vx??0,event.vy??0,-(event.vs??0));
  const pieces=groups.map((group,index)=>{
   const fragmented=fracture&&parts[index]===hitPart;
   // The world-space impact is the center of the blast, including for intact
   // Recognizer blocks. No shared bias or lift may skew this radial impulse.
   const direction=group.position.clone().sub(impact);
   if(direction.lengthSq()<1e-12)direction.set(0,1,0);
   direction.normalize();
   const impulse=(fragmented?5+Math.random()*11:2+Math.random()*4)*motion.impulseScale;
   // Preserve tank tuning; Recognizer impulses remain radial in all three axes.
   if(fracture)direction.y/=motion.impulseScale;
   const spin=new THREE.Vector3(Math.random()-.5,Math.random()-.5,Math.random()-.5).multiplyScalar((fragmented?3:.8)*motion.spinScale);
   // Long, intact sections tip end-over-end; small shards spin more freely.
   if(!fragmented&&motion===BREAKUP_MOTION.recognizer)spin.y*=.2;
   const delay=motion===BREAKUP_MOTION.recognizer&&!fragmented?.03+Math.random()*.12:Math.random()*motion.delay;
   const lift=fracture?motion.lift+Math.random()*motion.liftVariation:0;
   return {group,part:parts[index],fragmented,harmless:!!motion.harmless,inheritedVelocity:inheritedVelocity.clone(),velocity:direction.multiplyScalar(impulse).add(inheritedVelocity).add(new THREE.Vector3(0,lift,0)),spin,delay};
  });
  if(fracture)this.scene.remove(root);
  for(const group of groups)this.scene.add(group);
  for(const piece of pieces)this.physics.add(piece);
  while(this.bursts.length&&this.bursts.reduce((n,b)=>n+b.pieces.length,0)+pieces.length>DEBRIS_PHYSICS.maxPieces)this.remove(this.bursts[0]);
  const optical=motion===BREAKUP_MOTION.recognizer?createBlast(impact):null;
  if(optical)this.scene.add(optical.mesh,optical.sparks);
  this.bursts.push({pieces,materials,groundShadow,flash,optical,hitPart,motion,subject:event.subject||'recognizer',age,life:motion.life+Math.random()*motion.lifeVariation});
 }
 update(dt){
  for(const job of this.jobs){job.age+=dt;const gone=Math.min(1,job.age/BREAKUP_MOTION.tank.flash);job.flash.scale.setScalar(1+gone*5);job.flash.material.opacity=1-gone;}
  this.work(CUT_MILLISECONDS);
  if(this.ownsPhysics)this.physics.update(dt);
  for(const burst of [...this.bursts]){
   burst.age+=dt;
   const flash=Math.max(0,1-burst.age/burst.motion.flash);burst.flash.visible=!burst.optical&&flash>0;
   burst.optical?.update(burst.age);
   burst.flash.scale.setScalar(1+(1-flash)*5);burst.flash.material.opacity=flash;
   const opacity=Math.min(1,(burst.life-burst.age)/burst.motion.fade);
   for(const material of burst.materials){material.opacity=Math.max(0,opacity);if(material.uniforms?.fade)material.uniforms.fade.value=material.opacity;}
   if(burst.age>=burst.life)this.remove(burst);
  }
 }
 remove(burst){
  for(const piece of burst.pieces)this.physics.remove(piece);
  for(const {group} of burst.pieces){group.traverse(o=>o.geometry?.dispose());this.scene.remove(group);}
  for(const material of burst.materials)material.dispose();
  this.scene.remove(burst.flash);burst.flash.geometry.dispose();burst.flash.material.dispose();
  if(burst.optical){this.scene.remove(burst.optical.mesh,burst.optical.sparks);burst.optical.dispose();}
  this.bursts=this.bursts.filter(b=>b!==burst);
 }
 clear(){for(const {stand,flash} of this.jobs){this.scene.remove(stand,flash);flash.geometry.dispose();flash.material.dispose();}this.jobs=[];for(const burst of [...this.bursts])this.remove(burst);this.physics.clear();}
 dispose(){this.clear();if(this.ownsPhysics)this.physics.dispose();}
}
