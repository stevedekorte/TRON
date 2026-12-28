// The high road (Clu's game): ramps up to the tops of the maze's walls, and flat bridges
// from wall to wall over the corridors between. Clu drives on the walls' tops; anything can
// pass under a bridge. From any of the ramps all of it can be reached: the reward near the
// front, and the wall over the MCP's gate.
// Placed features (maze-world.js), one to a piece, in the central labyrinth's own coordinates (m; x, s; y up).
import {createOutlineMaze} from './outline-maze.js';

const TOP=54;   // the maze walls' height (outline-maze.js)
const ramp=(x0,x1,s0,s1,up)=>Object.freeze({x0,x1,s0,s1,up,top:TOP}),bridge=(x0,x1,s0,s1)=>Object.freeze({x0,x1,s0,s1,top:TOP,depth:2});
/** `up`: the way it climbs (N is +s, E is +x). Each is 180 m long and ends at a wall's face. */
export const RAMPS=Object.freeze([
 ramp(353.6,369.6,-1231.2,-1051.2,'N'),    // straight ahead of Clu's start
 ramp(820.8,1000.8,-496,-480,'W'),         // in the east of the maze
 ramp(-1048,-1032,-432,-252,'S'),          // in the west
]);
/** 14 m wide; each goes a metre onto the walls at its ends. */
export const BRIDGES=Object.freeze([
 bridge(461,475,-925,-893),
 // Inwards, to the wall over the MCP's gate.
 bridge(423.5,443,-779,-765),bridge(183.5,217,-381,-367),bridge(78,118,-341,-327),bridge(19,33,-326.5,-308.5),
 // From the eastern ramp.
 bridge(561,575,-351,-323),bridge(511,525,-412,-383),bridge(572.5,606,-515,-501),bridge(589.5,618,-763,-749),
 // From the western ramp.
 bridge(-839,-824.5,-449,-435),bridge(-623,-609,-481,-450),bridge(-399,-385,-476.5,-450.5),bridge(-345,-331,-595.5,-541.5),bridge(-56.5,-29,-859,-845),
]);
export const RAMP=RAMPS[0],BRIDGE=BRIDGES[0];
/** What waits at the far end of the second wall's top. */
export const PRIZE=Object.freeze({kind:'rapidFire',x:578,s:-744,y:TOP});
/** The way to it for a tank: from the ramp's foot, up and along the walls' tops, 4 m from any edge. */
export const WAY=Object.freeze([[361.6,-1241],[361.6,-1046],[454,-962],[466,-920],[488,-768],[498,-764],[578,-744]].map(([x,s])=>Object.freeze({x,s})));
// The highest step a tank takes without climbing: also how far below a surface it still counts as on it.
export const STEP_METERS=2;

const inRect=(r,x,s,e=.05)=>x>=r.x0-e&&x<=r.x1+e&&s>=r.s0-e&&s<=r.s1+e;
const along={N:r=>['s',r.s0,1],S:r=>['s',r.s1,-1],E:r=>['x',r.x0,1],W:r=>['x',r.x1,-1]};
const lengthOf=r=>r.up==='N'||r.up==='S'?r.s1-r.s0:r.x1-r.x0;
/** A ramp's height over a point. */
export function rampHeight(r,x,s){const [axis,foot,way]=along[r.up](r);return r.top*Math.max(0,Math.min(1,way*((axis==='x'?x:s)-foot)/lengthOf(r)));}

const H=2000,SLICES=60,outline=(x0,x1,s0,s1)=>[[x0,s0],[x1,s0],[x1,s1],[x0,s1]].map(([x,s])=>[x+H,H-s]);
const solid=shapes=>createOutlineMaze({shapes,size:[2*H,2*H],metersPerPixel:1,gridSize:2});
const box=r=>[[-1,0,0,-r.x0],[1,0,0,r.x1],[0,0,-1,-r.s0],[0,0,1,r.s1]];
// What a tank on the ground runs into, and the plan sees: a ramp in slices, each as high as
// its lower end.
function slices(r){
 const [axis,foot,way]=along[r.up](r),l=lengthOf(r);
 return Array.from({length:SLICES},(_,i)=>{
  const a=foot+way*l*i/SLICES,b=foot+way*l*(i+1)/SLICES,lo=Math.min(a,b),hi=Math.max(a,b);
  return {hidden:true,height:Math.max(.1,r.top*i/SLICES),outline:axis==='x'?outline(lo,hi,r.s0,r.s1):outline(r.x0,r.x1,lo,hi)};
 });
}
// Exact solids for segments: planes [nx, ny, ns, d], solid where n·p <= d.
function rampPlanes(r){
 const [axis,foot,way]=along[r.up](r),slope=r.top/lengthOf(r),k=Math.hypot(1,slope),n=-slope*way/k;
 return [...box(r),[0,-1,0,1],[axis==='x'?n:0,1/k,axis==='s'?n:0,n*foot]];
}
/** One ramp, as a feature's source. */
function rampSource(r){
 const {insideWall,closestWallPoint,WALLS}=solid(slices(r));
 return {insideWall,closestWallPoint,WALLS:WALLS.map(w=>({...w,drivable:true})),...solidity(rampPlanes(r)),deckAt:(x,s)=>inRect(r,x,s)?rampHeight(r,x,s):null,STEP_METERS};
}
/** One bridge. It is overhead: it stops shots, sight, cameras and Recognizers, not tanks. */
function bridgeSource(r){
 return {WALLS:[],insideWall:()=>false,closestWallPoint:()=>({distance:Infinity}),
  OVERHEAD:solid([{hidden:true,height:r.top,outline:outline(r.x0,r.x1,r.s0,r.s1)}]).WALLS.map(w=>({...w,id:'bridge'})),
  ...solidity([...box(r),[0,1,0,r.top],[0,-1,0,-(r.top-r.depth)]]),deckAt:(x,s)=>inRect(r,x,s)?r.top:null,STEP_METERS};
}
function hit(planes,a,b,padding){
 let enter=0,leave=1;
 for(const [nx,ny,ns,d] of planes){
  const from=nx*a.x+ny*a.y+ns*a.s-d-padding,to=nx*b.x+ny*b.y+ns*b.s-d-padding;
  if(from>0&&to>0)return null;
  if(from>0)enter=Math.max(enter,from/(from-to));else if(to>0)leave=Math.min(leave,from/(from-to));
 }
 return enter<=leave?enter:null;
}
function solidity(planes){
 return {
  wallIntersection:(a,b,padding=0)=>hit(planes,a,b,padding),
  /** The outward normal {x, y, s} of the face a point lies on, or null. */
  faceNormal(p){
   const off=planes.map(([nx,ny,ns,d])=>nx*p.x+ny*p.y+ns*p.s-d);
   if(Math.max(...off)>.05)return null;
   const i=off.indexOf(Math.max(...off));if(off[i]<-.05)return null;
   return {x:planes[i][0],y:planes[i][1],s:planes[i][2]};
  },
 };
}
const PIECES=[...RAMPS.map((r,i)=>({id:i?`highRoad:ramp${i}`:'highRoad',source:rampSource(r)})),...BRIDGES.map((r,i)=>({id:`highRoad:bridge${i}`,source:bridgeSource(r)}))];
/** The pieces to place. The first, of kind 'highRoad', stands for them all: its frame is everyone's. */
export function highRoadFeatures(instances){
 const m=instances.find(m=>m.kind==='labyrinth');
 return m&&instances.length===1?PIECES.map((p,i)=>({id:p.id,kind:i?'highRoadPiece':'highRoad',source:i?p.source:{...p.source,PRIZE,WAY},x:m.x,s:m.s,angle:m.angle})):[];
}
