import {DIFFUSE_DEPTH_FILTER} from './diffuse-depth-filter.js';
import {DiffuseGroundShadows} from './diffuse-ground-shadows.js';
import {CycleRendererGuard} from './cycle-renderer-guard.js';
import {DEFAULT_WORLD,worldFor} from '../levels/scenario.js';
import * as T from 'three';
import {lowPowerDevice} from './low-power.js';
import {PatchedGeometry} from './patched-geometry.js';
import {createStaticWallShadowGeometry} from './static-wall-shadows.js';
import {RecognizerShadows} from './recognizer-shadows.js';
// Bias measured in depth-buffer units plus receiver slope. Clipped shadow
// vertices are independently rounded to float32; at distant maze coordinates
// one unit allowed entire patches to alternate with the underlying wall.
import {MAZE_SHADOW_STYLE} from './maze-shadow-style.js';
export {MAZE_SHADOW_STYLE} from './maze-shadow-style.js';
export const CLU_WALL_SHADOW=Object.freeze({size:1024,radiusMeters:24,centerStepMeters:.25,depthBias:.00002});
// Nearer by a fixed step only. By its slope too (a factor), what was seen edge-on, as a lift's shaft from high up, showed through the wall's top.
// With mazes more than `farMeters` from the origin (only with ?outerMazes=1) rounding needs the slope's share.
const WALL_SHADOW_DEPTH = Object.freeze({factor: 0, units: -12, farMeters: 4000, far: Object.freeze({factor: -2, units: -4})}),DAMAGE_SHADOW_VERTICES=12288;

const MAZE_MAP=Object.freeze({size:3072,smallSize:2048,marginMeters:4});   // about a metre to a texel
/** How far points reach on each side of `center`, as seen from the light (an update's camera looks the same way). */
function lightBounds(positions,center){
 const view=new T.Matrix4().lookAt(new T.Vector3(-.5,1,-.5),new T.Vector3(),new T.Vector3(0,1,0)).invert(),p=new T.Vector3(),m=MAZE_MAP.marginMeters,box=new T.Box2();
 for(let i=0;i<positions.length;i+=3){p.fromArray(positions,i).sub(center).applyMatrix4(view);box.expandByPoint(p);}
 return {left:box.min.x-m,right:box.max.x+m,bottom:box.min.y-m,top:box.max.y+m};
}
// The maze is static: render its depth maps once, independently of moving casters.
export class MazeShadows extends RecognizerShadows{
 constructor(world,vehicles=[],map=DEFAULT_WORLD,{sharpReceiver=null}={}){
  const {MAZE_INSTANCES,MAZE_LENGTH,WALL_HEIGHT}=map;
  // The decorative facade details can be smaller than a shadow texel. Casting
  // them into the slab's own map creates alternating triangle-shaped patches.
  // Use the shared solid wall prisms for casting, retain relief as receivers.
  const positions=world.slabs.userData.shadowPositions;
  const casterGeometry=positions?new T.BufferGeometry():null;
  if(casterGeometry){casterGeometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));casterGeometry.setAttribute('shadowWallId',new T.Float32BufferAttribute(world.slabs.userData.shadowIds,1));}
  const caster=casterGeometry?new T.Mesh(casterGeometry):world.slabs;caster.updateMatrixWorld(true);
  const casters=MAZE_INSTANCES.map(m=>{
   const root=new T.Group();root.position.set(m.x,WALL_HEIGHT/2,-m.s);
   // A maze alone in its world is fitted whole, however far it reaches from its middle.
   const bounds=MAZE_INSTANCES.length===1&&positions?lightBounds(positions,root.position):null;
   return {root,casters:[caster],radius:MAZE_LENGTH*.85,distance:MAZE_LENGTH*2,...(bounds&&{bounds})};
  });
  const size=casters.length===1&&!lowPowerDevice()?MAZE_MAP.size:MAZE_MAP.smallSize;
  // Floor shadow coverage is exact geometry. Do not cut moving floor shadows
  // with the lower-resolution atlas: its stair steps disagree with this edge.
  if(world.floor)world.floor.userData.exactMazeFloorShadow=true;
  const darkness=MAZE_SHADOW_STYLE.darkness;
  const receivers=[];
  for(const root of vehicles.filter(root=>root!==sharpReceiver))root.traverse(o=>{if(o.isMesh&&!o.userData.breakupExclude)receivers.push(o);});
  super(casters,receivers,0,{size,prefix:'mazeShadow',darkness,excludeSelf:true,filterEdges:true,diffuseSigmaMeters:DIFFUSE_DEPTH_FILTER.sigmaMeters});
  this.casterGeometry=casterGeometry;if(casterGeometry)caster.material.dispose();
  // Clu needs centimeter-scale shadow detail, rather than a whole maze texel.
  // Reuse solid wall casters, but patch only Clu's existing materials.
  if(sharpReceiver){
   const c=CLU_WALL_SHADOW,center=new T.Group(),receivers=[];
   sharpReceiver.traverse(o=>{if(o.isMesh&&!o.userData.breakupExclude)receivers.push(o);});
   this.sharpReceiver=sharpReceiver;this.sharpCenter=center;this.sharpPosition=new T.Vector3();this.sharpLastPosition=new T.Vector3(Infinity,Infinity,Infinity);
   this.sharpShadows=new RecognizerShadows([{root:center,casters:[caster],radius:c.radiusMeters,distance:Math.max(200,WALL_HEIGHT*4)}],receivers,0,{size:c.size,prefix:'mazeShadow',darkness,filterEdges:true,depthBias:c.depthBias,diffuseSigmaMeters:DIFFUSE_DEPTH_FILTER.sigmaMeters});
  }

  // Project exact slab geometry onto the floor and multiply its existing color.
  // Stencil bit 0 makes the operation a union: overlapping triangles/slabs
  // darken each sample only once, preserving grid lines without map stair steps.
  const material=new T.ShaderMaterial({toneMapped:false,depthTest:false,depthWrite:false,side:T.DoubleSide,
   blending:T.CustomBlending,blendSrc:T.ZeroFactor,blendDst:T.SrcColorFactor,
   blendSrcAlpha:T.ZeroFactor,blendDstAlpha:T.OneFactor,
   stencilWrite:true,stencilWriteMask:1,stencilFuncMask:1,stencilRef:1,
   stencilFunc:T.NotEqualStencilFunc,stencilZPass:T.ReplaceStencilOp,
   uniforms:{attenuation:{value:1-darkness}},
   vertexShader:`void main(){vec4 p=modelMatrix*vec4(position,1.);p.xz+=vec2(.5)*max(0.,p.y);p.y=-.06;
#include <begin_vertex>
gl_Position=projectionMatrix*viewMatrix*p;}`,
   fragmentShader:'uniform float attenuation;void main(){gl_FragColor=vec4(vec3(attenuation),1.);\n#include <tonemapping_fragment>\n}'
  });
  this.floorShadow=new T.Mesh(world.slabs.geometry,material);this.floorShadow.frustumCulled=false;this.floorShadow.renderOrder=-1.5;
  this.floorShadow.matrixAutoUpdate=false;
  this.floorShadow.onBeforeRender=()=>{world.slabs.updateWorldMatrix(true,false);this.floorShadow.matrixWorld.copy(world.slabs.matrixWorld);};
  world.slabs.parent.add(this.floorShadow);
  const wallMaterial=material.clone();wallMaterial.depthTest=true;wallMaterial.polygonOffset=true;const depth=MAZE_INSTANCES.some(m=>Math.max(Math.abs(m.x),Math.abs(m.s))>WALL_SHADOW_DEPTH.farMeters)?WALL_SHADOW_DEPTH.far:WALL_SHADOW_DEPTH;wallMaterial.polygonOffsetFactor=depth.factor;wallMaterial.polygonOffsetUnits=depth.units;
  wallMaterial.stencilWriteMask=wallMaterial.stencilFuncMask=wallMaterial.stencilRef=2;
  wallMaterial.vertexShader='void main(){\n#include <begin_vertex>\ngl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}';
  this.wallShadow=new T.Mesh(createStaticWallShadowGeometry(world.slabs,casterGeometry||world.slabs.geometry,{selfShade:true,bakedSelfShade:world.slabs.geometry.hasAttribute('wallSelfShade')}),wallMaterial);
  // Moving carrier shadows and exact maze polygons represent occlusion of
  // the same light. Compose their minimum visibility, not multiplied darkness.
  world.slabs.userData.exactMazeWallShadow=true;
  this.floorShadow.userData.shadowUnionAttenuation=1-darkness;
  this.floorShadow.userData.shadowWorldExpression='p.xyz';
  this.wallShadow.userData.shadowUnionAttenuation=1-darkness;
  this.diffuseGround=new DiffuseGroundShadows(world,map,darkness);
  this.groundShadowGuard=new CycleRendererGuard();this.setGroundShadowMode('diffuse');
  world.carrierShadowOverlays=[this.floorShadow,this.wallShadow,...this.diffuseGround.tiles.map(t=>t.mesh)];
  this.originalWallShadow=this.wallShadow.geometry;
  this.wallShadow.renderOrder=.5;world.slabs.parent.add(this.wallShadow);
 }
 /** The shadows on damaged walls: only those of the faces cut since the last time are made anew. */
 refreshDamage(slabs,revision){
  if(this.damageRevision===revision)return;
  this.damageRevision=revision;const receivers=slabs.userData.damageReceivers,source=this.originalWallShadow;
  if(!receivers){this.damagedShadow?.dispose();this.damagedShadow=null;this.faceShadows=null;this.wallShadow.geometry=source;return;}
  this.damagedShadow??=new PatchedGeometry(source,DAMAGE_SHADOW_VERTICES);this.faceShadows??=new Map();
  if(!this.shadowsOf){   // which triangles of the shadow lie on which of the walls'
   this.shadowsOf=new Map();const of=source.attributes.sourceTriangle.array;
   for(let i=0;i<of.length;i+=3){if(!this.shadowsOf.has(of[i]))this.shadowsOf.set(of[i],[]);this.shadowsOf.get(of[i]).push(i);}
  }
  for(const triangle of slabs.userData.damagedSourceTriangles)for(const i of this.shadowsOf.get(triangle)??[])this.damagedShadow.hide(i,3);
  for(const [face,mesh] of receivers)if(this.faceShadows.get(face)?.mesh!==mesh){
   const geometry=createStaticWallShadowGeometry(mesh,this.casterGeometry||slabs.geometry,{selfShade:true,bakedSelfShade:mesh.geometry.hasAttribute('wallSelfShade')});
   this.faceShadows.set(face,{mesh,geometry});
  }
  this.damagedShadow.replace([...this.faceShadows.values()].map(f=>f.geometry));this.wallShadow.geometry=this.damagedShadow.geometry;
 }
 setGroundShadowMode(mode){
  if(!['sharp','diffuse'].includes(mode))throw Error('Unknown ground shadow mode');
  this.groundShadowMode=mode;this.groundShadowReason=null;this.groundShadowGuard.reset();
  this.floorShadow.visible=mode==='sharp'||!this.diffuseGround.ready;this.diffuseGround.visible=mode==='diffuse';
  this.diffuseEnabled.value=mode==='diffuse'?1:0;
  if(this.sharpShadows){
   const c=DIFFUSE_DEPTH_FILTER,radius=CLU_WALL_SHADOW.radiusMeters+(mode==='diffuse'?c.supportSigmas*c.sigmaMeters:0);
   this.sharpShadows.diffuseEnabled.value=this.diffuseEnabled.value;
   const camera=this.sharpShadows.entries[0].camera;camera.left=camera.bottom=-radius;camera.right=camera.top=radius;camera.updateProjectionMatrix();
   this.sharpShadows.diffuseSigmaUv[0].setScalar(c.sigmaMeters/(2*radius));
   this.sharpLastPosition.set(Infinity,Infinity,Infinity);
  }
 }
 monitorGroundShadows(dt,active,autoFallback,targetFps){
  if(this.groundShadowMode==='diffuse'&&autoFallback&&this.groundShadowGuard.sample(dt,active&&this.diffuseGround.ready,targetFps)){
   this.setGroundShadowMode('sharp');this.groundShadowReason='performance';
   console.info('Diffuse wall shadows: sustained low frame rate; restored sharp floor and vehicle shadows.');
  }
 }
 dispose(){this.diffuseGround.dispose();if(this.wallShadow.geometry!==this.originalWallShadow)this.originalWallShadow.dispose();this.sharpShadows?.dispose();super.dispose();this.casterGeometry?.dispose();this.floorShadow.material.dispose();this.floorShadow.removeFromParent();this.wallShadow.geometry.dispose();this.wallShadow.material.dispose();this.wallShadow.removeFromParent();}
 update(renderer){
  if(this.groundShadowMode==='diffuse'&&!this.diffuseGround.ready){
   try{this.diffuseGround.update(renderer);this.floorShadow.visible=this.diffuseGround.tiles.length===0;this.diffuseGround.visible=true;}
   catch(error){this.setGroundShadowMode('sharp');this.groundShadowReason='initialization';console.warn('Diffuse wall shadows unavailable; using sharp shadows.',error);}
  }
  if(!this.ready){super.update(renderer);this.ready=true;}
  if(!this.sharpReceiver?.visible)return;
  this.sharpReceiver.updateWorldMatrix(true,false);this.sharpReceiver.getWorldPosition(this.sharpPosition);
  const step=CLU_WALL_SHADOW.centerStepMeters;this.sharpPosition.divideScalar(step).round().multiplyScalar(step);
  if(this.sharpPosition.equals(this.sharpLastPosition))return;
  this.sharpCenter.position.copy(this.sharpPosition);this.sharpShadows.update(renderer);this.sharpLastPosition.copy(this.sharpPosition);
 }
}
