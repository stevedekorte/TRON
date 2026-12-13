// Constructive solid geometry for the analytic ray caster (csg-ray-kernel.js,
// csg-compile.js): primitives with transforms, combined by Boolean operations.
// Used by the POV-Ray light cycle (pov-cycle-model.js) and the MCP tower.
//
// Primitives (each a closed solid; `transform` maps its unit shape into place):
//   sphere(center, radius, scale=[1,1,1], angleDegreesAboutZ=0)  ellipsoid
//   cylinder(a, b, r1, r2=r1)          cylinder or truncated cone from a to b
//   box(min, max)                      axis-aligned box
//   plane(x)                           half-space x < value (in its own frame)
//   prism(points[≤9], halfDepth)       extruded polygon: points in X/Y, from −halfDepth to +halfDepth along Z
//   torus(major, minor, center)        about the Z axis
// Booleans: union(...), intersection(...), difference(a, ...cut).
// transformed(shape, matrix) applies a Matrix4 to every primitive of a shape.
// A part may have at most 32 primitives, and a ray at most 80 surface crossings.
import {Box3,Matrix4,Vector3} from 'three';
export const union=(...children)=>({op:'union',children}), intersection=(...children)=>({op:'intersection',children}), difference=(...children)=>({op:'difference',children});
export const leaf=(kind,data,transform=new Matrix4())=>({kind,data,transform});
export const sphere=(center,radius,scale=[1,1,1],angle=0)=>leaf('sphere',[],new Matrix4().makeTranslation(...center).multiply(new Matrix4().makeRotationZ(angle*Math.PI/180)).multiply(new Matrix4().makeScale(...scale.map(x=>x*radius))));
export const cylinder=(a,b,r1,r2=r1)=>{const z=new Vector3(...b).sub(new Vector3(...a)),length=z.length();z.normalize();const x=(Math.abs(z.y)>.99?new Vector3(1,0,0):new Vector3(0,1,0)).cross(z).normalize(),y=z.clone().cross(x);const transform=new Matrix4().makeBasis(x,y,z).setPosition(...a);return leaf('cone',[r1,r2,length],transform);};
export const box=(a,b)=>leaf('box',[],new Matrix4().makeTranslation(...a.map((v,i)=>(v+b[i])/2)).multiply(new Matrix4().makeScale(...a.map((v,i)=>(b[i]-v)/2))));
export const plane=x=>leaf('plane',[x]);
export const prism=(points,depth)=>leaf('prism',[points,depth]);
export const torus=(major,minor,center=[0,0,0])=>leaf('torus',[major,minor],new Matrix4().makeTranslation(...center));
export const transformed=(shape,matrix)=>{const visit=o=>{if(o.kind)o.transform.premultiply(matrix);else o.children.forEach(visit);};visit(shape);return shape;};

// A world box containing a shape, for culling rays (compileCsgParts' `bounds`).
// Planes are unbounded; a difference is bounded by its first child.
const leafBox=l=>{
 if(l.kind==='plane')return null;
 const [a,b]=l.kind==='cone'?[[-Math.max(l.data[0],l.data[1]),-Math.max(l.data[0],l.data[1]),0],[Math.max(l.data[0],l.data[1]),Math.max(l.data[0],l.data[1]),l.data[2]]]
  :l.kind==='torus'?[[-(l.data[0]+l.data[1]),-(l.data[0]+l.data[1]),-l.data[1]],[l.data[0]+l.data[1],l.data[0]+l.data[1],l.data[1]]]
  :l.kind==='prism'?[[Math.min(...l.data[0].map(p=>p[0])),Math.min(...l.data[0].map(p=>p[1])),-l.data[1]],[Math.max(...l.data[0].map(p=>p[0])),Math.max(...l.data[0].map(p=>p[1])),l.data[1]]]
  :[[-1,-1,-1],[1,1,1]];
 return new Box3(new Vector3(...a),new Vector3(...b)).applyMatrix4(l.transform);
};
export function shapeBounds(shape){
 if(shape.kind)return leafBox(shape);
 const boxes=shape.op==='difference'?[shapeBounds(shape.children[0])]:shape.children.map(shapeBounds);
 if(shape.op==='intersection'){const finite=boxes.filter(Boolean);if(!finite.length)return null;return finite.reduce((a,b)=>a.clone().intersect(b));}
 if(boxes.some(b=>!b))return null;
 return boxes.reduce((a,b)=>a.clone().union(b));
}
export const boundsOf=(shape,margin=.01)=>{const b=shapeBounds(shape);return b&&{min:b.min.toArray().map(v=>v-margin),max:b.max.toArray().map(v=>v+margin)};};
