// Desktop browsers zoom the whole page on a trackpad pinch (a wheel event with
// ctrlKey set; gesture events in Safari) and on Ctrl+scroll. That zoom enlarges
// the page around the pinch point without re-laying it out, and it stays until
// pinched back: the terminal text then spills past its margins and the ENCOM
// mark slides off screen, on every screen until a reload. The game has no use
// for page zoom, so cancel it. The game's own wheel handlers still receive the
// events; only the browser's zoom is prevented.
export function preventPageZoom(target=window){
 const cancelZoom=event=>{if(event.ctrlKey)event.preventDefault();};
 const cancelGesture=event=>event.preventDefault();
 target.addEventListener('wheel',cancelZoom,{passive:false});
 for(const type of ['gesturestart','gesturechange'])target.addEventListener(type,cancelGesture,{passive:false});
 return ()=>{
  target.removeEventListener('wheel',cancelZoom);
  for(const type of ['gesturestart','gesturechange'])target.removeEventListener(type,cancelGesture);
 };
}
