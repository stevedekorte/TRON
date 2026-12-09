// Custom key and controller bindings (src/app/key-bindings.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import {KeyBindings,KeyTranslator,effectiveBindings,assignBinding,loadKeyBindings,KEY_BINDINGS,bindableKey,keyLabel} from '../../src/app/key-bindings.js';
import {GamepadController} from '../../src/app/gamepad-controller.js';
import {InputController} from '../../src/app/input-controller.js';
import {unwiredKey} from '../../src/ui/controls-hint.js';
import {controlsHelpGroups} from '../../src/ui/controls-help.js';

const memory=()=>{const data=new Map();return {getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,String(v)),data};};
const key=(code,more={})=>({code,repeat:false,...more});
const pad=()=>({index:0,connected:true,mapping:'standard',axes:[0,0,0,0],buttons:Array.from({length:17},()=>({value:0,pressed:false}))});

test('defaults translate keys to themselves; unbound canonical keys are blocked, fixed keys pass',()=>{
  const b=new KeyBindings(memory());
  for(const code of ['KeyW','ArrowUp','Space','KeyJ','ShiftRight'])assert.equal(b.translate('tank',code),code);
  assert.equal(b.translate('arena','KeyQ'),'KeyQ');
  assert.equal(b.translate('tank','Enter'),'Enter','Enter skips Clu\'s intro');
  assert.equal(b.translate('arena','Escape'),'Escape');
  assert.equal(b.translate('tank','KeyZ'),'KeyZ','an unused key passes (and does nothing)');
});

test('rebinding moves the action: the new key gives the old code and the old key stops',()=>{
  const b=new KeyBindings(memory());
  b.assign('arena','turbo','keys',0,'KeyZ');
  assert.equal(b.translate('arena','KeyZ'),'KeyW');
  assert.equal(b.translate('arena','KeyW'),null);
  assert.equal(b.translate('arena','ArrowUp'),'ArrowUp','the second slot is unchanged');
  // Slot 2 of a one-key action gives its one code.
  b.assign('arena','sidestepLeft','keys',1,'KeyX');
  assert.equal(b.translate('arena','KeyX'),'KeyQ');
  // Clu is a separate set.
  assert.equal(b.translate('tank','KeyW'),'KeyW');assert.equal(b.translate('tank','KeyZ'),'KeyZ');
});

test('a key already used in the set swaps places; clearing leaves the slot empty',()=>{
  let o=assignBinding({},'tank','fire','keys',0,'KeyF');
  let e=effectiveBindings(o).tank;
  assert.deepEqual(e.fire.keys,['KeyF',null]);assert.deepEqual(e.center.keys,['Space',null]);
  o=assignBinding(o,'tank','fire','keys',0,null);e=effectiveBindings(o).tank;
  assert.deepEqual(e.fire.keys,[null,null]);
  // Swapping within one action's own slots.
  o=assignBinding({},'tank','forward','keys',1,'KeyW');e=effectiveBindings(o).tank;
  assert.deepEqual(e.forward.keys,['ArrowUp','KeyW']);
});

test('outside the arena follows the arena until changed there',()=>{
  const b=new KeyBindings(memory());
  b.assign('arena','left','keys',0,'KeyH');
  assert.equal(b.translate('road','KeyH'),'KeyA','steer left follows turn left');
  assert.equal(b.effective.road.steerLeft.inherited,true);
  b.assign('road','steerLeft','keys',0,'KeyG');
  assert.equal(b.translate('road','KeyG'),'KeyA');assert.equal(b.translate('road','KeyH'),'KeyH');
  assert.equal(b.effective.road.steerLeft.inherited,false);
  b.assign('arena','left','keys',0,'KeyB');assert.equal(b.translate('road','KeyB'),'KeyB','no longer follows');
  b.reset('road');assert.equal(b.translate('road','KeyB'),'KeyA');
  // An inherited key that collides with a road-only action keeps the first action.
  b.assign('arena','turbo','keys',0,'ShiftLeft');
  assert.equal(b.translate('road','ShiftLeft'),'KeyW');assert.deepEqual(b.effective.road.boost.keys,[null,'ShiftRight']);
});

test('saved bindings reload; other versions and junk fall back to the defaults',()=>{
  const storage=memory();
  new KeyBindings(storage).assign('tank','fire','keys',0,'KeyE');
  assert.equal(new KeyBindings(storage).translate('tank','KeyE'),'Space');
  storage.setItem(KEY_BINDINGS.storageKey,JSON.stringify({version:KEY_BINDINGS.version+1,sets:{tank:{fire:{keys:['KeyE'],pad:[]}}}}));
  assert.deepEqual(loadKeyBindings(storage),{});
  storage.setItem(KEY_BINDINGS.storageKey,'{not json');assert.deepEqual(loadKeyBindings(storage),{});
  storage.setItem(KEY_BINDINGS.storageKey,JSON.stringify({version:KEY_BINDINGS.version,sets:{tank:{fire:{keys:['Escape',7],pad:[99]}}}}));
  assert.deepEqual(effectiveBindings(loadKeyBindings(storage)).tank.fire,{keys:[null,null],pad:[null,null],inherited:false});
});

test('fixed and system keys cannot be bound; labels use US names without a layout',()=>{
  for(const code of ['Escape','KeyY','KeyN','Tab','ControlLeft','MetaRight','AltLeft','F5','CapsLock'])assert.equal(bindableKey(code),false,code);
  for(const code of ['KeyZ','ShiftLeft','Space','Digit4','Slash','Numpad8'])assert.equal(bindableKey(code),true,code);
  assert.deepEqual(['KeyW','ArrowLeft','ShiftRight','Digit4','Slash','Numpad8'].map(keyLabel),['W','LEFT','R SHIFT','4','/','NUM 8']);
});

test('release matches the press, even across a set change; a second key for the same code holds it',()=>{
  const b=new KeyBindings(memory());b.assign('arena','sidestepLeft','keys',1,'KeyX');
  const t=new KeyTranslator();let set='arena';const tr=code=>b.translate(set,code);
  assert.equal(t.down(key('KeyQ'),tr),'KeyQ');assert.equal(t.down(key('KeyX'),tr),'KeyQ');
  assert.equal(t.up(key('KeyQ'),tr),null,'X still holds sidestep');
  set='road';assert.equal(t.up(key('KeyX'),tr),'KeyQ');
  const synthetic=key('KeyP',{tronCanonical:true});assert.equal(t.down(synthetic,()=>null),'KeyP');
  assert.equal(t.held.size,0,'synthetic presses are not remembered');
  // Clearing input forgets held keys (focus loss: no key-up arrives).
  const input=new InputController();input.translator.down(key('KeyX'),tr);input.clearKeys();assert.equal(input.translator.held.size,0);
});

test('controller buttons follow the bindings during play; menus keep the fixed buttons',()=>{
  const b=new KeyBindings(memory());
  b.assign('tank','fire','pad',0,4);
  const p=pad(),g=new GamepadController();g.poll([p]);
  p.buttons[4].value=1;
  let r=g.poll([p],{playing:true,padBindings:b.padTable('tank')});
  assert(r.held.has('Space')&&r.pressed.includes('Space'),'LB fires');assert(!r.held.has('ShiftLeft'),'LB no longer turbo (swapped to RT)');
  p.buttons[4].value=0;p.buttons[7].value=1;r=g.poll([p],{playing:true,padBindings:b.padTable('tank')});
  assert(r.held.has('ShiftLeft'),'RT took LB\'s old turbo');
  p.buttons[7].value=0;g.poll([p]);p.buttons[3].value=1;
  assert(g.poll([p],{playing:false,padBindings:b.padTable('tank')}).pressed.includes('KeyP'),'menu: Y is fixed');
  // Arena: a turn bound to a button is held (road steer) and pressed (arena turn).
  b.assign('arena','left','pad',0,11);p.buttons[3].value=0;g.poll([p]);p.buttons[11].value=1;
  r=g.poll([p],{playing:true,cycle:true,padBindings:b.padTable('arena')});
  assert(r.held.has('KeyA')&&r.pressed.includes('KeyA'));
});

test('the hint and the help panel follow the bindings',()=>{
  const b=new KeyBindings(memory());b.assign('arena','turbo','keys',0,'KeyZ');
  assert.equal(unwiredKey(key('KeyZ'),'arena',b),false);assert.equal(unwiredKey(key('KeyW'),'arena',b),true);
  assert.equal(unwiredKey(key('KeyY'),'arena',b),false,'fixed keys stay wired');
  const driving=controlsHelpGroups({cycle:true,bindings:b.effective})[0];
  assert(driving.includes('Z OR UP / TURBO'),driving.join('|'));
  b.assign('tank','fire','pad',1,null);b.assign('tank','fire','pad',0,2);
  assert(controlsHelpGroups({cycle:false,bindings:b.effective}).at(-2).includes('X / SQUARE / FIRE'));
});

test('touch controls on other touch displays: off unless turned on; the help panel lists them when on',async()=>{
  const {touchCapable,loadTouchPreference,saveTouchPreference}=await import('../../src/app/touch-preference.js');
  const storage={...memory(),removeItem(k){this.data.delete(k);}};
  assert.equal(touchCapable({maxTouchPoints:0}),false);assert.equal(touchCapable({maxTouchPoints:10}),true);
  assert.equal(loadTouchPreference(storage),false);
  saveTouchPreference(true,storage);assert.equal(loadTouchPreference(storage),true);
  saveTouchPreference(false,storage);assert.equal(loadTouchPreference(storage),false);
  assert.equal(controlsHelpGroups({cycle:true})[0][0],'DRIVING');
  assert.equal(controlsHelpGroups({cycle:true,touch:true})[0][0],'TOUCH CONTROLS');
  assert.equal(controlsHelpGroups({cycle:false,touch:true})[0][0],'TOUCH CONTROLS');
});

test('tablets get the row of touch buttons, phones the edge zones',async()=>{
  const {largeTouchScreen}=await import('../../src/app/touch-preference.js');
  for(const [w,h] of [[390,844],[430,932],[844,390],[412,915]])assert.equal(largeTouchScreen({width:w,height:h}),false,`${w}x${h}`);
  for(const [w,h] of [[744,1133],[820,1180],[1366,1024],[1280,800]])assert.equal(largeTouchScreen({width:w,height:h}),true,`${w}x${h}`);
  assert(controlsHelpGroups({cycle:true,mobile:true,buttons:true})[0].includes('▶▶ / HOLD TURBO'));
  assert(controlsHelpGroups({cycle:true,mobile:true})[0].includes('HOLD TOP EDGE / TURBO'));
});
