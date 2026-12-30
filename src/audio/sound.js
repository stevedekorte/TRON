import {ACCESS_TYPING,typedSounds} from './access-typing.js';
import {playPowerUp,playTankWake,POWER_UP_SOUND} from './power-up-sounds.js';
import {playLift,LIFT_SOUND} from './lift-sound.js';
import {lowPowerDevice} from '../rendering/low-power.js';
import {CycleExitVoice} from './cycle-exit-voice.js';
import {CycleSpeedVoice,CYCLE_SPEED_VOICE} from './cycle-speed-voice.js';
import {CycleOpponentVoice,CYCLE_OPPONENT_VOICE} from './cycle-opponent-voice.js';
import {CycleLossCue} from './cycle-loss-cue.js';
import {ArenaArrivalVoice,ARENA_ARRIVAL_VOICE} from './arena-arrival-voice.js';
import {publicAssetUrl} from '../assets/public-url.js';
import {MultiplayerTeamVoice,MP_TEAM_VOICE} from './multiplayer-team-voice.js';
import {MultiplayerCountdown} from './multiplayer-countdown.js';
const SURFACE_HIT_SOUND=Object.freeze({referenceDistanceMeters:18,maximumDistanceMeters:12000,rolloff:1.2});
import {CycleOpeningAudio, CYCLE_ENTRY_CUES} from './cycle-opening.js';
import { CycleVoices } from './cycle-voices.js';
import { MusicDirector } from './music-director.js';
import { heardOnTops } from './music-selection.js';
import { RecognizerVoices } from './recognizer-voices.js';
import { DEFAULT_WORLD, worldFor } from '../levels/scenario.js';
import { TELEPORT_SOUND, teleportSamples } from './teleport.js';
import endOfLineUrl from '../../assets/runtime/audio/END OF LINE.mp3?url';
import cluCannonUrl from '../../assets/runtime/audio/clue fire.mp3?url';
import towerGuardianUrl from '../../assets/runtime/audio/tower guardian.mp3?url';
// Played over the I/O beam music when Clu lights the beam (starts a data transfer).
export const TOWER_GUARDIAN=Object.freeze({gain:1});
import mcpPartOfMeUrl from '../../assets/runtime/audio/mcp-part-of-me.mp3?url';
import mcpSark1Url from '../../assets/runtime/audio/mcp-sark-1.mp3?url';
import mcpSark2Url from '../../assets/runtime/audio/mcp-sark-2.mp3?url';
import mcpTakeThemUrl from '../../assets/runtime/audio/mcp-take-them.mp3?url';
import mcpLittleProgramUrl from '../../assets/runtime/audio/mcp-little-program.mp3?url';
// The MCP's lines from the film in the chamber under its tower, by the
// simulation's mcpVoice event (src/simulation/mcp-shield.js). One plays at a
// time; the rest wait their turn, unless they have waited too long.
export const MCP_VOICE=Object.freeze({gain:1,maxWait:6,
 lines:Object.freeze({enter:'mcp-part-of-me',firstHit:'mcp-sark-1',firstBreak:'mcp-sark-2',opened:'mcp-take-them',struck:'mcp-little-program'})});
export {MCP_BEAM_SOUND} from './mcp-beam-whirr.js';
import {MCP_BEAM_SOUND} from './mcp-beam-whirr.js';
// Bit's answers (src/simulation/bit-guide.js), from the Bit program.
import bitYesUrl from '../../assets/runtime/audio/bit-yes.mp3?url';
import bitNoUrl from '../../assets/runtime/audio/bit-no.mp3?url';
const QUIET_GAIN=.15;
const bitUrls={'bit-yes':bitYesUrl,'bit-no':bitNoUrl},BIT_VOICE=Object.freeze({gain:.6,refDistance:30});
const mcpVoiceUrls={'mcp-part-of-me':mcpPartOfMeUrl,'mcp-sark-1':mcpSark1Url,'mcp-sark-2':mcpSark2Url,'mcp-take-them':mcpTakeThemUrl,'mcp-little-program':mcpLittleProgramUrl};
import { createTurretServo } from './turret-servo.js';
import { audioContextClass } from './audio-param.js';
import { MCP_FALL_SOUND, mcpFallSamples } from './mcp-fall.js';
import { SHIELD_SOUND, shieldCrackSamples, createRingHum, playMcpAlarm } from './shield-sounds.js';
import { MCP_SHIELD } from '../simulation/mcp-shield.js';
import { TANK_EXPLOSION, tankExplosionSamples } from './tank-explosion.js';
import { RECOGNIZER_STARTS, recognizerStarts } from '../game/recognizer-roster.js';
import { CARRIER, carrierFor } from '../game/carrier.js';
import { stereoEmitter, doppler } from './spatial.js';
import { RECOGNIZER_HIT, recognizerHitSamples } from './recognizer-hit.js';
const files = [
  'tank-drive',
  'recognizer-flight',
  'recognizer-approach',
  'recognizer-explosion',
  'cannon',
  'clu-cannon',
  'carrier-drone',
  'mcp-beam-whirr',
  'data-ring-close',
  'data-ring-open',
];
// Film-derived stereo samples; synthesis remains available when a file fails.
export class Sound {
  constructor(world = DEFAULT_WORLD) {
    this.world = world;
    this.musicDirector = new MusicDirector(world);
    this.context = null;
    this.muted = false;
    this.quiet = false; // while Clu speaks to Bit (src/app/bit-talk.js)
    this.volume = 0.45;
    this.samples = {};
    this.sampleErrors = [];
    this.sources = new Set();
  }
  // Samples decode before the first gesture without an AudioContext: browsers
  // log "AudioContext was not allowed to start" for every context creation,
  // resume() and source start() that precedes user activation.
  async preload(){
    this.loading??=this.loadSamples();
    await Promise.all([this.loading,this.loadCycleSamples(),this.musicDirector.preload()]);
  }
  decoder(){
    // AudioBuffers are context-independent; playback resamples if rates differ.
    return this.context??(this.decodeContext??=new OfflineAudioContext(1,1,48000));
  }
  unlock() {
    // Only a trusted gesture may create or resume audio. Calls outside one
    // (e.g. entering the ready state on load) are retried by the next gesture.
    // The Board console delivers fingers through its SDK (synthetic events, no
    // user activation), so there it always tries; its WebView decides.
    if (!globalThis.tronBoardDevice && globalThis.navigator?.userActivation && !navigator.userActivation.isActive) return Promise.resolve();
    if (!this.context) {
      // Some browsers ship without Web Audio. Reject so callers carry on silently;
      // a synchronous throw here escaped their .catch() and reached the error log.
      if (!audioContextClass()) return Promise.reject(new Error('Web Audio is not available'));
      this.init();
    }
    const c = this.context;
    // Both resume and a source start happen inside the trusted input event.
    // This also handles Safari's interrupted state after focus/device changes.
    const resumed = c.state !== 'running' && c.state !== 'closed' ? c.resume() : Promise.resolve();
    const primer = c.createBufferSource();
    primer.buffer = c.createBuffer(1, 1, c.sampleRate);
    primer.connect(c.destination);
    primer.onended = () => primer.disconnect();
    primer.start();
    return resumed;
  }
  /** A human entered the multiplayer arena: play the announcer line when it can be heard. */
  announceArenaArrival() {
    this.arenaArrivalVoice?.request();
  }
  endOfLine() {
    const buffer = this.samples['end-of-line'];
    if (!this.context || !buffer) return;
    // The gameplay master is silent on the terminal; this bus follows mute.
    const gain = this.context.createGain();
    gain.gain.value = 0.9;
    gain.connect(this.musicDirector.musicMaster);
    const source = this.source(buffer, gain);
    source.onended = () => {
      source.disconnect();
      gain.disconnect();
      this.sources.delete(source);
    };
  }
  outputLevel() {
    if (!this.outputMeter) return 0;
    const samples =
      this.meterSamples || (this.meterSamples = new Float32Array(this.outputMeter.fftSize));
    this.outputMeter.getFloatTimeDomainData(samples);
    return Math.sqrt(samples.reduce((sum, v) => sum + v * v, 0) / samples.length);
  }
  source(buffer, destination, loop = false, offset = 0) {
    const s = this.context.createBufferSource();
    s.buffer = buffer;
    s.loop = loop;
    s.connect(destination);
    this.sources.add(s);
    s.onended = () => {
      s.disconnect();
      this.sources.delete(s);
    };
    s.start(0, offset % buffer.duration);
    return s;
  }
  init() {
    const Context = audioContextClass();
    // Low power (the Board): larger output buffers, so a busy frame does not crackle.
    const c = (this.context = new Context({latencyHint:lowPowerDevice()?'playback':'interactive'}));
    this.master = c.createGain();
    this.master.gain.value = 0;
    const limiter = c.createDynamicsCompressor();
    limiter.threshold.value = -8;
    limiter.knee.value = 6;
    limiter.ratio.value = 8;
    this.outputMeter = c.createAnalyser();
    this.outputMeter.fftSize = 512;
    this.master.connect(limiter);
    limiter.connect(this.outputMeter);
    this.outputMeter.connect(c.destination);
    this.musicDirector.init(c, limiter);
    this.carrierEmitter = stereoEmitter(c, this.master, 600);
    for (const p of this.carrierEmitter.panners) p.maxDistance = 15000;
    this.carrierFilter = c.createBiquadFilter();
    this.carrierFilter.type = 'lowpass';
    this.carrierFilter.frequency.value = 900;
    this.carrierFilter.connect(this.carrierEmitter.input);
    this.beamEmitter = stereoEmitter(c, this.master, MCP_BEAM_SOUND.refDistance);
    this.beamEmitter.gain.gain.value = 0;
    this.ringEmitter = stereoEmitter(c, this.master, SHIELD_SOUND.hum.refDistance);
    this.ringHum = createRingHum(c, this.ringEmitter);
    this.tankEmitter = stereoEmitter(c, this.master, 18);
    this.tankEmitter.gain.gain.value = 1;
    this.turretServo = createTurretServo(c, this.tankEmitter.input);
    this.engineGain = c.createGain();
    this.engineGain.gain.value = 0;
    this.engineGain.connect(this.tankEmitter.input);
    this.engineFilter = c.createBiquadFilter();
    this.engineFilter.type = 'lowpass';
    this.engineFilter.frequency.value = 1200;
    this.engineFilter.connect(this.engineGain);
    this.engine = c.createOscillator();
    this.engine.type = 'sawtooth';
    this.engine.frequency.value = 38;
    this.engine.connect(this.engineFilter);
    this.engine.start();
    const noise = c.createBuffer(1, c.sampleRate * 2, c.sampleRate),
      data = noise.getChannelData(0);
    let last = 0;
    for (let i = 0; i < data.length; i++) {
      last = (last + (Math.random() * 2 - 1) * 0.04) / 1.04;
      data[i] = last * 3;
    }
    this.noiseBuffer = noise;
    this.recognizerVoices = new RecognizerVoices({
      context: c,
      master: this.master,
      world: this.world,
      samples: this.samples,
      noiseBuffer: this.noiseBuffer,
      source: this.source.bind(this),
    });
    this.cycleOpeningAudio = new CycleOpeningAudio(c, this.master, this.samples);
    this.multiplayerCountdown = new MultiplayerCountdown(c, this.master);
    this.multiplayerTeamVoice = new MultiplayerTeamVoice(c, this.master, this.samples);
    this.cycleVoices = new CycleVoices(c, this.master, this.samples);
    this.cycleExitVoice = new CycleExitVoice(c,this.master,this.samples);
    this.cycleSpeedVoice = new CycleSpeedVoice(c,this.master,this.samples);
    this.cycleOpponentVoice = new CycleOpponentVoice(c,this.master,this.samples);
    this.cycleLossCue = new CycleLossCue(c,this.master);
    this.arenaArrivalVoice = new ArenaArrivalVoice(c,this.master,this.samples);
    this.loading ??= this.loadSamples();
    this.startLoops();
    if (this.pendingMusic) { const args = this.pendingMusic; this.pendingMusic = null; this.startMusic(...args); }
  }
  async loadSamples() {
    await Promise.all(
      [...files, ...ACCESS_TYPING.beeps, ...ACCESS_TYPING.clicks, 'end-of-line', 'tower-guardian', ...Object.keys(mcpVoiceUrls), ...Object.keys(bitUrls)].map(async (name) => {
        try {
          const response = await fetch(
            mcpVoiceUrls[name] ? mcpVoiceUrls[name]
            : bitUrls[name] ? bitUrls[name]
            : name === 'end-of-line'
              ? endOfLineUrl
              : name === 'clu-cannon'
                ? cluCannonUrl
              : name === 'tower-guardian'
                ? towerGuardianUrl
              : publicAssetUrl('assets/audio/'+name+'.wav'),
          );
          if (!response.ok) throw new Error('HTTP ' + response.status);
          const bytes = await response.arrayBuffer();
          if (this.disposed) return;
          const buffer = await this.decoder().decodeAudioData(bytes);
          if (this.disposed) return;
          this.samples[name] = buffer;
        } catch (e) {
          if (!this.disposed) this.sampleErrors.push(name + ': ' + e.message);
        }
      }),
    );
    if (this.disposed) return;
    this.samplesLoaded = true;
    this.startLoops();
  }
  // Continuous sources need both the graph (first gesture) and decoded samples.
  startLoops() {
    if (!this.context || !this.samplesLoaded || this.loopsStarted || this.disposed) return;
    this.loopsStarted = true;
    if (this.samples['tank-drive']) {
      this.engine.stop();
      this.engine.disconnect();
      this.engineSample = this.source(this.samples['tank-drive'], this.engineFilter, true);
    }
    if (this.samples['carrier-drone'])
      this.carrierSample = this.source(this.samples['carrier-drone'], this.carrierFilter, true);
    if (this.samples['mcp-beam-whirr'])
      this.beamSample = this.source(this.samples['mcp-beam-whirr'], this.beamEmitter.input, true);
    this.recognizerVoices.loadSamples();
  }

  loadCycleSamples() {
    return this.cycleLoading ??= Promise.all([...Object.values(MP_TEAM_VOICE.samplesByTeam).flat().map(sample=>sample.slice('cycle-'.length)),'illegal-exit',...CYCLE_SPEED_VOICE.milestones.map(m=>m.sample.slice('cycle-'.length)),CYCLE_OPPONENT_VOICE.sample.slice('cycle-'.length),ARENA_ARRIVAL_VOICE.sample.slice('cycle-'.length),'materialize','startup','launch','drive','drive-cabin','turn','explosion','wall-down',...CYCLE_ENTRY_CUES.map(cue=>cue.name)].map(async name=>{
      try {
        const response=await fetch(publicAssetUrl('assets/audio/cycle-'+name+([...Object.values(MP_TEAM_VOICE.samplesByTeam).flat(),ARENA_ARRIVAL_VOICE.sample].includes('cycle-'+name)?'.mp3':'.wav')));
        if(!response.ok)throw new Error('HTTP '+response.status);
        const bytes=await response.arrayBuffer();if(this.disposed)return;
        const buffer=await this.decoder().decodeAudioData(bytes);if(!this.disposed)this.samples['cycle-'+name]=buffer;
      }catch(e){if(!this.disposed)this.sampleErrors.push('cycle-'+name+': '+e.message);}
    })).then(()=>{this.cycleSamplesReady=true;});
  }
  update(run, camera, playing) {
    const CARRIER = carrierFor(this.world);
    if (!this.context) return;
    const c = this.context,
      now = c.currentTime;
    this.musicDirector.updateMusic(run, camera, playing);
    const volume = this.volume * (this.quiet ? QUIET_GAIN : 1);
    this.master.gain.setTargetAtTime(this.muted || !playing ? 0 : volume, now, 0.04);
    this.musicDirector.musicMaster.gain.setTargetAtTime(
      this.muted || (!playing && this.musicDirector.musicMode !== 'terminal') ? 0 : volume,
      now,
      0.04,
    );
    const cycleMode=run.playerVehicle==='cycle';
    if(run.cycleRace?.phase!=='idle')this.loadCycleSamples();
    this.turretServo.update(run, playing&&!cycleMode);
    const speed = Math.abs(run.speed),
      turn = Math.min(1, Math.abs(run.steer || 0));
    if (this.engineSample)
      this.engineSample.playbackRate.setTargetAtTime(0.8 + speed * 0.018 + turn * 0.07, now, 0.15);
    else this.engine.frequency.setTargetAtTime(33 + speed * 2.8 + turn * 5, now, 0.08);
    this.engineGain.gain.setTargetAtTime(
      cycleMode || run.crushed || run.teleport || run.transferActive
        ? 0
        : ((this.engineSample ? 0.12 : 0.025) + speed * (this.engineSample ? 0.008 : 0.0015)) *
            0.7 *
            (1 + turn * 0.12),
      now,
      0.15,
    );
    this.engineFilter.frequency.setTargetAtTime(700 + speed * 45 + turn * 180, now, 0.15);
    const l = c.listener,
      forward = camera.getWorldDirection(this.forward || (this.forward = camera.position.clone()));
    const up = (this.up || (this.up = camera.position.clone()))
      .set(0, 1, 0)
      .applyQuaternion(camera.quaternion);
    // Camera is the listener, including cinematic and aerial views.
    const ear = {
      x: camera.position.x,
      y: camera.position.y,
      s: -camera.position.z,
      vx: 0,
      vs: 0,
      vy: 0,
    };
    const elapsed = now - (this.lastEar?.time ?? now);
    if (elapsed > 0 && elapsed < 0.2 && playing && this.wasPlaying) {
      ear.vx = (ear.x - this.lastEar.x) / elapsed;
      ear.vs = (ear.s - this.lastEar.s) / elapsed;
      ear.vy = (ear.y - this.lastEar.y) / elapsed;
    }
    this.lastEar = { ...ear, time: now };
    this.wasPlaying = playing;
    const carrierX = CARRIER.startX + CARRIER.speed * run.time;
    const carrierDistance = Math.hypot(
      carrierX - ear.x,
      CARRIER.s - ear.s,
      CARRIER.altitude - ear.y,
    );
    this.carrierEmitter.position(carrierX, CARRIER.altitude, -CARRIER.s, 0);
    this.carrierEmitter.gain.gain.setTargetAtTime(
      cycleMode ? 0 : 0.65 * Math.max(0, 1 - carrierDistance / 14000),
      now,
      0.4,
    );
    this.carrierFilter.frequency.setTargetAtTime(
      Math.max(180, 900 - carrierDistance * 0.12),
      now,
      0.4,
    );
    this.carrierSample?.playbackRate.setTargetAtTime(
      doppler(
        { x: carrierX, s: CARRIER.s, y: CARRIER.altitude, vx: CARRIER.speed, vs: 0, vy: 0 },
        ear,
      ),
      now,
      0.3,
    );
    // The MCP's beam: silent outside the central circle, rising as the camera nears the tower.
    const tower = run.mcpShield;
    if (tower) this.beamEmitter.position(tower.x, MCP_BEAM_SOUND.y, -tower.s, 0);
    const beamDistance = tower ? Math.hypot(tower.x - ear.x, tower.s - ear.s, MCP_BEAM_SOUND.y - ear.y) : Infinity;
    this.beamEmitter.gain.gain.setTargetAtTime(
      cycleMode || !tower ? 0 : MCP_BEAM_SOUND.gain * Math.min(1, Math.max(0, (MCP_BEAM_SOUND.audibleFrom - beamDistance) / (MCP_BEAM_SOUND.audibleFrom - MCP_BEAM_SOUND.fullFrom))),
      now,
      0.3,
    );
    // Its shield's ring: heard only while it turns.
    if (tower) this.ringEmitter.position(tower.x, SHIELD_SOUND.hum.y, -tower.s, 0);
    this.ringHum.set(tower ? Math.min(1, Math.abs(tower.spin) / MCP_SHIELD.maxSpin) : 0,
      !!tower && playing && !cycleMode && !run.won && tower.plates.some((p) => p.alive) && beamDistance < SHIELD_SOUND.hum.fromMeters);
    this.tankEmitter.position(run.x, 1.5, -run.s, run.yaw);
    if (l.positionX) {
      l.positionX.value = ear.x;
      l.positionY.value = ear.y;
      l.positionZ.value = -ear.s;
      l.forwardX.value = forward.x;
      l.forwardY.value = forward.y;
      l.forwardZ.value = forward.z;
      l.upX.value = up.x;
      l.upY.value = up.y;
      l.upZ.value = up.z;
    } else {
      l.setPosition(ear.x, ear.y, -ear.s);
      l.setOrientation(forward.x, forward.y, forward.z, up.x, up.y, up.z);
    }
    this.multiplayerTeamVoice.update(run.cycleRace,run.multiplayer,playing&&!this.muted,cycleMode);
    if(this.cycleExitVoice.update(run.cycleRace,run.multiplayer,playing&&!this.muted,cycleMode)){this.multiplayerTeamVoice.stopPlayback();this.cycleSpeedVoice.stopPlayback();this.cycleOpponentVoice.stopPlayback();}
    const arrivalVoice=!!this.arenaArrivalVoice.voice;
    if(this.cycleOpponentVoice.update(run.cycleRace,run.multiplayer,playing&&!this.muted,cycleMode,!!this.cycleExitVoice.voice||arrivalVoice)){this.multiplayerTeamVoice.stopPlayback();this.cycleSpeedVoice.stopPlayback();}
    if(this.cycleSpeedVoice.update(run.cycleRace,run.multiplayer?run.multiplayer.connected:cycleMode,playing&&!this.muted,!!this.cycleExitVoice.voice||!!this.cycleOpponentVoice.voice||arrivalVoice))this.multiplayerTeamVoice.stopPlayback();
    if(this.arenaArrivalVoice.update(playing&&!this.muted,!!this.cycleExitVoice.voice||!!this.cycleOpponentVoice.voice||!!this.cycleSpeedVoice.voice))this.multiplayerTeamVoice.stopPlayback();
    this.cycleLossCue.update(run.cycleRace,run.multiplayer,playing&&!this.muted&&cycleMode,cycleMode);
    this.multiplayerCountdown.update(run.multiplayer?.connected?run.cycleRace:null,playing&&!this.muted);
    this.cycleVoices.update(run.cycleRace,playing,ear,this.cycleOpeningSeconds!==null&&this.cycleOpeningSeconds!==undefined);
    // Low power (the Board) has no arena patrol Recognizer: silent too.
    this.recognizerVoices.update(cycleMode ? {recognizers:lowPowerDevice()?[]:run.recognizers.filter(e=>e.role==='arena-patrol')} : run, ear);
    if (run.impact > 0.2 && (!this.lastImpact || run.time - this.lastImpact > 0.25)) {
      this.effect('impact');
      this.lastImpact = run.time;
    }
  }
  /** A character typed into the terminal, on the terminal's own quiet route. */
  typeCharacter(character) {
    if (!this.context || this.context.state !== 'running' || this.muted) return;
    this.terminalClicks = (this.terminalClicks || 0) + 1;
    for (const { name, gain: level } of typedSounds(character, this.lastTyped ??= {})) {
      if (!this.samples[name]) continue;
      const gain = this.context.createGain();
      gain.gain.value = this.volume * level;
      gain.connect(this.context.destination);
      const key = this.source(this.samples[name], gain);
      key.onended = () => {
        key.disconnect();
        gain.disconnect();
        this.sources.delete(key);
      };
    }
  }
  terminalTone(type) {
    // Access feedback may be scheduled during the trusted gesture's resume.
    if (!this.context || this.context.state === 'closed' || this.muted ||
        (type !== 'access' && this.context.state !== 'running')) return;
    const c = this.context,
      now = c.currentTime,
      access = type === 'access',
      duration = access ? 0.18 : 0.035;
    if (!access) this.terminalClicks = (this.terminalClicks || 0) + 1;
    const tone = c.createOscillator(),
      gain = c.createGain();
    // Separate quiet UI route: game ambience stays muted behind the terminal.
    tone.type = access ? 'sine' : 'triangle';
    tone.frequency.setValueAtTime(access ? 980 : 650 + Math.random() * 450, now);
    if (access) tone.frequency.setValueAtTime(1470, now + 0.085);
    gain.gain.setValueAtTime(0, now);
    gain.gain.linearRampToValueAtTime(this.volume * (access ? 0.16 : 0.16), now + 0.002);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    tone.connect(gain);
    gain.connect(c.destination);
    tone.start();
    tone.stop(now + duration + 0.01);
    tone.onended = () => {
      tone.disconnect();
      gain.disconnect();
    };
  }
  stopMcpVoice() {
    this.mcpVoiceQueue = [];
    const voice = this.mcpVoicePlaying;
    this.mcpVoicePlaying = null;
    if (voice) { voice.onended = null; try { voice.stop(); } catch {} voice.disconnect(); this.sources.delete(voice); }
  }
  nextMcpVoice() {
    if (this.mcpVoicePlaying || !this.context) return;
    const queue = this.mcpVoiceQueue ?? [];
    while (queue.length) {
      const { line, at } = queue.shift(),
        buffer = this.samples[MCP_VOICE.lines[line]];
      if (!buffer || this.context.currentTime - at > MCP_VOICE.maxWait) continue;
      const gain = this.context.createGain();
      gain.gain.value = MCP_VOICE.gain;
      gain.connect(this.master);
      const voice = this.source(buffer, gain);
      this.mcpVoicePlaying = voice;
      voice.onended = () => {
        voice.disconnect(); gain.disconnect(); this.sources.delete(voice);
        if (this.mcpVoicePlaying === voice) { this.mcpVoicePlaying = null; this.nextMcpVoice(); }
      };
      return;
    }
  }
  effect(type, event) {
    if(type==='cycleArrival'||type==='cycleRetry'){this.musicDirector.stopGameplay();return;}
    if (!this.context) return;
    if (type === 'teleport') {
      // Clu hears one continuous transition at the new listener position; other
      // vehicles emit separate departure and arrival cues at their actual sites.
      if (event.player && event.phase === 'departure') return;
      const phase = event.player ? 'player' : event.phase,
        c = this.context;
      this.teleportBuffers ??= {};
      if (!this.teleportBuffers[phase]) {
        const channels = teleportSamples(c.sampleRate, phase),
          buffer = c.createBuffer(2, channels[0].length, c.sampleRate);
        channels.forEach((a, i) => buffer.copyToChannel(a, i));
        this.teleportBuffers[phase] = buffer;
      }
      const emitter = stereoEmitter(c, this.master, TELEPORT_SOUND.refDistance);
      emitter.gain.gain.value = TELEPORT_SOUND.gain;
      emitter.position(event.x, event.y, -event.s, 0);
      const source = this.source(this.teleportBuffers[phase], emitter.input);
      source.onended = () => {
        source.disconnect();
        emitter.input.disconnect();
        emitter.panners.forEach((p) => p.disconnect());
        emitter.gain.disconnect();
        this.sources.delete(source);
      };
      return;
    }
    if (type === 'dataCollected') {
      this.terminalTone('access');
      return;
    }
    // The labyrinth's dead ends (src/simulation/dead-ends.js).
    if (type === 'powerUp') {
      playPowerUp(this.context, this.master, event.kind);
      return;
    }
    if (type === 'mcpFall') {
      if (!this.mcpFallBuffer) {
        const channels = mcpFallSamples();
        this.mcpFallBuffer = this.context.createBuffer(2, channels[0].length, MCP_FALL_SOUND.rate);
        channels.forEach((a, i) => this.mcpFallBuffer.copyToChannel(a, i));
      }
      const gain = this.context.createGain();
      gain.gain.value = MCP_FALL_SOUND.gain;
      gain.connect(this.master);
      const source = this.source(this.mcpFallBuffer, gain, false, event.from ?? 0);
      source.onended = () => { source.disconnect(); gain.disconnect(); this.sources.delete(source); };
      return;
    }
    if (type === 'mcpAlarm') {
      playMcpAlarm(this.context, this.master);
      return;
    }
    // Hitting a plate is heard as its breaking, below.
    if (type === 'hit' && event?.subject === 'shieldPlate' && event.broke) return;
    if (type === 'disguiseBlown') {
      playPowerUp(this.context, this.master, 'cloak');
      return;
    }
    if (type === 'shieldPlateBroken') {
      if (!this.shieldCrackBuffer) {
        const channels = shieldCrackSamples();
        this.shieldCrackBuffer = this.context.createBuffer(2, channels[0].length, SHIELD_SOUND.crack.rate);
        channels.forEach((a, i) => this.shieldCrackBuffer.copyToChannel(a, i));
      }
      const emitter = stereoEmitter(this.context, this.master, SHIELD_SOUND.crack.refDistance);
      emitter.gain.gain.value = SHIELD_SOUND.crack.gain;
      emitter.position(event.x, event.y, -event.s, 0);
      const source = this.source(this.shieldCrackBuffer, emitter.input);
      source.playbackRate.value = 0.9 + Math.random() * 0.25;
      source.onended = () => {
        source.disconnect();
        emitter.input.disconnect();
        emitter.panners.forEach((p) => p.disconnect());
        emitter.gain.disconnect();
        this.sources.delete(source);
      };
      return;
    }
    if (type === 'bitAnswer') {
      const buffer = this.samples['bit-' + event.answer];
      if (!buffer) return;
      const emitter = stereoEmitter(this.context, this.master, BIT_VOICE.refDistance);
      emitter.gain.gain.value = BIT_VOICE.gain;
      emitter.position(event.x, event.y, -event.s, 0);
      const source = this.source(buffer, emitter.input);
      source.onended = () => {
        source.disconnect();
        emitter.input.disconnect();
        emitter.panners.forEach((p) => p.disconnect());
        emitter.gain.disconnect();
        this.sources.delete(source);
      };
      return;
    }
    if (type === 'lift') {
      const emitter = stereoEmitter(this.context, this.master, LIFT_SOUND.refDistance);
      emitter.gain.gain.value = 1;
      emitter.position(event.x, event.y + 1, -event.s, 0);
      if (event.moving) { this.liftSound?.(); this.liftSound = playLift(this.context, emitter, event); }
      else { this.liftSound?.(); this.liftSound = null; playLift(this.context, emitter, event); }
      return;
    }
    if (type === 'tankWake') {
      const emitter = stereoEmitter(this.context, this.master, POWER_UP_SOUND.wake.refDistance);
      emitter.gain.gain.value = 1;
      emitter.position(event.x, event.y ?? 2, -event.s, 0);
      playTankWake(this.context, emitter);
      return;
    }
    if (type === 'mcpVoice') {
      // Struck by a plate: the MCP's gloat cuts in over anything else it was saying.
      if (event.line === 'struck') this.stopMcpVoice();
      (this.mcpVoiceQueue ??= []).push({ line: event.line, at: this.context.currentTime });
      this.nextMcpVoice();
      return;
    }
    if (type === 'dataTransfer' || type === 'dataRingOpen') {
      if (type === 'dataTransfer') this.stopMcpVoice();
      this.musicDirector.requestMusic(type === 'dataTransfer' ? 'enter' : 'afterglow', event.id);
      if (type === 'dataTransfer' && this.samples['tower-guardian']) {
        const gain = this.context.createGain();
        gain.gain.value = TOWER_GUARDIAN.gain;
        gain.connect(this.master);
        const voice = this.source(this.samples['tower-guardian'], gain);
        voice.onended = () => { voice.disconnect(); gain.disconnect(); this.sources.delete(voice); };
      }
      const buffer = this.samples[type === 'dataTransfer' ? 'data-ring-close' : 'data-ring-open'];
      if (buffer) {
        const emitter = stereoEmitter(this.context, this.master, 35);
        emitter.gain.gain.value = 0.65;
        emitter.position(event.x, 3, -event.s, 0);
        const source = this.source(buffer, emitter.input);
        source.onended = () => {
          source.disconnect();
          emitter.input.disconnect();
          emitter.panners.forEach((p) => p.disconnect());
          emitter.gain.disconnect();
          this.sources.delete(source);
        };
      }
      return;
    }
    if (type === 'recognized') {
      if (event?.raised && !heardOnTops(event.meters)) return;
      this.musicDirector.recognitionMusic();
      return;
    }
    const c = this.context,
      now = c.currentTime,
      gain = c.createGain();
    if (type === 'hit' && ['recognizer', 'tank', 'enemyTank'].includes(event?.subject)) {
      if (event.fatal) {
        gain.disconnect();
        return;
      }
      const kind = event.subject === 'recognizer' ? 'recognizer' : 'tank',
        variant = Math.floor(Math.random() * 3),
        key = kind + variant;
      this.armorHitBuffers ??= {};
      if (!this.armorHitBuffers[key]) {
        const channels = recognizerHitSamples(c.sampleRate, kind, variant),
          buffer = c.createBuffer(2, channels[0].length, c.sampleRate);
        channels.forEach((a, i) => buffer.copyToChannel(a, i));
        this.armorHitBuffers[key] = buffer;
      }
      const emitter = stereoEmitter(c, this.master, kind === 'recognizer' ? 45 : 30);
      emitter.gain.gain.value = 1;
      emitter.position(event.x, event.y ?? 2, -event.s, 0);
      gain.gain.value = RECOGNIZER_HIT.gain;
      gain.connect(emitter.input);
      const s = this.source(this.armorHitBuffers[key], gain);
      s.playbackRate.value =
        RECOGNIZER_HIT.minRate + Math.random() * (RECOGNIZER_HIT.maxRate - RECOGNIZER_HIT.minRate);
      s.onended = () => {
        s.disconnect();
        gain.disconnect();
        emitter.input.disconnect();
        emitter.panners.forEach((p) => p.disconnect());
        emitter.gain.disconnect();
        this.sources.delete(s);
      };
      return;
    }
    if (type === 'destroyed' && ['tank', 'enemyTank'].includes(event?.subject)) {
      this.tankExplosionBuffers ??= [];
      const variant =
        this.lastTankExplosionVariant == null
          ? Math.floor(Math.random() * TANK_EXPLOSION.variants)
          : (this.lastTankExplosionVariant +
              1 +
              Math.floor(Math.random() * (TANK_EXPLOSION.variants - 1))) %
            TANK_EXPLOSION.variants;
      this.lastTankExplosionVariant = variant;
      if (!this.tankExplosionBuffers[variant]) {
        const channels = tankExplosionSamples(c.sampleRate, variant),
          buffer = c.createBuffer(2, channels[0].length, c.sampleRate);
        channels.forEach((a, i) => buffer.copyToChannel(a, i));
        this.tankExplosionBuffers[variant] = buffer;
      }
      const emitter = stereoEmitter(c, this.master, TANK_EXPLOSION.refDistance);
      emitter.gain.gain.value = 1;
      emitter.position(event.x, event.y ?? 0, -event.s, event.yaw || 0);
      gain.gain.value = TANK_EXPLOSION.gain;
      gain.connect(emitter.input);
      const source = this.source(this.tankExplosionBuffers[variant], gain);
      source.playbackRate.value =
        TANK_EXPLOSION.minRate + Math.random() * (TANK_EXPLOSION.maxRate - TANK_EXPLOSION.minRate);
      source.onended = () => {
        source.disconnect();
        gain.disconnect();
        emitter.input.disconnect();
        emitter.panners.forEach((p) => p.disconnect());
        emitter.gain.disconnect();
        this.sources.delete(source);
      };
      return;
    }
    if (
      type === 'destroyed' &&
      event &&
      !['tank', 'enemyTank'].includes(event.subject) &&
      this.samples['recognizer-explosion']
    ) {
      const emitter = stereoEmitter(c, this.master, 35);
      emitter.gain.gain.value = 1;
      emitter.position(event.x, event.y, -event.s, event.yaw || 0);
      gain.gain.value = 0.9;
      gain.connect(emitter.input);
      const s = this.source(this.samples['recognizer-explosion'], gain);
      s.onended = () => {
        s.disconnect();
        gain.disconnect();
        emitter.input.disconnect();
        emitter.panners.forEach((p) => p.disconnect());
        emitter.gain.disconnect();
        this.sources.delete(s);
      };
      return;
    }
    if (type === 'enemyShot') {
      const p = c.createPanner();
      p.panningModel = lowPowerDevice() ? 'equalpower' : 'HRTF';
      p.distanceModel = 'inverse';
      p.refDistance = 20;
      p.maxDistance = 12000;
      p.rolloffFactor = 1.2;
      p.positionX.value = event.x;
      p.positionY.value = event.y;
      p.positionZ.value = -event.s;
      gain.connect(p);
      p.connect(this.master);
      gain.gain.value = 0.65;
      if (this.samples.cannon) {
        const s = this.source(this.samples.cannon, gain);
        s.onended = () => {
          s.disconnect();
          gain.disconnect();
          p.disconnect();
          this.sources.delete(s);
        };
      } else {
        gain.disconnect();
        p.disconnect();
      }
      return;
    }
    // Surface strikes are point sounds, positioned at the actual bullet impact.
    let impactPanner;
    if(type==='hit'&&event?.subject==='surface'){
      impactPanner=c.createPanner();
      impactPanner.panningModel=lowPowerDevice()?'equalpower':'HRTF';
      impactPanner.distanceModel='inverse';
      impactPanner.refDistance=SURFACE_HIT_SOUND.referenceDistanceMeters;
      impactPanner.maxDistance=SURFACE_HIT_SOUND.maximumDistanceMeters;
      impactPanner.rolloffFactor=SURFACE_HIT_SOUND.rolloff;
      impactPanner.positionX.value=event.x;
      impactPanner.positionY.value=event.y??0;
      impactPanner.positionZ.value=-event.s;
      gain.connect(impactPanner);impactPanner.connect(this.master);
    }else gain.connect(this.master);
    if (type === 'shot' && (this.samples['clu-cannon'] || this.samples.cannon)) {
      gain.gain.value = 0.65;
      const s = this.source(this.samples['clu-cannon'] || this.samples.cannon, gain);
      s.playbackRate.value = 1;
      s.onended = () => {
        s.disconnect();
        gain.disconnect();
        this.sources.delete(s);
      };
      return;
    }
    if (type === 'destroyed' || type === 'impact') {
      const f = c.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.value = type === 'destroyed' ? 1300 : 300;
      f.connect(gain);
      gain.gain.setValueAtTime(type === 'destroyed' ? 0.7 : 0.2, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.8);
      const s = this.source(this.noiseBuffer, f);
      s.stop(now + 0.85);
      s.onended = () => {
        s.disconnect();
        f.disconnect();
        gain.disconnect();
        this.sources.delete(s);
      };
      return;
    }
    const o = c.createOscillator();
    o.type = type === 'shot' ? 'sawtooth' : 'sine';
    const freq = type === 'shot' ? 320 : 820;
    o.frequency.setValueAtTime(freq, now);
    o.frequency.exponentialRampToValueAtTime(freq * 0.2, now + 0.3);
    gain.gain.setValueAtTime(0.13, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.35);
    o.connect(gain);
    o.start();
    o.stop(now + 0.4);
    o.onended = () => {
      o.disconnect();
      gain.disconnect();
      impactPanner?.disconnect();
    };
  }
  prepareMusic(){this.musicDirector.prepareGameplay();}
  startMusic(...args) {
    if (!this.context) { this.pendingMusic = args; return; }
    this.musicDirector.startMusic(...args);
  }
  resumeMusic() {
    this.musicDirector.resumeMusic();
  }
  fadeMusic(progress) {
    this.musicDirector.fadeMusic(progress);
  }
  reset() {
    this.pendingMusic = null;
    this.cycleOpeningAudio?.reset();
    this.multiplayerCountdown?.reset();
    this.multiplayerTeamVoice?.reset();
    this.cycleExitVoice?.reset();
    this.cycleSpeedVoice?.reset();
    this.cycleOpponentVoice?.reset();
    this.cycleLossCue?.reset();
    this.arenaArrivalVoice?.reset();
    this.musicDirector.reset();
    this.cycleVoices?.reset();
    this.turretServo?.reset();
    this.lastImpact = 0;
    this.lastEar = null;
    this.wasPlaying = false;
    for (const s of this.sources) if (!s.loop) s.stop();
  }
  silence() {
    this.pendingMusic = null;
    this.multiplayerTeamVoice?.stopPlayback();
    this.cycleExitVoice?.stopPlayback();
    this.cycleSpeedVoice?.stopPlayback();
    this.cycleOpponentVoice?.stopPlayback();
    this.cycleLossCue?.stopPlayback();
    this.arenaArrivalVoice?.reset();
    this.musicDirector.silence();
    this.cycleVoices?.stopPlayback();
    if (this.context) this.master.gain.setTargetAtTime(0, this.context.currentTime, 0.02);
  }
  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    this.turretServo?.dispose();
    this.recognizerVoices?.dispose();
    this.cycleOpeningAudio?.reset();
    this.multiplayerCountdown?.reset();
    this.multiplayerTeamVoice?.reset();
    this.cycleExitVoice?.reset();
    this.cycleSpeedVoice?.reset();
    this.cycleOpponentVoice?.reset();
    this.cycleLossCue?.reset();
    this.arenaArrivalVoice?.reset();
    this.cycleVoices?.dispose();
    this.musicDirector.dispose();
    this.context?.close();
    this.sources.clear();
  }
}
