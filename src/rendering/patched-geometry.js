import * as T from 'three';
/**
 * A copy of a large geometry of loose triangles or lines of which a few are replaced, now and then.
 * What is replaced is folded to a point; what takes its place lies after the rest. So a change costs
 * as much as it is large, and not the whole geometry's copying and sending to the graphics card.
 */
export class PatchedGeometry{
 constructor(source,spareVertices){
  this.count=source.attributes.position.count;this.spare=0;this.tail=0;this.hidden=new Set();
  this.geometry=new T.BufferGeometry();this.allocate(source,spareVertices);
  if(!source.boundingSphere)source.computeBoundingSphere();this.geometry.boundingSphere=source.boundingSphere.clone();
 }
 allocate(from,spare){
  const attributes=Object.entries(from.attributes),geometry=this.geometry;
  const next=attributes.map(([name,{array,itemSize}])=>{const wider=new Float32Array((this.count+spare)*itemSize);wider.set(array.subarray(0,Math.min(array.length,wider.length)));return [name,new T.BufferAttribute(wider,itemSize).setUsage(T.DynamicDrawUsage)];});
  geometry.dispose();for(const [name,attribute] of next)geometry.setAttribute(name,attribute);
  this.spare=spare;geometry.setDrawRange(0,this.count+this.tail);
 }
 changed(attribute,start,count){if(count)attribute.addUpdateRange(start,count);attribute.needsUpdate=true;}
 /** Takes `count` vertices from `start` on out of the picture. */
 hide(start,count){
  if(this.hidden.has(start))return;this.hidden.add(start);
  const p=this.geometry.attributes.position;p.array.fill(0,start*3,(start+count)*3);this.changed(p,start*3,count*3);
 }
 /** What is drawn instead: geometries or {attributes: {name: {array}}} with the source's attributes. */
 replace(parts){
  const total=parts.reduce((sum,part)=>sum+part.attributes.position.array.length/3,0);this.tail=total;
  if(total>this.spare)this.allocate(this.geometry,Math.ceil(total*1.5));
  for(const [name,attribute] of Object.entries(this.geometry.attributes)){
   const from=this.count*attribute.itemSize;let at=from;
   for(const part of parts){const array=part.attributes[name].array;attribute.array.set(array,at);at+=array.length;}
   this.changed(attribute,from,at-from);
  }
  this.geometry.setDrawRange(0,this.count+total);
 }
 dispose(){this.geometry.dispose();}
}
