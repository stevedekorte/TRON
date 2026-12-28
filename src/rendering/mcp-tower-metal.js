// The polished steel of the MCP's tower, as in the film (1:22:35, 1:27:19-1:27:24): plates that
// face you are nearly black navy, those turned aside or downwards pale steel blue, and a narrow
// pale green shine runs down the curves. That is what a mirror shows in a dark place with a few
// lights standing round it, so each pixel looks up its mirror ray in just that: soft upright
// lights at set bearings about the tower, and the pale floor below. They stay put, so the shine
// slides over the metal as you drive or as the plates swing. Shared by the ray-cast tower
// (mcp-tower-raycast.js), its polygons on low-power devices and the falling pieces (mcp-fall.js).
import * as T from 'three';

export const TOWER_METAL=Object.freeze({
 // [bearing (degrees from the gate, towards +x), half width (degrees), linear colour]
 lights:Object.freeze([
  [60,11,[.40,.50,.41]],                       // the narrow shine
  [60,34,[.020,.036,.075]],                    // and the glow round it
  [128,34,[.130,.205,.310]],[-112,40,[.120,.195,.305]],
  [-42,13,[.034,.064,.130]],[180,24,[.060,.105,.190]],
 ]),
 dark:[.0065,.0105,.040],                        // the unlit surroundings
 floor:[.17,.26,.37],floorFrom:.12,floorTo:.95, // light from the pale floor, by how far a surface faces down
 rim:[.05,.085,.145],                            // added where a surface is seen edge on
 // The film's tower is all one metal; its parts differ a little in tint (linear).
 tints:Object.freeze({Surface_Dark:[.50,.63,.90],Surface_Mid:[.68,.83,.97],Edge_Light:[.85,1,1],Blade:[.52,.65,.90],Drum:[.30,.20,.34],Shoulder:[.62,.76,.95]}),
 facets:96,                                    // the film's curves are made of flat upright strips
});
const vec=a=>`vec3(${a.map(v=>v.toFixed(4)).join(',')})`,f=v=>v.toFixed(5);

/** GLSL: `towerMetal(tint, normal, ray)`, all in the tower's frame; `ray` runs from the eye to the surface. */
export function towerMetalGLSL(){
 const m=TOWER_METAL;
 return `
vec3 towerSurroundings(vec3 ray){
  // Straight up or down there is no bearing: the lights fade out towards it.
  float level=dot(ray.xz,ray.xz),bearing=atan(ray.x,ray.z),d;vec3 light=vec3(0.);
${m.lights.map(([at,width,c])=>`  d=abs(bearing-(${f(at*Math.PI/180)}));d=min(d,6.2831853-d)/${f(width*Math.PI/180)};light+=${vec(c)}*exp(-d*d);`).join('\n')}
  return ${vec(m.dark)}+light*smoothstep(0.,.45,level);
}
vec3 towerMetal(vec3 tint,vec3 n,vec3 ray){
  vec3 seen=towerSurroundings(reflect(ray,n));
  seen+=${vec(m.floor)}*smoothstep(${f(m.floorFrom)},${f(m.floorTo)},-n.y);
  float edge=1.-abs(dot(ray,n));
  return tint*(seen+${vec(m.rim)}*edge*edge*edge*edge);
}
// A curve about the tower's axis, in flat upright strips.
vec3 towerFacet(vec3 n){
  float across=length(n.xz);if(across<1e-3)return n;
  float a=(floor(atan(n.x,n.z)*${f(m.facets/(2*Math.PI))})+.5)*${f(2*Math.PI/m.facets)};
  return vec3(sin(a)*across,n.y,cos(a)*across);
}
`;
}

/** Gives a lit material (MeshStandard or MeshLambert) the metal; its colour becomes the tint. `frame`: a uniform, world to the tower's frame (Matrix3). */
export function makeTowerMetal(material,frame){
 const previous=material.onBeforeCompile,key=material.customProgramCacheKey();
 material.onBeforeCompile=(shader,renderer)=>{
  previous?.call(material,shader,renderer);
  shader.uniforms.towerFrame=frame;
  shader.fragmentShader='uniform mat3 towerFrame;\n'+towerMetalGLSL()+shader.fragmentShader.replace('#include <opaque_fragment>',
   `{mat3 toTower=towerFrame*transpose(mat3(viewMatrix));
    outgoingLight=towerMetal(diffuseColor.rgb,normalize(toTower*normal),normalize(toTower*-vViewPosition))+totalEmissiveRadiance;}
   #include <opaque_fragment>`);
 };
 material.customProgramCacheKey=()=>key+'|tower-metal';
 material.needsUpdate=true;
 return material;
}

/** Gives the tower's polygons the metal: clones of its materials, in place. */
export function polishTower(body,frame){
 const polished=new Map();
 const polish=m=>{
  const tint=TOWER_METAL.tints[m.name.replace(/^MCP_/,'')];if(!tint)return m;
  if(!polished.has(m)){const c=m.clone();c.color.fromArray(tint);c.vertexColors=false;polished.set(m,makeTowerMetal(c,frame));}
  return polished.get(m);
 };
 body.traverse(o=>{if(o.isMesh)o.material=Array.isArray(o.material)?o.material.map(polish):polish(o.material);});
}

/** The uniform for makeTowerMetal: only the tower's turn matters. */
export function towerFrame(root){
 root.updateWorldMatrix(true,false);
 const turn=new T.Matrix4().extractRotation(root.matrixWorld);
 return {value:new T.Matrix3().setFromMatrix4(turn).transpose()};
}
