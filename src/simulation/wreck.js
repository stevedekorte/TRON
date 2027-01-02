// The wrecked Recognizer in one of the large clearings of Clu's maze, another each game
// (levels/labyrinth-maze.js WRECK_SITES). Alan-1's message shows the way to it (io-tower.js). Clu drives
// up to it and leaves his tank; a round wall rises about it, as of the pit in the film, and it comes together in
// there (src/canyon/opening.js draws it so). Then the wall sinks and he flies it (recognizer-pilot.js), out of
// the maze and into the canyons (levels/canyon-mouth.js), where RECOGNIZER goes on (src/game/story.js).
import {seededRandom} from '../game/random.js';
import {RECOGNIZER_TINTS} from '../game/recognizer-appearance.js';
import {attachWorld,worldFor} from '../levels/scenario.js';
import {CANYON_MOUTH,mouthOf,intoCanyon} from '../levels/canyon-mouth.js';
import {OPENING,risen} from '../canyon/opening.js';
import {CRUSH} from './crush.js';
export const WRECK=Object.freeze({
 heapMeters:21,                 // how far its blocks lie from the middle (src/canyon/opening.js, pile)
 reachMeters:27,                // Clu's tank stops here and he gets out
 keepOutMeters:31,              // enemy tanks go round it
 gateMeters:34,                 // where Bit leads to, from the middle
 wallSeconds:1.5,               // the round wall rises; then the Recognizer
 wall:Object.freeze({height:60,most:106,least:60,clear:4,sinkFrom:1.6,sinkSeconds:2.2}),   // m; its radius: as the clearing allows; it sinks from so long before the end, s
 skipAfter:.6,                  // FIRE or ENTER cuts it short, s
 halfHeight:7.5,halfWidth:9.19, // of the canyons' craft
 hullHalfWidth:11.7,            // of the maze's, to whose size it grows
});
export const RISE_SECONDS=WRECK.wallSeconds+OPENING.seconds;
const GROWN=WRECK.hullHalfWidth/WRECK.halfWidth;
/** The wreck for a world that has one, or null. `seed`: the game's. */
export function createWreck(world,seed=0){
 const sites=world?.MAZE_INSTANCES?.find(m=>m.wreckSites)?.wreckSites;if(!sites)return null;
 const site=Math.floor(seededRandom(Math.imul(seed^0x57a1,0x9e3779b1)>>>0)()*sites.length),W=WRECK.wall;
 let clear=W.least;while(clear<W.most+W.clear&&world.freePosition(sites[site].x,sites[site].s,clear+1))clear++;
 return {...sites[site],site,radius:Math.max(W.least,clear-W.clear),reachedAt:null,flownAt:null,craft:null};
}
export const wreckReached=run=>run.wreck?.reachedAt!=null;
/** It is coming together: nobody steers anything meanwhile. */
export const wreckRising=run=>wreckReached(run)&&run.wreck.flownAt==null;
/** The Recognizer made of it, while there is one. */
export const wreckCraft=run=>run.wreck?.craft==null?null:run.recognizers.find(e=>e.id===run.wreck.craft&&e.state!=='destroyed')??null;
/** The Recognizer Clu flies once the wreck's has flown: that one, or another should it be lost. */
export const flownCraft=run=>run.wreck?.flownAt!=null&&run.pilot?run.recognizers.find(e=>e.id===run.pilot.id&&e.state!=='destroyed')??null:null;
/** Since it began to come together, s; the wall's part of that taken off: the opening's own time. */
export const openingTime=run=>run.wreck.flownAt!=null?OPENING.seconds:Math.max(0,run.time-run.wreck.reachedAt-WRECK.wallSeconds);
/** How much larger than in its own game it is: in the maze as large as the others, in the canyon as there. */
export function craftScale(run,e){
 const t=Math.min(1,openingTime(run)/8),m=mouthOf(run.world),in_=m?Math.max(0,Math.min(1,intoCanyon(m,e).along/CANYON_MOUTH.crossing)):0;
 return 1+(GROWN-1)*t*t*(3-2*t)*(1-in_);
}
const standing=t=>risen(t).y*GROWN+CRUSH.soleHeight-WRECK.halfHeight*GROWN;
function board(run){
 const w=run.wreck,mouth=mouthOf(worldFor(run)),yaw=mouth?Math.atan2(-(mouth.x-w.x),mouth.s-w.s):0,id=1+Math.max(-1,...run.recognizers.map(e=>e.id));
 run.recognizers.push(attachWorld({x:w.x,s:w.s,y:standing(0),yaw,id,own:true,role:'patrol',mazeId:0,state:'piloted',piloted:true,dormant:false,health:3,hit:0,vx:0,vs:0,vy:0,yawVelocity:0,seed:run.seed>>>0,alertUntil:0,
  targetGone:false,neutralizationSent:false,attack:null,fold:0,nextAttack:0,memory:null,canSee:false,goal:null,goalUntil:0,nextSense:0,nextRadio:0,lastBroadcast:-Infinity,searchIndex:0,
  tintColor:RECOGNIZER_TINTS.red,pilotSpeed:0,pilotSlide:0,pilotTurn:0,pilotAcceleration:0,stomp:null},worldFor(run)));
 w.craft=id;run.pilot={id,since:run.time};run.leaveWasDown=run.stompWasDown=true;
}
/** Clu at the wreck: his tank stops, it comes together, and he has it. `skip`: at once. */
export function updateWreck(run,skip=false){
 const w=run.wreck;if(!w||run.playerVehicle==='cycle')return;
 if(w.reachedAt==null){
  if(run.crushed||run.pilot||run.teleport||run.raised||Math.hypot(run.x-w.x,run.s-w.s)>WRECK.reachMeters)return;
  w.reachedAt=run.time;run.speed=0;run.cruiseThrottle=false;run.turboRemaining=0;
  board(run);run.events.push({type:'wreckReached',x:w.x,s:w.s});
 }
 const e=wreckCraft(run),within=!!e&&run.pilot?.id===e.id;
 // While he is in it his tank stands at the rubble, and nothing happens to it.
 if(within!==!!w.within){w.within=within;run.inspection=within;}
 if(w.flownAt==null&&e){
  if(skip&&run.time-w.reachedAt>WRECK.skipAfter||run.time-w.reachedAt>=RISE_SECONDS)w.flownAt=run.time;
  e.y=standing(openingTime(run));e.fold=0;
 }
}
/** How high a craft's middle may be there, over the canyon and before its mouth; Infinity elsewhere. And whether its legs have room. */
export function canyonCeiling(world,e){
 const m=mouthOf(world),C=CANYON_MOUTH.ceiling;if(!m)return Infinity;
 const {along,off}=intoCanyon(m,e);if(along<C.from||along>900||Math.abs(off)>24)return Infinity;
 const k=Math.min(1,(along-C.from)/(C.to-C.from)),low=C.center-WRECK.halfHeight+CRUSH.soleHeight;
 return low+(1-k)*94;
}
/** Clu is in the canyon, far enough that its own game takes over. */
export function inCanyon(run){
 const e=flownCraft(run),m=e&&mouthOf(worldFor(run));if(!m)return false;
 const {along,off}=intoCanyon(m,e);return along>=CANYON_MOUTH.crossing&&along<700&&Math.abs(off)<26&&e.y-CRUSH.soleHeight<46;
}
/** From the craft to the canyon's mouth: {meters, turn: to the right, rad}, or null once in it. */
export function wayToCanyon(run){
 const e=flownCraft(run),m=mouthOf(worldFor(run));if(!e||!m||intoCanyon(m,e).along>0)return null;
 const dx=m.x-e.x,ds=m.s-e.s,bearing=Math.atan2(-dx,ds),d=bearing-e.yaw;return {meters:Math.hypot(dx,ds),turn:-Math.atan2(Math.sin(d),Math.cos(d))};
}
