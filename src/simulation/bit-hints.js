// What Bit volunteers (bit-guide.js), in its two words:
//   no    Clu is driving into a dead end with nothing in it
//   no    a Recognizer that is after him comes close, out of his view
//   no    he nears the sleeping super tank uncloaked (it would wake)
//   yes   he nears it cloaked (he can take it: tank-takeover.js)
// Each dead end and each word by the super tank is said once a game; threats at most every so often.
import {worldFor} from '../levels/scenario.js';
import {angleDelta} from '../game/config.js';
import {deadEndSites,effectActive} from './dead-ends.js';

export const BIT_HINTS=Object.freeze({
 everySeconds:.25,firstSeconds:8,gapSeconds:10,     // looks this often; from this time on; between two hints
 deadEnd:Object.freeze({minMeters:18,maxMeters:70,halfWidthMeters:12,heading:.6,minSpeed:4}),
 threat:Object.freeze({meters:110,minMeters:25,viewAngle:.9,againSeconds:60}),
 superTankMeters:70,
});
const sitesOf=new WeakMap();
const sites=world=>{let s=sitesOf.get(world);if(!s)sitesOf.set(world,s=deadEndSites(world));return s;};
const gap=(a,b)=>Math.hypot(a.x-b.x,a.s-b.s);
const sees=(run,p,y=3)=>worldFor(run).lineOfSight({x:run.x,s:run.s,y:3},{x:p.x,s:p.s,y});

/** Something Bit should say now ({kind, word}), or null. Remembers what it has said in run.bitSaid. */
export function bitHint(run){
 const H=BIT_HINTS,now=run.time,said=run.bitSaid??={nextLook:0,nextAt:H.firstSeconds,deadEnds:[],superTank:{},threatAt:-Infinity};
 if(now<said.nextLook||now<said.nextAt)return null;
 said.nextLook=now+H.everySeconds;
 const say=(kind,word)=>{said.nextAt=now+H.gapSeconds;return {kind,word};};
 const tank=run.enemyTanks.filter(e=>e.boss&&e.dormant&&e.state!=='destroyed').sort((a,b)=>gap(run,a)-gap(run,b))[0],cloaked=effectActive(run,'cloakUntil');
 if(tank&&!run.boss&&gap(run,tank)<=H.superTankMeters){
  const word=cloaked?'yes':'no';
  if(!said.superTank[word]&&sees(run,tank)){said.superTank[word]=true;return say('superTank',word);}
 }
 const T=H.threat;
 if(!cloaked&&now-said.threatAt>=T.againSeconds){
  const view=run.yaw+(run.turretYaw||0);
  const threat=run.recognizers.find(e=>!e.dormant&&!e.piloted&&!e.teleport&&!['destroyed','materializing'].includes(e.state)&&e.memory&&!e.targetGone
   &&gap(run,e)<=T.meters&&gap(run,e)>=T.minMeters&&Math.abs(angleDelta(view,-Math.atan2(e.x-run.x,e.s-run.s)))>T.viewAngle);
  if(threat){said.threatAt=now;return say('threat','no');}
 }
 const D=H.deadEnd;
 if(run.speed>=D.minSpeed)for(const site of sites(worldFor(run))){
  if(said.deadEnds.includes(site.index)||site.depthMeters<D.minMeters)continue;
  const dx=run.x-site.x,ds=run.s-site.s,along=-Math.sin(site.yaw)*dx+Math.cos(site.yaw)*ds,across=Math.cos(site.yaw)*dx+Math.sin(site.yaw)*ds;
  if(along<D.minMeters||along>Math.min(D.maxMeters,site.depthMeters)||Math.abs(across)>D.halfWidthMeters)continue;
  if(Math.abs(angleDelta(run.yaw,site.yaw+Math.PI))>D.heading||occupied(run,site)||!sees(run,site))continue;
  said.deadEnds.push(site.index);return say('deadEnd','no');
 }
 return null;
}
// A power-up, or anything parked or asleep: a reason to go there.
const occupied=(run,site)=>(run.powerUps??[]).some(p=>p.takenAt==null&&gap(p,site)<15)
 ||[...run.enemyTanks,...run.recognizers].some(e=>e.dormant&&e.state!=='destroyed'&&gap(e,site)<45);
