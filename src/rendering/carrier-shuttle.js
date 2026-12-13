// The carrier's shuttle (the commander's control room): docked in the
// superstructure at the centre of the carrier's ring, it can ease out of its
// slot and fly off on its own, as at 1:20:26 in the film. Model:
// assets/source/models/carrier-shuttle (7.2 m long, nose towards -Z).
import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import shuttleUrl from '../../assets/runtime/models/carrier_shuttle.glb?url';
import {createShuttleFlights} from '../game/shuttle-flights.js';

// Dock pose in the carrier model's own frame (tron_1982_carrier.glb, metres,
// before any recentring). The dock is the green-framed slot high on the
// superstructure's +X side face (1:20:10, 1:20:22 and 1:20:26 in the film).
// In the carrier model the docked shuttle is a lighter inset block filling that
// slot (nodes mesh_1, mesh_1_1, mesh_1_2, with its green frame mesh_1_3,
// 8.0 x 3.5 m at x = -105.3); all four are hidden. The shuttle model was refitted
// to the whole bay (assets/source/models/carrier-shuttle/NOTES.md): 14.1 m
// wide, 5.0 m high and 7.2 m long, used at scale 1, with the grooves under and
// over its tail keyed onto the bay's floor and ceiling rails. It docks
// tail-first, its open front (the nose, -Z in the model) facing out as the
// carrier's control-room window, and leaves nose-first along +X.
export const SHUTTLE_DOCK=Object.freeze({position:[-104.47,228.380695,120.46555],yaw:-Math.PI/2,scale:1,backOutMeters:10,backOutSeconds:4,cruiseSpeed:25});
const STAND_IN=/^mesh_1(_[123])?$/;

export async function loadShuttle(){
 const {scene}=await new GLTFLoader().loadAsync(shuttleUrl);
 scene.name='Carrier shuttle';
 scene.traverse(o=>{if(o.isMesh){o.material.fog=false;o.castShadow=true;}});
 return scene;
}

/** Docks the shuttle in the carrier model (the glTF scene root, in its own frame). */
export function dockShuttle(carrierModel,shuttle){
 // Our shuttle replaces the carrier model's inset stand-in.
 carrierModel.traverse(o=>{if(STAND_IN.test(o.name))o.visible=false;});
 carrierModel.add(shuttle);
 shuttle.position.set(...SHUTTLE_DOCK.position);shuttle.rotation.set(0,SHUTTLE_DOCK.yaw,0);shuttle.scale.setScalar(SHUTTLE_DOCK.scale);
 shuttle.userData.flight={state:'docked',time:0};
 return shuttle;
}

/** Starts the departure: ease out of the slot nose-first, then detach and fly towards `target` (world). */
export function launchShuttle(shuttle,scene,target){
 const f=shuttle.userData.flight;if(!f||f.state!=='docked')return;
 Object.assign(f,{state:'undocking',time:0,scene,target:target?.clone()??null});
}

const ease=t=>t*t*(3-2*t);
/** Advance the shuttle; call every frame. */
export function updateShuttle(shuttle,dt){
 const f=shuttle.userData.flight;if(!f)return;
 f.time+=dt;
 if(f.state==='undocking'){
  const t=Math.min(1,f.time/SHUTTLE_DOCK.backOutSeconds);
  // Ease out of the slot nose-first, along the nose (-Z) in the carrier's frame.
  const out=SHUTTLE_DOCK.backOutMeters*ease(t);
  shuttle.position.set(SHUTTLE_DOCK.position[0]-Math.sin(SHUTTLE_DOCK.yaw)*out,SHUTTLE_DOCK.position[1],SHUTTLE_DOCK.position[2]-Math.cos(SHUTTLE_DOCK.yaw)*out);
  if(t>=1){
   // Leave the carrier: keep the world pose, then fly on independently.
   f.scene.attach(shuttle);f.state='flying';f.time=0;
   f.velocity=new THREE.Vector3(0,0,-1).applyQuaternion(shuttle.getWorldQuaternion(new THREE.Quaternion())).multiplyScalar(SHUTTLE_DOCK.backOutMeters/SHUTTLE_DOCK.backOutSeconds);
  }
 }else if(f.state==='flying'){
  const speed=SHUTTLE_DOCK.cruiseSpeed,want=f.target?f.target.clone().sub(shuttle.position):new THREE.Vector3(0,0,-1).applyQuaternion(shuttle.quaternion);
  const distance=want.length();
  if(f.target&&distance<speed*dt*1.5){shuttle.position.copy(f.target);f.state='arrived';return;}
  want.normalize().multiplyScalar(speed);
  f.velocity.lerp(want,Math.min(1,dt*.6));shuttle.position.addScaledVector(f.velocity,dt);
  // Turn the nose (-Z) along the flight path, with a little bank into turns.
  if(f.velocity.lengthSq()>1){
   const look=shuttle.position.clone().add(f.velocity);
   const q=new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().lookAt(shuttle.position,look,new THREE.Vector3(0,1,0)));
   shuttle.quaternion.slerp(q,Math.min(1,dt*1.5));
  }
 }
}

/**
 * In the game: place the shuttle on its timed trips to the MCP's tower
 * (src/game/shuttle-flights.js) for the carrier's clock `time`. It stays a
 * child of the carrier model, posed in the model's frame; worlds without the
 * tower keep it docked.
 */
export function flyShuttle(ship,time,world){
 const shuttle=ship.userData.shuttle,root=ship.userData.carrierModel;
 if(!shuttle||!root)return;
 let flights=ship.userData.shuttleFlights;
 if(!flights||flights.world!==world)flights=ship.userData.shuttleFlights={world,plan:createShuttleFlights(world,root.position)};
 if(!flights.plan)return;
 const pose=flights.plan.poseAt(time);
 shuttle.position.set(...pose.position);shuttle.rotation.set(0,pose.yaw,0);
 shuttle.userData.flight.state=pose.state;
}
