// Draws bright things over a finished picture as Clu's game shows them: in high dynamic
// range, with its bloom and tone mapping. For a scene that is otherwise drawn straight to the
// screen (the canyons of RECOGNIZER, whose flat colours must stay as they are). What glows is
// put on GLOW_LAYER; the rest of the scene only hides it where it stands in front.
import * as T from 'three';
import {OutputPass} from 'three/addons/postprocessing/OutputPass.js';
import {createBloomPass} from './bloom.js';

export const GLOW_LAYER=1;
/** Puts an object and all under it on the glow layer. */
export const glowing=object=>{object.traverse(o=>o.layers.set(GLOW_LAYER));return object;};
export class GlowOverlay{
 constructor(renderer){
  this.renderer=renderer;this.size=new T.Vector2();
  this.target=new T.WebGLRenderTarget(1,1,{type:T.HalfFloatType,samples:4});
  this.bloom=createBloomPass();
  // The bloom adds light, but covers nothing.
  Object.assign(this.bloom.blendMaterial,{blending:T.CustomBlending,blendSrc:T.OneFactor,blendDst:T.OneFactor,blendSrcAlpha:T.ZeroFactor,blendDstAlpha:T.OneFactor});
  this.output=new OutputPass();this.output.renderToScreen=true;this.output.clear=false;
  // Light adds up before it is encoded for the screen: what is there is read back and decoded.
  this.behind=null;this.output.uniforms.tBehind={value:null};
  const {material}=this.output,put=(from,to)=>{if(!material.fragmentShader.includes(from))throw new Error('OutputPass has changed');material.fragmentShader=material.fragmentShader.replace(from,to);};
  put('uniform sampler2D tDiffuse;','uniform sampler2D tDiffuse;uniform sampler2D tBehind;');
  put('#ifdef SRGB_TRANSFER','gl_FragColor=vec4(gl_FragColor.rgb+sRGBTransferEOTF(texture2D(tBehind,vUv)).rgb*(1.-clamp(gl_FragColor.a,0.,1.)),1.);\n#ifdef SRGB_TRANSFER');
  this.hiding=new T.MeshBasicMaterial({colorWrite:false,side:T.DoubleSide,polygonOffset:true,polygonOffsetFactor:1,polygonOffsetUnits:1});
  this.clear=new T.Color();
 }
 render(scene,camera){
  const r=this.renderer,{background}=scene,{autoClear}=r,shadows=r.shadowMap.autoUpdate,layers=camera.layers.mask,alpha=r.getClearAlpha();
  r.getDrawingBufferSize(this.size);
  if(this.target.width!==this.size.x||this.target.height!==this.size.y){this.target.setSize(this.size.x,this.size.y);this.bloom.setSize(this.size.x,this.size.y);
   this.behind?.dispose();this.behind=this.output.uniforms.tBehind.value=new T.FramebufferTexture(this.size.x,this.size.y);
  }
  r.getClearColor(this.clear);
  try{
   r.autoClear=false;r.shadowMap.autoUpdate=false;scene.background=null;
   r.setRenderTarget(this.target);r.setClearColor(0,0);r.clear();
   scene.overrideMaterial=this.hiding;r.render(scene,camera);scene.overrideMaterial=null;
   camera.layers.set(GLOW_LAYER);r.render(scene,camera);
   this.bloom.render(r,null,this.target,0,false);
   r.setRenderTarget(null);r.copyFramebufferToTexture(this.behind);
   this.output.render(r,null,this.target);
  }finally{
   scene.overrideMaterial=null;scene.background=background;camera.layers.mask=layers;
   r.setRenderTarget(null);r.setClearColor(this.clear,alpha);r.autoClear=autoClear;r.shadowMap.autoUpdate=shadows;
  }
 }
 dispose(){this.behind?.dispose();this.target.dispose();this.bloom.dispose();this.output.dispose();this.hiding.dispose();}
}
