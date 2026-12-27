// The high road (Clu's game, a trial): a ramp ahead of Clu's start up to the top of the
// maze's front wall, and a flat bridge from there over the corridor behind to the next wall.
// Clu drives on the walls' tops; anything can pass under the bridge.
// A placed feature (maze-world.js) in the central labyrinth's own coordinates (m; x, s; y up).
import {createOutlineMaze} from './outline-maze.js';

const TOP=54;   // the maze walls' height (outline-maze.js)
export const RAMP=Object.freeze({x0:353.6,x1:369.6,s0:-1231.2,s1:-1051.2,top:TOP});       // ends at the wall's face
export const BRIDGE=Object.freeze({x0:461,x1:475,s0:-925,s1:-893,top:TOP,depth:2});       // spans s -924 to -894
/** What waits at the far end of the second wall's top. */
export const PRIZE=Object.freeze({kind:'rapidFire',x:578,s:-744,y:TOP});
/** The way to it for a tank: from the ramp's foot, up and along the walls' tops, 4 m from any edge. */
export const WAY=Object.freeze([[361.6,-1241],[361.6,-1046],[454,-962],[466,-920],[488,-768],[498,-764],[578,-744]].map(([x,s])=>Object.freeze({x,s})));
// The highest step a tank takes without climbing: also how far below a surface it still counts as on it.
export const STEP_METERS=2;

const inRect=(r,x,s,e=.05)=>x>=r.x0-e&&x<=r.x1+e&&s>=r.s0-e&&s<=r.s1+e;
const rampHeight=s=>RAMP.top*Math.max(0,Math.min(1,(s-RAMP.s0)/(RAMP.s1-RAMP.s0)));
/** The surfaces over a point: their heights (none, or one). */
export const deckAt=(x,s)=>inRect(RAMP,x,s)?rampHeight(s):inRect(BRIDGE,x,s)?BRIDGE.top:null;

// What a tank on the ground runs into, and the plan sees: the ramp in slices, each as high as
// its lower end. The bridge is overhead: it stops shots, sight, cameras and Recognizers, not tanks.
const H=2000,SLICES=60,outline=(x0,x1,s0,s1)=>[[x0,s0],[x1,s0],[x1,s1],[x0,s1]].map(([x,s])=>[x+H,H-s]);
const slice=i=>RAMP.s0+(RAMP.s1-RAMP.s0)*i/SLICES;
const solid=shapes=>createOutlineMaze({shapes,size:[2*H,2*H],metersPerPixel:1,gridSize:2});
const ramp=solid(Array.from({length:SLICES},(_,i)=>({hidden:true,height:Math.max(.1,rampHeight(slice(i))),outline:outline(RAMP.x0,RAMP.x1,slice(i),slice(i+1))})));
export const {insideWall,closestWallPoint}=ramp;
export const WALLS=ramp.WALLS.map(w=>({...w,drivable:true}));
export const OVERHEAD=solid([{hidden:true,height:TOP,outline:outline(BRIDGE.x0,BRIDGE.x1,BRIDGE.s0,BRIDGE.s1)}]).WALLS.map(w=>({...w,id:'bridge'}));

// Exact solids for segments: planes [nx, ny, ns, d], solid where n·p <= d.
const box=r=>[[-1,0,0,-r.x0],[1,0,0,r.x1],[0,0,-1,-r.s0],[0,0,1,r.s1]];
const slope=RAMP.top/(RAMP.s1-RAMP.s0),k=Math.hypot(1,slope);
const SOLIDS=[
 [...box(RAMP),[0,-1,0,1],[0,1/k,-slope/k,-slope*RAMP.s0/k]],
 [...box(BRIDGE),[0,1,0,BRIDGE.top],[0,-1,0,-(BRIDGE.top-BRIDGE.depth)]],
];
function hit(planes,a,b,padding){
 let enter=0,leave=1;
 for(const [nx,ny,ns,d] of planes){
  const from=nx*a.x+ny*a.y+ns*a.s-d-padding,to=nx*b.x+ny*b.y+ns*b.s-d-padding;
  if(from>0&&to>0)return null;
  if(from>0)enter=Math.max(enter,from/(from-to));else if(to>0)leave=Math.min(leave,from/(from-to));
 }
 return enter<=leave?enter:null;
}
export function wallIntersection(a,b,padding=0){
 let nearest=null;
 for(const planes of SOLIDS){const t=hit(planes,a,b,padding);if(t!==null&&(nearest===null||t<nearest))nearest=t;}
 return nearest;
}
/** The outward normal {x, y, s} of the face a point lies on, or null. */
export function faceNormal(p){
 for(const planes of SOLIDS){
  const off=planes.map(([nx,ny,ns,d])=>nx*p.x+ny*p.y+ns*p.s-d);
  if(Math.max(...off)>.05)continue;
  const i=off.indexOf(Math.max(...off));if(off[i]<-.05)continue;
  return {x:planes[i][0],y:planes[i][1],s:planes[i][2]};
 }
 return null;
}
export function highRoadFeatures(source,instances){
 const m=instances.find(m=>m.kind==='labyrinth');
 return m&&instances.length===1?[{id:'highRoad',kind:'highRoad',source,x:m.x,s:m.s,angle:m.angle}]:[];
}
