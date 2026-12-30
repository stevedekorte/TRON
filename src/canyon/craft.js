// The film's Recognizer for the endless canyon: flat blue-grey, one blue line to an edge, in
// the 15 blocks it is modelled from, so that it can come apart and be drawn together again
// as Flynn's does (1:00:33–1:00:40; and out of a wreck, 0:54:29).
import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {tagRecognizerBlocks} from '../rendering/recognizer-blocks.js';
import {shadedMaterial,SHADOW} from './shadow.js';
import {foldTurn} from '../simulation/recognizer-dynamics.js';

const SCALE=24.740407;                              // to 18.38 m wide, 15 m tall
const TONE=[.0195,.044,.107],LINE=new T.Color(0x5480f7);
// In the opening, as sampled from the film (0:54:29–0:54:45): slate where the light falls, else nearly black; a block's
// lines are grey until it has joined the rest.
const STAGE=Object.freeze({lit:new T.Color(0x34506c),dark:new T.Color(0x05070b),loose:new T.Color(0x55657f),joined:new T.Color(0x2c58e0),rise:.55});
const EDGE=Object.freeze({degrees:35,twin:.45,shortest:.25});   // of two parallel edges closer than `twin`, one is drawn, m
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
 const body=shadedMaterial(SHADOW.craftDepth,{polygonOffset:true,polygonOffsetFactor:1,polygonOffsetUnits:1}),lines=new T.LineBasicMaterial({color:LINE,toneMapped:false}),root=new T.Group(),parts=[],stage={value:0},light={value:new T.Vector3()},shade=body.onBeforeCompile;
 body.onBeforeCompile=shader=>{
  shade(shader);Object.assign(shader.uniforms,{stage,stageLight:light,stageLit:{value:STAGE.lit},stageDark:{value:STAGE.dark}});
  shader.fragmentShader=shader.fragmentShader.replace('uniform float shadowDepth;','uniform float shadowDepth;uniform float stage;uniform vec3 stageLight,stageLit,stageDark;')
   .replace('float facing =','diffuseColor.rgb = mix( diffuseColor.rgb, mix( stageDark, stageLit, smoothstep( -.05, .65, dot( normalize( vNormal ), stageLight ) ) ), stage );\n\tfloat facing =');
 };
 body.customProgramCacheKey=()=>'canyon-craft';
 blocks.forEach((points,index)=>{
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(points,3));
  g.computeBoundingBox();const centre=g.boundingBox.getCenter(new T.Vector3());g.translate(-centre.x,-centre.y,-centre.z);g.computeVertexNormals();
  const n=g.attributes.normal,colors=[];
  for(let i=0;i<n.count;i++){const up=n.getY(i),v=up>.4?1.9:up<-.4?.12:.62-.28*n.getZ(i)+.2*n.getX(i);colors.push(...TONE.map(c=>c*v));}
  g.setAttribute('color',new T.Float32BufferAttribute(colors,3));g.userData.shared=true;
  const mesh=new T.Mesh(g,body),edges=new T.LineSegments(edgesOf(g),lines.clone()),part=new T.Group();edges.geometry.userData.shared=true;
  mesh.castShadow=mesh.receiveShadow=true;part.add(mesh,edges);part.position.copy(centre);root.add(part);
  const p=g.attributes.position;parts.push({part,centre,index,points:Array.from({length:p.count},(_,i)=>[p.getX(i),p.getY(i),p.getZ(i)])});
 });
 return {root,parts,legs:legsOf(parts),stage,light};
}
/** The opening's light on the craft: `k` of it (0: none), from `from` ({x, z}, level), as the camera sees it. */
export function stageCraft({parts,stage,light},k,from,camera){
 stage.value=k;if(from){camera.updateMatrixWorld();light.value.set(from.x,STAGE.rise,from.z).normalize().transformDirection(camera.matrixWorldInverse);}
 for(const {part,joined=1} of parts){const {color}=part.children[1].material;color.copy(LINE);if(k)color.lerp(tint.copy(STAGE.loose).lerp(STAGE.joined,joined),k);}
}
const tint=new T.Color();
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
 const k=foldTurn(fold);
 for(const {side,own,middle} of legs)for(const {part} of own){
  q.setFromAxisAngle(axis.set(0,1,0),side*k*Math.PI);
  part.position.sub(middle).applyQuaternion(q).add(middle);part.position.x-=middle.x*k;part.position.z-=middle.z*k;part.quaternion.premultiply(q);
 }
}
const axis=new T.Vector3(),q=new T.Quaternion();
/** Puts each block where it is: whole, or as `shards` (shards.js) has them `alpha` of a step on; `fold`: of the legs, 0 to 1. */
export function poseCraft({parts,legs},shards=null,alpha=1,fold=0){
 parts.forEach(({part,centre},i)=>{if(shards?.apart)shards.pose(i,alpha,part);else{part.position.copy(centre);part.quaternion.identity();}});
 if(fold)foldLegs(legs,fold);
}
