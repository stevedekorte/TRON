import test from 'node:test';
import assert from 'node:assert/strict';
import {vrMode} from '../../src/xr/vr-mode.js';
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
  assert.equal(standard.buttons[1].pressed,false,'B stays unmapped (its exit dialog is not visible in VR)');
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
