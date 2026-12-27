// The adaptive quality ladder's starting level for the View (src/rendering/adaptive-aa.js):
// where this device settled last time, or where the idle-menu benchmark put it, with the
// GPU class as the fallback (src/rendering/quality-memory.js). Not used on low power.
import {INTEGRATED_GPU_START} from './adaptive-aa.js';
import {QualityMemory,qualitySignature,chooseBenchmarkLevel,QUALITY_MEMORY} from './quality-memory.js';
import {config} from '../game/config.js';

const DEFAULT_START=Object.freeze({ratio:1.5,samples:4});

export class ViewQuality{
  /**
   * `resize()`: applies the ladder's current level to the View's buffers.
   * `draw()`: renders one frame of the current scene; `finish()`: waits for the GPU.
   */
  constructor({adaptiveAA,gpu,integrated,resize,draw,finish,screen=globalThis.screen,storage}){
    Object.assign(this,{adaptiveAA,resize,draw,finish});
    this.defaultStart=integrated?INTEGRATED_GPU_START:DEFAULT_START;
    adaptiveAA.startAt(this.defaultStart);
    this.memory=new QualityMemory({signature:qualitySignature(gpu,navigator.userAgent,{width:screen?.width,height:screen?.height,devicePixelRatio:globalThis.devicePixelRatio}),storage});
    /** The current game's starting level and its source: 'saved', 'benchmark' or 'gpu class'. */
    this.startLevel={...this.defaultStart,source:'gpu class'};
    this.failed=false;   // set when the benchmark threw; it is not retried this visit
    this.summary=null;   // the last benchmark's choice and timings
    this.benchmark=null; // a benchmark in progress
  }
  /** At the start of a game ('cycles' or 'tank'): begin at the remembered or benchmarked level. */
  begin(game){
    this.memory.save(); // the previous game's play, if any
    const start=this.memory.start(game)??{...this.defaultStart,source:'gpu class'};
    this.startLevel=start;this.adaptiveAA.startAt(start);this.memory.begin(game);this.resize();
  }
  /** After a graphics crash while loading: the cheapest usual start, and no benchmark. */
  startLow(){this.defaultStart=INTEGRATED_GPU_START;this.startLevel={...this.defaultStart,source:'after a crash'};this.failed=true;this.adaptiveAA.startAt(this.defaultStart);this.resize();}
  /** Counts play at the ladder's current level (`adapting`: the ladder is free to move). */
  sample(dt,adapting){this.memory.sample(dt,adapting,this.adaptiveAA.quality);}
  save(){this.memory.save();}
  get benchmarkNeeded(){return !this.failed&&!this.memory.benchmarked;}

  /** One benchmark step on the idle menu: draws the current scene a few times at the
   *  next candidate level and times it to the GPU's completion. Returns true when done. */
  benchmarkStep(){
    this.benchmark??={results:[],next:0,started:performance.now()};
    const bench=this.benchmark,candidate=QUALITY_MEMORY.candidates[bench.next++];
    const aa=this.adaptiveAA,index=aa.index;
    const level=aa.levels.findLastIndex(l=>l.ratio<=candidate.ratio&&l.samples<=candidate.samples&&!l.pov);
    let ms=Infinity;
    try{
      aa.index=Math.max(0,level);this.resize();
      this.draw();this.finish(); // untimed: buffers resized, first draw
      const started=performance.now();
      for(let i=0;i<QUALITY_MEMORY.benchmarkFrames;i++)this.draw();
      this.finish();ms=(performance.now()-started)/QUALITY_MEMORY.benchmarkFrames;
    }finally{aa.index=index;this.resize();}
    bench.results.push({...candidate,ms:Math.round(ms*10)/10});
    const limit=1000/config.targetFps*QUALITY_MEMORY.benchmarkBudgetFraction;
    // Highest first: stop at the first level that fits, or after the last candidate.
    if(ms<=limit||bench.next>=QUALITY_MEMORY.candidates.length){
      const chosen=chooseBenchmarkLevel(bench.results,config.targetFps);
      this.memory.saveBenchmark(chosen,{results:bench.results,ms:Math.round(performance.now()-bench.started)});
      this.summary={chosen,results:bench.results};this.benchmark=null;
      return true;
    }
    return false;
  }
}
