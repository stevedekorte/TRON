import {cycleAIDebug,resetCycleAI} from '../../shared/simulation/cycle-ai/controller.js';
import {validatePolicy} from '../../shared/simulation/cycle-ai/config.js';
import { config } from '../game/config.js';
import { FLIGHT } from '../simulation/flight.js';
export function createDevelopmentTools({
  session,
  getView,
  sound,
  autoplay,
  jev,
  bitTalk,
  getMode,
  start,
  frameTimes,
}) {
  return {
    /** Asks Bit in writing (src/app/bit-talk.js), without a microphone. */
    askBit:question=>bitTalk.ask(question),
    get cycleAI(){return cycleAIDebug(session.run.cycleRace);},
    configureCycleAI({mode='bounded',policy,measure=false}={}){
      if(session.run.multiplayer)throw new Error('Multiplayer AI belongs to the authority');
      if(!['classic','bounded'].includes(mode))throw new Error('Invalid cycle AI mode');
      const race=session.run.cycleRace;if(!race)return;
      if(policy)race.aiPolicy=validatePolicy(policy);
      race.aiMode=mode;race.aiMeasure=measure;resetCycleAI(race);
    },
    setCycleRenderer:mode=>getView().setCycleRenderer(mode),
    // POV-Ray cycles are one rung of the adaptive quality ladder.
    sampleCycleRenderer:(dt,active=true)=>getView().updateAntialiasing(dt,active),
    get state() {
      const view = getView(),
        run = session.run,
        mode = getMode();
      return structuredClone({
        ...session.snapshot(),
        autoplay: {
          enabled: autoplay.enabled,
          manualFire: autoplay.manualFire,
          source: autoplay.tactical?.source,
          plan: autoplay.tactical?.plan,
        },
        aiMode: config.aiMode,
        aiStatus: jev.status,
        aiHistory: jev.history,
        jevStats: jev.stats.value,
        recognizerFlight: { ...FLIGHT },
        mode,
        opening: view.cameraRig.opening,
        carrier: view.carrier?.position.toArray(),
        shuttle:view.carrier?.userData.shuttle?{state:view.carrier.userData.shuttle.userData.flight?.state,position:view.carrier.userData.shuttle.getWorldPosition(new view.carrier.position.constructor()).toArray()}:null,
        carrierMaterialization:view.carrier?{opacity:view.carrier.userData.rez.opacity,panel:view.carrier.userData.rez.rectangle.visible}:null,
        solarSailer: view.solarSailer ? { visible: view.solarSailer.root.visible && view.solarSailer.ship.visible, position: view.solarSailer.ship.position.toArray() } : null,
        tankVisible: view.tank.root.visible,
        enemyTankVisuals: view.enemyTanks.map((c) => ({
          floorShadow: c.floorShadowShown !== false && !!c.root.getObjectByName('tank-ground-shadow'),
          visible: c.root.visible,
          turretYaw: c.turret.rotation.y,
          barrelPitch: c.barrel.rotation.x,
        })),
        searchlights: view.searchlights.beams.map((b) => ({
          visible: b.mesh.visible,
          length: b.length,
          strength: b.strength,
        })),
        wallDamage:{cavities:view.wallDamage.cavities.length,radii:view.wallDamage.cavities.map(c=>c.radius),fragments:view.wallDamage.fragments.length,revision:view.wallDamage.revision},
        gunnerHit: view.gunnerHit,
        enemyOutlines: view.enemyOutline.enabled,
        arena: view.arena?.position.toArray() ?? null,
        cycleRendererMode:view.cycleRendererMode??'normal',
        cycleRendererReason:view.cycleRendererReason??null,
        csgCycleCount:view.povCycles?.proxies.filter(p=>p.visible).length??0,
        cycleRendering: view.arena?.userData.cycleRace ? {
          tireTraceCount: view.arena.userData.cycleRace.tireTraces.activeCount,
          visible: view.arena.userData.cycleRace.root.visible,
          bikes: view.arena.userData.cycleRace.bikes.map(b=>({visible:b.visible,wheelReflection:b.userData.wheelReflection,position:b.getWorldPosition(view.camera.position.clone()).toArray()})),
          trailCounts: view.arena.userData.cycleRace.trails.map(m=>m.count),
          playerMaterials: [...new Set((view.arena.userData.cycleRace.bikes[session.run.cycleRace?.playerId??0]??view.arena.userData.cycleRace.bikes[0]).getObjectsByProperty('isMesh',true).flatMap(o=>[].concat(o.material)))].filter(m=>['black','Color_D06','_LightGray_1'].includes(m.name)).map(m=>({name:m.name,window:m.name==='black',opacity:+m.opacity.toFixed(3)})),
          playerStripe: (view.arena.userData.cycleRace.bikes[session.run.cycleRace?.playerId??0]??view.arena.userData.cycleRace.bikes[0]).userData.humanStripe?.value??null,
          cockpitOutline: view.cockpitOutline?{visible:view.cockpitOutline.lines.visible,opacity:view.cockpitOutline.material.opacity,segments:view.cockpitOutline.segmentCount,color:view.cockpitOutline.material.color.toArray()}:null,
        } : null,
        camera: {
          cycleVisibility:view.cameraRig.cycleVisibility,cycleFirstPerson:view.cameraRig.cycleFirstPerson,cycleFirstPersonMix:view.cameraRig.cycleFirstPersonMix,
          free: view.cameraRig.freeCamera.active,
          beamCinematic: view.cameraRig.beamCinematic,
          aerialBlend: view.cameraRig.aerialBlend,
          rotation: view.camera.quaternion.toArray(),
          gunnerTransition: !!view.cameraRig.gunnerTransition,
          gunnerOpacity: view.cameraRig.gunnerOpacity,
          fov: view.camera.fov,
          x: view.camera.position.x,
          y: view.camera.position.y,
          z: view.camera.position.z,
        },
        maze: session.world.MAZE_KIND,
        carrierBeamVisuals: view.carrierLights.beams.map((b) => ({
          visible: b.mesh.visible,
          length: b.length,
          strength: b.strength,
        })),
        beamVisuals: view.dataBeams.beams.map((b) => ({
          visible: b.visible,
          opacity: b.children[0].material.opacity,
          color: b.children[0].material.color.getHex(),
          curtain: b.userData.effects.curtain.visible,
          waveRadius: b.userData.effects.ring.scale.x,
        })),
        recognizers: run.recognizers.map((e,i) => ({
          ...e,
          faceTintColor:view.recognizers[i]?.material.color.getHex(),
          memory: e.memory ? { ...e.memory } : null,
        })),
        renderer: {
          pixelRatio: view.renderer.getPixelRatio(),
          adaptiveAA:{level:view.adaptiveAA.index,ceiling:view.adaptiveAA.ceiling,targetFps:config.targetFps,reason:view.adaptiveAA.reason,quality:{...view.adaptiveAA.quality},start:view.quality?.startLevel??null},
          smaa: view.smaa.enabled,
          samples: view.scenePass.target.samples,
          ...view.renderer.info.memory,
          calls: view.renderer.info.render.calls,
        },
        weaponVisual: {
          turboTrimIntensity: view.tank.turboTrim?.[0]?.emissiveIntensity || 0,
          muzzleFlashVisible: view.muzzleFlash.visible,
          muzzleFlashAge: view.muzzleFlash.material.uniforms.age.value,
          source: view.tank.source,
          turretYaw: view.tank.turret.rotation.y,
          barrelPitch: view.tank.barrel.rotation.x,
          recognizerScale: view.recognizers[0].root.scale.x,
        },
        breakups: view.breakups.bursts.map((b) => ({
          age: b.age,
          subject: b.subject,
          hitPart: b.hitPart,
          pieces: b.pieces.map((p) => ({
            part: p.part,
            fragmented: p.fragmented,
            x: p.group.position.x,
            y: p.group.position.y,
            z: p.group.position.z,
          })),
        })),
        cycleSpeedVoice: sound.cycleSpeedVoice?{level:sound.cycleSpeedVoice.level,playing:sound.cycleSpeedVoice.playing,sample:Object.keys(sound.samples).find(k=>k.startsWith('cycle-arena-speed-')&&sound.samples[k]===sound.cycleSpeedVoice.voice?.source.buffer)?.slice('cycle-arena-speed-'.length)??null}:null,
        cycleOpponentVoice: sound.cycleOpponentVoice?{done:sound.cycleOpponentVoice.done,count:sound.cycleOpponentVoice.count,playing:sound.cycleOpponentVoice.playing}:null,
        cycleLossCue: sound.cycleLossCue?{heard:sound.cycleLossCue.heard.size,played:sound.cycleLossCue.played??0}:null,
        music: sound.musicDirector.music
          ? {
              transition: sound.musicDirector.musicTransition?.category || null,
              category: sound.musicDirector.musicCategory,
              loop: sound.musicDirector.music.loop,
              track: sound.musicDirector.musicMode,
              src: sound.musicDirector.music.currentSrc,
              gain: sound.musicDirector.musicGain.gain.value,
              time: sound.musicDirector.music.currentTime,
              paused: sound.musicDirector.music.paused,
              ended: sound.musicDirector.music.ended,
              error: sound.musicDirector.musicError || null,
            }
          : null,
        cycleOpeningAudio: [...(sound.cycleOpeningAudio?.active.keys()??[])],
        audioSamples: Object.keys(sound.samples),
        audioSampleErrors: [...sound.sampleErrors],
        mcpBeamSound: sound.beamEmitter?{gain:+sound.beamEmitter.gain.gain.value.toFixed(3),playing:!!sound.beamSample}:null,
        mcpVoice: {playing:Object.keys(sound.samples).find(k=>k.startsWith('mcp-')&&sound.samples[k]===sound.mcpVoicePlaying?.buffer)??null,queued:(sound.mcpVoiceQueue??[]).map(q=>q.line)},
        audioNodes: sound.sources.size,
        terminalSamples: Object.keys(sound.samples).filter(name=>name.startsWith('access-')),
        terminalClicks: sound.terminalClicks || 0,
        audioState: sound.context?.state,
        audioOutput: sound.outputLevel(),
        audioContexts: sound.context ? 1 : 0,
        audioSources: sound.recognizerVoices?.voices.length || 0,
        aerial: view.cameraRig.aerial,
        aerialZoom: view.cameraRig.aerialZoom,
        followZoom: view.cameraRig.followZoom,
        cycleOpening: view.cameraRig.cycleOpening,
        arenaWallShadow: (({sources,entries,ready})=>({casters:sources.length,radius:entries[0].camera.right,ready}))(view.arena.userData.cycleRace.wallShadows),
      });
    },
    place(data) {
      session.place(data);
      getView().reset();
    },
    /** Plays the MCP's fall, as if Clu had just taken its data (also at /?ending=mcp). */
    async showMcpFall() {
      while(getMode()!=='running')await new Promise(resolve=>setTimeout(resolve,50));
      const {mcpShield:shield,dataBeams}=session.run;
      this.place({x:shield.x+1,s:shield.s,speed:0,dataBeams:dataBeams.map(b=>Math.hypot(b.x-shield.x,b.s-shield.s)<1?{...b,transferStartedAt:0,collectedAt:.1}:b)});
    },
    /** Holds the camera at a fixed review pose (free camera, no key input). */
    reviewCamera({position,target,fov=60}) {
      const view=getView(),free=view.cameraRig.freeCamera;
      if(!free.active)free.enter();
      view.camera.position.set(...position);view.camera.lookAt(...target);
      free.rotation.setFromQuaternion(view.camera.quaternion,'YXZ');
      view.camera.fov=fov;view.camera.updateProjectionMatrix();
    },
    /** Review aid: hold every cycle's wheel glint at one phase (0–1 flashes; null resumes). */
    reviewWheelGlint(phase) {
      const race=getView().arena.userData.cycleRace;if(race)race.reviewWheelPhase=phase;
    },
    /** Review aid: mark solo cycles as human riders with stripe patterns, {cycleId: pattern (1–3, or 0 for AI)}. */
    reviewHumanStripes(patterns) {
      for(const [id,pattern] of Object.entries(patterns)){
        const b=session.run.cycleRace?.cycles[id];if(!b)continue;
        if(pattern){b.human=true;b.pattern=pattern;}else{delete b.human;delete b.pattern;}
      }
    },
    /** Review aid: show or hide scene objects whose names match a pattern. Returns the count. */
    reviewVisibility(pattern,visible) {
      const re=new RegExp(pattern);let count=0;
      getView().scene.traverse(o=>{if(re.test(o.name)){o.visible=visible;count++;}});
      return count;
    },
    project({ x, y, s }) {
      const view = getView(),
        p = view.camera.position.clone().set(x, y, -s).project(view.camera);
      return { x: p.x, y: p.y, z: p.z };
    },
    configure(values) {
      Object.assign(config, values);
      session.configure('vehicle', values);
      getView().resize();
    },
    get performance() {
      const a = [...frameTimes].sort((a, b) => a - b);
      return {
        samples: a.length,
        p50: a[Math.floor(a.length * 0.5)],
        p95: a[Math.floor(a.length * 0.95)],
      };
    },
    get diagnostics() {
      return autoplay.diagnostics(session.run);
    },
    reset: start,
  };
}
