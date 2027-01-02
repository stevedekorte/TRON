import {mcpFell} from '../simulation/mcp-shield.js';
import {MCP_ENDING} from '../rendering/mcp-ending.js';
import {updateCycleArenaPatrol} from '../simulation/arena-patrol.js';
import { GamepadController } from './gamepad-controller.js';
import { vrMode } from '../xr/vr-mode.js';
import {loadExitRoute} from '../game/exit-route.js';
import {STORY,passage} from '../game/story.js';
import {createAlanMessage} from './alan-message.js';
import {guardGameKey} from './game-keyboard.js';
import {yieldStartup} from '../loading/yield-startup.js';
import {markPlay} from '../analytics/mark-play.js';
import {reportError,setErrorContext,describeGpu} from '../analytics/error-reporter.js';
import {PlayTracker} from '../analytics/play-tracker.js';
import {CycleTouchControls} from '../ui/cycle-touch-controls.js';
import {TankTouchControls} from '../ui/tank-touch-controls.js';
import {createMultiplayerOffer} from './multiplayer-offer.js';
import {createFeedback} from './feedback.js';
import {setupErrorChoices} from '../ui/error-choices.js';
import {CONTROLS_HINT,unwiredKey} from '../ui/controls-hint.js';
import {controlsHelpGroups,controlsHelpText} from '../ui/controls-help.js';
import {KeyBindings,KeyTranslator,canonicalKeyEvent} from './key-bindings.js';
import {BitTalk} from './bit-talk.js';
import {SpeechInput} from '../audio/speech-input.js';
import {KeyBindingsDialog} from '../ui/key-bindings-dialog.js';
import {touchCapable,loadTouchPreference,saveTouchPreference,largeTouchScreen} from './touch-preference.js';
import {lowPowerDevice} from '../rendering/low-power.js';
import {isMobileTerminal} from '../ui/mobile-terminal.js';
import {yieldToBrowser} from '../loading/yield-to-browser.js';
import {clearLegacyMcpCache} from '../mcp/clear-legacy-cache.js';
import {CycleRendererControl} from '../ui/cycle-renderer-control.js';
import {PerformanceWatch} from './performance-watch.js';
import {MenuWarmup} from './menu-warmup.js';
import {connectionFailure} from '../loading/retry-download.js';
import {rememberLoadCrash,startGently,recentlyBlocked} from './graphics-crash.js';
import {createMcpPanel} from '../ui/mcp-panel.js';
import {CANYON_MOUTH,mouthOf,toCanyonGame} from '../levels/canyon-mouth.js';
import {pilotedRecognizer} from '../simulation/recognizer-pilot.js';
import {wayToCanyon} from '../simulation/wreck.js';
import {CRUSH} from '../simulation/crush.js';
import {createCanyonPanel} from '../ui/canyon-panel.js';
import {createHomeTransition} from '../ui/home-transition.js';
import {preloadBitResources} from './program-preload.js';
import {CLU_DEATH_CAMERA,livingCluKiller} from '../game/clu-death.js';
import {CreditModelPreview} from '../ui/credit-model-preview.js';
import {CLU_AUTOPLAY_ENABLED} from '../game/autoplay.js';
import {CYCLE_OPENING,CYCLE_DEATH_HOLD_SECONDS} from '../rendering/camera-rig.js';
import { LoadingTimings } from './loading-timings.js';
import { CYCLE_TESTING } from '../../shared/simulation/config/light-cycles.js';
import {CycleTuning} from '../ui/cycle-tuning.js';
import {disposeSceneResources} from '../rendering/scene-resources.js';
import { SOLAR_SAILER } from '../game/solar-sailer.js';

import { createDevelopmentTools } from './development-tools.js';
import { HudPresenter } from '../ui/hud-presenter.js';
import { GameLoop, simulationStepSeconds } from './game-loop.js';
import { InputController } from './input-controller.js';
import {CycleSidestep,headingAfter} from './cycle-sidestep.js';
import {webglUnavailableMessage} from './webgl-unavailable.js';
import {GRAPHICS_RESTORE,createGraphicsRestore} from './graphics-restore.js';
import { GameSession } from '../simulation/game-session.js';
import { DebrisPhysics } from '../simulation/debris-physics.js';
import { browserScenario, browserRunSeed } from '../game/browser-scenario.js';
import { mergeAutoplayInput } from '../simulation/autoplay-input.js';
import { Autoplay } from '../simulation/autoplay.js';
import { JevClient } from '../ai/jev-client.js';
import { SystemWarnings } from '../ui/system-warnings.js';
import victoryText from '../../docs/victory.txt?raw';
import creditsText from '../../docs/credits.txt?raw';
import extendedCreditsText from '../../docs/credits_display.txt?raw';
import { debrisPhysicsReady } from '../simulation/debris-physics.js';
import { saveScreenshot } from '../ui/screenshot.js';
import { loadCarrier } from '../rendering/carrier.js';
import { loadVehicles } from '../rendering/models.js';
import { Terminal, TerminalTribute, TerminalPrinter, HumanTerminalPrinter } from '../ui/terminal.js';
import { View } from '../rendering/view.js';
import { Sound } from '../audio/sound.js';
import { startPursuit, boostTank, stopTankTurbo } from '../simulation/run.js';
import { config, GUNNER, AERIAL_ZOOM, FOLLOW_ZOOM } from '../game/config.js';
import {loadAiPreference,saveAiPreference} from './ai-preference.js';
import {setupDevelopmentTuningPanel} from './development-tuning-panel.js';
const CYCLE_HALF_GLANCE_FRACTION=.5; // U/O glance as a fraction of the full J/L glance angle (unitless)
const MULTIPLAYER_PATROL_MAX_STEP_SECONDS=.1; // cap on one frame of local arena-guard flight in multiplayer (seconds)

export async function createGameApp() {
  const mobileTerminal=isMobileTerminal();
  // CLU and RECOGNIZER need a keyboard; MCP is too slow to load on a phone.
  // The Board console has CLU's own touch buttons (src/ui/tank-touch-controls.js).
  const boardDevice=!!globalThis.tronBoardDevice,cluTouchBlocked=mobileTerminal&&!boardDevice;
  const mobileBlocked=game=>game==='space'?cluTouchBlocked:mobileTerminal&&(game==='mcp'||game==='recognizer');
  // Programs removed from the menu for now; their code stays in place.
  // The Board console runs single-player only: no multiplayer there.
  // WATCH THE FILM opens a web page, which the Board's game player can't show, so it's hidden there.
  const HIDDEN_PROGRAMS=new Set(['bit','mcp',...(globalThis.tronBoardDevice?['multiplayer','movie','recognizer']:[])]);
  // Disney's TRON (1982) on YouTube Movies, where it can be rented or bought.
  const MOVIE_LINK='https://www.youtube.com/watch?v=bQJ17_BA75k';
  for(const game of HIDDEN_PROGRAMS)document.querySelector(`#game-menu [data-game="${game}"]`).hidden=true;
  document.getElementById('clu-mobile-note').hidden=!cluTouchBlocked;
  document.getElementById('mcp-mobile-note').hidden=!mobileTerminal;
  document.getElementById('recognizer-mobile-note').hidden=!mobileTerminal;
  document.getElementById('mcp-wip-note').hidden=mobileTerminal;
  void clearLegacyMcpCache();
  performance.mark('tron:startup');
  const loadingTimings = new LoadingTimings();
  const scenario = loadingTimings.sync('Scenario / maze geometry',()=>browserScenario(location));
  const { world: map } = scenario;
  const cycleStart = new URLSearchParams(location.search).get('cycleStart');
  const testCycleStart = cycleStart === '1';
  let selectedGame = 'cycles', multiplayer=null;
  const developmentTuningEnabled=import.meta.env.DEV&&new URLSearchParams(location.search).get('tuning')==='1';
  const playTracker=new PlayTracker(markPlay);
  const cycleGame=()=>selectedGame==='cycles'||selectedGame==='multiplayer';
  const $ = (id) => document.getElementById(id);
  const inputController = new InputController();
  const gamepadController = new GamepadController();
  let gamepadRoadBrakeHeld=false,gamepadTankTurboHeld=false,gamepadSidestepHeld=new Set();
  const cycleSidestep=new CycleSidestep();
  // Q/E arena sidestep: who may start one, and whether a held one still stands.
  function sidestepContext(){
    const r=run.cycleRace,b=r?.cycles[r.playerId];
    const valid=run.playerVehicle==='cycle'&&!run.cycleSpectating&&r?.phase==='racing'&&!!b?.alive&&!b.escaped;
    return {valid,eligible:valid&&mode==='running'&&!run.arenaWaiting&&view.cameraRig.cycleOpening===null,round:r?.round,dir:b?headingAfter(b.dir,[...r.pendingTurns,...inputController.cycleTurns]):0};
  }
  function beginSidestep(key){
    const turn=cycleSidestep.press(key,sidestepContext());
    if(turn)inputController.queueCycleTurn(turn,run.cycleRace?.pendingTurns.length??0,true);
  }
  const loop = new GameLoop({ frame, backgroundAllowed: () => autoplay.enabled });
  const sound = new Sound(map);
  // The Board starts audio on the real touch (src/board/board-device.js).
  if(globalThis.tronBoardDevice)globalThis.tronUnlockAudio=()=>sound.unlock().catch(()=>{});
  // The Board's system menu offers Return to Programs (src/board/board-device.js).
  if(globalThis.tronBoardDevice)globalThis.tronBoardHome=()=>{if(['running','paused','entering'].includes(mode)||endingStage){setAutoplay(false);returnToProgramSelection();}};
  const jev = new JevClient();
  // Asking Bit aloud, in Clu's game.
  let bitLineTimer=null;
  const bitTalk=new BitTalk({getRun:()=>run,speech:new SpeechInput(),jev,quiet:on=>{sound.quiet=on;},show:(text,seconds)=>{
    const line=$('bit-question');clearTimeout(bitLineTimer);line.textContent=text;line.hidden=!text;
    if(text&&seconds)bitLineTimer=setTimeout(()=>{line.hidden=true;},seconds*1000);
  }});
  const autoplay = new Autoplay({available:CLU_AUTOPLAY_ENABLED});
  const systemWarnings = new SystemWarnings($('system-warnings'));
  loadAiPreference(config);
  // The exit route out of the arena is off unless switched on (src/game/exit-route.js).
  const exitRoute=await loadExitRoute();

  performance.mark('tron:simulation-start');
  const startupSeed=browserRunSeed(location);
  loadingTimings.seeds={layoutSeed:scenario.spec.layoutSeed,runSeed:startupSeed};
  const session = await loadingTimings.async('Initial simulation / enemy placement',()=>GameSession.create({ world: map, seed:startupSeed, settings:{...map.spec.configuration,outsideRoute:exitRoute} },yieldStartup));
  performance.mark('tron:simulation-ready');
  const terminal = new Terminal($('terminal-text'), $('terminal-actions'));
  const tribute = new TerminalTribute($('end-tribute'), creditsText, extendedCreditsText);
  tribute.preview=new CreditModelPreview();
  const victoryPrinter=new TerminalPrinter($('terminal-text'),victoryText);
  let endingStage=null;
  let carrierDiagnostics=null;
  let view,
    run = session.run,
    mode = 'loading';
  let showSurvey = false,
    idleTime = 0;
  let windowFocused = true;
  let controlsFirstKey = null,
    idleReminderArmed = false;
  function noteControlKey() {
    if (controlsFirstKey === null) controlsFirstKey = run.time;
    else if (run.time - controlsFirstKey >= 10) idleReminderArmed = true;
  }
  const openingDuration = 5.5, terminalFadeSeconds = 1.1, accessHoldSeconds = 1;
  let openingTime = 0, openingTransition = false, accessHoldTime = 0;
  let pausedFrom = 'running';

  const DEATH_TERMINAL = {
    holdSeconds: 1.1,
    fadeSeconds: 1,
    message: 'ILLEGAL CODE\nCLU PROGRAM DETACHED FROM SYSTEM',
  };
  const openingMessage = $('terminal-text').textContent;
  const cluAccessMessage = 'REQUEST ACCESS TO CLU PROGRAM\nCODE 6 PASSWORD TO MEMORY 0222';
  const accessPrinter = new HumanTerminalPrinter($('terminal-text'),cluAccessMessage,{onType:character=>sound.typeCharacter(character)});
  let deathElapsed = 0, deathHoldSeconds = DEATH_TERMINAL.holdSeconds,
    outroFade = 0;
  let disposed = false;
  let tuningWasPlaying=false;
  const cycleTuning=import.meta.env.DEV?new CycleTuning({session,
    onOpen:()=>{tuningWasPlaying=['running','entering'].includes(mode);inputController.clear();releaseMouse();pause();},
    onClose:()=>{inputController.clear();if(tuningWasPlaying&&!disposed)resume();},
  }):null;
  const cycleRendererControl=new CycleRendererControl({getView:()=>view,getRun:()=>run,getMode:()=>mode});
  const performanceWatch=new PerformanceWatch({getView:()=>view,getRun:()=>run,getMode:()=>mode,getGame:()=>selectedGame,getRendererControl:()=>cycleRendererControl,getWarmup:()=>menuWarmup});
  // Ending screens (credits, Clu's death) are not the idle menu: no compiling there.
  const menuWarmup=new MenuWarmup({getView:()=>view,getMode:()=>endingStage?'ending':mode,getCycleGame:()=>cycleGame(),getRendererControl:()=>cycleRendererControl});
  const feedback=createFeedback({label:$('start-feedback').lastElementChild,getView:()=>view,menuWarmup,performanceWatch});
  // CONTROLS: custom key and controller bindings, one set per vehicle and place
  // (src/app/key-bindings.js). Not offered on the Board or touch terminals (no keyboard).
  const keyBindings=new KeyBindings();
  const bindingSet=()=>run.playerVehicle!=='cycle'?'tank':run.cycleRace?.cycles[run.cycleRace.playerId]?.escaped?'road':'arena';
  const translateKey=code=>keyBindings.translate(bindingSet(),code);
  const keyboardBindings=!boardDevice&&!mobileTerminal;
  let bindingsFromHelp=false;
  const keyBindingsDialog=new KeyBindingsDialog({bindings:keyBindings,
    touch:keyboardBindings&&touchCapable()?{get:()=>touchPreferred,set:on=>{touchPreferred=on;saveTouchPreference(on);syncTouchControls();}}:null,
    onOpen:()=>{inputController.clear();releaseMouse();},
    onClose:()=>{
      inputController.clear();if(disposed)return;
      if(bindingsFromHelp){bindingsFromHelp=false;showControlsHelp();}
      else if(mode==='ready')$('start-controls').focus({preventScroll:true});
    },
  });
  $('start-controls').hidden=$('controls-customize').hidden=!keyboardBindings;
  setErrorContext(()=>{
    const quality=view?.adaptiveAA?.quality;
    return {game:selectedGame,mode,gpu:describeGpu(view?.renderer),
      detail:[run?.playerVehicle,multiplayer?'multiplayer':'',vrMode.active?'vr':'',view?`cycles:${view.cycleRendererMode}`:'',mode==='loading'&&view?`shaders:${menuWarmup.stats.compiled}${menuWarmup.stats.stopped?` (${menuWarmup.stats.stopped})`:''}`:'',quality?`aa:${quality.samples}x${quality.ratio}`:'',mode==='loading'?`step:${loadingTimings.stage}`:''].filter(Boolean).join(' ')};
  });
  let arenaLoad=null,solarLoad=null,solarPlaySeconds=0;
  function loadSolarInBackground(){
    if(solarLoad||!SOLAR_SAILER.enabled)return solarLoad;
    solarLoad=loadingTimings.async('Solar sailer module + model',()=>import('../rendering/solar-sailer.js').then(async({loadSolarSailer,SolarSailer})=>({model:await loadSolarSailer(),SolarSailer}))).then(({model,SolarSailer})=>{
      if(disposed){disposeSceneResources(model.ship);return;}
      view.attachSolarSailer(model,SolarSailer);
    }).catch(error=>console.warn('Solar sailer unavailable:',error));
    return solarLoad;
  }
  function loadArenaInBackground(){
    sound.loadCycleSamples();
    if(arenaLoad||!run.cycleRace)return arenaLoad;
    session.arenaReady=!!view.arena;
    if(view.arena)return;
    arenaLoad=loadingTimings.async('Arena module + models / cycle setup',()=>import('../rendering/arena.js').then(({loadArena})=>loadArena(map,[view.world.floor]))).then(arena=>{
      if(disposed){arena?.userData.cycleRace.perimeterFloorShadows.dispose();arena?.userData.cycleRace.trailShadows.dispose();arena?.userData.cycleRace.wallShadows.dispose();arena?.userData.cycleRace.shadows.dispose();arena?.userData.arenaStyle.dispose();if(arena)disposeSceneResources(arena);return;}
      loadingTimings.sync('Attach arena / floor',()=>view.attachArena(arena));session.arenaReady=true;
      loadingTimings.checkpoint('Arena assets ready');loadingTimings.print();
    }).catch(error=>{if(!disposed)fail('Unable to load the cycle arena. Please reload to retry. '+error.message);});
    return arenaLoad;
  }
  let mouseWasLocked = false;
  let inspectWasPaused = false;
  const GUNNER_WHEEL = { threshold: 40, intervalMs: 180, resetMs: 250 };
  let zoomWheelDelta = 0,
    zoomWheelTime = -Infinity,
    zoomWheelStep = -Infinity;
  const keys = inputController.keys,
    frameTimes = [];
  const listen = inputController.listen.bind(inputController);

  function clearMouseAim() {
    inputController.mouseTarget = null;
    if (view) {
      view.cameraRig.mouseLook = null;
      view.mouseTarget = null;
    }
    run.mouseAim = null;
    run.gunnerYawMotion = run.gunnerPitchMotion = 0;
    run.turretHeading = run.yaw + run.turretYaw;
  }
  function releaseMouse() {
    if (document.pointerLockElement === $('game')) document.exitPointerLock();
  }
  function captureMouse() {
    try {
      $('game')
        .requestPointerLock()
        ?.catch(() => {});
    } catch {}
  }
  function setMode(next) {
    if (!['loading', 'ready', 'entering', 'running', 'paused', 'error'].includes(next))
      throw new Error(`Unknown application mode: ${next}`);
    mode = next;
    if(['ready','error'].includes(next)){document.body.classList.remove('cycle-intro','cycle-loading','home-access');$('tuning').hidden=true;}
    if (next !== 'running') {
      clearMouseAim();
      releaseMouse();
    }
    idleTime = 0;
    loop.resetAccumulator();
    inputController.clearKeys();
    inputController.mouseFire = false;
    inputController.fireQueued = false;
    if (next !== 'running') sound.silence();
    $('overlay').hidden = next === 'running';
    $('loading').hidden = next !== 'loading';
    if (!view?.cameraRig.freeCamera.active) $('free-camera-help').hidden = true;
    $('intro').hidden = !['ready', 'entering'].includes(next);
    $('paused').hidden = next !== 'paused';
    $('error').hidden = next !== 'error';
    $('hud').hidden = !['running', 'paused'].includes(next);
    $('pause').hidden = next !== 'running';
    $('footer').hidden = next !== 'ready';
    document.body.classList.toggle('playing', next === 'running');
    document.body.classList.toggle('terminal', ['ready', 'entering', 'error'].includes(next));
    document.body.classList.toggle('entering', next === 'entering');
    document.body.classList.toggle('paused', next === 'paused');
    if (next === 'running') document.body.classList.remove('detached');
    if (next === 'paused') $('paused').focus({ preventScroll: true });
  }

  const homeTransition=createHomeTransition();
  const mcpPanel=createMcpPanel({onClose:()=>{homeTransition.clear();$('start-mcp').focus();},onLaunch:async(game,overlay)=>{
    if(mobileBlocked(game))return;
    homeTransition.clear();selectGame(game);windowFocused=true;window.focus();
    await start(overlay);await homeTransition.finish();
  }});
  const canyonPanel=createCanyonPanel({onClose:()=>{homeTransition.clear();if(run.wreck?.reachedAt!=null)returnToProgramSelection();$('start-recognizer').focus();}});
  async function start(directOverlay=null) {
    if(homeTransition.active||mobileBlocked(selectedGame))return;
    if(mode==='ready'&&!endingStage&&selectedGame==='feedback'){feedback.send();return;}
    if(mode==='ready'&&!endingStage&&selectedGame==='movie'){window.open(MOVIE_LINK,'_blank','noopener');return;}
    if(mode==='ready'&&!endingStage&&selectedGame==='controls'){keyBindingsDialog.show(run.playerVehicle==='cycle'?'arena':'tank');return;}
    const homeSelection=mode==='ready'&&!endingStage;
    if(homeSelection){
      void sound.unlock().catch(e=>console.warn('Audio unavailable; continuing silently.',e.message));
      if(directOverlay)homeTransition.beginDirect(directOverlay);
      else {sound.terminalTone('access');
      await homeTransition.begin(document.querySelector('#game-menu [aria-pressed="true"]'),{waitForScene:selectedGame==='space'||cycleGame(),preparedScene:selectedGame==='space'||cycleGame(),coverUntilSceneReady:cycleGame(),keepCovered:['mcp','credits','bit','recognizer'].includes(selectedGame)});}
      if(disposed)return;
    }
    if(mode==='ready'&&selectedGame==='credits'){
      void sound.unlock().catch(e=>console.warn('Audio unavailable; continuing silently.',e.message));
      outroFade=0;startVictoryCredits();void homeTransition.finish();return;
    }
    if(mode==='ready'&&selectedGame==='mcp'){
      sound.silence();mcpPanel.open();void homeTransition.finish();
      return;
    }
    if(mode==='ready'&&selectedGame==='recognizer'){
      sound.silence();canyonPanel.open();void homeTransition.finish();
      return;
    }
    if(mode==='ready'&&selectedGame==='bit'){
      try{sessionStorage.setItem('tron-home-transition',document.querySelector('#home-transition').outerHTML);}catch{}
      window.location.assign(new URL('./bit/index.html',document.baseURI).href);
      return;
    }
    if (mode === 'entering') return;
    const fromTerminal = mode === 'ready',
      opening = fromTerminal && !(cycleGame() && run.cycleRace);
    // Request both context and media playback before yielding the Return gesture.
    let audioReady;
    try {
      audioReady = sound
        .unlock()
        .catch((e) => console.warn('Audio unavailable; continuing silently.', e.message));
    } catch (e) {
      console.warn('Audio unavailable; continuing silently.', e.message);
    }
    if (disposed || mode === 'error') return;
    // Remove the selected-label curtain after its scene-ready fade completes.
    if(homeSelection)void homeTransition.finish();
    // Queue UI feedback before the expensive simulation/model reset.
    if(fromTerminal&&!homeSelection)sound.terminalTone('access');
    tribute.reset();
    victoryPrinter.reset();endingStage=null;document.body.classList.remove('victory','victory-credits');hideDetachedChoices();
    const accessMessage=selectedGame==='space'?cluAccessMessage:openingMessage;
    $('terminal-text').textContent=accessMessage;
    $('terminal-text').parentElement.setAttribute('aria-label',accessMessage.replaceAll('\n','. '));
    outroFade = 0;
    controlsFirstKey = null;
    idleReminderArmed = false;
    deathElapsed = 0;
    $('death-fade').hidden = true;
    jev.resetScheduling();
    autoplay.reset();
    loadingTimings.checkpoint('Start requested');
    // Home already owns a fresh simulation; rebuilding it here consumes the fade.
    const freshHomeRun=homeSelection&&run.time===0&&!run.crushed&&!run.won;
    if(!freshHomeRun)run = loadingTimings.sync('New game simulation reset',()=>session.reset(browserRunSeed(location)));
    playTracker.reset();
    run.speed = config.maxSpeed;
    if(selectedGame==='multiplayer'){
      try{
        const [{MultiplayerClient}]=await Promise.all([import('../multiplayer/client.js'),loadArenaInBackground()]);
        // A solo player accepting the multiplayer offer arrives already connected.
        const prepared=multiplayerOffer.takePrepared();
        multiplayer?.close();multiplayer=prepared??new MultiplayerClient();if(!prepared)await multiplayer.connect();
        if(disposed){multiplayer.close();return;}
        multiplayer.apply(run);run.projectiles=[];run.transferActive=false;inputController.clear();
        view.reset();view.cameraRig.opening=null;view.cameraRig.cycleOpening=null;
      }catch(error){multiplayer?.close();multiplayer=null;homeTransition.clear();fail(error.message+' — RETURN HOME AND TRY AGAIN.');return;}
    }else if(selectedGame==='cycles'&&run.cycleRace)session.requestCycleEntry({entranceFormation:!testCycleStart,startOutside:testCycleStart&&CYCLE_TESTING.startOutsideArena,startWithBreach:testCycleStart&&CYCLE_TESTING.startWithBreach,hideMiddleOpponent:testCycleStart&&CYCLE_TESTING.hideMiddleOpponent});
    else startPursuit(run);
    if(selectedGame==='cycles'&&!testCycleStart&&run.cycleRace)run.cycleRace.aiMode='bounded';
    // Low power (the Board): a closed arena, as in multiplayer — crashes never crack the walls.
    if(lowPowerDevice()&&run.cycleRace){run.cycleRace.closedArena=true;run.cycleRace.breaches=[];}
    if(import.meta.env.DEV&&selectedGame==='cycles'&&new URLSearchParams(location.search).get('cycleAITrial')==='1'){
      const {applyCycleAITrial}=await import('./cycle-ai-trial.js');
      await applyCycleAITrial(run.cycleRace);
    }
    loadArenaInBackground();
    run.cruiseThrottle = true;
    session.previous = { ...run };
    if(!freshHomeRun)view.reset();
    // Begin at the quality this device settled at last time (src/rendering/quality-memory.js).
    view.quality?.begin(selectedGame==='space'?'tank':'cycles');
    sound.reset();
    if(opening)sound.prepareMusic();
    view.cameraRig.aerial = false;
    view.cameraRig.aerialZoom = 1;
    openingTime=0;openingTransition=false;accessHoldTime=0;
    document.body.classList.remove('access-transition','access-ready');
    accessPrinter.reset();
    if(opening&&!homeSelection)accessPrinter.start();
    view.cameraRig.opening = null;
    document.body.classList.toggle('cycle-intro',selectedGame==='cycles'&&!testCycleStart);
    document.body.classList.toggle('cycle-loading',selectedGame==='cycles');
    document.body.style.setProperty('--opening-fade', '1');
    setMode(opening ? 'entering' : 'running');
    if(homeSelection){
      if(opening){document.body.classList.add('home-access');accessHoldTime=accessHoldSeconds;beginCluGame();}
    }
    if(!opening&&!run.arenaWaiting)sound.startMusic();
    await audioReady;
  }
  function pause() {
    if (alanMessage.playing) return;
    if (mode === 'running' || mode === 'entering') {
      pausedFrom = mode;
      if(run.playerVehicle!=='cycle')stopTankTurbo(run);
      setMode('paused');
    }
  }
  async function resume() {
    if (mode !== 'paused' || exitConfirm.open) return;
    setMode(pausedFrom);
    const audioReady = sound.unlock().catch(() => {});
    sound.resumeMusic();
    await audioReady;
    if (!['running', 'entering'].includes(mode)) sound.silence();
  }
  function mute() {
    sound.muted = !sound.muted;
    $('sound').textContent = sound.muted ? 'SOUND OFF' : 'SOUND ON';
    $('sound').setAttribute('aria-label', sound.muted ? 'Unmute sound' : 'Mute sound');
  }
  function fail(message) {
    if(window.tronRecoverModuleFailure?.(message))return;
    reportError('failure',message);
    $('error-title').textContent=/MULTIPLAYER/i.test(message)?'MULTIPLAYER UNAVAILABLE':'PROGRAM UNAVAILABLE';
    $('error-message').textContent = /(?:importing a module script failed|(?:failed to fetch|error loading) dynamically imported module|loading chunk|module script|preload.*(?:css|module))/i.test(message)
      ? 'PROGRAM FILES COULD NOT LOAD. RELOAD TO CHECK FOR AN UPDATE.'
      : connectionFailure(message)?'THE DOWNLOAD WAS INTERRUPTED. CHECK YOUR CONNECTION AND RELOAD.':message;
    setMode('error');
    $('error-home').focus({preventScroll:true});
  }

  const disposeErrorChoices=setupErrorChoices($('error')),disposeDetachedChoices=setupErrorChoices($('detached-actions'));
  listen($('detached-retry'),'click',()=>tryCluAgain());
  listen($('detached-home'),'click',()=>{if(detachedChoicesVisible())returnToProgramSelection();});
  listen($('error-home'),'click',()=>view?.cameraRig&&!view.renderer.getContext().isContextLost()?returnToProgramSelection():location.assign('./'));

  const exitConfirm=window.createExitConfirm({
    muted:()=>sound.muted,
    onConfirm:()=>{setAutoplay(false);returnToProgramSelection();},
    onCancel:()=>{void resume();},
  });
  // Touch controls: always on phones/tablets (cycle) and the Board (Clu); on other touch
  // displays only when turned on in CONTROLS (src/app/touch-preference.js).
  let touchPreferred=keyboardBindings&&touchCapable()&&loadTouchPreference();
  let touchControls=null,tankTouchControls=null;
  const cycleTouchWanted=()=>mobileTerminal||touchPreferred,tankTouchWanted=()=>boardDevice||touchPreferred;
  function syncTouchControls(){
    if(cycleTouchWanted()&&!touchControls)touchControls=createCycleTouchControls();
    else if(!cycleTouchWanted()&&touchControls){touchControls.dispose();touchControls=null;}
    if(tankTouchWanted()&&!tankTouchControls)tankTouchControls=createTankTouchControls();
    else if(!tankTouchWanted()&&tankTouchControls){tankTouchControls.dispose();tankTouchControls=null;}
    inputController.touchKeys.clear();inputController.touchAxes={};
    // Tablets and touch laptops/desktops get the Board's button row, not the phone's edge zones.
    document.documentElement.classList.toggle('touch-buttons',touchButtons());
  }
  const touchButtons=()=>boardDevice||(mobileTerminal?largeTouchScreen():touchPreferred);
  const createCycleTouchControls=()=>new CycleTouchControls({
    onTurn:direction=>{idleTime=0;if(run.cycleSpectating)followCycle(direction);else if(!cycleSidestep.active)inputController.queueCycleTurn(direction,run.cycleRace?.pendingTurns.length??0);},
    onHeld:(turbo,brake)=>{for(const [key,held] of [['KeyW',turbo],['KeyS',brake]])held?inputController.touchKeys.add(key):inputController.touchKeys.delete(key);},
    onMenu:()=>{pause();$('paused').hidden=true;exitConfirm.show();},
    onHelp:()=>showControlsHelp(),
    onRestart:()=>{if(multiplayer){if(multiplayer.restart())inputController.clear();}else if(!(mode==='running'&&multiplayerOffer.request()))restartSoloMatch();},
  });
  const createTankTouchControls=()=>new TankTouchControls({
    onHeld:(held,forward)=>{idleTime=0;for(const key of ['KeyW','KeyS','KeyA','KeyD','Space'])held.has(key)?inputController.touchKeys.add(key):inputController.touchKeys.delete(key);if(forward)run.cruiseThrottle=false;},
    onTurbo:on=>{if(run.playerVehicle==='cycle')return;if(on)boostTank(run);else stopTankTurbo(run);},
    // Gunner view only while the crosshairs are held: P toggles it, so press P only on a change.
    onGunner:on=>{if(!!run.gunner!==on){window.dispatchEvent(canonicalKeyEvent('keydown','KeyP'));window.dispatchEvent(canonicalKeyEvent('keyup','KeyP'));}},
    onAim:(turret,aimPitch)=>{idleTime=0;inputController.touchAxes={turret,aimPitch};},
    onMenu:()=>{pause();$('paused').hidden=true;exitConfirm.show();},
    onHelp:()=>showControlsHelp(),
  });
  syncTouchControls();
  const gameChoices=[...document.querySelectorAll('#game-menu .game-choice')];
  function selectGame(game,{focus=false}={}){
    if(homeTransition.active||mobileBlocked(game))return;
    selectedGame=game;
    for(const button of gameChoices){
      const selected=button.dataset.game===game;
      button.setAttribute('aria-pressed',String(selected));
      if(selected&&focus)button.focus({preventScroll:true});
    }
  }
  for(const button of gameChoices){
    listen(button,'focus',()=>selectGame(button.dataset.game));
    listen(button,'pointerenter',event=>{if(event.pointerType==='mouse'&&mode==='ready'&&!endingStage&&!button.disabled)selectGame(button.dataset.game);});
    listen(button,'pointerdown',event=>{if(event.isPrimary&&event.button===0&&mode==='ready'&&!endingStage&&!button.disabled)selectGame(button.dataset.game);});
    listen(button,'click',()=>{if(!button.disabled&&mode==='ready'&&!endingStage){selectGame(button.dataset.game);void start();}});
  }
  selectGame(selectedGame);
  listen(window,'click',event=>{
    if(homeTransition.active){event.preventDefault();event.stopImmediatePropagation();return;}
    if(mode==='entering'&&!openingTransition){event.preventDefault();event.stopImmediatePropagation();beginCluGame();return;}
    if(!creditsVisible())return;
    event.preventDefault();event.stopImmediatePropagation();returnToProgramSelection();
  },true);
  listen($('pause'), 'click', pause);
  listen($('sound'), 'click', mute);
  let controlsHelpOpen=false,suppressHelpClickUntil=0;
  const dismissedHelpKeys=new Set();
  function showControlsHelp(){
    const cycle=run.playerVehicle==='cycle',road=cycle&&run.cycleRace.cycles[run.cycleRace.playerId].escaped;
    $('controls-help-text').textContent=controlsHelpText(controlsHelpGroups({cycle,road,multiplayer:selectedGame==='multiplayer',board:boardDevice,mobile:mobileTerminal,touch:touchPreferred,buttons:touchButtons(),bindings:keyBindings.effective}));
    pause();inputController.clear();releaseMouse();
    controlsHelpOpen=true;$('paused').hidden=true;$('controls-help').hidden=false;
  }
  function dismissControlsHelp(){
    controlsHelpOpen=false;$('controls-help').hidden=true;inputController.clear();void resume();
  }
  for(const type of ['pointerdown','click'])listen(window,type,event=>{
    if(type==='pointerdown'&&!controlsHelpOpen)suppressHelpClickUntil=0;
    if(type==='click'&&performance.now()<suppressHelpClickUntil){event.preventDefault();event.stopImmediatePropagation();return;}
    if(!controlsHelpOpen)return;
    // CHANGE KEYS: the help panel comes back, with the new keys, when CONTROLS closes.
    if(event.target.closest?.('#controls-customize')){
      if(type==='click'){controlsHelpOpen=false;$('controls-help').hidden=true;bindingsFromHelp=true;keyBindingsDialog.show(bindingSet());}
      return;
    }
    event.preventDefault();event.stopImmediatePropagation();
    if(type==='pointerdown')suppressHelpClickUntil=performance.now()+500;
    dismissControlsHelp();
  },true);
  // The Board and phones: back from another window, a tap on the background resumes,
  // as any key does. Buttons, touch controls and dialogs keep their own taps.
  const tapResumes=boardDevice||mobileTerminal;
  if(tapResumes)$('paused').textContent='TAP OR PRESS ANY KEY TO RESUME';
  let suppressResumeClickUntil=0;
  for(const type of ['pointerdown','click'])listen(window,type,event=>{
    if(type==='click'){if(performance.now()<suppressResumeClickUntil){event.preventDefault();event.stopImmediatePropagation();}return;}
    if(!tapResumes||mode!=='paused'||multiplayer||!event.isPrimary||controlsHelpOpen||exitConfirm.open||keyBindingsDialog.open||cycleTuning?.open||view?.cameraRig.freeCamera.active)return;
    if(event.target.closest?.('button,a,input,select,label,nav,dialog,[role=dialog]'))return;
    event.preventDefault();event.stopImmediatePropagation();
    suppressResumeClickUntil=performance.now()+500;
    // A tap means the page has focus, even if the browser sent no focus event on return.
    windowFocused=true;inputController.clear();void resume();
  },true);
  listen(window,'keyup',event=>dismissedHelpKeys.delete(event.code));
  listen($('game'),'contextmenu',event=>{if(['running','entering'].includes(mode))event.preventDefault();});
  listen(window, 'keydown', (event) => {
    if(keyBindingsDialog.open)return;
    if(guardGameKey(event,['running','entering'].includes(mode))){inputController.clearKeys();if(run.playerVehicle!=='cycle')stopTankTurbo(run);return;}
    if(homeTransition.active){event.preventDefault();return;}
    idleTime = 0;
    if(dismissedHelpKeys.has(event.code)){event.preventDefault();return;}
    if(controlsHelpOpen){
      event.preventDefault();event.stopImmediatePropagation();
      if(!event.repeat){dismissedHelpKeys.add(event.code);dismissControlsHelp();}
      return;
    }
    if(event.code==='KeyY'&&!event.ctrlKey&&!event.metaKey&&!event.altKey&&!exitConfirm.open&&!cycleTuning?.open&&(mode==='running'||mode==='entering'&&openingTransition)){
      event.preventDefault();if(!event.repeat)showControlsHelp();return;
    }
    // A key that does nothing in this game: remind the player where the controls are.
    if(mode==='running'&&!event.repeat&&!exitConfirm.open&&!cycleTuning?.open&&!view?.cameraRig.freeCamera.active&&!(event.target instanceof HTMLInputElement)&&!KeyTranslator.canonical(event)&&unwiredKey(event,bindingSet(),keyBindings))hud.showControlsHint(CONTROLS_HINT.seconds);
    if(event.code==='Escape'&&!$('tuning').hidden){event.preventDefault();$('tuning').hidden=true;return;}
    if(exitConfirm.open)return;
    if(event.code==='Escape'&&['running','entering','paused'].includes(mode)){
      event.preventDefault();
      if(!event.repeat){pause();if(cycleTuning?.open)cycleTuning.dialog.close();$('paused').hidden=true;exitConfirm.show();}
      return;
    }
    if(mode==='error'&&selectedGame==='multiplayer'&&event.code==='Escape'){event.preventDefault();returnToProgramSelection();return;}
    if (mode === 'loading') return;
    if(mode==='entering'&&!openingTransition){event.preventDefault();if(!event.repeat)beginCluGame();return;}
    if(creditsVisible()){
      event.preventDefault();
      if(!event.repeat){
        if(event.code==='Space')tribute.next();
        else if(['Escape','Enter','NumpadEnter'].includes(event.code))returnToProgramSelection();
      }
      return;
    }
    // Clu derezzed: Up/Down (W/S) move the cursor, Return/Space choose, Escape goes home.
    if(detachedChoicesVisible()){
      event.preventDefault();
      if(event.repeat)return;
      const choices=[$('detached-retry'),$('detached-home')],current=choices.find(b=>b.getAttribute('aria-pressed')==='true')??choices[0];
      if(['ArrowUp','ArrowDown','KeyW','KeyS'].includes(event.code))choices[1-choices.indexOf(current)].focus({preventScroll:true});
      else if(['Enter','NumpadEnter','Space'].includes(event.code))current.click();
      else if(event.code==='Escape')returnToProgramSelection();
      return;
    }
    if(mode==='ready'&&!endingStage&&!document.body.classList.contains('detached')&&['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Enter'].includes(event.code)){
      event.preventDefault();
      if(!event.repeat){
        if(event.code==='Enter')void start();
        else {
          const direction=['ArrowUp','ArrowLeft'].includes(event.code)?-1:1;
          const available=gameChoices.filter(button=>!button.disabled);
          const index=available.findIndex(button=>button.dataset.game===selectedGame);
          if(available.length)selectGame(available[(index+direction+available.length)%available.length].dataset.game,{focus:true});
        }
      }
      return;
    }
    if(event.code==='KeyR'&&event.shiftKey&&!event.ctrlKey&&!event.metaKey&&!event.altKey&&run.playerVehicle==='cycle'&&['running','entering','paused'].includes(mode)){
      event.preventDefault();if(!event.repeat){performanceWatch.note('shift-r');void cycleRendererControl.toggle();}return;
    }
    if(mode==='running'&&(run.arenaWaiting||view.cameraRig.cycleOpening!==null)&&event.code!=='Escape'){event.preventDefault();return;}
    if(mode==='running'&&multiplayerOffer.key(event))return;
    if(run.cycleSpectating&&['ArrowLeft','ArrowRight'].includes(event.code)){
      event.preventDefault();if(!event.repeat)followCycle(event.code==='ArrowLeft'?-1:1);return;
    }
    if(cycleTuning?.open)return;
    // Custom bindings: during play a physical key becomes the original key of the action
    // it is bound to (src/app/key-bindings.js). The free camera keeps the real keys.
    const play=['running','entering','paused'].includes(mode);
    const key=play?inputController.translator.down(event,view?.cameraRig.freeCamera.active?code=>code:translateKey):event.code;
    if(!multiplayer&&event.code==='Tab'&&cycleTuning&&run.playerVehicle==='cycle'&&['running','paused'].includes(mode)){
      event.preventDefault();if(!event.repeat)cycleTuning.show();return;
    }
    const restartKey=['Enter','NumpadEnter'].includes(key);
    // Skip the MCP's fall.
    if((restartKey||key==='Space')&&mode==='running'&&mcpFell(run)&&!view?.cameraRig.freeCamera.active){
      event.preventDefault();if(!event.repeat)deathElapsed=Math.max(deathElapsed,deathHoldSeconds);return;
    }
    if(multiplayer&&restartKey&&mode==='running'){
      event.preventDefault();if(!event.repeat&&multiplayer.restart())inputController.clear();return;
    }
    if(!multiplayer&&restartKey&&!event.repeat&&mode==='running'&&multiplayerOffer.request()){event.preventDefault();return;}
    if(!multiplayer&&restartKey&&!event.repeat&&run.playerVehicle==='cycle'&&restartSoloMatch()){
      event.preventDefault();
      if(mode==='paused')resume();return;
    }
    if (view?.cameraRig.freeCamera.active) {
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      event.preventDefault();
      if (event.code === 'Escape') { if (!event.repeat) toggleInspection(); }
      else if (event.code === 'Space') {
        if (!event.repeat) {
          if (mode === 'paused') resume(); else pause();
          $('overlay').hidden = true;
          $('free-camera-help').hidden = false;
        }
      }
      else if (event.code === 'Home' && view.arena) {
        const camera = view.camera;
        camera.position.copy(view.arena.position).add({ x: 700, y: 1000, z: 950 });
        camera.lookAt(view.arena.position);
        view.cameraRig.freeCamera.rotation.setFromQuaternion(camera.quaternion, 'YXZ');
      } else keys.add(event.code);
      return;
    }
    if(event.code==='KeyN'&&!event.ctrlKey&&!event.metaKey&&!event.altKey&&['running','entering','paused'].includes(mode)){
      event.preventDefault();
      if(!event.repeat)setJevEnabled(config.aiMode!=='jev');
      return;
    }
    // Temporary victory-preview shortcut; remove after end-screen review.
    if(event.code==='Digit8'&&event.shiftKey&&!event.ctrlKey&&!event.metaKey&&!event.altKey&&view&&mode!=='error'){
      event.preventDefault();
      if(!event.repeat&&endingStage!=='victory'){
        run.won=true;run.crushed=false;run.speed=0;
        showVictoryScreen();
      }
      return;
    }
    if (
      CLU_AUTOPLAY_ENABLED && event.code === 'KeyU' && run.playerVehicle!=='cycle' &&
      !event.repeat &&
      ['running', 'entering', 'paused'].includes(mode)
    ) {
      event.preventDefault();
      setAutoplay(event.shiftKey ? !(autoplay.enabled && autoplay.manualFire) : !autoplay.enabled, event.shiftKey);
      return;
    }
    if (
      event.code === 'KeyB' && event.shiftKey &&
      !event.metaKey &&
      !event.ctrlKey &&
      !event.altKey &&
      view &&
      ['running', 'entering', 'paused'].includes(mode)
    ) {
      event.preventDefault();
      if (!event.repeat) saveScreenshot(()=>{view.povCycles?.prepare();try{view.composer.render(0);}finally{view.povCycles?.restore();}}, $('game'), 'Space-Paranoids');
      return;
    }
    if (['running', 'entering'].includes(mode) && !event.repeat) noteControlKey();
    if (mode === 'ready') sound.unlock().catch(() => {});
    if (mode === 'paused') {
      event.preventDefault();
      if(multiplayer)return;
      if (!event.repeat) {
        resume();
        if (['KeyW','ArrowUp'].includes(key)) run.cruiseThrottle = false;
        if (
          ['running', 'entering'].includes(mode) &&
          [
            'KeyW',
            'KeyA',
            'KeyS',
            'KeyD',
            'ArrowUp',
            'ArrowDown',
            'ArrowLeft',
            'ArrowRight',
            'KeyI',
            'KeyJ',
            'KeyK',
            'KeyL',
            'KeyU',
            'KeyO',
          ].includes(key)
        )
          keys.add(key);
      }
      return;
    }
    if (event.target instanceof HTMLInputElement) return;
    if (!key) return;
    if(run.playerVehicle==='cycle'&&!view.cameraRig.freeCamera.active&&['running','entering'].includes(mode)){
      if(['KeyW','ArrowUp','KeyS','ArrowDown'].includes(key)){
        event.preventDefault();keys.add(key);
        if(!event.repeat){
          if(['KeyS','ArrowDown'].includes(key)&&run.cycleRace.cycles[run.cycleRace.playerId].escaped)inputController.cycleReverseQueued=Math.abs(run.cycleRace.cycles[run.cycleRace.playerId].roadSpeed)<.01;
        }
        return;
      }
      if(['KeyQ','KeyE'].includes(key)){event.preventDefault();keys.add(key);if(!event.repeat)beginSidestep(key);return;}
      if(['KeyA','ArrowLeft','KeyD','ArrowRight'].includes(key)){
        event.preventDefault();keys.add(key);if(!event.repeat&&!cycleSidestep.active)inputController.queueCycleTurn(['KeyA','ArrowLeft'].includes(key)?-1:1,run.cycleRace?.pendingTurns.length??0);return;
      }
      if(key==='KeyP'){event.preventDefault();const riderId=run.cycleSpectating?run.cycleFollowId:run.cycleRace?.playerId;if(!event.repeat&&riderId!=null&&run.cycleRace?.cycles.find(b=>b.id===riderId)?.alive){view.cameraRig.cycleFirstPerson=!view.cameraRig.cycleFirstPerson;view.cameraRig.aerial=false;}return;}
      if(['KeyU','KeyO'].includes(key)){event.preventDefault();keys.add(key);return;}
      if(['KeyF','KeyX','KeyT','Space'].includes(key)){event.preventDefault();return;}
    }
    if (
      !event.repeat &&
      ['KeyI', 'KeyJ', 'KeyK', 'KeyL'].includes(key) &&
      ['running', 'entering'].includes(mode)
    )
      clearMouseAim();
    if (['KeyW','ArrowUp'].includes(key) && !event.repeat && ['running', 'entering'].includes(mode)) {
      run.cruiseThrottle = false;
      if(event.shiftKey&&run.playerVehicle!=='cycle')boostTank(run);
    }
    if (!event.repeat && ['running', 'entering'].includes(mode) && key === 'KeyP') {
      view.cameraRig.beamCamera.cancel();
      if (mode === 'entering') finishOpening();
      run.gunner = !run.gunner;
      clearMouseAim();
      if (!run.gunner) releaseMouse();
      view.cameraRig.aerial = false;
      view.cameraRig.freshCamera = view.cameraRig.reducedMotion;
      return;
    }
    if (!event.repeat && ['running', 'entering'].includes(mode) && key === 'KeyO' && run.gunner) {
      run.gunnerZoom =
        run.gunnerZoom + 1 < GUNNER.fovs.length ? run.gunnerZoom + 1 : GUNNER.minZoom;
      return;
    }
    if (
      ['running', 'entering'].includes(mode) &&
      ['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(key)
    )
      event.preventDefault();
    if (key === 'Tab' && mode === 'running') {
      event.preventDefault();
      if (!event.repeat) showSurvey = !showSurvey;
      return;
    }
    if (event.repeat) return;
    const centerChord=run.playerVehicle!=='cycle'&&((key==='KeyJ'&&keys.has('KeyL'))||(key==='KeyL'&&keys.has('KeyJ')));
    if ((key === 'KeyF'||centerChord) && ['running', 'entering'].includes(mode)) {
      if(centerChord){event.preventDefault();keys.add(key);inputController.turretCenterChord=true;}
      clearMouseAim();
      run.gunnerLeveling = true;
      run.turretCentering = true;
      run.turretLocked = true;
      return;
    }
    if (key === 'KeyV' && ['running','entering'].includes(mode)) {
      if(event.repeat)return;
      if(mode==='entering')finishOpening();
      view.cameraRig.beamCamera.cancel();
      run.gunner = false;
      clearMouseAim();
      releaseMouse();
      view.cameraRig.aerial = !view.cameraRig.aerial;
      if(view.cameraRig.aerial&&view.cameraRig.aerialZoom<=AERIAL_ZOOM.minScale+1e-6)view.cameraRig.aerialZoom=1;
      view.cameraRig.freshCamera = view.cameraRig.reducedMotion;
      return;
    }
    if (key === 'Enter' && mode === 'ready') {
      event.preventDefault();
      if(event.repeat)return;
      if(endingStage==='victory'){startVictoryCredits();return;}
      terminal.done ? start() : terminal.finish();
      return;
    }
    if (mode === 'entering' && key === 'Enter') {
      event.preventDefault();
      finishOpening();
      return;
    }
    if (key === 'Escape') {
      ['running', 'entering'].includes(mode) ? pause() : resume();
      return;
    }
    if(['ShiftLeft','ShiftRight'].includes(key)&&run.playerVehicle!=='cycle'&&['running','entering'].includes(mode)){
      event.preventDefault();keys.add(key);boostTank(run);return;
    }
    if (event.code === 'KeyT' && event.shiftKey && developmentTuningEnabled) {
      event.preventDefault();
      if(!event.repeat)$('tuning').hidden = !$('tuning').hidden;
      return;
    }
    if (key === 'KeyT') {if(mode==='running'&&run.playerVehicle!=='cycle')keys.add(key);return;}
    if (['running', 'entering'].includes(mode)) {
      if (key === 'Space') inputController.fireQueued = true;
      if (key === 'KeyE') inputController.leaveQueued = true;
      if (['Enter','NumpadEnter'].includes(key)) inputController.takeQueued = true;
      if (['KeyS', 'ArrowDown'].includes(key)) run.cruiseThrottle = false;
      keys.add(key);
    }
  });
  function followCycle(direction=1) {
    const survivors=run.cycleRace.cycles.filter(b=>b.alive);
    const index=survivors.findIndex(b=>b.id===run.cycleFollowId);
    run.cycleFollowId=survivors.length?survivors[(index<0?(direction<0?survivors.length-1:0):(index+direction+survivors.length)%survivors.length)].id:null;
    if(view.cameraRig.freeCamera.active)view.cameraRig.freeCamera.exit();
    inputController.clear();
  }
  function syncCycleSpectator() {
    if(run.playerVehicle!=='cycle')return;
    if(multiplayer){if(run.cycleSpectating&&run.cycleFollowId!=null&&!run.cycleRace.cycles[run.cycleFollowId]?.alive)followCycle();return;}
    const dead=!run.cycleRace.cycles[run.cycleRace.playerId].alive;
    if(run.cycleSpectating&&(!dead||run.won||run.crushed)){
      if(view.cameraRig.freeCamera.active)view.cameraRig.freeCamera.exit();
      run.cycleSpectating=false;run.cycleFollowId=null;run.inspection=false;inputController.clear();
    }else if(dead&&!run.won&&!run.crushed&&!run.cycleSpectating){
      run.cycleSpectating=true;run.inspection=false;inspectWasPaused=false;
      inputController.clear();releaseMouse();clearMouseAim();run.cycleFollowId=null;
      if(view.cameraRig.freeCamera.active)view.cameraRig.freeCamera.exit();
    }
    if(run.cycleSpectating){
      if(run.cycleFollowId!=null&&!run.cycleRace.cycles.some(b=>b.alive&&b.id===run.cycleFollowId)&&view.cameraRig.cycleDeathHold?.id===run.cycleFollowId&&view.cameraRig.cycleDeathHold.elapsed>=CYCLE_DEATH_HOLD_SECONDS)followCycle();
      $('free-camera-help').hidden=true;
    }
  }
  function toggleInspection() {
    const camera = view.cameraRig.freeCamera;
    if (camera.active) {
      camera.exit();
      run.inspection = false;
      inputController.clearKeys();
      $('free-camera-help').hidden = true;
      if (inspectWasPaused) setMode('paused');
      else if (mode === 'paused') resume();
    } else {
      inspectWasPaused = mode === 'paused';
      if(!run.cycleSpectating)pause();
      camera.enter({spectator:!!run.cycleSpectating});
      run.inspection = !run.cycleSpectating;
      deathElapsed = 0;
      sound.fadeMusic(0);
      $('overlay').hidden = true;
      $('free-camera-help').hidden = false;
      if(!run.cycleSpectating)$('free-camera-help').textContent='FREE CAMERA · WASD move · Q/E down/up · drag / arrows look · Shift fast · Home arena · Space run/pause · Esc return';
    }
  }
  function setJevEnabled(enabled) {
    config.aiMode=enabled?'jev':'local';
    session.configure('vehicle',{aiMode:config.aiMode});
    jev.resetScheduling();
    if(!enabled&&autoplay.enabled)setAutoplay(false);
    if(import.meta.env.DEV)$('enemy-ai').value=config.aiMode;
    saveAiPreference(config);
  }
  function setAutoplay(enabled, manualFire = false) {
    enabled=enabled&&CLU_AUTOPLAY_ENABLED;
    if(enabled&&config.aiMode!=='jev')setJevEnabled(true);
    autoplay.setEnabled(enabled, {manualFire});
    jev.resetScheduling();
    run.cruiseThrottle = false;
    inputController.clearKeys();
    inputController.mouseFire = false;
    inputController.fireQueued = false;
    clearMouseAim();
    if (enabled) {
      run.gunner = false;
      run.turretLocked = false;
      run.turretCentering = false;
      releaseMouse();
    }
  }
  listen($('autoplay-toggle'), 'click', () => setAutoplay(!autoplay.enabled));
  listen(window, 'keyup', (e) => {
    idleTime = 0;
    // Release what the key's press was translated to (custom bindings).
    const code=inputController.translator.up(e,view?.cameraRig.freeCamera.active?key=>key:translateKey);
    if(!code)return;
    inputController.release(code);
    if(run.playerVehicle!=='cycle'&&['ShiftLeft','ShiftRight'].includes(code)&&!keys.has('ShiftLeft')&&!keys.has('ShiftRight'))stopTankTurbo(run);
    if(run.playerVehicle!=='cycle'&&['KeyW','ArrowUp'].includes(code)&&!keys.has('KeyW')&&!keys.has('ArrowUp'))stopTankTurbo(run);
  });
  listen($('game'), 'pointerdown', (e) => {
    idleTime = 0;
    if (view?.cameraRig.freeCamera.active) return;
    if (run.gunner && !GUNNER.mouseEnabled) return;
    if ((mode === 'running'||mode==='entering'&&openingTransition) && e.button === 0) {
      if (run.gunner && document.pointerLockElement !== $('game')) {
        captureMouse();
        return;
      }
      inputController.mouseFire = true;
      inputController.fireQueued = true;
    }
  });
  listen(document, 'mousemove', (event) => {
    if(cycleTuning?.open)return;
    if (view?.cameraRig.freeCamera.active) {
      if (event.buttons === 1) view.cameraRig.freeCamera.look(event.movementX, event.movementY);
      return;
    }
    if (
      !GUNNER.mouseEnabled ||
      mode !== 'running' ||
      !run.gunner ||
      run.crushed ||
      document.pointerLockElement !== $('game')
    )
      return;
    if (!event.movementX && !event.movementY) return;
    view.cameraRig.moveMouseAim(event.movementX, event.movementY, run);
    idleTime = 0;
  });
  listen(document, 'pointerlockchange', () => {
    const locked = document.pointerLockElement === $('game');
    if (mouseWasLocked && !locked) {
      clearMouseAim();
      inputController.mouseFire = false;
      inputController.fireQueued = false;
      if (!autoplay.enabled && run.gunner && !run.crushed && mode === 'running') pause();
    }
    mouseWasLocked = locked;
  });
  listen(
    $('game'),
    'wheel',
    (event) => {
      if (view?.cameraRig.freeCamera.active) { event.preventDefault(); return; }
      if (run.gunner && !GUNNER.mouseEnabled) {
        event.preventDefault();
        return;
      }
      if (!(view?.cameraRig.aerial || run.gunner) || !['running', 'paused'].includes(mode) || event.ctrlKey)
        return;
      event.preventDefault();
      idleTime = 0;
      const pixels =
        event.deltaY * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? innerHeight : 1);
      if (run.gunner) {
        const now = performance.now();
        if (
          now - zoomWheelTime > GUNNER_WHEEL.resetMs ||
          Math.sign(pixels) !== Math.sign(zoomWheelDelta)
        )
          zoomWheelDelta = 0;
        zoomWheelTime = now;
        zoomWheelDelta += pixels;
        if (
          Math.abs(zoomWheelDelta) >= GUNNER_WHEEL.threshold &&
          now - zoomWheelStep >= GUNNER_WHEEL.intervalMs
        ) {
          run.gunnerZoom = Math.max(
            GUNNER.minZoom,
            Math.min(GUNNER.fovs.length - 1, run.gunnerZoom - Math.sign(zoomWheelDelta)),
          );
          zoomWheelDelta = 0;
          zoomWheelStep = now;
        }
        return;
      }
      view.cameraRig.aerialZoom = Math.max(
        AERIAL_ZOOM.minScale,
        Math.min(
          AERIAL_ZOOM.maxScale,
          view.cameraRig.aerialZoom * Math.exp(Math.max(-600, Math.min(600, pixels)) * AERIAL_ZOOM.wheelExponentPerPixel),
        ),
      );
    },
    { passive: false },
  );
  listen(window, 'pointerup', () => {
    inputController.mouseFire = false;
  });
  listen(window, 'blur', () => {
    windowFocused = false;
    if(run.playerVehicle!=='cycle')stopTankTurbo(run);
    inputController.clearKeys();
    inputController.mouseFire = false;
    inputController.fireQueued = false;
    clearMouseAim();
    if (!autoplay.enabled&&!multiplayer&&!vrMode.active) pause();
  });
  listen(window, 'focus', () => {
    windowFocused = true;
  });
  listen(document, 'visibilitychange', () => {
    if (document.hidden) {
      if(run.playerVehicle!=='cycle')stopTankTurbo(run);
      inputController.clearKeys();
      inputController.mouseFire = false;
      inputController.fireQueued = false;
      clearMouseAim();
      if (!autoplay.enabled&&!multiplayer&&!vrMode.active) pause();
    }
    if (view && !disposed) {
      loop.reschedule();
    }
  });
  listen(window, 'resize', () => view?.resize());
  const graphicsRestore=createGraphicsRestore({canvas:$('game'),listen,getView:()=>view,stopped:()=>disposed||mode==='error',fail,
    getGame:()=>selectedGame,beforeReload:()=>multiplayer?.close(),reschedule:()=>loop.reschedule(),
    onLost:()=>{
      reportError('context-lost','WebGL context lost');
      // Phones also drop the context of a hidden page; that is no crash.
      if(mode==='loading'&&!document.hidden)rememberLoadCrash();
      menuWarmup.graphicsLost();
      if(cycleRendererControl.noteContextLost())console.warn('Graphics context lost while POV-Ray cycles were active; switched to the normal cycle renderer.');
    }});

  const hud = new HudPresenter(map, systemWarnings);

  // Arena presence and the solo player's multiplayer offer (src/app/multiplayer-offer.js).
  const multiplayerOffer=createMultiplayerOffer({$,listen,sound,homeTransition,start,selectGame,restartSolo:restartSoloMatch,
    state:{get multiplayer(){return multiplayer;},get game(){return selectedGame;},get mode(){return mode;},get run(){return run;},get disposed(){return disposed;},get ending(){return endingStage;}}});
  /** Restarts a solo light-cycle match, if one can restart now. */
  function restartSoloMatch(){
    if(!session.restartCycleMatch())return false;
    inputController.clear();view.cameraRig.reset();view.cameraRig.aerial=false;return true;
  }

  function showVictoryScreen(){
    endingStage='victory';tribute.reset();outroFade=0;
    view.cameraRig.opening=null;
    document.body.style.setProperty('--opening-fade','1');
    document.body.classList.remove('detached','victory-credits');
    document.body.classList.add('victory');
    setMode('ready');sound.reset();jev.resetScheduling();
    $('terminal-text').parentElement.setAttribute('aria-label',victoryText.trimEnd());
    victoryPrinter.start();$('death-fade').hidden=true;
  }

  function creditsVisible(){
    return mode==='ready'&&endingStage==='credits';
  }
  function returnToProgramSelection(){
    alanMessage.stop();
    multiplayer?.close();multiplayer=null;
    sound.reset();tribute.reset();victoryPrinter.reset();accessPrinter.reset();
    jev.resetScheduling();autoplay.reset();inputController.clear();releaseMouse();
    run=session.reset(browserRunSeed(location));view.reset();view.cameraRig.opening=null;
    document.body.classList.remove('detached','victory','victory-credits');hideDetachedChoices();endingStage=null;
    $('terminal-text').textContent=openingMessage;
    $('terminal-text').parentElement.setAttribute('aria-label',openingMessage.replaceAll('\n','. '));
    deathElapsed=0;outroFade=0;openingTransition=false;openingTime=0;accessHoldTime=0;
    document.body.classList.remove('access-transition','access-ready');
    $('death-fade').hidden=true;
    selectGame(selectedGame);setMode('ready');
  }

  function startVictoryCredits(){
    endingStage='credits';victoryPrinter.reset();
    document.body.classList.remove('victory');document.body.classList.add('detached','victory-credits');
    $('terminal-text').textContent='';$('terminal-text').parentElement.setAttribute('aria-label','');
    sound.startMusic('terminal');tribute.start(view.cameraRig.reducedMotion);
  }

  function updateDeathTerminal(dt) {
    const fade = $('death-fade');
    if (view.cameraRig.freeCamera.active) { deathElapsed = 0; fade.hidden = true; return; }
    if(mode==='ready'&&endingStage==='victory'){victoryPrinter.update();return;}
    if(mode==='ready'&&endingStage==='detached')return;
    if (mode === 'ready' && endingStage==='credits') {
      const music = sound.musicDirector.music;
      const signOffReady =
        sound.musicDirector.musicMode === 'terminal' &&
        (music?.ended ||
          (Number.isFinite(music?.duration) && music.currentTime >= music.duration - 5) ||
          !!sound.musicDirector.musicError);
      if (tribute.update(dt, signOffReady)) sound.endOfLine();
      tribute.preview.update(tribute,dt);
      if (!tribute.active && tribute.phase === 'signoff') {
        outroFade += dt;
        fade.hidden = false;
        fade.style.opacity = String(Math.min(1, outroFade / 5));
        if (outroFade >= 5) {
          returnToProgramSelection();
          $('terminal-text').parentElement.animate([{ opacity: 0 }, { opacity: 1 }], {
            duration: 500,
          });
        }
      }
      return;
    }
    if (!run.crushed&&!run.won) {
      deathElapsed = 0;
      document.body.classList.remove('mcp-fall');
      fade.hidden = true;
      return;
    }
    if (!['running', 'entering'].includes(mode)) return;
    if(deathElapsed===0){
      const fell=mcpFell(run);
      deathHoldSeconds=fell?MCP_ENDING.seconds:livingCluKiller(run)?CLU_DEATH_CAMERA.holdSeconds:DEATH_TERMINAL.holdSeconds;
      if(fell)sound.effect('mcpFall',{x:run.mcpShield.x,s:run.mcpShield.s,from:MCP_ENDING.soundFrom});
      document.body.classList.toggle('mcp-fall',fell);
    }
    deathElapsed += dt;
    sound.fadeMusic(deathElapsed / (deathHoldSeconds + DEATH_TERMINAL.fadeSeconds));
    const amount = Math.max(
      0,
      Math.min(1, (deathElapsed - deathHoldSeconds) / DEATH_TERMINAL.fadeSeconds),
    );
    fade.hidden = amount === 0;
    fade.style.opacity = String(amount);
    if (amount < 1) return;
    view.cameraRig.opening = null;
    document.body.style.setProperty('--opening-fade', '1');
    if(run.won){
      showVictoryScreen();return;
    }
    // Clu derezzed: the message, then TRY AGAIN / RETURN TO PROGRAMS. No credits.
    $('terminal-text').textContent = DEATH_TERMINAL.message;
    const copy = $('terminal-text').parentElement;
    copy.setAttribute('aria-label', DEATH_TERMINAL.message.replace('\n', '. '));
    endingStage='detached';
    document.body.classList.add('clu-detached');
    setMode('ready');
    sound.startMusic('terminal');
    fade.hidden = true;
    const actions=$('detached-actions');actions.hidden=false;
    $('detached-retry').focus({preventScroll:true});
    for(const element of [copy,actions])element.animate([{ opacity: 0 }, { opacity: 1 }], {
      duration: view.cameraRig.reducedMotion ? 0 : 500,
    });
  }
  // Alan-1's message at the I/O tower (src/simulation/io-tower.js); the game waits meanwhile.
  const alanMessage=createAlanMessage({muted:()=>sound.muted,picture:()=>!vrMode.active,ended:()=>{inputController.clear();loop.resetAccumulator();if(mode==='running')sound.resumeMusic();}});
  function playAlanMessage(){
    const maze=map.MAZE_INSTANCES.find(m=>m.ioTower);if(!maze||!run.wreck)return;
    inputController.clear();sound.silence();alanMessage.start(map.toLocal(run.wreck,maze));
  }
  // A story game (src/game/story.js): at a stage's end, on to the next one.
  let passageTime=0;
  // The canyons' game is made ready behind this one as Clu comes near, and takes over where he is in it.
  function warmCanyon(){
    const way=mode==='running'&&run.wreck?.flownAt!=null&&!multiplayer&&!mobileBlocked('recognizer')?wayToCanyon(run):null;
    if(way&&way.meters<CANYON_MOUTH.warmMeters)canyonPanel.prepare(CANYON_MOUTH.seed);
    else if(mode==='ready'||run.crushed||way&&way.meters>CANYON_MOUTH.warmMeters*1.3)canyonPanel.forget();
  }
  function enterCanyon(){
    const e=pilotedRecognizer(run);canyonPanel.prepare(CANYON_MOUTH.seed);if(!e||!canyonPanel.ready)return;
    const state={...toCanyonGame(mouthOf(map),e,e.y-CRUSH.soleHeight),health:e.health/3,view:(view.cameraRig.pilotYaw??e.yaw)-mouthOf(map).angle,held:[...keys]};
    sound.silence();inputController.clear();releaseMouse();
    pause();$('paused').hidden=true;canyonPanel.arrive(state);   // last: it takes the keyboard
  }
  function updateStory(dt){
    const next=!multiplayer&&!endingStage&&mode==='running'?passage(run,!!map.spec.story):null;
    warmCanyon();
    if(!next||mobileBlocked(STORY.games[next.to])){passageTime=0;return;}
    if(next.to==='canyons'){enterCanyon();return;}
    passageTime+=dt;
    const fade=$('death-fade'),amount=Math.max(0,Math.min(1,1-(next.seconds-passageTime)/STORY.fadeSeconds));
    fade.hidden=amount===0;fade.style.opacity=String(amount);sound.fadeMusic(amount);
    if(passageTime<next.seconds)return;
    passageTime=0;selectGame(STORY.games[next.to]);inputController.clear();releaseMouse();
    // As after TRY AGAIN: the terminal, then the new game.
    endingStage='passage';setMode('ready');sound.reset();fade.hidden=true;void start();
  }
  function detachedChoicesVisible(){return mode==='ready'&&endingStage==='detached';}
  function hideDetachedChoices(){document.body.classList.remove('clu-detached');$('detached-actions').hidden=true;}
  function tryCluAgain(){if(detachedChoicesVisible())void start();}

  function beginCluGame(){
    if(mode!=='entering'||accessPrinter.active||openingTransition||accessHoldTime<accessHoldSeconds)return;
    inputController.clear();
    run.speed=config.maxSpeed;run.cruiseThrottle=true;
    sound.unlock().catch(e=>console.warn('Audio unavailable; continuing silently.',e.message));
    sound.startMusic();
    document.body.classList.remove('access-ready');
    if(view.cameraRig.reducedMotion)finishOpening();
    else {openingTransition=true;openingTime=0;view.cameraRig.opening=0;document.body.classList.add('access-transition');}
  }
  function finishOpening() {
    const held = [...keys],
      firing = inputController.mouseFire,
      queued = inputController.fireQueued;
    view.cameraRig.opening = null;
    accessPrinter.reset();openingTransition=false;
    document.body.classList.remove('access-transition','access-ready');
    document.body.classList.remove('home-access');
    setMode('running');
    for (const key of held) keys.add(key);
    inputController.mouseFire = firing;
    inputController.fireQueued = queued;
  }

  function frame(dt, background) {
    if (disposed||mcpPanel.active||canyonPanel.active) return;
    multiplayerOffer.update();
    const controllerPlaying=mode==='running'&&!controlsHelpOpen&&!exitConfirm.open&&!cycleTuning?.open&&!view.cameraRig.freeCamera.active;
    // In VR the page may lose focus; the headset's controllers arrive as one more gamepad.
    const controller=gamepadController.poll(vrMode.gamepads({cycle:run.playerVehicle==='cycle'}),{active:vrMode.active||windowFocused&&!document.hidden,cycle:run.playerVehicle==='cycle',playing:controllerPlaying,padBindings:keyBindings.padTable(bindingSet())});
    inputController.gamepadKeys=controllerPlaying?controller.held:new Set();
    inputController.gamepadAxes=controllerPlaying?controller.axes:{};
    if(controller.active)idleTime=0;
    for(const code of controller.pressed){
      if(controllerPlaying&&code.startsWith('Arrow')&&!run.cycleSpectating&&!(multiplayerOffer.visible()&&['ArrowUp','ArrowDown'].includes(code))){
        if(run.arenaWaiting||view.cameraRig.cycleOpening!==null)continue;
        if(run.playerVehicle==='cycle'&&['ArrowLeft','ArrowRight'].includes(code)&&!cycleSidestep.active)inputController.queueCycleTurn(code==='ArrowLeft'?-1:1,run.cycleRace?.pendingTurns.length??0);
        if(code==='ArrowUp')run.cruiseThrottle=false;
      }else {window.dispatchEvent(canonicalKeyEvent('keydown',code));window.dispatchEvent(canonicalKeyEvent('keyup',code));}
    }
    if(controllerPlaying&&run.playerVehicle==='cycle'){
      const player=run.cycleRace?.cycles[run.cycleRace.playerId];
      if(player?.escaped&&controller.held.has('KeyS')&&!gamepadRoadBrakeHeld&&Math.abs(player.roadSpeed)<.01)inputController.cycleReverseQueued=true;
    }
    gamepadRoadBrakeHeld=controller.held.has('KeyS');
    // Sidestep: LB/RB start one like Q/E; releasing whichever started it turns back.
    if(controllerPlaying&&run.playerVehicle==='cycle')for(const k of ['KeyQ','KeyE'])if(controller.held.has(k)&&!gamepadSidestepHeld.has(k))beginSidestep(k);
    gamepadSidestepHeld=new Set(['KeyQ','KeyE'].filter(k=>controllerPlaying&&controller.held.has(k)));
    if(mode==='running'){
      const back=cycleSidestep.update(new Set([...keys,...inputController.gamepadKeys]),sidestepContext());
      if(back)inputController.queueCycleTurn(back,run.cycleRace?.pendingTurns.length??0,true);
    }
    view.cameraRig.cycleHeadingLock=cycleSidestep.lockYaw;
    if(controllerPlaying&&run.playerVehicle!=='cycle'){
      if(controller.axes.throttle)run.cruiseThrottle=false;
      if(controller.held.has('ShiftLeft'))boostTank(run);
      else if(gamepadTankTurboHeld&&!keys.has('ShiftLeft')&&!keys.has('ShiftRight'))stopTankTurbo(run);
      if(controller.axes.turret||controller.axes.aimPitch)clearMouseAim();
    }
    bitTalk.update((keys.has('KeyT')||inputController.gamepadKeys.has('KeyT'))&&run.playerVehicle!=='cycle',mode==='running'&&!exitConfirm.open);
    gamepadTankTurboHeld=controllerPlaying&&run.playerVehicle!=='cycle'&&controller.held.has('ShiftLeft');
    cycleRendererControl.update();
    performanceWatch.update();
    menuWarmup.update(controller.active);
    // Optional scenery: all game modes can load it after active play begins.
    // Use local play time, not MP server age, so joining cannot stall the opening.
    if(mode==='running'&&!solarLoad){
      solarPlaySeconds+=dt;
      if(solarPlaySeconds>=SOLAR_SAILER.backgroundLoadSeconds)loadSolarInBackground();
    }
    if (run.crushed && run.mouseAim) clearMouseAim();
    if (!autoplay.enabled && !multiplayer && !vrMode.active && (document.hidden || !windowFocused)) pause();
    if (mode === 'running') idleTime = keys.size || controller.active || inputController.mouseFire ? 0 : idleTime + dt;
    if (mode === 'entering') {
      if(openingTransition){
        openingTime+=dt;
        view.cameraRig.opening=Math.min(1,openingTime/openingDuration);
        document.body.style.setProperty('--opening-fade',String(Math.max(0,1-openingTime/terminalFadeSeconds)));
        if(openingTime>=openingDuration||view.cameraRig.reducedMotion)finishOpening();
      }else if(accessPrinter.active)accessPrinter.update();
      else {accessHoldTime+=dt;beginCluGame();}
    }

    if((mode==='running'||mode==='entering'&&openingTransition)&&!run.gunner&&view.cameraRig.cycleOpening===null&&!view.cameraRig.freeCamera.active&&(run.playerVehicle==='cycle'||view.cameraRig.aerial)){
      // I raises the camera and takes it farther, K brings it closer. The right stick up/down does so for the cycle's (proportional to deflection).
      const direction=(Number(keys.has('KeyI'))-Number(keys.has('KeyK')))||(run.playerVehicle==='cycle'?inputController.gamepadAxes.aimPitch||0:0);
      const rig=view.cameraRig,field=rig.aerial?'aerialZoom':'followZoom',limits=rig.aerial?AERIAL_ZOOM:FOLLOW_ZOOM;
      rig[field]=Math.max(limits.minScale,Math.min(limits.maxScale,rig[field]*Math.exp(direction*dt*limits.keyboardExponentPerSecond)));
    }
    view.cameraRig.cycleGlanceInput = mode === 'running' && !view.cameraRig.freeCamera.active
      ? (Number(keys.has('KeyL')) - Number(keys.has('KeyJ'))) || CYCLE_HALF_GLANCE_FRACTION*(Number(keys.has('KeyO')) - Number(keys.has('KeyU'))) || controller.axes.turret || 0 : 0;
    if(mode==='running'&&view.cameraRig.cycleOpening!==null&&(!sound.context||sound.cycleSamplesReady)){
      view.cameraRig.cycleOpening+=dt/CYCLE_OPENING.durationSeconds;
      if(view.cameraRig.cycleOpening>=1+CYCLE_OPENING.formationSeconds/CYCLE_OPENING.durationSeconds){
        run.cycleRace.remaining=0;
      }
      if(view.cameraRig.cycleOpening>=1+(CYCLE_OPENING.formationSeconds+CYCLE_OPENING.launchHoldSeconds)/CYCLE_OPENING.durationSeconds){
        view.cameraRig.finishCycleOpening();
        inputController.clear();
        document.body.classList.remove('cycle-intro');
      }
    }
    if(multiplayer){
      const command=mode==='running'&&windowFocused&&!document.hidden&&!run.cycleSpectating?inputController.command(run,{mouseLook:false,mouseTarget:null}):{};
      // A turn too soon after the last one stays queued for a later frame (client.js).
      const sent=multiplayer.input(command);inputController.consume({keepTurn:sent===false});session.previous={...run};multiplayer.apply(run);
      // The server does not simulate Recognizers; keep the arena guard flying locally (visual only).
      if(mode==='running')updateCycleArenaPatrol(run,Math.min(dt,MULTIPLAYER_PATROL_MAX_STEP_SECONDS));
    }
    if (!multiplayer&&(mode === 'running'||mode==='entering'&&openingTransition)) {
      if (frameTimes.length >= 3600) frameTimes.shift();
      if (dt > 0) frameTimes.push(dt * 1000);
      loop.advance(
        dt,
        background,
        () => !run.won && !alanMessage.playing && (view.cameraRig.cycleOpening===null||!sound.context||sound.cycleSamplesReady) && (mode === 'running' || mode === 'entering'),
        (fixedStep) => {
          let command = inputController.command(run, {
            mouseLook: view.cameraRig.mouseLook,
            mouseTarget: view.mouseTarget,
          });
          if (view.cameraRig.freeCamera.active) command = { ...command, cycleTurbo: false, cycleSlow: false, cycleRoad: {}, throttle: 0, steer: 0, fire: false, firePressed: false, mouseTarget: null, turret: 0, aimPitch: 0 };
          if (autoplay.enabled)
            command = mergeAutoplayInput(autoplay.input(run), command, view.cameraRig.freeCamera.active ? new Set() : keys, run);
          const events = session.advance(command, fixedStep, {holdCycleRace:view.cameraRig.cycleOpening!==null&&view.cameraRig.cycleOpening<1+CYCLE_OPENING.formationSeconds/CYCLE_OPENING.durationSeconds});
          inputController.consume();
          for (const event of events) {
            if(event.type==='cycleArrival'){loadingTimings.checkpoint('Player entered cycle arena');loadingTimings.print();}
            if(event.type==='cycleArrival'||event.type==='cycleRetry'){
              setAutoplay(false);inputController.clear();releaseMouse();clearMouseAim();view.cameraRig.reset();view.cameraRig.aerial=false;
              document.body.classList.remove('cycle-loading');
              if(event.type==='cycleArrival'&&document.body.classList.contains('cycle-intro')&&!view.cameraRig.reducedMotion){
                view.cameraRig.cycleOpening=CYCLE_OPENING.startSeconds/CYCLE_OPENING.durationSeconds;
                // Advance the patrol through the skipped opening with bounded steps.
                for(let remaining=CYCLE_OPENING.startSeconds;remaining>0;remaining-=fixedStep)
                  session.advance({},Math.min(fixedStep,remaining),{holdCycleRace:true});
              }
              else document.body.classList.remove('cycle-intro');
            }
            if(event.type==='alanMessage')playAlanMessage();
            view.event(event);
            sound.effect(event.type, event);
          }
        },
        simulationStepSeconds(run),
      );
    }
    if(run.ioTower&&mode==='running'&&run.playerVehicle!=='cycle')alanMessage.prepare();
    alanMessage.update(dt,!vrMode.active&&(document.hidden||!windowFocused));
    playTracker.update({mode,game:selectedGame,run});
    jev.update(run, !multiplayer && !run.arenaWaiting && !run.won && !alanMessage.playing && mode === 'running', autoplay);
    if (!autoplay.enabled && !multiplayer && !vrMode.active && (document.hidden || !windowFocused)) pause();
    if (view && mode !== 'error') {syncCycleSpectator();updateDeathTerminal(dt);updateStory(dt);}
    if (view && mode !== 'error') {
      view.cameraRig.freeCamera.update(dt, keys);
      // The terminal covers the scene: no drawing on ending screens, nor (low power) on the menu outside its transition.
      const sceneHidden=mode==='ready'&&(!!endingStage||lowPowerDevice()&&!homeTransition.active);
      if ((vrMode.active || !document.hidden) && !sceneHidden && (!alanMessage.covers || vrMode.active)) {
        view.updateAntialiasing(dt,mode==='running'&&!background&&!document.hidden&&windowFocused&&view.cameraRig.opening===null&&view.cameraRig.cycleOpening===null&&!run.arenaWaiting);
        view.render(run, session.previous, mode === 'running'&&!multiplayer ? loop.alpha : 1, dt, mode);
        if((mode==='running'||mode==='entering'&&openingTransition)&&!run.arenaWaiting&&!document.body.classList.contains('cycle-loading'))homeTransition.sceneReady();
      }
      sound.cycleOpeningSeconds=view.cameraRig.cycleOpening===null?null:view.cameraRig.cycleOpening*CYCLE_OPENING.durationSeconds;
      carrierDiagnostics?.sample();
      if(multiplayer)sound.cycleOpeningAudio?.updateMaterialization(run.cycleRace,mode==='running');
      else sound.cycleOpeningAudio?.update(sound.cycleOpeningSeconds,mode==='running');
      sound.update(run, view.camera, mode === 'running'&&!alanMessage.playing||mode==='entering'&&openingTransition);
      touchControls?.update({
        visible:run.playerVehicle==='cycle'&&mode==='running'&&!homeTransition.active&&!run.arenaWaiting&&view.cameraRig.cycleOpening===null&&!exitConfirm.open&&!controlsHelpOpen,
        driving:run.cycleRace?.phase==='racing'&&!run.cycleSpectating&&!!run.cycleRace?.cycles[run.cycleRace.playerId]?.alive,
        spectating:!!run.cycleSpectating,
        restart:multiplayer?!!(run.multiplayer?.connected&&run.multiplayer.canRestart):run.cycleRace?.phase==='result'||!run.cycleRace?.cycles[run.cycleRace.playerId]?.alive,
      });
      tankTouchControls?.update({visible:run.playerVehicle!=='cycle'&&mode==='running'&&!homeTransition.active&&!exitConfirm.open&&!controlsHelpOpen&&!run.crushed});
      hud.update({
        dt,
        run,
        view,
        mode,
        autoplay,
        jev,
        showSurvey,
        controlsFirstKey,
        idleReminderArmed,
        idleTime,
      });
    }
  }

  async function initialize() {
    try {
      const programResources=loadingTimings.async('CLU/cycle audio and BIT resources',()=>Promise.all([sound.preload().catch(error=>console.warn('Audio preload unavailable:',error)),preloadBitResources().catch(error=>console.warn('BIT preload unavailable:',error))]));
      await loadingTimings.async('Wait for physics initialization',()=>debrisPhysicsReady);
      await yieldToBrowser();
      // Some browsers refuse the preferred settings but accept a simpler WebGL 2 context
      // (stencil stays: the floor shadows need it).
      const context = loadingTimings.sync('Create WebGL2 context',()=>$('game').getContext('webgl2', {
        stencil: true,
        antialias: true,
        powerPreference: 'high-performance',
      })||$('game').getContext('webgl2',{stencil:true}));
      const graphicsRetry=context?null:graphicsRestore.retryAfterReload();
      if(graphicsRetry==='retrying')return;
      if(graphicsRetry==='exhausted')throw new Error(GRAPHICS_RESTORE.blockedMessage);
      if (!context)throw new Error(recentlyBlocked()?GRAPHICS_RESTORE.blockedMessage:webglUnavailableMessage());
      performance.mark('tron:assets-start');
      const [[tank, recognizer, boss], carrier] = await Promise.all([
        loadingTimings.async('Tank + Recognizer models (fetch, decode, adapt)',()=>loadVehicles()),
        loadingTimings.async('Carrier model (fetch, decode, adapt)',()=>loadCarrier()),
      ]);
      performance.mark('tron:assets-ready');
      await yieldToBrowser();
      const physics = loadingTimings.sync('Create debris physics world',()=>new DebrisPhysics(map.nearbyWalls));
      view = await loadingTimings.async('Build rendering world / meshes / shadows',()=>View.create($('game'), tank, recognizer, carrier, null, map, physics, null, boss));
      if(import.meta.env.DEV&&new URLSearchParams(location.search).get('carrierDebug')==='1'){
        const {createCarrierDiagnostics}=await import('./carrier-diagnostics.js');
        carrierDiagnostics=createCarrierDiagnostics({getView:()=>view,getRun:()=>run,getMode:()=>mode});
      }
      performance.mark('tron:world-ready');
      describeGpu(view.renderer); // now: a lost context can no longer name its GPU
      if(startGently()){console.info('Graphics failed while loading recently: starting gently.');menuWarmup.skip('earlier crash');cycleRendererControl.preferNormal();view.quality?.startLow();}
      session.arenaReady=!run.cycleRace;
      session.attachDebris(physics, view.breakups);
      if (disposed) {
        view.dispose();
        physics.dispose();
        return;
      }
      const motionPreference = matchMedia('(prefers-reduced-motion: reduce)');
      view.cameraRig.reducedMotion = motionPreference.matches;
      listen(motionPreference, 'change', (e) => {
        view.cameraRig.reducedMotion = e.matches;
      });

      // Finish arena downloads and model repair before accepting a game choice.
      // A cached GLB still needs decoding/adaptation; doing that on Return stalls entry.
      await Promise.all([loadArenaInBackground(),programResources]);
      if(disposed||mode==='error')return;

      // Compile the actual CLU opening (vehicles, carrier and shadows included)
      // during loading, so Return does not spend the dissolve compiling shaders.
      await yieldToBrowser();
      view.cameraRig.opening=0;
      loadingTimings.sync('CLU opening render / shader setup',()=>view.render(run, session.previous, 1, 0, 'entering'));
      view.cameraRig.opening=null;
      await yieldToBrowser();
      loadingTimings.sync('First render submission / shader setup',()=>view.render(run, session.previous, 1, 0, 'ready'));
      performance.mark('tron:first-frame');
      // Compile the light-cycle shaders now, behind the loading terminal, rather than
      // freezing the race when a player picks a game at once (src/app/menu-warmup.js).
      if(menuWarmup.wantsBoot(view)){
        await loadingTimings.async('Light cycle shaders',()=>menuWarmup.runAtBoot());
        if(disposed||mode==='error')return;
      }
      $('start').disabled = cluTouchBlocked;
      $('start-cycles').disabled = false;
      $('start-multiplayer').disabled = false;
      $('start-bit').disabled = HIDDEN_PROGRAMS.has('bit');
      $('start-recognizer').disabled = mobileTerminal||HIDDEN_PROGRAMS.has('recognizer');
      $('start-mcp').disabled = mobileTerminal||HIDDEN_PROGRAMS.has('mcp');
      $('start-credits').disabled = false;
      $('start-movie').disabled = HIDDEN_PROGRAMS.has('movie');
      $('start-controls').disabled = !keyboardBindings;
      $('start-feedback').disabled = false;
      terminal.finish();
      const reloadGame=graphicsRestore.recovered();
      if(reloadGame&&gameChoices.some(button=>button.dataset.game===reloadGame))selectGame(reloadGame);
      setMode('ready');
      loadingTimings.checkpoint('Opening terminal ready');
      window.dispatchEvent(new Event('tron:ready'));
      loadingTimings.print();
      requestAnimationFrame(()=>{if(!disposed)loadingTimings.checkpoint('Frame callback after opening ready');});
      loop.start();
      if(new URLSearchParams(location.search).get('mcpLaunch')==='cycles'){
        const cover=document.createElement('div');Object.assign(cover.style,{position:'fixed',inset:'0',background:'#010207',zIndex:1100});document.body.append(cover);
        selectGame('cycles');void start(cover).then(()=>homeTransition.finish()).finally(()=>cover.remove());
      }else if(import.meta.env.DEV&&new URLSearchParams(location.search).get('ending')?.startsWith('mcp')){
        // Straight to the MCP's fall, as if Clu had just taken its data.
        // Not after start(): that waits for sound, which the browser may hold back until a click.
        selectGame('space');void start().catch(error=>{if(!disposed)fail(error.message);});void window.__tron.showMcpFall();
      }else if(import.meta.env.DEV&&new URLSearchParams(location.search).get('edit')==='1'){
        // Inside the editor (edit.html).
        const {startEditMode}=await import('./edit-mode.js');
        await startEditMode({getView:()=>view,getRun:()=>run,getMode:()=>mode,world:map,begin:()=>{selectGame('space');return start().catch(error=>{if(!disposed)fail(error.message);});},finishOpening,toggleFreeCamera:()=>{homeTransition.clear();toggleInspection();},sound,canvas:$('game')});
      }else if(testCycleStart&&run.cycleRace)void start().catch(error=>{if(!disposed)fail(error.message);});
    } catch (error) {
      console.error(error);
      if (!disposed) fail(error.message);
    }
  }

  if (import.meta.env.DEV) {
    setupDevelopmentTuningPanel({$,listen,session,getView:()=>view,jev,start});
    // Development-only observability/scenario placement; outcomes still run through step().
    window.__tron = createDevelopmentTools({
      session,
      getView: () => view,
      sound,
      autoplay,
      jev,
      bitTalk,
      getMode: () => mode,
      start,
      frameTimes,
    });
  }

  function dispose() {
    multiplayer?.close();multiplayerOffer.stop();
    mcpPanel.dispose();canyonPanel.dispose();
    homeTransition.clear();
    if (disposed) return;
    disposed = true;
    graphicsRestore.dispose();
    carrierDiagnostics?.dispose();
    tribute.preview.dispose();
    cycleTuning?.dispose();
    keyBindingsDialog.dispose();
    cycleRendererControl.dispose();
    performanceWatch.dispose();
    menuWarmup.dispose();disposeErrorChoices();disposeDetachedChoices();
    exitConfirm.dispose();
    bitTalk.dispose();clearTimeout(bitLineTimer);
    jev.dispose();
    alanMessage.dispose();
    loop.dispose();
    touchControls?.dispose();
    tankTouchControls?.dispose();
    inputController.dispose();
    view?.dispose();
    session.dispose();
    sound.dispose();
  }
  listen(window, 'pagehide', (event) => {
    if (!event.persisted) dispose();
    else pause();
  });

  const ready = initialize();
  return {
    ready,
    dispose,
    start,
    pause,
    resume,
    get session() {
      return session;
    },
  };
}
