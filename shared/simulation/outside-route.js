// Development review route outside the arena (?outsideScene=1): exit tunnel
// block along the gold team's wall, then the pit floor: a walled square of
// grid tiles with pits, entered through a doorway in its near wall and left
// through a second doorway opposite it in the far wall. Plain data and 2D/3D boxes in arena-local meters
// (x, y up, z; the gold team's wall is at z=-466), shared by the simulation
// (cycle contact and pit falls) and the follow camera. Rendering builds the
// visible geometry from the same numbers.
export const OUTSIDE_ROUTE=Object.freeze({
  arenaWallMeters:466,
  tunnel:Object.freeze({
    widthMeters:22, wallHeightMeters:47, chamferWidthMeters:5, chamferHeightMeters:8, // 55 m inner height
    shellMeters:1.5, blockHeightMeters:60, startXMeters:-466, endXMeters:466,
    portalWidthMeters:9, portalHeightMeters:15, portalChamferMeters:1.6,
  }),
  // The pit floor. Must match studies/outside-arena (floor.js and the workshop
  // wall revision 6), where it was first modelled as the outside-arena study.
  pitFloor:Object.freeze({
    widthMeters:640, depthMeters:480, tileMeters:40, wellWidthMeters:25, wellDepthMeters:2.5,
    wallHeightMeters:150, wallDepthMeters:16, doorwayTunnelMeters:22,
  }),
});
const T=OUTSIDE_ROUTE.tunnel,S=OUTSIDE_ROUTE.pitFloor;
export const OUTSIDE_ROUTE_LAYOUT=Object.freeze({
  tunnelCenterZ:-(OUTSIDE_ROUTE.arenaWallMeters+T.widthMeters/2),
  pitFloorWallX:T.endXMeters+S.doorwayTunnelMeters, // near (doorway) wall face; the floor extends +X
});
const zc=OUTSIDE_ROUTE_LAYOUT.tunnelCenterZ,wx=OUTSIDE_ROUTE_LAYOUT.pitFloorWallX;
const fx=wx+S.depthMeters,zs=zc-S.widthMeters/2,zn=zc+S.widthMeters/2,d=S.wallDepthMeters;
const tunnelOuterZ=zc-T.widthMeters/2,shellZ=tunnelOuterZ-T.shellMeters,innerTop=T.wallHeightMeters+T.chamferHeightMeters;
const pw=T.portalWidthMeters/2,box=(x0,x1,y0,y1,z0,z1)=>Object.freeze({min:{x:x0,y:y0,z:z0},max:{x:x1,y:y1,z:z1}});
/** Solid boxes. The arena wall itself (with breaches) is handled by the arena's own collision. */
export const OUTSIDE_ROUTE_BOXES=Object.freeze([
  box(T.startXMeters,T.endXMeters,0,T.blockHeightMeters,shellZ,tunnelOuterZ),                  // tunnel outer wall
  box(T.startXMeters-T.shellMeters,T.startXMeters,0,T.blockHeightMeters,shellZ,-OUTSIDE_ROUTE.arenaWallMeters), // closed end
  box(T.startXMeters,T.endXMeters,innerTop,T.blockHeightMeters,tunnelOuterZ,-OUTSIDE_ROUTE.arenaWallMeters),    // roof above the ceiling
  box(T.endXMeters,wx,0,S.wallHeightMeters,zs-d,zc-pw),                // pit floor near wall, one side of the doorway
  box(T.endXMeters,wx,0,S.wallHeightMeters,zc+pw,zn+d),                // near wall, other side
  box(T.endXMeters,wx,T.portalHeightMeters,S.wallHeightMeters,zc-pw,zc+pw), // above the doorway
  box(fx,fx+d,0,S.wallHeightMeters,zs-d,zc-pw),                         // far wall, one side of its doorway (the second exit)
  box(fx,fx+d,0,S.wallHeightMeters,zc+pw,zn+d),                         // far wall, other side
  box(fx,fx+d,T.portalHeightMeters,S.wallHeightMeters,zc-pw,zc+pw),    // above the far doorway
  box(wx,fx,0,S.wallHeightMeters,zs-d,zs),                              // side wall (-Z)
  box(wx,fx,0,S.wallHeightMeters,zn,zn+d),                              // side wall (+Z)
]);
const groundBoxes=OUTSIDE_ROUTE_BOXES.filter(b=>b.min.y<=0);

/** True when an arena-local ground point is over one of the pit floor's square pits. */
export function outsideRoutePit(x,z){
  const u=x-wx,v=z-(zc-S.widthMeters/2);
  if(u<0||v<0||u>=S.depthMeters||v>=S.widthMeters)return false;
  const i=Math.floor(u/S.tileMeters),j=Math.floor(v/S.tileMeters),half=S.wellWidthMeters/2;
  // The first row of tiles next to the wall has no pits.
  return i>=1&&Math.abs(u-(i+.5)*S.tileMeters)<half&&Math.abs(v-(j+.5)*S.tileMeters)<half;
}

/** Earliest entry (0..1) of segment a→b into a box padded by radius, in X/Z only. */
function enterBox2D(a,b,{min,max},radius){
  const lo={x:min.x-radius,z:min.z-radius},hi={x:max.x+radius,z:max.z+radius};
  if(a.x>lo.x&&a.x<hi.x&&a.z>lo.z&&a.z<hi.z){
    // Already within the padding: block only movement further in.
    const faces=[[a.x-lo.x,{x:-1,z:0}],[hi.x-a.x,{x:1,z:0}],[a.z-lo.z,{x:0,z:-1}],[hi.z-a.z,{x:0,z:1}]].sort((p,q)=>p[0]-q[0]);
    const n=faces[0][1];return (b.x-a.x)*n.x+(b.z-a.z)*n.z<0?{t:0,normal:n}:null;
  }
  let enter=0,leave=1,normal=null;
  for(const [axis,lo,hi] of [['x',min.x-radius,max.x+radius],['z',min.z-radius,max.z+radius]]){
    const d=b[axis]-a[axis];
    if(Math.abs(d)<1e-12){if(a[axis]<lo||a[axis]>hi)return null;continue;}
    let t0=(lo-a[axis])/d,t1=(hi-a[axis])/d,n=-Math.sign(d);
    if(t0>t1)[t0,t1]=[t1,t0];
    if(t0>enter){enter=t0;normal=axis==='x'?{x:n,z:0}:{x:0,z:n};}
    leave=Math.min(leave,t1);if(enter>leave)return null;
  }
  return {t:enter,normal:normal??{x:a.x-(min.x+max.x)/2,z:a.z-(min.z+max.z)/2}};
}
/**
 * Cycle contact for a move between arena-local ground points. Returns null when
 * clear, {normal} for a wall, or {fatal:true,pit:true,depthMeters} over a pit.
 */
export function outsideRouteContact(from,to,radius){
  let best=null;
  for(const b of groundBoxes){const hit=enterBox2D(from,to,b,radius);if(hit&&(!best||hit.t<best.t))best=hit;}
  if(best)return {normal:best.normal};
  if(outsideRoutePit(to.x,to.z))return {fatal:true,pit:true,depthMeters:S.wellDepthMeters};
  return null;
}
