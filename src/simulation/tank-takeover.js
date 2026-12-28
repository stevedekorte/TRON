// Clu takes over a sleeping enemy tank (Clu's game), with Enter:
//   from his tank        the sleeping super tank (super-tank.js), when cloaked and close by
//   from a Recognizer    any sleeping tank he has landed beside. The tanks take the
//                        stolen Recognizer for one of their own, so no cloak is needed.
// He gets the tank's armour and cannons; the tank he had derezzes with its power-ups. A Recognizer he
// came in stays parked where it landed, as when he leaves it with E. (A stomp close by is
// loud enough to wake an ordinary sleeping tank.)
import {worldFor} from '../levels/scenario.js';
import {BOSS_TANK} from '../game/boss-tank.js';
import {CLU_HEALTH,CLU_WEAPON} from '../game/config.js';
import {effectActive} from './dead-ends.js';
import {hasLanded,leaveRecognizer,pilotedRecognizer} from './recognizer-pilot.js';

// Between the vehicles' centres. A Recognizer needs the longer reach: its hull is 23 m wide.
export const TAKEOVER=Object.freeze({reachMeters:12,landedReachMeters:20,promptMeters:40});

/** The sleeping tank Clu could take next: {tank, ready}, `ready` once Enter would do it. Or null. */
export function tankOffer(run){
 if(run.crushed||run.teleport||run.transferActive||run.fall)return null;
 const craft=pilotedRecognizer(run);
 if(!craft&&(run.boss||!effectActive(run,'cloakUntil')))return null;
 const from=craft??run,distance=e=>Math.hypot(e.x-from.x,e.s-from.s);
 const tank=run.enemyTanks.filter(e=>e.dormant&&(craft||e.boss)&&!e.teleport&&e.state!=='destroyed'&&distance(e)<=TAKEOVER.promptMeters)
  .sort((a,b)=>distance(a)-distance(b))[0];
 if(!tank)return null;
 const ready=craft
  ?hasLanded(craft)&&distance(tank)<=TAKEOVER.landedReachMeters&&!wallBetween(run,craft,tank)
  :distance(tank)<=TAKEOVER.reachMeters;
 return {tank,ready};
}
const wallBetween=(run,a,b)=>worldFor(run).wallIntersection({x:a.x,s:a.s,y:2},{x:b.x,s:b.s,y:2},0,true)!==null;

/** Clu climbs into the sleeping tank. Returns true if he did. */
export function takeTank(run){
 const offer=tankOffer(run);if(!offer?.ready)return false;
 const e=offer.tank;
 if(run.pilot)leaveRecognizer(run);
 run.enemyTanks=run.enemyTanks.filter(t=>t!==e);
 run.leftTank={id:run.takenTankId??null,x:run.x,s:run.s,yaw:run.yaw,turretYaw:run.turretYaw,groundY:run.groundY,at:run.time};
 // Power-ups belong to the tank he leaves: this one starts with its own armour and shots.
 run.superTankHealth=e.boss?BOSS_TANK.health-CLU_HEALTH.max:0;
 run.maxHealth=CLU_HEALTH.max+run.superTankHealth;
 run.health=Math.min(run.maxHealth,e.health);
 Object.assign(run,{maxExtraShots:CLU_WEAPON.maxExtraShots,extraShots:CLU_WEAPON.maxExtraShots,shotRest:0,radarUntil:0,cloakUntil:0,cloakLayers:0});
 Object.assign(run,{boss:!!e.boss,takenTankId:e.id,x:e.x,s:e.s,yaw:e.yaw,turretYaw:e.turretYaw,turretHeading:null,groundY:0,raised:false,
  speed:0,steer:0,cruiseThrottle:false,turboRemaining:0,barrelJam:null});
 run.events.push({type:'tankTaken',id:e.id,x:e.x,y:2,s:e.s});
 return true;
}
