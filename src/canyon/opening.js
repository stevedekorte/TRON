// How a flight begins, after the film (0:54:29–0:54:45): a heap of rubble in the round pit;
// the cockpit rises out of it, the roof, the crossbars and last the legs come after and close
// up on it, and it is whole. Then the camera goes round behind it, and it is the player's.
import * as T from 'three';
export const OPENING=Object.freeze({
 seconds:11,rise:[.8,7.6],height:24,turn:1.1,        // of the whole; when it rises, s, and to where, m; the turn it makes meanwhile, rad
 first:.6,between:.42,flight:2.3,sweep:5,            // the blocks: when the first leaves, s; the next; how long each takes; how wide it swings, m
 pile:Object.freeze({radius:[5,21],y:1.5}),
 camera:Object.freeze({distance:66,side:.62,height:29,swing:[8.2,11]}),   // m; rad off its bow; m; when it goes round behind, s
});
/**
 * Where its light comes from: a level unit vector (scene x, z), for a heading. Across the picture from the
 * right and a little from the camera, so that the round wall goes from slate to black just right of the craft.
 */
export function openingLight(yaw){
 const a=yaw+OPENING.camera.side,fx=Math.sin(a),fz=Math.cos(a),x=-fz*.93-fx*.32,z=fx*.93-fz*.32,l=Math.hypot(x,z);return {x:x/l,z:z/l};
}
const smooth=t=>{t=Math.max(0,Math.min(1,t));return t*t*(3-2*t);},frac=v=>v-Math.floor(v),chance=(i,k,seed)=>frac(Math.sin(i*91.7+k*47.3+seed%997*3.1)*43758.5453);
const from=new T.Vector3(),q=new T.Quaternion(),spin=new T.Quaternion(),axis=new T.Vector3(),up=new T.Vector3(0,1,0);
/** The craft's height and its turn away from its heading, at a time. */
export const risen=t=>{const k=smooth((t-OPENING.rise[0])/(OPENING.rise[1]-OPENING.rise[0]));return {y:OPENING.height*k,turn:OPENING.turn*(1-smooth(t/OPENING.camera.swing[0]))};};
/** Puts the blocks on their way from the heap; the top ones go first. */
export function poseOpening({parts},t,seed){
 const O=OPENING,{y,turn}=risen(t),order=[...parts].sort((a,b)=>b.centre.y-a.centre.y);let landed=0;
 order.forEach((piece,i)=>{
  const {part,centre,index}=piece;
  const k=smooth((t-O.first-i*O.between)/O.flight),a=index*2.4+chance(index,1,seed),r=O.pile.radius[0]+(O.pile.radius[1]-O.pile.radius[0])*chance(index,2,seed);
  // Where it lies in the heap, as seen from the craft.
  from.set(Math.cos(a)*r,O.pile.y+1.5*chance(index,3,seed)-y,Math.sin(a)*r).applyAxisAngle(up,-turn);
  if(i===0)from.set(0,O.pile.y-y,0);
  part.position.lerpVectors(from,centre,k);const swing=Math.sin(k*Math.PI)*O.sweep*(i?1:.2);
  part.position.x+=Math.cos(a)*swing;part.position.z+=Math.sin(a)*swing;
  axis.set(chance(index,4,seed)-.5,chance(index,5,seed)-.5,chance(index,6,seed)-.5).normalize();
  part.quaternion.setFromAxisAngle(axis,(1-k)*(1.2+1.8*chance(index,7,seed)));piece.joined=smooth((k-.8)/.2);if(k>=1)landed++;
 });
 return landed;
}
/** How much of the opening's own light is on the craft: until the camera goes round. */
export const openingLit=t=>1-smooth((t-OPENING.camera.swing[0])/(OPENING.camera.swing[1]-OPENING.camera.swing[0]));
/** The camera: `at` the craft (scene coordinates), `yaw` its heading; `behind`: where the chase camera would be, and what it looks at; `near`: closer, as a part of its distance. */
export function openingView(t,at,yaw,behind,position,look,near=1){
 const C=OPENING.camera,k=smooth((t-C.swing[0])/(C.swing[1]-C.swing[0])),a=C.side+(Math.PI-C.side)*k;
 const height=C.height-3*smooth(t/C.swing[0]),reach=(C.distance-6*smooth(t/C.swing[0]))*near;
 // Off the bow by `a`: forward is (-sin yaw, -cos yaw).
 position.set(at.x-Math.sin(yaw+a)*reach,height,at.z-Math.cos(yaw+a)*reach).lerp(behind.position,k**3);
 look.set(at.x,Math.max(3,at.y*.85),at.z).lerp(behind.look,k);
}
