// A GPU fault (driver shader-compiler crash, GPU reset, watchdog) loses the WebGL
// context. Browsers usually restore it within a second or two; three.js then rebuilds
// its GPU resources and the game continues. Some losses are never restored (a driver
// shader-compiler crash leaves Chrome refusing WebGL for the rest of the page); the
// page then reloads itself once, back to the terminal with the same program selected.
// Only a context that stays lost, or one lost before the world exists, ends in the
// error screen.
export const GRAPHICS_RESTORE=Object.freeze({timeoutMilliseconds:4000,reloadGuardMilliseconds:60000,reloadKey:'tron.graphicsReload',gameKey:'tron.graphicsReloadGame',retryKey:'tron.graphicsReloadRetries',retryIntervalMilliseconds:5000,maxRetries:6,blockedMessage:'The graphics driver failed and the browser is still blocking graphics for this site. Use the browser\'s reload prompt, or restart the browser.',failureMessage:'The graphics connection was interrupted. Reload to reconnect.'});

/**
 * Watches `canvas` for context loss and restoration.
 * `stopped()`: true once the app is disposed or showing its error screen.
 * `beforeReload()`: closes connections before an automatic reload.
 */
export function createGraphicsRestore({canvas,listen,getView,stopped,fail,getGame,beforeReload,reschedule,onLost}){
  let timer=0;
  function reload(){
    if(stopped())return;
    let last=0;try{last=Number(sessionStorage.getItem(GRAPHICS_RESTORE.reloadKey))||0;}catch{}
    if(Date.now()-last<GRAPHICS_RESTORE.reloadGuardMilliseconds){fail(GRAPHICS_RESTORE.failureMessage);return;}
    try{sessionStorage.setItem(GRAPHICS_RESTORE.reloadKey,String(Date.now()));sessionStorage.setItem(GRAPHICS_RESTORE.gameKey,getGame());}
    catch{fail(GRAPHICS_RESTORE.failureMessage);return;}
    console.warn('Graphics context was not restored; reloading.');
    beforeReload();
    location.reload();
  }
  // Mobile browsers may drop the context in the background and restore it on
  // return; only count the wait while the page is visible.
  function startTimer(){
    clearTimeout(timer);
    timer=setTimeout(()=>{
      timer=0;
      if(document.hidden){listen(document,'visibilitychange',()=>{if(!document.hidden&&getView()?.renderer.getContext().isContextLost())startTimer();},{once:true});return;}
      reload();
    },GRAPHICS_RESTORE.timeoutMilliseconds);
  }
  listen(canvas,'webglcontextlost',event=>{
    event.preventDefault();
    onLost();
    clearTimeout(timer);
    if(stopped())return;
    console.warn(`Graphics context lost; waiting up to ${GRAPHICS_RESTORE.timeoutMilliseconds/1000} s for the browser to restore it.`);
    startTimer();
  });
  listen(canvas,'webglcontextrestored',()=>{
    clearTimeout(timer);timer=0;
    if(stopped()||!getView())return;
    console.info('Graphics context restored.');
    // three.js reinitializes in its own listener; resize after it has run.
    setTimeout(()=>{if(!stopped()&&getView()){getView().resize();reschedule();}},0);
  });
  return {
    /** After a GPU fault Chrome refuses WebGL to the site for a while. Following an
     *  automatic graphics reload, keep retrying instead of declaring WebGL 2
     *  unsupported. Returns 'retrying', 'exhausted' or null (not after a reload). */
    retryAfterReload(){
      let last=0,attempts=0;
      try{last=Number(sessionStorage.getItem(GRAPHICS_RESTORE.reloadKey))||0;attempts=Number(sessionStorage.getItem(GRAPHICS_RESTORE.retryKey))||0;}catch{return null;}
      if(Date.now()-last>GRAPHICS_RESTORE.reloadGuardMilliseconds+GRAPHICS_RESTORE.retryIntervalMilliseconds*GRAPHICS_RESTORE.maxRetries)return null;
      if(attempts>=GRAPHICS_RESTORE.maxRetries){try{sessionStorage.removeItem(GRAPHICS_RESTORE.retryKey);}catch{}return 'exhausted';}
      try{sessionStorage.setItem(GRAPHICS_RESTORE.retryKey,String(attempts+1));}catch{return null;}
      const status=document.getElementById('boot-status');if(status)status.textContent='RECONNECTING GRAPHICS';
      console.warn(`WebGL is still unavailable after a graphics fault; retry ${attempts+1} of ${GRAPHICS_RESTORE.maxRetries}.`);
      setTimeout(()=>location.reload(),GRAPHICS_RESTORE.retryIntervalMilliseconds);
      return 'retrying';
    },
    /** Graphics work again: forget the retries; returns the program selected before the reload, if any. */
    recovered(){
      try{sessionStorage.removeItem(GRAPHICS_RESTORE.retryKey);}catch{}
      try{const game=sessionStorage.getItem(GRAPHICS_RESTORE.gameKey);sessionStorage.removeItem(GRAPHICS_RESTORE.gameKey);return game;}catch{return null;}
    },
    dispose(){clearTimeout(timer);timer=0;},
  };
}
