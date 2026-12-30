// The endless canyon's sound: the game's Recognizer engine, and cues from Flynn's flight and
// crash in the film (assets/runtime/audio/recognizer-canyon, provenance.json): a swell as it
// banks hard, a rush at what it passes, the crash, and the parts drawing together.
import {publicAssetUrl} from '../assets/public-url.js';
import {audioContextClass} from '../audio/audio-param.js';
import {FLIGHT} from './flight.js';
import {RECOGNIZER_FLIGHT} from '../simulation/recognizer-dynamics.js';
const film=import.meta.glob('../../assets/runtime/audio/recognizer-canyon/*.{wav,mp3}',{query:'?url',import:'default',eager:true});
const game=name=>publicAssetUrl(`assets/audio/${name}.wav`);
const FILES={flight:game('recognizer-flight'),explosion:game('recognizer-explosion'),cannon:game('cannon'),tank:game('tank-explosion'),stomp:game('recognizer-hit'),...Object.fromEntries(Object.entries(film).map(([k,v])=>[k.split('/').at(-1).replace(/\.\w+$/,''),v]))};

export const SOUND=Object.freeze({
 master:.8,
 engine:Object.freeze({idle:.22,full:.42,rate:[.82,1.08],turbo:1.2,response:.15}),
 rumble:Object.freeze({idle:.25,full:.6,rate:[.85,1.1]}),
 turn:Object.freeze({from:.72,again:.4,pace:.35,gain:.75,every:1.1,pan:.45}),   // of full rudder; of full speed; s
 pass:Object.freeze({speed:15,gain:.8,every:.28,pan:.8,rate:[.95,1.35]}),
 crash:.95,scrape:.5,shot:.6,cannon:.7,stomp:.9,slice:.7,land:1,burst:.3,tank:.9,hearing:70,gather:.8,lost:.9,
});
/** Says when a hard turn begins: once to a turn, or again when it is held or reversed. */
export class TurnCue{
 constructor(){this.side=0;this.rest=0;}
 update(turn,pace,dt){
  const S=SOUND.turn;this.rest=Math.max(0,this.rest-dt);
  if(Math.abs(turn)<S.again)this.side=0;
  const side=Math.sign(turn);if(Math.abs(turn)<S.from||pace<S.pace||side===this.side||this.rest)return 0;
  this.side=side;this.rest=S.every;return side;
 }
}
export class CanyonSound{
 constructor(){this.cue=new TurnCue();this.muted=false;this.count=0;this.passRest=0;this.played=[];}
 /** On the first key or click: browsers start no sound before one. */
 async start(){
  if(this.context)return this.context.resume?.();
  const Context=audioContextClass();if(!Context)return;
  const c=this.context=new Context();this.master=c.createGain();this.master.gain.value=this.muted?0:SOUND.master;
  const limit=c.createDynamicsCompressor();limit.threshold.value=-8;limit.ratio.value=8;this.master.connect(limit).connect(c.destination);
  this.buffers=Object.fromEntries(await Promise.all(Object.entries(FILES).map(async([name,url])=>[name,await c.decodeAudioData(await (await fetch(url)).arrayBuffer())])));
  this.loops=['flight','engine-loop'].map(name=>{const s=c.createBufferSource(),gain=c.createGain();s.buffer=this.buffers[name];s.loop=true;gain.gain.value=0;s.connect(gain).connect(this.master);s.start();return {s,gain};});
 }
 mute(){this.muted=!this.muted;this.master?.gain.setTargetAtTime(this.muted?0:SOUND.master,this.context.currentTime,.03);}
 play(name,gain=1,pan=0,rate=1){
  this.played.push(name);if(this.played.length>50)this.played.shift();
  if(!this.loops)return;
  const c=this.context,s=c.createBufferSource(),g=c.createGain(),p=c.createStereoPanner();
  s.buffer=this.buffers[name];s.playbackRate.value=rate;g.gain.value=gain;p.pan.value=pan;s.connect(g).connect(p).connect(this.master);s.start();
  s.onended=()=>{s.disconnect();g.disconnect();p.disconnect();};
 }
 event(e){
  if(e.type==='graze')this.play('scrape',SOUND.scrape*Math.min(1,e.strength),e.side*.6,1.1);
  if(e.type==='break')this.play('crash',SOUND.crash*(.6+.4*e.strength),e.side*.4);
  if(e.type==='shot')this.play('scrape',SOUND.shot,e.side*.6,1.35);
  if(e.type==='lost'){this.play('crash',SOUND.lost);this.play('explosion',SOUND.lost,0,.85);}
  if(e.type==='slice'){this.play('crash',SOUND.slice*(.6+.4*e.strength),0,1.35);this.play('scrape',SOUND.slice,0,.7);}
  if(e.type==='stomp')this.play('stomp',SOUND.stomp,0,.8);
  if(e.type==='gather')this.play('reform',SOUND.gather);
 }
 /** A tank's event, heard from the craft: fainter with distance, and from its own side. */
 distant(e,craft){
  const dx=e.x-craft.x,ds=e.s-craft.s,d=Math.hypot(dx,ds),gain=SOUND.hearing/(SOUND.hearing+d),pan=.8*(dx*Math.cos(craft.yaw)+ds*Math.sin(craft.yaw))/Math.max(20,d);
  if(e.type==='fire')this.play('cannon',SOUND.cannon*gain,pan);
  if(e.type==='crush')this.play('tank',SOUND.tank,pan);
  if(e.type==='land')this.play('stomp',SOUND.land*gain*(.5+.5*e.strength),pan,.6);
  if(e.type==='hit'&&!e.craft)this.play('scrape',SOUND.burst*gain,pan,1.6);
 }
 /** Each step: the craft, what it has just passed, and whether it is boosting. */
 step(craft,passed,turbo,dt){
  const pace=Math.min(1,Math.abs(craft.speed)/FLIGHT.maxSpeed),side=this.cue.update(craft.lost?0:craft.turn,pace,dt);
  if(side)this.play(`turn-${1+this.count++%2}`,SOUND.turn.gain*(.5+.5*pace),side*SOUND.turn.pan,turbo?1.15:.96+.08*Math.random());
  this.passRest=Math.max(0,this.passRest-dt);
  const P=SOUND.pass,nearest=passed.sort((a,b)=>b.near-a.near)[0];
  if(nearest&&Math.abs(craft.speed)>P.speed&&!this.passRest){this.passRest=P.every;const v=Math.min(1,Math.abs(craft.speed)/(FLIGHT.maxSpeed*FLIGHT.turboSpeed));this.play('pass',P.gain*(.35+.65*nearest.near)*(.45+.55*pace),nearest.side*P.pan,P.rate[0]+(P.rate[1]-P.rate[0])*v);}
 }
 /** Each frame: the engine. */
 engine(craft,turbo,silent){
  if(!this.loops)return;
  const now=this.context.currentTime,pace=Math.min(1,Math.abs(craft.speed)/FLIGHT.maxSpeed),effort=Math.min(1,pace+.2*Math.abs(craft.turn)+.2*Math.abs(craft.slide)/RECOGNIZER_FLIGHT.strafeSpeed),boost=turbo&&craft.speed>FLIGHT.maxSpeed?SOUND.engine.turbo:1;
  [SOUND.engine,SOUND.rumble].forEach((L,i)=>{
   const {s,gain}=this.loops[i],off=silent||craft.lost?0:craft.apart?.45:1;
   gain.gain.setTargetAtTime(off*(L.idle+(L.full-L.idle)*effort),now,SOUND.engine.response);
   s.playbackRate.setTargetAtTime((L.rate[0]+(L.rate[1]-L.rate[0])*effort)*boost*(craft.apart?.8:1),now,SOUND.engine.response);
  });
 }
}
