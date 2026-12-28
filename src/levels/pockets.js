// The labyrinth's walled-off places (Clu's game): no corridor leads in, only a lift down from the
// walls' tops (`pocket` in high-road.js). What waits in them is rolled anew each game (dead-ends.js).
// In the labyrinth's own coordinates (m; x, s). Each spot's yaw faces the way out, as a dead end's.
// Two of them are in the traced map; one is carved out of a thick wall (`carved`: x0, x1, s0, s1).
const pocket=(name,carved,...spots)=>Object.freeze({name,carved,spots:Object.freeze(spots.map(([x,s,yaw])=>Object.freeze({x,s,yaw})))});
export const POCKETS=Object.freeze([
 pocket('yard',[745,812,-311,-259],[799,-285,Math.PI/2]),          // in the east, behind the lift there
 pocket('long room',null,[679,602,Math.PI],[679,531,0]),              // in the north-east: its two ends
 pocket('small room',null,[-901.2,937,Math.PI]),                      // in the north-west
]);
