import {ShapeUtils,Vector2} from 'three';
export function createOutlineMaze({shapes,size:BLUEPRINT_SIZE,metersPerPixel:METERS_PER_PIXEL,gridSize:SIZE=48}){
const WALL_HEIGHT=54;
const BOUNDARY_EPSILON_METERS=1e-8;
const HALF=BLUEPRINT_SIZE[0]*METERS_PER_PIXEL/2;
const FLOOR_HALF=[HALF,BLUEPRINT_SIZE[1]*METERS_PER_PIXEL/2];
const CELL=HALF*2/SIZE;
const BASIS=Object.freeze({a:1,b:0,c:0,d:1});
const gridToWorld=(u,v)=>({x:u,s:v});
const worldToGrid=(x,s)=>({u:x,v:s});
const pixelToWorld=([x,y])=>({x:(x-BLUEPRINT_SIZE[0]/2)*METERS_PER_PIXEL,s:(BLUEPRINT_SIZE[1]/2-y)*METERS_PER_PIXEL});
function cellAt(x,s){return {c:Math.floor((x+HALF)/CELL),r:Math.floor((s+HALF)/CELL)};}
function cellCenter(c,r){return {x:(c+.5)*CELL-HALF,s:(r+.5)*CELL-HALF};}
function edges(points){return points.map((a,i)=>{const b=points[(i+1)%points.length],dx=b.x-a.x,ds=b.s-a.s,len=Math.hypot(dx,ds);return {a,b,nx:ds/len,ns:-dx/len};});}
const WALLS=shapes.map(({outline,holes=[],hidden=false,height=WALL_HEIGHT},id)=>{
 let points=outline.map(pixelToWorld);
 const area=points.reduce((v,p,i)=>{const q=points[(i+1)%points.length];return v+p.x*q.s-q.x*p.s;},0);
 if(area<0)points.reverse();
 const holePoints=holes.map(ring=>{const p=ring.map(pixelToWorld);if(ShapeUtils.isClockWise(p.map(v=>new Vector2(v.x,v.s)))===false)p.reverse();return p;});
 const vertices=[...points,...holePoints.flat()];
 const triangles=ShapeUtils.triangulateShape(points.map(p=>new Vector2(p.x,p.s)),holePoints.map(r=>r.map(p=>new Vector2(p.x,p.s)))).map(t=>edges(t.map(i=>vertices[i])));
 // Conservative bounds for the SAME padded half-plane triangles used below.
 // Acute triangulation corners can expand farther than `padding`; include
 // their miter displacement instead of incorrectly using a plain padded AABB.
 for(const t of triangles){
  let expandX=0,expandS=0;
  for(let i=0;i<3;i++){
   const a=t[i],b=t[(i+2)%3],det=a.nx*b.ns-b.nx*a.ns;
   const dx=Math.abs(det)>1e-12?Math.abs((b.ns-a.ns)/det):Infinity;
   const ds=Math.abs(det)>1e-12?Math.abs((a.nx-b.nx)/det):Infinity;
   expandX=Math.max(expandX,dx);expandS=Math.max(expandS,ds);
  }
  // Bevel each corner: without these, a padded sharp corner reaches out as far as
  // padding / sin(angle / 2), metres beyond the wall at the triangulation's thin
  // slivers, and the follow camera found open corridor "inside" walls.
  t.bevels=t.map((e,i)=>{const p=t[(i+2)%3],nx=e.nx+p.nx,ns=e.ns+p.ns,len=Math.hypot(nx,ns);return len>1e-9?{a:e.a,nx:nx/len,ns:ns/len}:null;}).filter(Boolean);
  t.bounds={minX:Math.min(...t.map(e=>e.a.x)),maxX:Math.max(...t.map(e=>e.a.x)),minS:Math.min(...t.map(e=>e.a.s)),maxS:Math.max(...t.map(e=>e.a.s)),expandX,expandS};
 }
 return {id,c:id,r:0,hidden,points,holes:holePoints,edges:[...edges(points),...holePoints.flatMap(edges)],triangles,height,
 minX:Math.min(...points.map(p=>p.x)),maxX:Math.max(...points.map(p=>p.x)),minS:Math.min(...points.map(p=>p.s)),maxS:Math.max(...points.map(p=>p.s))};
});
const HIGHEST=Math.max(...WALLS.map(w=>w.height));
function insideWall(w,x,s){
 let inside=false;
 for(const {a,b,nx,ns} of w.edges){
  if(Math.abs((x-a.x)*nx+(s-a.s)*ns)<BOUNDARY_EPSILON_METERS&&(x-a.x)*(x-b.x)+(s-a.s)*(s-b.s)<=1e-8)return true;
  if((a.s>s)!==(b.s>s)&&x<(b.x-a.x)*(s-a.s)/(b.s-a.s)+a.x)inside=!inside;
 }
 return inside;
}
function nearbyWalls(x,s,radius){return WALLS.filter(w=>x+radius>=w.minX&&x-radius<=w.maxX&&s+radius>=w.minS&&s-radius<=w.maxS);}
const wallAt=(x,s)=>nearbyWalls(x,s,0).some(w=>insideWall(w,x,s));
function closestWallPoint(w,x,s){
 let best=null;
 for(const edge of w.edges){const {a,b}=edge,dx=b.x-a.x,ds=b.s-a.s,t=Math.max(0,Math.min(1,((x-a.x)*dx+(s-a.s)*ds)/(dx*dx+ds*ds)));
 const px=a.x+t*dx,ps=a.s+t*ds,distance=Math.hypot(x-px,s-ps);
 if(!best||distance<best.distance)best={x:px,s:ps,distance,nx:edge.nx,ns:edge.ns};}
 return best;
}
const freePosition=(x,s,radius=0)=>!nearbyWalls(x,s,radius).some(w=>insideWall(w,x,s)||closestWallPoint(w,x,s).distance<radius);
const GRID=Array.from({length:SIZE},(_,r)=>Array.from({length:SIZE},(_,c)=>{const p=cellCenter(c,r);return wallAt(p.x,p.s)?1:0;}));
const solidCell=(c,r)=>GRID[r]?.[c]===1;
const OPEN_CELLS=[];
for(let r=0;r<SIZE;r++)for(let c=0;c<SIZE;c++){const p=cellCenter(c,r);if(Math.abs(p.s)<FLOOR_HALF[1]&&freePosition(p.x,p.s,4))OPEN_CELLS.push({...p,c,r});}
// Concave wall outlines retain their perimeter for driving. Their triangulation
// is used only for segment/prism clipping, so notches remain open to sight/fire.
function wallIntersection(a,b,padding=0,anyHit=false){
 if(Math.min(a.y,b.y)>HIGHEST+padding)return null;
 let nearest=null;
 const minX=Math.min(a.x,b.x),maxX=Math.max(a.x,b.x),minS=Math.min(a.s,b.s),maxS=Math.max(a.s,b.s);
 for(const w of WALLS){
 if(Math.max(a.x,b.x)<w.minX-padding||Math.min(a.x,b.x)>w.maxX+padding||Math.max(a.s,b.s)<w.minS-padding||Math.min(a.s,b.s)>w.maxS+padding)continue;
 for(const triangle of w.triangles){
 const bounds=triangle.bounds,px=padding?padding*bounds.expandX:0,ps=padding?padding*bounds.expandS:0;
 if(maxX<bounds.minX-px-BOUNDARY_EPSILON_METERS||minX>bounds.maxX+px+BOUNDARY_EPSILON_METERS||maxS<bounds.minS-ps-BOUNDARY_EPSILON_METERS||minS>bounds.maxS+ps+BOUNDARY_EPSILON_METERS)continue;
 let enter=0,leave=1;
 const clip=(start,delta,limit)=>{if(Math.abs(delta)<1e-10){if(start>limit+BOUNDARY_EPSILON_METERS)enter=2;return;}const t=(limit-start)/delta;if(delta<0)enter=Math.max(enter,t);else leave=Math.min(leave,t);};
 clip(a.y,b.y-a.y,w.height+padding);clip(-a.y,a.y-b.y,1);
 for(const e of triangle)clip((a.x-e.a.x)*e.nx+(a.s-e.a.s)*e.ns,(b.x-a.x)*e.nx+(b.s-a.s)*e.ns,padding);
 if(padding)for(const e of triangle.bevels)clip((a.x-e.a.x)*e.nx+(a.s-e.a.s)*e.ns,(b.x-a.x)*e.nx+(b.s-a.s)*e.ns,padding);
 if(enter<=leave&&leave>=0&&enter<=1&&(nearest===null||enter<nearest)){nearest=Math.max(0,enter);if(anyHit)return nearest;}
 }}
 return nearest;
}
const lineOfSight=(a,b)=>wallIntersection(a,b)===null;

return {WALL_HEIGHT,HALF,FLOOR_HALF,SIZE,CELL,BASIS,gridToWorld,worldToGrid,pixelToWorld,cellAt,cellCenter,WALLS,insideWall,nearbyWalls,wallAt,closestWallPoint,freePosition,GRID,solidCell,OPEN_CELLS,wallIntersection,lineOfSight};
}
