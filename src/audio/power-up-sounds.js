// Synthesized cues for the labyrinth's dead ends (src/simulation/dead-ends.js):
// a rising arpeggio when Clu picks up a power-up (pitched per kind), and a low
// rising hum, placed in the world, when a dormant tank powers up.
export const POWER_UP_SOUND=Object.freeze({
  gain:.22,noteSeconds:.07,
  // Three-note arpeggios (Hz) per kind.
  notes:Object.freeze({repair:[523,659,784],rapidFire:[659,880,1175],radar:[587,740,988],cloak:[440,415,330]}),
  wake:Object.freeze({gain:.5,seconds:1.1,fromHz:45,toHz:120,refDistance:25}),
});

export function playPowerUp(context,destination,kind,volume=1){
  const S=POWER_UP_SOUND,notes=S.notes[kind]??S.notes.repair,now=context.currentTime;
  notes.forEach((frequency,i)=>{
    const tone=context.createOscillator(),gain=context.createGain(),start=now+i*S.noteSeconds;
    tone.type='triangle';tone.frequency.setValueAtTime(frequency,start);
    gain.gain.setValueAtTime(0,start);
    gain.gain.linearRampToValueAtTime(S.gain*volume,start+.005);
    gain.gain.exponentialRampToValueAtTime(.0001,start+S.noteSeconds*2.2);
    tone.connect(gain);gain.connect(destination);
    tone.start(start);tone.stop(start+S.noteSeconds*2.3);
    tone.onended=()=>{tone.disconnect();gain.disconnect();};
  });
}

/** `emitter`: a positioned input node (sound.js stereoEmitter) for the waking tank. */
export function playTankWake(context,emitter){
  const W=POWER_UP_SOUND.wake,now=context.currentTime;
  const tone=context.createOscillator(),gain=context.createGain();
  tone.type='sawtooth';
  tone.frequency.setValueAtTime(W.fromHz,now);
  tone.frequency.exponentialRampToValueAtTime(W.toHz,now+W.seconds);
  gain.gain.setValueAtTime(0,now);
  gain.gain.linearRampToValueAtTime(W.gain,now+W.seconds*.6);
  gain.gain.exponentialRampToValueAtTime(.0001,now+W.seconds);
  tone.connect(gain);gain.connect(emitter.input);
  tone.start(now);tone.stop(now+W.seconds+.02);
  tone.onended=()=>{tone.disconnect();gain.disconnect();emitter.input.disconnect();emitter.panners.forEach(p=>p.disconnect());emitter.gain.disconnect();};
}
