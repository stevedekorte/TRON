import {RecognizerShadows} from './recognizer-shadows.js';

export const CARRIER_SHADOWS=Object.freeze({size:4096,radius:750,distance:1800,darkness:.65,depthBias:.00002,filterEdges:'soft',tapSpacing:2});

// Hull-only casters avoid duplicating the carrier's painted trim and lights.
export class CarrierShadows extends RecognizerShadows {
 constructor(carrier,world,vehicles,highRoad=[]){
  const casters=[];
  carrier.traverse(o=>{if(o.isMesh&&o.material?.name.startsWith('TxTC01'))casters.push(o);});
  const receivers=[world.slabs,world.seams,world.floor,...(world.carrierShadowOverlays||[]),...highRoad];
  for(const root of vehicles)root.traverse(o=>{if(o.isMesh&&!o.userData.breakupExclude)receivers.push(o);});
  super([{root:carrier,casters,rez:carrier.userData.rez,radius:CARRIER_SHADOWS.radius,distance:CARRIER_SHADOWS.distance}],receivers,0,{...CARRIER_SHADOWS,prefix:'carrierShadow',unusedOnLowPower:true});
  // A Gaussian filter smooths coverage over 6×6 taps two texels apart (about
  // 0.8 m of blur): one-texel spacing left the map's stair steps visible on the
  // ground beside the tank, and a hull 360 m up casts a soft edge anyway.
  // Compare each depth separately; never interpolate packed depth values.
  // At this hull span, one texel is about 0.37 m instead of 1.46 m.
  // Shade the existing floor material, including its procedural grid, rather
  // than painting a solid projected silhouette over those luminous lines.
 }
}
