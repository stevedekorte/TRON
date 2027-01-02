// Plays Alan-1's message (src/briefing) over the game, which waits meanwhile: once Clu is near the I/O
// tower. Enter, Space, Escape, a click, a tap or a gamepad's button goes past it.
import voiceUrl from '../../assets/runtime/audio/alan-briefing.mp3?url';
import {MESSAGE} from '../briefing/message.js';
const FADE=Object.freeze({out:.6,in:.8});      // s: the game to black, and black to the game again
const SKIP_KEYS=['Enter','NumpadEnter','Space','Escape'],SKIP_BUTTONS=[0,1,2,3,9];
/** `muted()`: whether the sound is off; `picture()`: false to play the voice alone (in VR); `ended()`: back in the game. */
export function createAlanMessage({muted,picture=()=>true,ended}){
 let code=null,voice=null,now=null,disposed=false;
 const player=()=>code??=import('../briefing/player.js').catch(error=>{code=null;throw error;});
 function prepare(){if(voice)return;voice=new Audio(voiceUrl);voice.preload='auto';player().catch(()=>{});}
 const skip=()=>{if(now&&now.leaving===null){now.leaving=0;voice.pause();}};
 const key=event=>{if(!now)return;event.preventDefault();event.stopImmediatePropagation();if(!event.repeat&&SKIP_KEYS.includes(event.code))skip();};
 const press=event=>{if(!now)return;event.preventDefault();event.stopImmediatePropagation();if(event.type==='pointerdown')skip();};
 function start(wreck){
  if(now||disposed)return;prepare();
  const host=document.createElement('div');host.id='alan-message';host.setAttribute('role','img');host.setAttribute('aria-label','A message from Alan-1');
  host.style.cssText='position:fixed;inset:0;z-index:60;background:#000;opacity:0;isolation:isolate;cursor:none;touch-action:none';
  const own=now={host,film:null,ready:false,age:0,time:0,leaving:null,held:false,buttons:true};
  if(picture())document.body.append(host);
  addEventListener('keydown',key,true);for(const t of ['pointerdown','pointerup','click'])addEventListener(t,press,true);
  // Its drawings are made once the screen is black, where a moment's halt is not seen.
  setTimeout(async()=>{
   try{if(picture()){const {Briefing}=await player();if(now!==own)return;const film=await Briefing.create(host,{wreck});if(now!==own){film.dispose();return;}own.film=film;film.warm();}}
   catch(error){console.error("Alan-1's message",error);}
   if(now!==own)return;own.ready=true;voice.currentTime=0;voice.muted=muted();if(own.leaving===null&&!own.held)voice.play().catch(()=>{});
  },FADE.out*1000+40);
 }
 function end(){
  const {host,film}=now;now=null;voice.pause();film?.dispose();host.remove();
  removeEventListener('keydown',key,true);for(const t of ['pointerdown','pointerup','click'])removeEventListener(t,press,true);
 }
 const pad=()=>[...(navigator.getGamepads?.()??[])].some(g=>g&&SKIP_BUTTONS.some(i=>g.buttons[i]?.pressed));
 return {
  prepare,start,
  get playing(){return !!now;},
  /** Whether it hides the game. */
  get covers(){return !!now&&now.age>=FADE.out&&now.leaving===null;},
  get time(){return now?.time??null;},
  /** Each frame; `away`: the page is not being looked at. */
  update(dt,away=false){
   if(!now)return;const p=now;
   if(away!==p.held){p.held=away;if(p.ready&&p.leaving===null){if(away)voice.pause();else voice.play().catch(()=>{});}}
   voice.muted=muted();if(away)return;
   const pressed=pad();if(pressed&&!p.buttons)skip();p.buttons=pressed;
   p.age+=dt;
   if(p.leaving!==null){
    // Black first, then the game comes back.
    if(p.film){p.film.dispose();p.film=null;}
    p.leaving+=dt;p.host.style.opacity=String(Math.max(0,1-p.leaving/FADE.in));if(p.leaving>=FADE.in){end();ended?.();}
    return;
   }
   p.host.style.opacity=String(Math.min(1,p.age/FADE.out));if(!p.ready)return;
   // The voice carries the time; without one (not allowed, or not loaded) the clock does.
   p.time=voice.paused||voice.error||voice.readyState<2?p.time+dt:voice.currentTime;
   if(p.time>=MESSAGE.seconds-.05||voice.ended)p.leaving=0;else p.film?.show(p.time);
  },
  /** At once, without a fade: the game is left. */
  stop(){if(now)end();},
  dispose(){disposed=true;if(now)end();},
 };
}
