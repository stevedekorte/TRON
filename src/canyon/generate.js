// An endless, branching canyon (a trial: endless-canyon.html). Pure data, no rendering.
//
// The plan is a lattice of chambers, one to a cell, each moved off its cell's centre, with
// canyons between neighbours. Everything about a piece comes from the seed and its place in
// the lattice, so any piece can be made alone, in any order, and is always the same: only
// what is near needs to exist, and nothing needs saving.
//
//   chamber (i, j)          a round space with a gate for each canyon that meets it
//   canyon (i, j, 'E'|'N')  from chamber (i, j) to the one east or north of it
//
// The sections are the film's (1982, 0:54–0:58), as measured in assets/source/models/
// recognizer-canyon/NOTES.md: the 48 m wide straight with its ledges and 64 m bays, the
// panelled passage, the slab plain and the round pit. The rest is made to go with them.
// Meters; x, s (forward, -z) and y up, as in the game; the floor is y = 0.
import {seededRandom} from '../game/random.js';

export const CANYON=Object.freeze({
 cell:1000,jitter:.15,              // between chambers, on average; how far each is moved, in cells
 warp:Object.freeze({cells:5,reach:.6}), // and how far whole districts are pulled aside, so that the lattice bends
 extraLink:.42,                     // chance of a second canyon out of a chamber, beside the one it always has: loops and forks
 gateWidth:52,radius:[86,122],      // of the chambers
 bayMeters:64,crest:44,
 ledge:Object.freeze({reach:1.2,bottom:8.25,top:15}),
 // Of the canyons with bridges: the walls' lower part stands forward, as where Flynn crashes (1:00:31), wide enough
 // for tanks to drive on and turn round. `gate`: where it begins, at the canyon's ends.
 shelf:Object.freeze({reach:14,gate:2,top:[25,29],low:15}),
 // As where the light cycles get away and one tank pushes another over (0:46:14–0:46:50): a broad ledge with a row of
 // wells, angular ends standing out from it over a gridded floor, a sheer wall behind; across, a narrow road or none.
 cliff:Object.freeze({reach:30,across:[2,14],top:[24,28],grid:4,lane:6.5,      // `lane`: where tanks drive, from the edge, m
  wells:Object.freeze({width:3.4,length:14,pitch:8,depth:6,back:3,row:9,gap:3,margin:16}),   // `back`: from the wall; `row` of them, then a gap, in pitches
  spur:Object.freeze({every:170,base:29,tip:12,out:[19,24],margin:42})}),         // half its width at the ledge and at its end
 bridge:Object.freeze({depth:2,length:[9,15],every:115}),   // flat slabs, flush with the ledges they join; about how far apart, m
 maxSlope:.5,                       // of a canyon's sideways drift: sharp corners, but none that can't be flown
 driftRatio:.2,                     // its drift, at most, as a part of the distance to the nearer chamber
});
// The craft these have to fit (the film's Recognizer), m.
export const CRAFT=Object.freeze({halfWidth:9.2,halfDepth:1.7,halfHeight:7.5});
export const CANYON_KINDS=Object.freeze(['straight','zigzag','squeeze','slabs','columns','bridges','passage','cliffs']);
export const CHAMBER_KINDS=Object.freeze(['pit','monolith','court','wreck']);

const mod=(a,n)=>((a%n)+n)%n;
/** A random stream for one thing at one place. */
function stream(seed,i,j,salt){
 let h=(seed^0x9e3779b9)>>>0;
 for(const v of [i,j,salt]){h=Math.imul(h^(v|0),0x85ebca6b)>>>0;h=(h^(h>>>13))>>>0;h=Math.imul(h,0xc2b2ae35)>>>0;h=(h^(h>>>16))>>>0;}
 const random=seededRandom(h);random();return random;
}
const lerp=(a,b,t)=>a+(b-a)*t;
/** Slow changes over the land, 0–1: how grand and what tint a place is. */
export const region=(seed,x,s,salt=0)=>noise(seed,x/4200,s/4200,salt);
function noise(seed,u,v,salt){
 const i=Math.floor(u),j=Math.floor(v),f=u-i,g=v-j,at=(a,b)=>stream(seed,i+a,j+b,900+salt)();
 const ease=t=>t*t*(3-2*t);
 return lerp(lerp(at(0,0),at(1,0),ease(f)),lerp(at(0,1),at(1,1),ease(f)),ease(g));
}

/** Which canyons leave a chamber eastwards and northwards. One always does, so none is cut off. */
export function linksFrom(seed,i,j){
 const r=stream(seed,i,j,1),east=r()<.5,extra=r()<CANYON.extraLink;
 return {E:east||extra,N:!east||extra};
}
function centre(seed,i,j){
 const r=stream(seed,i,j,2),J=CANYON.jitter,W=CANYON.warp,at=salt=>(noise(seed,i/W.cells,j/W.cells,salt)-.5)*W.reach;
 return {x:(i+(r()*2-1)*J+at(20))*CANYON.cell,s:(j+(r()*2-1)*J+at(21))*CANYON.cell};
}
export const NEIGHBOURS=Object.freeze([[1,0,'E',true],[0,1,'N',true],[-1,0,'E',false],[0,-1,'N',false]]);
/** The canyons that meet at a chamber: [{id, i, j, dir, forward, to:[i, j]}]. */
export function canyonsAt(seed,i,j){
 return NEIGHBOURS.flatMap(([di,dj,dir,forward])=>{
  const a=forward?[i,j]:[i+di,j+dj];
  return linksFrom(seed,...a)[dir]?[{id:`${dir}:${a[0]},${a[1]}`,i:a[0],j:a[1],dir,forward,to:[i+di,j+dj]}]:[];
 });
}

/** A chamber: {id, x, s, radius, kind, height, rubble (how high its well is heaped, m), gates:[{id, angle, x, s, ux, us}], solids, tint}. */
export function chamber(seed,i,j){
 const c=centre(seed,i,j),r=stream(seed,i,j,3),radius=lerp(...CANYON.radius,r()),meet=canyonsAt(seed,i,j);
 // A dead end is worth reaching; the start is open.
 const start=i===0&&j===0,kind=start?'pit':meet.length===1?'wreck':CHAMBER_KINDS[Math.floor(r()*3)];
 const gates=meet.map(m=>{
  const o=centre(seed,...m.to),dx=o.x-c.x,ds=o.s-c.s,d=Math.hypot(dx,ds),ux=dx/d,us=ds/d,reach=Math.sqrt(radius**2-(CANYON.gateWidth/2)**2);
  return {id:m.id,angle:Math.atan2(us,ux),ux,us,x:c.x+ux*reach,s:c.s+us*reach};
 }).sort((a,b)=>a.angle-b.angle);
 const solids=[],turn=r()*Math.PI;
 if(kind==='monolith')solids.push(block(c.x,c.s,11+r()*4,11+r()*4,turn,0,60+r()*40));
 if(kind==='court')for(let k=0;k<5;k++){const a=turn+k*1.2566,d=radius*(.45+.2*r());solids.push(block(c.x+Math.cos(a)*d,c.s+Math.sin(a)*d,7+r()*8,5+r()*5,a+r(),0,2+r()*6));}
 return {id:`C:${i},${j}`,type:'chamber',i,j,...c,radius,kind,turn,height:CANYON.crest+Math.round(region(seed,c.x,c.s)*28),well:kind==='pit'?{radius:28,depth:14,collar:8.2}:null,rubble:start?5:0,gates,solids,tint:region(seed,c.x,c.s,1)};
}
/** An upright block: its plan as a quad, and its bottom and top. */
function block(x,s,halfX,halfS,angle,y0,y1){
 const c=Math.cos(angle),n=Math.sin(angle);
 return {points:[[-1,-1],[1,-1],[1,1],[-1,1]].map(([a,b])=>({x:x+c*a*halfX-n*b*halfS,s:s+n*a*halfX+c*b*halfS})),y0,y1};
}

// How each kind of canyon runs: [how far along (0–1), sideways (-1–1 of what is allowed), width].
const COURSES={
 straight:()=>[],
 passage:r=>[[.5,(r()*2-1)*.6,56]],
 zigzag:r=>{const side=r()<.5?-1:1;return [.16,.33,.5,.67,.84].map((t,i)=>[t,side*(i%2?-1:1)*(.65+.35*r()),46+r()*8]);},
 squeeze:r=>{const side=(r()*2-1)*.7;return [[.16,0,58],[.3,side,29+r()*4],[.68,side*.4,29+r()*4],[.82,0,64]];},
 slabs:()=>[[.2,0,60],[.3,0,126],[.7,0,126],[.8,0,60]],
 columns:r=>[[.2,0,60],[.28,(r()*2-1)*.2,108],[.72,(r()*2-1)*.2,108],[.8,0,60]],
 cliffs:r=>{const side=r()<.5?-1:1;return [[.15,0,84],[.38,side*(.4+.4*r()),84],[.64,-side*(.3+.5*r()),84],[.85,0,84]];},
 bridges:r=>[[.3,(r()*2-1),50+r()*10],[.7,(r()*2-1),50+r()*10]],
};
// Canyons that meet at a chamber are of different kinds; blocks of the lattice shuffle them.
function canyonKind(seed,i,j,dir){
 const order=[...CANYON_KINDS],r=stream(seed,Math.floor(i/5),Math.floor(j/5),4);
 for(let k=order.length-1;k>0;k--){const n=Math.floor(r()*(k+1));[order[k],order[n]]=[order[n],order[k]];}
 return order[mod(2*i+3*j+(dir==='N'?2:0),order.length)];
}
/**
 * A canyon: {id, kind, line:[{x, s, width}], left, right (its walls' plans), height, tier, ledge,
 * bays, solids, from, to}. `line` is its middle, from the first chamber's gate to the second's.
 */
export function canyon(seed,i,j,dir){
 const id=`${dir}:${i},${j}`,to=dir==='E'?[i+1,j]:[i,j+1],a=chamber(seed,i,j).gates.find(g=>g.id===id),b=chamber(seed,...to).gates.find(g=>g.id===id);
 if(!a||!b)return null;
 const r=stream(seed,i,j,dir==='E'?5:6),kind=canyonKind(seed,i,j,dir),{ux,us}=a,length=Math.hypot(b.x-a.x,b.s-a.s);
 // Sideways, no farther than leaves room for the neighbouring canyons, nor steeper than can be flown.
 const points=[{d:0,o:0,width:CANYON.gateWidth},{d:70,o:0,width:CANYON.gateWidth}];
 for(const [t,side,width] of COURSES[kind](r)){
  const d=70+t*(length-140),limit=CANYON.driftRatio*Math.min(d,length-d),last=points.at(-1),reach=CANYON.maxSlope*Math.max(0,d-last.d),back=CANYON.maxSlope*Math.max(0,length-70-d);
  points.push({d,o:Math.max(last.o-reach,-back,Math.min(last.o+reach,back,side*limit)),width});
 }
 points.push({d:length-70,o:0,width:CANYON.gateWidth},{d:length,o:0,width:CANYON.gateWidth});
 const line=points.map(({d,o,width})=>({x:a.x+ux*d-us*o,s:a.s+us*d+ux*o,width}));
 const middle={x:(a.x+b.x)/2,s:(a.s+b.s)/2},grand=region(seed,middle.x,middle.s),solids=[];
 const ledge=kind==='passage'?{reach:1.2,bottom:8,top:20.4}:kind==='bridges'?{reach:CANYON.shelf.reach,bottom:0,top:r()<.7?Math.round(lerp(...CANYON.shelf.top,r())):CANYON.shelf.low,road:true}:kind==='cliffs'?{bottom:0,top:Math.round(lerp(...CANYON.cliff.top,r())),road:true,side:r()<.5?1:-1,across:CANYON.cliff.across[r()<.5?0:1]}:['slabs','columns'].includes(kind)?null:CANYON.ledge;
 // `inner`: the width between the ledges; `deep`: how far each ledge reaches back from there to the wall (left 1, right -1).
 // A road is let into the banks, so that the way between stays as wide.
 line.forEach((p,i)=>{
  const {gate,reach}=CANYON.shelf,from=kind==='cliffs'?2:1,at=!ledge?.road?ledge?.reach??0:i<from||i>=line.length-from?gate:null,side=s=>at??(ledge.side?ledge.side===s?CANYON.cliff.reach:ledge.across:reach);
  p.inner=p.width-2*(ledge?.road?gate:ledge?.reach??0);p.deep={1:side(1),[-1]:side(-1)};
 });
 // A point at a distance along the straight run between two points of the line, `side` metres to the left.
 const place=(k,t,side)=>{const p=line[k],q=line[k+1],l=Math.hypot(q.x-p.x,q.s-p.s),x=(q.x-p.x)/l,s=(q.s-p.s)/l;return {x:lerp(p.x,q.x,t)-s*side,s:lerp(p.s,q.s,t)+x*side,angle:Math.atan2(s,x),length:l,width:lerp(p.width,q.width,t)};};
 if(kind==='slabs')for(let n=0;n<13;n++){const p=place(3,(n+.5)/13,(r()*2-1)*42);solids.push(block(p.x,p.s,8+r()*12,5+r()*13,p.angle,0,1+r()*8.4));}
 if(kind==='columns'){
  const rows=Math.max(3,Math.round(place(3,0,0).length/85));
  // The middle is left clear.
  for(let n=0;n<rows;n++){const half=4+r()*3.5,out=27+half+r()*8,top=CANYON.crest+r()*26;for(const side of [-1,1]){const p=place(3,(n+.5)/rows,side*out);solids.push(block(p.x,p.s,half,half,p.angle,0,top));}}
 }
 // Bridges join the ledges across the canyon: each end on a ledge's face, the tops level.
 const bridges=kind==='bridges'?Math.max(2,Math.round((length-200)/CANYON.bridge.every)):kind==='passage'&&r()<.5?1:0;
 if(bridges){
  const sides=[1,-1].map(side=>ledgeLine(line,side)),along=points.map(p=>p.d),span=(length-200)/bridges;
  for(let n=0;n<bridges;n++){
   const long=lerp(...CANYON.bridge.length,r());let d=100+span*(n+.25+.5*r());
   // Clear of the corners, so that each lies on one straight run.
   for(const c of along)if(Math.abs(d-c)<long/2+6)d=c+(d<c&&c-long/2-6>100?-1:1)*(long/2+6);
   const k=along.findIndex((c,i)=>d>=c&&d<along[i+1]);if(k<0)continue;
   const run=along[k+1]-along[k],at=(side,e)=>{const [p,q]=[sides[side][k],sides[side][k+1]],t=(d+e*long/2-along[k])/run;return {x:lerp(p.x,q.x,t),s:lerp(p.s,q.s,t)};};
   solids.push({points:[at(0,-1),at(0,1),at(1,1),at(1,-1)],y0:ledge.top-CANYON.bridge.depth,y1:ledge.top,bridge:true,...ledge.road?{room:[d-along[k],along[k+1]-d]}:{}});   // `room`: how far the ledges run straight on, each way
  }
 }
 if(kind==='cliffs'){
  // The ends that stand out from the broad ledge: [{points, k, from, to: along the ledge's edge there, m, tip}].
  const C=CANYON.cliff.spur,edge=ledgeLine(line,ledge.side);
  for(let k=2;k<line.length-3;k++){
   const p=edge[k],q=edge[k+1],l=Math.hypot(q.x-p.x,q.s-p.s),u={x:(q.x-p.x)/l,s:(q.s-p.s)/l},n={x:u.s*ledge.side,s:-u.x*ledge.side},count=Math.floor((l-2*C.margin)/C.every+.5);
   for(let i=0;i<count;i++){
    const room=(l-2*C.margin)/count,d=C.margin+room*(i+.5)+(r()-.5)*Math.max(0,room-2*C.base),out=lerp(...C.out,r()),skew=(r()-.5)*14,at=(a,b)=>({x:p.x+u.x*a+n.x*b,s:p.s+u.s*a+n.s*b});
    solids.push({points:[at(d-C.base,0),at(d+C.base,0),at(d+C.tip+skew,out),at(d-C.tip+skew,out)],y0:0,y1:ledge.top,ledge:true,spur:{k,from:d-C.base,to:d+C.base,lane:at(d,-CANYON.cliff.lane),tip:at(d+skew*.7,out-7),along:u,room:[d-12,l-d-12]}});
   }
  }
 }
 if(ledge?.road)for(const side of [1,-1]){const wall=wallLine(line,side),edge=ledgeLine(line,side);for(let k=0;k<line.length-1;k++)solids.push({points:[wall[k],wall[k+1],edge[k+1],edge[k]],y0:0,y1:ledge.top,ledge:true});}
 return {id,type:'canyon',kind,i,j,dir,to,line,left:wallLine(line,1),right:wallLine(line,-1),
  height:CANYON.crest+(kind==='cliffs'?14:0)+(kind==='passage'?0:Math.round(grand*10)),
  // A second wall, set back above the crest.
  tier:grand>.35&&kind!=='slabs'?{back:5+r()*10,height:14+grand*34}:null,
  ledge,
  bays:kind==='cliffs'?{pitch:26,width:.9,depth:.9}:kind==='passage'?{pitch:32,width:16,depth:1.5}:r()<.3?{pitch:64,width:8,depth:3.2}:{pitch:64,width:2.7,depth:1.3},
  solids,tint:region(seed,middle.x,middle.s,1)};
}
/** The line moved half its width (plus `extra`) to one side, its corners mitred. */
export function offsetLine(line,side,extra=0){
 const dir=(p,q)=>{const l=Math.hypot(q.x-p.x,q.s-p.s);return {x:(q.x-p.x)/l,s:(q.s-p.s)/l};};
 return line.map((p,i)=>{
  const a=dir(line[Math.max(0,i-1)],line[Math.max(1,i)]),b=dir(line[Math.min(line.length-2,i)],line[Math.min(line.length-1,i+1)]);
  const nx=-(a.s+b.s),ns=a.x+b.x,l=Math.hypot(nx,ns),cos=l/2,m=(p.width/2+extra)*side/cos;
  return {x:p.x+nx/l*m,s:p.s+ns/l*m};
 });
}

/** The wall on one side of a canyon's line, or `extra` behind it. */
export const wallLine=(line,side,extra=0)=>offsetLine(line.map(p=>({...p,width:p.inner+2*p.deep[side]})),side,extra);
/** The ledges' edge on one side of a canyon's line (the wall itself where there is none). */
export const ledgeLine=(line,side)=>offsetLine(line.map(p=>({...p,width:p.inner})),side);

/** A chamber's wall as arcs between its gates: [[{x, s}, …], …]. */
export function chamberArcs(c,step=Math.PI/24){
 const half=Math.asin(CANYON.gateWidth/2/c.radius),arcs=[];
 c.gates.forEach((g,k)=>{
  const next=c.gates[(k+1)%c.gates.length],from=g.angle+half;let to=next.angle-half;while(to<=from)to+=2*Math.PI;
  const n=Math.max(1,Math.round((to-from)/step));
  arcs.push(Array.from({length:n+1},(_,m)=>{const a=from+(to-from)*m/n;return {x:c.x+Math.cos(a)*c.radius,s:c.s+Math.sin(a)*c.radius};}));
 });
 return arcs;
}

const run=(faces,points,y0,y1,closed=false,bridge=false,solid=null)=>points.forEach((p,i)=>{const q=points[i+1]??(closed?points[0]:null);if(q)faces.push({ax:p.x,as:p.s,bx:q.x,bs:q.s,y0,y1,bridge,solid});});
/** The upright faces of blocks and bridges. */
export function solidFaces(solids){const faces=[];for(const b of solids)run(faces,b.points,b.y0,b.y1,true,b.bridge,b);return faces;}
/** What a piece is solid with: upright faces [{ax, as, bx, bs, y0, y1, bridge, solid: the block, bridge or road it is of}]. */
export function facesOf(piece){
 const faces=solidFaces(piece.solids);
 if(piece.type==='canyon'){
  // Over a road the canyon is open to the wall behind it.
  for(const side of [1,-1])run(faces,piece.ledge?.road?wallLine(piece.line,side):ledgeLine(piece.line,side),-50,1e4);
 }else{
  for(const arc of chamberArcs(piece))run(faces,arc,-50,1e4);
  if(piece.well)run(faces,Array.from({length:24},(_,k)=>({x:piece.x+Math.cos(k*Math.PI/12)*piece.well.radius,s:piece.s+Math.sin(k*Math.PI/12)*piece.well.radius})),0,piece.well.collar,true);
 }
 return faces;
}
/** The pieces within `range` of a point: their ids and makers. */
export function piecesNear(seed,x,s,range){
 const out=[],C=CANYON.cell,i0=Math.floor((x-range)/C)-2,i1=Math.ceil((x+range)/C)+1,j0=Math.floor((s-range)/C)-2,j1=Math.ceil((s+range)/C)+1;
 const near=(a,b)=>{const dx=b.x-a.x,ds=b.s-a.s,l=dx*dx+ds*ds,t=l?Math.max(0,Math.min(1,((x-a.x)*dx+(s-a.s)*ds)/l)):0;return Math.hypot(a.x+dx*t-x,a.s+ds*t-s)<range;};
 for(let i=i0;i<=i1;i++)for(let j=j0;j<=j1;j++){
  const c=centre(seed,i,j);
  if(near(c,c))out.push({id:`C:${i},${j}`,make:()=>chamber(seed,i,j)});
  const links=linksFrom(seed,i,j);
  for(const [dir,di,dj] of [['E',1,0],['N',0,1]])if(links[dir]&&near(c,centre(seed,i+di,j+dj)))out.push({id:`${dir}:${i},${j}`,make:()=>canyon(seed,i,j,dir)});
 }
 return out;
}
