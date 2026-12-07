// Minimal settings for slow devices: the Board console (src/board/board-device.js
// sets globalThis.tronLowPower), or any browser with ?lowPower=1. The quality
// ladder is capped at one render pixel per CSS pixel and starts there without
// MSAA, aiming for 30 fps; POV-Ray cycles are never prepared; ground shadows use the
// sharp (cheapest) mode; the optional solar sailer is not loaded.
import {SOLAR_SAILER} from '../game/solar-sailer.js';

// The Board's Mali GPU holds ~55-60 fps in the bare arena; aim for 30 (the film ran
// at 24, but with motion blur) so the ladder keeps full resolution and can add MSAA
// (cheap on tile-based GPUs) with headroom.
// Finer resolution steps than the shared ladder, so it settles close to screen size.
export const LOW_POWER=Object.freeze({maxRatio:1,maxSamples:4,startRatio:1,startSamples:0,targetFps:30,ratios:[.5,.6,.7,.75,.8,.85,.9,.95,1],
  // Shadow maps for systems switched off here (arena walls, cycles, Recognizers, carrier).
  unusedShadowMapSize:16,
  // Light walls are drawn in pieces at most this long (see light-cycle-walls.js).
  wallPieceMeters:6});

export function lowPowerDevice(){
  if(globalThis.tronLowPower===true)return true;
  try{return new URLSearchParams(globalThis.location?.search??'').get('lowPower')==='1';}catch{return false;}
}

/** Applies the cheap settings to the shared config objects; returns whether it did. */
export function applyLowPowerSettings(config,solarSailer=SOLAR_SAILER){
  if(!lowPowerDevice())return false;
  config.diffuseGroundShadows=false;
  if(solarSailer)solarSailer.enabled=false;
  return true;
}
