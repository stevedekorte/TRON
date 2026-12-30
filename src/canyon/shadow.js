// Cast shadows for the endless canyon: walls, bridges, blocks and the Recognizer, each on all
// of them. The faces keep their flat baked tones; a shadow only darkens those that the light
// reaches. Two maps: a fine one around the craft, and a coarse one out to where it is dark.
import * as T from 'three';

export const SHADOW=Object.freeze({
 light:Object.freeze([-.02,1,.02]),                // towards the light: all but overhead, as in the film: a craft's shadow is right under it, and no wall's lies on the floor
 depth:.14,craftDepth:.3,                          // what a shadow leaves of a face's tone
 near:Object.freeze({reach:190,size:4096,ahead:70,bias:-.0004,normalBias:.12}),
 far:Object.freeze({reach:1050,size:4096,every:80,bias:-.0008,normalBias:.9}),
});
// The canyon's own faces only ask where the light comes from. On the tanks it is the key light of Clu's game.
const TANK_LIGHT=Object.freeze({color:0xc4d9ff,intensity:2.4});
export const LIGHT=new T.Vector3(...SHADOW.light).normalize();

const FUNCTION=`
#if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 1
float canyonShadow() {
	vec3 c = vDirectionalShadowCoord[ 0 ].xyz / vDirectionalShadowCoord[ 0 ].w;
	bool near = all( greaterThan( c, vec3( .004 ) ) ) && all( lessThan( c, vec3( .996 ) ) );
	DirectionalLightShadow s;
	if ( near ) { s = directionalLightShadows[ 0 ]; return getShadow( directionalShadowMap[ 0 ], s.shadowMapSize, s.shadowIntensity, s.shadowBias, s.shadowRadius, vDirectionalShadowCoord[ 0 ] ); }
	s = directionalLightShadows[ 1 ]; return getShadow( directionalShadowMap[ 1 ], s.shadowMapSize, s.shadowIntensity, s.shadowBias, s.shadowRadius, vDirectionalShadowCoord[ 1 ] );
}
#else
float canyonShadow() { return 1.; }
#endif
`;
/** A flat material that shows its colours as they are, darkened to `depth` of them in shadow. */
export function shadedMaterial(depth,parameters={}){
 const m=new T.MeshLambertMaterial({vertexColors:true,toneMapped:false,...parameters});
 m.onBeforeCompile=shader=>{
  shader.uniforms.shadowDepth={value:depth};
  shader.fragmentShader=shader.fragmentShader
   .replace('void main() {',`uniform float shadowDepth;\n${FUNCTION}\nvoid main() {`)
   // vNormal is the face's own, whichever way its triangle is wound.
   .replace('#include <opaque_fragment>',`
	float facing = smoothstep( .02, .12, dot( normalize( vNormal ), directionalLights[ 0 ].direction ) );
	outgoingLight = diffuseColor.rgb * mix( 1., mix( shadowDepth, 1., canyonShadow() ), facing );
	#include <opaque_fragment>`);
 };
 m.customProgramCacheKey=()=>'canyon-shaded';
 return m;
}
export class CanyonShadows{
 constructor(renderer,scene){
  renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFShadowMap;
  [this.near,this.far]=[SHADOW.near,SHADOW.far].map(c=>{
   const light=new T.DirectionalLight(TANK_LIGHT.color,c===SHADOW.near?TANK_LIGHT.intensity:0),{shadow}=light,k=shadow.camera;light.castShadow=true;
   shadow.mapSize.set(c.size,c.size);shadow.bias=c.bias;shadow.normalBias=c.normalBias;shadow.radius=1;
   k.left=k.bottom=-c.reach;k.right=k.top=c.reach;k.near=1;k.far=c.reach*2+500;k.updateProjectionMatrix();
   scene.add(light,light.target);return light;
  });
  this.far.shadow.autoUpdate=false;this.at=null;
  // The maps' own axes, to move them by whole texels: edges then stand still.
  this.right=new T.Vector3(0,1,0).cross(LIGHT).normalize();this.upward=LIGHT.clone().cross(this.right);
 }
 aim(light,c,p){
  const texel=2*c.reach/c.size,t=light.target.position,snap=axis=>Math.round(p.dot(axis)/texel)*texel;
  t.copy(this.right).multiplyScalar(snap(this.right)).addScaledVector(this.upward,snap(this.upward)).addScaledVector(LIGHT,p.dot(LIGHT));
  light.position.copy(t).addScaledVector(LIGHT,c.reach+250);light.target.updateMatrixWorld();light.updateMatrixWorld();
 }
 /** After anything but the craft has changed place. */
 invalidate(){this.at=null;}
 /** `p`: the craft; `ahead`: a level unit vector the way it is seen. */
 update(p,ahead){
  this.aim(this.near,SHADOW.near,p.clone().addScaledVector(ahead,SHADOW.near.ahead));
  if(this.at&&this.at.distanceTo(p)<SHADOW.far.every)return;
  this.at=p.clone();this.aim(this.far,SHADOW.far,p);this.far.shadow.needsUpdate=true;
 }
}
