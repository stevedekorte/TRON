// Draws a piece of the endless canyon (generate.js) as the film draws its canyon
// (0:54–0:58; assets/source/models/recognizer-canyon/NOTES.md): flat faces, one bank lit and
// the other nearly black, a pale floor crossed by dark bands, thin bright edges, and dark
// into the distance. One mesh and one set of lines to a piece, in its own coordinates.
import * as T from 'three';
import {middleOf} from './bridges.js';
import {CANYON,wallLine,ledgeLine,chamberArcs} from './generate.js';
import {shadedMaterial,SHADOW} from './shadow.js';
import {seededRandom} from '../game/random.js';
import {openingLight} from './opening.js';

const LIGHT=new T.Vector3(-.62,.5,.6).normalize();   // sets the walls' tones: lower than the light that casts the shadows, for more contrast
export const CANYON_LOOK=Object.freeze({fogColor:0x010207,fogDensity:.0026,sky:0x010207,line:0x6474a8,lineOpacity:.5});
// Two tints, teal to indigo, that places lie between: [floor, top, lit, dark]. Sampled from the film's canyon
// (the still of 2.26.41 PM in references/film/_new), as are the lines, and how soon it is dark in the distance.
const TINTS=[[0x3e5674,0x466484,0x1b2c3e,0x060709],[0x3c537b,0x446090,0x1d2a49,0x06060a]].map(t=>t.map(c=>new T.Color(c)));
// The cliffs' own, as sampled from the film (0:46:16–0:46:50): slate ledges, walls and floor nearly black, a dim grid.
// Lines are drawn half clear (`lineOpacity`), so these are twice as bright as they show.
const CLIFFS=Object.freeze({tones:[0x020204,0x1a2635,0x0a0d13,0x040407].map(c=>new T.Color(c)),line:new T.Color(0x3a3f50),grid:new T.Color(0x70748a)});
// The first chamber's, where the craft is drawn together: sampled from the film's (0:54:29–0:54:45), and lit as there.
const PIT=Object.freeze({tones:[0x121a26,0x2f4455,0x1c3048,0x06080d].map(c=>new T.Color(c)),line:new T.Color(0x5f7296)});
const LINE=new T.Color(CANYON_LOOK.line);
const RUN=.45;                                       // how far towards teal and indigo a lit wall's two ends go, of the way between them
const BANK=26;                                       // of the land behind a crest, m

class Builder{
 constructor(origin,tint,look=null){this.o=origin;this.slabs=new Map();this.positions=[];this.normals=[];this.normal=[0,1,0];this.colors=[];this.lines=[];this.inks=[];this.ink=look?.line??LINE;this.light=look?.light??null;this.tones=look?.tones??TINTS[0].map((c,i)=>c.clone().lerp(TINTS[1][i],tint));this.ends=look?null:[-RUN,RUN].map(d=>TINTS[0][2].clone().lerp(TINTS[1][2],T.MathUtils.clamp(tint+d,0,1)));this.c=new T.Color();}
 p({x,s},y){return [x-this.o.x,y,-(s-this.o.s)];}
 tone(nx,ny,nz){
  this.normal=[nx,ny,nz];
  const [floor,top,lit,dark]=this.tones;
  if(ny>.5)return this.c.copy(top);if(ny<-.5)return this.c.copy(dark);
  if(this.light)return this.c.copy(dark).lerp(lit,T.MathUtils.smoothstep(nx*this.light.x+nz*this.light.z,-.1,.8));
  const d=nx*LIGHT.x+nz*LIGHT.z;return d>0?this.c.copy(dark).lerp(lit,.3+.85*d):this.c.copy(dark).multiplyScalar(1+.5*d);
 }
 tri(a,b,c,color){for(const v of [a,b,c]){this.positions.push(...v);this.normals.push(...this.normal);this.colors.push(color.r,color.g,color.b);}}
 quad(a,b,c,d,color){this.tri(a,b,c,color);this.tri(a,c,d,color);}
 /** Any convex outline, level. */
 sheet(points,y,color){for(let i=2;i<points.length;i++){this.normal=[0,color===this.tones[3]?-1:1,0];this.tri(this.p(points[0],y),this.p(points[i-1],y),this.p(points[i],y),color);}}
 flat(a,b,c,d,y,color){this.normal=[0,color===this.tones[3]?-1:1,0];this.quad(this.p(a,y),this.p(b,y),this.p(c,y),this.p(d,y),color);}
 line(a,b){this.lines.push(...a,...b);const {r,g,b:c}=this.ink;this.inks.push(r,g,c,r,g,c);}
 edge(a,ya,b,yb){this.line(this.p(a,ya),this.p(b,yb));}
 /** An upright face from a to b whose outward normal is on the side of `towards` ({x, s} direction). */
 wall(a,b,y0,y1,towards){
  let nx=b.s-a.s,ns=a.x-b.x;const l=Math.hypot(nx,ns);if(l<1e-6)return;if(nx*towards.x+ns*towards.s<0){nx=-nx;ns=-ns;}
  if(!this.ends){this.quad(this.p(a,y0),this.p(b,y0),this.p(b,y1),this.p(a,y1),this.tone(nx/l,0,-ns/l));return;}
  // From teal at one end to indigo at the other, as the film's panels.
  const mid=this.tones[2],[p,q]=this.ends.map(c=>{this.tones[2]=c;return this.tone(nx/l,0,-ns/l).clone();});this.tones[2]=mid;
  this.blend([this.p(a,y0),this.p(b,y0),this.p(b,y1),this.p(a,y1)],p,q);
 }
 /** A stretch of a round wall about `c`, its tone running on from one stretch to the next. `inward`: seen from the middle. */
 round(a,b,y0,y1,c,inward=true){
  if(!this.light){const m={x:c.x-(a.x+b.x)/2,s:c.s-(a.s+b.s)/2};this.wall(a,b,y0,y1,inward?m:{x:-m.x,s:-m.s});return;}
  const k=inward?-1:1,[p,q]=[a,b].map(v=>{const l=Math.hypot(v.x-c.x,v.s-c.s)*k;return this.tone((v.x-c.x)/l,0,-(v.s-c.s)/l).clone();}),v=[this.p(a,y0),this.p(b,y0),this.p(b,y1),this.p(a,y1)];
  this.blend(v,p,q);
 }
 /** An upright face, `p` at its first and last corner, `q` at the others. */
 blend(v,p,q){for(const [i,o] of [[0,p],[1,q],[2,q],[0,p],[2,q],[3,p]]){this.positions.push(...v[i]);this.normals.push(...this.normal);this.colors.push(o.r,o.g,o.b);}}
 block({points,y0,y1}){
  const c=middleOf(points);
  points.forEach((a,i)=>{const b=points[(i+1)%points.length];this.wall(a,b,y0,y1,{x:(a.x+b.x)/2-c.x,s:(a.s+b.s)/2-c.s});this.edge(a,y1,b,y1);if(y0)this.edge(a,y0,b,y0);this.edge(a,y0,a,y1);});
  this.sheet(points,y1,this.tones[1]);if(y0)this.sheet(points,y0,this.tones[3]);
 }
 /** A lump of rubble: a skewed box, turned any way. */
 chunk(at,y,half,turn,skew){
  const v=[[-1,-1,-1],[1,-1,-1],[1,-1,1],[-1,-1,1],[-1,1,-1],[1,1,-1],[1,1,1],[-1,1,1]].map(([a,b,c])=>new T.Vector3(a*half[0]*(b>0?skew:1),b*half[1],c*half[2]*(b>0?skew:1)).applyQuaternion(turn).add(new T.Vector3(at.x-this.o.x,y,-(at.s-this.o.s)))),n=new T.Vector3(),m=new T.Vector3(at.x-this.o.x,y,-(at.s-this.o.s));
  for(const f of [[0,1,2,3],[4,5,6,7],[0,1,5,4],[1,2,6,5],[2,3,7,6],[3,0,4,7]]){
   const [a,b,c,d]=f.map(i=>v[i]);n.copy(b).sub(a).cross(c.clone().sub(a)).normalize();if(n.dot(a.clone().sub(m))<0)n.negate();
   this.quad(a.toArray(),b.toArray(),c.toArray(),d.toArray(),this.tone(n.x,n.y,n.z));
  }
  for(const [i,j] of [[0,1],[1,2],[2,3],[3,0],[4,5],[5,6],[6,7],[7,4],[0,4],[1,5],[2,6],[3,7]])this.line(v[i].toArray(),v[j].toArray());
 }
 object(){
  const root=new T.Group(),g=new T.BufferGeometry(),l=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(this.positions,3));g.setAttribute('normal',new T.Float32BufferAttribute(this.normals,3));g.setAttribute('color',new T.Float32BufferAttribute(this.colors,3));
  l.setAttribute('position',new T.Float32BufferAttribute(this.lines,3));l.setAttribute('color',new T.Float32BufferAttribute(this.inks,3));
  const lines=new T.LineSegments(l,materials.line);lines.renderOrder=1;const mesh=new T.Mesh(g,materials.face);mesh.castShadow=mesh.receiveShadow=true;root.add(mesh,lines);
  root.userData={origin:this.o,slabs:this.slabs,triangles:this.positions.length/9};return root;
 }
}
const materials={
 face:shadedMaterial(SHADOW.depth,{side:T.DoubleSide,polygonOffset:true,polygonOffsetFactor:1,polygonOffsetUnits:1}),
 line:new T.LineBasicMaterial({vertexColors:true,transparent:true,opacity:CANYON_LOOK.lineOpacity,depthWrite:false,toneMapped:false}),
};
const mix=(a,b,t)=>({x:a.x+(b.x-a.x)*t,s:a.s+(b.s-a.s)*t});

/** One bank between two corners: p to q, with `n` pointing into the canyon. */
function bank(B,c,p,q,height,first,last){
 const length=Math.hypot(q.x-p.x,q.s-p.s),u={x:(q.x-p.x)/length,s:(q.s-p.s)/length};let n={x:-u.s,s:u.x};
 if(n.x*c.inward.x+n.s*c.inward.s<0)n={x:-n.x,s:-n.s};
 const at=(d,out=0)=>({x:p.x+u.x*d+n.x*out,s:p.s+u.s*d+n.s*out}),{pitch,width,depth}=c.bays,margin=6;
 const count=Math.floor((length-2*margin)/pitch),spare=(length-count*pitch)/2,top=height-(width>10?6:.55);let d=0;
 for(let i=0;i<count;i++){
  const a=spare+(i+.5)*pitch-width/2,b=a+width;
  B.wall(at(d),at(a),0,height,n);
  // The setback: its back, its two sides, the wall over it.
  B.wall(at(a,-depth),at(b,-depth),0,top,n);B.wall(at(a),at(a,-depth),0,top,u);B.wall(at(b),at(b,-depth),0,top,{x:-u.x,s:-u.s});B.wall(at(a),at(b),top,height,n);
  B.edge(at(a),0,at(a),top);B.edge(at(b),0,at(b),top);B.edge(at(a),top,at(b),top);B.edge(at(a,-depth),0,at(a,-depth),top);
  if(c.road){B.flat(at(a),at(b),at(b,-depth),at(a,-depth),c.road,B.tones[1]);B.edge(at(a),c.road,at(a,-depth),c.road);B.edge(at(b),c.road,at(b,-depth),c.road);B.edge(at(a,-depth),c.road,at(b,-depth),c.road);}
  // The fine joint of the film's panels.
  if(width<10)B.edge(at(Math.max(d,a-.8*pitch),.03),0,at(Math.max(d,a-.8*pitch),.03),height-2);
  if(c.road)B.edge(at(d),c.road,at(a),c.road);
  d=b;
 }
 if(c.road)B.edge(at(d),c.road,at(length),c.road);
 B.wall(at(d),at(length),0,height,n);B.edge(p,height,q,height);B.edge(p,0,q,0);
 if(!last)B.edge(q,0,q,height);if(first)B.edge(p,0,p,height);
}
/** A ledge's top from the wall p–q to its edge a–b, with rows of wells in it. */
function wells(B,p,q,a,b,top,inward){
 const W=CANYON.cliff.wells,length=Math.hypot(q.x-p.x,q.s-p.s),u={x:(q.x-p.x)/length,s:(q.s-p.s)/length};let n={x:-u.s,s:u.x};if(n.x*inward.x+n.s*inward.s<0)n={x:-n.x,s:-n.s};
 const at=(d,out)=>({x:p.x+u.x*d+n.x*out,s:p.s+u.s*d+n.s*out}),reach=(a.x-p.x)*n.x+(a.s-p.s)*n.s,along=v=>(v.x-p.x)*u.x+(v.s-p.s)*u.s,color=B.tones[1],near=W.back,far=W.back+W.length;
 const start=Math.max(0,along(a))+W.margin,count=Math.floor((Math.min(length,along(b))-W.margin-start)/W.pitch);if(count<1){B.flat(p,q,b,a,top,color);return;}
 const end=start+count*W.pitch;
 B.flat(p,at(start,0),at(start,reach),a,top,color);B.flat(at(end,0),q,b,at(end,reach),top,color);
 B.flat(at(start,0),at(end,0),at(end,near),at(start,near),top,color);B.flat(at(start,far),at(end,far),at(end,reach),at(start,reach),top,color);
 let d=start;
 for(let i=0;i<count;i++){
  if(i%(W.row+W.gap)>=W.row)continue;
  const l=start+(i+.5)*W.pitch-W.width/2,r=l+W.width,y=top-W.depth,c=[at(l,near),at(r,near),at(r,far),at(l,far)];
  B.flat(at(d,near),at(l,near),at(l,far),at(d,far),top,color);d=r;
  B.wall(c[0],c[1],y,top,n);B.wall(c[2],c[3],y,top,{x:-n.x,s:-n.s});B.wall(c[3],c[0],y,top,u);B.wall(c[1],c[2],y,top,{x:-u.x,s:-u.s});
  B.flat(...c,y,B.tones[3].clone());c.forEach((v,k)=>B.edge(v,top,c[(k+1)%4],top));
 }
 B.flat(at(d,near),at(end,near),at(end,far),at(d,far),top,color);
}
/** An end that stands out from a ledge: open towards it. */
function spur(B,{points,y1}){
 const c=middleOf(points);
 for(let i=1;i<4;i++){const a=points[i],b=points[(i+1)%4];B.wall(a,b,0,y1,{x:(a.x+b.x)/2-c.x,s:(a.s+b.s)/2-c.s});B.edge(a,y1,b,y1);B.edge(a,0,b,0);if(i>1)B.edge(a,0,a,y1);}
 for(const v of points.slice(0,2))B.edge(v,0,v,y1);
 // Its top laps over the ledge's a little, so that no gap shows between them.
 const [p,q,v,w]=points,m=mix(p,q,.5),o=mix(w,v,.5),l=Math.hypot(m.x-o.x,m.s-o.s),lap=c=>({x:c.x+(m.x-o.x)/l*.4,s:c.s+(m.s-o.s)/l*.4});
 B.sheet([lap(p),lap(q),q,v,w,p],y1,B.tones[1]);
}
/** The Grid's lines on a convex stretch of floor. They run as they do everywhere, whichever way the canyon turns. */
function grid(B,outline){
 const G=CANYON.cliff.grid,y=.08;
 for(const [k,m] of [['x','s'],['s','x']]){
  const all=outline.map(p=>p[k]);
  for(let v=Math.ceil(Math.min(...all)/G)*G;v<=Math.max(...all);v+=G){
   const hits=[];outline.forEach((p,i)=>{const q=outline[(i+1)%outline.length];if((p[k]-v)*(q[k]-v)<=0&&p[k]!==q[k])hits.push(p[m]+(q[m]-p[m])*(v-p[k])/(q[k]-p[k]));});
   if(hits.length>1)B.edge({[k]:v,[m]:Math.min(...hits)},y,{[k]:v,[m]:Math.max(...hits)},y);
  }
 }
}
function canyonMesh(c){
 const B=new Builder(c.line[Math.floor(c.line.length/2)],c.tint,c.kind==='cliffs'?CLIFFS:null),H=c.height,n=c.line.length-1;
 for(const side of [1,-1]){
  const wall=side===1?c.left:c.right,ledge=c.ledge&&ledgeLine(c.line,side),back=wallLine(c.line,side,c.tier?.back??BANK);
  for(let i=0;i<n;i++){
   const p=wall[i],q=wall[i+1],mid=mix(p,q,.5),centre=mix(c.line[i],c.line[i+1],.5),inward={x:centre.x-mid.x,s:centre.s-mid.s};
   bank(B,{bays:c.bays,inward,road:c.ledge?.road?c.ledge.top:0},p,q,H,i===0,i===n-1);
   B.flat(p,q,back[i+1],back[i],H,B.tones[1]);
   if(c.tier){
    const y=H+c.tier.height,far=wallLine(c.line,side,c.tier.back+BANK);
    B.wall(back[i],back[i+1],H,y,inward);B.flat(back[i],back[i+1],far[i+1],far[i],y,B.tones[1]);
    B.edge(back[i],y,back[i+1],y);if(i)B.edge(back[i],H,back[i],y);
    if(i===0)B.wall(back[0],far[0],H,y,{x:c.line[0].x-c.line[1].x,s:c.line[0].s-c.line[1].s});
    if(i===n-1)B.wall(back[n],far[n],H,y,{x:c.line[n].x-c.line[n-1].x,s:c.line[n].s-c.line[n-1].s});
   }
   if(ledge){
    const {bottom,top}=c.ledge,a=ledge[i],b=ledge[i+1];
    if(c.ledge.side===side&&c.line[i].deep[side]===CANYON.cliff.reach&&c.line[i+1].deep[side]===CANYON.cliff.reach)wells(B,p,q,a,b,top,inward);else B.flat(p,q,b,a,top,B.tones[1]);if(bottom>0)B.flat(p,q,b,a,bottom,B.tones[3]);
    // Where an end stands out from the ledge, their tops are one.
    const long=Math.hypot(b.x-a.x,b.s-a.s);let d=0;
    for(const {spur} of c.solids.filter(v=>v.spur?.k===i&&c.ledge.side===side).sort((v,w)=>v.spur.from-w.spur.from)){const v=mix(a,b,d/long),w=mix(a,b,spur.from/long);B.wall(v,w,bottom,top,inward);B.edge(v,top,w,top);d=spur.to;}
    B.wall(mix(a,b,d/long),b,bottom,top,inward);B.edge(mix(a,b,d/long),top,b,top);B.edge(a,bottom,b,bottom);
    for(const [k,v,w] of [[0,p,a],[n-1,q,b]])if(i===k){B.normal=[0,-1,0];B.quad(B.p(v,bottom),B.p(w,bottom),B.p(w,top),B.p(v,top),B.tones[2]);}
   }
  }
 }
 const cliffs=c.kind==='cliffs',floor=B.tones[0],band=floor.clone().multiplyScalar(.12);
 for(let i=0;i<n;i++){
  B.flat(c.left[i],c.left[i+1],c.right[i+1],c.right[i],0,floor);
  if(cliffs){const [l,m]=[1,-1].map(side=>ledgeLine(c.line,side));B.ink=CLIFFS.grid;grid(B,[l[i],l[i+1],m[i+1],m[i]]);B.ink=CLIFFS.line;continue;}
  // Dark bands across the bed, one to a bay.
  const length=Math.hypot(c.line[i+1].x-c.line[i].x,c.line[i+1].s-c.line[i].s);if(length<100)continue;
  for(let d=40;d<length-20;d+=CANYON.bayMeters){
   const at=(t,m)=>mix(mix(c.left[i],c.left[i+1],t),mix(c.right[i],c.right[i+1],t),m),t=d/length,e=(d+3.25)/length,j=(d+13)/length;
   if(c.kind!=='slabs')B.flat(at(t,0),at(e,0),at(e,1),at(t,1),.06,band);
   B.edge(at(j,0),.08,at(j,1),.08);
  }
 }
 for(const b of c.solids){if(b.spur){spur(B,b);continue;}if(b.ledge)continue;const from=[B.positions.length,B.lines.length];B.block(b);if(b.bridge)B.slabs.set(b,{from,to:[B.positions.length,B.lines.length]});}
 return B.object();
}
/** The panels of a chamber's round wall along one arc of it. */
function panels(B,c,arc,H,ends=true){
 const n=arc.length-1;
 for(let i=0;i<n;i++){
  const p=arc[i],q=arc[i+1],inward={x:c.x-p.x,s:c.s-p.s},out=v=>({x:c.x+(v.x-c.x)*(1+BANK/c.radius),s:c.s+(v.s-c.s)*(1+BANK/c.radius)});
  // Tall grooves between the panels, and a course of slots, as in the film's pit.
  const groove=c.kind==='pit'||c.kind==='wreck'?.13:0,a=mix(p,q,groove),b=mix(p,q,1-groove);
  B.round(a,b,0,H,c);
  if(groove){
   const deep=v=>({x:c.x+(v.x-c.x)*(1+1.6/c.radius),s:c.s+(v.s-c.s)*(1+1.6/c.radius)});
   for(const [v,w] of [[p,a],[b,q]]){B.wall(deep(v),deep(w),0,H,inward);B.flat(v,w,deep(w),deep(v),H,B.tones[1]);}
   B.wall(a,deep(a),0,H,{x:p.x-a.x,s:p.s-a.s});B.wall(b,deep(b),0,H,{x:q.x-b.x,s:q.s-b.s});B.edge(a,0,a,H);B.edge(b,0,b,H);
   const y=i%2?16:19;B.edge(a,y,b,y);B.edge(a,y+1.6,b,y+1.6);
  }
  B.flat(p,q,out(q),out(p),H,B.tones[1]);B.wall(out(p),out(q),0,H,{x:-inward.x,s:-inward.s});B.edge(p,H,q,H);B.edge(p,0,q,0);
  if(ends&&(i===0||i===n-1)){const v=i===0?p:q;B.edge(v,0,v,H);const w=out(v);B.wall(v,w,0,H,{x:-(v.s-c.s)*(i===0?1:-1),s:(v.x-c.x)*(i===0?1:-1)});}
 }
}
function chamberMesh(c){
 const start=c.rubble>0,B=new Builder(c,c.tint,start?{...PIT,light:openingLight(-Math.atan2(c.gates[0].ux,c.gates[0].us))}:null),H=c.height+16,[floor,,,dark]=B.tones,arcs=chamberArcs(c),ring=(r,k,n)=>{const a=k*2*Math.PI/n;return {x:c.x+Math.cos(a)*r,s:c.s+Math.sin(a)*r};};
 for(const arc of arcs){
  panels(B,c,arc,H);
 }
 // The floor: from the well (or the middle) out to the wall and across the gates.
 const N=72,rim=arcs.flat(),well=c.well,centre=c.well?null:{x:c.x,s:c.s};
 if(centre)B.normal=[0,1,0],rim.forEach((p,i)=>{const q=rim[(i+1)%rim.length];B.tri(B.p(centre,0),B.p(p,0),B.p(q,0),floor);});
 else{
  rim.forEach((p,i)=>{const q=rim[(i+1)%rim.length],inner=v=>{const l=Math.hypot(v.x-c.x,v.s-c.s);return {x:c.x+(v.x-c.x)*well.radius/l,s:c.s+(v.s-c.s)*well.radius/l};};
   // Chords bow inside the rim: enough points that the well stays round.
   const steps=Math.max(1,Math.round(Math.hypot(q.x-p.x,q.s-p.s)/14));for(let k=0;k<steps;k++){const v=mix(p,q,k/steps),w=mix(p,q,(k+1)/steps);B.flat(v,w,inner(w),inner(v),0,floor);}});
  for(let k=0;k<N;k++){
   const p=ring(well.radius,k,N),q=ring(well.radius,k+1,N),P=ring(well.radius+.75,k,N),Q=ring(well.radius+.75,k+1,N);
   B.round(p,q,-well.depth,well.collar,c);B.round(P,Q,0,well.collar,c,false);B.flat(p,q,Q,P,well.collar,B.tones[1]);
   B.edge(p,well.collar,q,well.collar);B.edge(P,well.collar,Q,well.collar);B.edge(P,0,Q,0);
   B.normal=[0,1,0];B.tri(B.p({x:c.x,s:c.s},-well.depth),B.p(p,-well.depth),B.p(q,-well.depth),dark);
  }
 }
 for(const b of c.solids)B.block(b);
 if(c.rubble)heap(B,c);
 return B.object();
}
// The heap in the well of the first chamber: broken blocks, largest underneath.
function heap(B,c){
 const r=seededRandom(Math.round(c.x*10)^Math.round(c.s*10)),turn=new T.Quaternion(),n=170;
 for(let i=0;i<n;i++){
  const a=r()*6.283,d=(c.well.radius-3)*Math.sqrt((i+.5)/n),size=1.1+2.4*r()*r()+(i%3?0:1.6),top=c.rubble-1.4-size*.5-(c.rubble+1)*(d/c.well.radius)**2;
  turn.setFromEuler(new T.Euler(r()*6.28,r()*6.28,r()*6.28));
  B.chunk({x:c.x+Math.cos(a)*d,s:c.s+Math.sin(a)*d},top-(i%3?0:1.5),[size*(.7+r()*.9),size*(.25+r()*.5),size*(.6+r()*.6)],turn,.45+.55*r());
 }
}
/** The first chamber's rubble as a mound on open ground, `height` m in the middle, about (0, 0): `yaw` as of the craft in it. */
export function moundMesh(height,radius,yaw=0){const B=new Builder({x:0,s:0},0,{...PIT,light:openingLight(yaw)});heap(B,{x:0,s:0,well:{radius},rubble:height});return B.object();}
/** The first chamber's round wall all the way round, and the low rim about its rubble, about (0, 0), standing on y = 0. */
export function roundWallMesh(radius,height,rim,yaw=0){
 const c={x:0,s:0,radius,kind:'pit'},B=new Builder(c,0,{...PIT,light:openingLight(yaw)}),N=Math.max(24,2*Math.round(radius*Math.PI/14)),ring=(r,n)=>Array.from({length:n+1},(_,k)=>{const a=k*2*Math.PI/n;return {x:Math.cos(a)*r,s:Math.sin(a)*r};});
 panels(B,c,ring(radius,N),height,false);
 const inner=ring(rim.radius,72),outer=ring(rim.radius+.75,72);
 for(let k=0;k<72;k++){
  const [p,q,P,Q]=[inner[k],inner[k+1],outer[k],outer[k+1]];
  B.round(p,q,0,rim.height,c);B.round(P,Q,0,rim.height,c,false);B.flat(p,q,Q,P,rim.height,B.tones[1]);B.edge(p,rim.height,q,rim.height);B.edge(P,rim.height,Q,rim.height);
 }
 return B.object();
}
/** Upright blocks ({points, y0, y1}) about a place. */
export function blocksMesh(blocks,origin,tint=0){const B=new Builder(origin,tint);for(const b of blocks)B.block(b);return B.object();}
/** Takes a bridge, or what was left of one, out of a canyon's mesh. */
export function hideSlab(root,b){
 const {slabs}=root.userData,at=slabs.get(b);if(!at)return;slabs.delete(b);
 if(Array.isArray(at)){for(const o of at){root.remove(o);o.geometry.dispose();}return;}
 root.children.slice(0,2).forEach((o,i)=>{const p=o.geometry.attributes.position;p.array.fill(0,at.from[i],at.to[i]);p.addUpdateRange(at.from[i],at.to[i]-at.from[i]);p.needsUpdate=true;});
}
/** Adds what is left of a bridge. */
export function addSlab(root,b,tint){
 const B=new Builder(root.userData.origin,tint);B.block(b);const parts=[...B.object().children];root.add(...parts);root.userData.slabs.set(b,parts);
}
/** A piece of a bridge by itself, about its own middle. */
export function looseSlab(points,half,tint){const B=new Builder({x:0,s:0},tint);B.block({points,y0:-half,y1:half});return B.object();}
export const pieceMesh=piece=>piece.type==='canyon'?canyonMesh(piece):chamberMesh(piece);
export function disposePiece(root){for(const o of root.children)if(o.geometry&&!o.geometry.userData.shared)o.geometry.dispose();}
