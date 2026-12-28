import {BufferAttribute,Color} from 'three';
// Outlines (radar, gunner) dim with distance and stop at a cut-off: the outline
// mask's unused blue channel carries each object's fade (1 near, falling with
// distance), the cut-off discards beyond it, and the edge detection scales the edge
// by the faded object's value at that edge.
export const OUTLINE_DISTANCE=Object.freeze({fullMeters:150,cutoffMeters:700,farBrightness:.25});

export function fadeOutlinesWithDistance(pass,{fullMeters,cutoffMeters,farBrightness}=OUTLINE_DISTANCE){
 const mask=pass.prepareMaskMaterial,edges=pass.edgeDetectionMaterial;
 const fade=`float outlineDistance=length(vPosition.xyz);
					if(outlineDistance>${cutoffMeters.toFixed(1)})discard;
					float outlineFade=mix(1.0,${farBrightness.toFixed(3)},smoothstep(${fullMeters.toFixed(1)},${cutoffMeters.toFixed(1)},outlineDistance));`;
 const before='gl_FragColor = vec4(0.0, depthTest, 1.0, 1.0);';
 if(!mask.fragmentShader.includes(before)||!edges.fragmentShader.includes('gl_FragColor = vec4(edgeColor, 1.0) * vec4(d);'))throw new Error('OutlinePass shaders changed: update outline-distance.js');
 mask.fragmentShader=mask.fragmentShader.replace(before,`${fade}\n					gl_FragColor = vec4(0.0, depthTest, outlineFade, 1.0);`);
 // Background is 1 in blue; the object's side of the edge holds its fade.
 edges.fragmentShader=edges.fragmentShader.replace('gl_FragColor = vec4(edgeColor, 1.0) * vec4(d);',
  'float outlineFade=min(min(c1.b,c2.b),min(c3.b,c4.b));\n					gl_FragColor = vec4(edgeColor, 1.0) * vec4(d*outlineFade);');
 mask.needsUpdate=true;edges.needsUpdate=true;
}

// Some outlines can have a colour of their own (the super tanks' on the radar). Such an object's
// geometry carries `outlineMark`; the mask's alpha, unused otherwise, says so at its edges.
export function markOutline(geometry){
 const count=geometry.attributes.position.count;
 if(!geometry.hasAttribute('outlineMark'))geometry.setAttribute('outlineMark',new BufferAttribute(new Float32Array(count).fill(1),1));
}
/** After fadeOutlinesWithDistance. Returns {color, on}: uniforms, `on` 1 to use the colour. */
export function colorMarkedOutlines(pass,color){
 const mask=pass.prepareMaskMaterial,edges=pass.edgeDetectionMaterial,uniforms={color:{value:new Color(color)},on:{value:0}};
 const replace=(material,shader,before,after)=>{if(!material[shader].includes(before))throw new Error('OutlinePass shaders changed: update outline-distance.js');material[shader]=material[shader].replace(before,after);};
 replace(mask,'vertexShader','void main() {','attribute float outlineMark;varying float vOutlineMark;\nvoid main() {\nvOutlineMark=outlineMark;');
 replace(mask,'fragmentShader','void main() {','varying float vOutlineMark;\nvoid main() {');
 replace(mask,'fragmentShader','outlineFade, 1.0);','outlineFade, 1.0-vOutlineMark);');
 mask.defaultAttributeValues={...mask.defaultAttributeValues,outlineMark:[0]};   // all other geometry
 Object.assign(edges.uniforms,{markedEdgeColor:uniforms.color,markedEdgeOn:uniforms.on});
 replace(edges,'fragmentShader','void main() {','uniform vec3 markedEdgeColor;uniform float markedEdgeOn;\nvoid main() {');
 replace(edges,'fragmentShader','float outlineFade=','if(markedEdgeOn>.5&&min(min(c1.a,c2.a),min(c3.a,c4.a))<.75)edgeColor=markedEdgeColor;\n					float outlineFade=');
 mask.needsUpdate=true;edges.needsUpdate=true;
 return uniforms;
}
