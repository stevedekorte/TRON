// Picks the quality ladder's starting level (src/rendering/adaptive-aa.js) before play,
// so a session starts close to what the machine sustains instead of stepping far up or
// down in the first minute. In order of trust:
//  1. The level this device settled at in its last session of the same game ('cycles'
//     or 'tank'): the level it spent the most active play at, once a session has had
//     QUALITY_MEMORY.minPlaySeconds of play.
//  2. A short benchmark run on the idle menu (src/app/menu-warmup.js) on a first visit.
//  3. The GPU class (integrated laptop GPUs start at 1x without MSAA; see view.js).
// Entries are kept per device (GPU name, browser, screen) and expire after maxAgeDays,
// so a new monitor, GPU or browser starts fresh. The ladder still adapts from there.
export const QUALITY_MEMORY=Object.freeze({
  key:'tron-quality:v1',
  minPlaySeconds:20,        // s of active play before a session's level is saved
  saveEverySeconds:10,      // s of active play between saves
  maxAgeDays:30,
  // Benchmark: the menu's hidden scene (a ground-level view of Clu's world) drawn at
  // each candidate level, highest first. Play costs more: on an M5 Max at 1.5x/4x a
  // tank-play frame took 6.1 ms against 2.2 ms for the menu frame (cycle race 3.8 ms).
  // So a level passes only if a menu frame takes at most this fraction of the budget.
  benchmarkBudgetFraction:.35,
  benchmarkFrames:4,        // timed frames per level, after one untimed frame
  candidates:[{ratio:1.5,samples:4},{ratio:1.25,samples:4},{ratio:1,samples:4},{ratio:1,samples:0},{ratio:.85,samples:0},{ratio:.7,samples:0}],
});
const DAY=86400000;

function browserFamily(userAgent=''){
  return /Edg\//.test(userAgent)?'edge':/Firefox\//.test(userAgent)?'firefox':/Chrome\//.test(userAgent)?'chrome':/Safari\//.test(userAgent)?'safari':'other';
}
/** Identifies the device for saved levels: GPU, browser family and screen size. */
export function qualitySignature(gpu='',userAgent='',screen={}){
  return [gpu,browserFamily(userAgent),`${screen.width??0}x${screen.height??0}@${screen.devicePixelRatio??1}`].join('|');
}

export class QualityMemory{
  constructor({signature,storage=globalThis.localStorage,now=()=>Date.now(),options=QUALITY_MEMORY}={}){
    Object.assign(this,{signature,storage,now,options});
    this.game=null;this.seconds=new Map();this.played=0;this.sinceSave=0;
  }
  read(){
    try{
      const data=JSON.parse(this.storage?.getItem(this.options.key)??'null');
      return data?.signature===this.signature&&data.games&&typeof data.games==='object'?data:{signature:this.signature,games:{}};
    }catch{return {signature:this.signature,games:{}};}
  }
  write(data){try{this.storage?.setItem(this.options.key,JSON.stringify(data));}catch{}}
  fresh(entry){return !!entry&&Number.isFinite(entry.ratio)&&Number.isFinite(entry.samples)&&this.now()-(entry.at??0)<this.options.maxAgeDays*DAY;}
  /** The starting level for a game, and where it came from, or null for the default. */
  start(game){
    const data=this.read(),saved=data.games[game],bench=data.benchmark;
    if(this.fresh(saved))return {ratio:saved.ratio,samples:saved.samples,source:'saved'};
    if(this.fresh(bench))return {ratio:bench.ratio,samples:bench.samples,source:'benchmark'};
    return null;
  }
  get benchmarked(){return this.fresh(this.read().benchmark);}
  saveBenchmark(level,details={}){const data=this.read();data.benchmark={ratio:level.ratio,samples:level.samples,at:this.now(),...details};this.write(data);}
  /** Starts counting play time per level for a game. */
  begin(game){this.game=game;this.seconds=new Map();this.played=0;this.sinceSave=0;}
  /** Counts active play at a level; saves periodically once enough play has been seen. */
  sample(dt,active,level){
    if(!this.game||!active||!level||!(dt>0))return;
    const key=`${level.ratio}/${level.samples}`;
    this.seconds.set(key,(this.seconds.get(key)??0)+dt);this.played+=dt;this.sinceSave+=dt;
    if(this.played>=this.options.minPlaySeconds&&this.sinceSave>=this.options.saveEverySeconds)this.save();
  }
  /** The level with the most play this session, if there has been enough play. */
  settled(){
    if(this.played<this.options.minPlaySeconds)return null;
    const [key]=[...this.seconds].sort((a,b)=>b[1]-a[1])[0]??[];
    if(!key)return null;
    const [ratio,samples]=key.split('/').map(Number);return {ratio,samples};
  }
  save(){
    this.sinceSave=0;const level=this.settled();if(!level)return false;
    const data=this.read();data.games[this.game]={...level,at:this.now()};this.write(data);return true;
  }
}

/** The highest candidate whose menu frame fits the budget (the lowest if none does). */
export function chooseBenchmarkLevel(results,targetFps=60,options=QUALITY_MEMORY){
  const limit=1000/targetFps*options.benchmarkBudgetFraction;
  return results.find(r=>r.ms<=limit)??results.at(-1)??null;
}
