// Damage from crashes (a Recognizer into a wall, a vehicle or the MCP's beam),
// for Clu's tank (the run itself), enemy tanks and Recognizers alike.
import {worldFor} from '../levels/scenario.js';
import {groundAt} from '../levels/ground.js';
import {BOSS_TANK} from '../game/boss-tank.js';
import {CLU_HEALTH} from '../game/config.js';

export const RECOGNIZER_HEALTH=3;
export const isLive=(run,v)=>!v.teleport&&(v===run?!run.crushed:v.health>0&&v.state!=='destroyed'&&v.state!=='materializing');
/** A vehicle's health when undamaged. */
export const fullHealth=(run,v)=>v===run?run.maxHealth??CLU_HEALTH.max:v.kind!=='ground'?RECOGNIZER_HEALTH:v.boss?BOSS_TANK.health:BOSS_TANK.normalHealth;

/**
 * Take `damage` off a vehicle at a point ({x, y, s}) and destroy it at zero.
 * `credit`: count its destruction among Clu's kills.
 */
export function damageVehicle(run,v,damage,at,{source,credit=false}={}){
 if(!isLive(run,v)||v===run&&run.inspection)return false;
 const clu=v===run,ground=clu||v.kind==='ground',subject=clu?'tank':ground?'enemyTank':'recognizer';
 v.health=Math.max(0,v.health-damage);
 if(clu)run.impact=1;else v.hit=1;
 run.events.push({type:'hit',subject,id:v.id,x:at.x,y:at.y,s:at.s,damage,fatal:v.health===0,source});
 if(v.health>0)return false;
 const speed=v.speed||0;
 if(clu){run.crushed=true;run.speed=0;run.killedBy=null;}
 else{v.state='destroyed';v.canSee=false;v.memory=null;if(credit&&!v.piloted)run.kills++;}
 run.events.push({type:'destroyed',subject:ground?subject:undefined,id:v.id,x:v.x,y:ground?groundAt(worldFor(run),v.x,v.s,v.groundY??null):v.y,s:v.s,yaw:v.yaw,turretYaw:v.turretYaw,fold:v.fold||0,
  vx:clu?-Math.sin(v.yaw)*speed:v.vx||0,vs:clu?Math.cos(v.yaw)*speed:v.vs||0,vy:v.vy||0,hit:{x:at.x,y:at.y,z:-at.s},source});
 return true;
}
