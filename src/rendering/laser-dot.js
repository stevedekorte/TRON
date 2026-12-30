// A small red dot of laser light on whatever lies straight below, as from a sight. It is
// brighter than white can show: draw it where there is bloom (CLU's picture, or GlowOverlay).
import * as T from 'three';

export const LASER_DOT=Object.freeze({
 radius:.42,perMeter:.0085,           // m; and at least this much for each metre from the camera, to stay in sight
 lift:.08,                            // m off the surface
 color:Object.freeze([4,.06,.05]),    // linear light
});
export class LaserDot{
 constructor(scene){
  const material=new T.ShaderMaterial({transparent:true,depthWrite:false,blending:T.AdditiveBlending,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2,
   uniforms:{color:{value:new T.Vector3(...LASER_DOT.color)}},
   vertexShader:'varying vec2 at;void main(){at=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
   fragmentShader:'uniform vec3 color;varying vec2 at;void main(){float d=length(at);gl_FragColor=vec4(color*(1.-smoothstep(.45,1.,d)),1.);}'});
  this.scene=scene;this.mesh=new T.Mesh(new T.CircleGeometry(1,32),material);this.mesh.rotation.x=-Math.PI/2;this.mesh.visible=false;this.mesh.name='laser-dot';scene.add(this.mesh);
 }
 get visible(){return this.mesh.visible;}
 hide(){this.mesh.visible=false;}
 /** On a level surface at `x, y, z`, seen from `camera`. */
 show(x,y,z,camera){
  const m=this.mesh;m.visible=true;m.position.set(x,y+LASER_DOT.lift,z);m.scale.setScalar(Math.max(LASER_DOT.radius,LASER_DOT.perMeter*m.position.distanceTo(camera.position)));
 }
 dispose(){this.scene.remove(this.mesh);this.mesh.geometry.dispose();this.mesh.material.dispose();}
}
