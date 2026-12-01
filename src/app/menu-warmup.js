// Compiles the light-cycle shaders while the program menu sits idle, so spawn-in
// does not compile them during the race (slow on Windows, where browsers translate
// WebGL to Direct3D). A browser without background compilation still blocks while
// a shader links, so this never runs while the player is using the menu: it waits
// for MENU_WARMUP.idleSeconds without input, compiles one object's shaders per frame,
// and stops at the next input. The POV-Ray cycle shader, the largest, goes last.
// ?warmup=off disables it, for comparison.
import {compileForScene,warmupTarget,warmupTasks} from '../rendering/shader-warmup.js';

export const MENU_WARMUP=Object.freeze({idleSeconds:1.5});
const INPUT_EVENTS=['keydown','pointerdown','pointermove','wheel','touchstart'];

export class MenuWarmup{
  constructor({getView,getMode,getCycleGame,getRendererControl}){
    Object.assign(this,{getView,getMode,getCycleGame,getRendererControl});
    this.enabled=(()=>{try{return new URLSearchParams(location.search).get('warmup')!=='off';}catch{return true;}})();
    this.lastInput=performance.now();this.busy=false;this.done=!this.enabled;
    this.stats={compiled:0,compileMs:0,longestMs:0,povMs:null,complete:false};
    this.onInput=()=>{this.lastInput=performance.now();};
    for(const type of INPUT_EVENTS)addEventListener(type,this.onInput,{capture:true,passive:true});
    if(import.meta.env?.DEV)globalThis.__tronMenuWarmup=this;
  }
  /** Once per frame; gamepadActive counts gamepad use as menu input. */
  update(gamepadActive=false){
    if(this.done||this.busy)return;
    const view=this.getView();
    if(this.getMode()!=='ready'){this.readyAt=null;return;}
    if(!this.getCycleGame()||!view?.arena)return;
    if(gamepadActive)this.onInput();
    // Idle counts from the menu appearing as well as from the last input.
    const now=performance.now();this.readyAt??=now;
    if((now-Math.max(this.lastInput,this.readyAt))/1000<MENU_WARMUP.idleSeconds)return;
    this.busy=true;
    void this.step(view).catch(error=>{console.warn('Shader warm-up stopped:',error);this.finish();}).finally(()=>{this.busy=false;});
  }
  async step(view){
    this.tasks??=warmupTasks(view.arena);
    const object=this.tasks.shift();
    if(object){
      this.target??=warmupTarget();
      const started=performance.now();
      await compileForScene(view.renderer,object,view.camera,view.scene,this.target);
      const ms=performance.now()-started;
      this.stats.compiled++;this.stats.compileMs+=ms;this.stats.longestMs=Math.max(this.stats.longestMs,ms);
      return;
    }
    // Same choice spawn-in would make (desktops only, not software rendering).
    const started=performance.now(),control=this.getRendererControl();
    if(await control?.prewarm())this.stats.povMs=Math.round(performance.now()-started);
    this.finish();
  }
  finish(){
    this.done=true;this.stats.complete=true;this.stats.compileMs=Math.round(this.stats.compileMs);this.stats.longestMs=Math.round(this.stats.longestMs);
    this.target?.dispose();this.target=null;this.tasks=null;
  }
  summary(){return {...this.stats,enabled:this.enabled,remaining:this.tasks?.length??null};}
  dispose(){this.done=true;for(const type of INPUT_EVENTS)removeEventListener(type,this.onInput,{capture:true});this.target?.dispose();}
}
