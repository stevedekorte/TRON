import {DEFAULT_WORLD,worldFor} from '../levels/scenario.js';
import * as T from 'three';

// A fixed world-space dawn direction, independent of camera position/heading.
export class Horizon {
 constructor(scene,world=DEFAULT_WORLD){
  const {SPAWN}=world;
  this.material=new T.ShaderMaterial({depthTest:false,depthWrite:false,fog:false,
   uniforms:{inverseProjection:{value:new T.Matrix4()},cameraWorld:{value:new T.Matrix4()},
    direction:{value:new T.Vector3(-Math.sin(SPAWN.yaw),0,-Math.cos(SPAWN.yaw))},
    night:{value:new T.Color(0x03050c)},blue:{value:new T.Color(0x263f9c)},violet:{value:new T.Color(0x6236cb)},
    // The sky when the MCP's tower goes up (mcp-fall.js): a glow at the horizon, all yellow, then a violet dusk.
    glow:{value:0},yellow:{value:0},dusk:{value:0},staged:{value:0}},
   vertexShader:`varying vec2 skyNdc;void main(){skyNdc=position.xy;gl_Position=vec4(position.xy,1.,1.);}`,
   fragmentShader:`uniform mat4 inverseProjection,cameraWorld;uniform vec3 direction,night,blue,violet;uniform float glow,yellow,dusk,staged;varying vec2 skyNdc;
    void main(){
     vec4 p=inverseProjection*vec4(skyNdc,1.,1.);
     vec3 ray=normalize(mat3(cameraWorld)*(p.xyz/p.w));
     vec2 horizontal=ray.xz/max(length(ray.xz),.0001);
     float facing=dot(horizontal,direction.xz);
     float sector=smoothstep(-.12,.94,facing);
     sector*=sector;
     float elevation=max(0.,ray.y);
     float haze=exp(-elevation/.085);
     float rim=exp(-elevation/.0045);
     float above=smoothstep(-.012,0.,ray.y);
     vec3 color=night+sector*above*(blue*haze+violet*rim*.55);
     // As in the film: yellow at the horizon through orange and dark red to black, its height
     // growing with the glow; when the tower bursts it fills the sky.
     float height=max(0.,ray.y+.13)/mix(.14+.62*glow,2.1,yellow);
     vec3 fire=mix(vec3(.55,.35,.0),vec3(.46,.11,.0),smoothstep(0.,.29,height));
     fire=mix(fire,vec3(.13,.0,.0),smoothstep(.22,.58,height));fire=mix(fire,night*.3,smoothstep(.5,1.,height));
     color=mix(color,night*.3,staged);
     color=mix(color,fire,min(1.,glow*2.));
     // The dusk after it: black above, violet low down, a magenta line at the horizon.
     vec3 after=night*.4+vec3(.035,.012,.16)*exp(-elevation/.13)+vec3(.3,.02,.3)*exp(-elevation/.012);
     color=mix(color,after,dusk);
     gl_FragColor=vec4(color,1.);
     #include <tonemapping_fragment>
     #include <colorspace_fragment>
    }`
  });
  this.mesh=new T.Mesh(new T.PlaneGeometry(2,2),this.material);this.mesh.name='Directional blue horizon';this.mesh.frustumCulled=false;this.mesh.renderOrder=-100;scene.add(this.mesh);
 }
 /** `state` as from mcp-fall.js fallState, or null for the usual sky. */
 burn(state){const u=this.material.uniforms;u.glow.value=state?.glow??0;u.yellow.value=state?.yellow??0;u.dusk.value=state?.dusk??0;u.staged.value=state&&state.shot!==null?1:0;}
 update(camera,visible){
  this.mesh.visible=visible;if(!visible)return;
  camera.updateMatrixWorld();this.material.uniforms.inverseProjection.value.copy(camera.projectionMatrixInverse);this.material.uniforms.cameraWorld.value.copy(camera.matrixWorld);
 }
}
