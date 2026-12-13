// Carl N. Hoff's 54-primitive cycle, transcribed from Jason Cox's LightCycle.pov.
// Original source and MIT notice: docs/models/povray-lightcycle/.
// Source coordinates: forward +X, up +Y. No tessellation or mesh approximation.
import {Matrix4} from 'three';
import {union,intersection,difference,sphere,cylinder,box,plane,prism,torus as torusAt,transformed} from './csg-shapes.js';
import {compileCsgParts,glslNumber as number} from './csg-compile.js';
const shear=object=>transformed(object,new Matrix4().set(1,0,0,0,-.57735,1,0,0,0,0,1,0,0,0,0,1));
// The source prism is swept along Y and then rotated -90 degrees about X.
// Its 2D coordinates therefore become X/Y, with the extrusion along Z.
const torus=z=>torusAt(367.221,11.5,[192.447,-160,z]);
const fenderCutout=()=>union(shear(union(cylinder([-86,165.823,0],[86,165.823,0],21),box([-86,0,-21],[86,165.823,21]))),cylinder([0,85,28],[0,85,-28],28.5));
const lower=union(intersection(union(cylinder([192.447,-160,26.5],[192.447,-160,-26.5],373.721),sphere([-12726.2,4308.38,0],270.336,[50,.575,1],-18.1527),shear(union(cylinder([-1,165.823,0],[86,165.823,0],26.5),box([-1,38.5,-26.5],[86,165.823,26.5])))),box([0,38.5,-60],[290,229.721,60])),difference(sphere([-16783.3,-2700.57,0],345.251,[50,.567439,1],9.30205),plane(148)),cylinder([293,85,0],[219,85,0],60,26.5));
const roof=radius=>union(cylinder([192.447,-160,17.5],[192.447,-160,-17.5],radius),cylinder([192.447,-160,-17.5],[192.447,-160,-22.5],radius,373.721+(radius-389.721)),cylinder([192.447,-160,17.5],[192.447,-160,22.5],radius,373.721+(radius-389.721)));
const windowShape=intersection(union(roof(389.722),sphere([238,145.4,0],77.5,[1.83,.75,1])),prism([[192.447,229.721],[238,145.4],[335.203,145.4],[445.105,229.721]],100));
const details=[cylinder([96.5,49.761,30],[96.5,49.761,-30],5)];
for(const z of [26.5,-26.5]){
 for(const [x,y] of [[218,105],[103,71.5],[47.1414,177.25]])details.push(sphere([x,y,z],11.5));
 for(const [a,b] of [[[320,166.5],[218,105]],[[218,105],[125,105]],[[125,105],[103,71.5]],[[103,71.5],[103,145]],[[103,145],[47.1414,177.25]]])details.push(cylinder([...a,z],[...b,z],11.5));
}
details.push(cylinder([47.1414,177.25,26.5],[47.1414,177.25,-26.5],11.5));
const upper=union(...details,intersection(roof(389.721),box([1,145.4,-23],[440,229.721,23])),intersection(union(cylinder([192.447,-160,-38],[192.447,-160,38],367.221),cylinder([192.447,-160,-26.5],[192.447,-160,26.5],378.721),torus(26.5),torus(-26.5)),prism([[285.005,145.4],[218,105],[125,105],[103,71.5],[103,145],[47.1414,177.25],[24.5339,229.721],[440,229.721],[440,145.4]],40)));
export const povCycleParts=[
 {name:'window',material:2,shape:windowShape},
 {name:'lower',material:3,shape:difference(lower,fenderCutout())},
 {name:'upper',material:1,shape:difference(upper,fenderCutout())},
 {name:'frontTire',material:1,shape:difference(sphere([355,85,0],85),sphere([355,85,57.1615],57.0742),sphere([355,85,-57.1615],57.0742))},
 {name:'frontAxle',material:3,shape:union(sphere([355,85,-29],17),sphere([355,85,29],17))},
 {name:'frontHub',material:2,shape:cylinder([355,85,30],[355,85,-30],60)},
 {name:'rearTire',material:1,shape:difference(sphere([0,85,0],85,[1,1,.2]),sphere([0,85,20.8732],58.7155),sphere([0,85,-20.8732],58.7155))},
 {name:'rearAxle',material:3,shape:sphere([0,85,0],17)},
 {name:'rearHub',material:2,shape:cylinder([0,85,1],[0,85,-1],60)},
];
export const POV_CYCLE_SCALE=3.6/525;
export function compilePovCycle(){
 const functions=compileCsgParts(povCycleParts,{
  // Only the rear prism cut on the projecting side window is a gray return.
  // Keep the roof strip / top lip and curved glazing black. Material 4 shares
  // the underbody pigment, with a little reflected fill on this downward face.
  material:(part,leaves)=>part.name==='window'?`(e.id==${leaves.findIndex(l=>l.kind==='prism')}u && n.x<-.5 && abs((ro+rd*e.t).z)>23.001 ? 4 : 2)`:part.material,
  closer:part=>part.name==='window'?' || (hit.material==1 && e.t<hit.t+.03)':'',
 });
 return functions+`\nHit cycleHit(vec3 origin,vec3 direction){float scale=${number(POV_CYCLE_SCALE)};vec3 ro=vec3(177.5-origin.z/scale,origin.y/scale,origin.x/scale),rd=vec3(-direction.z,direction.y,direction.x);vec3 low=vec3(-85.1,-.1,-80.),high=vec3(440.1,230.,80.);vec3 inv=1./rd,a=(low-ro)*inv,b=(high-ro)*inv;vec3 nearV=min(a,b),farV=max(a,b);rangeStart=max(.0005/scale,max(nearV.x,max(nearV.y,nearV.z)));rangeEnd=min(farV.x,min(farV.y,farV.z));Hit h=emptyHit();h.t=100000.;if(rangeStart>=rangeEnd)return emptyHit();${[...povCycleParts].sort((a,b)=>(a.name==='upper'?-1:b.name==='upper'?1:0)).map(p=>`hit_${p.name}(ro,rd,h);rangeEnd=min(rangeEnd,h.t+.03);`).join('')}if(h.material==0)return emptyHit();h.t*=scale;h.n=normalize(vec3(h.n.z,h.n.y,-h.n.x));return h;}`;
}
