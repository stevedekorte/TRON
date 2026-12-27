// The MCP's shield (Clu's game), all synthesized for this game:
//   crack   a plate breaking: a sharp snap and a spray of thin, glassy ringing tones
//   hum     the ring turning: its pitch and loudness rise with its speed, so that a dart can
//           be heard starting and stopping
//   alarm   the MCP calling its programs: three low, swelling blasts
export const SHIELD_SOUND=Object.freeze({
 crack:Object.freeze({gain:.8,refDistance:30,seconds:.9,rate:32000}),
 hum:Object.freeze({gain:.34,refDistance:22,y:4,restHz:58,fullHz:172,response:.05,fromMeters:140}),
 alarm:Object.freeze({gain:.3,blasts:3,everySeconds:.75,seconds:.6,hz:[104,155.5]}),
});
/** The crack's samples, [left, right]. */
export function shieldCrackSamples({rate,seconds}=SHIELD_SOUND.crack,seed=0x51ed27){
 let r=seed>>>0;const random=()=>{r=(Math.imul(r,1664525)+1013904223)>>>0;return r/4294967296;};
 const n=Math.round(rate*seconds),out=[new Float32Array(n),new Float32Array(n)];
 // Shards: short inharmonic tones, most within the first tenth of a second.
 for(let i=0;i<46;i++){
  const start=.004+.34*random()**2.6,hz=1500*2**(2.6*random()),decay=16+46*random(),level=.16*(1-.6*start/.34)*(.4+.6*random()),pan=random(),phase=random()*6.283;
  for(let k=Math.floor(start*rate);k<n;k++){
   const t=k/rate-start,a=level*Math.exp(-t*decay);if(a<2e-4)break;
   const v=a*Math.sin(6.28318*hz*t+phase);out[0][k]+=v*(1-pan);out[1][k]+=v*pan;
  }
 }
 for(let k=0;k<n;k++){
  const t=k/rate,snap=(random()*2-1)*.75*Math.exp(-t*95)+.45*Math.sin(6.28318*190*t)*Math.exp(-t*30),end=Math.min(1,(n-k)/(rate*.05));
  for(const c of out)c[k]=Math.tanh((c[k]+snap)*1.1)*end;
 }
 return out;
}
/** The ring's hum: runs all the time, silent at rest. `emitter`: a stereoEmitter. */
export function createRingHum(context,emitter){
 const filter=context.createBiquadFilter();filter.type='lowpass';filter.Q.value=2;filter.frequency.value=200;
 const merge=context.createChannelMerger(2),H=SHIELD_SOUND.hum;
 const tones=[1,1.007,2.01].map((ratio,i)=>{
  const tone=context.createOscillator(),gain=context.createGain();
  tone.type=i===2?'triangle':'sawtooth';tone.frequency.value=H.restHz*ratio;gain.gain.value=i===2?.3:.5;
  tone.connect(gain);gain.connect(filter);tone.start();return {tone,ratio};
 });
 filter.connect(merge,0,0);filter.connect(merge,0,1);merge.connect(emitter.input);
 return {
  /** `turning`: 0 at rest to 1 at the ring's full speed. */
  set(turning,near){
   const now=context.currentTime,f=H.restHz+(H.fullHz-H.restHz)*turning;
   for(const {tone,ratio} of tones)tone.frequency.setTargetAtTime(f*ratio,now,H.response);
   filter.frequency.setTargetAtTime(180+1500*turning,now,H.response);
   emitter.gain.gain.setTargetAtTime(near?H.gain*Math.min(1,turning*1.6):0,now,H.response);
  },
 };
}
export function playMcpAlarm(context,destination){
 const A=SHIELD_SOUND.alarm;
 for(let i=0;i<A.blasts;i++){
  const start=context.currentTime+i*A.everySeconds,gain=context.createGain(),filter=context.createBiquadFilter();
  filter.type='lowpass';filter.frequency.setValueAtTime(300,start);filter.frequency.linearRampToValueAtTime(1100,start+A.seconds*.7);
  gain.gain.setValueAtTime(0,start);gain.gain.linearRampToValueAtTime(A.gain,start+A.seconds*.6);gain.gain.linearRampToValueAtTime(0,start+A.seconds);
  filter.connect(gain);gain.connect(destination);
  A.hz.forEach((hz,k)=>{
   const tone=context.createOscillator();tone.type='sawtooth';tone.frequency.setValueAtTime(hz*.94,start);tone.frequency.linearRampToValueAtTime(hz,start+A.seconds*.6);
   tone.connect(filter);tone.start(start);tone.stop(start+A.seconds+.02);
   tone.onended=()=>{tone.disconnect();if(!k){filter.disconnect();gain.disconnect();}};
  });
 }
}
