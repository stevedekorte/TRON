import { stereoEmitter, doppler } from './spatial.js';
import { isParked } from '../simulation/recognizer-pilot.js';
import { recognizerStarts } from '../game/recognizer-roster.js';
// Behind the walls one is muffled. One that only wanders about there fades with distance and is
// not heard beyond `gone`: its hum seemed to come from whatever stood near, such as a parked one.
// Those that are after Clu are heard from afar, as a warning.
export const HIDDEN_VOICE=Object.freeze({ gain: 0.4, full: 60, gone: 200 });   // m
// In plain view such a wanderer is heard from farther off, but not across the whole maze.
export const WANDERER_VOICE=Object.freeze({ full: 120, gone: 400 });   // m
const AT_EASE = ['wander', 'escort'];
/** How much of a Recognizer's engine is heard, 0 to 1. `clear`: nothing stands between. */
export function engineHeard(e, distance, clear) {
  // Parked, legs folded on the ground: its engine is off.
  if (e.teleport || isParked(e) || e.state === 'destroyed' || e.state === 'materializing' || distance >= 900) return 0;
  const { full, gone } = clear ? WANDERER_VOICE : HIDDEN_VOICE;
  const near = AT_EASE.includes(e.state) && e.role !== 'arena-patrol' && !e.piloted ? Math.max(0, Math.min(1, (gone - distance) / (gone - full))) : 1;
  return (clear ? 1 : HIDDEN_VOICE.gain) * near;
}
/** Spatial voices own their nodes; decoded samples and source tracking are borrowed. */
export class RecognizerVoices {
  constructor({ context, master, world, samples, noiseBuffer, source }) {
    Object.assign(this, { context, master, world, samples, noiseBuffer, source });
    this.voices = recognizerStarts(world).map((_, i) => this.createRecognizerVoice(i));
  }
  loadSamples() {
    this.voices.forEach((v, i) => this.loadRecognizerVoice(v, i));
  }
  createRecognizerVoice(i) {
    const c = this.context,
      emitter = stereoEmitter(c, this.master),
      filter = c.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 5800;
    filter.connect(emitter.input);
    emitter.gain.gain.value = 0;
    const flightGain = c.createGain(),
      attackGain = c.createGain();
    flightGain.connect(filter);
    attackGain.connect(filter);
    attackGain.gain.value = 0;
    const v = { ...emitter, filter, flightGain, attackGain };
    this.loadRecognizerVoice(v, i);
    return v;
  }
  loadRecognizerVoice(v, i) {
    if (this.samples['recognizer-flight'] && !v.flight) {
      v.flight = this.source(this.samples['recognizer-flight'], v.flightGain, true, i * 0.29);
    }
    if (this.samples['recognizer-approach'] && !v.attack)
      v.attack = this.source(this.samples['recognizer-approach'], v.attackGain, true, i * 0.37);
  }

  update(run, ear) {
    const now = this.context.currentTime;
    while (this.voices.length < run.recognizers.length)
      this.voices.push(this.createRecognizerVoice(this.voices.length));
    this.voices.forEach((v, i) => {
      if (!run.recognizers[i]) v.gain.gain.setTargetAtTime(0, now, 0.1);
    });
    run.recognizers.forEach((e, i) => {
      const v = this.voices[i],
        distance = Math.hypot(e.x - ear.x, e.s - ear.s, e.y - ear.y);
      const clear =
        engineHeard(e, distance, true) > 0 && this.world.lineOfSight({ x: e.x, s: e.s, y: e.y }, ear);
      const attacking = ['fold', 'drop', 'recover'].includes(e.state),
        mix = attacking ? 0.85 : e.state === 'pursue' ? 0.35 : 0;
      v.gain.gain.setTargetAtTime(
        (v.flight ? 0.65 : 0) * engineHeard(e, distance, clear),
        now,
        0.12,
      );
      v.filter.frequency.setTargetAtTime(clear ? 6500 : 550, now, 0.2);
      v.flightGain.gain.setTargetAtTime(v.attack ? 1 - mix * 0.6 : 1, now, 0.2);
      v.attackGain.gain.setTargetAtTime(mix, now, 0.2);
      const boosting = e.piloted ? run.turboRemaining > 0 : e.turbo;
      const rate = doppler(e, ear) * (1 + (i % 12) * 0.009) * (boosting ? 1.18 : 1);
      v.flight?.playbackRate.setTargetAtTime(rate, now, 0.12);
      v.attack?.playbackRate.setTargetAtTime(rate * (e.state === 'drop' ? 1.08 : 1), now, 0.12);
      v.position(e.x, e.y, -e.s, e.yaw);
    });
  }
  dispose() {
    for (const v of this.voices) {
      for (const node of [v.flight, v.attack]) {
        try {
          node?.stop();
        } catch {}
        node?.disconnect();
      }
      for (const node of [
        v.filter,
        v.flightGain,
        v.attackGain,
        v.input,
        v.gain,
        ...v.panners,
      ])
        node.disconnect();
    }
    this.voices = [];
  }
}
