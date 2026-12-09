// WebXR headsets (Meta Quest, Apple Vision Pro, Android XR, PC VR through Chrome).
//
// VR is an alternative output for the normal game, not a separate game: the camera
// rig, simulation and input run as usual, and only these things change while a
// session is presenting:
//  - Frames come from the headset (GameLoop's default scheduler goes through
//    vrMode.requestFrame), at the headset's rate.
//  - The view draws the scene once per eye straight to the headset, without the
//    screen's post-processing chain (bloom, outlines, SMAA, film finish), which
//    draws into off-screen images. three.js's XR mode is switched on only for that
//    final draw, so the game's own off-screen passes (shadow masks, POV edges) keep
//    using the game camera.
//  - The viewer stands where the game camera is, turned to its heading (yaw only:
//    pitch and roll stay level for comfort), and looks around freely from there.
//    The camera keys still choose chase, gunner or first person.
//  - Quest Touch controllers (and other WebXR controllers) appear to the gamepad
//    code as one Standard-mapping gamepad. A real gamepad, if connected, wins.
//    Pinches (Apple Vision Pro, Quest hand tracking) press buttons of the same pad.
//  - The HTML overlays (menus) are not visible in the headset; a panel in the
//    headset mirrors the HUD (vr-hud.js). The session ends by itself when play
//    ends, so the player is back at the page for menus.
//  - The rendering resolution adapts between sessions to the frame rate reached.
// Follow-up plan and status: docs/plans/vr.
import * as THREE from 'three';
import {VrHud} from './vr-hud.js';

// Resolution scale for the next session, from how the last ones kept up (see measure()).
export const VR_SCALE=Object.freeze({key:'tron-vr-scale',min:.6,max:1,down:.15,up:.1,
  measureSeconds:10,slowFactor:1.5,slowShareDown:.25,slowShareUp:.05,assumedHz:72});
export function nextVrScale(scale,slowShare){
  if(slowShare>VR_SCALE.slowShareDown)return Math.max(VR_SCALE.min,+(scale-VR_SCALE.down).toFixed(2));
  if(slowShare<VR_SCALE.slowShareUp)return Math.min(VR_SCALE.max,+(scale+VR_SCALE.up).toFixed(2));
  return scale;
}
function loadScale(storage=globalThis.localStorage){
  try{const v=Number(storage?.getItem(VR_SCALE.key));return v>=VR_SCALE.min&&v<=VR_SCALE.max?v:VR_SCALE.max;}catch{return VR_SCALE.max;}
}

export const VR_MODE=Object.freeze({
  sessionMode:'immersive-vr',
  referenceSpace:'local',          // seated: the head's starting point is the camera position
  framebufferScale:1,              // the headset's recommended resolution (the most; see VR_SCALE)
  foveation:1,                     // full fixed foveation (lower detail at the edges)
  endAfterPlaySeconds:1.5,         // leave VR this long after play ends (menus are on the page)
  playModes:Object.freeze(['entering','running','paused']),
});

// Standard mapping index ← [hand, xr-standard button index].
// xr-standard: 0 trigger, 1 squeeze, 3 thumbstick press, 4 A/X, 5 B/Y.
// B acts as Start (restart, choose in the multiplayer offer): Standard B (1) would open
// the exit dialog, which is not visible in VR.
const BUTTONS=Object.freeze([
  [0,['right',4]],   // A: fire / select
  [2,['left',4]],    // X
  [3,['left',5]],    // Y: pause
  [4,['left',1]],    // LB: left grip
  [5,['right',1]],   // RB: right grip
  [6,['left',0]],    // LT: left trigger
  [7,['right',0]],   // RT: right trigger
  [9,['left',3]],    // Start: left stick press
  [10,['right',3]],  // right stick press
  [9,['right',5]],   // B: Start (see above)
]);
// Pinches: Standard buttons pressed while a hand pinches. Cycles: d-pad left/right
// (turn). Clu: RT (fire) and LB (turbo); steering needs a controller.
export const PINCH_BUTTONS=Object.freeze({cycle:Object.freeze({left:14,right:15}),tank:Object.freeze({left:4,right:7})});
/** A hand or gaze-and-pinch source (no controller); its select events are pinches. */
export const pinchSource=source=>!!source&&(!!source.hand||source.targetRayMode==='transient-pointer'||!source.gamepad);

class VrMode{
  constructor(){
    this.session=null;this.renderer=null;this.pending=null;this.windowFrame=null;
    this.supported=false;this.rig=null;this.camera=null;this.playSeen=false;this.outsidePlay=0;
    this.listeners=new Set();this.pinch={left:{down:0,latched:false},right:{down:0,latched:false}};
    this.stats={sessions:0,lastFps:null,scale:null};
    this.pad={id:'WebXR controllers (Standard mapping)',index:100,connected:true,mapping:'standard',timestamp:0,
      axes:[0,0,0,0],buttons:Array.from({length:17},()=>({pressed:false,touched:false,value:0}))};
  }
  get active(){return !!this.session;}
  /** Resolves whether an immersive VR session can be offered; repeats on device changes. */
  async detect(){
    const xr=navigator.xr;if(!xr)return false;
    if(!this.watching){this.watching=true;xr.addEventListener?.('devicechange',()=>void this.detect());}
    let supported=false;
    try{supported=await xr.isSessionSupported(VR_MODE.sessionMode);}catch{supported=false;}
    if(supported!==this.supported){this.supported=supported;this.emit();}
    return supported;
  }
  onChange(fn){this.listeners.add(fn);return ()=>this.listeners.delete(fn);}
  emit(){for(const fn of this.listeners)fn(this);}
  attach(renderer){this.renderer=renderer;}
  /** Must be called from a user gesture (a click). */
  async enter(){
    if(this.session||!this.renderer||!navigator.xr)return false;
    const session=await navigator.xr.requestSession(VR_MODE.sessionMode,{optionalFeatures:['local-floor']});
    const xr=this.renderer.xr;
    xr.setReferenceSpaceType(VR_MODE.referenceSpace);
    this.scale=Math.min(VR_MODE.framebufferScale,loadScale());
    xr.setFramebufferScaleFactor(this.scale);
    xr.setFoveation(VR_MODE.foveation);
    session.addEventListener('end',()=>this.ended());
    const pinch=down=>event=>{
      if(!pinchSource(event.inputSource))return;
      const p=this.pinch[event.inputSource.handedness==='left'?'left':'right'];
      p.down=Math.max(0,p.down+(down?1:-1));if(down)p.latched=true;
    };
    session.addEventListener('selectstart',pinch(true));session.addEventListener('selectend',pinch(false));
    // Set before the session starts: three.js stops its window loop on session start
    // and restarts it on session end, so frames never come from both.
    this.renderer.setAnimationLoop(time=>this.runPending(time));
    try{await xr.setSession(session);}
    catch(error){this.renderer.setAnimationLoop(null);void session.end().catch(()=>{});throw error;}
    this.session=session;this.playSeen=false;this.outsidePlay=0;
    this.frames={start:null,last:null,count:0,slow:0,decided:false};this.stats.sessions++;this.stats.scale=this.scale;
    // Take over the game loop's pending frame from the window.
    if(this.windowFrame!==null){cancelAnimationFrame(this.windowFrame);this.windowFrame=null;}
    this.emit();
    return true;
  }
  exit(){return this.session?.end().catch(()=>{});}
  ended(){
    this.session=null;this.pinch.left={down:0,latched:false};this.pinch.right={down:0,latched:false};
    this.hud?.mesh.removeFromParent();
    this.renderer?.setAnimationLoop(null);
    if(this.renderer)this.renderer.xr.enabled=false;
    // Hand the game loop's pending frame back to the window.
    if(this.pending&&this.windowFrame===null)this.windowFrame=requestAnimationFrame(time=>{this.windowFrame=null;this.runPending(time);});
    this.emit();
  }
  runPending(time){
    if(this.session)this.measure(time);
    const fn=this.pending;this.pending=null;fn?.(time);
    // The game stops drawing on ending screens; leave VR then too.
    if(this.session&&this.playSeen&&performance.now()-(this.lastDrawnAt??0)>=VR_MODE.endAfterPlaySeconds*1000)void this.exit();
  }
  /** Headset frame times: after measureSeconds, sets the resolution for the next session. */
  measure(time){
    const f=this.frames;if(!f||!Number.isFinite(time))return;
    if(f.last!==null){
      const interval=1000/(this.session?.frameRate||VR_SCALE.assumedHz);
      f.count++;if(time-f.last>interval*VR_SCALE.slowFactor)f.slow++;
    }else f.start=time;
    f.last=time;
    const seconds=(time-f.start)/1000;
    if(f.count>0)this.stats.lastFps=Math.round(f.count/Math.max(seconds,1e-3));
    if(!f.decided&&seconds>=VR_SCALE.measureSeconds){
      f.decided=true;
      try{localStorage.setItem(VR_SCALE.key,String(nextVrScale(this.scale,f.slow/f.count)));}catch{}
    }
  }
  /** One line for FEEDBACK emails, or null if the browser offers no VR. */
  summary(){
    if(!this.supported&&!this.stats.sessions)return null;
    const {sessions,lastFps,scale}=this.stats;
    return `${this.supported?'offered':'not offered'}; ${sessions} session${sessions===1?'':'s'} this visit${sessions?`; last ${lastFps??'?'} fps at ${scale}x resolution`:''}`;
  }
  /** GameLoop's frame scheduler: the headset's frames while presenting, the window's otherwise. */
  requestFrame(fn){
    this.pending=fn;
    if(this.session)return 'xr';
    if(this.windowFrame===null)this.windowFrame=requestAnimationFrame(time=>{this.windowFrame=null;this.runPending(time);});
    return 'window';
  }
  cancelFrame(){this.pending=null;}
  /** Gamepads for the gamepad code: the browser's, plus the WebXR controllers as one Standard pad. */
  gamepads({cycle=false}={}){
    const pads=[...(navigator.getGamepads?.()??[])];
    if(!this.session)return pads;
    const hands={};
    for(const source of this.session.inputSources??[])if(source.gamepad&&!pinchSource(source)&&(source.handedness==='left'||source.handedness==='right'))hands[source.handedness]=source.gamepad;
    const pinching=['left','right'].filter(hand=>this.pinch[hand].down>0||this.pinch[hand].latched);
    for(const hand of ['left','right'])this.pinch[hand].latched=false;
    // The pad is offered for the whole session, neutral when idle, so the gamepad code
    // has seen it at rest before the first pinch (a new pad must be neutral to arm).
    const pad=this.pad,stick=(g)=>g?[g.axes[2]??g.axes[0]??0,g.axes[3]??g.axes[1]??0]:[0,0];
    pad.axes=[...stick(hands.left),...stick(hands.right)];
    pad.buttons.forEach(b=>{b.pressed=false;b.touched=false;b.value=0;});
    const press=(standard,b)=>{const out=pad.buttons[standard];out.pressed||=!!b.pressed;out.touched||=!!b.touched;out.value=Math.max(out.value,b.value??0);};
    for(const [standard,[hand,index]] of BUTTONS){const b=hands[hand]?.buttons[index];if(b)press(standard,b);}
    for(const hand of pinching)press(PINCH_BUTTONS[cycle?'cycle':'tank'][hand],{pressed:true,touched:true,value:1});
    pad.timestamp=performance.now();
    // A real gamepad comes first so the gamepad code keeps using it.
    return [...pads.filter(Boolean),pad];
  }
  /** Draws the frame to the headset. `camera` is the game camera after the camera rig's update. */
  render(renderer,scene,camera,mode){
    if(!this.rig){
      this.rig=new THREE.Group();this.rig.name='VR viewer';
      this.camera=new THREE.PerspectiveCamera();this.rig.add(this.camera);
    }
    if(this.rig.parent!==scene)scene.add(this.rig);
    camera.updateMatrixWorld();
    const forward=new THREE.Vector3(0,0,-1).applyQuaternion(camera.getWorldQuaternion(new THREE.Quaternion()));
    this.rig.position.copy(camera.getWorldPosition(new THREE.Vector3()));
    this.rig.rotation.set(0,Math.atan2(-forward.x,-forward.z),0);
    this.camera.near=camera.near;this.camera.far=camera.far;
    this.lastDrawnAt=performance.now();
    (this.hud??=new VrHud()).update(this.rig,this.lastDrawnAt);
    renderer.xr.enabled=true;
    try{renderer.render(scene,this.camera);}finally{renderer.xr.enabled=false;}
    this.trackPlay(mode);
  }
  /** Ends the session shortly after play ends: menus and results are on the page. */
  trackPlay(mode){
    const playing=VR_MODE.playModes.includes(mode);
    if(playing){this.playSeen=true;this.outsidePlay=0;return;}
    if(!this.playSeen)return;
    const now=performance.now();
    this.outsideSince=this.outsidePlay?this.outsideSince:now;this.outsidePlay=1;
    if(now-this.outsideSince>=VR_MODE.endAfterPlaySeconds*1000)void this.exit();
  }
}

export const vrMode=new VrMode();
