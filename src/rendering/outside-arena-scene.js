// Development review only (?outsideScene=1): the route out of the arena.
// Cycles leave through the crack in the gold team's wall (arena-local z=-466),
// turn right along the exit tunnel, a block the length of that wall, and come out
// through the doorway onto the pit floor: the approved red-grid floor with
// square pits (first modelled as the outside-arena study), walled on all four
// sides by the workshop wall revision 6. It stands past the arena's +X corner.
// Collision is in shared/simulation/outside-route.js.
import {createOutsideArenaScene,createOutsideArenaWall,OUTSIDE_ARENA_WALL} from '../../studies/outside-arena/scene.js';
import {OUTSIDE_ARENA_FLOOR,disposeOutsideArenaFloor} from '../../studies/outside-arena/floor.js';
import {attachExitTunnel,disposeExitTunnel} from './exit-tunnel.js';
import * as T from 'three';
import {OUTSIDE_ROUTE,OUTSIDE_ROUTE_LAYOUT} from '../../shared/simulation/outside-route.js';

/** Workshop revision 6 (2026-11-05): flush pier bases, pillars shifted half a bay. */
export const OUTSIDE_ARENA_REVIEW_WALL=Object.freeze({...OUTSIDE_ARENA_WALL,pierOffsetMeters:20,pierBaseProjectionMeters:0,pierTopProjectionMeters:17});
export const OUTSIDE_ARENA_PLACEMENT=Object.freeze({
  wallFaceXMeters:OUTSIDE_ROUTE_LAYOUT.pitFloorWallX, // arena-local
  doorwayZMeters:OUTSIDE_ROUTE_LAYOUT.tunnelCenterZ,
});

// Flat film colours sampled from the user's frame (2026-11-22): faces toward the
// game's light are an even slate blue, faces turned away are near-black. Cast
// shadows (pit-floor-shadows.js) darken further on top.
/** Depth push for the recessed backplane, shared by its cast shadows (pit-floor-shadows.js). */
export const PIT_FLOOR_BACKPLANE_DEPTH_OFFSET=Object.freeze({factor:2,units:8});
export const PIT_FLOOR_WALL_COLORS=Object.freeze({lit:0x2c3c50,unlit:0x0c0c10,lightDirection:[.5,-1,.5]});
/** Replaces the lit wall materials with flat per-face film colours. Call once the walls are placed. */
export function applyPitFloorWallColors(walls,c=PIT_FLOOR_WALL_COLORS){
  const material=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide});material.name='Pit floor wall (flat film colours)';
  // Pillar bases are flush with the wall behind them, so near the floor the two
  // surfaces nearly coincide and flicker. Push the wall back in depth so the
  // pillars always win.
  const backplane=material.clone();backplane.name='Pit floor wall backplane';Object.assign(backplane,{polygonOffset:true,polygonOffsetFactor:PIT_FLOOR_BACKPLANE_DEPTH_OFFSET.factor,polygonOffsetUnits:PIT_FLOOR_BACKPLANE_DEPTH_OFFSET.units});
  const toLight=new T.Vector3(...c.lightDirection).negate().normalize(),outward=new T.Vector3(0,.3,1);
  const lit=new T.Color(c.lit),unlit=new T.Color(c.unlit);
  const a=new T.Vector3(),b=new T.Vector3(),d=new T.Vector3(),n=new T.Vector3(),normalMatrix=new T.Matrix3();
  const old=new Set();
  for(const wall of walls){
    wall.updateMatrixWorld(true);
    wall.traverse(mesh=>{
      if(!mesh.isMesh)return;
      const g=mesh.geometry.index?mesh.geometry.toNonIndexed():mesh.geometry.clone(),p=g.attributes.position,colors=new Float32Array(p.count*3);
      normalMatrix.getNormalMatrix(mesh.matrixWorld);
      for(let i=0;i+2<p.count;i+=3){
        a.fromBufferAttribute(p,i);b.fromBufferAttribute(p,i+1);d.fromBufferAttribute(p,i+2);
        n.subVectors(b,a).cross(d.sub(a)).normalize();
        // Face windings vary; the visible side is the one out of the wall (+Z) or up.
        if(n.dot(outward)<0)n.negate();
        const color=n.applyMatrix3(normalMatrix).normalize().dot(toLight)>.02?lit:unlit;
        for(let k=0;k<3;k++)colors.set([color.r,color.g,color.b],(i+k)*3);
      }
      g.setAttribute('color',new T.BufferAttribute(colors,3));
      mesh.geometry.dispose();mesh.geometry=g;old.add(mesh.material);mesh.material=/^Recessed wall backplane/.test(mesh.name)?backplane:material;
    });
  }
  for(const m of old)m.dispose();
}

export function outsideSceneEnabled(search=globalThis.location?.search??''){
  return !!import.meta.env?.DEV&&new URLSearchParams(search).get('outsideScene')==='1';
}

/** Adds tunnel and study to the arena group. Returns them and the ground cutouts beneath them. */
export function attachOutsideArenaScene(arena,placement=OUTSIDE_ARENA_PLACEMENT){
  const scene=createOutsideArenaScene(OUTSIDE_ARENA_REVIEW_WALL);
  scene.name='Outside arena study (development review)';
  // Study +Z (away from its wall, across the apron) becomes arena +X.
  scene.rotation.y=Math.PI/2;
  scene.position.set(placement.wallFaceXMeters-OUTSIDE_ARENA_FLOOR.wallZ,0,placement.doorwayZMeters);
  arena.add(scene);
  // The apron's orange grid strips sit millimetres above the floor; offset depth to stop flicker.
  scene.traverse(o=>{if(o.isMesh&&/grid line/.test(o.name))Object.assign(o.material,{polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-4});});
  // The same wall on the pit floor's other three sides; the far one has a second doorway.
  const pf=OUTSIDE_ROUTE.pitFloor,x0=placement.wallFaceXMeters,x1=x0+pf.depthMeters,zc=placement.doorwayZMeters;
  const walls=[];
  for(const [width,x,z,yaw,name,doorway] of [
    [pf.widthMeters+2*pf.wallDepthMeters,x1,zc,-Math.PI/2,'Pit floor far wall',true], // second exit, opposite the tunnel doorway
    [pf.depthMeters,(x0+x1)/2,zc-pf.widthMeters/2,0,'Pit floor side wall (-Z)',false],
    [pf.depthMeters,(x0+x1)/2,zc+pf.widthMeters/2,Math.PI,'Pit floor side wall (+Z)',false],
  ]){
    const wall=createOutsideArenaWall(OUTSIDE_ARENA_REVIEW_WALL,{widthMeters:width,doorway});
    wall.name=name;wall.position.set(x,0,z);wall.rotation.y=yaw;arena.add(wall);walls.push(wall);
  }
  applyPitFloorWallColors([scene.children[1],...walls]);
  const tunnel=attachExitTunnel(arena);
  const depth=OUTSIDE_ARENA_FLOOR.apronDepthMeters,t=OUTSIDE_ROUTE.tunnel;
  // Ground cutouts (world x/z centre, half extents): the apron, and under the tunnel block.
  const footprints=[
    {x:arena.position.x+placement.wallFaceXMeters+depth/2,z:arena.position.z+placement.doorwayZMeters,halfX:depth/2,halfZ:OUTSIDE_ARENA_FLOOR.widthMeters/2},
    {x:arena.position.x+(t.startXMeters+t.endXMeters)/2,z:arena.position.z+placement.doorwayZMeters,halfX:(t.endXMeters-t.startXMeters)/2+t.shellMeters,halfZ:t.widthMeters/2+t.shellMeters},
  ];
  return {scene,tunnel,walls,footprints};
}
export function disposeOutsideArenaScene({scene,tunnel,walls}){
  for(const root of [scene,...walls]){root.removeFromParent();disposeOutsideArenaFloor(root);}
  disposeExitTunnel(tunnel);
}
