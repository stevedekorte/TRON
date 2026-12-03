// Board (board.fun tabletop console). Does nothing in a normal browser.
// Fingers reach the page two ways: the WebView's own (trusted) pointer events,
// which usually arrive first (by ~15-40 ms) but are sometimes missing, and the
// Board SDK's contact stream, which always arrives. Each finger acts on
// whichever comes first and the other copy is dropped, so a tap turns the cycle
// as early as possible and never twice. Either way the game receives the
// pointer events it already handles (pointerdown/move/up, then click), sent to
// the element under the finger; the trusted events themselves are swallowed.
// The game runs in its touch (phone) layout; Clu, which needs a keyboard, stays
// unavailable. Graphics use the low-power settings. FEEDBACK sends a
// performance report through the error API instead of opening a mail app.
// The Board's system menu (top-right button) offers Return to Programs; Quit closes the app.
import {Board,BoardContactPhase} from '@board.fun/web-sdk';

const NATIVE_INPUT=['pointerdown','pointermove','pointerup','pointercancel','mousedown','mousemove','mouseup','click','touchstart','touchmove','touchend','touchcancel'];
// Synthetic pointer ids start above real ones (mouse is 1).
const POINTER_ID_OFFSET=100;
// An SDK contact this close in time and space to a native touch is the same finger.
// A finger lifted and found again this soon, this close, is the sensor briefly losing it.
// A native touch at x <= bogusNativeX is a bad report from the WebView (see nativeDown).
export const BOARD_TOUCH_MATCH=Object.freeze({milliseconds:400,pixels:90,ghostMilliseconds:120,ghostPixels:60,bogusNativeX:.5});

export function setupBoardDevice(){
  if(!Board.isOnDevice)return false;
  // Touch (phone) layout, minimal graphics (rendering/low-power.js), and FEEDBACK as a report (no mail app).
  window.tronMobileTerminal=true;window.tronLowPower=true;window.tronBoardDevice=true;
  document.documentElement.classList.add('mobile-terminal','board-device');
  // Synthetic pointers cannot be captured; capture is implicit here (moves and
  // the release go to the element the finger went down on).
  for(const name of ['setPointerCapture','releasePointerCapture']){
    const native=Element.prototype[name];
    Element.prototype[name]=function(id){try{native.call(this,id);}catch{}};
  }
  const input=createBoardInput();
  const diagnostics={native:{}};
  for(const type of NATIVE_INPUT)window.addEventListener(type,event=>{
    if(!event.isTrusted)return;
    diagnostics.native[type]=(diagnostics.native[type]??0)+1;
    // A real touch carries the browser's permission to start audio: use it at once.
    if(type==='touchend'||type==='pointerup'||type==='touchstart'||type==='pointerdown')globalThis.tronUnlockAudio?.();
    if(event.pointerType==='touch'){
      if(type==='pointerdown')input.nativeDown(event.pointerId,event.clientX,event.clientY);
      else if(type==='pointermove')input.nativeMove(event.pointerId,event.clientX,event.clientY);
      else if(type==='pointerup'||type==='pointercancel')input.nativeUp(event.pointerId,event.clientX,event.clientY);
    }
    event.stopImmediatePropagation();if(event.cancelable)event.preventDefault();
  },{capture:true,passive:false});
  startDiagnostics(diagnostics,input.stats);
  Board.input.subscribe(contacts=>input.contacts(contacts,BoardContactPhase));
  // The Board's own top-right button opens its system panel (library, brightness,
  // volume) only once the game has given it a context.
  try{
    Board.pause.setContext({gameName:'ENCOM Terminal',offerSaveOption:false,customButtons:[{id:'programs',title:'Return to Programs',icon:'circulararrow'}]});
  }catch(error){console.warn('[Board] Pause menu unavailable:',error);}
  Board.pause.onResult(result=>{
    if(result.action==='quit'||result.action==='save_and_quit')Board.application.quit();
    else if(result.action==='custom_button'&&result.customButtonId==='programs')globalThis.tronBoardHome?.();
  });
  return true;
}

/** Merges native touches and SDK contacts into one stream of synthetic pointer events. */
export function createBoardInput({now=()=>performance.now(),elementAt=(x,y)=>document.elementFromPoint(x,y)??document.body,dispatch=(target,event)=>target.dispatchEvent(event)}={}){
  let nextId=1;
  const active=new Set();          // fingers currently down
  const byNative=new Map();        // native pointerId -> finger, or null for a copy to ignore
  const bySdk=new Map();           // SDK contactId -> finger, or null for a copy to ignore
  const recent=[];                 // fingers started recently, for the other source to claim
  const ended=[];                  // recent releases, to drop a re-detected finger
  const stats={native:0,sdk:0,merged:0,ghosts:0,bogus:0};
  const send=(type,finger,x,y)=>dispatch(finger.target,new PointerEvent(type,{bubbles:true,cancelable:true,composed:true,
    pointerId:finger.id+POINTER_ID_OFFSET,pointerType:'touch',isPrimary:finger.primary,clientX:x,clientY:y,
    button:type==='pointermove'?-1:0,buttons:type==='pointerup'||type==='pointercancel'?0:1,width:20,height:20,pressure:type==='pointerup'?0:.5}));
  const near=(a,x,y,pixels)=>Math.hypot(a.x0-x,a.y0-y)<=pixels;
  function prune(t){
    for(let i=recent.length-1;i>=0;i--)if(t-recent[i].startedAt>BOARD_TOUCH_MATCH.milliseconds)recent.splice(i,1);
    for(let i=ended.length-1;i>=0;i--)if(t-ended[i].at>BOARD_TOUCH_MATCH.ghostMilliseconds)ended.splice(i,1);
  }
  /** The same finger already started by the other source, if any. */
  function claim(source,x,y){
    const t=now();prune(t);
    const i=recent.findIndex(f=>!f[source]&&near(f,x,y,BOARD_TOUCH_MATCH.pixels));
    const nearest=recent.filter(f=>!f[source]).map(f=>`#${f.id} ${Math.round(Math.hypot(f.x0-x,f.y0-y))} px, ${Math.round(t-f.startedAt)} ms`).join('; ');
    if(i<0){if(nearest)console.info(`[Board] ${source} touch at ${Math.round(x)},${Math.round(y)} not merged; other fingers: ${nearest}`);return null;}
    const finger=recent[i];recent.splice(i,1);finger[source]=true;stats.merged++;
    console.info(`[Board] ${source} copy of #${finger.id} at ${Math.round(x)},${Math.round(y)} merged (${Math.round(Math.hypot(finger.x0-x,finger.y0-y))} px, ${Math.round(t-finger.startedAt)} ms)`);return finger;
  }
  /** A finger lifted a moment ago at this spot: the sensor briefly lost it. */
  function ghost(x,y){
    const t=now();prune(t);
    if(!ended.some(e=>Math.hypot(e.x-x,e.y-y)<=BOARD_TOUCH_MATCH.ghostPixels))return false;
    stats.ghosts++;console.info(`[Board] re-detected finger at ${Math.round(x)},${Math.round(y)} dropped`);return true;
  }
  function start(x,y,source){
    const finger={id:nextId++,target:elementAt(x,y),primary:active.size===0,x,y,x0:x,y0:y,startedAt:now(),ended:false,sdk:source==='sdk',native:source==='native'};
    active.add(finger);recent.push(finger);stats[source]++;
    console.info(`[Board] finger #${finger.id} started by ${source} at ${Math.round(x)},${Math.round(y)} on ${describe(finger.target)}`);
    send('pointerdown',finger,x,y);return finger;
  }
  function move(finger,x,y){
    if(finger.ended||finger.x===x&&finger.y===y)return;
    finger.x=x;finger.y=y;send('pointermove',finger,x,y);
  }
  function end(finger,x,y){
    if(finger.ended)return;finger.ended=true;active.delete(finger);ended.push({x,y,at:now()});
    send('pointerup',finger,x,y);
    const under=elementAt(x,y);
    if(under&&(finger.target.contains(under)||under.contains(finger.target))){
      // Focus selects menu choices; the cycle's touch buttons are never focused (no ring).
      if(!finger.target.closest?.('#cycle-touch-controls'))finger.target.focus?.({preventScroll:true});
      dispatch(finger.target,new MouseEvent('click',{bubbles:true,cancelable:true,composed:true,clientX:x,clientY:y,button:0,detail:1}));
    }
  }
  return {
    stats,
    nativeDown(id,x,y){
      // The Board's WebView sometimes reports a touch at x=0 wherever the finger is
      // (logged: SDK at x~1030 or ~1847, native at 0): ignore those; the SDK copy places it.
      if(x<=BOARD_TOUCH_MATCH.bogusNativeX){byNative.set(id,null);stats.bogus++;console.info(`[Board] native touch at ${Math.round(x)},${Math.round(y)} ignored (bad position)`);return;}
      const finger=claim('native',x,y);
      if(finger){byNative.set(id,finger.ended?null:finger);return;}
      byNative.set(id,ghost(x,y)?null:start(x,y,'native'));
    },
    nativeMove(id,x,y){const finger=byNative.get(id);if(finger&&!finger.sdk)move(finger,x,y);},
    nativeUp(id,x,y){const finger=byNative.get(id);byNative.delete(id);if(finger&&!finger.sdk)end(finger,x,y);},
    contacts(contacts,Phase){
      const seen=new Set();
      for(const contact of contacts){
        if(contact.glyphId!==0)continue; // 0 = finger; 1+ = game pieces
        const id=contact.contactId;seen.add(id);
        const over=contact.phase===Phase.Ended||contact.phase===Phase.Canceled;
        if(!bySdk.has(id)){
          if(over){bySdk.set(id,null);continue;}
          const claimed=claim('sdk',contact.x,contact.y);
          // Claimed after native already ended it: this copy is the same tap, ignore it.
          bySdk.set(id,claimed?(claimed.ended?null:claimed):ghost(contact.x,contact.y)?null:start(contact.x,contact.y,'sdk'));
        }
        const finger=bySdk.get(id);if(!finger)continue;
        move(finger,contact.x,contact.y);
        if(over)end(finger,contact.x,contact.y);
      }
      // A contact that vanished without an Ended frame.
      for(const [id,finger] of bySdk)if(!seen.has(id)){bySdk.delete(id);if(finger)end(finger,finger.x,finger.y);}
    },
  };
}

// Logged to the Board console (board-connect logs) every 10 s: frame pacing,
// which native input events arrived, and which source started each finger.
function startDiagnostics(diagnostics,stats){
  let last=performance.now(),frames=0,worst=0,windowStart=last;
  const tick=now=>{
    frames++;worst=Math.max(worst,now-last);last=now;
    if(now-windowStart>=10000){
      console.info(`[Board] ${frames} frames in ${Math.round((now-windowStart)/1000)} s, longest ${Math.round(worst)} ms; touches started by native ${stats.native}, by SDK ${stats.sdk}, merged ${stats.merged}, re-detections dropped ${stats.ghosts}, bad native positions ${stats.bogus}; native input ${JSON.stringify(diagnostics.native)}`);
      frames=0;worst=0;windowStart=now;
    }
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}


const describe=element=>element?.dataset?.action?`[${element.dataset.action}]`:element?.id?'#'+element.id:element?.closest?.('[id]')?`${element.tagName?.toLowerCase()} in #${element.closest('[id]').id}`:element?.tagName?.toLowerCase()??'nothing';
