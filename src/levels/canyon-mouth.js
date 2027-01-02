// Where the canyons begin in Clu's game: the first of RECOGNIZER's canyons (src/canyon/generate.js) stands
// outside the maze's western edge. Clu flies into it, and that game goes on from the same place in it
// (src/game/story.js). `along`: metres from its mouth into it; `off`: from its middle line.
import {canyon,CRAFT} from '../canyon/generate.js';
import {createOutlineMaze} from './outline-maze.js';
export const CANYON_MOUTH=Object.freeze({
 seed:10,dir:'E',                // a straight one: nothing to run into on the way from one game to the other
 fromMaze:330,middle:-2,         // the mouth: m west of the maze's walls; its s from the maze's middle
 heading:Math.PI,                // the way in, as an angle from +x: west
 wall:14,                        // thickness of its walls, for what touches them
 portal:Object.freeze({wide:46,deep:26,over:10}),     // the two blocks beside the mouth
 ceiling:Object.freeze({from:-280,to:-20,center:37.5,fall:40}),   // from there to there a craft is brought down from over the maze to that height; m/s
 crossing:170,                   // that far in, the other game takes over
 warmMeters:1500,                // it is made ready from there
});
export const canyonPiece=()=>canyon(CANYON_MOUTH.seed,0,0,CANYON_MOUTH.dir);
let made=null;
const plan=()=>{
 if(made)return made;
 const piece=canyonPiece(),[a,...rest]=piece.line,b=rest.at(-1),angle=CANYON_MOUTH.heading-Math.atan2(b.s-a.s,b.x-a.x),length=Math.hypot(b.x-a.x,b.s-a.s),u={x:(b.x-a.x)/length,s:(b.s-a.s)/length};
 const HALF=Math.ceil(length)+200,pixel=p=>[p.x-a.x+HALF,HALF-(p.s-a.s)],shapes=[];
 const strip=(p,q,out,d)=>shapes.push({hidden:true,height:54,outline:[p,q,{x:q.x+out.x*d,s:q.s+out.s*d},{x:p.x+out.x*d,s:p.s+out.s*d}].map(pixel)});
 for(const side of [piece.left,piece.right])for(let i=0;i<side.length-1;i++){
  const p=side[i],q=side[i+1],m=piece.line[i],l=Math.hypot(q.x-p.x,q.s-p.s);let n={x:(q.s-p.s)/l,s:-(q.x-p.x)/l};
  if(n.x*(p.x-m.x)+n.s*(p.s-m.s)<0)n={x:-n.x,s:-n.s};strip(p,q,n,CANYON_MOUTH.wall);
 }
 const P=CANYON_MOUTH.portal,blocks=[piece.left[0],piece.right[0]].map(p=>{
  const l=Math.hypot(p.x-a.x,p.s-a.s),n={x:(p.x-a.x)/l,s:(p.s-a.s)/l},at=(out,back)=>({x:p.x+n.x*out-u.x*back,s:p.s+n.s*out-u.s*back}),points=[at(0,0),at(P.wide,0),at(P.wide,P.deep),at(0,P.deep)];
  shapes.push({hidden:true,height:54,outline:points.map(pixel)});return {points,y0:0,y1:piece.height+P.over};
 });
 return made={piece,a,u,angle,length,blocks,source:createOutlineMaze({shapes,size:[HALF*2,HALF*2],metersPerPixel:1,gridSize:16})};
};
/** For a world with the labyrinth alone (levels/scenario.js). */
export function canyonMouthFeatures(instances){
 const m=instances.find(m=>m.kind==='labyrinth');if(!m||instances.length!==1)return [];
 const west=Math.min(...m.walls.map(w=>w.minX)),{source,angle}=plan();
 return [{id:'canyonMouth',kind:'canyonMouth',source,x:west-CANYON_MOUTH.fromMaze,s:m.s+CANYON_MOUTH.middle,angle}];
}
export const mouthOf=world=>world?.canyonMouth===undefined&&world?world.canyonMouth=world.features?.find(f=>f.kind==='canyonMouth')??null:world?.canyonMouth??null;
/** The ground it covers, where the maze's own floor is left out: {x, s, halfX, halfS}. It runs straight west. */
export function canyonGround(world){const m=mouthOf(world);return m&&{x:m.x-plan().length/2,s:m.s,halfX:plan().length/2,halfS:canyonPiece().line[0].width/2+2};}
/** The canyon, the blocks at its mouth and its first point, in its own game's places. */
export const mouthPlan=()=>{const {piece,a,blocks,angle}=plan();return {piece,a,blocks,angle};};
/** Where a place is as seen from the mouth: {along, off}. */
export function intoCanyon(mouth,p){
 const c=Math.cos(CANYON_MOUTH.heading),n=Math.sin(CANYON_MOUTH.heading),dx=p.x-mouth.x,ds=p.s-mouth.s;
 return {along:dx*c+ds*n,off:-dx*n+ds*c};
}
/** A craft's place, heading and speed in the canyons' own game. `soles`: how high its feet are, m. */
export function toCanyonGame(mouth,e,soles){
 const {a}=plan(),c=Math.cos(-mouth.angle),n=Math.sin(-mouth.angle),dx=e.x-mouth.x,ds=e.s-mouth.s;
 return {x:a.x+c*dx-n*ds,s:a.s+n*dx+c*ds,y:soles+CRAFT.halfHeight,yaw:e.yaw-mouth.angle,speed:e.pilotSpeed||0,slide:e.pilotSlide||0,turn:e.pilotTurn||0};
}
