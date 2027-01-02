// The I/O tower in the middle of Clu's maze (levels/scenario.js `ioTower`). Once he comes
// near it Alan-1's message is his: src/app/alan-message.js plays it, and the game waits meanwhile.
import {worldFor} from '../levels/scenario.js';
import {mouthOf} from '../levels/canyon-mouth.js';
export const TOWER_MESSAGE=Object.freeze({
 reachMeters:105,               // from the tower's foot
 gateMeters:70,                 // where Bit leads to, before its open front
});
/** The tower of a world that has one, or null. */
export function createIoTower(world){
 const m=world?.MAZE_INSTANCES?.find(m=>m.ioTower&&m.courtCenter);
 return m?{x:m.courtCenter.x,s:m.courtCenter.s,yaw:m.angle,heardAt:null}:null;
}
export function updateIoTower(run){
 const t=run.ioTower;
 if(!t||t.heardAt!=null||run.playerVehicle==='cycle'||run.crushed||run.pilot||run.teleport||run.raised||run.wreck?.reachedAt!=null||Math.hypot(run.x-t.x,run.s-t.s)>TOWER_MESSAGE.reachMeters)return;
 t.heardAt=run.time;run.speed=0;run.cruiseThrottle=false;run.turboRemaining=0;
 run.events.push({type:'alanMessage',x:t.x,s:t.s});
}
/** Where Clu should go next: to the tower, once he has heard the message to the wreck, and with what it became to the canyon. {x, s, kind} or null. */
export function nextAim(run){
 const t=run.ioTower,w=run.wreck,mouth=w?.flownAt!=null?mouthOf(worldFor(run)):null;
 if(mouth)return {x:mouth.x,s:mouth.s,kind:'canyon'};
 if(t&&t.heardAt==null)return {x:t.x,s:t.s,yaw:t.yaw,kind:'ioTower'};
 return w?{x:w.x,s:w.s,kind:'wreck'}:null;
}
