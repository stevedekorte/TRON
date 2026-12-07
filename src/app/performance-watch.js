// Asks, once per visit, to send a performance report when the game runs worse
// than this device should manage (src/analytics/performance-monitor.js). The
// question waits for a quiet moment (paused, observing, or back at the terminal),
// shows exactly what would be sent, and remembers "No thanks". Production only,
// unless ?performanceWatch=1; ?analytics=off disables it.
import {PerformanceMonitor,classifyGpu} from '../analytics/performance-monitor.js';
import {buildErrorReport,describeGpu,optedOut,sendPerformanceReport} from '../analytics/error-reporter.js';

// The Board shows the thank-you for boardThanksMilliseconds.
export const PERFORMANCE_PROMPT=Object.freeze({declinedKey:'tron.performanceReport',thanksMilliseconds:4000,boardThanksMilliseconds:1000,maxMetricsChars:3800});

function declined(){try{return localStorage.getItem(PERFORMANCE_PROMPT.declinedKey)==='declined';}catch{return false;}}
function decline(){try{localStorage.setItem(PERFORMANCE_PROMPT.declinedKey,'declined');}catch{}}

/** What the player is doing, used to label stalls. */
export function playPhase(run,view,mode){
  if(mode==='entering')return 'start';
  if(run?.playerVehicle!=='cycle')return 'tank';
  const race=run.cycleRace;if(!race)return 'cycle-loading';
  if(race.cycles?.[race.playerId]?.escaped)return 'cycle-road';
  if(run.cycleSpectating)return 'cycle-observing';
  if(run.arenaWaiting||view?.cameraRig?.cycleOpening!=null||race.phase!=='racing')return 'cycle-spawn';
  return 'cycle-racing';
}

export class PerformanceWatch{
  constructor({getView,getRun,getMode,getGame,getRendererControl,getWarmup,enabled}){
    Object.assign(this,{getView,getRun,getMode,getGame,getRendererControl,getWarmup});
    const forced=(()=>{try{return new URLSearchParams(location.search).get('performanceWatch')==='1';}catch{return false;}})();
    this.enabled=enabled??((import.meta.env?.PROD||forced)&&!optedOut()&&!declined());
    this.monitor=new PerformanceMonitor();this.asked=false;this.pending=false;this.povPrepare=[];
    if(forced)globalThis.__tronPerformanceWatch=this; // inspection in tests
  }
  note(action){if(this.enabled)this.monitor.note(action,performance.now());}
  update(){
    // Opened above a modal (the pause menu) and that modal has closed: stop blocking play.
    if(this.box?.open&&this.box.matches(':modal')&&![...document.querySelectorAll('dialog:modal')].some(d=>d!==this.box)){this.box.close();this.box.show();}
    if(!this.enabled||this.asked)return;
    const view=this.getView(),run=this.getRun(),mode=this.getMode();if(!view?.renderer)return;
    const control=this.getRendererControl?.(),now=performance.now();
    // Time each POV-Ray cycle preparation (shader compile and warm-up).
    if(control?.busy&&this.povStarted==null)this.povStarted=now;
    if(!control?.busy&&this.povStarted!=null){
      this.povPrepare.push({ms:Math.round(now-this.povStarted),result:view.cycleRendererMode});
      if(this.povPrepare.length>4)this.povPrepare.shift();this.povStarted=null;}
    const gpu=describeGpu(view.renderer);
    this.gpuClass??=classifyGpu(gpu,navigator.userAgent,navigator.maxTouchPoints);
    const active=['running','entering'].includes(mode)&&!document.hidden;
    const found=this.monitor.frame({now,active,phase:playPhase(run,view,mode),quality:view.adaptiveAA?.quality,
      gpuClass:this.gpuClass,povSelected:!!view.povCycles,maxSamples:this.maxSamples??=Math.max(0,...(view.adaptiveAA?.levels??[]).map(l=>l.samples)),
      programs:view.renderer.info?.programs?.length??0,busy:control?.busy?'pov-prepare':null});
    if(found.length)this.pending=true;
    const quiet=mode!=='running'&&mode!=='entering'||run?.cycleSpectating;
    if(this.pending&&quiet)this.ask();
  }
  metrics(){
    const view=this.getView(),gl=view?.renderer?.getContext?.(),quality=view?.adaptiveAA?.quality;
    const parallel=(()=>{try{return !!gl?.getExtension('KHR_parallel_shader_compile');}catch{return null;}})();
    const metrics={...this.monitor.summary(),gpuClass:this.gpuClass,game:this.getGame?.(),
      screen:{width:screen.width,height:screen.height,devicePixelRatio:devicePixelRatio},
      viewport:{width:innerWidth,height:innerHeight},
      drawingBuffer:gl?{width:gl.drawingBufferWidth,height:gl.drawingBufferHeight}:null,
      quality:quality?{...quality,level:view.adaptiveAA.index,levels:view.adaptiveAA.levels.length,reason:view.adaptiveAA.reason,start:view.quality?.startLevel??null}:null,
      cycleRenderer:view?{mode:view.cycleRendererMode,reason:view.cycleRendererReason}:null,povPrepare:this.povPrepare,menuWarmup:this.getWarmup?.()?.summary()??null,
      shaderPrograms:view?.renderer?.info?.programs?.length??0,parallelShaderCompile:parallel,
      maxTextureSize:view?.renderer?.capabilities?.maxTextureSize,cpuCores:navigator.hardwareConcurrency??null,deviceMemoryGB:navigator.deviceMemory??null};
    // Keep the JSON whole within the report's limit: trim the oldest detail first.
    while(JSON.stringify(metrics).length>PERFORMANCE_PROMPT.maxMetricsChars&&(metrics.windows.length||metrics.stalls.length>2))
      metrics.windows.length?metrics.windows.shift():metrics.stalls.pop();
    return metrics;
  }
  report(){
    const m=this.monitor.summary(),worst=m.stalls[0];
    const message=[...m.reasons].join(', ')+(worst?`; longest frame ${worst.ms} ms during ${worst.phase}${worst.action?' ('+worst.action+')':''}`:'');
    return buildErrorReport('performance',message,{metrics:this.metrics()});
  }
  ask(){
    this.asked=true;this.pending=false;
    const report=this.report(),box=this.box=document.createElement('dialog');
    box.id='performance-prompt';box.setAttribute('aria-label','Performance report');
    box.innerHTML=`<strong>RUNNING SLOWER THAN THIS DEVICE SHOULD</strong>
<p>Send a performance report to help fix it? It includes your graphics card, browser, screen size and frame timings. Nothing personal.</p>
<div class="performance-actions"><button type="button" data-action="send">SEND</button><button type="button" data-action="decline">NO THANKS</button><button type="button" data-action="details" aria-expanded="false">WHAT'S INCLUDED</button></div>
<pre hidden></pre>`;
    const pre=box.querySelector('pre');pre.textContent=JSON.stringify({...report,metrics:JSON.parse(report.metrics||'{}')},null,1);
    box.addEventListener('click',async event=>{
      const action=event.target.closest('button')?.dataset.action;if(!action)return;
      if(action==='details'){pre.hidden=!pre.hidden;event.target.setAttribute('aria-expanded',String(!pre.hidden));return;}
      if(action==='decline'){decline();this.close();return;}
      box.querySelectorAll('button').forEach(b=>b.disabled=true);
      const sent=await sendPerformanceReport(report);
      box.replaceChildren(Object.assign(document.createElement('strong'),{textContent:sent?'THANKS. REPORT SENT.':'COULD NOT SEND THE REPORT.'}));
      this.closeTimer=setTimeout(()=>this.close(),globalThis.tronBoardDevice?PERFORMANCE_PROMPT.boardThanksMilliseconds:PERFORMANCE_PROMPT.thanksMilliseconds);
    });
    // A modal dialog (e.g. the exit question on pause) makes the rest of the page
    // inert, so open above it; otherwise stay non-modal and leave play alone.
    box.addEventListener('cancel',event=>{event.preventDefault();this.close();});
    document.body.append(box);
    if(document.querySelector('dialog:modal'))box.showModal();else box.show();
    // The Board: a tap anywhere outside the panel (NEW MATCH, a turn) dismisses it
    // without declining, and still does its own job.
    if(globalThis.tronBoardDevice){
      this.outsideTap=event=>{if(this.box&&!this.box.contains(event.target))this.close();};
      document.addEventListener('pointerdown',this.outsideTap,true);
    }
    // Never start with SEND focused: a stray Enter or Space must not send a report.
    box.tabIndex=-1;box.focus({preventScroll:true});
  }
  close(){clearTimeout(this.closeTimer);if(this.outsideTap){document.removeEventListener('pointerdown',this.outsideTap,true);this.outsideTap=null;}if(this.box?.open)this.box.close();this.box?.remove();this.box=null;}
  dispose(){this.enabled=false;this.close();}
}
