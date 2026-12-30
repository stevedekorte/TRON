// The MCP's fall, after the film (1:27:21-1:27:40), once Clu has taken the data from its
// beam. The beam goes pale. The outer shell comes loose with a scatter of red and white cubes;
// its plates swing out and up from their tops, like an umbrella, over a smooth dark drum, while
// the horizon glows red. From above, they stand out in a ring over a web of red lines. The drum
// opens into thick staves around a steel pole; they drop flat, everything turns white, snaps
// together again and bursts: slivers and rings fly up over the mesa's rim into an orange sky.
// Then it is dark, and sparks run out along the red lines and turn them blue.
//
// Not in use at present (mcp-ending.js): it waits for the tower to stand on such a mesa in the game.
//
// The simulation has stopped by then: this runs on its own clock, in seconds. The camera cuts
// between places of its own, on a stage without the maze (mcp-fall-stage.js), since Clu is
// under the tower (src/app/game-app.js holds the victory screen until it is over; Enter or
// Space skips it).
import * as T from 'three';
import {makeTowerMetal,towerFrame,TOWER_METAL} from './mcp-tower-metal.js';
import {FallStage,FALL_LAYER} from './mcp-fall-stage.js';

export const MCP_FALL=Object.freeze({
 seconds:18.2,
 pale:[0,1.1],loosen:1.7,lift:[2.5,5.4],spread:[5.4,7],drum:[5.8,7.6],flat:[8.85,9.2],flare:[9,9.35],gather:[9.35,9.9],fling:10,gone:10,
 glow:[2.8,7],yellow:[9.9,11],dark:[13.5,14.2],blue:[14.4,14.6],
 liftAngle:1.02,spreadAngle:1.5,gatherAngle:2.75,drumAngle:.5,   // radians
 slide:9,far:34,sink:17,                                          // m in the model's frame
 petals:16,drumPetals:14,cubes:240,
 // [from (s), scene, camera, look at, end camera, vertical field of view,
 // how far the lens is shifted up (half heights), which keeps uprights upright]: metres from the
 // tower's foot at the game's size, y up, the gate towards +z.
 shots:Object.freeze([
  [1.2,'close',[0,30,212],[0,105,0],[0,30,168],53],
  [5.4,'above',[150,560,330],[-60,60,-20],[140,530,310],46],
  [7,'close',[0,34,222],[0,128,0],[0,34,208],60],
  [10,'burst',[0,-4,268],[0,54,0],[0,-6,292],40],
  [14.6,'dawn',[0,14,0],[0,14,-600],[0,14,0],40,.62],
 ]),
});
const F=MCP_FALL,K0=15.4,TOP=74,BORE=27.02;   // the shell's foot and the plates' upper ends, and the bore's radius, in the model's frame
const clamp=(t,[a,b])=>Math.max(0,Math.min(1,(t-a)/(b-a)));
const smooth=t=>t*t*(3-2*t);
const hash=n=>{const s=Math.sin(n*127.1+11.7)*43758.5453;return s-Math.floor(s);};

/** The part of a convex polygon ([{p,n}]) between two bearings about the y axis, less than half a turn apart. */
export function clipToSector(corners,from,to){
 let shape=corners;
 for(const [x,z] of [[Math.cos(from),-Math.sin(from)],[-Math.cos(to),Math.sin(to)]]){
  const next=[],side=shape.map(({p})=>p[0]*x+p[2]*z);
  shape.forEach((a,i)=>{
   const j=(i+1)%shape.length,b=shape[j];
   if(side[i]>=0)next.push(a);
   if((side[i]>=0)!==(side[j]>=0)){const u=side[i]/(side[i]-side[j]),mix=key=>a[key].map((v,k)=>v+(b[key][k]-v)*u);next.push({p:mix('p'),n:mix('n')});}
  });
  shape=next;if(shape.length<3)return [];
 }
 return shape;
}

/** What the fall looks like at a time: sky, beam and the shot. Pure, for tests and the view. */
export function fallState(t){
 const dark=smooth(clamp(t,F.dark));
 let shot=null;F.shots.forEach((s,i)=>{if(t>=s[0])shot=i;});
 return {
  pale:smooth(clamp(t,F.pale))*(1-smooth(clamp(t,F.blue))),
  glow:smooth(clamp(t,F.glow))*(1-dark),yellow:smooth(clamp(t,F.yellow))*(1-dark),
  dusk:smooth(clamp(t,F.blue)),thin:1,
  shot,done:t>=F.seconds,
 };
}

export class McpFall{
 /** `body` is the tower's polygon mesh; the pieces are cut from it. `root` is the tower, at its scale. */
 constructor(root,body,{stage=true}={}){
  this.group=new T.Group();this.group.name='MCP fall';this.group.visible=false;root.add(this.group);
  this.flare={value:0};this.frame=towerFrame(root);this.pieces=[];
  if(body)this.cut(body);
  this.addDrum();this.addCubes();
  this.group.traverse(o=>o.layers.enable(FALL_LAYER));   // and still in the world, for VR and the free camera
  this.stage=stage?new FallStage(root,root.scale.x):null;
 }
 whitened(material){
  const m=material.clone();let metal=false;m.side=T.DoubleSide;
  if(m.isMeshStandardMaterial){
   const tint=TOWER_METAL.tints[m.name.replace(/^MCP_/,'')];
   if(tint){m.color.fromArray(tint);m.vertexColors=false;}
   metal=!!tint||!m.name;   // not the lamps and red lines
  }
  m.onBeforeCompile=shader=>{
   shader.uniforms.fallFlare=this.flare;
   shader.fragmentShader='uniform float fallFlare;\n'+shader.fragmentShader.replace('#include <dithering_fragment>','gl_FragColor.rgb=mix(gl_FragColor.rgb,vec3(.47,.54,.62),fallFlare);\n#include <dithering_fragment>');
  };
  m.customProgramCacheKey=()=>'mcp-fall';
  return metal?makeTowerMetal(m,this.frame):m;
 }
 /** Cut the shell into petals, down the middle of each arch as in the film, and its crown into a ring. */
 cut(body){
  const step=2*Math.PI/F.petals,materials=new Map(),bins=new Map();
  body.updateMatrixWorld(true);
  const toRoot=new T.Matrix4().copy(this.group.parent.matrixWorld).invert().multiply(body.matrixWorld);
  const add=(key,material,corners)=>{
   const id=key+'|'+material.uuid;
   if(!bins.has(id))bins.set(id,{key,material,positions:[],normals:[]});
   const bin=bins.get(id);
   for(let i=2;i<corners.length;i++)for(const c of [corners[0],corners[i-1],corners[i]]){bin.positions.push(...c.p);bin.normals.push(...c.n);}
  };
  body.traverse(mesh=>{
   if(!mesh.isMesh)return;
   const g=mesh.geometry.index?mesh.geometry.toNonIndexed():mesh.geometry,p=g.attributes.position,n=g.attributes.normal;
   const groups=g.groups.length?g.groups:[{start:0,count:p.count,materialIndex:0}],list=[].concat(mesh.material);
   const v=new T.Vector3();
   for(const group of groups)for(let i=group.start;i<group.start+group.count;i+=3){
    const corners=[0,1,2].map(k=>({p:v.fromBufferAttribute(p,i+k).applyMatrix4(toRoot).toArray(),n:v.fromBufferAttribute(n,i+k).transformDirection(toRoot).toArray()}));
    const middle=[0,1,2].map(k=>(corners[0].p[k]+corners[1].p[k]+corners[2].p[k])/3),material=list[group.materialIndex];
    if(middle[1]>=74.5){add('crown',material,corners);continue;}
    if(corners.every(({p:[x,,z]})=>Math.hypot(x,z)<BORE))continue;    // the bore inside: the drum takes its place
    for(let k=0;k<F.petals;k++){
     const part=clipToSector(corners,k*step,(k+1)*step);
     if(part.length>2)add(k,material,part);
    }
   }
   if(g!==mesh.geometry)g.dispose();
  });
  const holders=new Map();
  for(const {key,material,positions,normals} of bins.values()){
   if(!materials.has(material))materials.set(material,this.whitened(material));
   const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(positions,3));g.setAttribute('normal',new T.Float32BufferAttribute(normals,3));
   if(!holders.has(key)){
    const crown=key==='crown',theta=crown?0:(key+.5)*step;
    holders.set(key,this.piece(crown?'crown':'petal',theta,crown?0:29,crown?75:TOP,holders.size));
   }
   const {inner}=holders.get(key);inner.add(new T.Mesh(g,materials.get(material)));
  }
 }
 // A piece hinges about a horizontal line across it, `r` from the axis at height `y`.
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
 /** The drum inside the shell: thick dark staves with pale edges and lights, closed to a smooth cylinder. */
 addDrum(){
  const step=2*Math.PI/F.drumPetals,r=26.4,top=66,height=top-K0;
  const dark=this.whitened(new T.MeshStandardMaterial({color:new T.Color(.62,.75,1)})),inner=this.whitened(new T.MeshBasicMaterial({color:0x191a30})),pale=this.whitened(new T.MeshBasicMaterial({color:0x8f9fd8}));
  this.staveSkins=[{m:dark,closed:dark.color.clone()}];   // they turn nearly black as they open
  const skin=new T.CylinderGeometry(r,r,height,6,1,true,-step/2*.985,step*.985),edge=new T.BoxGeometry(.35,height,.5),lamp=new T.BoxGeometry(.4,3.4,.15);
  const w=r*Math.sin(step/2)*.97,slab=new T.BoxGeometry(w*1.7,height,4),rim=new T.BoxGeometry(w*1.7,.5,4.1);
  for(let i=0;i<F.drumPetals;i++){
   const theta=i*step,p=this.piece('stave',theta,r,K0,i);
   const out=new T.Group();out.position.copy(p.home);out.rotation.y=theta;p.inner.add(out);
   const add=(g,m,x,y,z=0)=>{const mesh=new T.Mesh(g,m);mesh.position.set(x,y,z);out.add(mesh);};
   const back=r*Math.cos(step/2)-r;   // the skin's edges lie this far behind its middle
   add(skin,dark,0,height/2,-r);add(slab,inner,0,height/2,back-2.2);add(rim,pale,0,height-.1,back-2.2);
   add(edge,pale,-w,height/2,back);add(edge,pale,w,height/2,back);
   for(const x of [-.55,0,.55])add(lamp,pale,x*w,4.5,back*x*x*1.3+.05);
  }
  // The collar over the drum, and the lid under it, so the hole left behind is dark.
  const collar=new T.Mesh(new T.CylinderGeometry(12,17,9,40),new T.MeshBasicMaterial({color:0x2c1a48}));collar.position.y=71;this.group.add(collar);this.collar=collar;
  const lid=new T.Mesh(new T.CircleGeometry(27.4,48),new T.MeshBasicMaterial({color:0x05071a}));
  lid.rotation.x=-Math.PI/2;lid.position.y=K0+.05;this.group.add(lid);
 }
 addCubes(){
  const material=new T.MeshLambertMaterial({color:0xffffff,emissive:0x3a1012});
  this.cubes=new T.InstancedMesh(new T.BoxGeometry(1,1,1),material,F.cubes);this.cubes.frustumCulled=false;
  const red=new T.Color(0xd83a3a),white=new T.Color(0xd8dcec);
  this.flights=Array.from({length:F.cubes},(_,i)=>{
   const h=k=>hash(i*7+k),theta=h(0)*2*Math.PI;
   this.cubes.setColorAt(i,h(1)<.72?red:white);
   return {at:i<30?F.loosen+h(2)*.9:2.6+h(2)*7,theta,y:18+h(3)*52,r:29+h(4)*7,out:5+h(5)*13,up:1+h(6)*8,size:.5+h(1.5)*h(2.5)*2.6,spin:new T.Vector3(h(8)-.5,h(9)-.5,h(10)-.5).multiplyScalar(7)};
  });
  this.group.add(this.cubes);
 }
 update(t,reducedMotion=false){
  const shot=fallState(t).shot;
  if(shot===null){this.group.visible=this.stage.group.visible=false;return;}
  this.stage.group.visible=true;this.stage.update(F.shots[shot][1],t-F.shots[shot][0],reducedMotion);
  this.group.visible=t<F.gone;if(!this.group.visible)return;
  this.flare.value=smooth(clamp(t,F.flare))*(reducedMotion?.5:1);
  const loose=clamp(t,[F.loosen,F.lift[0]]),spread=smooth(clamp(t,F.spread)),gather=smooth(clamp(t,F.gather)),drift=clamp(t,[F.spread[1],F.gather[0]]);
  for(const {kind,theta,home,hinge,seed} of this.pieces){
   const late=hash(seed)*.55,h2=hash(seed+50);
   let angle=0,out=0,rise=0;
   if(kind==='petal'){
    // Out and up from the top; then loose, afloat in a ring; then snapped upright about the pole.
    const lift=clamp(t,[F.lift[0]+late,F.lift[1]])**1.6;
    angle=-(F.liftAngle*lift+(F.spreadAngle-F.liftAngle)*spread+.1*(h2-.5)*spread);
    out=F.slide*lift+(F.far-F.slide)*spread+7*drift;rise=5*lift-(F.sink+8*(h2-.5))*spread;
    if(!reducedMotion)angle+=.01*loose*(1-lift)*Math.sin(t*31+seed*2);
    angle+=(-F.gatherAngle+.5*(h2-.5)-angle)*gather;out+=(-9+16*(late-.27)-out)*gather;rise+=(-50+34*(hash(seed+90)-.5)-rise)*gather;
   }else if(kind==='stave'){
    angle=F.drumAngle*smooth(clamp(t,F.drum));
    angle+=(1.45-angle)*clamp(t,F.flat)**2;angle+=(.75+.5*h2-angle)*gather;
    hinge.scale.setScalar(1-.55*clamp(t,F.flat));
   }else rise=1.5*loose+70*clamp(t,[F.lift[0],F.spread[0]])**2;
   hinge.position.set(home.x+Math.sin(theta)*out,home.y+rise,home.z+Math.cos(theta)*out);
   if(kind==='crown'){hinge.position.set(0,home.y+rise,0);hinge.visible=t<F.spread[0];}
   hinge.rotation.set(kind==='crown'?0:angle,theta,0);
  }
  for(const {m,closed} of this.staveSkins)m.color.copy(closed).lerp(new T.Color(0x0b0a16),smooth(clamp(t,F.drum)));
  this.collar.position.y=71+30*smooth(clamp(t,F.drum));
  const m=new T.Matrix4(),q=new T.Quaternion(),e=new T.Euler(),p=new T.Vector3(),s=new T.Vector3();
  this.flights.forEach((c,i)=>{
   const age=t-c.at;
   if(age<=0){this.cubes.setMatrixAt(i,m.makeScale(0,0,0));return;}
   const far=c.r+c.out*age,y=c.y+c.up*age-1.4*age*age*.5;
   p.set(Math.sin(c.theta)*far,Math.max(1,y),Math.cos(c.theta)*far);
   q.setFromEuler(e.set(c.spin.x*age,c.spin.y*age,c.spin.z*age));
   this.cubes.setMatrixAt(i,m.compose(p,q,s.setScalar(c.size*Math.min(1,age*4))));
  });
  this.cubes.instanceMatrix.needsUpdate=true;
 }
 /** Points the camera for a time; returns false when Clu's own view still holds. `origin` is the tower's foot. */
 static aim(camera,t,origin,yaw,reducedMotion=false){
  const {shot}=fallState(t);if(shot===null)return false;
  const [from,,start,look,end,fov,shift=0]=F.shots[shot],until=F.shots[shot+1]?.[0]??F.seconds,u=reducedMotion?0:clamp(t,[from,until]);
  const place=v=>new T.Vector3(...v).applyAxisAngle(new T.Vector3(0,1,0),yaw).add(origin);
  camera.position.copy(place(start)).lerp(place(end),u);camera.up.set(0,1,0);camera.lookAt(place(look));
  camera.fov=fov;camera.updateProjectionMatrix();
  if(shift){camera.projectionMatrix.elements[9]=shift;camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();}
  camera.updateMatrixWorld(true);
  return true;
 }
 dispose(){for(const g of [this.group,this.stage?.group].filter(Boolean)){g.removeFromParent();g.traverse(o=>{o.geometry?.dispose();for(const m of o.material?[].concat(o.material):[])m.dispose();});}}
}
