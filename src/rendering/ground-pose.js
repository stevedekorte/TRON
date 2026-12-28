// Vehicles on raised ground (the MCP tower's plinth): set a craft's root on the
// ground under it, tilted with the slope. Height and tilt ease towards the ground
// so the small steps at the ramps' kerb ends and the plinth's rim don't jolt.
import {groundPose} from '../levels/ground.js';
export const GROUND_EASE=Object.freeze({perSecond:14,snapMeters:4});
/**
 * `y`: the craft's own height, where it can be over or under something (levels/high-road.js).
 * `floor`: the drawn height of the lift it stands on, or null. The craft goes with it, not after it.
 */
export function placeOnGround(root,world,x,s,yaw,state,dt,y=null,floor=null){
 const target=groundPose(world,x,s,yaw,y);
 if(floor!==null){
  target.y+=floor-y;
  if(state.liftFloor!=null&&state.groundPose)state.groundPose.y+=floor-state.liftFloor;
 }
 state.liftFloor=floor;
 if(!state.groundPose||Math.abs(target.y-state.groundPose.y)>GROUND_EASE.snapMeters)state.groundPose={...target};
 else if(dt>0){const k=1-Math.exp(-dt*GROUND_EASE.perSecond);for(const key of ['y','pitch','roll'])state.groundPose[key]+=(target[key]-state.groundPose[key])*k;}
 const pose=state.groundPose;
 root.position.set(x,pose.y,-s);
 root.rotation.set(pose.pitch,yaw,pose.roll,'YXZ');
 return pose;
}
