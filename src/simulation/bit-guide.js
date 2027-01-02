// Bit, in Clu's game: from time to time it flies up out of Clu's tank, as in the film (6:34), says "yes", then zooms
// ahead along the way to a power-up that Clu is getting close to. Only once all of them are
// taken does it show the way to the MCP's tower.
// It keeps a little ahead of Clu and waits for him, says "no" when he strays from the way (and
// finds a new one from where he is), and "yes" again when he gets there; then it goes.
//
// It also has opinions (bit-hints.js): it comes out just to say "no" when Clu turns into an
// empty dead end or a Recognizer closes in unseen, and "yes" by the sleeping super tank.
//
// Clu can also ask it something (src/app/bit-talk.js): it comes to him and waits by the tank while
// `run.bitQuestion` is there, gives its answer, and goes back to what it was doing.
//
// `run.bit` holds what is seen (src/rendering/bit-guide.js): phase, place, and the last answer.
// It is replaced each step, never changed, so the previous step's can be interpolated from.
import {searchGroundRoute} from './ground-routing.js';
import {worldFor} from '../levels/scenario.js';
import {groundAt} from '../levels/ground.js';
import {configFor} from '../game/config.js';
import {bitHint} from './bit-hints.js';
import {WRECK,wreckReached} from './wreck.js';
import {TOWER_MESSAGE,nextAim} from './io-tower.js';

export const BIT=Object.freeze({
 firstSeconds:12,restSeconds:45,retrySeconds:15,   // before the first visit, between visits, after finding no way
 powerUpRange:130,maxRouteMeters:260,              // m: "close", as the crow flies and by the way there
 lookSeconds:1,maxClimbSeconds:90,                 // looks this often for one close by; leads this long to the one up on the walls
 towerRouteMeters:400,                             // m of the way to the tower that it shows
 greetSeconds:2.2,leaveSeconds:.7,maxLeadSeconds:40,
 leadMeters:16,maxSpeed:75,acceleration:110,       // how far ahead it waits; its zoom, m/s and m/s²
 height:3.4,hover:.15,                             // m above the ground
 greetAhead:-8,greetSide:-2.6,greetHeight:5.4,hatchHeight:2.4,   // m: where it speaks, behind the turret and close before the camera; where it comes out
 // Its own flight: a spiral out of the hatch, a figure-eight across the way while it waits, a corkscrew away.
 spiralMeters:.8,spiralTurns:1.5,spiralSeconds:1.1,
 beckonMeters:.6,beckonRise:.25,beckonRate:3.2,beckonBelowSpeed:6,   // m, m, rad/s, m/s
 corkscrewMeters:.7,corkscrewRate:16,
 strayMeters:26,arriveMeters:9,noSeconds:4,        // m off the way before "no", at most this often
 answerSeconds:1.6,afterHintSeconds:8,
 // Asked something: "yes yes yes" when very sure; jitters when it doesn't know; gives up on a question after a while.
 sureTimes:3,sureGapSeconds:.42,unsureSeconds:1.3,maxQuestionSeconds:25,questionNodesPerStep:120,
 search:Object.freeze({longRange:true,cellMeters:8,maxIterations:14000,detourMeters:1500}),nodesPerStep:60,
});
// Route searches run a few nodes a step. Generators stay outside the run, which can be copied.
const searches=new WeakMap();
const gap=(a,b)=>Math.hypot(a.x-b.x,a.s-b.s);

// A power-up on top of the walls (levels/high-road.js): the way there, from before its lift.
function climbTo(run,p){
 if(!p.y)return null;
 const f=worldFor(run).features?.find(f=>f.kind==='highRoad');
 return f?f.source.SPOTS[p.spot].way.map(q=>worldFor(run).toWorld(q,f)):null;
}
/** What Clu is after: the MCP's tower, where it stands; or the I/O tower, then the wreck. */
const centreOf=run=>run.mcpShield??(run.wreck?.flownAt!=null?null:nextAim(run));   // the canyon is reached only through the air
/** Just inside the tower's gate, from the tower's +z; or before the I/O tower's open front; or beside the wreck. */
function towerGate(shield){
 if(shield.yaw===undefined)return {x:shield.x,s:shield.s-WRECK.gateMeters};
 const c=Math.cos(shield.yaw),n=Math.sin(shield.yaw),out=shield.kind==='ioTower'?TOWER_MESSAGE.gateMeters:48;
 return {x:shield.x+n*out,s:shield.s-c*out};
}
/** Where Bit should lead: to the untaken power-ups close by, nearest first; to the MCP's tower once all on the ground are taken. */
export function bitTargets(run,tried=[]){
 const left=(run.powerUps??[]).filter(p=>p.takenAt==null);
 // On the ground, one on the walls is as near as its lift.
 const targets=left.filter(p=>!!p.y||!run.raised).map(p=>{const climb=climbTo(run,p),goal=climb&&!run.raised?climb[0]:p;return {kind:'powerUp',id:p.id,x:goal.x,s:goal.s,climb};})
  .filter(t=>!tried.includes(t.id)&&(run.raised||gap(t,run)<=BIT.powerUpRange)).sort((a,b)=>gap(a,run)-gap(b,run)).slice(0,run.raised?Infinity:2);
 const shield=centreOf(run);
 // To the wreck also when no power-up is near: nothing of it is seen over the walls.
 if((run.wreck||!left.some(p=>!p.y))&&!run.raised&&shield&&gap(shield,run)>90)targets.push({kind:'tower',id:null,...towerGate(shield)});
 return targets;
}
const lengthOf=way=>way.reduce((sum,p,i)=>i?sum+gap(p,way[i-1]):0,0);
/** The point `d` metres along a way. */
export function pointAlong(way,d){
 for(let i=1;i<way.length;i++){
  const l=gap(way[i],way[i-1]);
  if(d<=l&&l>0){const t=Math.max(0,d)/l;return {x:way[i-1].x+(way[i].x-way[i-1].x)*t,s:way[i-1].s+(way[i].s-way[i-1].s)*t};}
  d-=l;
 }
 return {x:way.at(-1).x,s:way.at(-1).s};
}
/** The nearest place on a way to a point: {along, off} in metres. */
export function nearestAlong(way,p){
 let along=0,best={along:0,off:Infinity};
 for(let i=1;i<way.length;i++){
  const a=way[i-1],b=way[i],dx=b.x-a.x,ds=b.s-a.s,l=Math.hypot(dx,ds);if(!l)continue;
  const t=Math.max(0,Math.min(1,((p.x-a.x)*dx+(p.s-a.s)*ds)/(l*l))),off=Math.hypot(a.x+dx*t-p.x,a.s+ds*t-p.s);
  if(off<best.off)best={along:along+t*l,off};
  along+=l;
 }
 return best;
}
function shorten(way,metres){
 if(lengthOf(way)<=metres)return way;
 const out=[way[0]];let d=0;
 for(let i=1;i<way.length;i++){const l=gap(way[i],way[i-1]);if(d+l>=metres){out.push(pointAlong([way[i-1],way[i]],metres-d));break;}d+=l;out.push(way[i]);}
 return out;
}
/** Runs the search a little further. Returns undefined while searching, null when no way was found. */
function findWay(run,targets){
 let job=searches.get(run);
 if(!job){
  if(!targets.length)return null;
  const [target,...rest]=targets,start={x:run.x,s:run.s};
  if(run.raised){   // already up: along the known way from here
   if(!target.climb)return findWay(run,rest);
   const {along,off}=nearestAlong(target.climb,run);if(off>BIT.strayMeters)return findWay(run,rest);
   const total=lengthOf(target.climb),on=[];let d=0;
   target.climb.forEach((p,i)=>{if(i)d+=gap(p,target.climb[i-1]);if(d>along+2)on.push(p);});
   return {target,way:[start,...(on.length?on:[pointAlong(target.climb,total)])],climbFrom:0};
  }
  job={target,rest,start,search:searchGroundRoute(start,{x:target.x,s:target.s},{...BIT.search,world:worldFor(run),vehicleConfig:configFor(run)})};
  searches.set(run,job);
 }
 for(let i=0;i<BIT.nodesPerStep;i++){
  const {done,value}=job.search.next();if(!done)continue;
  searches.delete(run);
  const way=[job.start,...value],tooFar=job.target.kind==='powerUp'&&lengthOf(way)>BIT.maxRouteMeters;
  if(value.length&&!tooFar&&job.target.climb)return {target:job.target,way:[...way,...job.target.climb.slice(1)],climbFrom:lengthOf(way)-1,liftAt:lengthOf(way)+gap(job.target.climb[0],job.target.climb[1])};
  if(value.length&&!tooFar)return {target:job.target,way:job.target.kind==='tower'?shorten(way,BIT.towerRouteMeters):way};
  return job.rest.length?findWay(run,job.rest):null;
 }
 return undefined;
}

/** Whether Bit can visit: Clu alive in his own tank in his own game. */
const welcome=run=>!!centreOf(run)&&!wreckReached(run)&&run.playerVehicle!=='cycle'&&!run.crushed&&!run.won&&!run.teleport&&!run.pilot&&!run.transferActive&&!run.fall;
const inChamber=run=>gap(run,centreOf(run))<75;

/** Whether Clu can ask Bit something now: also inside the MCP's tower, where it does not go by itself. */
export const canAskBit=welcome;
/** Clu starts to ask: Bit comes to him. Returns false if it can't. */
export function askBit(run){
 if(!canAskBit(run))return false;
 run.bitQuestion={state:'asking',since:run.time};questionRoutes.delete(run);return true;
}
/** Bit's answer: 'yes', 'no', or null when it doesn't know. sure: says it three times. */
export function answerBit(run,word,sure=false){
 if(run.bitQuestion)run.bitQuestion={...run.bitQuestion,state:'answer',word,times:word?sure?BIT.sureTimes:1:0,at:null};
}
export function dropBitQuestion(run){if(run.bitQuestion)run.bitQuestion={...run.bitQuestion,state:'dropped'};}
const questionRoutes=new WeakMap();
/** While Clu speaks, the way to the MCP is worked out, a little each step: question.way is undefined until then, null if there is none. */
function findQuestionRoute(run){
 const q=run.bitQuestion;if(q.way!==undefined)return;
 if(run.raised||inChamber(run)){run.bitQuestion={...q,way:null};return;}
 let search=questionRoutes.get(run);
 if(!search)questionRoutes.set(run,search=searchGroundRoute({x:run.x,s:run.s},towerGate(centreOf(run)),{...BIT.search,world:worldFor(run),vehicleConfig:configFor(run)}));
 for(let i=0;i<BIT.questionNodesPerStep;i++){
  const {done,value}=search.next();if(!done)continue;
  questionRoutes.delete(run);run.bitQuestion={...q,way:value.length?[{x:run.x,s:run.s},...value]:null};return;
 }
}
/** Bit by the tank with a question; returns it, or null when the question is over and it had nothing else to do. */
function updateQuestion(run,bit,dt,answer,moveToTank){
 const now=run.time,q=run.bitQuestion;
 if(!bit)bit=emerge(run,{phase:'ask',fresh:true});
 else if(bit.phase!=='ask')bit={...bit,phase:'ask',since:now,way:null,resume:bit.phase==='lead'?bit:null,askedAt:now,leaving:0};
 else bit={...bit};
 moveToTank(bit);
 bit.waiting=q.state==='asking';
 const over=()=>{
  run.bitQuestion=null;questionRoutes.delete(run);
  const {resume}=bit;
  return resume?{...resume,x:bit.x,y:bit.y,s:bit.s,speed:0,since:resume.since+now-bit.askedAt,along:nearestAlong(resume.way,bit).along,answer:bit.answer,answeredAt:bit.answeredAt}
   :{...bit,phase:'leave',hint:'question',since:now,waiting:false};
 };
 if(q.state==='asking'){
  findQuestionRoute(run);
  if(now-q.since>BIT.maxQuestionSeconds)dropBitQuestion(run);
 }else if(q.state==='dropped')return over();
 else if(!q.word){
  if(q.at==null){run.bitQuestion={...q,at:now};bit.unsureAt=now;}
  else if(now-q.at>BIT.unsureSeconds)return over();
 }else if(q.times>0){
  if(q.at==null||now>=q.at){
   bit=answer(bit,q.word);bit.answerFor=q.times>1||q.at!=null?BIT.sureGapSeconds:null;
   run.bitQuestion={...q,times:q.times-1,at:now+BIT.sureGapSeconds};
  }
 }else if(now-bit.answeredAt>BIT.answerSeconds)return over();
 return bit;
}
// Out of the tank's hatch.
const emerge=(run,more)=>({since:run.time,x:run.x,s:run.s,y:groundAt(worldFor(run),run.x,run.s,run.groundY??null)+BIT.hatchHeight,speed:0,target:null,way:null,along:0,answer:null,answeredAt:-Infinity,lastNoAt:-Infinity,...more});

export function updateBitGuide(run,dt){
 if(!centreOf(run))return;
 const now=run.time,world=worldFor(run);
 let bit=run.bit;
 // Up on the walls (or on the way there) the surface that counts is the top one.
 const high=!!run.raised||bit?.climbFrom!=null&&bit.along>=bit.climbFrom;
 const heightAt=(x,s)=>groundAt(world,x,s,high?1e3:null)+BIT.height+BIT.hover*Math.sin(now*2.3);
 const answer=(b,word)=>{run.events.push({type:'bitAnswer',answer:word,x:b.x,y:b.y,s:b.s});return {...b,answer:word,answeredAt:now,answerFor:null};};
 // It keeps its place by the tank for a moment.
 const moveToTank=bit=>{
  const u=Math.min(1,(now-bit.since)/BIT.spiralSeconds),r=BIT.spiralMeters*Math.sin(Math.PI*u),turn=u*BIT.spiralTurns*2*Math.PI;
  let side=at(run,BIT.greetAhead+r*Math.cos(turn),BIT.greetSide+r*Math.sin(turn));const k=1-Math.exp(-dt*6);
  // With a wall behind the tank, beside the turret instead.
  if(!run.raised&&world.wallIntersection({x:run.x,s:run.s,y:3},{...side,y:3},1,true)!==null)side=at(run,1.5,-3);
  bit.x+=(side.x-bit.x)*k;bit.s+=(side.s-bit.s)*k;bit.y+=(heightAt(run.x,run.s)-BIT.height+BIT.greetHeight-bit.y)*k;
 };
 if(run.bitQuestion){
  if(welcome(run)){run.bit=updateQuestion(run,bit,dt,answer,moveToTank);return;}
  run.bitQuestion=null;questionRoutes.delete(run);
 }
 if(!bit){
  if(!welcome(run)||inChamber(run)){searches.delete(run);return;}
  const hint=bitHint(run);
  if(hint){
   searches.delete(run);
   // A short visit: out of the hatch, its word, and away. A guiding visit keeps its distance from it.
   bit=emerge(run,{phase:'greet',hint:hint.kind});
   run.bit=answer(bit,hint.word);return;
  }
  if(now<run.bitNextAt)return;
  const targets=searches.has(run)?null:bitTargets(run);
  if(targets&&!targets.length){run.bitNextAt=now+BIT.lookSeconds;return;}
  const found=findWay(run,targets);
  if(found===undefined)return;
  if(!found){run.bitNextAt=now+BIT.retrySeconds;return;}
  // Out of the hatch, then back over the hull to where the camera sees it well.
  bit=emerge(run,{phase:'greet',...found});
  run.bit=answer(bit,'yes');return;
 }
 bit={...bit};
 const leave=()=>{bit.phase='leave';bit.since=now;searches.delete(run);};
 if(bit.phase!=='leave'&&(!welcome(run)||inChamber(run)))leave();
 if(bit.phase==='greet'){
  moveToTank(bit);
  if(bit.hint){if(now-bit.since>=BIT.greetSeconds)leave();}
  else if(now-bit.since>=BIT.greetSeconds){bit.phase='lead';bit.since=now;bit.along=Math.max(0,nearestAlong(bit.way,bit).along);}
 }else if(bit.phase==='lead'){
  const hint=bitHint(run);if(hint)bit=answer(bit,hint.word);
  const total=lengthOf(bit.way),clu=nearestAlong(bit.way,run);
  // Until Clu is up, it waits on the lift.
  const below=bit.liftAt!=null&&(run.groundY??0)<worldFor(run).WALL_HEIGHT-2&&clu.along<bit.liftAt+BIT.leadMeters;
  const want=Math.min(total,clu.along+BIT.leadMeters,below?bit.liftAt:Infinity),left=want-bit.along;
  // Zoom ahead and brake to wait.
  // (on top of Clu's own speed, while the way goes on, so that it doesn't fall back).
  const pace=want<total?Math.max(0,run.speed):0;
  const speed=pace+Math.sign(left)*Math.min(BIT.maxSpeed,Math.sqrt(2*BIT.acceleration*Math.abs(left))*.8);
  bit.speed+=Math.max(-BIT.acceleration*dt*2,Math.min(BIT.acceleration*dt,speed-bit.speed));
  bit.along=Math.max(0,Math.min(total,bit.along+bit.speed*dt));
  const p=pointAlong(bit.way,bit.along),k=1-Math.exp(-dt*Math.min(12,2+20*(now-bit.since)));   // eases into it, and round corners
  // While it waits it beckons: a small figure-eight across the way.
  const next=pointAlong(bit.way,bit.along+1),last=pointAlong(bit.way,bit.along-1),l=gap(next,last)||1;
  const still=Math.max(0,1-Math.abs(bit.speed)/BIT.beckonBelowSpeed),beat=now*BIT.beckonRate,sway=still*BIT.beckonMeters*Math.sin(beat);
  p.x+=(next.s-last.s)/l*sway;p.s-=(next.x-last.x)/l*sway;
  bit.x+=(p.x-bit.x)*k;bit.s+=(p.s-bit.s)*k;
  bit.y+=(heightAt(bit.x,bit.s)+still*BIT.beckonRise*Math.sin(2*beat)-bit.y)*k;
  const taken=bit.target.kind==='powerUp'&&run.powerUps.find(q=>q.id===bit.target.id)?.takenAt!=null;
  if(taken||clu.along>=total-BIT.arriveMeters&&clu.off<BIT.strayMeters){bit=answer(bit,'yes');leave();}
  else if(now-bit.since>(bit.climbFrom!=null?BIT.maxClimbSeconds:BIT.maxLeadSeconds))leave();
  else if(clu.off>BIT.strayMeters){
   if(now-bit.lastNoAt>BIT.noSeconds){bit=answer(bit,'no');bit.lastNoAt=now;}
   // A new way from where Clu is now, to the same place.
   const found=findWay(run,[bit.target]);
   if(found){bit.way=found.way;bit.climbFrom=found.climbFrom;bit.liftAt=found.liftAt;bit.along=nearestAlong(found.way,bit).along;bit.speed=0;}
   else if(found===null)leave();
  }
 }else{
  // Straight up and away, once it has finished speaking.
  const age=now-Math.max(bit.since,bit.answeredAt+(bit.answer==='yes'&&bit.answeredAt===bit.since?BIT.answerSeconds:0));
  if(age>0){
   const turn=age*BIT.corkscrewRate,v=BIT.corkscrewMeters*BIT.corkscrewRate*dt;
   bit.y+=60*age*dt+4*dt;bit.x+=Math.cos(turn)*v;bit.s+=Math.sin(turn)*v;
  }
  if(age>=BIT.leaveSeconds){run.bit=null;run.bitNextAt=bit.hint?Math.max(run.bitNextAt,now+BIT.afterHintSeconds):now+BIT.restSeconds;return;}
  bit.leaving=Math.max(0,age/BIT.leaveSeconds);
 }
 run.bit=bit;
}
// A place in front of the tank and to its side (+ to the right).
function at(run,ahead,side){
 const n=Math.sin(run.yaw),c=Math.cos(run.yaw);
 return {x:run.x-n*ahead+c*side,s:run.s+c*ahead+n*side};
}
