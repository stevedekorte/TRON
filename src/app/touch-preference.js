// TOUCH CONTROLS on laptops and desktops with a touch display (CONTROLS screen).
// Phones and tablets always have the light cycle's touch controls and the Board always
// has Clu's; elsewhere both are off unless the player turns them on. Saved per browser.
export const TOUCH_PREFERENCE=Object.freeze({key:'tron-touch-controls'});

/** Whether this device reports a touch screen (the option is only offered there). */
export const touchCapable=(device=globalThis.navigator)=>(device?.maxTouchPoints??0)>0;

export function loadTouchPreference(storage=globalThis.localStorage){
  try{return storage?.getItem(TOUCH_PREFERENCE.key)==='on';}catch{return false;}
}
export function saveTouchPreference(on,storage=globalThis.localStorage){
  try{if(on)storage?.setItem(TOUCH_PREFERENCE.key,'on');else storage?.removeItem(TOUCH_PREFERENCE.key);}catch{}
}

// Tablets (and larger) get the Board's row of touch buttons; phones keep the edge zones.
// Phones' shorter screen side is at most about 430 CSS px; the smallest iPad's is 744.
export const LARGE_TOUCH=Object.freeze({minShortSidePixels:600});
export const largeTouchScreen=(screen=globalThis.screen)=>Math.min(screen?.width??0,screen?.height??0)>=LARGE_TOUCH.minShortSidePixels;
