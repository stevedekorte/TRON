import {GROUND_GRID_METERS} from './ground-grid.js';
import {seededRandom} from '../game/random.js';

// Maze-local coordinates become world x/s with a rigid planar transform.
// `features`: other placed pieces with walls and ground but no maze roles (no patrols,
// data beams or teleport pads): [{id, source, x, s, angle}] (the canyon escape:
// src/levels/canyon-escape.js). Their walls join the world's, and their ground its ground.
export function createMazeWorld(base,seed=1982,count=4,central=null,outerMazes=true,features=[]){
 const random=seededRandom(seed),floorHalf=base.FLOOR_HALF||[base.HALF,base.HALF];
 const length=Math.max(2*floorHalf[0]*Math.hypot(base.BASIS.a,base.BASIS.c),2*floorHalf[1]*Math.hypot(base.BASIS.b,base.BASIS.d));
 const sites=[[0,0],[3.3,.7],[-2.8,2.2],[.5,4.1]].slice(0,count);
 const snap=value=>Math.round(value/GROUND_GRID_METERS)*GROUND_GRID_METERS;
 const instances=sites.map(([x,s],id)=>({id,x:snap(x*length),s:snap(s*length),angle:id?Math.floor(random()*4)*Math.PI/2:0}));
 if(central){
  const center={id:instances.length,x:snap(instances.reduce((v,m)=>v+m.x,0)/instances.length),s:snap(instances.reduce((v,m)=>v+m.s,0)/instances.length),angle:0,kind:'labyrinth'};
  const gap=12*GROUND_GRID_METERS;
  for(const m of outerMazes?instances:[]){
   const hw=Math.abs(Math.cos(m.angle))*floorHalf[0]+Math.abs(Math.sin(m.angle))*floorHalf[1],hh=Math.abs(Math.sin(m.angle))*floorHalf[0]+Math.abs(Math.cos(m.angle))*floorHalf[1];
   const dx=m.x-center.x,ds=m.s-center.s,length=Math.hypot(dx,ds)||1;
   for(let n=0;n<1000&&Math.abs(m.x-center.x)<hw+central.FLOOR_HALF[0]+gap&&Math.abs(m.s-center.s)<hh+central.FLOOR_HALF[1]+gap;n++){m.x=snap(m.x+dx/length*GROUND_GRID_METERS*2);m.s=snap(m.s+ds/length*GROUND_GRID_METERS*2);}
  }
  if(!outerMazes){instances.length=0;center.id=0;}
  instances.push(center);
 }
 const source=m=>m.kind==='labyrinth'?central:base;
 for(const m of instances){m.floorHalf=source(m).FLOOR_HALF||[source(m).HALF,source(m).HALF];m.basis=source(m).BASIS;}
 const toWorld=(p,m)=>({x:m.x+Math.cos(m.angle)*p.x-Math.sin(m.angle)*p.s,s:m.s+Math.sin(m.angle)*p.x+Math.cos(m.angle)*p.s});
 const toLocal=(p,m)=>({x:Math.cos(m.angle)*(p.x-m.x)+Math.sin(m.angle)*(p.s-m.s),s:-Math.sin(m.angle)*(p.x-m.x)+Math.cos(m.angle)*(p.s-m.s)});
 for(const m of instances){if(source(m).BEAM_POSITION)m.beamPosition=toWorld(source(m).BEAM_POSITION,m);if(source(m).COURTYARD_CENTER){m.courtCenter=toWorld(source(m).COURTYARD_CENTER,m);m.mcpTower={...source(m).MCP_TOWER,yaw:m.angle};}m.patrols=source(m).PATROLS;}
 const edge=(e,m)=>({...e,a:toWorld(e.a,m),b:toWorld(e.b,m),nx:Math.cos(m.angle)*e.nx-Math.sin(m.angle)*e.ns,ns:Math.sin(m.angle)*e.nx+Math.cos(m.angle)*e.ns});
 const placeWalls=(m,src)=>src.WALLS.map(w=>{
  const points=w.points.map(p=>toWorld(p,m));
  return {...w,id:`${m.id}:${w.id}`,mazeId:m.id,points,holes:w.holes?.map(ring=>ring.map(p=>toWorld(p,m))),edges:w.edges.map(e=>edge(e,m)),triangles:w.triangles?.map(t=>t.map(e=>edge(e,m))),minX:Math.min(...points.map(p=>p.x)),maxX:Math.max(...points.map(p=>p.x)),minS:Math.min(...points.map(p=>p.s)),maxS:Math.max(...points.map(p=>p.s))};
 });
 const walls=instances.flatMap(m=>placeWalls(m,source(m)));
 const sourceOfWall=w=>w.feature?featureById.get(w.mazeId).source:source(instances[w.mazeId]);
 for(const m of instances){
  m.walls=walls.filter(w=>w.mazeId===m.id);
  m.bounds={minX:Math.min(...m.walls.map(w=>w.minX)),maxX:Math.max(...m.walls.map(w=>w.maxX)),minS:Math.min(...m.walls.map(w=>w.minS)),maxS:Math.max(...m.walls.map(w=>w.maxS))};
 }
 // A function of the placed mazes (to sit clear of them), or a list.
 const placedFeatures=(typeof features==='function'?features(instances):features).map(f=>{const m={...f,walls:null};m.walls=placeWalls(m,f.source).map(w=>({...w,feature:true}));return m;});
 const featureById=new Map(placedFeatures.map(f=>[f.id,f]));
 for(const f of placedFeatures){
  walls.push(...f.walls);
  f.bounds={minX:Math.min(...f.walls.map(w=>w.minX)),maxX:Math.max(...f.walls.map(w=>w.maxX)),minS:Math.min(...f.walls.map(w=>w.minS)),maxS:Math.max(...f.walls.map(w=>w.maxS))};
 }
 const overlaps=(w,minX,maxX,minS,maxS)=>maxX>=w.minX&&minX<=w.maxX&&maxS>=w.minS&&minS<=w.maxS;
 const openCells=instances.flatMap(m=>source(m).OPEN_CELLS.map(p=>({...p,...toWorld(p,m),mazeId:m.id})));
 const placed=[...instances,...placedFeatures];
 const nearbyWalls=(x,s,r)=>placed.filter(m=>overlaps(m.bounds,x-r,x+r,s-r,s+r)).flatMap(m=>m.walls.filter(w=>overlaps(w,x-r,x+r,s-r,s+r)));
 const insideWall=(w,x,s)=>sourceOfWall(w).insideWall(w,x,s);
 const closestWallPoint=(w,x,s)=>sourceOfWall(w).closestWallPoint(w,x,s);
 const wallAt=(x,s)=>nearbyWalls(x,s,0).some(w=>insideWall(w,x,s));
 const freePosition=(x,s,r=0)=>!nearbyWalls(x,s,r).some(w=>insideWall(w,x,s)||closestWallPoint(w,x,s).distance<r);
 function wallIntersection(a,b,padding=0,anyHit=false){
  let nearest=null;
  const minX=Math.min(a.x,b.x)-padding,maxX=Math.max(a.x,b.x)+padding,minS=Math.min(a.s,b.s)-padding,maxS=Math.max(a.s,b.s)+padding;
  for(const m of placed){
   if(!overlaps(m.bounds,minX,maxX,minS,maxS))continue;
   // Only coordinates belong in a geometry query. Copying complete units or
   // A* nodes here used to duplicate their navigation state on every edge test.
   const localA=toLocal(a,m),localB=toLocal(b,m);localA.y=a.y;localB.y=b.y;
   const hit=(m.source??source(m)).wallIntersection(localA,localB,padding,anyHit);
   if(hit!==null&&(nearest===null||hit<nearest)){nearest=hit;if(anyHit)return nearest;}
  }
  return nearest;
 }
 // Ground that isn't flat (the MCP tower's plinth: src/levels/labyrinth-maze.js GROUND).
 const grounds=placed.filter(m=>(m.source??source(m)).GROUND).map(m=>{const g=(m.source??source(m)).GROUND;return {m,g,c:toWorld(g.center,m)};});
 const groundFor=(x,s)=>grounds.find(({g,c})=>Math.abs(x-c.x)<g.radius&&Math.abs(s-c.s)<g.radius);
 /** Ground height at a world point (0 on the Grid). */
 function groundAt(x,s){
  const hit=grounds.length?groundFor(x,s):null;if(!hit)return 0;
  const p=toLocal({x,s},hit.m);return hit.g.heightAt(p.x,p.s);
 }
 /** The ground's upward normal at a world point ({x, y, s}). */
 function groundNormal(x,s){
  const hit=grounds.length?groundFor(x,s):null;if(!hit)return {x:0,y:1,s:0};
  const p=toLocal({x,s},hit.m),n=hit.g.normalAt(p.x,p.s),c=Math.cos(hit.m.angle),sn=Math.sin(hit.m.angle);
  return {x:c*n.x-sn*n.s,y:n.y,s:sn*n.x+c*n.s};
 }
 function groundHit(kind,a,b){
  let nearest=null;
  for(const {m,g,c} of grounds){
   if(Math.min(a.y,b.y)>g.maxHeight+1)continue;
   // The segment's distance from the ground's centre.
   const dx=b.x-a.x,ds=b.s-a.s,length2=dx*dx+ds*ds,t=length2?Math.max(0,Math.min(1,((c.x-a.x)*dx+(c.s-a.s)*ds)/length2)):0;
   if(Math.hypot(a.x+dx*t-c.x,a.s+ds*t-c.s)>g.radius)continue;
   const localA=toLocal(a,m),localB=toLocal(b,m);localA.y=a.y;localB.y=b.y;
   const hit=g[kind](localA,localB);
   if(hit!==null&&(nearest===null||hit<nearest))nearest=hit;
  }
  return nearest;
 }
 /** Where a segment (a shot) first goes into the ground, as a fraction t, or null. */
 const groundIntersection=(a,b)=>grounds.length?groundHit('surfaceHit',a,b):null;
 // Sight lines are blocked by walls and by the ground's rise between the two ends.
 const lineOfSight=(a,b)=>wallIntersection(a,b,0,true)===null&&(!grounds.length||groundHit('sightHit',a,b)===null);
 return {insideWall,closestWallPoint,instances,features:placedFeatures,walls,openCells,toWorld,toLocal,nearbyWalls,wallAt,freePosition,wallIntersection,lineOfSight,groundAt,groundNormal,groundIntersection};
}
