// Development review (?outsideScene=1): the pit floor walls join the game's
// exact directional shadows. Floor shadows reuse the arena's projected-silhouette
// pass; wall-on-wall shadows use the maze's precomputed exact polygons. Both
// follow the shared light direction (.5,-1,.5) and darkness.
import * as T from 'three';
import {ProjectedFloorShadows,FLOOR_WALL_SHADOWS} from './projected-floor-shadows.js';
import {createStaticWallShadowGeometry} from './static-wall-shadows.js';
import {PIT_FLOOR_BACKPLANE_DEPTH_OFFSET} from './outside-arena-scene.js';

export const PIT_FLOOR_SHADOWS=Object.freeze({
  floorRenderOrder:-1.9,       // before the projected floor shadows (-1.7) so they can darken it
  wallStencilBit:8,            // own union bit: overlapping polygons darken a pixel once
  wallDepthOffset:{factor:-2,units:-4},
  // The recessed backplane runs behind the pillars, whose bases are flush with
  // it, so shadows on the hidden part cannot be kept behind the pillars by depth
  // alone. Draw order does it: backplane, then its shadows, then the pillars
  // (renderOrder 0) cover them. Own stencil bit, so pillar shadows drawn later
  // are not masked by backplane shadows in the same pixels.
  backplaneDepthOffset:PIT_FLOOR_BACKPLANE_DEPTH_OFFSET,
  backplaneRenderOrder:-.2, backplaneShadowRenderOrder:-.1, backplaneStencilBit:16,
});

/** walls: wall groups (front faces lit by the game's lights); floor: the pit floor mesh group. */
export function createPitFloorShadows({walls,floor,floors,scene}){
  // Draw the pit floor before the shadow pass so projected silhouettes land on it.
  floor.traverse(o=>{if(o.isMesh)o.renderOrder=PIT_FLOOR_SHADOWS.floorRenderOrder+(/grid line/.test(o.name)?.05:0);});
  const meshes=[];for(const wall of walls)wall.traverse(o=>{if(o.isMesh)meshes.push(o);});
  const floorShadows=new ProjectedFloorShadows(walls[0],meshes,floors);
  // One world-space soup of every wall triangle casts. Receivers split in two:
  // the recessed backplane is drawn pushed back in depth (so the flush pillar
  // bases always win, outside-arena-scene.js); its shadows are drawn before the
  // pillars so a pillar always covers the shadows behind it.
  const soups={all:[],backplane:[],front:[]};
  for(const mesh of meshes){
    mesh.updateWorldMatrix(true,false);
    const g=mesh.geometry.index?mesh.geometry.toNonIndexed():mesh.geometry,p=g.attributes.position,v=new T.Vector3();
    const back=/^Recessed wall backplane/.test(mesh.name),part=back?soups.backplane:soups.front;
    if(back)mesh.renderOrder=PIT_FLOOR_SHADOWS.backplaneRenderOrder;
    for(let i=0;i<p.count;i++){v.fromBufferAttribute(p,i).applyMatrix4(mesh.matrixWorld);soups.all.push(v.x,v.y,v.z);part.push(v.x,v.y,v.z);}
    if(g!==mesh.geometry)g.dispose();
  }
  const geometry=positions=>{const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(positions,3));return g;};
  const casters=geometry(soups.all);
  const shadowMaterial=(offset,bit)=>new T.ShaderMaterial({toneMapped:false,depthTest:true,depthWrite:false,side:T.DoubleSide,
    polygonOffset:true,polygonOffsetFactor:offset.factor,polygonOffsetUnits:offset.units,
    blending:T.CustomBlending,blendSrc:T.ZeroFactor,blendDst:T.SrcColorFactor,blendSrcAlpha:T.ZeroFactor,blendDstAlpha:T.OneFactor,
    stencilWrite:true,stencilWriteMask:bit,stencilFuncMask:bit,stencilRef:bit,stencilFunc:T.NotEqualStencilFunc,stencilZPass:T.ReplaceStencilOp,
    uniforms:{attenuation:{value:1-FLOOR_WALL_SHADOWS.darkness}},
    vertexShader:'void main(){gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:'uniform float attenuation;void main(){gl_FragColor=vec4(vec3(attenuation),1.);}',
  });
  const shadows=[];
  const S=PIT_FLOOR_SHADOWS;
  for(const [part,offset,bit,order,name] of [
    ['front',S.wallDepthOffset,S.wallStencilBit,.5,'Pit floor wall-on-wall shadows'],
    ['backplane',S.backplaneDepthOffset,S.backplaneStencilBit,S.backplaneShadowRenderOrder,'Pit floor wall-on-wall shadows (backplane)'],
  ]){
    if(!soups[part].length)continue;
    const source=geometry(soups[part]),receiver=new T.Mesh(source);receiver.updateMatrixWorld(true);
    const mesh=new T.Mesh(createStaticWallShadowGeometry(receiver,casters),shadowMaterial(offset,bit));
    mesh.name=name;mesh.renderOrder=order;mesh.frustumCulled=false;scene.add(mesh);shadows.push(mesh);
    source.dispose();
  }
  casters.dispose();
  return {
    update(){floorShadows.update();},
    dispose(){floorShadows.dispose();for(const m of shadows){m.removeFromParent();m.geometry.dispose();m.material.dispose();}},
  };
}
