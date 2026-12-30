// What every enemy tank's crew does, in Clu's maze (ground-tanks.js) and in the canyons
// (src/canyon/tanks.js): drive towards a place, and aim, lead and fire. Where to go, what can
// be seen and what stands in a shot's way each game finds out for itself. A tank is plain data:
// {x, s, yaw, speed, turretYaw, cooldown, recoil, weaponSeed, boss}.
import {TANK} from '../game/tank.js';
import {bossMuzzlePoses} from '../game/boss-tank.js';
import {angleDelta,clamp} from '../game/config.js';
import {enemyShot,aimSpreadMultiplier,MISJUDGE} from './enemy-fire.js';

export const TANK_CREW=Object.freeze({
 turnRate:.8,turretRate:1.3,          // rad/s
 braking:18,acceleration:8,           // m/s²
 fireRange:340,aimWithin:.035,        // m; rad off the aim before it fires
 maxPitch:25*Math.PI/180,              // the steepest a barrel can be raised; at anything higher a crew can't fire, and backs away
 roomMeters:8,                        // it backs so much farther than it must
 blockedSeconds:.25,shotSeconds:2.5,  // waits so long when something is in the way; a shell's life
 trackSeconds:.3,                     // fires only at what it has seen within this
});
/** The end of a normal tank's barrel over level ground: {x, s, y, yaw}. `y` is above the ground. */
export function muzzleOf(t){
 const mx=TANK.muzzle[0]-TANK.pivot[0],mz=TANK.muzzle[2]-TANK.pivot[2],c=Math.cos(t.turretYaw),n=Math.sin(t.turretYaw);
 const bx=TANK.pivot[0]+c*mx+n*mz,bz=TANK.pivot[2]-n*mx+c*mz;
 return {x:t.x+Math.cos(t.yaw)*bx+Math.sin(t.yaw)*bz,s:t.s+Math.sin(t.yaw)*bx-Math.cos(t.yaw)*bz,y:TANK.muzzle[1],yaw:t.yaw+t.turretYaw};
}
/** Where its shells leave it: one place, or the super tank's two. */
export const muzzlesOf=t=>t.boss?bossMuzzlePoses(t):[muzzleOf(t)];
/** Turns towards a heading and returns the speed to want for a place `distance` away: none until it nearly faces it. */
export function steerTank(t,heading,distance,{maxSpeed,turnRate=TANK_CREW.turnRate},dt){
 t.yaw+=clamp(angleDelta(t.yaw,heading),-turnRate*dt,turnRate*dt);
 return Math.min(maxSpeed,distance*.8)*Math.max(0,Math.cos(angleDelta(t.yaw,heading)))**4;
}
/** How far from something `up` metres above its muzzle a tank must be to aim at it, when the muzzle is `reach` m ahead of its middle. */
export const aimingDistance=(up,reach=0)=>Math.max(0,up)/Math.tan(TANK_CREW.maxPitch)+reach;
/** Speeds up or brakes towards a speed. */
export function throttleTank(t,speed,dt){t.speed+=clamp(speed-t.speed,-TANK_CREW.braking*dt,TANK_CREW.acceleration*dt);}
/**
 * Fires if it can: loaded, in range, not too steep, on the aim, and nothing in the way. `pose`: the gun's
 * middle; `muzzles`; `aim`: {x, s, y} where shell and target meet; `clear(from, to)`; `craft`: at a Recognizer.
 * Returns the shells, [{x, s, y, yaw, vx, vs, vy, life}], or [].
 */
export function fireTank(t,{pose,muzzles,aim,trackedSeconds,clear,craft=false}){
 const C=TANK_CREW;
 if(t.cooldown>0||Math.hypot(aim.x-t.x,aim.s-t.s)>C.fireRange)return [];
 if(Math.atan2(aim.y-pose.y,Math.hypot(aim.x-pose.x,aim.s-pose.s))>C.maxPitch)return [];
 if(Math.abs(angleDelta(pose.yaw,-Math.atan2(aim.x-pose.x,aim.s-pose.s)))>C.aimWithin||!clear(pose,aim))return [];
 const shots=muzzles.map(m=>({m,shot:enemyShot(t,m,aim,aimSpreadMultiplier(trackedSeconds)*(craft?MISJUDGE.craftSpread:1))}));
 if(shots.some(({m,shot})=>!clear(m,shot.target))){t.cooldown=C.blockedSeconds;return [];}
 t.cooldown=shots[0].shot.cooldown;t.recoil=1;t.leadError=null;
 return shots.map(({m,shot})=>({...m,vx:shot.vx,vs:shot.vs,vy:shot.vy,life:C.shotSeconds}));
}
