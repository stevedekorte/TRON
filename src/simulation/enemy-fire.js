export const ENEMY_FIRE=Object.freeze({interval:3.4,intervalVariation:.8,yawSpread:3.2*Math.PI/180,pitchSpread:.9*Math.PI/180,speed:165});
function random(enemy){enemy.weaponSeed=(Math.imul(enemy.weaponSeed??(1982+enemy.id),1664525)+1013904223)>>>0;return enemy.weaponSeed/4294967296;}
// No crew judges a moving target's speed exactly: each shot is led too little or too much, by up to so much
// of the lead. One that stands still is spared nothing by this. A Recognizer is large: shots at one scatter wider.
export const MISJUDGE=Object.freeze({lead:.5,craftSpread:4});
/** Where the crew takes a shot to meet its target: `aim` is where it would, `target` where that is now. It judges anew after each shot (tank-gunner.js). */
export function misjudged(enemy,target,aim){
 enemy.leadError??=(random(enemy)*2-1)*MISJUDGE.lead;const k=1+enemy.leadError;
 return {...aim,x:target.x+(aim.x-target.x)*k,s:target.s+(aim.s-target.s)*k,y:target.y+(aim.y-target.y)*k};
}
// The first shots after spotting Clu scatter wider, narrowing to normal as the gunner keeps tracking.
export const AIM_SETTLE=Object.freeze({initialSpreadMultiplier:3,settleSeconds:4});
export const aimSpreadMultiplier=trackedSeconds=>1+(AIM_SETTLE.initialSpreadMultiplier-1)*Math.max(0,1-trackedSeconds/AIM_SETTLE.settleSeconds);
export function enemyShot(enemy,muzzle,target,spread=1){
 const dx=target.x-muzzle.x,ds=target.s-muzzle.s,dy=target.y-muzzle.y,distance=Math.hypot(dx,ds,dy);
 // Uniform disk spread gives mostly near-center shots with no systematic bias.
 const angle=random(enemy)*Math.PI*2,radius=Math.sqrt(random(enemy));
 const yaw=-Math.atan2(dx,ds)+Math.cos(angle)*radius*ENEMY_FIRE.yawSpread*spread;
 const aimPitch=Math.atan2(dy,Math.hypot(dx,ds));
 // Level aim has horizontal spread only, matching Clu.
 const pitch=aimPitch+(Math.abs(aimPitch)>1e-8?Math.sin(angle)*radius*ENEMY_FIRE.pitchSpread*spread:0);
 const x=-Math.sin(yaw)*Math.cos(pitch),s=Math.cos(yaw)*Math.cos(pitch),y=Math.sin(pitch);
 return {vx:x*ENEMY_FIRE.speed,vs:s*ENEMY_FIRE.speed,vy:y*ENEMY_FIRE.speed,
  target:{x:muzzle.x+x*distance,s:muzzle.s+s*distance,y:muzzle.y+y*distance},
  cooldown:ENEMY_FIRE.interval+random(enemy)*ENEMY_FIRE.intervalVariation};
}
