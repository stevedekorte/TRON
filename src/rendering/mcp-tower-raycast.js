// The MCP tower body drawn by the analytic ray caster (no triangles): the CSG in
// src/experiments/mcp-tower-model.js, compiled to GLSL (csg-compile.js) and drawn
// as a screen-covering pass that writes depth, so it sorts with polygon geometry.
// Lit like the game (game-lighting.js), with the key light's shadows cast by the
// tower itself. The tower's local frame: meters, +Y up, plaza level at y = 0.
import * as T from 'three';
import {csgKernelGLSL} from '../experiments/csg-ray-kernel.js';
import {compileCsgModel} from '../experiments/csg-compile.js';
import {towerParts,TOWER_BOUNDS,TOWER_MATERIALS} from '../experiments/mcp-tower-model.js';

// Mirrors createGameLights() (src/rendering/game-lighting.js).
const LIGHTS={sky:0xaac8ff,ground:0x251829,hemi:2,key:[0xc4d9ff,2.4,[-35,70,-35]],fill:[0x7b72ab,.9,[50,15,-40]]};
const color=c=>new T.Color(c).toArray().map(v=>v.toFixed(5)).join(',');
const light=([c,i,p])=>({c:color(c),i:i.toFixed(3),d:new T.Vector3(...p).normalize().toArray().map(v=>v.toFixed(6)).join(',')});
const materialTable=(field,fallback)=>TOWER_MATERIALS.map((m,i)=>m?.[field]?`if(m==${i})return vec3(${m[field].join(',')});`:'').join('')+`return ${fallback};`;

let fragmentShader;
function shader(){
 if(fragmentShader)return fragmentShader;
 const key=light(LIGHTS.key),fill=light(LIGHTS.fill);
 fragmentShader=`
uniform mat4 cameraWorld,inverseProjection,viewProjection,towerWorld,towerInverse;uniform vec4 viewport;
struct Hit {float t;vec3 n;int material;};
Hit emptyHit(){return Hit(1e6,vec3(0.,1.,0.),0);}
${csgKernelGLSL}
${compileCsgModel(towerParts,{name:'towerHit',bounds:TOWER_BOUNDS})}
vec3 albedo(int m){${materialTable('color','vec3(1.,0.,1.)')}}
vec3 emission(int m){${materialTable('emissive','vec3(0.)')}}
void main(){
  vec2 uv=(gl_FragCoord.xy-viewport.xy)/viewport.zw*2.-1.;vec4 dir=inverseProjection*vec4(uv,1.,1.);
  vec3 worldOrigin=cameraWorld[3].xyz,worldDirection=normalize(mat3(cameraWorld)*(dir.xyz/dir.w));
  vec3 ro=(towerInverse*vec4(worldOrigin,1.)).xyz,rd=normalize(mat3(towerInverse)*worldDirection);
  Hit h=towerHit(ro,rd);if(h.material==0)discard;
  vec3 p=ro+rd*h.t,n=h.n;
  vec3 keyDir=vec3(${key.d}),fillDir=vec3(${fill.d});
  float keyVisible=towerHit(p+n*.02,keyDir).material==0?1.:0.;
  vec3 irradiance=mix(vec3(${color(LIGHTS.ground)}),vec3(${color(LIGHTS.sky)}),n.y*.5+.5)*${LIGHTS.hemi.toFixed(3)}
    +vec3(${key.c})*${key.i}*max(dot(n,keyDir),0.)*keyVisible+vec3(${fill.c})*${fill.i}*max(dot(n,fillDir),0.);
  gl_FragColor=vec4(albedo(h.material)*irradiance*0.31830989+emission(h.material),1.);
  vec4 clip=viewProjection*towerWorld*vec4(p,1.);gl_FragDepth=clip.z/clip.w*.5+.5;
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
 return fragmentShader;
}

/**
 * A mesh to add to the scene; place, rotate or scale it like any object (its
 * transform is the tower's frame; non-uniform scale is not supported). It draws
 * for whichever camera renders it.
 */
export function createMcpTowerRaycast(){
 const uniforms={cameraWorld:{value:new T.Matrix4()},inverseProjection:{value:new T.Matrix4()},viewProjection:{value:new T.Matrix4()},towerWorld:{value:new T.Matrix4()},towerInverse:{value:new T.Matrix4()},viewport:{value:new T.Vector4()}};
 const mesh=new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({uniforms,vertexShader:'void main(){gl_Position=vec4(position.xy,0.,1.);}',fragmentShader:shader(),depthTest:true,depthWrite:true}));
 mesh.name='MCP tower (ray-cast)';mesh.frustumCulled=false;
 const size=new T.Vector2();
 mesh.onBeforeRender=(renderer,scene,camera)=>{
  uniforms.cameraWorld.value.copy(camera.matrixWorld);uniforms.inverseProjection.value.copy(camera.projectionMatrixInverse);
  uniforms.viewProjection.value.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
  uniforms.towerWorld.value.copy(mesh.matrixWorld);uniforms.towerInverse.value.copy(mesh.matrixWorld).invert();
  const target=renderer.getRenderTarget();
  if(target)uniforms.viewport.value.set(0,0,target.width,target.height);
  else{renderer.getDrawingBufferSize(size);uniforms.viewport.value.set(0,0,size.x,size.y);}
 };
 return mesh;
}
