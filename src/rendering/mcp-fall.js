// The MCP's fall, after the film (1:27:18–1:27:38), once Clu has taken the data from its
// beam. The beam goes pale; the tower's outer shell comes loose with a scatter of orange
// cubes and opens like a flower, showing the drum inside, over an orange glow; the drum opens
// too; everything flares white and is flung outwards against a yellow sky; then it is dark,
// with one thin beam left, which turns blue as the world lights up again.
//
// The simulation has stopped by then: this runs on its own clock, in seconds. The camera cuts
// between four places outside, since Clu is under the tower (src/app/game-app.js holds the
// victory screen until it is over; Enter or Space skips it).
import * as T from 'three';

export const MCP_FALL=Object.freeze({
 seconds:17,
 pale:[0,1.1],loosen:1.7,open:[2.4,8.6],drum:[7.7,10.4],flare:[9.5,10],fling:10,gone:15,
 glow:[2.8,8],yellow:[9.6,10.4],dark:[14.2,15],blue:[15,16],
 petalAngle:1.25,drumAngle:.62,slide:9,      // radians; m in the model's frame
 petals:16,drumPetals:12,cubes:240,
 // [from (s), camera, look at, end camera or null, vertical field of view]: metres from the tower's
 // foot at the game's size, y up, the gate towards +z.
 shots:Object.freeze([
  [1.2,[10,7,235],[0,82,0],[8,7,215],62],
  [6,[150,430,250],[0,60,0],[130,400,220],48],
  [7.8,[-6,7,200],[0,88,0],[-5,7,190],64],
  [10.4,[30,78,480],[0,135,0],[30,78,480],62],
 ]),
});
const F=MCP_FALL,K0=15.4;   // the shell's foot, in the model's frame
const clamp=(t,[a,b])=>Math.max(0,Math.min(1,(t-a)/(b-a)));
const smooth=t=>t*t*(3-2*t);
const hash=n=>{const s=Math.sin(n*127.1+11.7)*43758.5453;return s-Math.floor(s);};

/** What the fall looks like at a time: sky, beam and the shot. Pure, for tests and the view. */
export function fallState(t){
 const dark=smooth(clamp(t,F.dark));
 let shot=null;F.shots.forEach((s,i)=>{if(t>=s[0])shot=i;});
 return {
  pale:smooth(clamp(t,F.pale))*(1-smooth(clamp(t,F.blue))),
  glow:smooth(clamp(t,F.glow))*(1-dark),yellow:smooth(clamp(t,F.yellow))*(1-dark),
  dusk:smooth(clamp(t,F.blue)),thin:t<F.fling?1:t<F.blue[0]?.3:.3+.7*smooth(clamp(t,F.blue)),
  shot,done:t>=F.seconds,
 };
}

export class McpFall{
 /** `body` is the tower's polygon mesh; the pieces are cut from it. `root` is the tower, at its scale. */
 constructor(root,body){
  this.group=new T.Group();this.group.name='MCP fall';this.group.visible=false;root.add(this.group);
  this.flare={value:0};this.pieces=[];
  if(body)this.cut(body);
  this.addDrum();this.addCubes();
 }
 whitened(material){
  const m=material.clone();m.side=T.DoubleSide;
  // Seen from below, in their own shade: some light of their own, towards the film's pale lilac.
  if(m.emissive&&m.color){m.emissive.copy(m.color).lerp(new T.Color(0x8f98d0),.35).multiplyScalar(.34);m.emissiveIntensity=1;}
  m.onBeforeCompile=shader=>{
   shader.uniforms.fallFlare=this.flare;
   shader.fragmentShader='uniform float fallFlare;\n'+shader.fragmentShader.replace('#include <dithering_fragment>','gl_FragColor.rgb=mix(gl_FragColor.rgb,vec3(.5,.51,.57),fallFlare);\n#include <dithering_fragment>');
  };
  m.customProgramCacheKey=()=>'mcp-fall';
  return m;
 }
 /** Cut the shell into petals, one to each rib, and its crown into a ring. */
 cut(body){
  const step=2*Math.PI/F.petals,materials=new Map(),bins=new Map();
  body.updateMatrixWorld(true);
  const toRoot=new T.Matrix4().copy(this.group.parent.matrixWorld).invert().multiply(body.matrixWorld);
  body.traverse(mesh=>{
   if(!mesh.isMesh)return;
   const g=mesh.geometry.index?mesh.geometry.toNonIndexed():mesh.geometry,p=g.attributes.position,n=g.attributes.normal,c=g.attributes.color;
   const groups=g.groups.length?g.groups:[{start:0,count:p.count,materialIndex:0}],list=[].concat(mesh.material);
   const v=new T.Vector3(),normal=new T.Vector3();
   for(const group of groups)for(let i=group.start;i<group.start+group.count;i+=3){
    const corners=[0,1,2].map(k=>new T.Vector3().fromBufferAttribute(p,i+k).applyMatrix4(toRoot));
    v.copy(corners[0]).add(corners[1]).add(corners[2]).divideScalar(3);
    const r=Math.hypot(v.x,v.z);
    if(v.y<74.5&&r<27)continue;    // the bore inside: the drum takes its place
    const key=v.y>=74.5?'crown':(Math.round(Math.atan2(v.x,v.z)/step)+F.petals)%F.petals,material=list[group.materialIndex];
    const id=key+'|'+material.uuid;
    if(!bins.has(id))bins.set(id,{key,material,positions:[],normals:[],colours:[]});
    const bin=bins.get(id);
    corners.forEach((q,k)=>{
     bin.positions.push(q.x,q.y,q.z);
     if(n){normal.fromBufferAttribute(n,i+k).transformDirection(toRoot);bin.normals.push(normal.x,normal.y,normal.z);}
     if(c)bin.colours.push(c.getX(i+k),c.getY(i+k),c.getZ(i+k));
    });
   }
   if(g!==mesh.geometry)g.dispose();
  });
  const holders=new Map();
  for(const {key,material,positions,normals,colours} of bins.values()){
   if(!materials.has(material))materials.set(material,this.whitened(material));
   const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(positions,3));
   if(normals.length)g.setAttribute('normal',new T.Float32BufferAttribute(normals,3));else g.computeVertexNormals();
   if(colours.length)g.setAttribute('color',new T.Float32BufferAttribute(colours,3));
   if(!holders.has(key)){
    const theta=key==='crown'?0:key*step;
    holders.set(key,this.piece(key==='crown'?'crown':'petal',theta,key==='crown'?0:29,key==='crown'?75:K0,holders.size));
   }
   const {inner}=holders.get(key);inner.add(new T.Mesh(g,materials.get(material)));
  }
 }
 // A piece hinges about a horizontal line at its foot, `r` from the axis at height `y`.
 piece(kind,theta,r,y,index){
  const hinge=new T.Group(),inner=new T.Group();
  hinge.rotation.order='YXZ';hinge.rotation.y=theta;
  // The geometry stays in the tower's frame: undo the hinge's own place and turn.
  inner.matrixAutoUpdate=false;
  const home=new T.Vector3(Math.sin(theta)*r,y,Math.cos(theta)*r);
  inner.matrix.makeRotationY(-theta).multiply(new T.Matrix4().makeTranslation(-home.x,-home.y,-home.z));
  hinge.position.copy(home);hinge.add(inner);this.group.add(hinge);
  const piece={kind,theta,home,hinge,inner,seed:index+kind.length*31};
  this.pieces.push(piece);return piece;
 }
 /** The drum inside the shell: twelve tall dark staves, each with pale edges and lights. */
 addDrum(){
  const step=2*Math.PI/F.drumPetals,r=26.4,top=70;
  const dark=this.whitened(new T.MeshBasicMaterial({color:0x161c4c})),pale=this.whitened(new T.MeshBasicMaterial({color:0x8f9fd8}));
  const shade=new T.PlaneGeometry(2*r*Math.tan(step/2)*.98,top-K0),edge=new T.BoxGeometry(.5,top-K0,.5),lamp=new T.BoxGeometry(.25,7,.1);
  for(let i=0;i<F.drumPetals;i++){
   const theta=i*step,p=this.piece('stave',theta,r,K0,i);
   const out=new T.Group();out.position.copy(p.home);out.rotation.y=theta;p.inner.add(out);
   const add=(g,m,x,y,z=0)=>{const mesh=new T.Mesh(g,m);mesh.position.set(x,y,z);out.add(mesh);};
   const half=(top-K0)/2,w=r*Math.tan(step/2)*.96;
   add(shade,dark,0,half);add(edge,pale,-w,half);add(edge,pale,w,half);
   add(lamp,pale,-w*.45,8,.1);add(lamp,pale,w*.3,14,.1);
  }
  // The chamber's lid, so the hole left behind is dark.
  const lid=new T.Mesh(new T.CircleGeometry(27.4,48),new T.MeshBasicMaterial({color:0x05071a}));
  lid.rotation.x=-Math.PI/2;lid.position.y=K0+.05;this.group.add(lid);
 }
 addCubes(){
  const material=new T.MeshLambertMaterial({color:0xffffff,emissive:0x40180c});
  this.cubes=new T.InstancedMesh(new T.BoxGeometry(1,1,1),material,F.cubes);this.cubes.frustumCulled=false;
  const orange=new T.Color(0xe07040),white=new T.Color(0xd8dcec);
  this.flights=Array.from({length:F.cubes},(_,i)=>{
   const h=k=>hash(i*7+k),theta=h(0)*2*Math.PI;
   this.cubes.setColorAt(i,h(1)<.7?orange:white);
   return {at:i<30?F.loosen+h(2)*.9:2.6+h(2)*7,theta,y:18+h(3)*52,r:29+h(4)*7,out:5+h(5)*13,up:1+h(6)*8,size:.5+h(1.5)*h(2.5)*2.6,spin:new T.Vector3(h(8)-.5,h(9)-.5,h(10)-.5).multiplyScalar(7)};
  });
  this.group.add(this.cubes);
 }
 update(t,reducedMotion=false){
  this.group.visible=t>0&&t<F.gone;if(!this.group.visible)return;
  this.flare.value=smooth(clamp(t,F.flare))*(reducedMotion?.5:1)*(1-.35*clamp(t,[10.4,12]));
  const loose=clamp(t,[F.loosen,F.open[0]]),flung=Math.max(0,t-F.fling);
  for(const {kind,theta,home,hinge,seed} of this.pieces){
   const late=hash(seed)*.9,h2=hash(seed+50);
   let angle=0,out=0,rise=0;
   if(kind==='petal'){
    const open=clamp(t,[F.open[0]+late,F.open[1]]),e=open**1.7;
    angle=F.petalAngle*(.85+.3*h2)*e;out=F.slide*e;rise=6*e;
    if(!reducedMotion)angle+=.012*loose*(1-open)*Math.sin(t*31+seed*2);
   }else if(kind==='stave')angle=F.drumAngle*smooth(clamp(t,F.drum));
   else rise=3*loose+26*clamp(t,F.open)**2;
   if(flung){const speed=46+34*h2;out+=speed*flung;rise+=(22+44*hash(seed+9))*flung-3.2*flung*flung;angle+=flung*(.7+1.6*hash(seed+3));}
   hinge.position.set(home.x+Math.sin(theta)*out,home.y+rise,home.z+Math.cos(theta)*out);
   if(kind==='crown')hinge.position.set(0,home.y+rise+flung*30,0);
   hinge.rotation.set(kind==='crown'?flung*.6:angle,theta,flung*(h2-.5)*1.5);
  }
  const m=new T.Matrix4(),q=new T.Quaternion(),e=new T.Euler(),p=new T.Vector3(),s=new T.Vector3();
  this.flights.forEach((c,i)=>{
   const age=t-c.at;
   if(age<=0){this.cubes.setMatrixAt(i,m.makeScale(0,0,0));return;}
   const far=c.r+c.out*age+flung*42,y=c.y+c.up*age-1.4*age*age*.5+flung*flung*2;
   p.set(Math.sin(c.theta)*far,Math.max(1,y),Math.cos(c.theta)*far);
   q.setFromEuler(e.set(c.spin.x*age,c.spin.y*age,c.spin.z*age));
   this.cubes.setMatrixAt(i,m.compose(p,q,s.setScalar(c.size*Math.min(1,age*4))));
  });
  this.cubes.instanceMatrix.needsUpdate=true;
 }
 /** Points the camera for a time; returns false when Clu's own view still holds. `origin` is the tower's foot. */
 static aim(camera,t,origin,yaw,reducedMotion=false){
  const {shot}=fallState(t);if(shot===null)return false;
  const [from,start,look,end,fov]=F.shots[shot],until=F.shots[shot+1]?.[0]??F.seconds,u=reducedMotion?0:clamp(t,[from,until]);
  const place=v=>new T.Vector3(...v).applyAxisAngle(new T.Vector3(0,1,0),yaw).add(origin);
  camera.position.copy(place(start)).lerp(place(end),u);camera.up.set(0,1,0);camera.lookAt(place(look));
  if(camera.fov!==fov){camera.fov=fov;camera.updateProjectionMatrix();}
  camera.updateMatrixWorld(true);
  return true;
 }
 dispose(){this.group.removeFromParent();this.group.traverse(o=>{o.geometry?.dispose();for(const m of o.material?[].concat(o.material):[])m.dispose();});}
}
