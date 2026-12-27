// The light-cycle arena's walls in Clu's game: solid to tanks, shots, sight and
// low-flying Recognizers. (The cycles have their own walls, which can be breached:
// shared/simulation/config/arena-breaches.js.) A placed feature like the canyon escape
// (maze-world.js): four hidden walls, since the arena draws itself (src/rendering/arena.js).
import {arenaSite,ARENA_PLACEMENT} from '../../shared/simulation/levels/arena.js';
import {ARENA_WALL} from '../../shared/simulation/config/arena-breaches.js';
import {createOutlineMaze} from './outline-maze.js';

export const ARENA_WALL_HEIGHT=60;   // m, the model's
const {innerMeters:I,outerMeters:O}=ARENA_WALL,H=ARENA_PLACEMENT.halfWidthMeters;
const rect=(x0,y0,x1,y1)=>[[x0,y0],[x1,y0],[x1,y1],[x0,y1]].map(([x,y])=>[x+H,y+H]);
const walls=createOutlineMaze({
 shapes:[rect(-O,-O,O,-I),rect(-O,I,O,O),rect(-O,-I,-I,I),rect(I,-I,O,I)].map(outline=>({hidden:true,height:ARENA_WALL_HEIGHT,outline})),
 size:[H*2,H*2],metersPerPixel:1,gridSize:2,
});
export const {WALLS,insideWall,closestWallPoint,wallIntersection,nearbyWalls}=walls;

/** The arena as a feature of a world with these placed mazes, or none. */
export function arenaFeatures(source,instances){
 const site=arenaSite({MAZE_INSTANCES:instances});
 return site?[{id:'arena',kind:'cycleArena',source,x:site.x,s:site.s,angle:0}]:[];
}
