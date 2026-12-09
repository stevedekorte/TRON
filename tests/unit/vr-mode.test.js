import test from 'node:test';
import assert from 'node:assert/strict';
import {vrMode,nextVrScale,pinchSource,VR_SCALE} from '../../src/xr/vr-mode.js';
import {GamepadController} from '../../src/app/gamepad-controller.js';

const pad=()=>({axes:[0,0,0,0],buttons:Array.from({length:7},()=>({pressed:false,touched:false,value:0}))});
function withSession(fn){
 const left={handedness:'left',gamepad:pad()},right={handedness:'right',gamepad:pad()};
 globalThis.navigator??={};const real=navigator.getGamepads;navigator.getGamepads=()=>[];
 vrMode.session={inputSources:[left,right]};
 try{fn(left.gamepad,right.gamepad);}finally{vrMode.session=null;navigator.getGamepads=real;}
}

test('vr: WebXR controllers become one Standard-mapping gamepad for the game',()=>{
 withSession((left,right)=>{
  right.axes[3]=-1;left.axes[2]=.5;right.buttons[0]={pressed:true,value:1};left.buttons[1]={pressed:true,value:1};right.buttons[5]={pressed:true,value:1};
  const [standard]=vrMode.gamepads();
  assert.equal(standard.mapping,'standard');
  assert.deepEqual(standard.axes,[.5,0,0,-1],'left stick → axes 0/1, right stick → axes 2/3');
  assert.equal(standard.buttons[7].pressed,true,'right trigger → RT');
  assert.equal(standard.buttons[4].pressed,true,'left grip → LB');
  assert.equal(standard.buttons[1].pressed,false,'Standard B (exit dialog, not visible in VR) is never pressed');
  assert.equal(standard.buttons[9].pressed,true,'right B acts as Start (restart, offer choice)');
  // The game's gamepad code drives Clu with the right stick and fires with RT. It
  // ignores a pad until everything has been released once.
  const controller=new GamepadController();
  for(const p of [left,right]){p.axes.fill(0);p.buttons.forEach((_,i)=>p.buttons[i]={pressed:false,value:0});}
  controller.poll(vrMode.gamepads(),{playing:true});
  right.axes[3]=-1;right.buttons[0]={pressed:true,value:1};
  const out=controller.poll(vrMode.gamepads(),{playing:true});
  assert.ok(out.axes.throttle>0.9,'right stick forward throttles');
  assert.ok(out.held.has('Space')&&out.pressed.includes('Space'),'right trigger fires');
 });
});

test('vr: without a session the browser gamepads pass through unchanged',()=>{
 globalThis.navigator??={};const real=navigator.getGamepads,p={index:0};navigator.getGamepads=()=>[p];
 try{assert.deepEqual(vrMode.gamepads(),[p]);}finally{navigator.getGamepads=real;}
});

test('vr: while presenting, the game loop frame waits for the headset frame',()=>{
 let ran=0;vrMode.session={};
 try{
  assert.equal(vrMode.requestFrame(()=>ran++),'xr');
  assert.equal(ran,0);vrMode.runPending(16);assert.equal(ran,1,'the headset frame runs it');
  vrMode.runPending(32);assert.equal(ran,1,'once');
 }finally{vrMode.session=null;vrMode.pending=null;}
});

test('vr: pinches press buttons of the same pad; a pinch shorter than a frame still counts',()=>{
 globalThis.navigator??={};const real=navigator.getGamepads;navigator.getGamepads=()=>[];
 vrMode.session={inputSources:[{handedness:'left',hand:{},targetRayMode:'tracked-pointer'}]};
 try{
  const controller=new GamepadController(),poll=cycle=>controller.poll(vrMode.gamepads({cycle}),{playing:true,cycle});
  poll(true);poll(true);
  // Left pinch in the cycle game turns left (d-pad left), even if released before the frame.
  vrMode.pinch.left={down:0,latched:true};
  assert.deepEqual(poll(true).pressed,['ArrowLeft']);
  assert.deepEqual(poll(true).pressed,[],'one turn per pinch');
  // Clu: right pinch fires, left pinch holds turbo.
  vrMode.pinch.right={down:1,latched:true};let out=poll(false);
  assert.ok(out.held.has('Space')&&out.pressed.includes('Space'));
  vrMode.pinch.right={down:0,latched:false};vrMode.pinch.left={down:1,latched:false};out=poll(false);
  assert.ok(out.held.has('ShiftLeft')&&!out.held.has('Space'));
 }finally{vrMode.session=null;vrMode.pinch={left:{down:0,latched:false},right:{down:0,latched:false}};navigator.getGamepads=real;}
});

test('vr: hands and gaze-and-pinch are pinch sources; controllers are not',()=>{
 assert.equal(pinchSource({hand:{},gamepad:{}}),true);
 assert.equal(pinchSource({targetRayMode:'transient-pointer'}),true);
 assert.equal(pinchSource({targetRayMode:'tracked-pointer',gamepad:{buttons:[]}}),false);
});

test('vr: resolution for the next session follows the share of slow frames',()=>{
 assert.equal(nextVrScale(1,.4),.85);assert.equal(nextVrScale(.7,.5),VR_SCALE.min);
 assert.equal(nextVrScale(.85,.01),.95);assert.equal(nextVrScale(1,0),1);assert.equal(nextVrScale(.85,.1),.85);
});

test('vr: the feedback line is absent without VR and summarises sessions with it',()=>{
 const saved={supported:vrMode.supported,stats:vrMode.stats};
 try{
  vrMode.supported=false;vrMode.stats={sessions:0,lastFps:null,scale:null};assert.equal(vrMode.summary(),null);
  vrMode.supported=true;vrMode.stats={sessions:2,lastFps:71,scale:.85};assert.equal(vrMode.summary(),'offered; 2 sessions this visit; last 71 fps at 0.85x resolution');
 }finally{Object.assign(vrMode,saved);}
});
