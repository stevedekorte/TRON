// How enemy tanks keep out of each other's way in Clu's maze (ground-tanks.js). A crew looks a
// little ahead, along where every tank near it is going: it goes round one that it would meet, on the
// right if there is room, slows down in time for one in front, and lets one with the right of way
// (the lower id) cross. Two that are stuck all the same: one backs out. A tank's hull is two discs, one
// towards each end.
import {angleDelta,clamp} from '../game/config.js';
import {groundUnder} from '../levels/ground.js';

export const TRAFFIC=Object.freeze({
 discMeters:2.2,radius:3.5,               // the discs: so far from the middle of a hull; each so big
 nearMeters:48,                            // tanks farther off don't matter yet
 lookSeconds:2.75,stepSeconds:.25,         // how far ahead it looks
 room:1.6,                                 // m it wants between hulls as they pass
 follow:3.5,                               // m it stays behind one in front
 braking:10,                               // m/s²: gentler than it can, so that it stops in time
 turns:Object.freeze([-.3,.3,-.6,.6,-.95,.95]),   // rad off its way, to go round: right first
 wallLook:13,                              // m there must be free that way
 keepSeconds:.6,                           // a way round once chosen is kept at least so long
 waits:.7,backs:1.6,backSpeed:6,           // s stuck before it backs, for so long; m/s
});
const ahead=yaw=>({x:-Math.sin(yaw),s:Math.cos(yaw)});
function apart(ax,as,af,bx,bs,bf){
 let least=Infinity;const d=TRAFFIC.discMeters;
 for(const i of [-d,d])for(const j of [-d,d])least=Math.min(least,Math.hypot(ax+af.x*i-bx-bf.x*j,as+af.s*i-bs-bf.s*j));
 return least-2*TRAFFIC.radius;
}
/** Metres between two tanks' hulls; negative: one in the other. */
export const hullGap=(a,b)=>apart(a.x,a.s,ahead(a.yaw),b.x,b.s,ahead(b.yaw));
/** The tanks that matter to this one now. */
export const tanksNear=(e,all)=>all.filter(o=>o!==e&&Math.hypot(o.x-e.x,o.s-e.s)<TRAFFIC.nearMeters&&Math.abs(groundUnder(o)-groundUnder(e))<4);

// When it would come too near one of them, going that way: {time, other}, or null.
function meeting(e,near,heading,speed){
 const T=TRAFFIC,f=ahead(heading);
 for(let t=T.stepSeconds;t<=T.lookSeconds;t+=T.stepSeconds)for(const o of near){
  const gap=apart(e.x+f.x*speed*t,e.s+f.s*speed*t,f,o.x+(o.vx||0)*t,o.s+(o.vs||0)*t,ahead(o.yaw));
  if(gap<T.room&&gap<hullGap(e,o)-.05)return {time:t,other:o};
 }
 return null;
}
/** The heading to steer, given the one it wants. `free(heading, metres)`: no wall that way. */
export function steerClear(e,near,heading,distance,speed,free,now){
 const T=TRAFFIC,pace=Math.max(7,speed);e.meeting=null;
 if(!near.length)return heading;
 const first=meeting(e,near,heading,pace);
 if(!first||first.time*pace>distance+6){if(!(now<e.asideUntil))e.aside=0;if(!e.aside)return heading;}
 const options=[...(e.aside&&now<e.asideUntil?[e.aside]:[]),...T.turns];
 let best=null;
 for(const turn of options){
  if(!free(heading+turn,T.wallLook))continue;
  const met=meeting(e,near,heading+turn,pace);
  if(!met){best={turn};break;}
  if(!best||met.time>best.time)best={turn,...met};
 }
 if(best&&(best.time===undefined||best.time>(first?.time??Infinity)+.5)){
  if(best.turn!==e.aside){e.aside=best.turn;e.asideUntil=now+T.keepSeconds;}
  e.meeting=best.other?best:null;return heading+best.turn;
 }
 e.aside=0;e.meeting=first;return heading;
}
/** The fastest it may go now, m/s, for what is in front of it. */
export function speedLimit(e,near){
 const T=TRAFFIC,f=ahead(e.yaw);let limit=Infinity;
 for(const o of near){
  const dx=o.x-e.x,ds=o.s-e.s,along=dx*f.x+ds*f.s,across=Math.abs(dx*f.s-ds*f.x);if(along<=0)continue;
  // How far o's hull reaches, towards this one and across its way.
  const turn=Math.abs(Math.cos(angleDelta(e.yaw,o.yaw))),length=T.radius+T.discMeters*turn,width=T.radius+T.discMeters*Math.sqrt(1-turn*turn);
  if(across>T.radius+width+.3)continue;
  const gap=along-T.radius-T.discMeters-length-T.follow,going=Math.max(0,(o.vx||0)*f.x+(o.vs||0)*f.s);
  limit=Math.min(limit,going+Math.sqrt(2*T.braking*Math.max(0,gap)));
 }
 // One with the right of way crosses: wait for it, where there is still room to.
 // Used once: one that then dodges fire doesn't steer clear, and must not wait for what has passed.
 const m=e.meeting;e.meeting=null;
 if(m&&m.other.id<e.id&&Math.hypot(m.other.vx||0,m.other.vs||0)>1)limit=Math.min(limit,Math.max(0,m.time-.75)*T.braking*.5);
 return limit;
}
/** Stuck against another: the speed to back out with, negative, or null. `wants`: the speed it would go if it were alone. */
export function backOut(e,near,wants,free,now,dt){
 const T=TRAFFIC,behind=()=>free(e.yaw+Math.PI,7)&&!near.some(o=>{const f=ahead(e.yaw+Math.PI);return apart(e.x+f.x*5,e.s+f.s*5,f,o.x,o.s,ahead(o.yaw))<.5&&hullGap(e,o)>apart(e.x+f.x*5,e.s+f.s*5,f,o.x,o.s,ahead(o.yaw));});
 if(now<(e.backUntil??0)){if(behind())return -T.backSpeed;e.backUntil=0;}
 const block=wants>1&&Math.abs(e.speed)<.6?near.find(o=>{const f=ahead(e.yaw);return hullGap(e,o)<T.follow+1.5&&(o.x-e.x)*f.x+(o.s-e.s)*f.s>-2;}):null;
 e.stuckFor=block?(e.stuckFor??0)+dt:0;
 // Of two, the one without the right of way; it, too, if the other doesn't or can't.
 if(block&&e.stuckFor>(e.id>block.id||block.dormant?T.waits:T.waits+T.backs)&&behind()){e.stuckFor=0;e.backUntil=now+T.backs;return -T.backSpeed;}
 return null;
}
/** Takes back what of this step would bring it into another tank. `from`: where it was, {x, s, yaw}. Getting out of one is always allowed. */
export function keepApart(e,near,from){
 for(const o of near){
  const gap=hullGap(e,o);if(gap>=.2)continue;
  if(gap>=hullGap({...from},o)-1e-9)continue;
  e.x=from.x;e.s=from.s;
  if(hullGap(e,o)<hullGap(from,o)-1e-9)e.yaw=from.yaw;
  e.speed=clamp(e.speed,-.01,.01);
 }
}
