// The film's Recognizer for the endless canyon: flat blue-grey, one blue line to an edge, in
// the 15 blocks it is modelled from, so that it can come apart and be drawn together again
// as Flynn's does (1:00:33–1:00:40; and out of a wreck, 0:54:29).
import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {tagRecognizerBlocks} from '../rendering/recognizer-blocks.js';
import {shadedMaterial,SHADOW} from './shadow.js';

const SCALE=24.740407;                              // to 18.38 m wide, 15 m tall
const TONE=[.0195,.044,.107],LINE=new T.Color(.075,.28,.95);
const EDGE=Object.freeze({degrees:35,twin:.45,shortest:.25});   // of two parallel edges closer than `twin`, one is drawn, m
export const APART=Object.freeze({
 drift:3.4,sink:1.6,turn:1.1,sway:.35,swayRate:1.7,          // at the most: m, m, rad, rad, rad/s
 roof:Object.freeze([1.45,.5]),                              // the roof's halves swing up, rad: on the side struck, and the other
 // The ways it can come apart, one drawn at each blow: how far the roof's halves swing [struck, other],
 // how much the legs and the rest turn, how far things drift out and down, and a twist of the whole, rad.
 ways:Object.freeze([
  {roof:[1,1],legs:1,rest:1,drift:1,sink:1,twist:0},        // one half stands up, as in the film
  {roof:[.85,2.1],legs:.6,rest:.8,drift:1.15,sink:.6,twist:0},  // both, like wings
  {roof:[-.35,-.9],legs:1.9,rest:1.3,drift:1.35,sink:1.9,twist:0},  // the roof droops and the legs are flung out
  {roof:[.5,.6],legs:1.2,rest:1.8,drift:.9,sink:1.2,twist:.9},  // wrung round
  {roof:[.25,.4],legs:.35,rest:.5,drift:2,sink:.3,twist:-.25},  // drawn out sideways
 ].map(Object.freeze)),
 lost:Object.freeze({speed:11,gravity:14,spin:2.6}),
});
// Outlines: real corners only. The model's trim strips are flat borders of the same faces.
function edgesOf(geometry){
 const p=new T.EdgesGeometry(geometry,EDGE.degrees).attributes.position,all=[];
 for(let i=0;i<p.count;i+=2){const a=new T.Vector3().fromBufferAttribute(p,i),b=new T.Vector3().fromBufferAttribute(p,i+1);all.push({a,b,length:a.distanceTo(b)});}
 all.sort((e,f)=>f.length-e.length);
 const kept=[],line=new T.Line3(),near=new T.Vector3();
 for(const e of all){
  if(e.length<EDGE.shortest)continue;
  if(kept.some(k=>{line.set(k.a,k.b);return [e.a,e.b].every(v=>line.closestPointToPoint(v,true,near).distanceTo(v)<EDGE.twin);}))continue;
  kept.push(e);
 }
 return new T.BufferGeometry().setFromPoints(kept.flatMap(e=>[e.a,e.b]));
}
export async function loadCraft(url){
 const {scene}=await new GLTFLoader().loadAsync(url),middle=new T.Box3().setFromObject(scene).getCenter(new T.Vector3()),meshes=[];
 scene.updateMatrixWorld(true);
 scene.traverse(o=>{if(!o.isMesh)return;const geometry=(o.geometry.index?o.geometry.toNonIndexed():o.geometry.clone()).applyMatrix4(o.matrixWorld).translate(-middle.x,-middle.y,-middle.z).scale(SCALE,SCALE,SCALE);meshes.push({geometry});});
 const count=tagRecognizerBlocks(meshes),blocks=Array.from({length:count},()=>[]);
 for(const {geometry:{attributes:{position:p,breakupBlock:tag}}} of meshes)for(let i=0;i<p.count;i++)blocks[tag.getX(i)].push(p.getX(i),p.getY(i),p.getZ(i));
 const body=shadedMaterial(SHADOW.craftDepth,{polygonOffset:true,polygonOffsetFactor:1,polygonOffsetUnits:1}),lines=new T.LineBasicMaterial({color:LINE,toneMapped:false}),root=new T.Group(),parts=[];
 blocks.forEach((points,index)=>{
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(points,3));
  g.computeBoundingBox();const centre=g.boundingBox.getCenter(new T.Vector3());g.translate(-centre.x,-centre.y,-centre.z);g.computeVertexNormals();
  const n=g.attributes.normal,colors=[];
  for(let i=0;i<n.count;i++){const up=n.getY(i),v=up>.4?1.9:up<-.4?.12:.62-.28*n.getZ(i)+.2*n.getX(i);colors.push(...TONE.map(c=>c*v));}
  g.setAttribute('color',new T.Float32BufferAttribute(colors,3));g.userData.shared=true;
  const mesh=new T.Mesh(g,body),edges=new T.LineSegments(edgesOf(g),lines),part=new T.Group();edges.geometry.userData.shared=true;
  mesh.castShadow=mesh.receiveShadow=true;part.add(mesh,edges);part.position.copy(centre);root.add(part);
  const size=g.boundingBox.getSize(new T.Vector3());
  // The halves of the roof: wide blocks high up on either side.
  parts.push({part,centre,index,half:size.x>7&&size.x<11&&Math.abs(centre.x)>3?Math.sign(centre.x):0});
 });
 return {root,parts,legs:legsOf(parts)};
}
// The legs fold as in Clu's game (rendering/models.js): each turns half round about its own
// middle, and slides in under the body.
function legsOf(parts){
 return [-1,1].map(side=>{
  const own=parts.filter(({centre})=>centre.y<0&&centre.x*side>6),box=new T.Box3();
  for(const {part,centre} of own)box.union(part.children[0].geometry.boundingBox.clone().translate(centre));
  return {side,own,middle:box.getCenter(new T.Vector3())};
 });
}
function foldLegs(legs,fold){
 const t=Math.min(1,fold),k=t*t*(3-2*t);
 for(const {side,own,middle} of legs)for(const {part} of own){
  q.setFromAxisAngle(axis.set(0,1,0),side*k*Math.PI);
  part.position.sub(middle).applyQuaternion(q).add(middle);part.position.x-=middle.x*k;part.position.z-=middle.z*k;part.quaternion.premultiply(q);
 }
}
const axis=new T.Vector3(),q=new T.Quaternion(),chance=(i,k,seed)=>{const v=Math.sin(i*127.1+k*311.7+seed*74.7)*43758.5453;return (v-Math.floor(v))*2-1;};
/** Puts each block where it is: `spread` 0 whole to 1; `apart` {time, side, seed}; `lost`: seconds since the last blow, or 0; `fold`: of the legs, 0 to 1. */
export function poseCraft({parts,legs},spread,apart,lost=0,fold=0){
 for(const {part,centre,index,half} of parts){
  part.position.copy(centre);part.quaternion.identity();if(!spread||!apart)continue;
  const {side,seed,time}=apart,W=APART.ways[seed%APART.ways.length],leg=centre.y<0&&Math.abs(centre.x)>6,much=leg?W.legs:W.rest,r=k=>chance(index,k,seed),struck=half&&(side?side===half:half===(seed%2?1:-1)),k=spread*(1+.25*r(9)*(1-spread));
  const cockpit=Math.abs(centre.x)<1&&centre.y>4?.12:1;                 // the pilot's part stays
  part.position.x+=k*cockpit*(Math.sign(centre.x)*APART.drift*W.drift*(.35+.65*Math.min(1,Math.abs(centre.x)/8))+1.2*r(1));
  part.position.y+=k*cockpit*(half?1.4:-APART.sink*W.sink*(.5+.5*r(2)));part.position.z+=k*cockpit*1.8*r(3);
  if(half)axis.set(.15*r(4),.2*r(5),1).normalize();else axis.set(r(4),r(5),r(6)+.01).normalize();
  const angle=half?half*APART.roof[struck?0:1]*W.roof[struck?0:1]*k:k*cockpit*(much*APART.turn*(.5+.5*Math.abs(r(7)))+APART.sway*Math.sin(time*APART.swayRate+index));
  part.quaternion.setFromAxisAngle(axis,angle);
  if(half){   // about its inner end
   const inner=new T.Vector3(-centre.x*.85,0,0);part.position.add(inner).sub(inner.applyQuaternion(part.quaternion));
  }
  if(W.twist){   // about the cockpit: the farther down, the more
   const a=W.twist*k*(4-centre.y)/8;part.position.applyAxisAngle(axis.set(0,1,0),a);part.quaternion.premultiply(q.setFromAxisAngle(axis,a));
  }
  if(lost){
   const L=APART.lost;part.position.x+=(Math.sign(centre.x)*.6+r(1))*L.speed*lost;part.position.z+=r(3)*L.speed*lost;
   part.position.y+=(4+5*r(2))*lost-L.gravity*lost*lost/2;
   part.quaternion.multiply(q.setFromAxisAngle(axis.set(r(5),r(6),r(4)+.01).normalize(),L.spin*(1+r(8))*lost));
  }
 }
 if(fold)foldLegs(legs,fold);
}
