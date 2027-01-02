// The film's I/O tower: its measurements (assets/source/models/io-tower/NOTES.md) and what of it
// vehicles and shots meet in the middle of Clu's maze (labyrinth-maze.js).
// Unit: its trough's radius at the top. +Y up, the ground at 0, the open front towards +Z, z = 0 at the trough's back.
export const IO_TOWER=Object.freeze({
 meters:142,                       // the unit; the film gives only proportions
 height:1.2,                       // at least 1.11 shows in the canyon; its foot is never seen there
 flare:.261,                       // how much wider the trough is, a unit higher
 wall:.0909,fin:.052,              // the shell's thickness; half the fin's
 front:.7227,lean:.4369,           // the shell's front edges at the top: how far out, and how much farther a unit higher
 finFront:.7066,finLean:.5176,     // the fin's
 shelfDown:.3479,shelfEdge:.4482,shelfThick:.007,   // below the top; its straight edge; so thin that it ends in points
 beam:Object.freeze({front:.7226,lean:.5176,radius:.0085}),   // just before the fin's front edge and parallel to it
});
/** How wide the trough is at a height, and how far its middle is from its back. */
export const troughRadius=y=>1+IO_TOWER.flare*(y-IO_TOWER.height);
/** A point of the shell at height y: k from -1 to 1 across, from one front edge to the other; `more` out from the trough. */
export function shellPoint(y,k,more){
 const T=IO_TOWER,R=troughRadius(y),r=R+more,a=k*Math.acos(Math.max(-1,1-(T.front+T.lean*(y-T.height)+more)/r));
 return [r*Math.sin(a),y,R-r*Math.cos(a)];
}
/** The beam's middle at a height. */
export const beamPoint=y=>[0,y,IO_TOWER.beam.front+IO_TOWER.beam.lean*(y-IO_TOWER.height)];
// In the maze: a little smaller than the model, so that Recognizers flying round it clear its leaning wings.
export const MAZE_TOWER=Object.freeze({meters:120,hullHeight:.05,beamMeters:3000});   // the unit there, m; its outline is taken at that height, units
/** What vehicles meet: outlines [[x, z], …] and a height, in meters from the trough's back; upright, though it leans out above. */
export function towerWalls(){
 const {meters:M,hullHeight:y}=MAZE_TOWER,T=IO_TOWER,N=10,height=T.height*M,span=Array.from({length:2*N+1},(_,i)=>i/N-1);
 const at=([x,,z])=>[x*M,z*M],f=T.finFront+T.finLean*(y-T.height);
 return [{height,outline:[...span.map(k=>at(shellPoint(y,k,T.wall))),...[...span].reverse().map(k=>at(shellPoint(y,k,0)))]},
  {height,outline:[[-T.fin,-.02],[T.fin,-.02],[T.fin,f],[-T.fin,f]].map(([x,z])=>[x*M,z*M])}];
}
