// Falling off a cliff (the canyon escape's ledges and pit: src/levels/canyon-escape.js).
// When the ground under the centre of Clu's tank drops away, the tank keeps its
// heading and speed, falls under gravity, and is destroyed where it lands. Narrow
// holes a tank bridges aren't ground (the wells), so only real drops count.
import {worldFor} from '../levels/scenario.js';
import {groundAt} from '../levels/ground.js';

export const FALL=Object.freeze({dropMeters:1,gravity:9.8});

/** Is the ground under this point a drop (lower than a step a tank can take)? */
export const overDrop=(world,x,s,from=0)=>groundAt(world,x,s)<from-FALL.dropMeters;

/** Start Clu's fall if his tank's centre has gone over an edge. Returns true if falling. */
export function startFall(run){
 if(run.fall||run.crushed||run.teleport)return !!run.fall;
 const world=worldFor(run);
 if(!overDrop(world,run.x,run.s,0))return false;
 run.fall={startedAt:run.time,y:0,vy:0,vx:-Math.sin(run.yaw)*run.speed,vs:Math.cos(run.yaw)*run.speed,landed:false};
 run.speed=0;run.cruiseThrottle=false;run.turboRemaining=0;
 run.events.push({type:'fall',subject:'tank',x:run.x,y:0,s:run.s});
 return true;
}

/** One step of the fall: drift on, drop, and explode on landing. */
export function advanceFall(run,dt){
 const f=run.fall;if(!f||f.landed)return;
 run.x+=f.vx*dt;run.s+=f.vs*dt;
 f.vy-=FALL.gravity*dt;f.y+=f.vy*dt;
 const ground=groundAt(worldFor(run),run.x,run.s);
 if(f.y>ground)return;
 f.y=ground;f.landed=true;
 run.health=0;run.crushed=true;run.speed=0;run.killedBy=null;
 run.events.push({type:'destroyed',subject:'tank',x:run.x,y:ground,s:run.s,yaw:run.yaw,turretYaw:run.turretYaw,vx:f.vx,vs:f.vs,source:'fall'});
}
