// The high road (Clu's game): lifts up to the tops of the maze's walls, and flat bridges
// from wall to wall over the corridors between. Clu drives on the walls' tops; anything can
// pass under a bridge. From any of the lifts all of it can be reached: the reward near the
// front, and the wall over the MCP's gate. Two lifts more lead to tops of their own, and from
// those and the eastern one others go down into places that no corridor reaches (pockets.js).
// A lift is a piece cut out of a wall, open to one side, that sinks into the ground and comes
// up again (moved by src/simulation/lifts.js). Up, the wall is whole.
// Placed features (maze-world.js), one to a piece, in the central labyrinth's own coordinates (m; x, s; y up).
import {createOutlineMaze} from './outline-maze.js';

const TOP=54;   // the maze walls' height (outline-maze.js)
const lift=(x0,x1,s0,s1,mouth,more)=>Object.freeze({x0,x1,s0,s1,mouth,top:TOP,...more}),bridge=(x0,x1,s0,s1)=>Object.freeze({x0,x1,s0,s1,top:TOP,depth:2});
/** `mouth`: the open side (N is +s, E is +x), in the wall's face. Each goes 20 m into the wall, and is 16 m wide,
 * or 20 where Clu comes in a super tank: with its turret turned aside, its barrels need the room. */
export const LIFTS=Object.freeze([
 lift(353.6,369.6,-1051.2,-1031.2,'S'),    // straight ahead of Clu's start
 lift(800.8,820.8,-496,-480,'E'),          // in the east of the maze
 lift(-1048,-1032,-452,-432,'N'),          // in the west
 lift(618,638,487.2,507.2,'S'),            // in the north-east
 lift(-957.6,-937.6,846,866,'W'),          // in the north-west
 // Down into the walled-off places: only Clu takes these.
 lift(725,745,-295,-275,'E',{pocket:'yard'}),
 lift(643.6,663.6,556,576,'E',{pocket:'long room'}),
 lift(-911.2,-891.2,886,906,'N',{pocket:'small room'}),
 // Midway, from the ground: at the MCP's gate, and in the long wall south of it.
 lift(16,36,-288,-268,'E'),
 lift(5,25,-914.4,-894.4,'S'),
]);
/** 14 m wide; each goes a metre onto the walls at its ends. */
export const BRIDGES=Object.freeze([
 bridge(461,475,-925,-893),
 // Inwards, to the wall over the MCP's gate.
 bridge(423.5,443,-779,-765),bridge(183.5,217,-381,-367),bridge(78,118,-341,-327),bridge(19,33,-326.5,-308.5),
 // From the eastern lift.
 bridge(561,575,-351,-323),bridge(511,525,-412,-383),bridge(572.5,606,-515,-501),bridge(589.5,618,-763,-749),
 // From the western lift.
 bridge(-839,-824.5,-449,-435),bridge(-623,-609,-481,-450),bridge(-399,-385,-476.5,-450.5),bridge(-345,-331,-595.5,-541.5),bridge(-56.5,-29,-859,-845),
]);
export const LIFT=LIFTS[0],BRIDGE=BRIDGES[0];
/** What waits at the far end of the second wall's top. */
export const PRIZE=Object.freeze({kind:'rapidFire',x:578,s:-744,y:TOP});
/** The way to it for a tank: from before the lift, onto it (the second point), and along the walls' tops, 4 m from any edge. */
export const WAY=Object.freeze([[361.6,-1063],[361.6,-1041],[361.6,-1022],[454,-962],[466,-920],[488,-768],[498,-764],[578,-744]].map(([x,s])=>Object.freeze({x,s})));
// The highest step a tank takes without climbing: also how far below a surface it still counts as on it.
export const STEP_METERS=2;

const inRect=(r,x,s,e=.05)=>x>=r.x0-e&&x<=r.x1+e&&s>=r.s0-e&&s<=r.s1+e;
/** Where a point is from a lift's mouth: `out` in front of the wall's face (negative: on the lift), `side` off its middle (m). */
export function fromMouth(r,x,s){
 const mx=(r.x0+r.x1)/2,ms=(r.s0+r.s1)/2;
 return {S:{out:r.s0-s,side:x-mx},N:{out:s-r.s1,side:x-mx},E:{out:x-r.x1,side:s-ms},W:{out:r.x0-x,side:s-ms}}[r.mouth];
}

const H=2000,outline=(x0,x1,s0,s1)=>[[x0,s0],[x1,s0],[x1,s1],[x0,s1]].map(([x,s])=>[x+H,H-s]);
const solid=shapes=>createOutlineMaze({shapes,size:[2*H,2*H],metersPerPixel:1,gridSize:2});
const box=r=>[[-1,0,0,-r.x0],[1,0,0,r.x1],[0,0,-1,-r.s0],[0,0,1,r.s1]];
/** One lift's moving piece: solid from the ground to its top, wherever that is now (setHeight). */
function liftSource(r){
 const {insideWall,closestWallPoint,WALLS}=solid([{hidden:true,height:r.top,outline:outline(r.x0,r.x1,r.s0,r.s1)}]);
 const roof=[0,1,0,r.top];let height=r.top;
 return {insideWall,closestWallPoint,WALLS:WALLS.map(w=>({...w,drivable:true,lift:true})),...solidity([...box(r),[0,-1,0,1],roof]),
  LIFT:r,deckAt:(x,s)=>inRect(r,x,s)?height:null,setHeight(y){height=roof[3]=y;},STEP_METERS};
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
/** The pieces to place. The first, of kind 'highRoad', stands for them all: its frame is everyone's. Each world has its own, for the lifts move. */
export function highRoadFeatures(instances){
 const m=instances.find(m=>m.kind==='labyrinth');if(!m||instances.length!==1)return [];
 const pieces=[...LIFTS.map((r,i)=>({id:i?`highRoad:lift${i}`:'highRoad',source:liftSource(r)})),...BRIDGES.map((r,i)=>({id:`highRoad:bridge${i}`,source:bridgeSource(r)}))];
 return pieces.map((p,i)=>({id:p.id,kind:i?'highRoadPiece':'highRoad',source:i?p.source:{...p.source,PRIZE,WAY},x:m.x,s:m.s,angle:m.angle}));
}
/** Cuts rectangles (as LIFTS) out of the edges of outlines and of the holes in them, given how to turn {x, s} into the outlines' own points. */
export function cutNotches(shapes,rects,toPoint){
 return rects.reduce((shapes,r)=>{
  const {x0,x1,s0,s1}=r,ends={S:[[x0,s0],[x1,s0],[x1,s1],[x0,s1]],N:[[x0,s1],[x1,s1],[x1,s0],[x0,s0]],E:[[x1,s0],[x1,s1],[x0,s1],[x0,s0]],W:[[x0,s0],[x0,s1],[x1,s1],[x1,s0]]}[r.mouth];
  const [p,q,q2,p2]=ends.map(([x,s])=>toPoint({x,s}));let cut=false;   // the mouth's two ends, then the back
  const next=shapes.map(shape=>{
   const notched=o=>{
    const i=cut?-1:o.findIndex((a,i)=>{
     const b=o[(i+1)%o.length],dx=b[0]-a[0],dy=b[1]-a[1],l=Math.hypot(dx,dy);
     return [p,q].every(([x,y])=>{const t=((x-a[0])*dx+(y-a[1])*dy)/l;return Math.abs((x-a[0])*dy-(y-a[1])*dx)/l<.01&&t>0&&t<l;});
    });
    if(i<0)return o;
    cut=true;const near=([x,y])=>Math.hypot(x-o[i][0],y-o[i][1]);
    return [...o.slice(0,i+1),...(near(p)<near(q)?[p,p2,q2,q]:[q,q2,p2,p]),...o.slice(i+1)];
   };
   const outline=notched(shape.outline),holes=shape.holes?.map(notched);
   return holes?{...shape,outline,holes}:{...shape,outline};
  });
  if(!cut)throw new Error(`No wall face at the lift's mouth: ${JSON.stringify(r)}`);
  return next;
 },shapes);
}
