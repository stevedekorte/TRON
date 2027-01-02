// What Bit knows when Clu asks it something (docs/plans/bit-questions): plain statements that
// the game has worked out, so that Jev only has to understand the question. Trials with raw
// positions gave more wrong answers.
//
// Bit knows a little more than Clu: enemies within `meters`, also behind walls, and the way to
// the MCP. It says so when it does not know something. Sides are those of Clu's view (his
// turret), which is what the player sees.
import {worldFor} from '../levels/scenario.js';
import {angleDelta} from '../game/config.js';
import {effectActive,maxHealth,radarActive} from './dead-ends.js';
import {nextAim} from './io-tower.js';

export const BIT_FACTS=Object.freeze({
 meters:150,powerUpMeters:130,superTankMeters:150,   // how far it knows of enemies, power-ups and the super tank
 aheadMeters:120,sideMeters:25,stepMeters:4,halfWidthMeters:3,   // looking for ways on: how far, how deep an opening must be
 cellMeters:5,exploreMeters:140,behindMeters:45,      // exploring for dead ends
 aheadSpread:.6,maxListed:4,maxLength:2000,
});
const SIDES=['ahead','left','behind','right'];
const POWER_UPS=Object.freeze({repair:'repair (more health)',rapidFire:'rapid fire (more stored shots)',radar:'radar (shows enemies through walls)',cloak:'cloak (hides Clu)'});
const gap=(a,b)=>Math.hypot(a.x-b.x,a.s-b.s);
const view=run=>run.yaw+(run.turretYaw||0);
const yesNo=b=>b?'yes':'no';
/** 'ahead', 'left', 'behind' or 'right' of where Clu looks. */
export function sideOf(run,p){
 const turn=angleDelta(view(run),-Math.atan2(p.x-run.x,p.s-run.s));   // + to the left
 return Math.abs(turn)<=Math.PI/4?'ahead':Math.abs(turn)>=Math.PI*.75?'behind':turn>0?'left':'right';
}
const place=(run,p)=>`${Math.round(gap(run,p))} m, ${sideOf(run,p)}`;

/**
 * How far the floor goes on ahead, exploring it cell by cell round the bends but not back past
 * Clu: metres to the farthest place, or Infinity if it goes on beyond `exploreMeters`.
 */
export function reachAhead(run,yaw=view(run)){
 const F=BIT_FACTS,world=worldFor(run),size=F.cellMeters,fx=-Math.sin(yaw),fs=Math.cos(yaw);
 const seen=new Set(['0,0']);let edge=[[0,0]],metres=0;
 while(edge.length){
  const next=[];
  for(const [i,j] of edge)for(const [a,b] of [[i+1,j],[i-1,j],[i,j+1],[i,j-1]]){
   const key=a+','+b;if(seen.has(key))continue;seen.add(key);
   const forward=a*size,side=b*size;
   if(forward<0&&Math.hypot(forward,side)<F.behindMeters)continue;   // back past him
   if(world.freePosition(run.x+fx*forward+fs*side,run.s+fs*forward-fx*side,F.halfWidthMeters))next.push([a,b]);
  }
  if(next.length)metres+=size;
  if(metres>=F.exploreMeters)return Infinity;
  edge=next;
 }
 return metres;
}
/** The way on from here: {metres, deadEnd, left, right}; left and right are metres to the first opening, or null. */
export function waysOn(run){
 const F=BIT_FACTS,world=worldFor(run);
 const reach=(from,yaw,far)=>{
  const t=world.wallIntersection({x:from.x,s:from.s,y:3},{x:from.x-Math.sin(yaw)*far,s:from.s+Math.cos(yaw)*far,y:3},F.halfWidthMeters);
  return t===null?far:t*far;
 };
 // The corridor's own direction: the longest way within a little of where he looks.
 let yaw=view(run),metres=reach(run,yaw,F.aheadMeters);
 for(let a=.1;a<=F.aheadSpread;a+=.1)for(const y of [view(run)+a,view(run)-a]){const m=reach(run,y,F.aheadMeters);if(m>metres+1){metres=m;yaw=y;}}
 const opening=turn=>{
  for(let d=0;d<=metres;d+=F.stepMeters)if(reach({x:run.x-Math.sin(yaw)*d,s:run.s+Math.cos(yaw)*d},yaw+turn,F.sideMeters)>=F.sideMeters)return d;
  return null;
 };
 const left=opening(Math.PI/2),right=opening(-Math.PI/2);
 return {metres,deadEnd:reachAhead(run,yaw)<Infinity,left,right};
}
/** How a way begins: the side it sets off to, and its first real turn after that. */
export function wayBegins(run,way){
 if(!way||way.length<2)return null;
 let i=1;while(i<way.length-1&&gap(way[i],run)<12)i++;
 const heading=(a,b)=>-Math.atan2(b.x-a.x,b.s-a.s),first=heading(run,way[i]);
 let metres=gap(run,way[i]);
 for(let j=i+1;j<way.length;j++){
  const turn=angleDelta(first,heading(way[j-1],way[j]));
  if(Math.abs(turn)>.9)return {side:sideOf(run,way[i]),turn:turn>0?'left':'right',metres};
  metres+=gap(way[j-1],way[j]);
 }
 return {side:sideOf(run,way[i]),turn:null,metres};
}

/** The facts, as one text. `way`: the route to the MCP's tower, null if there is none to tell, undefined if not known yet. */
export function bitFacts(run,{way}={}){
 const F=BIT_FACTS,facts=[],say=(name,value)=>facts.push(`${name}: ${value}.`);
 const cloaked=effectActive(run,'cloakUntil'),health=run.health??maxHealth(run),most=maxHealth(run),shield=run.mcpShield;
 say('The one asking','Clu, driving his tank through the MCP\'s maze; "I" and "me" mean Clu');
 // Enemies.
 const live=[
  ...run.recognizers.filter(e=>!e.piloted&&!['destroyed','materializing'].includes(e.state)).map(e=>({e,kind:'Recognizer'})),
  ...run.enemyTanks.filter(e=>e.state!=='destroyed').map(e=>({e,kind:e.boss?'super tank':'tank'})),
 ].filter(({e})=>gap(run,e)<=F.meters).sort((a,b)=>gap(run,a.e)-gap(run,b.e));
 const awake=live.filter(({e})=>!e.dormant),asleep=live.filter(({e,kind})=>e.dormant&&kind!=='super tank'),aware=awake.filter(({e})=>e.memory&&!e.targetGone);
 say(`Enemies awake within ${F.meters} m`,awake.length?awake.slice(0,F.maxListed).map(({e,kind})=>`${kind}, ${place(run,e)}${e.groundY>4&&!run.raised?', up on the walls':''}, ${e.canSee?'sees Clu':e.memory&&!e.targetGone?'is after Clu':'has not noticed Clu'}`).join('; '):'none');
 for(const side of SIDES)say(`Enemy ${side==='ahead'||side==='behind'?side:'to the '+side}`,yesNo(awake.some(({e})=>sideOf(run,e)===side)));
 say('Recognizer near',yesNo(awake.some(q=>q.kind==='Recognizer')));
 say('Awake enemy tank near',yesNo(awake.some(q=>q.kind!=='Recognizer')));
 say('An enemy is after Clu',yesNo(aware.length));
 if(asleep.length)say('Asleep near by',asleep.slice(0,2).map(({e,kind})=>`${kind}, ${place(run,e)}`).join('; ')+(cloaked?'; Clu can take one by touching it, as he is cloaked':''));
 say(`Enemies farther than ${F.meters} m`,'Bit does not know');
 // The way on.
 if(run.raised)say('Where Clu is','on top of the maze walls, above the floor');
 else{
  const on=waysOn(run);
  say('Way ahead',on.deadEnd?`dead end, closed after ${Math.round(on.metres)} m`:on.metres>=F.aheadMeters?'open':`wall after ${Math.round(on.metres)} m, but there are ways off to the side; not a dead end`);
  for(const side of ['left','right'])say(`Way off to the ${side}`,on.deadEnd||on[side]===null?'none':on[side]<8?'open, right here':`open, in ${Math.round(on[side])} m`);
 }
 // The MCP.
 if(shield){
  say('MCP tower',`${place(run,shield)} in a straight line`);
  const begins=wayBegins(run,way);
  say('Best way to the MCP',begins?`${begins.side==='behind'?'turn around, back behind Clu':begins.side==='ahead'?'straight ahead':'go '+begins.side}${begins.turn?`, then ${begins.turn} after ${Math.round(begins.metres)} m`:''}`:'Bit does not know');
  if(begins)for(const side of ['left','right'])say(`Going ${side} leads to the MCP`,yesNo(begins.side===side||begins.side==='ahead'&&begins.turn===side));
  const up=shield.plates.filter(p=>p.alive).length,n=shield.plates.length,open=shield.plates.some((p,i)=>!p.alive&&!shield.plates[(i+1)%n].alive);
  say('MCP shield plates still up',`${up} of ${n}`);
  say('Shields down',yesNo(!up));
  say('Clu can get into the MCP\'s beam now',open?'yes, there is a gap in the plates':'no, he must shoot out two plates side by side');
  say('MCP alarm raised',yesNo(shield.alarm));
 }
 // The I/O tower, then the broken Recognizer.
 const aim=nextAim(run);
 if(aim){
  const name=aim.kind==='ioTower'?'the I/O tower':aim.kind==='canyon'?'the canyon':'the broken Recognizer',begins=wayBegins(run,way);
  say('What Clu should do next',aim.kind==='ioTower'?'drive to the I/O tower in the middle of the maze, where a message from Alan-1 waits':aim.kind==='canyon'?'fly the Recognizer over the maze to its western edge, where a canyon begins, and go on along that':'find the broken Recognizer in the maze and drive up to it');
  say(`Where ${name} is`,`${place(run,aim)} in a straight line`);
  say(`Best way to ${name}`,begins?`${begins.side==='behind'?'turn around, back behind Clu':begins.side==='ahead'?'straight ahead':'go '+begins.side}${begins.turn?`, then ${begins.turn} after ${Math.round(begins.metres)} m`:''}`:'Bit does not know');
  say('The MCP','not in this maze; Clu reaches it later');
 }
 // Clu.
 say('Clu\'s health',`${Math.max(0,Math.round(health*10)/10)} of ${most}, ${health<=most*.35?'low':health<most*.99?'damaged':'full'}`);
 say('Clu is in danger',aware.length?'yes':health<=most*.35?'yes, his health is low':'no');
 say('Clu is cloaked',yesNo(cloaked));
 say('Clu has radar',yesNo(radarActive(run)));
 say('Shots stored',Math.floor(run.extraShots??0));
 // Things to take.
 const ups=(run.powerUps??[]).filter(p=>p.takenAt==null&&gap(run,p)<=F.powerUpMeters).sort((a,b)=>gap(run,a)-gap(run,b)).slice(0,2);
 say('Power-up near',ups.length?`yes: ${ups.map(p=>`${POWER_UPS[p.kind]??p.kind}, ${place(run,p)}${p.y?', up on the walls, reached by a lift':''}`).join('; ')}`:'no');
 const boss=live.find(q=>q.kind==='super tank'&&q.e.dormant)?.e;
 say('Sleeping super tank near',boss?`yes, ${place(run,boss)}; Clu can take it ${cloaked?'now, as he is cloaked':'only when cloaked, and he is not: it would wake'}`:'no');
 if(run.carrierHealth!=null)say('Sark\'s carrier destroyed',yesNo(run.carrierHealth<=0));
 return facts.join(' ').slice(0,F.maxLength);
}
