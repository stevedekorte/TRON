import {DEFAULT_WORLD,worldFor} from '../levels/scenario.js';
import {SEARCHLIGHT,scanAngles,projectorOrigin} from '../simulation/spotlight.js';
export {SEARCHLIGHT} from '../simulation/spotlight.js';
import {searchlightStrength} from '../simulation/alertness.js';
import * as THREE from 'three';

const columns=32,rows=8;
// Presentation reads only each observer's goal/memory, never live Clu coordinates.
export function beamPose(e,time){
 const rangeLimit=worldFor(e).MAZE_LENGTH;
 const strength=searchlightStrength(e,time);
 if(strength<=0||e.teleport||e.state==='materializing')return null;
 const {yaw,pitch}=e.spotlight||e.scanBeam||scanAngles(e,time),source=projectorOrigin(e);
 const origin=new THREE.Vector3(source.x,source.y,-source.s);
 const direction=new THREE.Vector3(-Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),-Math.cos(yaw)*Math.cos(pitch));
 const target=e.spotlight?.target;
 const nominalRange=target?Math.min(rangeLimit,Math.hypot(target.x-source.x,target.s-source.s,2.8-source.y)+30):SEARCHLIGHT.scanRange;
 // Include the full ribbon width so even its upper edge reaches the floor.
 const range=direction.y<0?Math.max(nominalRange,(origin.y+SEARCHLIGHT.halfWidth)/-direction.y):nominalRange;
 return {origin,direction,strength,range};
}
export function clippedBeamEnd(origin,end,world=DEFAULT_WORLD){
 const {wallIntersection}=world;
 let t=wallIntersection({x:origin.x,y:origin.y,s:-origin.z},{x:end.x,y:end.y,s:-end.z},0,false,'arena')??1; // the arena guard's light shines past its own wall
 if(end.y<.04)t=Math.min(t,(origin.y-.04)/(origin.y-end.y));
 return origin.clone().lerp(end,Math.max(0,t));
}
export class Searchlights {
 constructor(scene,count,poseFor=beamPose,world=DEFAULT_WORLD){
  this.world=world;
  this.poseFor=poseFor;
  this.beams=Array.from({length:count},()=>{
   const geometry=new THREE.BufferGeometry(),positions=new Float32Array((columns+1)*(rows+1)*3),uv=[] ,indices=[];
   for(let y=0;y<=rows;y++)for(let x=0;x<=columns;x++)uv.push(x/columns,y/rows);
   for(let y=0;y<rows;y++)for(let x=0;x<columns;x++){
    const a=y*(columns+1)+x,b=a+columns+1;indices.push(a,b,a+1,b,b+1,a+1);
   }
   geometry.setAttribute('position',new THREE.BufferAttribute(positions,3).setUsage(THREE.DynamicDrawUsage));
   geometry.setAttribute('surfaceHit',new THREE.BufferAttribute(new Float32Array((columns+1)*(rows+1)),1).setUsage(THREE.DynamicDrawUsage));
   geometry.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));geometry.setIndex(indices);
   const material=new THREE.ShaderMaterial({transparent:true,depthWrite:false,side:THREE.DoubleSide,blending:THREE.AdditiveBlending,
    uniforms:{strength:{value:0}},vertexShader:'attribute float surfaceHit;varying float hitSurface;varying vec2 beamUv;void main(){hitSurface=surfaceHit;beamUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:`varying float hitSurface;varying vec2 beamUv;uniform float strength;
    void main(){float x=abs(beamUv.x*2.-1.);float core=exp(-x*x*24.);float halo=exp(-x*x*5.)*(1.-smoothstep(.8,1.,x));
    float ends=smoothstep(0.,.035,beamUv.y)*(1.-(1.-hitSurface)*smoothstep(.94,1.,beamUv.y));
    vec3 color=mix(vec3(.12,.15,1.),vec3(.78,.95,1.),core);
    gl_FragColor=vec4(color*(.7+core*1.5),(halo*.22+core*.42)*ends*strength);}`});
   const mesh=new THREE.Mesh(geometry,material);mesh.frustumCulled=false;mesh.visible=false;mesh.renderOrder=2;scene.add(mesh);
   return {mesh,strength:0};
  });
 }
 reset(){for(const beam of this.beams){beam.strength=0;beam.mesh.visible=false;}}
 update(enemies,time,camera,dt,visible){
  this.beams.forEach((beam,i)=>{
   const pose=visible&&enemies[i]?this.poseFor(enemies[i],time):null;
   if(!pose)beam.strength=0;
   beam.strength=THREE.MathUtils.lerp(beam.strength,pose?.strength||0,1-Math.exp(-dt*5));
   if(pose)beam.pose=pose;
   beam.mesh.visible=visible&&beam.strength>.005&&!!beam.pose&&enemies[i]?.state!=='destroyed';
   if(!beam.mesh.visible)return;
   const {origin,direction,range}=beam.pose;
   const side=new THREE.Vector3().crossVectors(direction,camera.position.clone().sub(origin)).normalize();
   if(side.lengthSq()<.01)side.set(1,0,0);
   const position=beam.mesh.geometry.attributes.position;
   let shortest=range;
   for(let x=0;x<=columns;x++){
    const lateral=x/columns*2-1;
    const start=origin.clone().addScaledVector(side,lateral*(pose?.sourceRadius||1.0));
    const fullEnd=origin.clone().addScaledVector(direction,range).addScaledVector(side,lateral*(beam.pose.halfWidth||SEARCHLIGHT.halfWidth));
    const end=clippedBeamEnd(start,fullEnd,this.world),hit=end.distanceToSquared(fullEnd)>1e-8;
    shortest=Math.min(shortest,start.distanceTo(end));
    for(let y=0;y<=rows;y++){
     const p=start.clone().lerp(end,y/rows);position.setXYZ(y*(columns+1)+x,p.x,p.y,p.z);
     beam.mesh.geometry.attributes.surfaceHit.setX(y*(columns+1)+x,hit?1:0);
    }
   }
   beam.length=shortest;position.needsUpdate=true;beam.mesh.geometry.attributes.surfaceHit.needsUpdate=true;beam.mesh.material.uniforms.strength.value=beam.strength;
  });
 }
}
