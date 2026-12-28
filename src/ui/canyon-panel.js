// RECOGNIZER on the program menu: the endless canyon's own page, over the terminal. It is
// made when it opens and removed when it closes, so that nothing of it runs, or keeps the
// graphics card's memory, meanwhile.
export function createCanyonPanel({onClose}){
 let frame=null;
 const receive=event=>{
  if(event.origin!==location.origin||!frame||event.source!==frame.contentWindow||event.data?.type!=='canyon-home')return;
  frame.remove();frame=null;window.focus();onClose();
 };
 window.addEventListener('message',receive);
 return {
  get active(){return !!frame;},
  open(){
   if(frame)return;
   frame=document.createElement('iframe');frame.id='canyon-panel';frame.title='Recognizer';frame.allow='autoplay';
   Object.assign(frame.style,{position:'fixed',inset:'0',width:'100%',height:'100%',border:'0',zIndex:'1100',background:'#010207'});
   // `?menu`: offline workers installed before December 27 fail on the plain address (src/pwa/sw.js).
   frame.src=new URL('./endless-canyon.html?menu',document.baseURI).href;frame.addEventListener('load',()=>frame?.contentWindow.focus());document.body.append(frame);frame.focus();
  },
  dispose(){window.removeEventListener('message',receive);frame?.remove();frame=null;},
 };
}
