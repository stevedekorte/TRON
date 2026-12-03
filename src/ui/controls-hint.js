// A key that does nothing during play brings back the "Y / CONTROLS" hint for a
// few seconds, so a player hunting for a control learns where the list is.
// The wired keys follow the controls help (showControlsHelp in game-app.js);
// keep them in step when bindings change. Modifier, function, media and system
// keys, and browser shortcuts (Ctrl/Alt/Cmd), never count.
export const CONTROLS_HINT=Object.freeze({seconds:4});

const ARROWS=['ArrowUp','ArrowDown','ArrowLeft','ArrowRight'];
const SHARED=['KeyY','Escape','Enter','NumpadEnter','KeyP','KeyV','KeyN','Tab','KeyW','KeyA','KeyS','KeyD',...ARROWS];
const WIRED={
  cycle:new Set([...SHARED,'KeyQ','KeyE','KeyJ','KeyL','KeyU','KeyO','KeyI','KeyK','KeyM']),
  tank:new Set([...SHARED,'KeyJ','KeyL','KeyI','KeyK','KeyF','Space','KeyO','KeyU']),
};
// Shift combinations with their own meaning: renderer, screenshot, victory preview, tuning.
const SHIFTED=new Set(['KeyR','KeyB','Digit8','KeyT']);
const IGNORED=/^(Shift|Control|Alt|Meta|OS|CapsLock|NumLock|ScrollLock|Fn|F\d+|ContextMenu|PrintScreen|Pause|Insert|Audio|Media|Volume|Browser|Launch|Lang|Convert|NonConvert|KanaMode|Power|Sleep|WakeUp|Eject|Help)/;

/** Whether this keydown does nothing in the current game ('cycle' or 'tank'). */
export function unwiredKey(event,vehicle){
  const code=event?.code;if(!code||event.ctrlKey||event.metaKey||event.altKey)return false;
  if(IGNORED.test(code))return false;
  if(event.shiftKey&&SHIFTED.has(code))return false;
  return !(WIRED[vehicle==='cycle'?'cycle':'tank']).has(code);
}
