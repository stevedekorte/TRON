// The program menu's VR choices (index.html #vr-menu: CLU IN VR, LIGHT CYCLES IN VR),
// shown only when the browser can start an immersive VR session. Each starts the VR
// session, then the game by clicking its normal menu button. The session ends from
// the headset's own controls, or by itself when play ends (src/xr/vr-mode.js).
// The choices sit outside #game-menu, so the game's own menu code does not see them.
import {vrMode} from './vr-mode.js';

export function setupVrMenu(menu=document.getElementById('vr-menu')){
  if(!menu||!navigator.xr)return;
  const update=()=>{menu.hidden=!vrMode.supported;};
  vrMode.onChange(update);
  void vrMode.detect();
  for(const button of menu.querySelectorAll('button')){
    const label=button.lastElementChild,text=label.textContent;
    const mark=on=>button.setAttribute('aria-pressed',String(on));
    button.addEventListener('pointerenter',()=>mark(true));button.addEventListener('pointerleave',()=>mark(false));
    button.addEventListener('focus',()=>mark(true));button.addEventListener('blur',()=>mark(false));
    button.addEventListener('click',async()=>{
      const game=document.getElementById(button.dataset.start);
      if(vrMode.active||!game||game.disabled)return;
      try{await vrMode.enter();}
      catch(error){console.warn('Could not start VR:',error);label.textContent='VR UNAVAILABLE';setTimeout(()=>{label.textContent=text;},2000);return;}
      game.click();
    });
  }
}
