// The MCP's end as the game shows it now: in its own courtyard, all of the tower's pieces fly
// apart at once, come down, bounce and lie about the plinth and the courtyard floor (debris.js).
// The film's longer sequence (mcp-fall.js) is set on the film's mesa, which the tower doesn't
// stand on in the game; mcp-ending.js chooses between them.
// Its own clock, in seconds; lengths in the tower's model frame unless noted.
import * as T from 'three';
import {McpFall} from './mcp-fall.js';
import {Debris,DebrisBody,DebrisCube} from './debris.js';
import {MCP_TOWER_SCALE,MCP_PLINTH,plinthHeight,plinthNormal} from '../levels/mcp-plinth-ground.js';

export const MCP_BLAST=Object.freeze({
 seconds:9.6,pale:[0,.8],cut:.8,fling:1.5,flare:.09,flareFade:.55,
 gravity:27,drag:.16,              // m/s² and 1/s
 stump:Object.freeze({radius:27.4,height:15.4}),   // what is left standing of the drum, closed by a lid
 court:143,                        // the courtyard's wall, from the axis, where it is nearest
 // The camera, in metres from the tower's foot at the game's size, y up, the gate towards +z.
 camera:Object.freeze({from:[96,92,318],to:[104,98,342],look:[0,88,0],lookEnd:[0,40,0],turn:[3.2,6.4],fov:58}),
});
const B=MCP_BLAST,clamp=(t,[a,b])=>Math.max(0,Math.min(1,(t-a)/(b-a))),smooth=t=>t*t*(3-2*t);
const hash=n=>{const s=Math.sin(n*127.1+11.7)*43758.5453;return s-Math.floor(s);};

/** What the tower does at a time. `shot` is null while Clu's own view holds, `apart` once it has burst. */
export function blastState(t){
 return {pale:smooth(clamp(t,B.pale))*(1-smooth(clamp(t,[B.fling+.6,B.fling+2]))),thin:1,shot:t>=B.cut?0:null,apart:t>=B.fling,done:t>=B.seconds};
}
/** What the pieces come down on, in the model's frame: see debris.js for the form. */
export function blastGround(p,out){
 const r=Math.hypot(p.x,p.z);
 if(r>B.court){out.set(-p.x/r,0,-p.z/r);return r-B.court;}
 if(r<B.stump.radius&&p.y<B.stump.height){
  const side=B.stump.radius-r,top=B.stump.height-p.y;
  if(top<=side||r<1e-6){out.set(0,1,0);return top;}
  out.set(p.x/r,0,p.z/r);return side;
 }
 const K=MCP_TOWER_SCALE,depth=plinthHeight(p.x*K,p.z*K)/K-p.y;
 if(depth<=0)return depth;
 if(r*K>MCP_PLINTH.radius)out.set(0,1,0);
 else{const n=plinthNormal(p.x*K,p.z*K);if(n.y>.8)out.set(n.x,n.y,n.z);else out.set(0,1,0);}
 return depth*out.y;
}

export class McpBlast extends McpFall{
 constructor(root,body){
  super(root,body,{stage:false});
  this.collar.visible=false;
  this.starts=this.pieces.map(piece=>this.start(piece));
  const world={gravity:B.gravity,drag:B.drag,ground:blastGround,highest:B.stump.height};
  this.debris=new Debris(()=>this.starts.map(s=>new DebrisBody(s)),world);
  this.shower=new Debris(()=>this.flights.map((c,i)=>{
   const out=10+hash(i+3.1)*30,s=Math.sin(c.theta),k=Math.cos(c.theta);
   return new DebrisCube({size:c.size,position:new T.Vector3(s*c.r,c.y,k*c.r),velocity:new T.Vector3(s*out,8+hash(i+5.7)*42,k*out),spin:c.spin.clone()});
  }),world);
 }
 /** How a piece is thrown, and its shape to collide with: corners and the middles of its faces. */
 start({kind,theta,home,hinge,inner,seed}){
  const h=k=>hash(seed*5.3+k),points=[],p=new T.Vector3(),toHinge=new T.Matrix4();
  hinge.updateMatrixWorld(true);toHinge.copy(hinge.matrixWorld).invert();
  inner.traverse(o=>{
   if(!o.isMesh)return;
   const at=o.geometry.attributes.position,index=o.geometry.index,m=new T.Matrix4().multiplyMatrices(toHinge,o.matrixWorld),n=index?.count??at.count;
   for(let i=0;i<n;i+=3){
    const mid=[0,0,0];
    for(let k=0;k<3;k++){p.fromBufferAttribute(at,index?index.getX(i+k):i+k).applyMatrix4(m);points.push(p.toArray());mid[0]+=p.x/3;mid[1]+=p.y/3;mid[2]+=p.z/3;}
    points.push(mid);
   }
  });
  if(kind==='stave')for(const x of [-4,4])for(let y=5;y<50;y+=7)points.push([x,y,-1],[x,y,-4]);   // its long faces have no corners on the way
  const crown=kind==='crown',stave=kind==='stave';
  const out=crown?17:(stave?12:17)+h(1)*(stave?14:15),up=crown?46:(stave?18:22)+h(2)*22,aside=(h(3)-.5)*12+(crown?9:0);
  const s=Math.sin(theta),k=Math.cos(theta);
  return {points,position:home.clone(),quaternion:hinge.quaternion.clone(),
   velocity:new T.Vector3(s*out+k*aside,up,k*out-s*aside),
   spin:new T.Vector3((.4+1.3*h(4))*(h(5)<.75?1:-1),(h(7)-.5)*1.2,(h(6)-.5)*1.8).applyAxisAngle(new T.Vector3(0,1,0),theta)};
 }
 update(t,reducedMotion=false){
  const age=t-B.fling;
  this.group.visible=age>=0;if(!this.group.visible)return;
  this.flare.value=(reducedMotion?.35:1)*(1-smooth(clamp(age,[B.flare,B.flareFade])));
  this.debris.to(age);this.shower.to(age);
  this.pieces.forEach(({hinge},i)=>{const body=this.debris.bodies[i];body.origin(hinge.position);hinge.quaternion.copy(body.quaternion);});
  const m=new T.Matrix4(),s=new T.Vector3();
  this.shower.bodies.forEach((c,i)=>this.cubes.setMatrixAt(i,m.compose(c.position,c.quaternion,s.setScalar(c.size))));
  this.cubes.instanceMatrix.needsUpdate=true;
 }
 /** Points the camera for a time; returns false when Clu's own view still holds. */
 static aim(camera,t,origin,yaw,reducedMotion=false){
  if(t<B.cut)return false;
  const {from,to,look,lookEnd,turn,fov}=B.camera,place=v=>new T.Vector3(...v).applyAxisAngle(new T.Vector3(0,1,0),yaw).add(origin);
  camera.position.copy(place(from)).lerp(place(to),reducedMotion?0:clamp(t,[B.cut,B.seconds]));
  camera.up.set(0,1,0);camera.lookAt(place(look).lerp(place(lookEnd),smooth(clamp(t,turn))));camera.fov=fov;camera.updateProjectionMatrix();camera.updateMatrixWorld(true);
  return true;
 }
}
