import {createOutlineMaze} from './outline-maze.js';
import {SHAPES,BLUEPRINT_SIZE,METERS_PER_PIXEL} from './labyrinth-outlines.js';
import {MCP_TOWER_COLLISION} from './mcp-tower-collision.js';
// Measured center of the circular courtyard in the source blueprint, not image center.
const COURTYARD_PIXEL=[724,514];
// The MCP's tower stands in the courtyard (src/rendering/mcp-tower.js). Its plinth
// is solid for every vehicle, as unrendered walls (the convex pieces in
// mcp-tower-collision.js), except for a gate on the -s side (towards the maze
// entrance) leading into a chamber under the tower, where the beam reaches the
// floor: that is where CLU stops to transfer data.
// The carrier's shuttle lands on a low pad in the courtyard, on the far side of
// the tower from the gate (src/game/shuttle-flights.js). The pad is solid for
// vehicles but only `height` tall, so shots and sight pass over it.
export const SHUTTLE_PAD=Object.freeze({x:0,z:-89,width:22,depth:14,height:.6});
export const MCP_TOWER=Object.freeze({plinthRadius:70,entrance:MCP_TOWER_COLLISION.entrance,shuttlePad:SHUTTLE_PAD});
// Tower frame (x, z; +z towards -s) to blueprint pixels.
const towerPixel=([x,z])=>[COURTYARD_PIXEL[0]+x/METERS_PER_PIXEL,COURTYARD_PIXEL[1]+z/METERS_PER_PIXEL];
const padOutline=({x,z,width,depth})=>[[x-width/2,z-depth/2],[x+width/2,z-depth/2],[x+width/2,z+depth/2],[x-width/2,z+depth/2]];
const TOWER_FOOTPRINT=[...MCP_TOWER_COLLISION.solids.map(solid=>({hidden:true,outline:solid.map(towerPixel)})),
 {hidden:true,height:SHUTTLE_PAD.height,outline:padOutline(SHUTTLE_PAD).map(towerPixel)}];
export const {WALL_HEIGHT,HALF,FLOOR_HALF,SIZE,CELL,BASIS,gridToWorld,worldToGrid,pixelToWorld,cellAt,cellCenter,WALLS,insideWall,nearbyWalls,wallAt,closestWallPoint,freePosition,GRID,solidCell,OPEN_CELLS,wallIntersection,lineOfSight}=createOutlineMaze({shapes:[...SHAPES,...TOWER_FOOTPRINT],size:BLUEPRINT_SIZE,metersPerPixel:METERS_PER_PIXEL,gridSize:144});

export const COURTYARD_CENTER=pixelToWorld(COURTYARD_PIXEL);
// Where CLU stops to transfer data: in the tower's beam, inside the chamber.
export const BEAM_POSITION=Object.freeze({x:COURTYARD_CENTER.x+MCP_TOWER_COLLISION.beam.x,s:COURTYARD_CENTER.s-MCP_TOWER_COLLISION.beam.z});
export const PATROLS=Object.freeze({groundCount:24,groundSpawnSectors:8,airCount:6,innerRadiusFraction:.32,outerRadiusFraction:.78});
