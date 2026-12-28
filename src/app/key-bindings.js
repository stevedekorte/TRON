// Custom key and controller bindings (CONTROLS on the program menu).
//
// There are three binding sets: Clu's tank, the light cycle in the arena, and the light
// cycle outside it (road mode). The game code still reads the original key codes, the
// "canonical" codes: a physical key is translated to the canonical code of the action
// it is bound to, once, as it arrives (KeyTranslator). So W bound to nothing and Z bound
// to turbo means Z arrives as KeyW and W arrives as nothing.
//
//  - Each action has two key slots and two controller slots. Slot n of an action
//    translates to the action's nth canonical code (W → KeyW, Up → ArrowUp), or its
//    first when it has only one.
//  - Keys that are not bound in the set pass through unchanged unless they are one of
//    the set's canonical codes, so fixed keys (Escape, Y, N, Tab, and Enter for Clu's
//    intro) keep working and a moved action's old key stops working.
//  - Outside the arena, actions copy their arena counterpart (accelerate ← turbo, steer
//    ← turn, the cameras and restart) until the player changes them there.
//  - Controller sticks, the d-pad, B (home), Back (help) and Start are fixed; the other
//    buttons are bound like keys. Controller bindings emit the canonical codes too.
//  - Saved per browser in localStorage; only the player's changes are stored.

export const KEY_BINDINGS=Object.freeze({storageKey:'tron-key-bindings',version:1,slots:2});

// kind: how a controller button acts. hold = while down; press = once per press;
// both = held, plus a press (turns, fire).
const action=(id,label,keys,pad=[],kind='hold',more={})=>Object.freeze({id,label,keys:Object.freeze(keys),pad:Object.freeze(pad),kind,...more});
const CYCLE_CAMERA=[
  action('firstPerson','FIRST PERSON',['KeyP'],[3],'press'),
  action('glanceLeft','GLANCE LEFT',['KeyJ']),
  action('glanceRight','GLANCE RIGHT',['KeyL']),
  action('halfGlanceLeft','HALF GLANCE LEFT',['KeyU']),
  action('halfGlanceRight','HALF GLANCE RIGHT',['KeyO']),
  action('zoomIn','CAMERA CLOSER',['KeyI']),
  action('zoomOut','CAMERA FARTHER',['KeyK']),
  action('aerial','AERIAL CAMERA',['KeyV'],[10],'press'),
  action('restart','RESTART',['Enter','NumpadEnter'],[],'press'),
];
export const BINDING_SETS=Object.freeze([
  Object.freeze({id:'tank',title:'CLU',actions:Object.freeze([
    action('forward','FORWARD',['KeyW','ArrowUp']),
    action('left','TURN LEFT',['KeyA','ArrowLeft']),
    action('reverse','REVERSE',['KeyS','ArrowDown']),
    action('right','TURN RIGHT',['KeyD','ArrowRight']),
    action('turbo','HOLD TURBO',['ShiftLeft','ShiftRight'],[4,6]),
    action('fire','FIRE',['Space'],[7,0],'both'),
    action('turretLeft','TURRET LEFT',['KeyJ']),
    action('turretRight','TURRET RIGHT',['KeyL']),
    action('aimUp','AIM UP',['KeyI']),
    action('aimDown','AIM DOWN',['KeyK']),
    action('center','CENTER + LEVEL TURRET',['KeyF'],[2],'press'),
    action('gunner','GUNNER VIEW',['KeyP'],[3],'press'),
    action('gunnerZoom','GUNNER ZOOM',['KeyO'],[5],'press'),
    action('aerial','AERIAL CAMERA',['KeyV'],[10],'press'),
    action('askBit','ASK BIT (HOLD, SPEAK)',['KeyT'],[11]),
    action('leaveCraft','LEAVE RECOGNIZER',['KeyE'],[],'press'),
  ])}),
  Object.freeze({id:'arena',title:'LIGHT CYCLE · ARENA',actions:Object.freeze([
    action('left','TURN LEFT',['KeyA','ArrowLeft'],[],'both'),
    action('right','TURN RIGHT',['KeyD','ArrowRight'],[],'both'),
    action('turbo','TURBO',['KeyW','ArrowUp'],[7]),
    action('slow','BRAKE',['KeyS','ArrowDown'],[6]),
    action('sidestepLeft','SIDESTEP LEFT',['KeyQ'],[4]),
    action('sidestepRight','SIDESTEP RIGHT',['KeyE'],[5]),
    ...CYCLE_CAMERA,
  ])}),
  Object.freeze({id:'road',title:'LIGHT CYCLE · OUTSIDE THE ARENA',actions:Object.freeze([
    action('steerLeft','STEER LEFT',['KeyA','ArrowLeft'],[],'both',{inherits:'left'}),
    action('steerRight','STEER RIGHT',['KeyD','ArrowRight'],[],'both',{inherits:'right'}),
    action('accelerate','ACCELERATE + TURBO',['KeyW','ArrowUp'],[7],'hold',{inherits:'turbo'}),
    action('brake','BRAKE / REVERSE',['KeyS','ArrowDown'],[6],'hold',{inherits:'slow'}),
    action('boost','HOLD TURBO',['ShiftLeft','ShiftRight']),
    ...CYCLE_CAMERA.map(a=>Object.freeze({...a,inherits:a.id})),
  ])}),
]);
export const SET_IDS=Object.freeze(BINDING_SETS.map(s=>s.id));
const SETS=Object.fromEntries(BINDING_SETS.map(s=>[s.id,s]));
export const bindingActions=set=>SETS[set].actions;

// Keys the player cannot bind: home, help, the enemy AI switch, the survey/tuning key,
// and keys the browser or system treat as shortcuts.
export const FIXED_KEYS=Object.freeze(new Set(['Escape','KeyY','KeyN','Tab']));
const UNBINDABLE=/^(Control|Alt|Meta|OS|CapsLock|NumLock|ScrollLock|Fn|F\d+$|ContextMenu|PrintScreen|Pause|Insert|Audio|Media|Volume|Browser|Launch|Lang|Convert|NonConvert|KanaMode|Power|Sleep|WakeUp|Eject|Help|Unidentified)/;
export const bindableKey=code=>!!code&&!FIXED_KEYS.has(code)&&!UNBINDABLE.test(code);
// Standard-mapping buttons that can be bound. 1 (B: home), 8 (Back: help), 9 (Start) and
// the d-pad (12-15) are fixed.
export const PAD_BUTTONS=Object.freeze([0,2,3,4,5,6,7,10,11]);
const PAD_NAMES={0:'A / CROSS',1:'B / CIRCLE',2:'X / SQUARE',3:'Y / TRIANGLE',4:'LB',5:'RB',6:'LT',7:'RT',8:'BACK / SHARE',9:'START',10:'LEFT STICK CLICK',11:'RIGHT STICK CLICK'};
export const padLabel=button=>PAD_NAMES[button]??`BUTTON ${button}`;

// Labels: the player's own keyboard layout where the browser reports it (Chrome), else US names.
const NAMES={Space:'SPACE',Enter:'ENTER',NumpadEnter:'NUM ENTER',ShiftLeft:'L SHIFT',ShiftRight:'R SHIFT',ArrowUp:'UP',ArrowDown:'DOWN',ArrowLeft:'LEFT',ArrowRight:'RIGHT',
  Backspace:'BACKSPACE',Delete:'DELETE',Home:'HOME',End:'END',PageUp:'PAGE UP',PageDown:'PAGE DOWN',Comma:',',Period:'.',Slash:'/',Semicolon:';',Quote:"'",
  BracketLeft:'[',BracketRight:']',Backslash:'\\',Minus:'-',Equal:'=',Backquote:'`',IntlBackslash:'\\'};
let layout=null;
export async function loadKeyboardLayout(keyboard=globalThis.navigator?.keyboard){
  try{layout=await keyboard?.getLayoutMap?.()??null;}catch{layout=null;}
  return layout;
}
export function keyLabel(code){
  if(!code)return '';
  const printed=/^(Key|Digit|Comma|Period|Slash|Semicolon|Quote|Bracket|Backslash|Minus|Equal|Backquote|IntlBackslash)/.test(code)?layout?.get?.(code):null;
  if(printed&&printed.trim())return printed.toUpperCase();
  if(NAMES[code])return NAMES[code];
  if(/^Key[A-Z]$/.test(code))return code.slice(3);
  if(/^Digit\d$/.test(code))return code.slice(5);
  if(/^Numpad/.test(code))return `NUM ${code.slice(6).toUpperCase()}`;
  return code.toUpperCase();
}

const canonical=(a,slot)=>a.keys[slot]??a.keys[0];
const blank=()=>Array(KEY_BINDINGS.slots).fill(null);
const fill=list=>{const out=blank();list.slice(0,KEY_BINDINGS.slots).forEach((v,i)=>{out[i]=v??null;});return out;};

/** The bindings in effect: {set:{actionId:{keys:[..],pad:[..]}}}. A key or button used twice in a set keeps its first action. */
export function effectiveBindings(overrides={}){
  const result={};
  for(const set of BINDING_SETS){
    const own=overrides[set.id]??{},entries={};
    for(const a of set.actions){
      const saved=own[a.id];
      const base=saved?{keys:fill(saved.keys??[]),pad:fill(saved.pad??[])}
        :a.inherits&&result.arena?.[a.inherits]?{keys:[...result.arena[a.inherits].keys],pad:[...result.arena[a.inherits].pad]}
        :{keys:fill(a.keys),pad:fill(a.pad)};
      base.inherited=!saved&&!!a.inherits;
      entries[a.id]=base;
    }
    for(const field of ['keys','pad']){
      const used=new Set();
      for(const a of set.actions)entries[a.id][field]=entries[a.id][field].map(v=>{
        const ok=v!==null&&v!==undefined&&(field==='keys'?bindableKey(v):PAD_BUTTONS.includes(v))&&!used.has(v);
        if(ok)used.add(v);return ok?v:null;
      });
    }
    result[set.id]=entries;
  }
  return result;
}

/** Physical key → canonical code for one set, and the canonical codes that never pass through. */
export function keyTable(effective,set){
  const map=new Map(),blocked=new Set();
  for(const a of SETS[set].actions){
    for(const code of a.keys)blocked.add(code);
    effective[set][a.id].keys.forEach((code,slot)=>{if(code)map.set(code,canonical(a,slot));});
  }
  return {map,blocked};
}
export function translateKey(table,code){
  if(table.map.has(code))return table.map.get(code);
  return table.blocked.has(code)?null:code;
}
/** Controller buttons for one set: [{button,code,kind}]. */
export function padTable(effective,set){
  const rows=[];
  for(const a of SETS[set].actions)for(const button of effective[set][a.id].pad)if(button!==null)rows.push({button,code:a.keys[0],kind:a.kind});
  return rows;
}

/** Validates saved overrides; anything unexpected is dropped. */
export function loadKeyBindings(storage=globalThis.localStorage){
  try{
    const saved=JSON.parse(storage?.getItem(KEY_BINDINGS.storageKey)||'null');
    if(!saved||saved.version!==KEY_BINDINGS.version||typeof saved.sets!=='object')return {};
    const out={};
    for(const set of BINDING_SETS){
      const own=saved.sets[set.id];if(!own||typeof own!=='object')continue;
      for(const a of set.actions){
        const entry=own[a.id];if(!entry||!Array.isArray(entry.keys)||!Array.isArray(entry.pad))continue;
        (out[set.id]??={})[a.id]={keys:fill(entry.keys.map(k=>typeof k==='string'?k:null)),pad:fill(entry.pad.map(b=>Number.isInteger(b)?b:null))};
      }
    }
    return out;
  }catch{return {};}
}
export function saveKeyBindings(overrides,storage=globalThis.localStorage){
  try{storage?.setItem(KEY_BINDINGS.storageKey,JSON.stringify({version:KEY_BINDINGS.version,sets:overrides}));}catch{}
}

/** Binds `value` (a key code or button, or null to clear) to one slot. If another slot in the set has it, the two swap. */
export function assignBinding(overrides,set,id,field,slot,value){
  const effective=effectiveBindings(overrides)[set],next=structuredClone(overrides);
  const own=next[set]??={};
  const entry=id=>own[id]??={keys:[...effective[id].keys],pad:[...effective[id].pad]};
  const previous=effective[id][field][slot];
  if(value!==null){
    for(const a of SETS[set].actions){
      const at=effective[a.id][field].indexOf(value);
      if(at>=0&&!(a.id===id&&at===slot))entry(a.id)[field][at]=previous;
    }
  }
  entry(id)[field][slot]=value;
  return next;
}
export function resetBindingSet(overrides,set){const next=structuredClone(overrides);delete next[set];return next;}

/** The saved bindings and their lookup tables, shared by the game and the CONTROLS screen. */
export class KeyBindings{
  constructor(storage=globalThis.localStorage){this.storage=storage;this.listeners=new Set();this.setOverrides(loadKeyBindings(storage),false);}
  setOverrides(overrides,save=true){
    this.overrides=overrides;this.effective=effectiveBindings(overrides);
    this.tables=Object.fromEntries(SET_IDS.map(set=>[set,keyTable(this.effective,set)]));
    this.pads=Object.fromEntries(SET_IDS.map(set=>[set,padTable(this.effective,set)]));
    if(save)saveKeyBindings(overrides,this.storage);
    for(const fn of this.listeners)fn(this);
  }
  assign(set,id,field,slot,value){this.setOverrides(assignBinding(this.overrides,set,id,field,slot,value));}
  reset(set){this.setOverrides(resetBindingSet(this.overrides,set));}
  translate(set,code){return translateKey(this.tables[set],code);}
  padTable(set){return this.pads[set];}
  /** Whether a physical key does something in this set (bound here, or a fixed game key). */
  bound(set,code){return this.tables[set].map.has(code);}
  onChange(fn){this.listeners.add(fn);return ()=>this.listeners.delete(fn);}
}

/** Remembers what each held physical key was translated to, so its release matches its press. */
export class KeyTranslator{
  constructor(){this.held=new Map();}
  /** A key event from the gamepad or touch controls already carries a canonical code. */
  static canonical(event){return event?.tronCanonical===true;}
  down(event,translate){
    if(KeyTranslator.canonical(event))return event.code;
    const code=translate(event.code);
    if(code)this.held.set(event.code,code);else this.held.delete(event.code);
    return code;
  }
  /** Returns the canonical code to release, or null while another held key still gives it. */
  up(event,translate){
    if(KeyTranslator.canonical(event))return event.code;
    const code=this.held.has(event.code)?this.held.get(event.code):translate(event.code);
    this.held.delete(event.code);
    return code&&![...this.held.values()].includes(code)?code:null;
  }
  clear(){this.held.clear();}
}

/** A synthetic key event carrying a canonical code (it is not translated again). */
export function canonicalKeyEvent(type,code){
  const event=new KeyboardEvent(type,{code,bubbles:true});event.tronCanonical=true;return event;
}
