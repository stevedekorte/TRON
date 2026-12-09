// CONTROLS: the player's key and controller bindings, one tab per binding set
// (src/app/key-bindings.js). Click a slot, then press a key or controller button;
// Escape (or B) cancels and Backspace clears. A key already used in the set swaps
// places with the slot's old key. Changes are saved and take effect at once.
import {BINDING_SETS,KEY_BINDINGS,PAD_BUTTONS,KeyTranslator,bindableKey,bindingActions,keyLabel,padLabel,loadKeyboardLayout} from '../app/key-bindings.js';

const FIXED_NOTE='FIXED: ESC HOME · Y HELP · N ENEMY AI · TAB · SHIFT-R/B. CONTROLLER: STICKS, D-PAD, B, BACK, START.';
const ROAD_NOTE='OUTSIDE THE ARENA, ACTIONS MARKED * FOLLOW THE ARENA UNTIL YOU CHANGE THEM HERE.';

export class KeyBindingsDialog{
  constructor({bindings,onOpen,onClose,touch=null,gamepads=()=>navigator.getGamepads?.()??[]}){
    // touch: {get,set} for the touch-controls switch, offered only on touch displays.
    Object.assign(this,{bindings,onOpen,onClose,touch,gamepads});
    this.set=BINDING_SETS[0].id;this.capturing=null;this.listeners=[];this.frame=null;
    const dialog=this.dialog=document.createElement('dialog');dialog.id='key-bindings';dialog.setAttribute('aria-labelledby','key-bindings-title');
    dialog.innerHTML=`<header><h2 id="key-bindings-title">CONTROLS</h2><button type="button" data-close>CLOSE · ESC</button></header>
<div class="key-bindings-tabs" role="tablist">${BINDING_SETS.map(s=>`<button type="button" role="tab" data-set="${s.id}">${s.title}</button>`).join('')}</div>
<p class="key-bindings-note" data-road-note hidden>${ROAD_NOTE}</p>
<table><thead><tr><th scope="col">ACTION</th><th scope="col" colspan="${KEY_BINDINGS.slots}">KEYS</th><th scope="col" colspan="${KEY_BINDINGS.slots}">CONTROLLER</th></tr></thead><tbody></tbody></table>
<label class="key-bindings-touch" hidden><input type="checkbox" data-touch> SHOW TOUCH CONTROLS ON THIS SCREEN <span>(FOR TOUCH DISPLAYS · OFF BY DEFAULT)</span></label>
<footer><button type="button" data-reset>RESET TO DEFAULTS</button><span role="status" aria-live="polite"></span></footer>
<p class="key-bindings-note">${FIXED_NOTE}</p>`;
    this.body=dialog.querySelector('tbody');
    const touchBox=this.touchBox=dialog.querySelector('[data-touch]');
    touchBox.closest('label').hidden=!touch;
    if(touch)this.listen(touchBox,'change',()=>{touch.set(touchBox.checked);this.say(touchBox.checked?'TOUCH CONTROLS ON':'TOUCH CONTROLS OFF');});this.status=dialog.querySelector('[role=status]');
    this.listen(dialog.querySelector('[data-close]'),'click',()=>this.close());
    this.listen(dialog.querySelector('[data-reset]'),'click',()=>{this.stopCapture();this.bindings.reset(this.set);this.render();this.say('DEFAULTS RESTORED');});
    for(const tab of dialog.querySelectorAll('[data-set]'))this.listen(tab,'click',()=>{this.stopCapture();this.set=tab.dataset.set;this.render();});
    this.listen(this.body,'click',event=>{
      const cell=event.target.closest('button[data-field]');if(!cell)return;
      this.startCapture({id:cell.dataset.action,field:cell.dataset.field,slot:Number(cell.dataset.slot),cell});
    });
    // Escape cancels a capture instead of closing the dialog.
    this.listen(dialog,'cancel',event=>{if(this.capturing){event.preventDefault();this.stopCapture();this.say('');}});
    this.listen(dialog,'close',()=>{this.stopCapture();this.onClose?.();});
    this.listen(window,'keydown',event=>this.key(event),true);
    document.body.append(dialog);
  }
  listen(target,type,handler,options){target.addEventListener(type,handler,options);this.listeners.push(()=>target.removeEventListener(type,handler,options));}
  get open(){return this.dialog.open;}
  /** `set`: the tab to open on ('tank', 'arena' or 'road'). */
  show(set=this.set){
    if(this.open)return;
    this.set=set;this.say('');
    if(this.touch)this.touchBox.checked=this.touch.get();
    void loadKeyboardLayout().then(()=>{if(this.open)this.render();});
    this.render();this.onOpen?.();this.dialog.showModal();
    this.dialog.querySelector(`[data-set="${this.set}"]`).focus();
  }
  close(){if(this.open)this.dialog.close();}
  say(text){this.status.textContent=text;}
  render(){
    for(const tab of this.dialog.querySelectorAll('[data-set]'))tab.setAttribute('aria-selected',String(tab.dataset.set===this.set));
    this.dialog.querySelector('[data-road-note]').hidden=this.set!=='road';
    const entries=this.bindings.effective[this.set];
    this.body.replaceChildren(...bindingActions(this.set).map(a=>{
      const row=document.createElement('tr'),name=document.createElement('th');name.scope='row';
      name.textContent=a.label+(entries[a.id].inherited?' *':'');row.append(name);
      for(const field of ['keys','pad'])for(let slot=0;slot<KEY_BINDINGS.slots;slot++){
        const td=document.createElement('td'),cell=document.createElement('button'),value=entries[a.id][field][slot];
        cell.type='button';Object.assign(cell.dataset,{action:a.id,field,slot:String(slot)});
        cell.textContent=value===null?'—':field==='keys'?keyLabel(value):padLabel(value);
        cell.setAttribute('aria-label',`${a.label}, ${field==='keys'?'key':'controller button'} ${slot+1}: ${value===null?'none':cell.textContent}`);
        td.append(cell);row.append(td);
      }
      return row;
    }));
  }
  startCapture(target){
    this.stopCapture();
    this.capturing=target;target.cell.textContent=target.field==='keys'?'PRESS A KEY':'PRESS A BUTTON';target.cell.classList.add('capturing');
    this.say('ESC CANCELS · BACKSPACE CLEARS');
    if(target.field==='pad'){
      // Wait for a fresh press: buttons already down when capture starts are ignored.
      const down=()=>new Set(Array.from(this.gamepads()).filter(p=>p?.connected&&p.mapping==='standard').flatMap(p=>p.buttons.map((b,i)=>b.pressed||b.value>.5?i:-1)).filter(i=>i>=0));
      let previous=down();
      const poll=()=>{
        if(this.capturing!==target)return;
        const now=down(),fresh=[...now].filter(i=>!previous.has(i));previous=now;
        if(fresh.includes(1)){this.stopCapture();this.say('');return;}
        const button=fresh.find(i=>PAD_BUTTONS.includes(i));
        if(button!==undefined){this.commit(button);return;}
        if(fresh.length)this.say('THAT BUTTON IS FIXED');
        this.frame=requestAnimationFrame(poll);
      };
      this.frame=requestAnimationFrame(poll);
    }
  }
  stopCapture(){
    if(this.frame!==null){cancelAnimationFrame(this.frame);this.frame=null;}
    if(!this.capturing)return;
    const cell=this.capturing.cell;this.capturing=null;
    if(cell.isConnected){cell.classList.remove('capturing');this.render();}
  }
  key(event){
    if(!this.open)return;
    // The controller's B arrives as a synthetic Escape: close (or cancel) like the key.
    if(KeyTranslator.canonical(event)){
      event.stopImmediatePropagation();
      if(event.type==='keydown'&&event.code==='Escape'){if(this.capturing){this.stopCapture();this.say('');}else this.close();}
      return;
    }
    if(!this.capturing)return;
    event.preventDefault();event.stopImmediatePropagation();
    if(event.repeat)return;
    if(event.code==='Escape'){this.stopCapture();this.say('');return;}
    if(event.code==='Backspace'||event.code==='Delete'){this.commit(null);return;}
    if(this.capturing.field!=='keys')return;
    if(event.metaKey||event.ctrlKey||event.altKey||!bindableKey(event.code)){this.say(`${keyLabel(event.code)||'THAT KEY'} IS FIXED`);return;}
    this.commit(event.code);
  }
  commit(value){
    const {id,field,slot}=this.capturing,before=this.bindings.effective[this.set];
    const other=value===null?null:bindingActions(this.set).find(a=>before[a.id][field].includes(value)&&!(a.id===id&&before[a.id][field][slot]===value));
    this.capturing.cell.classList.remove('capturing');this.capturing=null;
    if(this.frame!==null){cancelAnimationFrame(this.frame);this.frame=null;}
    this.bindings.assign(this.set,id,field,slot,value);this.render();
    this.say(value===null?'CLEARED':other&&other.id!==id?`SWAPPED WITH ${other.label}`:'SAVED');
    this.body.querySelector(`[data-action="${id}"][data-field="${field}"][data-slot="${slot}"]`)?.focus();
  }
  dispose(){this.onClose=null;this.stopCapture();for(const remove of this.listeners)remove();this.dialog.remove();}
}
