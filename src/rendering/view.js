import { setCraftOpacity } from './craft-fade.js';
import {CluCannonBolts,EnemyBolts} from './clu-cannon-bolts.js';
import {CluHaze,CLU_HAZE} from './clu-haze.js';
import {exitRouteEnabled} from '../game/exit-route.js';
import {recognizerPose} from './recognizer-pose.js';
import {yieldToBrowser} from '../loading/yield-to-browser.js';
import {AdaptiveAA,ADAPTIVE_AA,supportedSamples} from './adaptive-aa.js';
import {classifyGpu} from '../analytics/performance-monitor.js';
import {ViewQuality} from './view-quality.js';
import {LOW_POWER,lowPowerDevice,applyLowPowerSettings} from './low-power.js';
import {installShaderLogFilter} from './shader-log-filter.js';
import {MazeWallDamage} from './maze-wall-damage.js';
import {GAME_LIGHTING,createGameLights} from './game-lighting.js';
import {interpolateCycleRace} from './cycle-poses.js';
import {SurfaceImpacts} from './surface-impacts.js';
import {CycleCockpitOutline,CYCLE_COCKPIT_BODY} from './cycle-cockpit-outline.js';
import { createActiveTeleportPads as createTeleportPads } from '../levels/teleporters.js';
import { carrierFor } from '../game/carrier.js';
import { CarrierMaterialization } from './carrier-materialization.js';
import { occludeProjectedShadow } from './maze-light-visibility.js';
import { disposeSceneResources } from './scene-resources.js';
import { CameraRig } from './camera-rig.js';
import { DEFAULT_WORLD } from '../levels/scenario.js';
import { createTeleporters } from './teleporters.js';
import { vehicleTeleportPad } from '../simulation/teleporters.js';
import { Materialization } from './materialization.js';
import { Horizon } from './horizon.js';
import { CarrierShadows } from './carrier-shadows.js';
import { MazeShadows } from './maze-shadows.js';
import { RecognizerShadows } from './recognizer-shadows.js';
import { TankShadows } from './tank-shadows.js';
import { DataBeams } from './data-beams.js';
import { BitGuide } from './bit-guide.js';
import { MCP_ENDING } from './mcp-ending.js';
import { FALL_LAYER } from './mcp-fall-stage.js';
import { mcpBeam, mcpFell } from '../simulation/mcp-shield.js';
import { McpTowers } from './mcp-tower.js';
import { tracesTower } from './graphics-kind.js';
import { startGently } from '../app/graphics-crash.js';
import { PowerUps } from './power-ups.js';
import { deadEndSites, DEAD_ENDS, effectActive, radarActive } from '../simulation/dead-ends.js';
import { OutlinePass } from 'three/addons/postprocessing/OutlinePass.js';
import { fadeOutlinesWithDistance, OUTLINE_DISTANCE, colorMarkedOutlines } from './outline-distance.js';
import { gunnerSolution } from '../simulation/gunner-solution.js';
import { recognizerStarts } from '../game/recognizer-roster.js';
import { mouseTarget } from './mouse-target.js';
import { groundTankCount, bossTankIndices } from '../simulation/ground-tanks.js';
import { superTankIndices } from '../simulation/super-tank.js';
import { BOSS_TANK } from '../game/boss-tank.js';
import { Searchlights } from './searchlights.js';
import { updateCarrier } from './carrier.js';
import { Wreck } from './wreck.js';
import { IoTower } from './io-tower.js';
import { createCanyonMouth } from './canyon-mouth.js';
import { SceneryClock } from './scenery-clock.js';
import { applyCycleOpeningCarrier, CYCLE_OPENING } from './cycle-opening.js';
import { Breakups } from './breakup.js';
import { createMuzzleFlash } from './muzzle-flash.js';
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { AntialiasedScenePass } from './antialiased-scene-pass.js';
import {createBloomPass} from './bloom.js';
import {ImpactFragments} from './impact-fragments.js';
import { SMAAPass } from 'three/addons/postprocessing/SMAAPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import {createFilmFinishPass} from './film-finish.js';
import { createWorld } from './world.js';
import { createRecognizer, cloneEnemyTank } from './models.js';
import { config, RECOGNIZER_SCALE, angleDelta } from '../game/config.js';
import { vrMode } from '../xr/vr-mode.js';
import {placeOnGround} from './ground-pose.js';
import {CanyonEscape} from './canyon-escape.js';
import {createHighRoad} from './high-road.js';
import {liftUnder} from '../simulation/lifts.js';
import {onLift} from '../simulation/tank-outings.js';
import {swungPosition} from '../simulation/recognizer-swing.js';


const TURBO_GLOW = Object.freeze({ base: 1.8, pulse: 1.2, hz: 2, response: 10 });
// Dead-end tanks and power-ups (src/simulation/dead-ends.js).
// Clu's old tank fades away once he has taken over another.
const LEFT_TANK_FADE_SECONDS = 1.5;
const DORMANT_LOOK = Object.freeze({ power: .18, wakeSeconds: 1.2 });
// The super tanks' outlines are red, in sight or not.
const RADAR_LOOK = Object.freeze({ hiddenEdgeColor: 0xffe45c, superTankColor: 0xff1a0a, edgeStrength: 3 });
const CLOAK_LOOK = Object.freeze({ opacity: .3, shimmer: .12, shimmerHz: .8 });
/** Scales a vehicle's glow from 0 to 1: emissive surfaces and its trim lines, and with `body` its base colour too. */
function setCraftPower(craft, power, body = false) {
  if (craft.power === power) return;
  craft.power = power;
  craft.root.traverse(o => {
    for (const material of o.material ? [].concat(o.material) : []) {
      const base = material.userData.powerBase ??= { emissive: material.emissiveIntensity, color: material.color?.clone() };
      if (base.emissive != null) material.emissiveIntensity = base.emissive * power;
      // Glowing parts carry their light in their colour: emission-named, unlit and line materials.
      const glow = material.isLineBasicMaterial || material.isMeshBasicMaterial || /Emission/.test(material.name);
      if ((body || glow) && base.color) material.color.copy(base.color).multiplyScalar(power);
    }
  });
}

/** This shadow is drawn on the floor only: none from up on the walls (levels/high-road.js), where the wall's own lies. What a tank casts up there is in tank-shadows.js. */
const FLOOR_SHADOW_MAX_METERS = 4;
function showFloorShadow(craft, height) {
  const visible = height < FLOOR_SHADOW_MAX_METERS;
  if (craft.floorShadowShown === visible) return;
  craft.floorShadowShown = visible;
  craft.root.traverse(o => { if (o.name === 'tank-ground-shadow') o.visible = visible; });
}

const AIRCRAFT_SHADOWS = Object.freeze({ maxCasters: 12, arenaWallDarkness: .88 });
function gpuName(gl){try{const info=gl.getExtension('WEBGL_debug_renderer_info');return info?gl.getParameter(info.UNMASKED_RENDERER_WEBGL):gl.getParameter(gl.RENDERER);}catch{return '';}}

export class View {
  // The adaptive ladder decides whether POV-Ray cycles draw: under load they are
  // suspended (compiled shader kept) and resume when headroom returns.
  get cycleRendererMode(){return this.povCycles&&this.adaptiveAA?.quality.pov?'pov':'normal';}
  get cycleRendererReason(){return this.povCycles&&!this.adaptiveAA.quality.pov?'performance':this.cycleRendererFailure??null;}
  async setCycleRenderer(mode){
    if(!['normal','pov'].includes(mode))throw Error('Unknown cycle renderer');
    this.cycleRendererFailure=null;
    const request=this.cycleRendererRequest=(this.cycleRendererRequest??0)+1;
    // Suspended for performance: an explicit request resumes without recompiling.
    if(mode==='pov'&&this.povCycles){this.allowPovCycles();return 'pov';}
    this.povCycles?.dispose();this.povCycles=null;this.adaptiveAA.setPovRelevant(false);
    if(mode==='normal'){this.adaptiveAA.clear();this.resize();return 'normal';}
    if(!this.arena)throw Error('The arena is still loading');
    const {PovCycles}=await import('./pov-cycles.js');
    if(this.renderDisposed||request!==this.cycleRendererRequest)return this.cycleRendererMode;
    const candidate=new PovCycles(this.arena.userData.cycleRace,{aircraftShadows:()=>this.recognizerShadows});
    try{await candidate.warm(this.renderer,this.camera,this.scenePass.target.samples);}
    catch(error){
      candidate.dispose();
      // Stay on the normal meshes; the label tells a remote tester what happened.
      if(error.selfTest&&request===this.cycleRendererRequest)this.cycleRendererFailure='self-test';
      throw error;
    }
    if(this.renderDisposed||request!==this.cycleRendererRequest){candidate.dispose();return this.cycleRendererMode;}
    this.povCycles=candidate;this.adaptiveAA.setPovRelevant(true);this.allowPovCycles();
    return 'pov';
  }
  // Selecting POV-Ray cycles lifts quality to at least the lowest POV level;
  // the ladder lowers it again if this machine cannot hold the frame rate.
  allowPovCycles(){
    this.adaptiveAA.raiseTo(this.adaptiveAA.levels.findIndex(level=>level.pov));
    this.resize();
  }
  attachSolarSailer(model,SolarSailer){this.solarSailer=new SolarSailer(model,this.scene,this.map);}
  attachArena(arena){
    if(!arena)return;
    this.arena=arena;this.arenaFloor=arena.getObjectByName('Procedural_arena_floor');
    this.world.floor.userData.arenaFootprint.value.set(arena.position.x,arena.position.z,466);
    this.scene.add(arena);
    this.recognizerShadows.addReceivers(arena.userData.recognizerShadowReceivers);
    if(exitRouteEnabled())void this.attachExitRoute(arena).catch(error=>console.warn('Exit route unavailable:',error));
  }
  /** The exit tunnel and pit floor (src/game/exit-route.js), loaded only when the route is on. */
  async attachExitRoute(arena){
    const [scene,{createPitFloorShadows}]=await Promise.all([import('./outside-arena-scene.js'),import('./pit-floor-shadows.js')]);
    if(this.disposed||this.arena!==arena)return;
    this.disposeOutsideArenaScene=scene.disposeOutsideArenaScene;
    this.outsideArenaScene=scene.attachOutsideArenaScene(arena);
    this.outsideArenaScene.footprints.forEach((f,i)=>this.world.floor.userData.studyFootprint.value[i].set(f.x,f.z,f.halfX,f.halfZ));
    const route=this.outsideArenaScene;
    this.pitFloorShadows=createPitFloorShadows({walls:[route.scene.children[1],...route.walls],floor:route.scene.children[0],floors:[this.arenaFloor,this.world.floor],scene:this.scene});
    // Pit floor walls also shade cycles through the arena's wall shadow map.
    arena.userData.cycleRace.wallShadows.addCasterRoots([route.scene.children[1],...route.walls]);
  }
  static async create(...args){
    const view=new View();
    await view.initialize(...args);
    return view;
  }
  async initialize(
    canvas,
    tank,
    recognizer,
    carrier = null,
    cloud = null,
    map = DEFAULT_WORLD,
    physics = null,
    arena = null,
    boss = null,
  ) {
    this.map = map;
    applyLowPowerSettings(config);
    const groundShadowOption=new URLSearchParams(globalThis.location?.search||'').get('groundShadows');
    if(groundShadowOption==='sharp'||groundShadowOption==='diffuse')config.diffuseGroundShadows=groundShadowOption==='diffuse';
    const RECOGNIZER_STARTS = recognizerStarts(map),
      // Room for the dormant tanks a game may roll at the labyrinth's dead ends (dead-ends.js).
      GROUND_TANK_COUNT = groundTankCount(map) + (deadEndSites(map).length ? DEAD_ENDS.maxTanks + DEAD_ENDS.maxSuperTanks : 0); // the sleeping super tanks last
    installShaderLogFilter();
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      stencil: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(1);
    this.renderer.info.autoReset = false;
    this.renderer.toneMapping = GAME_LIGHTING.toneMapping;
    this.renderer.toneMappingExposure = GAME_LIGHTING.exposure;
    vrMode.attach(this.renderer);
    // The headset owns the drawing size while presenting; catch up when VR ends.
    this.stopVrWatch=vrMode.onChange(()=>{if(!vrMode.active&&this.composer)setTimeout(()=>{if(!vrMode.active&&!this.renderer.xr.isPresenting)this.resize();});});
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x03050c);
    this.horizon = new Horizon(this.scene, map);
    this.scene.fog = new THREE.FogExp2(0x090d1d, config.fog);
    this.cluHaze=new CluHaze();
    this.baseFogColor=this.scene.fog.color.clone();
    this.canyonFogColor=new THREE.Color(CLU_HAZE.enclosedColor);
    this.cameraRig = new CameraRig(map);
    this.camera = this.cameraRig.camera;
    this.scene.add(createGameLights());
    await yieldToBrowser();
    this.world = createWorld(this.scene, map, arena);
    this.arena = arena;
    this.arenaFloor = arena?.getObjectByName('Procedural_arena_floor');
    if (arena) this.scene.add(arena);
    await yieldToBrowser();
    this.dataBeams = new DataBeams(this.scene, map);
    // The MCP's tower in the big maze's courtyard; the game plays on without it if it fails to load.
    this.mcpTowers = await McpTowers.create(this.scene, map, { trace: tracesTower({ renderer: gpuName(this.renderer.getContext()), userAgent: navigator.userAgent, gentle: startGently() }) }).catch((error) => { console.error('MCP tower', error); return new McpTowers(); });
    this.canyonEscape = await CanyonEscape.create(this.scene, map).catch((error) => { console.error('Canyon escape', error); return new CanyonEscape(); });
    this.wreck = await Wreck.create(this.scene, map).catch((error) => { console.error('Wrecked Recognizer', error); return new Wreck(); });
    this.canyonMouth = createCanyonMouth(this.scene, map);
    this.ioTower = await IoTower.create(this.scene, map, this.world.canyonEnclosure).catch((error) => { console.error('I/O tower', error); return new IoTower(); });
    this.highRoad = createHighRoad(this.scene, map);
    this.powerUps = new PowerUps(this.scene);
    // Without its models Bit is only heard.
    this.bitGuide = await BitGuide.create(this.scene).catch((error) => { console.error('Bit', error); return new BitGuide(this.scene); });
    this.teleportPads = createTeleporters(this.world.floor.material, createTeleportPads(map.MAZE_INSTANCES, map.WALL_HEIGHT));
    this.solarSailer = null;
    this.carrier = carrier;
    if (carrier) {
      carrier.userData.rez = new CarrierMaterialization(carrier);
      carrier.userData.rez.updateTransit(0, carrierFor(map).speed);
      this.scene.add(carrier);
    }
    await yieldToBrowser();
    this.clouds = null;
    this.tank = this.cluTank = tank; // this.tank becomes the model of the tank Clu takes over
    this.scene.add(this.tank.root);
    this.muzzleFlash = createMuzzleFlash();
    this.scene.add(this.muzzleFlash);
    if(boss){boss.root.visible=false;this.scene.add(boss.root);}
    this.enemyTanks = Array.from({ length: GROUND_TANK_COUNT }, (_,index) => {
      const craft = cloneEnemyTank((bossTankIndices(map).includes(index)||superTankIndices(map).includes(index))&&boss?boss:tank);
      this.scene.add(craft.root);
      return craft;
    });
    this.recognizers = [];
    for(let i=0;i<RECOGNIZER_STARTS.length;i++){
      await yieldToBrowser();
      const craft = createRecognizer(recognizer);
      craft.id = i;
      craft.rez = new Materialization(craft.root);
      craft.root.scale.setScalar(RECOGNIZER_SCALE);
      this.scene.add(craft.root);
      this.recognizers.push(craft);
    }
    for (const craft of [this.tank, ...this.enemyTanks]){
      await yieldToBrowser();craft.rez = new Materialization(craft.root);
    }
    await yieldToBrowser();
    this.recognizerTemplate = recognizer;
    this.recognizerShadows = new RecognizerShadows(
      this.recognizers,
      [this.world.slabs, this.world.seams, this.world.floor, ...(this.highRoad?.receivers ?? []), ...(this.arena?.userData.recognizerShadowReceivers??[])],
      5,
      { maxCrafts: AIRCRAFT_SHADOWS.maxCasters, unusedOnLowPower:true, darknessForReceiver:receiver=>receiver.userData.arenaAircraftShadow?AIRCRAFT_SHADOWS.arenaWallDarkness:undefined },
    );
    this.tankShadows = this.createTankShadows();
    await yieldToBrowser();
    this.requestedGroundShadowMode=null;
    this.mazeShadows = new MazeShadows(
      this.world,
      [
        this.tank.root,
        ...this.enemyTanks.map((c) => c.root),
        ...this.recognizers.map((c) => c.root),
        ...(this.carrier ? [this.carrier] : []),
      ],
      this.map,
      {sharpReceiver:this.tank.root},
    );
    this.carrierShadows = carrier
      ? new CarrierShadows(carrier, this.world, [
          this.tank.root,
          ...this.enemyTanks.map((c) => c.root),
          ...this.recognizers.map((c) => c.root),
        ], this.highRoad?.receivers)
      : null;
    await yieldToBrowser();
    this.surfaceImpacts = new SurfaceImpacts(this.scene);
    this.wallDamage=new MazeWallDamage(this.scene,this.world.slabs,this.world.seams);this.wallDamage.prepare();
    this.breakups = new Breakups(this.scene, map, physics);this.breakups.sliced=true;
    this.connectMazeOcclusion();
    this.searchlights = new Searchlights(this.scene, this.recognizers.length, undefined, this.map);
    this.carrierLights = new Searchlights(
      this.scene,
      2,
      (light) => ({
        origin: new THREE.Vector3(light.x, light.y, -light.s),
        direction: new THREE.Vector3(light.dx, light.dy, -light.ds),
        strength: light.strength,
        range: Math.min(1200, light.y / Math.max(0.1, -light.dy) + 30),
        halfWidth: 24,
        sourceRadius: 2,
      }),
      map,
    );
    await yieldToBrowser();
    this.enemyBolts=new EnemyBolts(this.scene);this.shots=this.enemyBolts.mesh;
    this.cluCannonBolts=new CluCannonBolts(this.scene);
    this.fragments = new ImpactFragments(this.scene);
    await yieldToBrowser();
    this.adaptiveAA=new AdaptiveAA(supportedSamples(this.renderer.getContext()));
    if(lowPowerDevice())this.adaptiveAA.limit(LOW_POWER);
    else{
      // The starting level: saved, benchmarked on the menu, or by GPU class (view-quality.js).
      const gl=this.renderer.getContext(),gpu=gpuName(gl),pixel=new Uint8Array(4);
      this.quality=new ViewQuality({adaptiveAA:this.adaptiveAA,gpu,integrated:classifyGpu(gpu,navigator.userAgent,navigator.maxTouchPoints)==='integrated',
        resize:()=>this.resize(),draw:()=>this.composer.render(0),
        finish:()=>{this.renderer.setRenderTarget(null);gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel);}});
    }
    const renderTarget = new THREE.WebGLRenderTarget(1, 1, {
      type: THREE.HalfFloatType,
      samples: 0,
    });
    this.composer = new EffectComposer(this.renderer, renderTarget);
    this.scenePass=new AntialiasedScenePass(this.scene,this.camera,this.adaptiveAA.quality.samples);
    this.composer.addPass(this.scenePass);
    this.enemyOutline = new OutlinePass(new THREE.Vector2(1, 1), this.scene, this.camera);
    this.enemyOutline.visibleEdgeColor.setHex(0x70bfd6);
    this.enemyOutline.hiddenEdgeColor.setHex(0x000000);
    this.enemyOutline.edgeStrength = 1.6;
    this.enemyOutline.edgeGlow = 0.35;
    this.enemyOutline.edgeThickness = 1;
    this.enemyOutline.enabled = false;
    fadeOutlinesWithDistance(this.enemyOutline);
    this.superTankOutline = colorMarkedOutlines(this.enemyOutline, RADAR_LOOK.superTankColor);
    this.composer.addPass(this.enemyOutline);
    this.bloom = createBloomPass();
    this.composer.addPass(this.bloom);
    this.smaa = new SMAAPass();
    this.composer.addPass(this.smaa);
    this.output = new OutputPass();
    this.composer.addPass(this.output);
    this.film = createFilmFinishPass();
    this.composer.addPass(this.film);
    this.elapsed = 0;
    this.lowQuality = false;
    this.resize();
  }

  resize() {
    if (vrMode.active) return;
    const w = window.innerWidth,
      h = window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    const quality=this.adaptiveAA.quality;
    const ratio=this.lowQuality?1:Math.min(quality.ratio,ADAPTIVE_AA.maxPixelRatio,
      Math.max(1,Math.sqrt(ADAPTIVE_AA.pixelBudget/(w*h))),
      this.renderer.capabilities.maxTextureSize/Math.max(w,h));
    // Sample count changes require new framebuffer attachments, not a new context.
    this.scenePass.setSamples(quality.samples);
    this.renderer.setPixelRatio(ratio);
    this.composer.setPixelRatio(ratio);
    this.renderer.setSize(w * config.renderScale, h * config.renderScale, false);
    this.composer.setSize(w * config.renderScale, h * config.renderScale);

  }

  updateAntialiasing(dt,active){
    const shadows=this.mazeShadows;
    if(shadows){
      const requested=config.diffuseGroundShadows?'diffuse':'sharp';
      if(this.requestedGroundShadowMode!==requested){shadows.setGroundShadowMode(requested);this.requestedGroundShadowMode=requested;}
      shadows.monitorGroundShadows(dt,active,config.autoGroundShadowFallback,config.targetFps);
    }
    const adapting=active&&!this.lowQuality&&config.adaptiveAntialiasing;
    if(this.adaptiveAA.sample(dt,adapting,config.targetFps))this.resize();
    this.quality?.sample(dt,adapting);
  }

  reset() {
    this.fallTime = 0;
    this.sceneryClock?.reset();
    this.cluHaze.reset();
    this.cameraRig.reset();
    this.gunnerHit = null;
    this.nextGunnerSolution = 0;
    this.damageSparkTimes = new Map();
    this.searchlights.reset();
    this.carrierLights.reset();
    this.breakups.clear();
    this.surfaceImpacts.clear();
    this.wallDamage.clear();
    this.fragments.clear();
  }

  event(event) {
    if (!['hit', 'destroyed'].includes(event.type)) return;
    if(event.type==='hit'&&event.subject==='shieldPlate'){this.surfaceImpacts.spawn(event);return;}
    if(event.type==='hit'){
      const craft=event.subject==='tank'?this.tank:event.subject==='enemyTank'?this.enemyTanks[event.id-100]:this.recognizers.find(c=>c.id===event.id);
      this.surfaceImpacts.spawn(event,craft?.root);
      this.wallDamage.hit(event);
    }
    if (event.type === 'destroyed' && event.subject === 'tank') {
      this.tank.turret.rotation.y = event.turretYaw;
      this.breakups.spawn(this.tank, event);
      return;
    }
    if (event.type === 'destroyed' && event.subject === 'enemyTank') {
      const craft = this.enemyTanks[event.id - 100];
      if (craft) {
        craft.turret.rotation.y = event.turretYaw;
        this.breakups.spawn(craft, event);
      }
      return;
    }
    if (event.type === 'destroyed') {
      const craft = this.recognizers.find((c) => c.id === event.id);
      if (craft) {
        this.breakups.spawn(craft, event);
        return;
      }
    }
    this.fragments.spawn(event);
  }

  render(run, previous, alpha, dt, mode) {
    this.elapsed += dt;
    this.arena?.userData.breaches.update(run.cycleRace);
    const cycleRace=interpolateCycleRace(run.cycleRace,alpha);
    const opening=this.cameraRig.cycleOpening;
    this.arena?.userData.cycleRace.update(cycleRace,opening===null?null:Math.max(0,(opening-1)*CYCLE_OPENING.durationSeconds));

    if (this.teleportRevision !== run.teleportRevision) {
      this.cameraRig.freshCamera = true;
      this.cameraRig.gunnerTransition = null;
      this.teleportRevision = run.teleportRevision;
      previous = { ...run };
    }
    this.teleportPads.visible = mode !== 'ready';
    this.teleportPads.update(run.teleportPads, run.time);
    const { cinematic, aerialMix:modeAerialMix, preview, gunner } = this.cameraRig.begin(run, dt, mode);
    const aerialMix=this.cameraRig.cluAerialFraming(modeAerialMix).mix;
    const sceneryTime=(this.sceneryClock??=new SceneryClock()).sample(run,previous,alpha,dt);
    this.clouds?.update(sceneryTime, run.seed, !preview);
    this.solarSailer?.update(sceneryTime, !preview);
    if (this.carrier) {
      this.carrier.visible = !preview;
      updateCarrier(
        this.carrier,
        sceneryTime,
        run.carrierHealth,
        Math.max(0, 1 - (run.time - run.carrierHitAt) / 1.2),
        this.map,
      );
      if(this.cameraRig.cycleOpening!==null&&run.cycleRace)applyCycleOpeningCarrier(this.carrier,this.cameraRig.cycleOpening,run.cycleRace.site);
      if(run.playerVehicle==='cycle'||run.cycleEntryRequested)this.carrier.userData.rez.update();
      else this.carrier.userData.rez.updateTransit(sceneryTime, carrierFor(this.map).speed);
    }
    // Teleporting, or just moved into another tank: nothing to interpolate from.
    if (run.teleport || previous.takenTankId !== run.takenTankId) previous = { ...run };
    const {x,s,yaw}=this.updateTank(run,previous,alpha,dt,mode,gunner);

    this.arenaFloor?.material.uniforms.fadeRange.value.set(160 + 1640 * aerialMix, 650 + 2350 * aerialMix);
    this.world.floor.position.set(x, -0.06, -s);
    this.world.floor.scale.setScalar(aerialMix > 0 ? Math.max(1,this.cameraRig.cluAerialFraming(modeAerialMix).scale) : 1);
    this.updateEnemies(run,previous,alpha,preview,mode==='paused'?0:dt);
    this.updateParticles(run,dt,mode,preview);
    const fragments = this.breakups.bursts
      .filter((b) => b.age < 3)
      .map((b) => {
        const center = new THREE.Vector3();
        for (const p of b.pieces) center.add(p.group.position);
        center.multiplyScalar(1 / b.pieces.length);
        return { x: center.x, s: -center.z, y: center.y, state: 'debris' };
      });
    // Flying a stolen Recognizer (src/simulation/recognizer-pilot.js): the camera follows it.
    const pilot = run.pilot && !run.crushed ? run.recognizers.find((e) => e.id === run.pilot.id) : null;
    const pilotPose = pilot ? recognizerPose(pilot, previous.recognizers?.find((old) => old.id === pilot.id), alpha) : null;
    // The wreck's own view (wreck.js) doesn't disturb the camera's.
    if (this.wreckView) { this.camera.position.copy(this.wreckView.position); this.camera.quaternion.copy(this.wreckView.turn); this.camera.fov = this.wreckView.fov; this.camera.updateProjectionMatrix(); this.wreckView = null; }
    const cameraResult = this.cameraRig.update(run, previous, alpha, dt, mode, {
      x: pilotPose?.x ?? x,
      s: pilotPose?.s ?? s,
      yaw: pilotPose?.yaw ?? yaw,
      turretYaw: pilotPose ? 0 : this.tank.turret.rotation.y,
      fragments,
      cycleRace,
      pilotHeight: pilotPose?.y ?? null,
      pilotSpeed: pilot?.pilotSpeed ?? 0,
    });
    if (run.wreck && mode !== 'ready' && !vrMode.active && !this.cameraRig.freeCamera.active) {
      const own = { position: this.camera.position.clone(), turn: this.camera.quaternion.clone(), fov: this.camera.fov };
      if (this.wreck.view(run, this.camera, { position: own.position, look: this.cameraRig.look, pose: pilotPose, yaw: this.cameraRig.pilotYaw })) this.wreckView = own;
    }
    // The MCP is beaten: its tower comes apart, seen from outside.
    if (mcpBeam(run)?.transferStartedAt != null) this.mcpTowers.prepareFall();
    const falling = mcpFell(run);
    if (!falling) this.fallTime = 0;
    else if (['running', 'entering'].includes(mode)) this.fallTime += dt;
    const cutaway = falling && !vrMode.active && !this.cameraRig.freeCamera.active &&
      MCP_ENDING.Pieces.aim(this.camera, this.fallTime, new THREE.Vector3(run.mcpShield.x, 0, -run.mcpShield.s), run.mcpShield.yaw, this.cameraRig.reducedMotion);
    if (this.wasCutaway && !cutaway) this.cameraRig.freshCamera = true;
    // The film's fall has a stage of its own, without the maze (mcp-fall-stage.js).
    if (cutaway !== !!this.wasCutaway) {
      if (cutaway && MCP_ENDING.ownStage) { this.camera.layers.set(FALL_LAYER); this.scene.traverse(o => { if (o.isLight) o.layers.enable(FALL_LAYER); }); this.horizon.mesh.layers.enable(FALL_LAYER); }
      else if (!cutaway) { this.camera.layers.set(0); this.camera.updateProjectionMatrix(); }
    }
    this.wasCutaway = cutaway;
    this.cluCannonBolts.update(run.projectiles,this.camera);
    this.updateCockpits(run,cycleRace);
    this.tank.root.visible = cameraResult.tankVisible && run.playerVehicle!=='cycle';
    if (gunner && this.cameraRig.mouseLook)
      this.mouseTarget = mouseTarget(run, this.cameraRig.mouseLook, this.camera, [
        this.world.slabs,
        this.world.floor,
        this.carrier,
        ...this.recognizers.map((c) => c.root),
        ...this.enemyTanks.map((c) => c.root),
      ]);
    this.updateFog(run,x,s,dt,mode,aerialMix,preview);
    if (cutaway) this.scene.fog.density *= .25;
    this.ioTower.update(run);
    this.wreck.update(run, this.camera, !preview && run.playerVehicle !== 'cycle', pilot?.own ? pilotPose : null);
    this.dataBeams.update(run, !preview && ['running', 'entering', 'paused'].includes(mode));
    this.mcpTowers.update(this.camera,true,run.mcpShield,run.time,mcpBeam(run));
    this.mcpTowers.fall(this.fallTime,this.cameraRig.reducedMotion);
    this.horizon.burn(falling && MCP_ENDING.ownStage ? MCP_ENDING.state(this.fallTime) : null);
    this.powerUps.update(run, dt, !preview && run.playerVehicle !== 'cycle' && ['running', 'entering', 'paused'].includes(mode), radarActive(run) ? this.camera.position : null);
    this.bitGuide.update(run, previous, alpha, mode === 'paused' ? 0 : dt, !preview && ['running', 'entering', 'paused'].includes(mode), this.cameraRig.camera);
    this.updateGunnerTargets(run,gunner);
    this.smaa.enabled = !this.lowQuality;
    this.bloom.strength = config.bloom;
    this.bloom.enabled = !this.lowQuality;
    this.film.enabled = !this.lowQuality && !lowPowerDevice(); // no film grain on the Board
    this.film.uniforms.time.value = this.elapsed;
    this.searchlights.update(
      run.recognizers,
      run.time,
      this.camera,
      mode === 'paused' ? 0 : dt,
      !preview,
    );
    this.carrierLights.update(
      run.carrierSearch.lights,
      run.time,
      this.camera,
      mode === 'paused' ? 0 : dt,
      !preview && !!this.carrier,
    );
    const muzzleAge = (1 - run.recoil) / 4;
    this.muzzleFlash.visible =
      !gunner && !this.cameraRig.gunnerTransition && !run.crushed && !preview && muzzleAge < 0.17;
    if (this.muzzleFlash.visible) {
      this.muzzleFlash.material.uniforms.age.value = muzzleAge;
      this.muzzleFlash.material.uniforms.seed.value = run.shots * 2.399;
      this.tank.root.updateMatrixWorld(true);
      this.tank.flash.getWorldPosition(this.muzzleFlash.position);
      // The super tank's flash node is at its turret's pivot; move out to the muzzles.
      if (run.boss) this.tank.flash.localToWorld(this.muzzleFlash.position.set(0, 0, BOSS_TANK.muzzles[0][2] - BOSS_TANK.pivot[2]));
      this.muzzleFlash.quaternion.copy(this.camera.quaternion);
      this.muzzleFlash.scale.setScalar(1);
    }
    for (const burst of this.breakups.bursts)
      burst.optical?.mesh.quaternion.copy(this.camera.quaternion);
    this.surfaceImpacts.update(mode==='running'?dt:0);
    this.wallDamage.update(mode==='running'?dt:0);
    this.mazeShadows.refreshDamage(this.world.slabs,this.wallDamage.revision);
    this.horizon.update(this.camera, !preview && !this.cameraRig.referenceCamera);
    this.updateShadows(run);
    // A VR headset gets the scene drawn once per eye, without the screen's post-processing.
    if(vrMode.active){this.povCycles?.hide();vrMode.render(this.renderer,this.scene,this.camera,mode);return;}
    if(this.cycleRendererMode==='pov'){
      this.povCycles.prepare();
      try{this.povCycles.edges.render(this.renderer,this.povCycles.root,this.camera);this.composer.render(dt);}finally{this.povCycles.restore();}
    }else{this.povCycles?.hide();this.composer.render(dt);}
  }

  // render() steps, in drawing order.
  /** The model Clu drives: his own tank, or the last one he took over (tank-takeover.js). */
  selectPlayerTank(run){
    const model = (id) => id == null ? this.cluTank : this.enemyTanks[id - 100],
      craft = model(run.takenTankId);
    if (this.tank !== craft) {
      for (const c of [this.cluTank, ...this.enemyTanks]) if (c.opacity !== undefined) setCraftOpacity(c, 1);
      this.tank = craft;
      if (run.takenTankId != null) setCraftPower(craft, 1);
    }
    this.fadingTank = null;
    if (run.takenTankId == null) return;
    this.cluTank.root.visible = false;
    // The tank he left fades away.
    const left = run.leftTank, opacity = 1 - (run.time - left.at) / LEFT_TANK_FADE_SECONDS;
    if (opacity <= 0) return;
    const old = this.fadingTank = model(left.id);
    old.root.visible = true;
    setCraftOpacity(old, opacity);
    placeOnGround(old.root, this.map, left.x, left.s, left.yaw, old, 0, left.groundY ?? null);
    old.turret.rotation.y = left.turretYaw;
  }

  /** Clu's tank: pose, turbo trim glow and track flicker. Returns its interpolated position. */
  updateTank(run,previous,alpha,dt,mode,gunner){
    this.selectPlayerTank(run);
    const x = previous.x + (run.x - previous.x) * alpha;
    const s = previous.s + (run.s - previous.s) * alpha;
    const yaw = previous.yaw + angleDelta(previous.yaw, run.yaw) * alpha;
    this.highRoad?.update(run, previous, alpha);
    const lift = this.highRoad && !run.pilot ? liftUnder(run) : -1;
    placeOnGround(this.tank.root, this.map, x, s, yaw, this.tank, mode === 'paused' ? 0 : dt, run.groundY ?? null, lift < 0 ? null : this.highRoad.lifts[lift].position.y);
    showFloorShadow(this.tank, run.raised ? run.groundY : 0);
    // Over a cliff (src/simulation/falls.js): drop, tipping nose-down.
    if (run.fall) {
      const age = run.time - run.fall.startedAt;
      this.tank.root.position.y = run.fall.y;
      this.tank.root.rotation.set(-Math.min(1.2, age * 0.9), yaw, 0, 'YXZ');
    }
    this.tank.root.visible = !run.crushed && !gunner;
    this.tank.root.scale.y = 1;
    this.tank.turret.rotation.y =
      previous.turretYaw + angleDelta(previous.turretYaw, run.turretYaw) * alpha;
    this.tank.barrel.rotation.x = 0;
    this.tank.barrel.position.z = run.recoil * 0.35;
    this.tank.flash.visible = false;
    this.tank.rez.update(null, vehicleTeleportPad({ ...run, x, s }, run.teleportPads));
    const turboTarget = run.turboRemaining > 0 && !run.crushed && !run.pilot ? 1 : 0;
    this.turboGlow = THREE.MathUtils.damp(
      this.turboGlow || 0,
      turboTarget,
      TURBO_GLOW.response,
      mode === 'paused' ? 0 : dt,
    );
    const pulse = this.cameraRig.reducedMotion
      ? 0.5
      : 0.5 + 0.5 * Math.sin(run.time * Math.PI * 2 * TURBO_GLOW.hz);
    for (const material of this.tank.turboTrim || []) {
      material.emissive.setHex(0xff0301);
      material.emissiveIntensity = this.turboGlow * (TURBO_GLOW.base + TURBO_GLOW.pulse * pulse);
    }

    // Cloak power-up (dead-ends.js): the tank turns see-through with a faint shimmer until Clu fires.
    const cloak = effectActive(run, 'cloakUntil');
    setCraftOpacity(this.tank, cloak ? CLOAK_LOOK.opacity + CLOAK_LOOK.shimmer * (0.5 + 0.5 * Math.sin(run.time * CLOAK_LOOK.shimmerHz * Math.PI * 2)) : 1);
    this.tank.tracks.forEach((t, i) => {
      t.material = this.tank.tracks[0].material;
      t.visible = (Math.floor(run.s * 3) + i) % 3 !== 0;
    });
    return {x,s,yaw};
  }

  /** Recognizers, enemy tanks and enemy shots. */
  updateEnemies(run,previous,alpha,preview,dt=0){
    // One more for the wreck's, before Clu gets there.
    this.ensureRecognizers(run.recognizers.length + (run.wreck && run.wreck.craft == null ? 1 : 0));
    this.recognizers.forEach((c, i) => {
      if (!run.recognizers[i]) {
        c.root.visible = false;
        c.rez?.update();
      }
    });
    run.recognizers.forEach((e, i) => {
      const craft = this.recognizers[i];
      craft.id = e.id;
      craft.root.visible = e.state !== 'destroyed';
      const pose=recognizerPose(e,previous.recognizers?.find(old=>old.id===e.id),alpha);
      const at = swungPosition(pose);
      craft.root.position.set(at.x, at.y, -at.s);
      craft.root.rotation.set(pose.pitch || 0, pose.yaw, pose.roll || 0, 'YXZ');
      craft.pose(pose.fold || 0);
      craft.setEyeColor(e.eyeColor??config.recognizerEyeColor);
      craft.setTintColor(e.tintColor ?? (e.role==='arena-patrol'?config.arenaPatrolTintColor:config.recognizerTintColor));
      craft.rez?.update(
        e.state === 'materializing' ? run.time - e.rezStarted : null,
        vehicleTeleportPad(e, run.teleportPads, true),
      );
      const boosting = e.piloted ? run.turboRemaining > 0 : e.turbo;
      craft.turboGlow = THREE.MathUtils.damp(craft.turboGlow ?? 0, boosting ? 1 : 0, 5, dt);
      // A sleeping one's outline is dimmed, as the sleeping tanks' lights are; it brightens as it wakes.
      craft.setPower(e.dormant ? DORMANT_LOOK.power : e.wokeAt != null ? Math.min(1, DORMANT_LOOK.power + (run.time - e.wokeAt) / DORMANT_LOOK.wakeSeconds) : 1);
      craft.setTurboGlow(craft.turboGlow);
      // The wreck's is drawn by wreck.js; this one only stands for it in shadows and when it breaks up.
      if (!!e.own !== !!craft.standIn) { craft.standIn = !!e.own; craft.root.traverse(o => { if (o.isMesh && o.name !== 'recognizer-ground-shadow') o.material.visible = !e.own; }); }
      craft.material.emissive.setRGB(e.hit * 0.65, e.hit * 0.16, e.hit * 0.08);
    });
    // Tanks are drawn by id: the super tank's model is always the last one.
    const present = new Set(run.enemyTanks.map((e) => e.id - 100));
    this.enemyTanks.forEach((c, i) => {
      if (!present.has(i) && c !== this.tank && c !== this.fadingTank) {
        c.root.visible = false;
        c.rez.update();
      }
    });
    run.enemyTanks.forEach((e) => {
      const craft = this.enemyTanks[e.id - 100];
      craft.root.visible = !preview && e.state !== 'destroyed';
      const lift = this.highRoad && e.outing && e.groundY != null && onLift(run, e, e.outing.lift) ? this.highRoad.lifts[e.outing.lift].position.y : null;
      placeOnGround(craft.root, this.map, e.x, e.s, e.yaw, craft, dt, e.groundY ?? null, lift);
      showFloorShadow(craft, e.groundY ?? 0);
      craft.turret.rotation.y = e.turretYaw;
      craft.barrel.position.z = e.recoil * 0.35;
      craft.flash.visible = !e.teleport && e.recoil > 0.75;
      craft.rez.update(null, vehicleTeleportPad(e, run.teleportPads));
      // Dormant dead-end tanks are powered down; waking brings their lights up over a second.
      setCraftPower(craft, e.dormant ? DORMANT_LOOK.power : e.wokeAt != null ? Math.min(1, DORMANT_LOOK.power + (run.time - e.wokeAt) / DORMANT_LOOK.wakeSeconds) : 1);
    });
    this.enemyBolts.update(run.projectiles.filter(p=>p.faction==='enemy'));
  }

  /** Sparks from damaged tracks and legs, and the debris particles. */
  updateParticles(run,dt,mode,preview){
    const particleDt = mode === 'paused' ? 0 : dt;
    this.damageSparkTimes ??= new Map();
    if (particleDt > 0 && !preview)
      for (const enemy of [...run.recognizers, ...run.enemyTanks]) {
        if (enemy.state === 'destroyed') continue;
        const tick = Math.floor(run.time * 4);
        if (this.damageSparkTimes.get(enemy.id) === tick) continue;
        this.damageSparkTimes.set(enemy.id, tick);
        for (const [part, hits] of Object.entries(enemy.partHits || {})) {
          if (!((part.endsWith('-track') && hits >= 1) || (part.endsWith('-leg') && hits >= 2)))
            continue;
          const ground = enemy.kind === 'ground',
            side = part.startsWith('left') ? -1 : 1;
          const localX = side * (ground ? 3 : (14 - (enemy.fold || 0) * 13) * RECOGNIZER_SCALE);
          for (let i = 0; i < 2; i++)
            this.fragments.add({
              x: enemy.x + Math.cos(enemy.yaw) * localX,
              y: ground ? 1 + (enemy.groundY ?? 0) : enemy.y - 12 * RECOGNIZER_SCALE,
              z: -enemy.s - Math.sin(enemy.yaw) * localX,
              vx: Math.sin(tick * 2.3 + i) * 2,
              vy: 1.5 + i,
              vz: Math.cos(tick * 3.1 + i) * 2,
              age: 0,
              life: 0.45 + i * 0.1,
              scale: 0.12,
            });
        }
      }

    this.fragments.update(particleDt);
  }

  /** The rider's own cycle seen from inside: outline, faint shell, no stripe. */
  updateCockpits(run,cycleRace){
    let outlined=false;
    for(const [id,bike] of (this.arena?.userData.cycleRace.bikes??[]).entries()){
      const riderId=run.cycleSpectating?run.cycleFollowId:cycleRace?.playerId;
      const mix=run.playerVehicle==='cycle'&&riderId!=null&&id===riderId?1-this.cameraRig.cycleVisibility:0;
      bike.userData.cockpitMix=mix;
      // POV-Ray mesh crease ink: once formed, and not from inside the cockpit.
      if(bike.povInk)bike.povInk.visible=mix<.5&&(bike.userData.cycleFormationProgress??1)>=1;
      if(mix>0){
        // Built on first use from the materialized player cycle; geometry is shared by every seat.
        this.cockpitOutline??=new CycleCockpitOutline(bike);
        bike.userData.bodyMaterial??=bike.getObjectsByProperty('isMesh',true).flatMap(o=>[].concat(o.material)).find(m=>m.name==='Color_D06');
        this.cockpitOutline.update(bike,mix,bike.userData.bodyMaterial?.color);outlined=true;
        // The human-player stripe marks the cycle for others; hide it from inside. The value
        // is a pattern number, so it switches off halfway into the cockpit instead of scaling.
        if(bike.userData.humanStripe&&mix>=.5)bike.userData.humanStripe.value=0;
      }
      // From inside, the body stays as a faint double-sided shell in its outside
      // colors; the window glass fades out completely.
      bike.traverse(o=>{if(o.isMesh)for(const material of [].concat(o.material)){
        if(mix>0){
          material.userData.cockpitOriginal??={opacity:material.opacity,transparent:material.transparent,depthWrite:material.depthWrite,side:material.side};
          const floor=CYCLE_COCKPIT_BODY.windowMaterials.includes(material.name)?0:CYCLE_COCKPIT_BODY.opacity;
          material.opacity=material.userData.cockpitOriginal.opacity*(1-mix*(1-floor));material.transparent=true;material.depthWrite=false;material.side=THREE.DoubleSide;
        }else if(material.userData.cockpitOriginal){Object.assign(material,material.userData.cockpitOriginal);delete material.userData.cockpitOriginal;}
      }});
    }
    if(!outlined)this.cockpitOutline?.update(null,0);
  }

  /** Fog density and colour (Clu's canyon haze), and the floor's aerial view mix. */
  updateFog(run,x,s,dt,mode,aerialMix,preview){
    const adaptiveCluHaze=run.playerVehicle!=='cycle'&&!this.cameraRig.referenceCamera&&!preview;
    const hazeScale=adaptiveCluHaze?this.cluHaze.update(this.map,x,s,mode==='running'||mode==='entering'?dt:0):1;
    this.world.canyonEnclosure.value=adaptiveCluHaze?this.cluHaze.enclosure:0;
    this.scene.fog.color.copy(this.baseFogColor);
    if(adaptiveCluHaze)this.scene.fog.color.lerp(this.canyonFogColor,this.cluHaze.enclosure);
    this.scene.fog.density =
      config.fog * hazeScale *
      (this.cameraRig.referenceCamera?.fogScale ??
        (this.cameraRig.opening != null
          ? THREE.MathUtils.lerp(0.06, 1, this.cameraRig.opening)
          : THREE.MathUtils.lerp(1, 0.06, aerialMix)));
    this.world.aerialView.value =
      this.cameraRig.opening != null
        ? 1 - this.cameraRig.opening
        : !this.cameraRig.referenceCamera
          ? aerialMix
          : 0;
  }

  /** Gunner view: enemy outlines and the aim solution. */
  updateGunnerTargets(run,gunner){
    // Radar power-up (dead-ends.js): every enemy outlined, through walls too
    // (power-ups.js marks the power-ups).
    const radar = radarActive(run);
    this.enemyOutline.enabled = gunner || radar;
    this.enemyOutline.hiddenEdgeColor.setHex(radar ? RADAR_LOOK.hiddenEdgeColor : 0x000000);
    this.superTankOutline.on.value = radar ? 1 : 0;
    this.enemyOutline.edgeStrength = radar ? RADAR_LOOK.edgeStrength : 1.6;
    if (radar) {
      // Nothing beyond the outline cut-off (the shader also cuts there, per pixel).
      const near = (e) => Math.hypot(e.x - this.camera.position.x, (e.y ?? 0) - this.camera.position.y, -e.s - this.camera.position.z) < OUTLINE_DISTANCE.cutoffMeters + 40;
      this.enemyOutline.selectedObjects = [
        ...run.enemyTanks.flatMap((enemy) => enemy.state === 'destroyed' || !near(enemy) ? [] : [this.enemyTanks[enemy.id - 100].root]),
        ...run.recognizers.flatMap((enemy, i) => enemy.state === 'destroyed' || enemy.piloted || !this.recognizers[i] || !near(enemy) ? [] : [this.recognizers[i].root]),
      ];
    }
    if (gunner) {
      if (!radar) this.enemyOutline.selectedObjects = run.enemyTanks.flatMap((enemy) =>
        enemy.state === 'destroyed' ? [] : [this.enemyTanks[enemy.id - 100].root],
      );
      if (run.time >= (this.nextGunnerSolution || 0)) {
        this.gunnerHit = gunnerSolution(run);
        this.nextGunnerSolution = run.time + 0.08;
      }
    } else {
      this.gunnerHit = null;
      this.nextGunnerSolution = 0;
      if (!radar) this.enemyOutline.selectedObjects = [];
    }
  }

  /** Low-power scenery hiding, then every shadow pass. */
  updateShadows(run){
    // Low power (the Board): in the light-cycle game nothing outside the cycle arena is
    // drawn — the maze, its floor, the sky horizon, the carrier and its lights, the Clu
    // world's Recognizers and searchlights, and the arena's patrol Recognizer too. In
    // CLU's tank game that world is shown again (as it was before being hidden); its
    // extra shadows stay off on low power either way.
    const lowPower=lowPowerDevice(),bareScenery=lowPower&&run.playerVehicle==='cycle';
    if(bareScenery){
      const hidden=[this.world.slabs,this.world.seams,this.world.floor,this.horizon.mesh,this.carrier,this.teleportPads,...this.dataBeams.beams,...this.mcpTowers.roots,...this.enemyTanks.map(c=>c.root),...this.carrierLights.beams.map(b=>b.mesh),
        ...this.recognizers.map(craft=>craft.root),...this.searchlights.beams.map(b=>b.mesh)].filter(Boolean);
      this.lowPowerShown??=new Map();
      for(const object of hidden){if(!this.lowPowerShown.has(object))this.lowPowerShown.set(object,object.visible);object.visible=false;}
      this.recognizerShadows.strengths.fill(0);
    }else if(this.lowPowerShown){
      for(const [object,visible] of this.lowPowerShown)object.visible=visible;
      this.lowPowerShown=null;
    }
    this.renderer.info.reset();
    // Low power (the Board): no wall shadows — neither the arena walls' nor the light walls'
    // (on the floor or on the cycles) — and no cycle shadows (on the floor or the cycles).
    const race=this.arena?.userData.cycleRace;
    if(lowPower&&race){race.wallShadows.strengths.fill(0);race.perimeterFloorShadows.group.visible=false;race.trailShadows.group.visible=false;race.shadows.strengths.fill(0);}
    else{race?.wallShadows.update(this.renderer);race?.perimeterFloorShadows.update();}
    this.pitFloorShadows?.update();
    if(!lowPower)race?.trailShadows.update();
    this.mazeShadows.update(this.renderer);
    if(!lowPower)this.recognizerShadows.update(this.renderer, this.breakups.bursts, this.camera.position);
    if(!lowPower)this.tankShadows.update(this.renderer, [], this.camera.position);
    if(!lowPower)this.carrierShadows?.update(this.renderer);
    if(!lowPower&&run.cycleRace&&run.cycleRace.phase!=='idle')this.arena?.userData.cycleRace.shadows.update(this.renderer,[],this.camera.position);
  }

  createTankShadows() {
    return new TankShadows([...new Set([this.cluTank, ...this.enemyTanks])], [this.world.slabs, this.world.seams, ...(this.highRoad?.receivers ?? [])]);
  }
  connectMazeOcclusion() {
    this.recognizerShadows.setOcclusion(this.mazeShadows);
    this.carrierShadows?.setOcclusion(this.mazeShadows);
    const patched = new Set();
    for (const craft of this.recognizers) craft.root.traverse(mesh => {
      if (mesh.name === 'recognizer-ground-shadow' && !patched.has(mesh.material)) {
        patched.add(mesh.material);occludeProjectedShadow(mesh.material,this.mazeShadows);
      }
    });
    this.breakups.mazeOcclusion = this.mazeShadows;
    for (const burst of this.breakups.bursts) occludeProjectedShadow(burst.groundShadow,this.mazeShadows);
  }
  ensureRecognizers(count) {
    if (count <= this.recognizers.length) return;
    // Undo shader wrappers in reverse order before rebuilding receiver lists.
    this.cockpitOutline?.dispose();this.cockpitOutline=null;
    this.carrierShadows?.dispose();
    this.mazeShadows.dispose();
    this.tankShadows.dispose();
    this.recognizerShadows.dispose();
    const extra = count - this.recognizers.length;
    while (this.recognizers.length < count) {
      const craft = createRecognizer(this.recognizerTemplate);
      craft.rez = new Materialization(craft.root);
      craft.root.scale.setScalar(RECOGNIZER_SCALE);
      this.scene.add(craft.root);
      this.recognizers.push(craft);
    }
    this.searchlights.beams.push(...new Searchlights(this.scene, extra, undefined, this.map).beams);
    this.recognizerShadows = new RecognizerShadows(
      this.recognizers,
      [this.world.slabs, this.world.seams, this.world.floor, ...(this.highRoad?.receivers ?? []), ...(this.arena?.userData.recognizerShadowReceivers??[])],
      5,
      { maxCrafts: AIRCRAFT_SHADOWS.maxCasters, unusedOnLowPower:true, darknessForReceiver:receiver=>receiver.userData.arenaAircraftShadow?AIRCRAFT_SHADOWS.arenaWallDarkness:undefined },
    );
    this.tankShadows = this.createTankShadows();
    const vehicles = [
      this.tank.root,
      ...this.enemyTanks.map((c) => c.root),
      ...this.recognizers.map((c) => c.root),
    ];
    this.requestedGroundShadowMode=null;
    this.mazeShadows = new MazeShadows(
      this.world,
      [...vehicles, ...(this.carrier ? [this.carrier] : [])],
      this.map,
      {sharpReceiver:this.tank.root},
    );
    this.carrierShadows = this.carrier
      ? new CarrierShadows(this.carrier, this.world, vehicles, this.highRoad?.receivers)
      : null;
    this.connectMazeOcclusion();
  }

  dispose() {
    this.stopVrWatch?.();
    this.renderDisposed=true;this.cycleRendererRequest=(this.cycleRendererRequest??0)+1;this.povCycles?.dispose();this.povCycles=null;
    if (this.disposed) return;
    this.disposed = true;
    this.carrierShadows?.dispose();
    this.mazeShadows.dispose();
    this.tankShadows.dispose();
    this.recognizerShadows.dispose();
    for (const craft of [this.cluTank, ...this.enemyTanks, ...this.recognizers]) craft.rez?.dispose();
    this.recognizerTemplate.traverse((o) => o.material?.dispose());
    this.carrier?.userData.rez?.dispose();
    this.breakups.dispose();
    this.surfaceImpacts.dispose();
    this.wallDamage.dispose();
    this.clouds?.dispose();
    this.arena?.userData.cycleRace.perimeterFloorShadows.dispose();
    this.arena?.userData.cycleRace.trailShadows.dispose();
    this.arena?.userData.cycleRace.wallShadows.dispose();
    this.arena?.userData.cycleRace.shadows.dispose();
    this.arena?.userData.cycleRace.tireTraces.dispose();
    this.arena?.userData.cycleRace.materializations.forEach(rez=>rez.dispose());
    this.arena?.userData.breaches.dispose();
    this.pitFloorShadows?.dispose();this.pitFloorShadows=null;
    if(this.outsideArenaScene){this.disposeOutsideArenaScene(this.outsideArenaScene);this.outsideArenaScene=null;}
    this.arena?.userData.arenaStyle.dispose();
    disposeSceneResources(this.scene);
    for (const pass of this.composer.passes) pass.dispose?.();
    this.composer.dispose();
    this.renderer.dispose();
  }
}
