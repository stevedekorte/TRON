import * as T from 'three';

// Exact silhouettes share one stencil bit: overlapping wall shadows darken
// the floor once. Main-scene MSAA filters the edge without a shadow-map blur.
export const FLOOR_WALL_SHADOWS=Object.freeze({darkness:.88,stencilBit:4,renderOrder:-1.7,floorFaceMeters:.05});

/**
 * The triangles that cast a floor shadow: those reaching above floorY. A face lying
 * on the floor would project onto itself and darken the floor without any light
 * being blocked. The arena model has one along its east wall, a fan of slivers from
 * the inner south-east corner, which looked like a wall shadow against the light.
 * Returns the geometry itself when nothing is removed.
 */
export function floorCasterGeometry(geometry,matrixWorld,floorY){
 const position=geometry.attributes.position,index=geometry.index,count=index?index.count:position.count;
 const y=new Float32Array(position.count),e=matrixWorld.elements;
 for(let i=0;i<position.count;i++)y[i]=e[1]*position.getX(i)+e[5]*position.getY(i)+e[9]*position.getZ(i)+e[13];
 const kept=[];
 for(let t=0;t+2<count;t+=3){
  const a=index?index.getX(t):t,b=index?index.getX(t+1):t+1,c=index?index.getX(t+2):t+2;
  if(Math.max(y[a],y[b],y[c])>floorY)kept.push(a,b,c);
 }
 if(kept.length===count-count%3)return geometry;
 const casters=new T.BufferGeometry();casters.setAttribute('position',position);casters.setIndex(kept);
 return casters;
}

export class ProjectedFloorShadows {
 constructor(root,sources,floors,{tapered=false}={}){
  this.root=root;this.sources=sources;this.floors=floors;this.strengths=new Float32Array([1]);
  this.group=new T.Group();this.group.name='Exact wall floor shadows';root.parent.add(this.group);
  this.inverse=new T.Matrix4();this.arenaCenter=new T.Vector3();this.floorPoint=new T.Vector3();
  this.uniforms={attenuation:{value:1-FLOOR_WALL_SHADOWS.darkness},arenaCenter:{value:this.arenaCenter},arenaHalfSize:{value:new T.Vector2()},floorElevation:{value:new T.Vector2()}};
  const project=`vec4 world=modelMatrix*${tapered?'instanceMatrix*vec4(tapered,1.)':'vec4(position,1.)'};
   world.xz+=vec2(.5)*max(0.,world.y);
   bool arena=all(lessThanEqual(abs(world.xz-arenaCenter.xz),arenaHalfSize));
   world.y=arena?floorElevation.x:floorElevation.y;
   gl_Position=projectionMatrix*viewMatrix*world;`;
  const declarations='uniform vec3 arenaCenter;uniform vec2 arenaHalfSize,floorElevation;\n';
  const vertexShader=tapered?declarations+sources[0].material.vertexShader.replace('gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(tapered,1.);',project):declarations+`void main(){${project}}`;
  this.material=new T.ShaderMaterial({
   uniforms:{...(tapered?sources[0].material.uniforms:{}),...this.uniforms},vertexShader,
   fragmentShader:'uniform float attenuation;void main(){gl_FragColor=vec4(vec3(attenuation),1.);}',
   toneMapped:false,side:T.DoubleSide,depthTest:false,depthWrite:false,
   blending:T.CustomBlending,blendSrc:T.ZeroFactor,blendDst:T.SrcColorFactor,blendSrcAlpha:T.ZeroFactor,blendDstAlpha:T.OneFactor,
   stencilWrite:true,stencilWriteMask:FLOOR_WALL_SHADOWS.stencilBit,stencilFuncMask:FLOOR_WALL_SHADOWS.stencilBit,stencilRef:FLOOR_WALL_SHADOWS.stencilBit,stencilFunc:T.NotEqualStencilFunc,stencilZPass:T.ReplaceStencilOp,
  });
  this.meshes=sources.map(source=>{
   const mesh=source.isInstancedMesh?new T.InstancedMesh(source.geometry,this.material,source.instanceMatrix.count):new T.Mesh(source.geometry,this.material);
   if(source.isInstancedMesh)mesh.instanceMatrix=source.instanceMatrix;
   mesh.matrixAutoUpdate=false;mesh.frustumCulled=false;mesh.renderOrder=FLOOR_WALL_SHADOWS.renderOrder;this.group.add(mesh);return mesh;
  });
  this.material.onBeforeRender=()=>{this.uniforms.attenuation.value=1-FLOOR_WALL_SHADOWS.darkness*this.strengths[0];};
 }
 update(){
  this.group.visible=this.root.visible;
  if(!this.group.visible)return;
  this.root.updateWorldMatrix(true,true);this.group.updateWorldMatrix(true,false);this.inverse.copy(this.group.matrixWorld).invert();
  const arena=this.floors[0],ground=this.floors[1]??arena;
  arena.updateWorldMatrix(true,false);arena.getWorldPosition(this.arenaCenter);ground.getWorldPosition(this.floorPoint);
  this.uniforms.floorElevation.value.set(this.arenaCenter.y,this.floorPoint.y);
  this.uniforms.arenaHalfSize.value.set((arena.geometry.parameters.width??932)/2,(arena.geometry.parameters.height??932)/2);
  for(let i=0;i<this.sources.length;i++){
   const source=this.sources[i],mesh=this.meshes[i];source.updateWorldMatrix(true,false);
   if(source.isInstancedMesh){mesh.geometry=source.geometry;mesh.count=source.count;}
   else if(mesh.userData.source!==source.geometry){
    // Static walls: filtered once per geometry (breaches swap in new geometry).
    if(mesh.geometry!==mesh.userData.source)mesh.geometry.dispose();
    mesh.userData.source=source.geometry;
    mesh.geometry=floorCasterGeometry(source.geometry,source.matrixWorld,Math.max(this.arenaCenter.y,this.floorPoint.y)+FLOOR_WALL_SHADOWS.floorFaceMeters);
   }
   mesh.visible=source.visible;mesh.matrix.multiplyMatrices(this.inverse,source.matrixWorld);
  }
 }
 dispose(){this.group.removeFromParent();for(const mesh of this.meshes){if(mesh.isInstancedMesh)mesh.dispose();else if(mesh.userData.source&&mesh.geometry!==mesh.userData.source)mesh.geometry.dispose();}this.material.dispose();}
}
