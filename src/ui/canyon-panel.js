// RECOGNIZER: the endless canyon's own page, over the terminal. It is made when it opens and removed when it
// closes, so that nothing of it runs, or keeps the graphics card's memory, meanwhile. From the program menu it
// begins with its opening; out of Clu's maze (src/game/story.js) it is made ready unseen, and goes on from where he is.
export function createCanyonPanel({onClose}){
 let frame=null,shown=false,ready=false,onReady=null;
 const remove=()=>{frame?.remove();frame=null;shown=ready=false;onReady=null;};
 const receive=event=>{
  if(event.origin!==location.origin||!frame||event.source!==frame.contentWindow)return;
  if(event.data?.type==='canyon-ready'){ready=true;onReady?.();onReady=null;return;}
  if(event.data?.type!=='canyon-home')return;
  remove();window.focus();onClose();
 };
 window.addEventListener('message',receive);
 function make(query){
  frame=document.createElement('iframe');frame.id='canyon-panel';frame.title='Recognizer';frame.allow='autoplay';
  Object.assign(frame.style,{position:'fixed',inset:'0',width:'100%',height:'100%',border:'0',zIndex:'1100',background:'#010207'});
  // `?menu`: offline workers installed before December 27 fail on the plain address (src/pwa/sw.js).
  frame.src=new URL(`./endless-canyon.html?menu${query}`,document.baseURI).href;document.body.append(frame);
 }
 return {
  get active(){return shown;},
  open(){
   if(shown)return;remove();
   make('');shown=true;frame.addEventListener('load',()=>frame?.contentWindow.focus());frame.focus();
  },
  /** Loads it behind the game, to go on in the canyons of `seed`. */
  prepare(seed){if(frame)return;make(`&from=maze&seed=${seed}`);Object.assign(frame.style,{opacity:'0',pointerEvents:'none',transition:'opacity .45s linear'});},
  get ready(){return ready;},
  /** Shows what was prepared, the craft at `state` (src/levels/canyon-mouth.js, toCanyonGame). Returns false until it is ready. */
  arrive(state){
   if(!frame||!ready||shown)return false;
   shown=true;frame.contentWindow.postMessage({type:'canyon-arrive',state},location.origin);
   Object.assign(frame.style,{opacity:'1',pointerEvents:'auto'});frame.focus();frame.contentWindow.focus();return true;
  },
  /** Forgets what was prepared and not shown. */
  forget(){if(frame&&!shown)remove();},
  dispose(){window.removeEventListener('message',receive);remove();},
 };
}
