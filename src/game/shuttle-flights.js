// The carrier's shuttle makes timed trips to the MCP's tower in Clu's game:
// it slides out of its bay, moves clear of the carrier, drops below it, flies
// to the landing pad beside the tower, waits there, then flies back to meet the
// moving carrier and backs into its bay. Everything is a pure function of the
// scenery clock (the carrier's own clock), so pausing, restarting and frame
// rate never change where it is.
//
// Clearances, by construction:
// - Near the carrier it moves only in the carrier's frame, along straight legs
//   checked against the carrier mesh (tests/unit/shuttle-flights.test.js and
//   tools/assets/check-shuttle-route.mjs): out of the bay along +X, sideways
//   along +Z past the superstructure's outer face (z <= 169.7), then straight
//   down to the cruise level.
// - It crosses between carrier and tower only at the cruise level, well below
//   the carrier's keel (about 259 m) and above the maze walls (54 m), the
//   tower body (about 106 m) and the Recognizers' patrol height.
// - It keeps away from the tower's beam, detouring round it when needed, and
//   lands and lifts off vertically over the pad.
import {carrierFor} from './carrier.js';

export const SHUTTLE_FLIGHT=Object.freeze({
 firstLaunch:75,          // s of scenery time; after the carrier has materialized
 restSeconds:150,         // docked between trips
 groundSeconds:60,        // on the pad
 maxRange:15000,          // m between carrier and pad; farther, it stays docked
 cruiseAltitude:190,      // world m
 cruiseSpeed:150,         // m/s along the route
 approachDistance:250,    // m: final approach runs in along the pad's radial line
 towerClearance:150,      // m: legs passing nearer the tower's axis detour round it
 detourRadius:320,
 approachSpeed:60,        // m/s at the start of the final radial approach
});

// Route in the carrier model's own frame (tron_1982_carrier.glb, metres,
// before the game recentres it), see src/rendering/carrier-shuttle.js.
export const SHUTTLE_ROUTE=Object.freeze({
 dock:Object.freeze([-104.47,228.380695,120.46555]),
 front:Object.freeze([-90.47,228.380695,120.46555]),  // 14 m out of the bay
 side:Object.freeze([-90.47,228.380695,245]),         // past the superstructure's +Z face
 dockYaw:-Math.PI/2,                                  // nose (-Z in the model) towards +X
 sideYaw:Math.PI,                                     // nose towards +Z
 inYaw:0,                                             // nose towards -Z
});

const ease=t=>{t=Math.max(0,Math.min(1,t));return t*t*(3-2*t);};
const lerp3=(a,b,t)=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,a[2]+(b[2]-a[2])*t];
const sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]];
const add=(a,b)=>[a[0]+b[0],a[1]+b[1],a[2]+b[2]];
const scale=(a,k)=>[a[0]*k,a[1]*k,a[2]*k];
const horizontal=(a,b)=>Math.hypot(a[0]-b[0],a[2]-b[2]);
const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));
const lerpAngle=(a,b,t)=>a+wrap(b-a)*t;
/** Yaw (rotation about +Y) that points the model's nose (-Z) along a world direction. */
export const yawFor=(dx,dz)=>Math.atan2(-dx,-dz);

// A C1 chain of cubic Hermite legs through world points at given times. A
// point's velocity is given, or else Catmull-Rom (from its neighbours).
function hermiteChain(points,times,velocities){
 const n=points.length;
 const vel=points.map((p,i)=>velocities[i]??scale(sub(points[i+1],points[i-1]),1/(times[i+1]-times[i-1])));
 return t=>{
  let i=0;while(i<n-2&&t>times[i+1])i++;
  const h=times[i+1]-times[i],u=Math.max(0,Math.min(1,(t-times[i])/h)),u2=u*u,u3=u2*u;
  const [p0,p1,m0,m1]=[points[i],points[i+1],scale(vel[i],h),scale(vel[i+1],h)];
  const h00=2*u3-3*u2+1,h10=u3-2*u2+u,h01=-2*u3+3*u2,h11=u3-u2;
  const d00=6*u2-6*u,d10=3*u2-4*u+1,d01=-6*u2+6*u,d11=3*u2-2*u;
  const position=[0,1,2].map(k=>h00*p0[k]+h10*m0[k]+h01*p1[k]+h11*m1[k]);
  const velocity=[0,1,2].map(k=>(d00*p0[k]+d10*m0[k]+d01*p1[k]+d11*m1[k])/h);
  return {position,velocity,leg:sub(p1,p0)};
 };
}

/**
 * The shuttle's schedule for one world, or null if the world has no tower.
 * `rootOffset` is the carrier glTF root's position inside the carrier group
 * (the game recentres the model). `poseAt(t)` gives the shuttle's position in
 * the carrier model's frame and its yaw, ready to set on the docked node.
 */
export function createShuttleFlights(world,rootOffset=[-36.186,-220.686,-31.159],flight=SHUTTLE_FLIGHT){
 const site=world?.MAZE_INSTANCES?.find(m=>m.mcpTower?.shuttlePad&&m.courtCenter);
 if(!site)return null;
 const carrier=carrierFor(world),R=SHUTTLE_ROUTE,F=flight;
 const carrierAt=t=>[carrier.startX+carrier.speed*t,carrier.altitude,-carrier.s];
 const carrierVelocity=[carrier.speed,0,0];
 const offset=Array.isArray(rootOffset)?rootOffset:[rootOffset.x,rootOffset.y,rootOffset.z];
 const modelToWorld=(p,t)=>add(add(p,offset),carrierAt(t));
 const worldToModel=(p,t)=>sub(sub(p,carrierAt(t)),offset);
 // Cruise level in the carrier's frame, directly below the side point.
 const below=[R.side[0],F.cruiseAltitude-carrier.altitude-offset[1],R.side[2]];
 // The pad, in world coordinates (the tower stands at courtCenter, turned by its yaw).
 const pad=site.mcpTower.shuttlePad,towerYaw=site.mcpTower.yaw??0,c=Math.cos(towerYaw),s=Math.sin(towerYaw);
 const towerToWorld=(x,y,z)=>[site.courtCenter.x+x*c+z*s,y,-site.courtCenter.s-x*s+z*c];
 const axis=towerToWorld(0,F.cruiseAltitude,0);
 const padTop=towerToWorld(pad.x,pad.height,pad.z),hover=[padTop[0],F.cruiseAltitude,padTop[2]];
 const outward=[hover[0]-axis[0],0,hover[2]-axis[2]],outwardLength=Math.hypot(outward[0],outward[2]);
 const approach=add(hover,scale(outward,F.approachDistance/outwardLength));
 const landYaw=yawFor(-outward[0],-outward[2]);   // nose towards the tower
 const departYaw=wrap(landYaw+Math.PI);

 // Waypoints between two cruise points, detouring round the tower's axis.
 function detour(a,b){
  const d=sub(b,a),len2=d[0]*d[0]+d[2]*d[2];
  const u=len2?Math.max(0,Math.min(1,((axis[0]-a[0])*d[0]+(axis[2]-a[2])*d[2])/len2)):0;
  const closest=add(a,scale(d,u)),gap=horizontal(closest,axis);
  if(gap>=F.towerClearance)return [];
  let side=[closest[0]-axis[0],0,closest[2]-axis[2]];
  if(Math.hypot(side[0],side[2])<1)side=[-d[2],0,d[0]];
  const k=F.detourRadius/Math.hypot(side[0],side[2]);
  return [[axis[0]+side[0]*k,F.cruiseAltitude,axis[2]+side[2]*k]];
 }
 // The pad is approached and left along its radial line, slowing to a hover:
 // a straight leg whose Hermite tangents stay monotone (no overshoot).
 const inward=scale(outward,-F.approachSpeed/outwardLength),outwardVelocity=scale(inward,-1);
 const approachSeconds=2*F.approachDistance/F.approachSpeed;
 const legSeconds=(a,b)=>Math.max(6,horizontal(a,b)/F.cruiseSpeed);
 function cruise(points,velocities,t0){
  const times=[t0];
  for(let i=1;i<points.length;i++){
   const hovering=velocities[i-1]?.every(v=>v===0)||velocities[i]?.every(v=>v===0);
   times.push(times[i-1]+(hovering?approachSeconds:legSeconds(points[i-1],points[i])+(i===1?3:0)+(i===points.length-1?3:0)));
  }
  return {chain:hermiteChain(points,times,velocities),t1:times.at(-1)};
 }
 const still=[0,0,0];

 function planSortie(launch){
  const segments=[];let t=launch;
  const push=(name,seconds,pose)=>{const t0=t;t+=seconds;segments.push({name,t0,t1:t,pose});};
  const cruiseYaw=yawFor(carrierVelocity[0],carrierVelocity[2]);
  // Heading follows the velocity; at a standstill (the hover) it is the leg's direction.
  const headingAlong=chain=>time=>{
   const {position,velocity,leg}=chain(time),speed=Math.hypot(velocity[0],velocity[2]);
   return {world:position,yaw:speed>.5?yawFor(velocity[0],velocity[2]):yawFor(leg[0],leg[2])};
  };
  const inCarrier=(a,b,yaw0,yaw1=yaw0,turn=0)=>(time,t0,t1)=>{
   const moveFrom=t0+turn,f=ease((time-moveFrom)/(t1-moveFrom));
   return {world:modelToWorld(lerp3(a,b,f),time),yaw:lerpAngle(yaw0,yaw1,ease((time-t0)/(turn||1e-9)))};
  };
  push('undocking',5,inCarrier(R.dock,R.front,R.dockYaw));
  push('leaving',3+8,inCarrier(R.front,R.side,R.dockYaw,R.sideYaw,3));
  // Down to the cruise level, turning to face the way the carrier is moving:
  // the cruise starts at the carrier's velocity, so its heading follows on.
  push('descending from the carrier',12,(time,t0,t1)=>({world:modelToWorld(lerp3(R.side,below,ease((time-t0)/(t1-t0))),time),yaw:lerpAngle(R.sideYaw,cruiseYaw,ease((time-t0)/4))}));
  // Out to the tower at the cruise level, heading along the flight path.
  const start=modelToWorld(below,t),outWaypoints=detour(start,approach);
  const outbound=cruise([start,...outWaypoints,approach,hover],[carrierVelocity,...outWaypoints.map(()=>null),inward,still],t);
  push('flying to the tower',outbound.t1-t,headingAlong(outbound.chain));
  // It arrives over the pad along the radial line, nose already towards the tower.
  push('landing',14,(time,t0,t1)=>({world:lerp3(hover,padTop,ease((time-t0)/(t1-t0))),yaw:landYaw}));
  push('landed',F.groundSeconds,()=>({world:padTop,yaw:landYaw}));
  push('lifting off',12,(time,t0,t1)=>({world:lerp3(padTop,hover,ease((time-t0)/(t1-t0))),yaw:landYaw}));
  push('turning',4,(time,t0,t1)=>({world:hover,yaw:lerpAngle(landYaw,departYaw,ease((time-t0)/(t1-t0)))}));
  // Back to the carrier: meet the point below its side as the carrier passes.
  const backStart=t;let meet=t+60,inbound=null;
  for(let i=0;i<8;i++){
   const target=modelToWorld(below,meet),backWaypoints=detour(approach,target);
   inbound=cruise([hover,approach,...backWaypoints,target],[still,outwardVelocity,...backWaypoints.map(()=>null),carrierVelocity],backStart);
   meet=inbound.t1;
  }
  push('flying to the carrier',inbound.t1-t,headingAlong(inbound.chain));
  // It arrives matching the carrier's velocity, so facing +X, then climbs and turns to face the superstructure.
  push('climbing to the carrier',12,(time,t0,t1)=>({world:modelToWorld(lerp3(below,R.side,ease((time-t0)/(t1-t0))),time),yaw:lerpAngle(cruiseYaw,R.inYaw,ease((time-t0)/4))}));
  push('approaching the bay',8,inCarrier(R.side,R.front,R.inYaw));
  push('turning to dock',3,(time,t0,t1)=>({world:modelToWorld(R.front,time),yaw:lerpAngle(R.inYaw,R.dockYaw,ease((time-t0)/(t1-t0)))}));
  push('docking',6,inCarrier(R.front,R.dock,R.dockYaw));
  const range=Math.max(horizontal(carrierAt(launch),padTop),horizontal(carrierAt(meet),padTop));
  return {launch,end:t,segments,range};
 }

 const sorties=[];let nextLaunch=F.firstLaunch,finished=false;
 function extendTo(time){
  while(!finished&&(sorties.length===0||sorties.at(-1).end<=time)&&nextLaunch<=time){
   const sortie=planSortie(nextLaunch);
   if(sortie.range<=F.maxRange){sorties.push(sortie);nextLaunch=sortie.end+F.restSeconds;continue;}
   // Out of range: wait while the carrier is still closing on the tower, give up once it is moving away.
   const closing=horizontal(carrierAt(nextLaunch+10),padTop)<horizontal(carrierAt(nextLaunch),padTop);
   if(!closing){finished=true;break;}
   nextLaunch+=F.restSeconds;
  }
 }
 const docked={position:[...R.dock],yaw:R.dockYaw,state:'docked',docked:true};
 function poseAt(time){
  extendTo(time);
  const sortie=sorties.find(o=>time>=o.launch&&time<o.end);
  if(!sortie)return docked;
  const segment=sortie.segments.find(g=>time<g.t1)??sortie.segments.at(-1);
  const {world:p,yaw}=segment.pose(time,segment.t0,segment.t1);
  return {position:worldToModel(p,time),world:p,yaw:wrap(yaw),state:segment.name,docked:false};
 }
 return {poseAt,sorties,extendTo,padTop,hover,axis,carrierAt,below:Object.freeze(below),landYaw};
}
