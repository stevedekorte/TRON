// Now and then an enemy tank on patrol takes a lift up to the walls' tops (levels/high-road.js),
// drives round there, also over the bridges, and comes down again.
//
// `e.outing` is {lift, phase, since, ...}. On the ground ('approach') it drives like any
// patrol (ground-tanks.js); from the lift's foot on, its height is `e.groundY` and it drives
// from point to point by what this file says:
//   approach → board → up → off → roam → return → enter → down → leave
// A lift is held for it while it gets on, rides and gets off; otherwise Clu comes first
// (lifts.js). Seeing Clu ends an approach. Up there it stops and fires at him; when it only
// hears of him it comes down.
import {worldFor} from '../levels/scenario.js';
import {fromMouth} from '../levels/high-road.js';
import {groundUnder} from '../levels/ground.js';
import {damageVehicle} from './vehicle-damage.js';

export const OUTING=Object.freeze({
 firstSeconds:35,everySeconds:45,variationSeconds:45,retrySeconds:8,   // between one setting out and the next
 most:2,reachMeters:450,                        // tanks out at once; how far off a patrol may be, as the crow flies
 approachSeconds:130,waitSeconds:25,heldSeconds:20,
 footMeters:22,callMeters:90,middleMeters:10.5,topMeters:12,   // from the mouth: before the lift; from how far it is called; on it; past its back
 speed:12,arriveMeters:2,                       // m/s, up there
 stops:2,stopVariation:3,pauseSeconds:2,pauseVariation:4,roamMeters:180,roamSeconds:110,
 cellMeters:4,edgeMeters:5,sampleMeters:3,      // the grid of the walls' tops; a tank's middle keeps so far from any edge
});
const HELD={board:'bottom',up:'top',off:'top',enter:'top',down:'bottom',leave:'bottom'};
const gap=(a,b)=>Math.hypot(a.x-b.x,a.s-b.s);
const liftsOf=world=>(world.features??[]).filter(f=>f.source.LIFT);
const INTO={S:[0,1],N:[0,-1],E:[-1,0],W:[1,0]};
/** The world point `out` metres before a lift's mouth (negative: inwards), in the middle. */
function before(world,f,out){
 const r=f.source.LIFT,[dx,ds]=INTO[r.mouth],x={E:r.x1,W:r.x0}[r.mouth]??(r.x0+r.x1)/2,s={S:r.s0,N:r.s1}[r.mouth]??(r.s0+r.s1)/2;
 return world.toWorld({x:x-dx*out,s:s-ds*out},f);
}
const depth=r=>r.mouth==='N'||r.mouth==='S'?r.s1-r.s0:r.x1-r.x0;
const spots=new WeakMap();
/** For each lift: its foot, its middle, and the place behind it on the walls' tops. */
function spotsOf(world){
 if(!spots.has(world))spots.set(world,liftsOf(world).map(f=>({f,foot:before(world,f,OUTING.footMeters),middle:before(world,f,-OUTING.middleMeters),top:before(world,f,-depth(f.source.LIFT)-OUTING.topMeters)})));
 return spots.get(world);
}

// The walls' tops, as far as a tank can keep from their edges. The lifts themselves are left out.
function roomOnTop(world,p){
 const e=OUTING.edgeMeters,d=e*Math.SQRT1_2,roof=world.WALL_HEIGHT;
 if(liftsOf(world).some(f=>{const q=world.toLocal(p,f),r=f.source.LIFT;return q.x>r.x0-e&&q.x<r.x1+e&&q.s>r.s0-e&&q.s<r.s1+e;}))return false;
 return [[0,0],[e,0],[-e,0],[0,e],[0,-e],[d,d],[-d,d],[d,-d],[-d,-d]].every(([x,s])=>world.surfaceAt(p.x+x,p.s+s,roof)>roof-1);
}
const tops=new WeakMap();
/** Per lift, the cells of the tops that lead on from it: Map key → {x, s, from} within roamMeters. */
export function prepareTops(world){
 if(tops.has(world))return tops.get(world);
 const cells=new Map(),room=(a,b)=>{const k=`${a},${b}`;let v=cells.get(k);if(v===undefined){const p={x:a*OUTING.cellMeters,s:b*OUTING.cellMeters};cells.set(k,v=roomOnTop(world,p)?p:null);}return v;};
 const found=spotsOf(world).map(({top})=>{
  const c=OUTING.cellMeters,start=[Math.round(top.x/c),Math.round(top.s/c)],seen=new Map(),queue=[];
  const reach=(a,b,d)=>{const k=`${a},${b}`,p=room(a,b);if(p&&!seen.has(k)){seen.set(k,{...p,a,b,d});queue.push([a,b,d]);}};
  reach(...start,0);
  for(let i=0;i<queue.length;i++){const [a,b,d]=queue[i];if(d>=OUTING.roamMeters)continue;for(const [p,q] of [[1,0],[-1,0],[0,1],[0,-1]])reach(a+p,b+q,d+c);}
  return seen;
 });
 tops.set(world,found);return found;
}
const straight=(world,a,b)=>{const n=Math.max(1,Math.ceil(gap(a,b)/OUTING.sampleMeters));for(let i=1;i<=n;i++)if(!roomOnTop(world,{x:a.x+(b.x-a.x)*i/n,s:a.s+(b.s-a.s)*i/n}))return false;return true;};
/** A way over the tops between two of a lift's cells: its corners, or null. */
function wayOnTop(world,cells,from,to){
 const nearest=p=>[...cells.values()].reduce((best,c)=>!best||gap(c,p)<gap(best,p)?c:best,null),a=nearest(from),b=nearest(to);if(!a||!b)return null;
 const key=c=>`${c.a},${c.b}`,came=new Map([[key(b),null]]),queue=[b];   // backwards, so that following it leads there
 for(let i=0;i<queue.length&&!came.has(key(a));i++)for(const [p,q] of [[1,0],[-1,0],[0,1],[0,-1]]){const c=cells.get(`${queue[i].a+p},${queue[i].b+q}`);if(c&&!came.has(key(c))){came.set(key(c),queue[i]);queue.push(c);}}
 if(!came.has(key(a)))return null;
 const all=[];for(let c=a;c;c=came.get(key(c)))all.push({x:c.x,s:c.s});
 const way=[];
 for(let i=0;i<all.length-1;){
  let step=all.length-1-i;while(step>1&&!straight(world,all[i],all[i+step]))step=Math.ceil(step/2);
  i+=step;way.push(all[i]);
 }
 return way.length?way:[all[0]];
}

function random(run){run.outingSeed=(Math.imul(run.outingSeed??(run.seed^0x51f7),1664525)+1013904223)>>>0;return run.outingSeed/4294967296;}
const idle=(run,e)=>e.role==='patrol'&&!e.boss&&!e.dormant&&!e.memory&&!e.targetGone&&!e.outing&&run.time>=(e.threatUntil||0);
function next(e,run,phase,more={}){e.outing={lift:e.outing.lift,phase,since:run.time,...more};e.path=[];}
function end(e){e.outing=null;e.groundY=null;e.patrolGoal=null;e.path=[];e.nextRoute=0;}
/** Is Clu's tank on a lift, or so close at its height that another would run into it? */
function cluThere(run,i){
 if(run.crushed||run.teleport||run.pilot)return false;
 const {f}=spotsOf(worldFor(run))[i],r=f.source.LIFT,p=worldFor(run).toLocal(run,f),m=9;
 return Math.abs((run.groundY??0)-run.lifts[i].y)<6&&p.x>r.x0-m&&p.x<r.x1+m&&p.s>r.s0-m&&p.s<r.s1+m;
}
export function onLift(run,e,i){
 const {f}=spotsOf(worldFor(run))[i],r=f.source.LIFT,p=worldFor(run).toLocal(e,f);
 return p.x>r.x0&&p.x<r.x1&&p.s>r.s0&&p.s<r.s1&&Math.abs((e.groundY??0)-run.lifts[i].y)<2.5;
}
/** What the enemy wants of a lift: {to: 'top' or 'bottom', held}, or null. `held`: also against Clu's call. */
export function outingCall(run,i){
 let soft=null;
 for(const e of run.enemyTanks??[]){
  const o=e.outing;if(!o||o.lift!==i||e.state==='destroyed')continue;
  const to=HELD[o.phase];
  if(to&&run.time-o.since<(o.phase==='up'||o.phase==='down'?Infinity:OUTING.heldSeconds))return {to,held:true};
  if(o.phase==='approach'&&gap(e,spotsOf(worldFor(run))[i].foot)<OUTING.callMeters)soft={to:'bottom',held:false};
  if(o.phase==='return')soft={to:'top',held:false};
 }
 return soft;
}
/** Sends a tank on its way now and then. Every step, before the tanks move. */
export function startOutings(run,active){
 if(!run.lifts?.length)return;
 run.nextOuting??=OUTING.firstSeconds;
 if(run.time<run.nextOuting)return;
 run.nextOuting=run.time+OUTING.retrySeconds;
 const out=active.filter(e=>e.outing);if(out.length>=OUTING.most)return;
 const world=worldFor(run),open=liftsOf(world).flatMap((f,i)=>f.source.LIFT.pocket?[]:[i]),i=open[Math.floor(random(run)*open.length)];   // not into the walled-off places
 if(out.some(e=>e.outing.lift===i)||!prepareTops(world)[i].size)return;
 const {foot}=spotsOf(world)[i],e=active.filter(e=>idle(run,e)&&gap(e,foot)<OUTING.reachMeters).sort((a,b)=>gap(a,foot)-gap(b,foot))[0];
 if(!e)return;
 e.outing={lift:i};next(e,run,'approach');e.patrolGoal=null;e.nextRoute=0;
 run.nextOuting=run.time+OUTING.everySeconds+random(run)*OUTING.variationSeconds;
}
/**
 * Where a tank on an outing goes next: {goal, high}, or null when it isn't on one. `high`: from
 * the lift's foot on, where it drives straight at `goal` (null: it stays) and no route is searched.
 */
export function outingGoal(run,e){
 let o=e.outing;if(!o)return null;
 const world=worldFor(run),i=o.lift,lift=run.lifts?.[i];
 if(!lift){end(e);return null;}
 const {f,foot,middle,top}=spotsOf(world)[i],roof=f.source.LIFT.top,age=run.time-o.since,still=lift.v===0&&lift.y===lift.to;
 const there=p=>gap(e,p)<OUTING.arriveMeters,stay={goal:null,high:true},go=goal=>({goal,high:true});
 if(o.phase==='approach'){
  if(e.memory||e.targetGone||run.time<(e.threatUntil||0)||age>OUTING.approachSeconds){end(e);return null;}
  if(gap(e,foot)>8)return {goal:foot,high:false};
  if(still&&lift.y===0&&!cluThere(run,i)){e.groundY=groundUnder(e);next(e,run,'board');return go(middle);}
  return {goal:foot,high:false};
 }
 // Taken elsewhere than it meant to go, by Clu's call: on from there.
 const aboard=onLift(run,e,i);
 if(aboard&&still){
  if(lift.y===roof&&['board','up','leave'].includes(o.phase))next(e,run,'off');
  else if(lift.y===0&&['off','enter','down'].includes(o.phase))next(e,run,'leave');
  o=e.outing;
 }
 switch(o.phase){
  case 'board':
   if(there(middle)&&aboard){if(!cluThere(run,i))next(e,run,'up');return stay;}
   if(!aboard&&age>OUTING.heldSeconds){end(e);return null;}
   return go(middle);
  case 'up':return stay;
  case 'off':
   if(there(top)){next(e,run,'roam',{left:OUTING.stops+Math.floor(random(run)*OUTING.stopVariation),way:[],until:run.time+OUTING.roamSeconds});return stay;}
   return go(top);
  case 'roam':{
   if(e.memory&&!e.canSee||run.time>o.until||!o.way.length&&!o.left){next(e,run,'return',{way:wayOnTop(world,prepareTops(world)[i],e,top)??[top]});return stay;}
   if(run.time<(o.pause??0))return stay;
   if(o.way.length&&there(o.way[0])){const way=o.way.slice(1);e.outing={...o,way,...(!way.length&&{pause:run.time+OUTING.pauseSeconds+random(run)*OUTING.pauseVariation})};return way.length?go(way[0]):stay;}
   if(!o.way.length){
    const cells=[...prepareTops(world)[i].values()].filter(c=>c.d>30&&gap(c,e)>30),to=cells[Math.floor(random(run)*cells.length)];
    e.outing={...o,left:o.left-1,way:to?wayOnTop(world,prepareTops(world)[i],e,to)??[]:[]};return stay;
   }
   return go(o.way[0]);
  }
  case 'return':{
   if(o.way.length>1&&there(o.way[0])){e.outing={...o,way:o.way.slice(1)};return go(e.outing.way[0]);}
   if(!there(top))return go(o.way.length>1?o.way[0]:top);
   if(still&&lift.y===roof&&!cluThere(run,i)){next(e,run,'enter');return go(middle);}
   // Clu keeps the lift: round once more.
   if(age>OUTING.waitSeconds+OUTING.roamSeconds)next(e,run,'roam',{left:1,way:[],until:run.time+OUTING.roamSeconds});
   return stay;
  }
  case 'enter':
   if(there(middle)&&aboard){if(!cluThere(run,i))next(e,run,'down');return stay;}
   if(!aboard&&age>OUTING.heldSeconds){next(e,run,'return',{way:[top]});return stay;}
   return go(middle);
  case 'down':return stay;
  case 'leave':
   if(there(foot)){end(e);return null;}
   return go(foot);
 }
 return stay;
}
/** Can its middle be there without a drop or a step up? */
export const footing=(e,x,s)=>Math.abs(worldFor(e).surfaceAt(x,s,e.groundY)-e.groundY)<1.5;
/** After it has moved: the height it stands at. Pushed over an edge, it is destroyed. */
export function followSurface(run,e){
 const y=worldFor(run).surfaceAt(e.x,e.s,e.groundY);
 if(y<e.groundY-2.5){const from=e.groundY;e.groundY=y;damageVehicle(run,e,e.health,{x:e.x,y:y+1,s:e.s},{source:'fall'});return from;}
 e.groundY=y;return y;
}
