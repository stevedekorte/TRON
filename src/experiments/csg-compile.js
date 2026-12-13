// Compiles CSG parts (csg-shapes.js) into GLSL for the ray caster's kernel
// (csg-ray-kernel.js): per part, `inside_<prefix><name>(bits)` evaluates the
// Boolean expression and `hit_<prefix><name>(ro, rd, hit)` finds the first
// boundary crossing along the ray, writing the nearest hit (t, normal, material).
export const glslNumber=n=>Number(n).toFixed(9);
const vec=v=>`vec${v.length}(${v.map(glslNumber).join(',')})`;

/**
 * parts: [{name, material, shape, bounds?:{min,max}}]. With bounds (world box),
 * rays that miss the box skip the part. material(part, leaves) may return a GLSL
 * expression for the material number (e, n and ro/rd are in scope).
 */
export function compileCsgParts(parts,{prefix='',material=part=>part.material,closer=()=>''}={}){
 return parts.map(part=>{
  const leaves=[];
  const expression=node=>{if(node.kind){const i=leaves.push(node)-1;return `(bits & (1u << ${i}u)) != 0u`;}const c=node.children.map(n=>`(${expression(n)})`);return node.op==='union'?c.join(' || '):node.op==='intersection'?c.join(' && '):`${c[0]} && !(${c.slice(1).join(' || ')})`;};
  const expr=expression(part.shape);if(leaves.length>32)throw Error(`CSG mask capacity exceeded in ${part.name} (${leaves.length} primitives; 32 at most)`);
  const calls=leaves.map((l,i)=>{
   const inv=l.transform.clone().invert(),m=`mat4(${inv.elements.map(glslNumber).join(',')})`;
   let call;
   if(l.kind==='prism'){
    const [points,depth]=l.data;
    if(points.length>9)throw Error(`prism in ${part.name} has ${points.length} points; 9 at most`);
    call=`vec2 poly[9];${points.map((p,j)=>`poly[${j}]=${vec(p)};`).join('')} prismEvents(o,d,${points.length},poly,${glslNumber(depth)},${i}u,normalMatrix);`;
   }else call=`${l.kind}Events(o,d,${l.data.map(glslNumber).map(n=>n+',').join('')}${i}u,normalMatrix);`;
   return `{mat4 inv=${m};vec3 o=(inv*vec4(ro,1.)).xyz,d=(inv*vec4(rd,0.)).xyz;mat3 normalMatrix=transpose(mat3(inv));${call}}`;
  }).join('\n');
  const name=prefix+part.name,b=part.bounds;
  const guard=b?`{vec3 inv=1./rd,a=(${vec(b.min)}-ro)*inv,c=(${vec(b.max)}-ro)*inv,lo=min(a,c),hi=max(a,c);if(max(lo.x,max(lo.y,lo.z))>min(min(hi.x,min(hi.y,hi.z)),min(rangeEnd,hit.t))||min(hi.x,min(hi.y,hi.z))<rangeStart)return;}`:'';
  return `bool inside_${name}(uint bits){return ${expr};}\nvoid hit_${name}(vec3 ro,vec3 rd,inout Hit hit){${guard}eventCount=0;bits=0u;${calls}\n sortEvents();bool was=inside_${name}(bits);for(int i=0;i<80;i++){if(i>=eventCount)break;Event e=events[i];bits^=1u<<e.id;bool now=inside_${name}(bits);if(was!=now){vec3 n=e.n;if((dot(n,rd)<0.)!=now)n=-n;if(e.t<hit.t${closer(part)})hit=Hit(e.t,n,${material(part,leaves)});return;}was=now;}}`;
 }).join('\n');
}

/**
 * A world-space model (meters, Y up): `Hit <name>(vec3 origin, vec3 direction)`
 * returns the nearest hit within `bounds`, or emptyHit() (material 0) on a miss.
 * Parts are tested in order; later parts only search up to the nearest hit so far.
 */
export function compileCsgModel(parts,{name,prefix=name+'_',bounds,maxDistance=1e6}){
 return compileCsgParts(parts,{prefix})+`
Hit ${name}(vec3 ro,vec3 rd){vec3 inv=1./rd,a=(${vec(bounds.min)}-ro)*inv,b=(${vec(bounds.max)}-ro)*inv;vec3 nearV=min(a,b),farV=max(a,b);rangeStart=max(0.,max(nearV.x,max(nearV.y,nearV.z)));rangeEnd=min(${glslNumber(maxDistance)},min(farV.x,min(farV.y,farV.z)));if(rangeStart>=rangeEnd)return emptyHit();Hit h=emptyHit();h.t=${glslNumber(maxDistance)};${parts.map(p=>`hit_${prefix}${p.name}(ro,rd,h);rangeEnd=min(rangeEnd,h.t);`).join('')}if(h.material==0)return emptyHit();return h;}`;
}
