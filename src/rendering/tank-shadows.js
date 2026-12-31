// The shadows tanks cast on everything but the ground: the walls' tops and faces, the lifts and
// the bridges. On the ground each tank paints its own silhouette (models.js).
import {RecognizerShadows} from './recognizer-shadows.js';

export const TANK_SHADOWS=Object.freeze({
 maxCrafts:3,             // the nearest to the camera
 radius:10,distance:14,   // m: the light's view of a tank. It ends about 14 m below the tank, so nothing falls through a bridge
 size:2048,darkness:.9,filterEdges:true,   // a centimetre a texel: Clu's own is seen from close by, and a coarser one has steps
});
const silhouettes=root=>{const found=[];root.traverse(o=>{if(o.name==='tank-ground-shadow')found.push(o);});return found;};

export class TankShadows extends RecognizerShadows{
 constructor(crafts,receivers){
  const {radius,distance,...options}=TANK_SHADOWS;
  super(crafts.map(craft=>({root:craft.root,get rez(){return craft.rez;},casters:silhouettes(craft.root),radius,distance})),receivers,0,{...options,prefix:'tankShadow',unusedOnLowPower:true});
 }
}
