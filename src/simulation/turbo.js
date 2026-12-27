// The turbo reserve, of a tank or a flown Recognizer: `turboRemaining` seconds of a turbo in
// use, and `turboCooldown` seconds until the reserve is full again.
import {clamp,TURBO} from '../game/config.js';
/** Starts a turbo with what there is in the reserve. */
export function startTurbo(v){
 if(v.turboRemaining>0)return false;
 const available=TURBO.duration*clamp(1-v.turboCooldown/TURBO.rechargeSeconds,0,1);
 if(available<=1e-8)return false;
 v.turboRemaining=available;v.turboCooldown=TURBO.rechargeSeconds;return true;
}
/** Ends it, and returns what is unused to the reserve. */
export function stopTurbo(v){
 if(v.turboRemaining<=0)return false;
 v.turboCooldown=clamp(v.turboCooldown-v.turboRemaining/TURBO.duration*TURBO.rechargeSeconds,0,TURBO.rechargeSeconds);
 v.turboRemaining=0;return true;
}
const less=(seconds,dt)=>seconds<=dt+1e-8?0:seconds-dt;
export const rechargeTurbo=(v,dt)=>{v.turboCooldown=less(v.turboCooldown,dt);};
export const useTurbo=(v,dt)=>{v.turboRemaining=less(v.turboRemaining,dt);};
/** What a meter shows: 0 to 1. */
export const turboCharge=v=>v.turboRemaining>0?v.turboRemaining/TURBO.duration:1-v.turboCooldown/TURBO.rechargeSeconds;
