// The MCP tower body drawn by the analytic ray caster (no triangles): the CSG in
// src/experiments/mcp-tower-model.js, compiled to GLSL (csg-compile.js) and drawn
// over its bounding box, writing depth, so it sorts with polygon geometry.
// Its metal mirrors the lights round it (mcp-tower-metal.js) and the tower itself. The tower's local frame: meters, +Y up, plaza level at y = 0.
import * as T from 'three';
import {csgKernelGLSL} from '../experiments/csg-ray-kernel.js';
import {compileCsgModel} from '../experiments/csg-compile.js';
import {towerMetalGLSL,TOWER_METAL} from './mcp-tower-metal.js';
import {towerParts,TOWER_BOUNDS,TOWER_MATERIALS} from '../experiments/mcp-tower-model.js';

const METALS=TOWER_MATERIALS.map(m=>m&&{...m,tint:TOWER_METAL.tints[m.name]});
const materialTable=(field,fallback)=>METALS.map((m,i)=>m?.[field]?`if(m==${i})return vec3(${m[field].join(',')});`:'').join('')+`return ${fallback};`;

let fragmentShader;
function shader(){
 if(fragmentShader)return fragmentShader;
 fragmentShader=`
uniform mat4 cameraWorld,inverseProjection,viewProjection,towerWorld,towerInverse;uniform vec4 viewport;
struct Hit {float t;vec3 n;int material;};
Hit emptyHit(){return Hit(1e6,vec3(0.,1.,0.),0);}
${csgKernelGLSL}
${compileCsgModel(towerParts,{name:'towerHit',bounds:TOWER_BOUNDS})}
vec3 tint(int m){${materialTable('tint','vec3(1.,0.,1.)')}}
vec3 emission(int m){${materialTable('emissive','vec3(0.)')}}
${towerMetalGLSL()}
vec3 shade(int material,vec3 n,vec3 ray){return towerMetal(tint(material),n,ray)+emission(material);}
// The pale ribs (mcp-tower-model.js 'edge', material 3) are 0.4 m plates in
// the vertical planes through the axis every 22.5°, narrower than a pixel from
// afar: a single ray would catch or miss them from frame to frame. Instead each
// pixel blends in the share of its footprint the nearest rib covers.
vec3 surfaceUnderRib(vec3 p,float radius){return vec3(radius>35.5&&p.y>22.4&&p.y<65.6?1.:p.y<44.?2.:6.,0.,0.);}
void main(){
  vec2 uv=(gl_FragCoord.xy-viewport.xy)/viewport.zw*2.-1.;vec4 dir=inverseProjection*vec4(uv,1.,1.);
  vec3 worldDirection=normalize(mat3(cameraWorld)*(dir.xyz/dir.w));
  vec3 ro=(towerInverse*vec4(cameraWorld[3].xyz,1.)).xyz,rd=normalize(mat3(towerInverse)*worldDirection);
  float pixelAngle=length(fwidth(rd));   // before any branch: derivatives need the whole pixel quad
  // The sight ray, then from what it meets the mirror ray, which may meet the tower again.
  // One call in a loop, not two: with the tracer compiled in twice every pixel cost eight
  // times as much, hit or not.
  Hit h=emptyHit();vec3 from=ro,along=rd,p=ro,n=vec3(0.,1.,0.);float mirrored=0.;vec3 image=vec3(0.);
  for(int ray=0;ray<2;ray++){
    Hit met=towerHit(from,along);
    if(ray==0){
      if(met.material==0)break;
      h=met;p=ro+rd*h.t;n=h.n;
      // Curves about the axis (not the flat plates and blades): their normals point straight out.
      vec2 out2=normalize(p.xz+vec2(1e-5));
      if((h.material==2||h.material==6)&&length(n.xz)>.2&&dot(normalize(n.xz),out2)>.99995)n=towerFacet(n);
      from=p+h.n*.02;along=reflect(rd,h.n);
    }else if(met.material!=0){
      // Far away the reflections are finer than a pixel: they give way to the plain metal.
      mirrored=1.-smoothstep(.12,.45,h.t*pixelAngle);
      image=shade(met.material,met.n,along);
    }
  }
  if(h.material==0)discard;
  #define METAL(m) mix(shade(m,n,rd),tint(m)*image+emission(m),mirrored)
  vec3 colour=METAL(h.material);
  float radius=length(p.xz);
  if(radius>26.9&&radius<36.8&&p.y>15.3&&p.y<72.7){
    float pitch=${(2*Math.PI/16).toFixed(9)},phi=atan(p.x,p.z),a=round(phi/pitch)*pitch;
    vec3 across=vec3(cos(a),0.,-sin(a));
    float d=dot(p,across);   // signed distance from the rib's mid-plane
    float footprint=h.t*pixelAngle/max(.25,sqrt(max(0.,1.-dot(rd,across)*dot(rd,across))));
    if(abs(d)<.2+footprint){
      float coverage=clamp((min(d+footprint*.5,.2)-max(d-footprint*.5,-.2))/footprint,0.,1.);
      int under=h.material==3?int(surfaceUnderRib(p,radius).x):h.material;
      colour=mix(METAL(under),METAL(3),coverage);
    }
  }
  gl_FragColor=vec4(colour,1.);
  vec4 clip=viewProjection*towerWorld*vec4(p,1.);gl_FragDepth=clip.z/clip.w*.5+.5;
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
 return fragmentShader;
}

// Only the pixels the tower can cover are traced: those of its bounding box, whose far sides
// are drawn so that it also works from inside. The box's own depth doesn't count (the
// shader writes the tower's), and must not be cut off by the far plane.
const VERTEX='void main(){gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);gl_Position.z=0.;}';
const BOUNDS_MARGIN=.5;   // meters
function boundsGeometry(){
 const min=new T.Vector3(...TOWER_BOUNDS.min),max=new T.Vector3(...TOWER_BOUNDS.max),size=max.clone().sub(min).addScalar(2*BOUNDS_MARGIN),centre=min.add(max).multiplyScalar(.5);
 return new T.BoxGeometry(size.x,size.y,size.z).translate(centre.x,centre.y,centre.z);
}

/**
 * A mesh to add to the scene; place, rotate or scale it like any object (its
 * transform is the tower's frame; non-uniform scale is not supported). It draws
 * for whichever camera renders it.
 */
export function createMcpTowerRaycast(){
 const uniforms={cameraWorld:{value:new T.Matrix4()},inverseProjection:{value:new T.Matrix4()},viewProjection:{value:new T.Matrix4()},towerWorld:{value:new T.Matrix4()},towerInverse:{value:new T.Matrix4()},viewport:{value:new T.Vector4()}};
 const mesh=new T.Mesh(boundsGeometry(),new T.ShaderMaterial({uniforms,side:T.BackSide,vertexShader:VERTEX,fragmentShader:shader(),depthTest:true,depthWrite:true}));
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
