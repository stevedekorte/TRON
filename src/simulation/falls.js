// Falling off a cliff (the canyon escape's ledges and pit: src/levels/canyon-escape.js) or
// off the maze's walls (the high road: src/levels/high-road.js).
// When the ground under the centre of Clu's tank drops away, the tank keeps its
// heading and speed and falls under gravity. It survives a short drop and drives on;
// from higher it is destroyed where it lands. Narrow holes a tank bridges aren't
// ground (the wells), so only real drops count.
import {worldFor} from '../levels/scenario.js';
import {groundAt} from '../levels/ground.js';

export const FALL=Object.freeze({dropMeters:1,surviveMeters:6,gravity:9.8});

/** Is the ground under this point a drop (lower than a step a tank can take)? */
export const overDrop=(world,x,s,from=0)=>groundAt(world,x,s)<from-FALL.dropMeters;

/** Follow the ground under Clu's tank, or start its fall if its centre has gone over an edge. Returns true if falling. */
export function startFall(run){
 if(run.fall||run.crushed||run.teleport)return !!run.fall;
 const from=run.groundY??0,ground=groundAt(worldFor(run),run.x,run.s,from);
 // On the ground proper there is no step to remember: ramps up to the plinth count from 0.
 const drop=from>0&&run.raised?from:0;
 if(ground>=drop-FALL.dropMeters){run.groundY=ground;run.raised=ground>groundAt(worldFor(run),run.x,run.s)+.01;return false;}
 run.fall={startedAt:run.time,from:drop,y:drop,vy:0,vx:-Math.sin(run.yaw)*run.speed,vs:Math.cos(run.yaw)*run.speed,landed:false};
 run.speed=0;run.cruiseThrottle=false;run.turboRemaining=0;
 run.events.push({type:'fall',subject:'tank',x:run.x,y:drop,s:run.s});
 return true;
}

/** One step of the fall: drift on, drop, and land: drive on, or explode. */
export function advanceFall(run,dt){
 const f=run.fall;if(!f||f.landed)return;
 const world=worldFor(run),next={x:run.x+f.vx*dt,s:run.s+f.vs*dt};
 const ground=groundAt(world,next.x,next.s,f.y);
 // Against a wall whose top is out of reach: straight down along it.
 if(ground<f.y-FALL.dropMeters&&world.wallIntersection({...run,y:f.y},{...next,y:f.y},3)!==null){f.vx=f.vs=0;}
 else Object.assign(run,next);
 f.vy-=FALL.gravity*dt;f.y+=f.vy*dt;
 const under=groundAt(world,run.x,run.s,f.y);
 if(f.y>under)return;
 f.y=under;run.groundY=under;run.raised=under>groundAt(world,run.x,run.s)+.01;
 if(f.from-under<=FALL.surviveMeters){
  run.speed=f.vx*-Math.sin(run.yaw)+f.vs*Math.cos(run.yaw);run.fall=null;
  if(f.from-under>FALL.dropMeters)run.impact=Math.max(run.impact,.6);
  return;
 }
 f.landed=true;
 run.health=0;run.crushed=true;run.speed=0;run.killedBy=null;
 run.events.push({type:'destroyed',subject:'tank',x:run.x,y:under,s:run.s,yaw:run.yaw,turretYaw:run.turretYaw,vx:f.vx,vs:f.vs,source:'fall'});
}
