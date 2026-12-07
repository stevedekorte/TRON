// Clu's enemy AI choice (JEV or local, and the small-encounter test option), kept
// between visits. Raising `version` makes the browser defaults supersede an earlier
// saved preference once.
import {AI_MODES} from '../game/tactical.js';

export const AI_PREFERENCE=Object.freeze({key:'tron-enemy-ai',version:4});

/** Sets config.aiMode / config.aiSmallEncounter from the saved preference, or the defaults. */
export function loadAiPreference(config,storage=globalThis.localStorage){
  config.aiMode='jev';
  config.aiSmallEncounter=false;
  try{
    const saved=JSON.parse(storage?.getItem(AI_PREFERENCE.key)||'null');
    if(saved&&saved.version===AI_PREFERENCE.version&&AI_MODES.includes(saved.mode)){
      config.aiMode=saved.mode;
      config.aiSmallEncounter=saved.small===true;
    }
  }catch{}
}

export function saveAiPreference(config,storage=globalThis.localStorage){
  try{storage?.setItem(AI_PREFERENCE.key,JSON.stringify({version:AI_PREFERENCE.version,mode:config.aiMode,small:config.aiSmallEncounter}));}catch{}
}
