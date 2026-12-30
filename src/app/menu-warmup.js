// Compiles the light-cycle shaders (and the POV-Ray cycle shader, the largest, last)
// so spawn-in does not compile them during the race.
//
// Normally this runs during boot, behind the loading terminal, on every device: a
// menu that answers at once is no use if the race then freezes compiling shaders
// (performance reports, December 2–10: an idle-menu warm-up was skipped by players
// who chose a game quickly). It waits for up to MENU_WARMUP.bootMaxSeconds; anything
// left continues on the idle menu. Direct3D (Windows) compiles slowest; the warm-up
// notes it in its summary.
//
// The idle-menu path: a browser without background compilation still blocks while
// a shader links, so it never runs while the player is using the menu: it waits for
// MENU_WARMUP.idleSeconds without input, compiles one object's shaders per frame,
// and stops at the next input. ?warmup=menu uses only this path; ?warmup=off
// disables the warm-up; both are for comparison.
import {compileForScene,compileFading,drawUnseen,graphicsIdle,warmupTarget,warmupTasks} from '../rendering/shader-warmup.js';
import {direct3DRenderer} from '../rendering/graphics-kind.js';
export {direct3DRenderer};

export const MENU_WARMUP=Object.freeze({
  idleSeconds:1.5,     // s without menu input before compiling
  bootMaxSeconds:45,   // s the loading terminal waits for the boot warm-up
  drawBatch:16,        // objects drawn at a time, unseen, once they are compiled
});

function rendererName(gl){try{const info=gl.getExtension('WEBGL_debug_renderer_info');return info?gl.getParameter(info.UNMASKED_RENDERER_WEBGL):gl.getParameter(gl.RENDERER);}catch{return '';}}
const INPUT_EVENTS=['keydown','pointerdown','pointermove','wheel','touchstart'];

export class MenuWarmup{
  constructor({getView,getMode,getCycleGame,getRendererControl}){
    Object.assign(this,{getView,getMode,getCycleGame,getRendererControl});
    this.setting=(()=>{try{return new URLSearchParams(location.search).get('warmup');}catch{return null;}})();
    this.enabled=this.setting!=='off';
    this.lastInput=performance.now();this.busy=false;this.done=!this.enabled;
    this.stats={compiled:0,compileMs:0,longestMs:0,povMs:null,complete:false,boot:false,bootMs:null};
    this.onInput=()=>{this.lastInput=performance.now();};
    for(const type of INPUT_EVENTS)addEventListener(type,this.onInput,{capture:true,passive:true});
    if(import.meta.env?.DEV)globalThis.__tronMenuWarmup=this;
  }
  /** Once per frame; gamepadActive counts gamepad use as menu input. */
  update(gamepadActive=false){
    if(this.busy)return;
    const view=this.getView();
    if(this.getMode()!=='ready'){this.readyAt=null;return;}
    if(gamepadActive)this.onInput();
    // Idle counts from the menu appearing as well as from the last input.
    const now=performance.now();this.readyAt??=now;
    if((now-Math.max(this.lastInput,this.readyAt))/1000<MENU_WARMUP.idleSeconds)return;
    // First visit: after the shaders (or with Clu's game selected), time the scene at a
    // few quality levels so the first game starts near the right one
    // (src/rendering/quality-memory.js). One level per frame, only while idle.
    if((this.done||!this.getCycleGame())&&view?.quality?.benchmarkNeeded){
      try{if(view.quality.benchmarkStep())this.stats.benchmark=view.quality.summary;}
      catch(error){console.warn('Quality benchmark stopped:',error);this.stats.benchmark={error:String(error?.message??error)};view.quality.failed=true;}
      return;
    }
    if(this.done||!this.getCycleGame()||!view?.arena)return;
    this.busy=true;
    void this.step(view).catch(error=>{console.warn('Shader warm-up stopped:',error);this.finish();}).finally(()=>{this.busy=false;});
  }
  /** Whether to compile during boot: always, unless ?warmup=menu (or the warm-up is off). */
  wantsBoot(view){
    if(this.done||!view?.arena||this.setting==='menu')return false;
    this.stats.direct3D=direct3DRenderer(rendererName(view.renderer.getContext()),navigator.userAgent);
    return true;
  }
  /** Runs the warm-up back to back during boot. Stops waiting after bootMaxSeconds;
   *  a step still in flight finishes on its own, and the idle menu continues the rest. */
  async runAtBoot(){
    const view=this.getView(),started=performance.now(),deadline=started+MENU_WARMUP.bootMaxSeconds*1000;
    this.stats.boot=true;
    while(!this.done&&performance.now()<deadline){
      this.busy=true;
      const step=this.step(view).catch(error=>{console.warn('Shader warm-up stopped:',error);this.finish();}).finally(()=>{this.busy=false;});
      let timer;const late=new Promise(resolve=>{this.interrupt=resolve;timer=setTimeout(()=>resolve('late'),Math.max(0,deadline-performance.now()));});
      const result=await Promise.race([step,late]);clearTimeout(timer);
      if(result==='late')break;
      await new Promise(resolve=>setTimeout(resolve,0)); // let the loading terminal draw
    }
    this.stats.bootMs=Math.round(performance.now()-started);
    return this.done;
  }
  async step(view){
    // The carrier flies over the cycle opening; it sits outside the arena.
    this.tasks??=[...warmupTasks(view.arena),...warmupTasks(view.carrier)];
    const object=this.tasks.shift();
    if(object){
      this.target??=warmupTarget(view.scenePass?.target.samples);
      const started=performance.now();
      await compileForScene(view.renderer,object,view.camera,view.scene,this.target);
      const ms=performance.now()-started;
      this.stats.compiled++;this.stats.compileMs+=ms;this.stats.longestMs=Math.max(this.stats.longestMs,ms);
      (this.undrawn??=[]).push(object);if(this.undrawn.length>=MENU_WARMUP.drawBatch)await this.draw(view);
      return;
    }
    if(this.undrawn?.length)return this.draw(view);
    // The cycles fade in at each spawn with a transparent variant of their materials,
    // compiled at spawn otherwise: a 1–4 s freeze about 16 s into the first race on
    // phones and the Board (performance reports, December 2–10). Every device needs
    // it: only POV-Ray rendering skips these materials, and it can fall back mid-race.
    {
      // The carrier waits hidden mid-fade, so it also needs its finished (solid) state.
      const carrier=view.carrier?.userData.rez;
      this.fading??=[...(view.arena?.userData.cycleRace?.materializations??[]).map(rez=>({rez})),...(carrier?[{rez:carrier},{rez:carrier,solid:true}]:[])];
      const {rez,solid}=this.fading.shift()??{};
      if(rez){
        this.target??=warmupTarget(view.scenePass?.target.samples);const started=performance.now();
        await compileFading(view.renderer,rez,view.camera,view.scene,this.target,{solid});
        await graphicsIdle(view.renderer);
        const ms=performance.now()-started;this.stats.compiled++;this.stats.compileMs+=ms;this.stats.longestMs=Math.max(this.stats.longestMs,ms);
        return;
      }
    }
    // Same choice spawn-in would make (desktops only, not software rendering).
    const started=performance.now(),control=this.getRendererControl();
    if(await control?.prewarm())this.stats.povMs=Math.round(performance.now()-started);
    this.finish();
  }
  /** First draws, where some drivers finish compiling (shader-warmup.js). */
  async draw(view){
    const started=performance.now(),objects=this.undrawn;this.undrawn=[];
    drawUnseen(view.renderer,objects,view.camera,view.scene,this.target);await graphicsIdle(view.renderer);
    this.stats.drawMs=Math.round((this.stats.drawMs??0)+performance.now()-started);
  }
  finish(){
    this.done=true;this.stats.complete=true;this.stats.compileMs=Math.round(this.stats.compileMs);this.stats.longestMs=Math.round(this.stats.longestMs);
    this.target?.dispose();this.target=null;this.tasks=null;
  }
  summary(){return {...this.stats,enabled:this.enabled,remaining:this.tasks?.length??null};}
  /** The graphics context was lost: stop compiling, and let a waiting boot go on. */
  graphicsLost(){if(this.done)return;this.done=true;this.stats.stopped='graphics lost';this.tasks=null;this.interrupt?.('late');}
  /** Leave the shaders to be compiled as they are drawn (after a crash while loading). */
  skip(reason){if(!this.done){this.done=true;this.stats.stopped=reason;}}
  dispose(){this.done=true;for(const type of INPUT_EVENTS)removeEventListener(type,this.onInput,{capture:true});this.target?.dispose();}
}
