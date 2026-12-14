// Ground height for vehicles. The Grid is flat at y = 0 except where a maze
// supplies its own ground (the MCP tower's plinth in Clu's game: maze-world.js).
import {worldFor} from './scenario.js';
export const groundAt=(world,x,s)=>world?.groundAt?world.groundAt(x,s):0;
/** The ground under a vehicle (a run or an enemy tank, with its world attached). */
export const groundUnder=v=>groundAt(worldFor(v),v.x,v.s);
// A tank's hull rests on the ground under its four sides (TANK_HULL-sized).
export const GROUND_CONTACT=Object.freeze({halfLengthMeters:3.6,halfWidthMeters:2.6,dropMeters:4});
/**
 * How a tank sits on the ground: height, pitch (nose up positive) and roll (right
 * side up positive), for heading `yaw` (forward is (-sin yaw, cos yaw) in x, s).
 */
export function groundPose(world,x,s,yaw){
 if(!world?.groundAt)return {y:0,pitch:0,roll:0};
 const L=GROUND_CONTACT.halfLengthMeters,W=GROUND_CONTACT.halfWidthMeters,fx=-Math.sin(yaw),fs=Math.cos(yaw),rx=Math.cos(yaw),rs=Math.sin(yaw);
 const h=(a,b)=>world.groundAt(x+fx*a+rx*b,s+fs*a+rs*b);
 let centre=h(0,0),front=h(L,0),back=h(-L,0),right=h(0,W),left=h(0,-W);
 if(!centre&&!front&&!back&&!right&&!left)return {y:0,pitch:0,roll:0};
 // A side over a drop (a cliff edge, the pit) doesn't hold the hull up or tilt it:
 // the tank rests level on what's under it until its centre goes over (falls.js).
 const top=Math.max(centre,front,back,right,left),held=v=>v<top-GROUND_CONTACT.dropMeters?top:v;
 [centre,front,back,right,left]=[centre,front,back,right,left].map(held);
 return {y:Math.max(centre,(front+back)/2,(left+right)/2),pitch:Math.atan2(front-back,2*L),roll:Math.atan2(right-left,2*W)};
}
/** The ground's pitch along a heading (rise over run, as an angle). */
export function groundPitch(world,x,s,yaw,reach=3.5){
 if(!world?.groundAt)return 0;
 const fx=-Math.sin(yaw),fs=Math.cos(yaw);
 return Math.atan2(world.groundAt(x+fx*reach,s+fs*reach)-world.groundAt(x-fx*reach,s-fs*reach),2*reach);
}
