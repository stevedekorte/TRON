import {createOutlineMaze} from './outline-maze.js';
import {cutNotches} from './high-road.js';
import {SHAPES,BLUEPRINT_SIZE,METERS_PER_PIXEL} from './labyrinth-outlines.js';
import {MCP_TOWER_COLLISION} from './mcp-tower-collision.js';
import {MCP_TOWER_SCALE,MCP_PLINTH,plinthWalls,plinthHeight,plinthGroundHit,plinthNormal} from './mcp-plinth-ground.js';
// Measured center of the circular courtyard in the source blueprint, not image center.
const COURTYARD_PIXEL=[724,514];
// The MCP's tower stands in the courtyard (src/rendering/mcp-tower.js). Tanks can
// drive up its plinth: the stepped disc all round and the two ramps beside the
// gate (the ground in mcp-plinth-ground.js, exported here as GROUND). Unrendered
// walls stand for the drum and the chamber's wall, the shoulders above the gate
// and kerbs along the ramps. The gate on the -s side (towards the maze entrance)
// leads into a chamber under the tower, where the beam reaches the floor: that
// is where CLU stops to transfer data.
// The carrier's shuttle lands on a low pad in the courtyard, on the far side of
// the tower from the gate (src/game/shuttle-flights.js). The pad is solid for
// vehicles but only `height` tall, so shots and sight pass over it.
export const SHUTTLE_PAD=Object.freeze({x:0,z:-165,width:22,depth:14,height:.6});
export const MCP_TOWER=Object.freeze({plinthRadius:MCP_PLINTH.rim,scale:MCP_TOWER_SCALE,
 entrance:Object.freeze({x:0,z:MCP_TOWER_COLLISION.entrance.z*MCP_TOWER_SCALE,width:MCP_TOWER_COLLISION.entrance.width*MCP_TOWER_SCALE}),shuttlePad:SHUTTLE_PAD});
// Tower frame (x, z; +z towards -s) to blueprint pixels.
const towerPixel=([x,z])=>[COURTYARD_PIXEL[0]+x/METERS_PER_PIXEL,COURTYARD_PIXEL[1]+z/METERS_PER_PIXEL];
const padOutline=({x,z,width,depth})=>[[x-width/2,z-depth/2],[x+width/2,z-depth/2],[x+width/2,z+depth/2],[x-width/2,z+depth/2]];
const TOWER_FOOTPRINT=[...plinthWalls().map(({outline,height})=>({hidden:true,height,outline:outline.map(towerPixel)})),
 {hidden:true,height:SHUTTLE_PAD.height,outline:padOutline(SHUTTLE_PAD).map(towerPixel)}];
const mazeOf=shapes=>createOutlineMaze({shapes:[...shapes,...TOWER_FOOTPRINT],size:BLUEPRINT_SIZE,metersPerPixel:METERS_PER_PIXEL,gridSize:144});
export const {WALL_HEIGHT,HALF,FLOOR_HALF,SIZE,CELL,BASIS,gridToWorld,worldToGrid,pixelToWorld,cellAt,cellCenter,WALLS,insideWall,nearbyWalls,wallAt,closestWallPoint,freePosition,GRID,solidCell,OPEN_CELLS,wallIntersection,lineOfSight}=mazeOf(SHAPES);
/** This maze with pieces cut out of its walls (the lifts of high-road.js): what to use in place of the exports above. */
export const withNotches=rects=>mazeOf(cutNotches(SHAPES,rects,({x,s})=>[BLUEPRINT_SIZE[0]/2+x/METERS_PER_PIXEL,BLUEPRINT_SIZE[1]/2-s/METERS_PER_PIXEL]));

export const COURTYARD_CENTER=pixelToWorld(COURTYARD_PIXEL);
// Where CLU stops to transfer data: in the tower's beam, inside the chamber.
export const BEAM_POSITION=Object.freeze({x:COURTYARD_CENTER.x+MCP_TOWER_COLLISION.beam.x,s:COURTYARD_CENTER.s-MCP_TOWER_COLLISION.beam.z});
export const PATROLS=Object.freeze({groundCount:24,groundSpawnSectors:8,airCount:6,innerRadiusFraction:.32,outerRadiusFraction:.78});
// The plinth's ground, in this maze's coordinates (x, s; y up). The tower frame
// is x = x - centre.x, z = centre.s - s.
const towerPoint=p=>({x:p.x-COURTYARD_CENTER.x,z:COURTYARD_CENTER.s-p.s,y:p.y});
export const GROUND=Object.freeze({
 center:COURTYARD_CENTER,radius:MCP_PLINTH.radius,maxHeight:MCP_PLINTH.maxHeight,
 heightAt:(x,s)=>plinthHeight(x-COURTYARD_CENTER.x,COURTYARD_CENTER.s-s),
 /** Where a segment first passes below the ground (t in 0–1), or null. */
 surfaceHit:(a,b)=>plinthGroundHit(towerPoint(a),towerPoint(b)),
 /** The same for a sight line between things standing on the ground: the ends are raised clear of it first. */
 sightHit:(a,b)=>plinthGroundHit(towerPoint(a),towerPoint(b),{lift:.4}),
 normalAt:(x,s)=>{const n=plinthNormal(x-COURTYARD_CENTER.x,COURTYARD_CENTER.s-s);return {x:n.x,y:n.y,s:-n.z};},
});
