// A stolen Recognizer (recognizer-pilot.js) passes for one of the enemy's own until Clu
// attacks from it: stomps or rams one of them where others can see it. Those who saw turn on
// it, and their radio reports turn others. They hunt it as they hunt Clu's tank: tanks shoot
// at it, Recognizers fly above it and stomp. Attacks nobody lives to see cost nothing.
//
// Each hunter keeps its own suspicion (`suspects` on the enemy): of this one craft, renewed
// whenever it sees it. One that loses sight of it for long enough forgets, a cloak hides the
// craft as it hides the tank, and another stolen Recognizer starts with a clean name.
import {spendCloak} from './cloak.js';
import {worldFor} from '../levels/scenario.js';
import {isLive} from './vehicle-damage.js';

export const DISGUISE=Object.freeze({
 witnessMeters:300,     // within this and in plain sight of the craft, an enemy sees what it did
 reactSeconds:.6,
 rememberSeconds:60,    // since it last saw the craft
});
const craftOf=run=>run.pilot?run.recognizers.find(e=>e.id===run.pilot.id&&e.state!=='destroyed')??null:null;

/** Does this enemy know the Recognizer Clu is flying for a stolen one? */
export const suspects=(run,e)=>!!run.pilot&&e.suspects?.id===run.pilot.id&&e.suspects.until>run.time;
export const suspect=(e,id,now)=>{e.suspects={id,until:now+DISGUISE.rememberSeconds};};
/** The enemies hunting the stolen Recognizer. */
export const hunters=run=>run.pilot?[...run.recognizers,...run.enemyTanks].filter(e=>!e.piloted&&isLive(run,e)&&suspects(run,e)):[];

/** Clu has attacked with the craft: whoever can see it now knows. */
export function hostileAct(run,craft){
 if(!run.pilot||run.pilot.id!==craft.id)return;
 spendCloak(craft);
 const {lineOfSight}=worldFor(craft),known=hunters(run).length;let seen=0;
 for(const e of [...run.recognizers,...run.enemyTanks]){
  if(e===craft||e.dormant||e.targetGone||!isLive(run,e))continue;
  if(Math.hypot(e.x-craft.x,e.s-craft.s,e.y-craft.y)>DISGUISE.witnessMeters)continue;
  if(!lineOfSight({x:e.x,s:e.s,y:e.y-1},{x:craft.x,s:craft.s,y:craft.y}))continue;
  if(!suspects(run,e))e.nextSense=Math.max(e.nextSense||0,run.time+DISGUISE.reactSeconds);
  suspect(e,craft.id,run.time);seen++;
 }
 if(seen&&!known)run.events.push({type:'disguiseBlown',id:craft.id,x:craft.x,y:craft.y,s:craft.s,witnesses:seen});
}

/**
 * What this enemy looks for: Clu's tank (the run), or, if it knows, the craft he flies, in
 * the same shape. `craft` marks the second: it is off the ground, at height y.
 */
export function quarryOf(run,e){
 const craft=suspects(run,e)?craftOf(run):null;if(!craft)return run;
 return {craft:craft.id,x:craft.x,s:craft.s,y:craft.y,vy:craft.vy||0,
  yaw:-Math.atan2(craft.vx||0,craft.vs||0),speed:Math.hypot(craft.vx||0,craft.vs||0),   // the way it moves, which strafing isn't the way it faces
  time:run.time,cloakUntil:craft.cloakUntil??0,crushed:false,teleport:null,events:run.events};
}
