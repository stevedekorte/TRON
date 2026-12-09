// A key that does nothing during play brings back the "Y / CONTROLS" hint for a
// few seconds, so a player hunting for a control learns where the list is.
// A key is wired when it is bound in the current binding set (src/app/key-bindings.js)
// or is one of the fixed game keys. Modifier, function, media and system keys, and
// browser shortcuts (Ctrl/Alt/Cmd), never count.
import {KeyBindings} from '../app/key-bindings.js';
export const CONTROLS_HINT=Object.freeze({seconds:4});

const FIXED=new Set(['KeyY','Escape','Enter','NumpadEnter','KeyN','Tab']);
const DEFAULTS=new KeyBindings(null);
// Shift combinations with their own meaning: renderer, screenshot, victory preview, tuning.
const SHIFTED=new Set(['KeyR','KeyB','Digit8','KeyT']);
const IGNORED=/^(Shift|Control|Alt|Meta|OS|CapsLock|NumLock|ScrollLock|Fn|F\d+|ContextMenu|PrintScreen|Pause|Insert|Audio|Media|Volume|Browser|Launch|Lang|Convert|NonConvert|KanaMode|Power|Sleep|WakeUp|Eject|Help)/;

/** Whether this keydown does nothing in the binding set ('tank', 'arena' or 'road'; 'cycle' means the arena). */
export function unwiredKey(event,set,bindings=DEFAULTS){
  const code=event?.code;if(!code||event.ctrlKey||event.metaKey||event.altKey)return false;
  if(IGNORED.test(code))return false;
  if(event.shiftKey&&SHIFTED.has(code))return false;
  return !FIXED.has(code)&&!bindings.bound(set==='cycle'?'arena':set,code);
}
