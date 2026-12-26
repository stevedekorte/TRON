// The Recognizer's glowing outline is modelled as flat strips about 13 cm wide between its
// black panels. From some 50 m away a strip is only a pixel or two wide, and
// is drawn as beads or dashes. So the strips have a minimum width on screen: the
// vertex shader pushes both borders of a strip away from its middle (the black panels
// share those borders and shrink to match, so no gaps open), and the glow is dimmed as
// the strip widens, so distant craft don't turn solid red.
import {Float32BufferAttribute,Vector2} from 'three';

export const RECOGNIZER_TRIM=Object.freeze({
 cornerMeters:.25,          // strip points closer together than this belong to one corner (30 m model)
 halfWidthMeters:.08,       // half a strip's width in the 30 m model
 minHalfWidthPixels:.8,     // in rendered pixels, with multisampling
 minHalfWidthPixelsPlain:1.3,   // and without: a strip seen edge-on shows only half its width
 maxWiden:10,               // beyond this (about 1 km) the strips stay as they are
 dimming:.65,               // 0: full glow however wide; 1: the same total light as the bare strip
});

const keyOf=(p,i)=>`${Math.round(p.getX(i)*1000)},${Math.round(p.getY(i)*1000)},${Math.round(p.getZ(i)*1000)}`;

/** Gives every vertex its offset from the middle of its strip (`trimOffset`; zero away from the strips). */
export function tagRecognizerTrim(meshes){
 const c=RECOGNIZER_TRIM,points=new Map(),parent=new Map();
 const root=k=>{while(parent.get(k)!==k)k=parent.get(k);return k;};
 for(const {geometry,material} of meshes){
  if(material.name==='Base')continue;
  const p=geometry.attributes.position,index=geometry.index,count=index?.count??p.count,at=i=>index?index.getX(i):i;
  for(let t=0;t<count;t+=3){
   const corners=[at(t),at(t+1),at(t+2)].map(i=>{
    const key=keyOf(p,i);
    if(!points.has(key)){points.set(key,[p.getX(i),p.getY(i),p.getZ(i)]);parent.set(key,key);}
    return key;
   });
   for(const [a,b] of [[0,1],[1,2],[2,0]]){
    const [u,v]=[corners[a],corners[b]],P=points.get(u),Q=points.get(v);
    if(Math.hypot(P[0]-Q[0],P[1]-Q[1],P[2]-Q[2])<c.cornerMeters)parent.set(root(u),root(v));
   }
  }
 }
 const middles=new Map();
 for(const [key,point] of points){
  const m=middles.get(root(key))??{sum:[0,0,0],count:0};
  point.forEach((v,i)=>{m.sum[i]+=v;});m.count++;middles.set(root(key),m);
 }
 for(const {geometry} of meshes){
  const p=geometry.attributes.position,offsets=new Float32Array(p.count*3);
  for(let i=0;i<p.count;i++){
   const key=keyOf(p,i),point=points.get(key);if(!point)continue;
   const m=middles.get(root(key));
   for(let k=0;k<3;k++)offsets[i*3+k]=point[k]-m.sum[k]/m.count;
  }
  geometry.setAttribute('trimOffset',new Float32BufferAttribute(offsets,3));
 }
 return middles.size;
}

const viewportHeight={value:1},minHalfWidth={value:RECOGNIZER_TRIM.minHalfWidthPixels},size=new Vector2();
/** Tells the shader the height and multisampling of the target being drawn. */
export function measureTrimViewport(renderer){
 const target=renderer.getRenderTarget(),c=RECOGNIZER_TRIM;
 viewportHeight.value=target?.height??renderer.getDrawingBufferSize(size).y;
 minHalfWidth.value=!target||target.samples>0?c.minHalfWidthPixels:c.minHalfWidthPixelsPlain;
}
/** Adds the minimum strip width to one of the craft's materials. */
export function configureRecognizerTrim(material){
 const c=RECOGNIZER_TRIM,previous=material.onBeforeCompile,key=material.customProgramCacheKey(),glowing=material.name!=='Base';
 material.onBeforeCompile=function(shader,renderer){
  previous.call(this,shader,renderer);Object.assign(shader.uniforms,{trimViewportHeight:viewportHeight,trimMinHalfWidth:minHalfWidth});
  shader.vertexShader='attribute vec3 trimOffset;uniform float trimViewportHeight;uniform float trimMinHalfWidth;varying float vTrimWiden;\n'+shader.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
   vTrimWiden=1.;
   {
    vec3 middle=position-trimOffset;
    float depth=max(.1,(projectionMatrix*modelViewMatrix*vec4(middle,1.)).w);
    float pixelsPerUnit=projectionMatrix[1][1]*trimViewportHeight*.5/depth*length(modelMatrix[1].xyz);
    vTrimWiden=clamp(trimMinHalfWidth/(${c.halfWidthMeters.toFixed(3)}*pixelsPerUnit),1.,${c.maxWiden.toFixed(1)});
    transformed=middle+trimOffset*vTrimWiden;
   }`);
  if(glowing)shader.fragmentShader='varying float vTrimWiden;\n'+shader.fragmentShader.replace('#include <emissivemap_fragment>',`#include <emissivemap_fragment>
   {float dim=pow(vTrimWiden,-${c.dimming.toFixed(3)});totalEmissiveRadiance*=dim;diffuseColor.rgb*=dim;}`);
 };
 material.customProgramCacheKey=()=>`${key}|recognizer-trim-v1:${glowing}`;
}
