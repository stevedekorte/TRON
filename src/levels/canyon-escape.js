// The film's canyon escape (0:44:51–0:47:02), placed on the Grid in Clu's game so
// the tank can drive through it. Geometry from Astra's research model
// (assets/source/models/canyon-escape/build_canyon.py, NOTES.md), ported here for
// collision and ground; the model itself is drawn by src/rendering/canyon-escape.js.
//
// The canyon is a mesa: its roads are at the Grid's level (y = 0), between walls
// 26–62 m high, but along the plateau, the ledge and the long wall they run beside
// cliffs. So the canyon stands in a pit cut into the Grid, 48 m deep, with the
// plateau's lower grid 25 m down inside it. The entrance (the corridor) and the
// exit (the long wall's road) meet the pit's edge, level with the Grid. Driving off
// a cliff or the pit's edge is fatal (src/simulation/falls.js). The nineteen wells
// in the plateau are narrower than a tank, which bridges them, so they don't count
// as ground here; they are drawn.
//
// Frames:
// - survey (x, y): the build script's, metres; the corridor's open end is at (46, 390),
//   the route runs towards -y.
// - local (X, S): X = 46 - x, S = 390 - y. The entrance is at the origin and the
//   route starts along +S. This is the model's frame (glTF X, and -Z = S).
// - world (x, s): local turned by `angle` about the site (like a maze instance).
import {createOutlineMaze} from './outline-maze.js';
import {terrainHit,terrainNormal} from './terrain.js';

const rect=(x0,y0,x1,y1)=>[[x0,y0],[x1,y0],[x1,y1],[x0,y1]];
const GATE=[46,390];
export const toLocal=([x,y])=>[GATE[0]-x,GATE[1]-y];

// The pit (survey): from the long wall's open end (x = -462) to the basin's far wall,
// and from the basin's back wall to the corridor's open end (y = 390).
export const PIT=Object.freeze({x0:-462,y0:-48,x1:176,y1:390,depth:48});
export const BASIN_DEPTH=25,SHELF_DEPTH=8.5;

// Road surfaces at y = 0.
const A=[0,0],B=[13.5,-20],C=[35.5,-20],D=[35.5,0],E=[-3,0],Q=[2.16,-3.2],I=[13.5*13/20,-13];
export const DECKS=Object.freeze([
 rect(38,294,54,390),                                   // corridor
 rect(30,134,62,294),                                   // tank canyon (with the crossing)
 rect(12,36,70,134),                                    // the open court (approach)
 [[-60,0],A,B,C,D,[120,0],[120,36],[-60,36]],           // the plateau and its projecting end
 [[-280,24],[-60,24],[-60,36],[-268,36],[-268,240],[-280,240]],   // the ledge
 rect(-318,240,-268,260),                               // the turn by the sloped block
 rect(-462,240,-318,260),                               // the long wall's road
]);
// The triangular shelf on the cliff, 8.5 m down, and the lower grid's bed, 25 m down.
export const SHELF=Object.freeze([E,Q,A]);
export const BASIN=Object.freeze([[-64,-44],[172,-44],[172,0],[-64,0]]);

// Solid walls (survey outline, height). Heights above the mazes' 54 m are capped
// there for collision (sight and shots above that pass), but drawn full height.
const walls=[];
const wall=(outline,height)=>walls.push({outline,height});
// Corridor.
wall(rect(34,294,38,390),34);wall(rect(54,294,58,390),34);
// Tank canyon: its walls, the jambs at the crossing, and the piers.
wall(rect(25,134,30,294),62);wall(rect(62,134,67,294),62);
wall(rect(30,232,38,255),36);wall(rect(54,232,62,255),36);
for(let y=140;y<=230;y+=14){wall(rect(30,y,31.5,y+2),57);wall(rect(60.5,y,62,y+2),57);}
// The open court: walls, its corner returns, the central stepped block, piers.
wall(rect(9,39,12,134),46);wall(rect(70,39,73,134),46);
wall(rect(12,134,25,137),46);wall(rect(67,134,70,137),46);
wall([[36,70],[56,70],[56,92],[54,92],[54,94],[52,94],[52,95],[50,95],[50,96],[38,96],[38,97],[37,97],[37,94],[36,94]],52);
for(const y of [47,63,79,95,111]){wall(rect(12,y,13.5,y+2),57);wall(rect(68.5,y,70,y+2),57);}
// The plateau's back wall, open between x = 20 and 42 into the court.
wall(rect(-60,36,20,39),48);wall(rect(42,36,120,39),48);
// The lower grid's far wall (it stands 23 m above the Grid).
wall(rect(-60,-44,168,-40),23);
// The ledge's inner wall (an L), the turn, the sloped block and the long wall.
wall([[-268,36],[-60,36],[-60,39],[-265,39],[-265,240],[-268,240]],60);
wall(rect(-268,240,-265,260),60);wall(rect(-318,260,-265,264),26);
wall(rect(-309,254,-297.75,260),5);
wall(rect(-462,260,-318,264),26);
export const WALL_OUTLINES=Object.freeze(walls);

function inside(poly,x,y){
 let c=false;
 for(let i=0,j=poly.length-1;i<poly.length;j=i++){const [xi,yi]=poly[i],[xj,yj]=poly[j];if((yi>y)!==(yj>y)&&x<(xj-xi)*(y-yi)/(yj-yi)+xi)c=!c;}
 return c;
}
/** Ground height at a survey point: 0 on the roads (and outside the pit), lower in the pit. */
export function surveyHeight(x,y){
 if(x<PIT.x0||x>PIT.x1||y<PIT.y0||y>PIT.y1)return 0;
 for(const d of DECKS)if(inside(d,x,y))return 0;
 for(const w of walls)if(inside(w.outline,x,y))return 0;   // walls stand on the deck
 if(inside(SHELF,x,y))return -SHELF_DEPTH;
 if(inside(BASIN,x,y))return -BASIN_DEPTH;
 return -PIT.depth;
}

// The source for maze-world (like a maze: walls in its own frame, plus GROUND).
// Its frame is local (X, S) above; createOutlineMaze takes pixel outlines, so pixels
// are local metres offset to keep them positive.
const HALF=[540,470];
const pixel=([x,y])=>{const [X,S]=toLocal([x,y]);return [X+HALF[0],HALF[1]-S];};
const maze=createOutlineMaze({
 shapes:walls.map(({outline,height})=>({hidden:true,height:Math.min(54,height),outline:outline.map(pixel)})),
 size:[HALF[0]*2,HALF[1]*2],metersPerPixel:1,gridSize:16,
});
export const {WALLS,insideWall,closestWallPoint,wallIntersection,nearbyWalls}=maze;
const toSurvey=(X,S)=>[GATE[0]-X,GATE[1]-S];
const heightAt=(X,S)=>surveyHeight(...toSurvey(X,S));
// The pit in local (X, S).
const pitLocal=[toLocal([PIT.x1,PIT.y1]),toLocal([PIT.x0,PIT.y0])];
export const PIT_LOCAL=Object.freeze({minX:pitLocal[0][0],maxX:pitLocal[1][0],minS:pitLocal[0][1],maxS:pitLocal[1][1]});
const centre={x:(PIT_LOCAL.minX+PIT_LOCAL.maxX)/2,s:(PIT_LOCAL.minS+PIT_LOCAL.maxS)/2};
export const GROUND=Object.freeze({
 center:centre,radius:Math.hypot(PIT_LOCAL.maxX-centre.x,PIT_LOCAL.maxS-centre.s)+1,maxHeight:0,
 heightAt,
 surfaceHit:(a,b)=>terrainHit(heightAt,a,b,{minHeight:-PIT.depth,maxHeight:0}),
 sightHit:(a,b)=>terrainHit(heightAt,a,b,{minHeight:-PIT.depth,maxHeight:0,lift:.4}),
 normalAt:(X,S)=>terrainNormal(heightAt,X,S),
});

/** Each placed canyon's pit on the Grid, as an axis-aligned world rectangle in three's x, z (centre, half sizes): the floor is cut away there. */
export function pitFootprints(world){
 return (world.features||[]).filter(f=>f.kind==='canyonEscape').map(f=>{
  const corners=[[PIT.x0,PIT.y0],[PIT.x1,PIT.y0],[PIT.x1,PIT.y1],[PIT.x0,PIT.y1]].map(c=>{const [X,S]=toLocal(c);return world.toWorld({x:X,s:S},f);});
  const xs=corners.map(p=>p.x),zs=corners.map(p=>-p.s);
  return {x:(Math.min(...xs)+Math.max(...xs))/2,z:(Math.min(...zs)+Math.max(...zs))/2,halfX:(Math.max(...xs)-Math.min(...xs))/2,halfZ:(Math.max(...zs)-Math.min(...zs))/2};
 });
}
