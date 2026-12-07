// CLU's tank on the Board console (src/board/board-device.js): one bottom-centre row
// of outlined buttons, matching the light cycle's — VIEW, ◀, ▲/▼ (stacked, one button
// tall), ▶, FIRE, TURBO — plus MENU and CONTROLS at the top left.
// The arrows and FIRE act as held keys (W/S/A/D, Space); TURBO holds the turbo.
// VIEW is held: the gunner view lasts while the finger is down, and sliding the finger
// from where it landed aims like a joystick (left/right turns the turret, up/down
// raises/lowers the gun; farther is faster). Every finger is tracked, so several can be held.
const HELD={forward:'KeyW',reverse:'KeyS',left:'KeyA',right:'KeyD',fire:'Space'};
// Aim pad: no movement within deadPixels of the touch point, full rate at fullPixels.
export const TANK_AIM_PAD=Object.freeze({deadPixels:10,fullPixels:90});
export function aimAxes(dx,dy,pad=TANK_AIM_PAD){
 const axis=d=>{const m=Math.abs(d);return m<=pad.deadPixels?0:Math.sign(d)*Math.min(1,(m-pad.deadPixels)/(pad.fullPixels-pad.deadPixels));};
 return {turret:axis(dx),aimPitch:-axis(dy)}; // finger up raises the gun
}
const BUTTONS=[
 ['view','Hold for gunner view; slide to aim'],['left','Steer left'],['forward','Drive forward'],['reverse','Reverse'],
 ['right','Steer right'],['fire','Hold to fire'],['turbo','Hold turbo'],['menu','MENU'],['help','CONTROLS'],
];

export class TankTouchControls {
 constructor({onHeld,onTurbo,onGunner,onAim,onMenu,onHelp}){
  Object.assign(this,{onHeld,onTurbo,onGunner,onAim});this.held=new Map();this.enabled=false;this.turbo=false;this.aim=null;
  this.element=document.createElement('nav');this.element.id='tank-touch-controls';this.element.hidden=true;
  this.element.setAttribute('aria-label','Tank touch controls');
  for(const [action,label] of BUTTONS){
   const button=document.createElement('button');button.type='button';button.dataset.action=action;
   if(action==='menu'||action==='help')button.textContent=label;else button.setAttribute('aria-label',label);
   this.element.append(button);
  }
  this.buttons=Object.fromEntries([...this.element.querySelectorAll('button')].map(b=>[b.dataset.action,b]));
  for(const action of [...Object.keys(HELD),'turbo']){
   const button=this.buttons[action];
   button.addEventListener('pointerdown',event=>{
    if(!this.enabled||event.button!==0)return;
    event.preventDefault();event.stopPropagation();button.setPointerCapture(event.pointerId);
    this.held.set(event.pointerId,action);this.sync();
   });
   const release=event=>{if(this.held.delete(event.pointerId))this.sync();};
   for(const type of ['pointerup','pointercancel','lostpointercapture'])button.addEventListener(type,release);
  }
  const view=this.buttons.view;
  view.addEventListener('pointerdown',event=>{
   if(!this.enabled||event.button!==0||this.aim)return;
   event.preventDefault();event.stopPropagation();view.setPointerCapture(event.pointerId);
   this.aim={pointerId:event.pointerId,x:event.clientX,y:event.clientY};onGunner(true);
  });
  view.addEventListener('pointermove',event=>{
   if(this.aim?.pointerId!==event.pointerId)return;
   const {turret,aimPitch}=aimAxes(event.clientX-this.aim.x,event.clientY-this.aim.y);onAim(turret,aimPitch);
  });
  const endAim=event=>{if(this.aim?.pointerId===event.pointerId)this.stopAim();};
  for(const type of ['pointerup','pointercancel','lostpointercapture'])view.addEventListener(type,endAim);
  this.buttons.menu.onclick=onMenu;this.buttons.help.onclick=onHelp;
  this.blur=()=>this.clear();window.addEventListener('blur',this.blur);
  this.visibility=()=>{if(document.hidden)this.clear();};document.addEventListener('visibilitychange',this.visibility);
  document.body.append(this.element);
 }
 /** Reports the held keys, and turbo starting or stopping. */
 sync(){
  const actions=new Set(this.held.values());
  this.onHeld(new Set(Object.entries(HELD).filter(([action])=>actions.has(action)).map(([,key])=>key)),actions.has('forward'));
  const turbo=actions.has('turbo');
  if(turbo!==this.turbo){this.turbo=turbo;this.onTurbo(turbo);}
 }
 stopAim(){if(!this.aim)return;this.aim=null;this.onAim(0,0);this.onGunner(false);}
 clear(){this.held.clear();this.sync();this.stopAim();}
 update({visible}){
  this.enabled=visible;this.element.hidden=!visible;
  if(!visible&&(this.held.size||this.aim))this.clear();
 }
 dispose(){this.clear();window.removeEventListener('blur',this.blur);document.removeEventListener('visibilitychange',this.visibility);this.element.remove();}
}
