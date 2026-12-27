// The chamber under the MCP's tower, after the film (1:23:00, 1:24:46, 1:26:44): a ring of
// tall flat panels in graded blues round the beam, with a black groove up the middle of each
// bay. Programs stand bound to the wall, arms spread to two red holds: four to a bay (the
// fins' blocks hide one of them from most places), and 1.8 m tall, which sets the scale of
// the room. A thin red line runs down the wall to each one's head and on across the floor to
// the beam. Between the bays stand buttress fins: dark flanks, a pale sloping front edge that
// runs on up the wall as a thin line, and a block with a chevron groove and a red stripe.
// Everything is flat-coloured, as the film painted it.
//
// Metres in the tower's frame, at the game's size: +Y up, the gate towards +z, bearings
// turn about +Y from +z. The fins' blocks collide (src/levels/mcp-plinth-ground.js).
import * as T from 'three';
import {MCP_CHAMBER} from '../levels/mcp-plinth-ground.js';

const C=MCP_CHAMBER;
export const CHAMBER_LOOK=Object.freeze({
 wallHeight:100,           // m; it darkens towards the top, which is out of sight
 darkFrom:45,              // m
 // Panels across a bay, from one fin to the next: [width (of the bay), colour].
 panels:Object.freeze([
  [.1,0x101d44],[.14,0x26448a],[.11,0x34589f],[.12,0x4a72b4],
  [.05,0x04081c],
  [.13,0x4d76b6],[.12,0x3c62aa],[.12,0x2a4a92],[.11,0x15275a],
 ]),
 programs:Object.freeze([.13,.38,.62,.87]),   // of the bay: a red line down to each one's head
 redWidth:.09,programHeight:1.8,holdSpacing:1.7,holdHeight:1.42,holdSize:.13,
 finSlopeTop:18,finBlockHeight:4.5,finBlockDepth:1.6,finEdge:.4,
 lintel:30.8,              // above the gate the wall starts at the plinth's top
 stripsPerBay:2,stripInner:15,stripOuter:47.2,stripHeight:.16,
});
const L=CHAMBER_LOOK;

class Builder{
 constructor(){this.positions=[];this.colours=[];this.colour=new T.Color();}
 /** A quad a, b, c, d (anticlockwise seen from its front); colours per corner or one for all. */
 quad(a,b,c,d,colour,shades=[1,1,1,1]){
  this.colour.setHex(colour);
  const corners=[a,b,c,d];
  for(const i of [0,1,2,0,2,3]){
   this.positions.push(...corners[i]);
   const k=shades[i];this.colours.push(this.colour.r*k,this.colour.g*k,this.colour.b*k);
  }
 }
 mesh(name,material){
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(this.positions,3));
  g.setAttribute('color',new T.Float32BufferAttribute(this.colours,3));
  g.computeBoundingSphere();
  const m=new T.Mesh(g,material);m.name=name;return m;
 }
}
const polar=(theta,r,y)=>[Math.sin(theta)*r,y,Math.cos(theta)*r];

// Outside, the drum under the tower's body: dark, with thin lights, as in the film (1:27:18).
function collar(b){
 const R=C.radius+.3,parts=88,y0=13,y1=31.2;
 for(let i=0;i<parts;i++){
  const t0=i/parts*2*Math.PI,t1=(i+1)/parts*2*Math.PI,mid=(t0+t1)/2;
  if(Math.abs(Math.atan2(Math.sin(mid),Math.cos(mid)))<C.gateHalfAngle)continue;
  b.quad(polar(t0,R,y0),polar(t1,R,y0),polar(t1,R,y1),polar(t0,R,y1),0x080d22);
  if(i%2)b.quad(polar(mid-.004,R+.1,17),polar(mid+.004,R+.1,17),polar(mid+.004,R+.1,i%4===1?28:23),polar(mid-.004,R+.1,i%4===1?28:23),0xc8d4f4);
 }
}

/** The chamber's wall, fins and floor strips as one mesh, and the drum's foot outside as another. */
export function createMcpChamber(){
 const b=new Builder(),BAY=2*Math.PI/C.bays,R=C.radius;
 const inGate=theta=>Math.abs(Math.atan2(Math.sin(theta),Math.cos(theta)))<C.gateHalfAngle;
 // A vertical strip of wall between two bearings, facing the beam.
 const strip=(t0,t1,y0,y1,colour,r=R)=>{
  for(const [lo,hi,s0,s1] of [[y0,Math.min(y1,L.darkFrom),1,1],[Math.max(y0,L.darkFrom),y1,1,.04]])
   if(hi>lo)b.quad(polar(t1,r,lo),polar(t0,r,lo),polar(t0,r,hi),polar(t1,r,hi),colour,[s0,s0,s1,s1]);
 };
 // The same, cut away over the gate.
 const wall=(t0,t1,y0,y1,colour,r)=>{
  const cut=C.gateHalfAngle,wrap=t=>Math.atan2(Math.sin(t),Math.cos(t));
  const a=wrap((t0+t1)/2),half=(t1-t0)/2,lo=a-half,hi=a+half;
  if(hi<=-cut||lo>=cut)return strip(lo,hi,y0,y1,colour,r);
  if(lo<-cut)strip(lo,-cut,y0,y1,colour,r);
  if(hi>cut)strip(cut,hi,y0,y1,colour,r);
  strip(Math.max(lo,-cut),Math.min(hi,cut),Math.max(y0,L.lintel),y1,colour,r);
 };
 // A bound program, flat against the wall: robed, its arms spread to the holds. The red
 // outline is the same figure a little larger, just behind.
 const program=theta=>{
  const H=L.programHeight,reach=L.holdSpacing/2,Y=L.holdHeight;
  const at=(x,y,r)=>polar(theta+x/r,r,y);
  // Convex pieces as [x, y] quads, anticlockwise from inside: robe, chest, arms, head.
  const pieces=[
   [[-.32,0],[.32,0],[.14,.95],[-.14,.95]],[[-.14,.95],[.14,.95],[.23,1.45],[-.23,1.45]],
   [[.2,1.24],[reach,Y-.06],[reach,Y+.05],[.2,1.45]],[[-reach,Y-.06],[-.2,1.24],[-.2,1.45],[-reach,Y+.05]],
   [[-.1,1.45],[.1,1.45],[.12,H],[-.12,H]],
  ];
  const draw=(grow,colour,r)=>{for(const q of pieces){
   const cx=(q[0][0]+q[1][0]+q[2][0]+q[3][0])/4,cy=(q[0][1]+q[1][1]+q[2][1]+q[3][1])/4;
   // Seen from the beam, +x (increasing bearing) lies to the left.
   const [a,b1,c,d]=q.map(([x,y])=>at(-(x+Math.sign(x-cx)*grow),Math.max(0,y+Math.sign(y-cy)*grow),r));
   b.quad(a,b1,c,d,colour);
  }};
  draw(.05,0xd8303c,R-.1);draw(0,0xc9c4ea,R-.16);
  for(const side of [-1,1])for(const [size,colour,r] of [[L.holdSize*1.7,0xe03038,R-.2],[L.holdSize*.8,0x2a0a18,R-.24]]){
   const x=side*reach;
   b.quad(at(x,Y-size,r),at(x-size,Y,r),at(x,Y+size,r),at(x+size,Y,r),colour);
  }
 };
 const total=L.panels.reduce((sum,[w])=>sum+w,0);
 for(let i=0;i<C.bays;i++){
  const start=i*BAY;let at=0;
  for(const [w,colour] of L.panels){wall(start+at/total*BAY,start+(at+w)/total*BAY,0,L.wallHeight,colour);at+=w;}
  // The programs, and the red line above each.
  for(const f of L.programs){
   const theta=start+f*BAY,half=L.redWidth/2/R;
   wall(theta-half,theta+half,L.programHeight+.05,L.wallHeight,0xd8303c,R-.06);
   if(!inGate(theta-.03)&&!inGate(theta+.03))program(theta);
  }
 }
 // The fins, one between each two bays, clear of the gate.
 for(const theta of C.fins){
  const across=[Math.cos(theta),0,-Math.sin(theta)],h=C.finWidth/2;
  const p=(side,depth,y)=>{const q=polar(theta,R-depth,y);return [q[0]+across[0]*side,y,q[2]+across[2]*side];};
  // Corners below run the other way round (bearings increase to the left, seen from the beam).
  const face=(a,c,d,e,colour,s=[1,1,1,1])=>b.quad(e,d,c,a,colour,[...s].reverse());
  const D=C.finDepth,B=D-L.finBlockDepth,top=L.finSlopeTop,low=L.finBlockHeight;
  for(const s of [-1,1]){
   const flank=(a,c,d,e,colour,shades)=>s>0?face(p(h,...a),p(h,...c),p(h,...d),p(h,...e),colour,shades):face(p(-h,...e),p(-h,...d),p(-h,...c),p(-h,...a),colour,shades);
   flank([D,0],[0,0],[0,low],[D,low],s>0?0x060b20:0x1c2f60);
   flank([D,low],[0,low],[0,top],[B,low+.35],s>0?0x070d26:0x1a2c5c);
  }
  // Front of the block with its chevron groove and red stripe, its top, and the pale slope.
  face(p(-h,D,0),p(h,D,0),p(h,D,low),p(-h,D,low),0x6f94c0);
  const groove=(x0,y0,x1,y1)=>face(p(x0,D+.03,y0-.09),p(x1,D+.03,y1-.09),p(x1,D+.03,y1+.09),p(x0,D+.03,y0+.09),0x28406e);
  groove(-h,1.7,0,2.35);groove(0,2.35,h*.55,2.35);
  face(p(h*.5,D+.03,2.3),p(h*.66,D+.03,2.3),p(h*.66,D+.03,low),p(h*.5,D+.03,low),0x28406e);
  face(p(-h,D+.03,.95),p(h,D+.03,.95),p(h,D+.03,1.1),p(-h,D+.03,1.1),0xd02c38);
  face(p(-h,D,low),p(h,D,low),p(h,B,low+.35),p(-h,B,low+.35),0x5c80b0);
  face(p(-h,B,low+.35),p(h,B,low+.35),p(h,0,top),p(-h,0,top),0x7ea2cc,[1,1,.7,.7]);
  const e=L.finEdge;
  face(p(-e,.1,top),p(e,.1,top),p(e,.1,L.darkFrom),p(-e,.1,L.darkFrom),0x6a90c4);
  face(p(-e,.1,L.darkFrom),p(e,.1,L.darkFrom),p(e,.1,L.wallHeight),p(-e,.1,L.wallHeight),0x6a90c4,[1,1,.04,.04]);
 }
 // The floor: low slate ridges, and each program's red line running on to the beam.
 const strips=C.bays*L.stripsPerBay;
 for(let i=0;i<strips;i++){
  const theta=i/strips*2*Math.PI,along=[Math.cos(theta),0,-Math.sin(theta)];
  const q=(r,side,y)=>{const c=polar(theta,r,y);return [c[0]+along[0]*side,y,c[2]+along[2]*side];};
  const r0=L.stripInner,r1=L.stripOuter,y=L.stripHeight,c=i%2?.8:1.25,a=c*r0/r1;
  b.quad(q(r1,-c,y),q(r1,c,y),q(r0,a,y),q(r0,-a,y),i%2?0x20305a:0x3a5080);
  b.quad(q(r1,-c,0),q(r1,c,0),q(r1,c,y),q(r1,-c,y),0x162448);
  b.quad(q(r1,c,0),q(r0,a,0),q(r0,a,y),q(r1,c,y),0x162448);
  b.quad(q(r0,-a,0),q(r1,-c,0),q(r1,-c,y),q(r0,-a,y),0x162448);
 }
 for(let i=0;i<C.bays;i++)for(const f of L.programs){
  const theta=(i+f)*BAY,m=[Math.cos(theta),0,-Math.sin(theta)],end=inGate(theta)?R*Math.cos(C.gateHalfAngle):R-.3;
  const o=(r,side)=>{const g=polar(theta,r,.1);return [g[0]+m[0]*side,.1,g[2]+m[2]*side];};
  b.quad(o(end,-.06),o(end,.06),o(L.stripInner,.05),o(L.stripInner,-.05),0xc02a34);
 }
 // The dark floor under the beam and out to the ridges (the model's dial was there).
 for(let i=0;i<48;i++){const t0=i/48*2*Math.PI,t1=(i+1)/48*2*Math.PI;b.quad([0,.05,0],[0,.05,0],polar(t0,27,.05),polar(t1,27,.05),0x04060f);}
 // The ring at the wall's foot (open at the gate), and the dark far above.
 const from=C.gateHalfAngle,to=2*Math.PI-from,parts=88;
 for(let i=0;i<parts;i++){
  const t0=from+(to-from)*i/parts,t1=from+(to-from)*(i+1)/parts;
  b.quad(polar(t0,L.stripOuter+.6,.12),polar(t1,L.stripOuter+.6,.12),polar(t1,L.stripOuter+1.1,.12),polar(t0,L.stripOuter+1.1,.12).slice(),0x3a5080);
 }
 for(let i=0;i<32;i++){const t0=i/32*2*Math.PI,t1=(i+1)/32*2*Math.PI;b.quad(polar(t1,R,L.wallHeight),polar(t0,R,L.wallHeight),[0,L.wallHeight,0],[0,L.wallHeight,0],0x01020a);}
 const material=new T.MeshBasicMaterial({vertexColors:true}),drum=new Builder(),group=new T.Group();collar(drum);
 group.add(b.mesh('MCP chamber',material),drum.mesh('MCP drum foot',material));
 return group;
}

// The beam in the chamber: an hourglass with its waist in the shield, then a column. Broad
// stripes of cream and red melt into each other and its outline is soft, as in the film.
// `beamBlue` turns it blue as Clu takes the data; `beamPale`, lilac-white once the MCP falls.
export function createChamberBeam({beamBlue,beamPale},waist){
 const flare=21,radius=14,top=132;
 const points=[[radius+1.3,.12],[.05,waist],[radius,flare],[radius,top]].map(([x,y])=>new T.Vector2(x,y));
 // The cones and the column each get their own rings, so their slopes don't blur together.
 const group=new T.Group();group.name='MCP chamber beam';
 const material=new T.ShaderMaterial({uniforms:{beamBlue,beamPale},transparent:true,toneMapped:false,
  vertexShader:`varying vec3 vPlace,vN,vEye;
   void main(){vPlace=position;vec4 p=modelViewMatrix*vec4(position,1.);vEye=-p.xyz;vN=normalMatrix*normal;gl_Position=projectionMatrix*p;}`,
  fragmentShader:`uniform float beamBlue,beamPale;varying vec3 vPlace,vN,vEye;
   void main(){
    float turn=atan(vPlace.x,vPlace.z);
    // Stripes of uneven width: sixteen flutes, slowly warped round the beam.
    float stripe=.5+.5*sin(turn*8.+1.1*sin(turn*3.)+.5*sin(turn*5.+1.));
    stripe=smoothstep(.12,.88,stripe);
    float bright=mix(.36,1.,stripe);
    vec3 warm=mix(vec3(.78,.055,.05),vec3(.86,.55,.3),stripe);
    vec3 blue=mix(vec3(.05,.12,.55),vec3(.3,.6,.95),stripe);
    vec3 pale=mix(vec3(.2,.16,.26),vec3(.78,.72,.82),stripe);
    vec3 colour=mix(mix(warm,blue,beamBlue),pale,beamPale);
    float facing=abs(dot(normalize(vN),normalize(vEye)));
    float alpha=smoothstep(0.,.3,facing);
    // The column fades out high above.
    alpha*=1.-smoothstep(70.,130.,vPlace.y)*.6;
    gl_FragColor=vec4(colour*mix(1.,bright,.15),alpha*.97);
    #include <colorspace_fragment>
   }`});
 for(let i=0;i<3;i++){
  const steps=8,part=Array.from({length:steps+1},(_,k)=>points[i].clone().lerp(points[i+1],k/steps));
  const m=new T.Mesh(new T.LatheGeometry(part,96),material);m.renderOrder=2;group.add(m);
 }
 return group;
}
