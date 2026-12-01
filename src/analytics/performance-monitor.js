// Notices when the game runs worse than this device should manage. Pure frame
// timing logic: the caller supplies timestamps, play state and quality, and asks
// the player before anything is sent (src/app/performance-watch.js).
export const PERFORMANCE_WATCH=Object.freeze({
  warmupSeconds:10,            // s of active play before frame rate is judged
  windowSeconds:10,            // s per frame-rate window
  lowWindows:2,                // consecutive low windows before asking
  minMedianFps:50,             // fps; modern laptops, desktops and phones hold 60
  maxP95FrameSeconds:.025,     // s; at most 1 frame in 20 slower than this
  freezeSeconds:.25,           // s; one frame this long during play is a freeze
  transitionFreezeSeconds:1,   // s; allowance just after a phase change or start
  transitionSeconds:2,         // s after a phase change that use that allowance
  qualityShortfallSeconds:15,  // s continuously below this device class's expected quality
  keptWindows:6,               // count of recent windows in a report
  keptStalls:8,                // count of longest stalls in a report
});

/** Rough device class from the WebGL renderer string and browser, for expectations. */
export function classifyGpu(gpu='',userAgent='',maxTouchPoints=0){
  const name=String(gpu);
  if(/SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(name))return 'software';
  if(/iPhone|iPad|iPod|Android/i.test(userAgent)||(/Macintosh/.test(userAgent)&&maxTouchPoints>1))return 'mobile';
  if(/Adreno|Mali|PowerVR|Xclipse|Immortalis/i.test(name))return 'mobile';
  // Safari reports every Mac GPU as "Apple GPU"; current Macs are Apple silicon.
  if(/Apple M\d|Apple GPU/i.test(name))return 'apple-silicon';
  if(/GeForce|RTX|GTX|Quadro|NVIDIA|Radeon\s*(RX|Pro)|Arc\(TM\) A\d|Arc A\d/i.test(name))return 'discrete';
  if(/Intel|Radeon|Vega|Iris|UHD/i.test(name))return 'integrated';
  return 'unknown';
}

/** Whether the adaptive quality level is what this class of device should sustain. */
export function meetsQualityExpectation(gpuClass,quality,{povSelected=false,maxSamples=4}={}){
  if(!quality)return true;
  if(quality.ratio<1)return false; // under one render pixel per CSS pixel: visibly soft
  if(gpuClass==='discrete'||gpuClass==='apple-silicon')
    return quality.samples>=Math.min(4,maxSamples)&&(!povSelected||quality.pov);
  return true;
}

function percentile(sorted,p){return sorted.length?sorted[Math.min(sorted.length-1,Math.floor(p*sorted.length))]:0;}
export function summarizeFrames(frames){
  const sorted=[...frames].sort((a,b)=>a-b),total=frames.reduce((a,b)=>a+b,0),ms=s=>+(s*1000).toFixed(1);
  const median=percentile(sorted,.5);
  return {frames:frames.length,averageFps:+(frames.length/Math.max(total,1e-9)).toFixed(1),
    medianFps:+(1/Math.max(median,1e-9)).toFixed(1),p95Ms:ms(percentile(sorted,.95)),p99Ms:ms(percentile(sorted,.99)),
    maxMs:ms(sorted.at(-1)??0),fastestMs:ms(sorted[0]??0)};
}

export class PerformanceMonitor{
  constructor(options=PERFORMANCE_WATCH){this.options=options;this.reasons=new Set();this.stalls=[];this.windows=[];
    this.playSeconds=0;this.frames=[];this.windowSeconds=0;this.lowCount=0;this.shortfall=0;this.last=null;this.active=false;
    this.phase='';this.transitionAt=-Infinity;this.action=null;this.qualityShortfall=null;}
  /** Labels the next stalls (e.g. 'shift-r'); also grants the transition allowance. */
  note(action,now){this.action={name:action,at:now};this.transitionAt=now;}
  /** One rendered frame. Returns newly found reasons (empty when all is well). */
  frame({now,active,phase,quality,gpuClass,povSelected=false,maxSamples=4,programs=0,busy=null}){
    const o=this.options,dt=this.last==null?0:(now-this.last)/1000;this.last=now;
    const found=[];const add=r=>{if(!this.reasons.has(r)){this.reasons.add(r);found.push(r);}};
    if(!active){this.active=false;return found;}
    if(!this.active){ // The first frame after a pause or hidden tab spans the gap.
      this.active=true;this.programs=programs;this.phase=phase;this.transitionAt=now;return found;}
    if(phase!==this.phase){this.transitionAt=this.last-dt*1000;this.previousPhase=this.phase;this.phase=phase;}
    const compiled=Math.max(0,programs-(this.programs??programs));this.programs=programs;
    this.playSeconds+=dt;
    const sinceTransition=(now-dt*1000-this.transitionAt)/1000;
    const action=this.action&&(now-this.action.at)/1000<o.transitionSeconds+dt?this.action.name:null;
    if(dt>=o.freezeSeconds){
      this.stalls.push({ms:Math.round(dt*1000),phase,action:busy||action,programsCompiled:compiled,atPlaySeconds:Math.round(this.playSeconds)});
      this.stalls.sort((a,b)=>b.ms-a.ms);this.stalls.length=Math.min(this.stalls.length,o.keptStalls);
      if(dt>=(sinceTransition<o.transitionSeconds?o.transitionFreezeSeconds:o.freezeSeconds))add('freeze');
    }
    if(this.playSeconds<o.warmupSeconds)return found;
    this.frames.push(dt);this.windowSeconds+=dt;
    if(this.windowSeconds>=o.windowSeconds){
      const stats={...summarizeFrames(this.frames),phase,quality:quality?`${quality.ratio}x/${quality.samples}${quality.pov?'/pov':''}`:''};
      this.windows.push(stats);if(this.windows.length>o.keptWindows)this.windows.shift();
      const low=stats.medianFps<o.minMedianFps||stats.p95Ms>o.maxP95FrameSeconds*1000;
      this.lowCount=low?this.lowCount+1:0;this.frames=[];this.windowSeconds=0;
      if(this.lowCount>=o.lowWindows)add('low frame rate');
    }
    if(meetsQualityExpectation(gpuClass,quality,{povSelected,maxSamples}))this.shortfall=0;
    else{this.shortfall+=dt;if(this.shortfall>=o.qualityShortfallSeconds){this.qualityShortfall=quality;add('reduced quality');}}
    return found;
  }
  /** Frame-timing part of a report. */
  summary(){
    const current=this.frames.length?summarizeFrames(this.frames):null;
    return {reasons:[...this.reasons],playSeconds:Math.round(this.playSeconds),stalls:this.stalls,windows:this.windows,current,qualityShortfall:this.qualityShortfall};
  }
}
