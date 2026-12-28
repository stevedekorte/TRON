// The endless canyon's music, from Wendy Carlos's score: what the film plays as the
// Recognizer rises from the rubble, and as Flynn flies it. Everything about when and which
// part is in MUSIC; times are seconds into the track.
import miracleUrl from '../../assets/runtime/audio/music/Tron/08 Miracle and Magician.mp3?url';
import landingsUrl from '../../assets/runtime/audio/music/Tron/09 Magic Landings.mp3?url';

export const MUSIC=Object.freeze({
 // from, to: the part played (to: null, to its end). gain: loudness. fadeIn, fadeOut: s.
 // again: s of rest before it is played once more; null, only once.
 opening:Object.freeze({url:miracleUrl,from:20,to:null,gain:.5,fadeIn:.4,fadeOut:4,again:null}),   // in the film the heap is seen 20 s in
 flying:Object.freeze({url:landingsUrl,from:0,to:null,gain:.45,fadeIn:2,fadeOut:4,again:20}),
});
const RETRY=1;   // s; browsers refuse sound before the first key or click
/** Plays one cue at a time; the last one fades out under the next. Through `sound`, so O silences it too. */
export class CanyonMusic{
 constructor(sound,cues=MUSIC,makeElement=url=>Object.assign(new Audio(url),{preload:'auto'})){Object.assign(this,{sound,cues,makeElement,current:null,leaving:[],rest:0});}
 /** Each frame: which cue belongs here, in which run (a new run starts it over), and whether the game stands still. */
 update(name,run,still,dt){
  if(!this.sound.context||!this.sound.master)return;
  if(!this.current||this.current.name!==name||this.current.run!==run){
   if(!still||!this.current){this.leave();this.begin(name,run);}
  }
  const c=this.current,cue=c.cue;
  if(c.voice){
   const v=c.voice,at=v.element.currentTime,end=Math.min(cue.to??Infinity,v.element.duration||Infinity);
   v.level=Math.min(1,v.level+(v.element.paused?0:dt/Math.max(.01,cue.fadeIn)));
   v.gain.gain.value=cue.gain*v.level*Math.max(0,Math.min(1,(end-at)/Math.max(.01,cue.to===null?.05:cue.fadeOut)));
   this.run(v,still,dt);
   if(v.element.ended||at>=end){this.drop(v);c.voice=null;c.rest=cue.again;}
  }else if(!still&&c.rest!==null&&(c.rest-=dt)<=0)c.voice=this.voice(cue);
  this.leaving=this.leaving.filter(v=>{
   if(!still)v.level-=dt/Math.max(.01,v.fadeOut);
   if(v.level<=0||v.element.ended){this.drop(v);return false;}
   v.gain.gain.value=v.loud*v.level;this.run(v,still,dt);return true;
  });
 }
 begin(name,run){const cue=this.cues[name];this.current={name,run,cue,voice:this.voice(cue),rest:null};}
 leave(){const v=this.current?.voice;if(v)this.leaving.push(Object.assign(v,{loud:v.gain.gain.value/Math.max(.01,v.level),fadeOut:this.current.cue.fadeOut}));}
 voice(cue){
  const {context,master}=this.sound,element=this.makeElement(cue.url),source=context.createMediaElementSource(element),gain=context.createGain();
  gain.gain.value=0;element.currentTime=cue.from;source.connect(gain).connect(master);return {element,source,gain,level:0,wait:0};
 }
 run(v,still,dt){
  if(still){if(!v.element.paused)v.element.pause();v.wait=0;return;}
  if(v.element.paused&&!v.element.ended&&(v.wait-=dt)<=0){v.wait=RETRY;v.element.play()?.catch?.(()=>{});}
 }
 /** At once, as when the page is hidden and draws no more frames. The next update goes on. */
 hold(){for(const v of [this.current?.voice,...this.leaving])if(v){v.element.pause();v.wait=0;}}
 drop(v){v.element.pause();v.source.disconnect();v.gain.disconnect();v.element.removeAttribute?.('src');v.element.load?.();}
}
