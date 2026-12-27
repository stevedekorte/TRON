// Bit, in Clu's game: from time to time it flies up out of Clu's tank, as in the film (6:34), says "yes", then zooms
// ahead along the way to the nearest power-up, or, if none is near, towards the MCP's tower.
// It keeps a little ahead of Clu and waits for him, says "no" when he strays from the way (and
// finds a new one from where he is), and "yes" again when he gets there; then it goes.
//
// `run.bit` holds what is seen (src/rendering/bit-guide.js): phase, place, and the last answer.
// It is replaced each step, never changed, so the previous step's can be interpolated from.
import {searchGroundRoute} from './ground-routing.js';
import {worldFor} from '../levels/scenario.js';
import {groundAt} from '../levels/ground.js';
import {configFor} from '../game/config.js';

export const BIT=Object.freeze({
 firstSeconds:12,restSeconds:45,retrySeconds:15,   // before the first visit, between visits, after finding no way
 powerUpRange:260,maxRouteMeters:480,              // m: "nearby", as the crow flies and by the way there
 towerRouteMeters:400,                             // m of the way to the tower that it shows
 greetSeconds:1.6,leaveSeconds:.7,maxLeadSeconds:40,
 leadMeters:16,maxSpeed:75,acceleration:110,       // how far ahead it waits; its zoom, m/s and m/s²
 height:3.4,hover:.15,                             // m above the ground
 greetAhead:1.5,greetSide:-3,hatchHeight:2.4,      // m: its place beside the turret, and where it comes out
 // Its own flight: a spiral out of the hatch, a figure-eight across the way while it waits, a corkscrew away.
 spiralMeters:1.1,spiralTurns:1.5,spiralSeconds:1.1,
 beckonMeters:.6,beckonRise:.25,beckonRate:3.2,beckonBelowSpeed:6,   // m, m, rad/s, m/s
 corkscrewMeters:.7,corkscrewRate:16,
 strayMeters:26,arriveMeters:9,noSeconds:4,        // m off the way before "no", at most this often
 answerSeconds:1,
 search:Object.freeze({longRange:true,cellMeters:8,maxIterations:14000,detourMeters:1500}),nodesPerStep:60,
});
// Route searches run a few nodes a step. Generators stay outside the run, which can be copied.
const searches=new WeakMap();
const gap=(a,b)=>Math.hypot(a.x-b.x,a.s-b.s);

/** Where Bit should lead: the nearest untaken power-up in range, or else the MCP's tower. */
export function bitTargets(run,tried=[]){
 const near=(run.powerUps??[]).filter(p=>p.takenAt==null&&!tried.includes(p.id)&&gap(p,run)<=BIT.powerUpRange).sort((a,b)=>gap(a,run)-gap(b,run)).slice(0,2);
 const shield=run.mcpShield,targets=near.map(p=>({kind:'powerUp',id:p.id,x:p.x,s:p.s}));
 if(shield&&gap(shield,run)>90){
  const c=Math.cos(shield.yaw),n=Math.sin(shield.yaw),out=48;   // just inside the gate, from the tower's +z
  targets.push({kind:'tower',id:null,x:shield.x+n*out,s:shield.s-c*out});
 }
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
  job={target,rest,start,search:searchGroundRoute(start,{x:target.x,s:target.s},{...BIT.search,world:worldFor(run),vehicleConfig:configFor(run)})};
  searches.set(run,job);
 }
 for(let i=0;i<BIT.nodesPerStep;i++){
  const {done,value}=job.search.next();if(!done)continue;
  searches.delete(run);
  const way=[job.start,...value],tooFar=job.target.kind==='powerUp'&&lengthOf(way)>BIT.maxRouteMeters;
  if(value.length&&!tooFar)return {target:job.target,way:job.target.kind==='tower'?shorten(way,BIT.towerRouteMeters):way};
  return job.rest.length?findWay(run,job.rest):null;
 }
 return undefined;
}

/** Whether Bit can visit: Clu alive in his own tank in his own game. */
const welcome=run=>!!run.mcpShield&&run.playerVehicle!=='cycle'&&!run.crushed&&!run.won&&!run.teleport&&!run.pilot&&!run.transferActive&&!run.fall;
const inChamber=run=>gap(run,run.mcpShield)<75;

export function updateBitGuide(run,dt){
 if(!run.mcpShield)return;
 const now=run.time,world=worldFor(run);
 let bit=run.bit;
 const heightAt=(x,s)=>groundAt(world,x,s)+BIT.height+BIT.hover*Math.sin(now*2.3);
 const answer=(b,word)=>{run.events.push({type:'bitAnswer',answer:word,x:b.x,y:b.y,s:b.s});return {...b,answer:word,answeredAt:now};};
 if(!bit){
  if(!welcome(run)||inChamber(run)){searches.delete(run);return;}
  if(now<run.bitNextAt)return;
  const found=findWay(run,searches.has(run)?null:bitTargets(run));
  if(found===undefined)return;
  if(!found){run.bitNextAt=now+BIT.retrySeconds;return;}
  // Out of the hatch, then beside the turret on its left.
  bit={phase:'greet',since:now,x:run.x,s:run.s,y:groundAt(world,run.x,run.s)+BIT.hatchHeight,speed:0,...found,along:0,answer:null,answeredAt:-Infinity,lastNoAt:-Infinity};
  run.bit=answer(bit,'yes');return;
 }
 bit={...bit};
 const leave=()=>{bit.phase='leave';bit.since=now;searches.delete(run);};
 if(bit.phase!=='leave'&&(!welcome(run)||inChamber(run)))leave();
 if(bit.phase==='greet'){
  // It keeps its place by the tank for a moment.
  const u=Math.min(1,(now-bit.since)/BIT.spiralSeconds),r=BIT.spiralMeters*Math.sin(Math.PI*u),turn=u*BIT.spiralTurns*2*Math.PI;
  const side=at(run,BIT.greetAhead+r*Math.cos(turn),BIT.greetSide+r*Math.sin(turn)),k=1-Math.exp(-dt*6);
  bit.x+=(side.x-bit.x)*k;bit.s+=(side.s-bit.s)*k;bit.y+=(heightAt(bit.x,bit.s)-bit.y)*k;
  if(now-bit.since>=BIT.greetSeconds){bit.phase='lead';bit.since=now;bit.along=Math.max(0,nearestAlong(bit.way,bit).along);}
 }else if(bit.phase==='lead'){
  const total=lengthOf(bit.way),clu=nearestAlong(bit.way,run);
  const want=Math.min(total,clu.along+BIT.leadMeters),left=want-bit.along;
  // Zoom ahead and brake to wait.
  // (on top of Clu's own speed, while the way goes on, so that it doesn't fall back).
  const pace=want<total?Math.max(0,run.speed):0;
  const speed=pace+Math.sign(left)*Math.min(BIT.maxSpeed,Math.sqrt(2*BIT.acceleration*Math.abs(left))*.8);
  bit.speed+=Math.max(-BIT.acceleration*dt*2,Math.min(BIT.acceleration*dt,speed-bit.speed));
  bit.along=Math.max(0,Math.min(total,bit.along+bit.speed*dt));
  const p=pointAlong(bit.way,bit.along),k=1-Math.exp(-dt*12);   // eases round corners
  // While it waits it beckons: a small figure-eight across the way.
  const next=pointAlong(bit.way,bit.along+1),last=pointAlong(bit.way,bit.along-1),l=gap(next,last)||1;
  const still=Math.max(0,1-Math.abs(bit.speed)/BIT.beckonBelowSpeed),beat=now*BIT.beckonRate,sway=still*BIT.beckonMeters*Math.sin(beat);
  p.x+=(next.s-last.s)/l*sway;p.s-=(next.x-last.x)/l*sway;
  bit.x+=(p.x-bit.x)*k;bit.s+=(p.s-bit.s)*k;
  bit.y+=(heightAt(bit.x,bit.s)+still*BIT.beckonRise*Math.sin(2*beat)-bit.y)*k;
  const taken=bit.target.kind==='powerUp'&&run.powerUps.find(q=>q.id===bit.target.id)?.takenAt!=null;
  if(taken||clu.along>=total-BIT.arriveMeters&&clu.off<BIT.strayMeters){bit=answer(bit,'yes');leave();}
  else if(now-bit.since>BIT.maxLeadSeconds)leave();
  else if(clu.off>BIT.strayMeters){
   if(now-bit.lastNoAt>BIT.noSeconds){bit=answer(bit,'no');bit.lastNoAt=now;}
   // A new way from where Clu is now, to the same place.
   const found=findWay(run,[bit.target]);
   if(found){bit.way=found.way;bit.along=nearestAlong(found.way,bit).along;bit.speed=0;}
   else if(found===null)leave();
  }
 }else{
  // Straight up and away, once it has finished speaking.
  const age=now-Math.max(bit.since,bit.answeredAt+(bit.answer==='yes'&&bit.answeredAt===bit.since?BIT.answerSeconds:0));
  if(age>0){
   const turn=age*BIT.corkscrewRate,v=BIT.corkscrewMeters*BIT.corkscrewRate*dt;
   bit.y+=60*age*dt+4*dt;bit.x+=Math.cos(turn)*v;bit.s+=Math.sin(turn)*v;
  }
  if(age>=BIT.leaveSeconds){run.bit=null;run.bitNextAt=now+BIT.restSeconds;return;}
  bit.leaving=Math.max(0,age/BIT.leaveSeconds);
 }
 run.bit=bit;
}
// A place in front of the tank and to its side (+ to the right).
function at(run,ahead,side){
 const n=Math.sin(run.yaw),c=Math.cos(run.yaw);
 return {x:run.x-n*ahead+c*side,s:run.s+c*ahead+n*side};
}
