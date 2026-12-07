// Development review only (?outsideScene=1): the exit tunnel. A block runs the
// full length of the gold team's arena wall (arena-local z=-466) with the tunnel
// inside it. The arena's own exterior is the tunnel's inner wall, so a crack
// anywhere on that side opens straight into the tunnel; cycles turn right (+X)
// and leave through the far wall's doorway, which continues into the outside-
// arena study wall. Authored from user-supplied film frames (2026-11-22);
// proportions are estimates. No collision.
// Tunnel-local axes: +X along the tunnel from its closed end to the doorway,
// Z lateral with +Z toward the arena, Y up.
import * as T from 'three';
import {OUTSIDE_ROUTE,OUTSIDE_ROUTE_LAYOUT} from '../../shared/simulation/outside-route.js';

// Shape and placement come from the shared route so collision matches what is drawn.
const R=OUTSIDE_ROUTE.tunnel;
export const EXIT_TUNNEL=Object.freeze({
  widthMeters:R.widthMeters, wallHeightMeters:R.wallHeightMeters,
  chamferWidthMeters:R.chamferWidthMeters, chamferHeightMeters:R.chamferHeightMeters,
  lengthMeters:R.endXMeters-R.startXMeters, ribSpacingMeters:8,
  shellMeters:R.shellMeters, blockHeightMeters:R.blockHeightMeters,
  arenaInsetMeters:.05,                         // keeps edges off the arena's exterior surface
  portalWidthMeters:R.portalWidthMeters, portalHeightMeters:R.portalHeightMeters, portalChamferMeters:R.portalChamferMeters,
  stripeOffsetMeters:1.2, stripeWidthMeters:.9, curbWidthMeters:1.5, curbHeightMeters:.3,
  surfaceDepthOffset:Object.freeze({factor:2,units:8}),
  colors:{wall:0x0a0c14,floor:0x253247,stripe:0x07090f,curb:0x1a2333,edge:0x46526e},
});
export const EXIT_TUNNEL_PLACEMENT=Object.freeze({
  arenaWallMeters:OUTSIDE_ROUTE.arenaWallMeters, startXMeters:R.startXMeters, endXMeters:R.endXMeters,
});

/** Inner cross-section as [z,y] points from the outer floor edge to the arena-side floor edge. */
export function tunnelProfile(c=EXIT_TUNNEL){
  const w=c.widthMeters/2,h=c.wallHeightMeters,cw=c.chamferWidthMeters,ch=c.chamferHeightMeters;
  return [[-w,0],[-w,h],[-w+cw,h+ch],[w-cw,h+ch],[w,h],[w,0]];
}
/** Arena-local Z of the tunnel centreline. */
export const exitTunnelCenterZ=()=>OUTSIDE_ROUTE_LAYOUT.tunnelCenterZ;

export function createExitTunnel(c=EXIT_TUNNEL){
  const root=new T.Group();root.name='Exit tunnel block (development review)';
  root.userData={units:'meters',source:'user-supplied film frames, 2026-11-22',scale:'estimated',configuration:c};
  const mats=Object.fromEntries(Object.entries(c.colors).map(([k,v])=>[k,new T.MeshBasicMaterial({color:v,side:T.DoubleSide})]));
  // The edge lines lie exactly on these surfaces: push the surfaces back in depth
  // so the lines always win. Stripes lie on the floor and are pulled forward.
  for(const k of ['wall','floor','curb'])Object.assign(mats[k],{polygonOffset:true,polygonOffsetFactor:EXIT_TUNNEL.surfaceDepthOffset.factor,polygonOffsetUnits:EXIT_TUNNEL.surfaceDepthOffset.units});
  Object.assign(mats.stripe,{polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-4});
  const tris={},lines=[];
  const add=(m,...pts)=>{(tris[m]??=[]);for(let i=1;i<pts.length-1;i++)tris[m].push(...pts[0],...pts[i],...pts[i+1]);};
  const line=(a,b)=>lines.push(...a,...b);
  const P=(x,[z,y])=>[x,y,z];
  const L=c.lengthMeters,p=tunnelProfile(c),w=c.widthMeters/2,inner=w-c.arenaInsetMeters;
  // Interior surfaces except the last segment: the arena's exterior is that wall.
  for(let i=0;i<p.length-2;i++)add('wall',P(0,p[i]),P(L,p[i]),P(L,p[i+1]),P(0,p[i+1]));
  for(let i=0;i<p.length-1;i++)line(P(0,p[i]),P(L,p[i]));
  add('floor',P(0,p[0]),P(L,p[0]),P(L,[w,0]),P(0,[w,0]));
  // Ribs on the outer wall, chamfers and ceiling.
  for(let x=0;x<=L+.01;x+=c.ribSpacingMeters)for(let i=0;i<p.length-2;i++)line(P(x,p[i]),P(x,p[i+1]));
  // Block exterior: outer side and roof, meeting the arena wall.
  const ow=w+c.shellMeters,oh=c.blockHeightMeters;
  add('wall',[0,0,-ow],[L,0,-ow],[L,oh,-ow],[0,oh,-ow]);
  add('wall',[0,oh,-ow],[L,oh,-ow],[L,oh,inner],[0,oh,inner]);
  line([0,oh,-ow],[L,oh,-ow]);line([0,oh,inner],[L,oh,inner]);
  // End walls. Shapes are rotated so shape x = -tunnel z.
  const pw=c.portalWidthMeters/2,ph=c.portalHeightMeters,pb=c.portalChamferMeters;
  const portal=[[-pw,0],[-pw,ph-pb],[-pw+pb,ph],[pw-pb,ph],[pw,ph-pb],[pw,0]];
  const outline=[[-inner,0],[ow,0],[ow,oh],[-inner,oh]];
  for(const [x,hole,name] of [[0,null,'Closed end'],[L,portal,'Far wall with doorway']]){
    const shape=new T.Shape(outline.map(q=>new T.Vector2(...q)));
    if(hole)shape.holes.push(new T.Path(hole.map(q=>new T.Vector2(-q[0],q[1])).reverse()));
    const mesh=new T.Mesh(new T.ShapeGeometry(shape),mats.wall);mesh.rotation.y=Math.PI/2;mesh.position.x=x;mesh.name=name;root.add(mesh);
    for(const [a,b] of [[[x,0,-ow],[x,oh,-ow]],[[x,oh,-ow],[x,oh,inner]],[[x,0,inner],[x,oh,inner]]])line(a,b);
  }
  for(let i=0;i<portal.length-1;i++)line(P(L,portal[i]),P(L,portal[i+1]));
  // Road: centre stripes and an outer curb (the arena side stays open for cracks).
  const y=0;
  for(const s of [-1,1]){const z0=s*c.stripeOffsetMeters-c.stripeWidthMeters/2,z1=z0+c.stripeWidthMeters;add('stripe',[0,y,z0],[L,y,z0],[L,y,z1],[0,y,z1]);}
  const zc=-w+c.curbWidthMeters,ch=c.curbHeightMeters;
  add('curb',[0,ch,-w],[L,ch,-w],[L,ch,zc],[0,ch,zc]);add('curb',[0,0,zc],[L,0,zc],[L,ch,zc],[0,ch,zc]);line([0,ch,zc],[L,ch,zc]);
  for(const [name,positions] of Object.entries(tris)){
    const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(positions,3));
    const mesh=new T.Mesh(g,mats[name]);mesh.name=`Tunnel ${name}`;root.add(mesh);
  }
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(lines,3));
  const edges=new T.LineSegments(g,new T.LineBasicMaterial({color:c.colors.edge}));edges.name='Tunnel edges';root.add(edges);
  return root;
}

export function attachExitTunnel(arena,placement=EXIT_TUNNEL_PLACEMENT){
  const tunnel=createExitTunnel({...EXIT_TUNNEL,lengthMeters:placement.endXMeters-placement.startXMeters});
  tunnel.position.set(placement.startXMeters,0,exitTunnelCenterZ());
  arena.add(tunnel);return tunnel;
}
export function disposeExitTunnel(root){
  root.removeFromParent();const materials=new Set();
  root.traverse(o=>{o.geometry?.dispose();if(o.material)materials.add(o.material);});
  for(const m of materials)m.dispose();
}
