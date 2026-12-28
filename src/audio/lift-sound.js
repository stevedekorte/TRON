// The lifts in the maze's walls (src/simulation/lifts.js): a low hum with a slow throb while
// one moves, a little higher on the way up, and a soft thud when it stops. Synthesized.
export const LIFT_SOUND=Object.freeze({refDistance:30,gain:.3,hz:41,upRatio:1.25,throbHz:5.5,throb:.25,filterHz:260,startSeconds:.5,endSeconds:.25,maxSeconds:9,
 thud:Object.freeze({gain:.55,fromHz:70,toHz:32,seconds:.35})});
const release=(emitter,...nodes)=>{for(const n of nodes)n.disconnect();emitter.input.disconnect();emitter.panners.forEach(p=>p.disconnect());emitter.gain.disconnect();};
/** `emitter`: a positioned input node (sound.js stereoEmitter). While moving, returns what ends it. */
export function playLift(context,emitter,{moving,up}){
 const L=LIFT_SOUND,now=context.currentTime,gain=context.createGain(),tone=context.createOscillator();
 gain.connect(emitter.input);gain.gain.setValueAtTime(0,now);
 if(!moving){
  const D=L.thud;tone.type='sine';tone.frequency.setValueAtTime(D.fromHz,now);tone.frequency.exponentialRampToValueAtTime(D.toHz,now+D.seconds);
  gain.gain.linearRampToValueAtTime(D.gain,now+.01);gain.gain.exponentialRampToValueAtTime(.0001,now+D.seconds);
  tone.connect(gain);tone.start(now);tone.stop(now+D.seconds+.02);tone.onended=()=>release(emitter,tone,gain);
  return null;
 }
 const fifth=context.createOscillator(),filter=context.createBiquadFilter(),throb=context.createOscillator(),depth=context.createGain(),swell=context.createGain();
 const hz=L.hz*(up?L.upRatio:1);
 filter.type='lowpass';filter.frequency.value=L.filterHz;
 for(const [o,k] of [[tone,1],[fifth,1.503]]){o.type='sawtooth';o.frequency.setValueAtTime(hz*k*.7,now);o.frequency.linearRampToValueAtTime(hz*k,now+L.startSeconds*2);o.connect(filter);}
 throb.frequency.value=L.throbHz;depth.gain.value=L.throb;throb.connect(depth);depth.connect(swell.gain);swell.gain.value=1-L.throb;
 filter.connect(swell);swell.connect(gain);
 gain.gain.linearRampToValueAtTime(L.gain,now+L.startSeconds);
 const all=[tone,fifth,throb];for(const o of all){o.start(now);o.stop(now+L.maxSeconds);}
 tone.onended=()=>release(emitter,...all,depth,swell,filter,gain);
 let ended=false;
 return ()=>{
  if(ended)return;ended=true;const at=context.currentTime;
  gain.gain.cancelScheduledValues(at);gain.gain.setTargetAtTime(0,at,L.endSeconds/3);
  for(const o of all)o.stop(at+L.endSeconds*2);
 };
}
