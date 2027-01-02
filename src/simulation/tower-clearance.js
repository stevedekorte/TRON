// Where enemies don't go round the MCP's tower (Clu's game):
//   tanks         clear of the shield's plates, which strike down anything they touch
//   Recognizers   clear of the tower itself and the beam above it; when Clu is inside they
//                 wait in the air before the gate
import {AIR_HULL} from './maneuver-geometry.js';
import {WRECK} from './wreck.js';
export const TOWER_CLEARANCE=Object.freeze({
 ringMeters:22,goalMeters:26,          // for tanks, from the axis; the ring's reach is about 15 m
 bodyMeters:80,                        // the tower's own radius at the heights Recognizers fly (its model, at the game's size)
 airMeters:94,airGoalMeters:128,       // for Recognizers, from the axis to their middle: half their width clear of the body
 gateSpread:.9,                        // rad to either side of the gate that they wait in
});
/** The circle tanks keep out of: while any plate stands, or round the wreck; or null. */
export const ringKeepOut=run=>run.wreck?{x:run.wreck.x,s:run.wreck.s,radius:WRECK.keepOutMeters}:run.mcpShield?.plates.some(p=>p.alive)?{x:run.mcpShield.x,s:run.mcpShield.s,radius:TOWER_CLEARANCE.ringMeters}:null;

/** Does going from a to b enter the circle? Going outwards from inside it is allowed. */
export function entersCircle(circle,a,b){
 if(!circle)return false;
 const ax=a.x-circle.x,as=a.s-circle.s,dx=b.x-a.x,ds=b.s-a.s,from=Math.hypot(ax,as),r=circle.radius;
 if(from<r)return Math.hypot(ax+dx,as+ds)<from-1e-6;
 const l=dx*dx+ds*ds,t=l?Math.max(0,Math.min(1,-(ax*dx+as*ds)/l)):0;
 return Math.hypot(ax+dx*t,as+ds*t)<r;
}
/** A goal inside the circle, moved out to `radius` on its own side (or the vehicle's). */
export function outsideCircle(circle,goal,from,radius=TOWER_CLEARANCE.goalMeters){
 if(!circle)return goal;
 let dx=goal.x-circle.x,ds=goal.s-circle.s,d=Math.hypot(dx,ds);
 if(d>=radius)return goal;
 if(d<1){dx=from.x-circle.x;ds=from.s-circle.s;d=Math.hypot(dx,ds)||1;}
 return {...goal,x:circle.x+dx/d*radius,s:circle.s+ds/d*radius};
}

/** The big maze's tower, {x, s, yaw}, or null. */
export const towerOf=world=>{const m=world?.MAZE_INSTANCES?.find(m=>(m.mcpTower||m.ioTower)&&m.courtCenter);return m?{x:m.courtCenter.x,s:m.courtCenter.s,yaw:m.mcpTower?.yaw??m.angle??0}:null;};
/** How far a Recognizer's hull is from the tower's body (negative: in it). Its craft never fly over it. */
export function towerGap(tower,e){
 if(!tower)return Infinity;
 const dx=tower.x-e.x,ds=tower.s-e.s,c=Math.cos(e.yaw),n=Math.sin(e.yaw);
 return Math.hypot(Math.max(0,Math.abs(dx*c+ds*n)-AIR_HULL.halfWidth),Math.max(0,Math.abs(-dx*n+ds*c)-AIR_HULL.halfDepth))-TOWER_CLEARANCE.bodyMeters;
}
/** Where a Recognizer should fly for a goal at or beyond the tower. `tower`: {x, s, yaw}. */
export function aroundTower(tower,e,goal){
 if(!tower)return goal;
 const T=TOWER_CLEARANCE;
 if(Math.hypot(goal.x-tower.x,goal.s-tower.s)<T.airMeters){
  // The gate faces the tower frame's +z: world (sin yaw, -cos yaw) in x, s.
  const side=((e.id*.618)%1*2-1)*T.gateSpread,a=tower.yaw+side;
  goal={x:tower.x+Math.sin(a)*T.airGoalMeters,s:tower.s-Math.cos(a)*T.airGoalMeters};
 }
 const circle={...tower,radius:T.airMeters+4};
 if(!entersCircle(circle,e,goal))return goal;
 // Aim past the side of the tower that is the shorter way round.
 const ex=e.x-tower.x,es=e.s-tower.s,d=Math.hypot(ex,es)||1,gx=goal.x-tower.x,gs=goal.s-tower.s;
 const side=Math.sign(ex*gs-es*gx)||1,ahead=Math.acos(Math.min(1,circle.radius/d))||0,turn=side*(ahead+.25);
 const c=Math.cos(turn),n=Math.sin(turn),ux=ex/d,us=es/d,out=circle.radius*1.12;
 return {x:tower.x+(ux*c-us*n)*out,s:tower.s+(ux*n+us*c)*out};
}
/** Holds a Recognizer outside the tower, sliding round it. */
export function holdOutsideTower(tower,e,dt,r=TOWER_CLEARANCE.airMeters){
 if(!tower)return;
 const dx=e.x-tower.x,ds=e.s-tower.s,d=Math.hypot(dx,ds);
 if(d>=r||d<1e-6)return;
 // Solid from outside; one that starts well inside is eased out.
 const nx=dx/d,ns=ds/d,out=r-d<3?r-d:30*dt,inward=Math.min(0,(e.vx||0)*nx+(e.vs||0)*ns);
 e.x+=nx*out;e.s+=ns*out;e.vx-=nx*inward;e.vs-=ns*inward;
}
