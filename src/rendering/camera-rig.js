import {MultiplayerFormationCamera} from './multiplayer-formation-camera.js';
import {LIGHT_CYCLES} from '../../shared/simulation/config/light-cycles.js';
import {ROAD_CYCLE} from '../../shared/simulation/config/cycle-road.js';
import {cycleSpeedFovPosition} from './cycle-speed-fov.js';
import {CycleResultCamera} from './cycle-result-camera.js';
import {CluDeathCamera} from './clu-death-camera.js';
import {ARENA_WALL} from '../../shared/simulation/config/arena-breaches.js';
import {updateCycleOverview} from './cycle-overview.js';
import {frameSpectatorOpponent,SPECTATOR_FRAMING} from './cycle-spectator-framing.js';
import {cyclePlayerPose} from '../../shared/simulation/light-cycles.js';
import { FreeCamera } from './free-camera.js';
import * as THREE from 'three';
import { BeamCamera } from './beam-camera.js';
import { config, RECOGNIZER_SCALE, GUNNER, gunnerAimScale, FOLLOW_ZOOM, AERIAL_ZOOM } from '../game/config.js';
import { groundAt } from '../levels/ground.js';
const CAMERA_GROUND_CLEARANCE=1.5;
// Behind a stolen Recognizer: its hull is about 23 m across.
// Turning on the spot, the camera hangs back, so the craft is seen to turn about its own
// middle rather than the world swinging round it; at speed the camera stays behind it.
const PILOT_CAMERA=Object.freeze({aboveMeters:2,extraDistanceMeters:42,turnResponseAtRest:1.4,turnResponseMoving:12,movingMetersPerSecond:20});
import { cannonPose } from '../simulation/run.js';
import { barrel } from './mouse-target.js';
import {CAMERA_CLEARANCE,clipCameraSegment,constrainCamera} from './camera-collision.js';
import {ARENA_CAMERA_WALL_HEIGHT,cycleCameraWorld,cycleCameraAnchor,cycleWallFollowPosition} from './arena-camera-collision.js';
const CAMERA_NEAR_METERS=.15;
const CYCLE_CAMERA=Object.freeze({distanceMeters:10,heightMeters:4,wallAnchorHeightMeters:7,lookAheadMeters:8,lookHeightMeters:1,closeLookNearMeters:2.5,closeLookFarMeters:7,responsePerSecond:8,glanceRadians:Math.PI*2/3,glanceResponsePerSecond:28,roadGlanceResponsePerSecond:4,turnLookRadians:Math.PI/5,turnLookResponsePerSecond:4,turnLookFullSpeedMetersPerSecond:5});
import {applyCycleOpening,cycleFormationBlend,CYCLE_FORMATION_CAMERA} from './cycle-opening.js';
export {CYCLE_OPENING} from './cycle-opening.js';
export const CYCLE_COCKPIT=Object.freeze({enterWallDistanceMeters:16,exitWallDistanceMeters:24,eyeHeightMeters:3,backMeters:2.5,sideMeters:2.5,lookHeightMeters:1,lookAheadMeters:5,responsePerSecond:10});
const WORLD_UP = new THREE.Vector3(0,1,0);
const CYCLE_GLANCE=Object.freeze({horizonPitchFovFraction:.25,followPitchFovFraction:.35});
const AERIAL_CAMERA = Object.freeze({
  transitionSeconds: 1.2,
  height: 600,
  distance: Math.hypot(180, 320),
});
export const CYCLE_SPEED_CAMERA=Object.freeze({distanceChangePerSpeedRatio:.16,turboDistanceChangePerSpeedRatio:.32,minDistanceScale:.55,maxDistanceScale:1.16,responsePerSecond:2.5});
// Speed narrows the view toward the maximum and widens it toward the minimum
// (degrees, vertical FOV, at full turbo / full brake speed). Keyed to where the
// cycle's actual speed sits between its minimum and maximum at the current grid
// speed (cycleSpeedFovPosition), so the rising grid speed does not by itself
// change it. First person is already wide; keep the turbo end subtle.
export const CYCLE_SPEED_FOV=Object.freeze({turboDegrees:-10,brakeDegrees:8,firstPersonTurboDegrees:-6,firstPersonBrakeDegrees:8,responsePerSecond:6});
export const CYCLE_TURN_TRACKING=Object.freeze({nearDistanceMeters:12,farDistanceMeters:140,nearResponsePerSecond:30,farResponsePerSecond:1.2});
// fovDegrees is vertical; 95 degrees is about 125 degrees horizontally at 16:9.
// turn*: grid turns sweep to the new heading (eased) with a brief bank into the turn, instead of cutting.
export const CYCLE_FIRST_PERSON=Object.freeze({turnSeconds:.14,turnBankRadians:.1,turnDetectRadians:.5,eyeHeightMeters:1.3,fovDegrees:95,forwardMeters:.25,lookAheadMeters:12,responsePerSecond:5,fadeSeconds:.3,clearanceHalfWidthMeters:.7,clearanceHalfLengthMeters:1.95,clearanceHeightMeters:1.75});
const CYCLE_SWITCH_SECONDS=1.2;
export const CYCLE_DEATH_HOLD_SECONDS=3;
const GUNNER_TRANSITION_SECONDS = 0.75;
const IMPACT_SHAKE = Object.freeze({ pitch: 0.012, yaw: 0.009, roll: 0.006 });
// A Recognizer before the camera is kept in the picture: the camera tilts up as far as that takes,
// draws back and widens its view. Where a wall leaves it no room behind the tank, the tank may leave
// the picture rather than the Recognizer.
export const ENCOUNTER_FRAMING=Object.freeze({fadeOutAerialMix:.08,
 rangeMeters:220,debrisMeters:110,drawBackMeters:Object.freeze([25,110]),   // seen from so far; draws back between these distances
 crownMeters:8*RECOGNIZER_SCALE,                           // its top, over its middle
 marginDegrees:7,tankMarginDegrees:5,                      // from its top to the edge of the picture; from the tank to the lower edge
 steepestTankDegrees:-24,                                  // a tank farther below the camera than this is let go
 widenDegrees:14,widenResponse:3,response:4.5,             // at the most, over the usual field of view; 1/s
 holdSeconds:.5});                                         // after something has come between
const GUNNER_ZOOM_SECONDS = 0.35;
const SIGHT_LOWEST_DROP_METERS = 1.2; // so far the sight sinks when aimed up, to stay above the floor
/** Owns camera modes and smoothing, but no scene/effect resources. */
export class CameraRig {
  constructor(world) {
    this.world = world;
    this.camera = new THREE.PerspectiveCamera(config.fov, 1, CAMERA_NEAR_METERS, 2500);
    this.freeCamera = new FreeCamera(this.camera);
    this.aerial = false;
    this.aerialZoom = 1;
    this.aerialBlend = 0;
    this.beamCamera = new BeamCamera();
    this.deathCamera = new CluDeathCamera();
    this.cycleResultCamera = new CycleResultCamera();
    this.multiplayerFormationCamera = new MultiplayerFormationCamera();
    this.followPosition = new THREE.Vector3();
    this.look = new THREE.Vector3();
    this.desired = new THREE.Vector3();
    this.lookDesired = new THREE.Vector3();
    this.reducedMotion = false;
    this.reset();
  }
  // First-person heading: follows steering directly, but a grid turn (a jump of
  // at least turnDetectRadians) sweeps over turnSeconds with an eased yaw and a
  // bank into the turn that peaks mid-sweep. A further turn mid-sweep retargets.
  firstPersonTurn(target,dt){
    const c=CYCLE_FIRST_PERSON,wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));
    if(this.firstPersonYaw===undefined||this.freshCamera||this.cycleFirstPersonMix<.01){this.firstPersonYaw=target;this.firstPersonSweep=null;this.firstPersonRoll=0;return target;}
    const delta=wrap(target-this.firstPersonYaw);
    if(!this.firstPersonSweep&&Math.abs(delta)>=c.turnDetectRadians)this.firstPersonSweep={from:this.firstPersonYaw,elapsed:0};
    const sweep=this.firstPersonSweep;
    if(!sweep){this.firstPersonYaw=target;this.firstPersonRoll=0;return target;}
    sweep.elapsed+=dt;
    const u=Math.min(1,sweep.elapsed/c.turnSeconds),eased=u*u*(3-2*u),turn=wrap(target-sweep.from);
    this.firstPersonYaw=sweep.from+turn*eased;
    // Lean into the turn: a right turn (yaw decreasing) rolls the view clockwise.
    this.firstPersonRoll=Math.sign(turn)*c.turnBankRadians*Math.sin(Math.PI*u);
    if(u>=1){this.firstPersonSweep=null;this.firstPersonYaw=target;this.firstPersonRoll=0;}
    return this.firstPersonYaw;
  }
  reset() {
    if (this.freeCamera.active) this.freeCamera.exit();
    this.beamCamera.reset();
    this.deathCamera.reset();
    this.cycleResultCamera.reset();
    this.multiplayerFormationCamera.reset();
    this.beamCinematic = null;
    this.zoomTransition = null;
    this.zoomFov = undefined;
    this.zoomTarget = undefined;
    this.gunnerTransition = null;
    this.wasGunner = false;
    this.gunnerOpacity = 0;
    this.aerialBlend = 0;
    this.followZoom = 1;
    this.encounterFocus = 0;
    this.encounterLift = 0;
    this.encounterWiden = 0;
    this.encounterSeen = null;
    this.freshCamera = true;
    this.pilotYaw = null;
    this.collisionRecovery={active:false};
    this.cycleOpening = null;
    this.cycleOverview = null;
    this.cycleAnchor = null;
    this.spectatorOrbit = null;
    this.spectatorGlance = 0; // observer glance (radians): follows the stick, eases back when released
    this.cycleSpeedDistanceScale=1;this.cycleSpeedFov=0;
    this.cycleFirstPerson=false;this.cycleFirstPersonMix=0;this.cycleVisibility=1;this.cycleFirstPersonAge=0;this.wasCycleFirstPerson=false;
    this.firstPersonYaw=undefined;this.firstPersonSweep=null;this.firstPersonRoll=0;
    this.cycleFollowedId=undefined;
    this.cycleDeathHold=null;
    this.cycleDeathsHeld=new Set();
    this.cycleSwitch=null;
    this.cycleGlanceInput = 0;
    this.cycleGlance = 0;
    this.cycleTurnLook = 0;
    this.cycleTrackingYaw = undefined;
    this.cycleHeadingLock = null; // yaw (radians) held during an arena sidestep, else null
    this.cycleCockpit=false;
    this.cycleCockpitMix=0;
  }
  finishCycleOpening() {
    this.cycleOpening=null;
    this.freshCamera=true;
  }
  moveMouseAim(dx, dy, run) {
    if (!this.mouseLook) this.mouseLook = { yaw: run.yaw + run.turretYaw, pitch: run.aimPitch };
    const sensitivity = 0.0025 * gunnerAimScale(run.gunnerZoom);
    this.mouseLook.yaw -= dx * sensitivity;
    this.mouseLook.pitch = THREE.MathUtils.clamp(
      this.mouseLook.pitch - dy * sensitivity,
      GUNNER.minPitch,
      GUNNER.maxPitch,
    );
  }
  cluAerialFraming(modeAerialMix){
    const zoomMix=THREE.MathUtils.clamp((this.followZoom-FOLLOW_ZOOM.minScale)/(FOLLOW_ZOOM.maxScale-FOLLOW_ZOOM.minScale),0,1);
    const aerialAmount=this.aerialZoom<1?(this.aerialZoom-AERIAL_ZOOM.minScale)/(1-AERIAL_ZOOM.minScale):this.aerialZoom;
    const mix=THREE.MathUtils.lerp(zoomMix,THREE.MathUtils.clamp(aerialAmount,0,1),modeAerialMix);
    const scale=THREE.MathUtils.lerp(AERIAL_ZOOM.maxScale,Math.max(1,aerialAmount),modeAerialMix);
    return {mix,scale};
  }
  begin(run, dt, mode) {
    if (this.freeCamera.active) return this.frame = { cinematic: null, aerialMix: 1, preview: false, gunner: false };
    const cinematic = this.beamCamera.update(run, {
      yaw: run.yaw + run.turretYaw,
      blend: this.aerialBlend,
      transitionSeconds: AERIAL_CAMERA.transitionSeconds,
      turretSpeed: config.turretSpeed,
      reducedMotion: this.reducedMotion,
    });
    if (cinematic && !this.beamCinematic) {
      this.aerial = false;
      this.gunnerTransition = null;
      this.encounterLift = 0;
    }
    this.beamCinematic = cinematic;
    const aerialTarget = this.aerial ? 1 : 0;
    if (cinematic) this.aerialBlend = cinematic.blend;
    else if (this.reducedMotion) this.aerialBlend = aerialTarget;
    else
      this.aerialBlend += THREE.MathUtils.clamp(
        aerialTarget - this.aerialBlend,
        -(mode === 'paused' ? 0 : dt) / AERIAL_CAMERA.transitionSeconds,
        (mode === 'paused' ? 0 : dt) / AERIAL_CAMERA.transitionSeconds,
      );
    const aerialMix = THREE.MathUtils.smoothstep(this.aerialBlend, 0, 1);
    const preview = mode === 'ready',
      gunner = run.gunner && !cinematic && !run.crushed && !preview && this.opening == null;
    if (gunner !== !!this.wasGunner) {
      this.gunnerTransition =
        !this.reducedMotion && !cinematic && !preview && !run.crushed
          ? {
              position: this.camera.position.clone(),
              rotation: this.camera.quaternion.clone(),
              fov: this.camera.fov,
              x: run.x,
              s: run.s,
              opacity: this.gunnerOpacity || 0,
              elapsed: 0,
            }
          : null;
      this.wasGunner = gunner;
    }
    if (preview || run.crushed || this.reducedMotion) this.gunnerTransition = null;

    this.frame = { cinematic, aerialMix, preview, gunner };
    return this.frame;
  }
  // Up or down from the camera to a height, at a place in the world.
  pitchTo(x, s, y) {
    return Math.atan2(y - this.camera.position.y, Math.hypot(x - this.camera.position.x, -s - this.camera.position.z));
  }
  /** Eases how far the camera tilts up over its usual view, and widens, for the Recognizer it sees. */
  easeEncounter(overhead, x, s, ground, dt) {
    const F = ENCOUNTER_FRAMING, rad = THREE.MathUtils.degToRad;
    const base = this.pitchTo(this.look.x, -this.look.z, this.look.y);
    let lift = 0, widen = 0;
    if (overhead) {
      const crown = this.pitchTo(overhead.e.x, overhead.e.s, overhead.e.y + F.crownMeters);
      const usual = config.fov + 8 * this.encounterFocus;
      const low = Math.max(this.pitchTo(x, s, 2 + ground), rad(F.steepestTankDegrees)) - rad(F.tankMarginDegrees);
      widen = THREE.MathUtils.clamp(THREE.MathUtils.radToDeg(crown - low) + F.marginDegrees - usual, 0, F.widenDegrees);
      lift = Math.max(0, crown + rad(F.marginDegrees - (usual + this.encounterWiden) / 2) - base);
    }
    this.encounterWiden += (widen - this.encounterWiden) * (1 - Math.exp(-dt * F.widenResponse));
    this.encounterLift += (lift - this.encounterLift) * (1 - Math.exp(-dt * F.response));
    if (!overhead && this.encounterLift < 1e-4) this.encounterLift = 0;
  }
  /** Turns the camera, from wherever it has come to be, along the usual view with that tilt. */
  lookInEncounter(x, s, ground, fov, weight) {
    const F = ENCOUNTER_FRAMING, base = this.pitchTo(this.look.x, -this.look.z, this.look.y);
    if (!this.encounterLift || !weight) { this.camera.lookAt(this.look); return; }
    const tank = Math.max(this.pitchTo(x, s, 2 + ground), THREE.MathUtils.degToRad(F.steepestTankDegrees));
    const highest = tank + THREE.MathUtils.degToRad(fov / 2 - F.tankMarginDegrees);
    const pitch = base + Math.max(0, Math.min(base + this.encounterLift, highest) - base) * weight;
    const length = Math.hypot(this.look.x - this.camera.position.x, this.look.z - this.camera.position.z);
    this.camera.lookAt(this.look.x, this.camera.position.y + Math.tan(pitch) * length, this.look.z);
  }
  update(run, previous, alpha, dt, mode, { x, s, yaw, turretYaw, fragments = [], cycleRace = run.cycleRace, pilotHeight = null, pilotSpeed = 0 }) {
    if(run.multiplayer&&cycleRace?.phase==='countdown'&&this.freeCamera.active)this.freeCamera.exit();
    if(this.multiplayerFormationCamera.update(this,run,cycleRace,dt,mode))return {tankVisible:false};
    if (this.freeCamera.active) { this.camera.near = Math.max(CAMERA_NEAR_METERS, (this.camera.position.y - 480) * 0.1); this.camera.updateProjectionMatrix(); return { tankVisible: run.playerVehicle!=='cycle' }; }
    if(this.deathCamera.update(this,run,dt,mode))return {tankVisible:false};
    if(this.cycleResultCamera.update(this,run,cycleRace,dt,mode))return {tankVisible:false};
    if(run.playerVehicle==='cycle'){
      if(run.cycleSpectating&&run.cycleFollowId==null){this.cycleFirstPerson=false;this.cycleFirstPersonMix=0;this.cycleVisibility=1;}
      if(run.cycleSpectating){
        const watchedId=run.cycleFollowId??cycleRace.playerId;
        const watched=cycleRace.cycles.find(b=>b.id===watchedId);
        if(this.cycleDeathHold?.id!==watchedId)this.cycleDeathHold=null;
        if(watched&&!watched.alive&&!this.cycleDeathsHeld.has(watchedId)){
          this.cycleDeathsHeld.add(watchedId);
          this.cycleDeathHold={id:watchedId,elapsed:0};
          this.cycleSwitch=null;
        }
        if(this.cycleDeathHold){
          const hold=this.cycleDeathHold;
          if(hold.elapsed<CYCLE_DEATH_HOLD_SECONDS){
            hold.elapsed=Math.min(CYCLE_DEATH_HOLD_SECONDS,hold.elapsed+(mode==='paused'?0:dt));
            return {tankVisible:false};
          }
          // Automatic survivor selection runs in the application on the next
          // frame. Keep the crash view fixed until that selection happens.
          if(run.cycleFollowId!=null&&!watched?.alive)return {tankVisible:false};
        }
      }

      if(run.cycleSpectating&&run.cycleFollowId==null){this.cycleFollowedId=null;this.cycleSwitch=null;return updateCycleOverview(this,cycleRace,dt);}
      this.cycleOverview=null;
      const previousCamera=this.freshCamera?null:this.camera.position.clone();
      const followedId=run.cycleSpectating&&run.cycleFollowId!=null?run.cycleFollowId:cycleRace.playerId;
      const pose=cyclePlayerPose({...cycleRace,playerId:followedId});
      if(run.cycleSpectating&&this.cycleFollowedId!==undefined&&this.cycleFollowedId!==followedId){
        this.cycleSwitch={position:this.camera.position.clone(),look:this.look.clone(),rotation:this.camera.quaternion.clone(),elapsed:0};
        this.collisionRecovery.active=false;this.freshCamera=false;
      }
      this.cycleFollowedId=followedId;
      // Track translation with the same pose used by the cycle mesh. Smoothing
      // absolute positions makes fixed simulation steps bob against the camera,
      // especially at turbo speed. Only ease the orbit/height relative to it.
      if(this.cycleAnchor&&!this.freshCamera&&!this.cycleSwitch){
        const moveX=pose.x-this.cycleAnchor.x,moveZ=this.cycleAnchor.s-pose.s;
        this.camera.position.x+=moveX;this.camera.position.z+=moveZ;
        this.look.x+=moveX;this.look.z+=moveZ;
      }
      this.cycleAnchor=pose;
      const bike=cycleRace.cycles.find(b=>b.id===followedId),escaped=bike?.escaped;
      // Use actual speed, not pedal state, so the camera follows acceleration and braking.
      const cruiseSpeed=escaped?(cycleRace.roadConfig?.maxSpeedMetersPerSecond??ROAD_CYCLE.maxSpeedMetersPerSecond):LIGHT_CYCLES.speedMetersPerSecond;
      const speed=escaped?Math.abs(bike.roadSpeed??cruiseSpeed):(bike.speedMultiplier??1)*cruiseSpeed;
      const speedResponse=speed>cruiseSpeed?CYCLE_SPEED_CAMERA.turboDistanceChangePerSpeedRatio:CYCLE_SPEED_CAMERA.distanceChangePerSpeedRatio;
      const speedScale=THREE.MathUtils.clamp(1+(1-speed/cruiseSpeed)*speedResponse,CYCLE_SPEED_CAMERA.minDistanceScale,CYCLE_SPEED_CAMERA.maxDistanceScale);
      if(mode!=='paused')this.cycleSpeedDistanceScale=THREE.MathUtils.lerp(this.cycleSpeedDistanceScale,speedScale,1-Math.exp(-dt*CYCLE_SPEED_CAMERA.responsePerSecond));
      const fovTarget=this.reducedMotion?0:cycleSpeedFovPosition(bike,cycleRace.roadConfig);
      if(mode!=='paused')this.cycleSpeedFov=this.reducedMotion?0:THREE.MathUtils.lerp(this.cycleSpeedFov,fovTarget,1-Math.exp(-dt*CYCLE_SPEED_FOV.responsePerSecond));
      const followDistance=CYCLE_CAMERA.distanceMeters*this.cycleSpeedDistanceScale;
      const glanceTarget=-(this.cycleGlanceInput||0)*CYCLE_CAMERA.glanceRadians;
      const glanceResponse=escaped?CYCLE_CAMERA.roadGlanceResponsePerSecond:CYCLE_CAMERA.glanceResponsePerSecond;
      this.cycleGlance+=(glanceTarget-this.cycleGlance)*(1-Math.exp(-dt*glanceResponse));
      const glanceMix=Math.min(1,Math.abs(this.cycleGlance)/(Math.PI/3));
      // Anticipate the intended bend rather than waiting for chassis yaw.
      // Fade at walking pace/rest and give deliberate J/L glances priority.
      const turnTarget=escaped&&!this.aerial?-(bike.steering||0)*CYCLE_CAMERA.turnLookRadians*Math.min(1,Math.max(0,bike.roadSpeed||0)/CYCLE_CAMERA.turnLookFullSpeedMetersPerSecond):0;
      this.cycleTurnLook+=(turnTarget-this.cycleTurnLook)*(1-Math.exp(-dt*CYCLE_CAMERA.turnLookResponsePerSecond));
      // Ease the orbit heading independently of translation and deliberate glances.
      // A distant observer watches a broad turn; a nearby rider needs fast tracking.
      const trackingDistance=Math.hypot(this.camera.position.x-pose.x,this.camera.position.y-CYCLE_CAMERA.lookHeightMeters,this.camera.position.z+pose.s);
      const trackingMix=THREE.MathUtils.smoothstep(trackingDistance,CYCLE_TURN_TRACKING.nearDistanceMeters,CYCLE_TURN_TRACKING.farDistanceMeters);
      // A sidestep (Q/E held) keeps the view on the heading the cycle will return to.
      const headingYaw=!escaped&&this.cycleHeadingLock!=null?this.cycleHeadingLock:pose.yaw;
      if(escaped||this.freshCamera||this.cycleOpening!==null||this.cycleSwitch||this.cycleTrackingYaw===undefined||trackingMix===0){
        this.cycleTrackingYaw=headingYaw;
      }else if(mode!=='paused'){
        const response=CYCLE_TURN_TRACKING.nearResponsePerSecond*Math.pow(CYCLE_TURN_TRACKING.farResponsePerSecond/CYCLE_TURN_TRACKING.nearResponsePerSecond,trackingMix);
        const delta=Math.atan2(Math.sin(headingYaw-this.cycleTrackingYaw),Math.cos(headingYaw-this.cycleTrackingYaw));
        this.cycleTrackingYaw+=delta*(1-Math.exp(-dt*response));
      }
      const lookYaw=this.cycleTrackingYaw+this.cycleTurnLook*(1-glanceMix);
      const orbitYaw=lookYaw+this.cycleGlance;
      this.desired.set(pose.x+Math.sin(orbitYaw)*followDistance,CYCLE_CAMERA.heightMeters,-pose.s+Math.cos(orbitYaw)*followDistance);
      this.lookDesired.set(pose.x-Math.sin(lookYaw)*CYCLE_CAMERA.lookAheadMeters*(1-glanceMix),CYCLE_CAMERA.lookHeightMeters,-pose.s-Math.cos(lookYaw)*CYCLE_CAMERA.lookAheadMeters*(1-glanceMix));
      const modeAerialMix=this.frame?.aerialMix??(this.aerial?1:0);
      const {mix:aerialMix,scale:aerialScale}=this.cluAerialFraming(modeAerialMix);
      // I/K pulls back along a shallow boom so both the bike and horizon fit.
      // V retains its deliberately steep aerial perspective.
      const horizonDistance=AERIAL_CAMERA.height/Math.tan(THREE.MathUtils.degToRad(config.fov)*CYCLE_GLANCE.followPitchFovFraction);
      const aerialDistance=THREE.MathUtils.lerp(horizonDistance,AERIAL_CAMERA.distance,modeAerialMix)*aerialScale;
      this.desired.lerp(new THREE.Vector3(pose.x+Math.sin(orbitYaw)*aerialDistance,AERIAL_CAMERA.height*aerialScale,-pose.s+Math.cos(orbitYaw)*aerialDistance),aerialMix);
      this.lookDesired.lerp(new THREE.Vector3(pose.x,0,-pose.s),aerialMix);
      const wallDistance=ARENA_WALL.innerMeters-Math.max(Math.abs(pose.x-cycleRace.site.x),Math.abs(pose.s-cycleRace.site.s));
      const cockpitAllowed=wallDistance>=0&&this.cycleOpening===null&&!escaped&&bike?.alive&&aerialMix===0;
      this.cycleCockpit=!!cockpitAllowed&&wallDistance<(this.cycleCockpit?CYCLE_COCKPIT.exitWallDistanceMeters:CYCLE_COCKPIT.enterWallDistanceMeters);
      const cockpitTarget=this.cycleCockpit?1:0;
      this.cycleCockpitMix=this.freshCamera?cockpitTarget:THREE.MathUtils.lerp(this.cycleCockpitMix,cockpitTarget,1-Math.exp(-dt*CYCLE_COCKPIT.responsePerSecond));
      if(this.cycleOpening!==null)this.cycleCockpitMix=0;
      const cockpitEye=cycleCameraAnchor(pose,cycleRace,CYCLE_COCKPIT.eyeHeightMeters,CAMERA_CLEARANCE.radiusMeters);
      cockpitEye.x+=Math.sin(orbitYaw)*CYCLE_COCKPIT.backMeters;
      cockpitEye.z+=Math.cos(orbitYaw)*CYCLE_COCKPIT.backMeters;
      if(wallDistance>=0){
        const limit=ARENA_WALL.innerMeters-CAMERA_CLEARANCE.radiusMeters-CAMERA_CLEARANCE.contactMarginMeters;
        cockpitEye.x=cycleRace.site.x+THREE.MathUtils.clamp(cockpitEye.x-cycleRace.site.x,-limit,limit);
        cockpitEye.z=-cycleRace.site.s+THREE.MathUtils.clamp(cockpitEye.z+cycleRace.site.s,-limit,limit);
      }
      // If the wall removes the rear offset, use a little room to either
      // side so the cycle remains in frame beneath this elevated camera.
      if(this.cycleCockpit&&Math.hypot(cockpitEye.x-pose.x,cockpitEye.z+pose.s)<1){
        const limit=ARENA_WALL.innerMeters-CAMERA_CLEARANCE.radiusMeters-CAMERA_CLEARANCE.contactMarginMeters;
        let best=cockpitEye;
        for(const side of [-1,1]){
          const candidate=cockpitEye.clone().add(new THREE.Vector3(Math.cos(orbitYaw)*CYCLE_COCKPIT.sideMeters*side,0,-Math.sin(orbitYaw)*CYCLE_COCKPIT.sideMeters*side));
          candidate.x=cycleRace.site.x+THREE.MathUtils.clamp(candidate.x-cycleRace.site.x,-limit,limit);
          candidate.z=-cycleRace.site.s+THREE.MathUtils.clamp(candidate.z+cycleRace.site.s,-limit,limit);
          if(Math.hypot(candidate.x-pose.x,candidate.z+pose.s)>Math.hypot(best.x-pose.x,best.z+pose.s))best=candidate;
        }
        cockpitEye.copy(best);
      }
      const cockpitLook=new THREE.Vector3(pose.x,CYCLE_COCKPIT.eyeHeightMeters,-pose.s).add(new THREE.Vector3(-Math.sin(orbitYaw),0,-Math.cos(orbitYaw)).multiplyScalar(CYCLE_COCKPIT.lookAheadMeters));
      cockpitLook.y=CYCLE_COCKPIT.lookHeightMeters;
      this.desired.lerp(cockpitEye,this.cycleCockpitMix);
      this.lookDesired.lerp(cockpitLook,this.cycleCockpitMix);
      // When zooming out from the rider position, clear the roof before
      // moving beyond the enclosure; smoothing into its face would stall.
      const roofClearance=ARENA_CAMERA_WALL_HEIGHT+CAMERA_CLEARANCE.radiusMeters+CAMERA_CLEARANCE.contactMarginMeters;
      if(this.cycleOpening===null&&wallDistance>=0&&aerialMix>0&&this.desired.y>roofClearance&&this.camera.position.y<roofClearance&&!this.freshCamera){
        const limit=ARENA_WALL.innerMeters-CAMERA_CLEARANCE.radiusMeters-CAMERA_CLEARANCE.contactMarginMeters;
        this.desired.x=cycleRace.site.x+THREE.MathUtils.clamp(this.desired.x-cycleRace.site.x,-limit,limit);
        this.desired.z=-cycleRace.site.s+THREE.MathUtils.clamp(this.desired.z+cycleRace.site.s,-limit,limit);
      }
      const insideLimit=ARENA_WALL.innerMeters-CAMERA_CLEARANCE.radiusMeters-CAMERA_CLEARANCE.contactMarginMeters;
      const cockpitReturn=this.cycleCockpit&&Math.max(Math.abs(this.camera.position.x-cycleRace.site.x),Math.abs(this.camera.position.z+cycleRace.site.s))>insideLimit;
      if(cockpitReturn){
        this.desired.copy(cockpitEye);
        this.desired.y=Math.max(this.camera.position.y,roofClearance);
      }
      // Observer: the right stick (or J/L, U/O) glances away from the opponent framing;
      // centred, the view eases back to it more slowly than the driving glance returns.
      const observing=run.cycleSpectating&&bike?.alive&&!escaped&&this.cycleOpening===null;
      if(observing&&mode!=='paused'){
        const input=this.cycleGlanceInput||0;
        this.spectatorGlance+=(-input*CYCLE_CAMERA.glanceRadians-this.spectatorGlance)*(1-Math.exp(-dt*(input?CYCLE_CAMERA.glanceResponsePerSecond:SPECTATOR_FRAMING.glanceReturnPerSecond)));
      }else if(!observing)this.spectatorGlance=0;
      const spectatorFramed=observing?frameSpectatorOpponent(this,cycleRace,bike,pose,mode==='paused'?0:dt,this.spectatorGlance):false;
      if(!spectatorFramed)this.spectatorOrbit=null;
      const openingRoll=this.cycleOpening===null?0:applyCycleOpening(this.cycleOpening,cycleRace.site,this.desired,this.lookDesired);
      // No higher than the camera itself, so a wall that shortens the boom
      // brings the camera in toward the cycle rather than up.
      const cycleAnchor=cycleCameraAnchor(pose,cycleRace,Math.min(CYCLE_CAMERA.wallAnchorHeightMeters,this.desired.y),CAMERA_CLEARANCE.radiusMeters);
      const cycleWorld=cycleCameraWorld(this.world,cycleRace);
      if(!spectatorFramed&&this.cycleOpening===null&&aerialMix===0&&this.cycleCockpitMix<.01&&cycleWallFollowPosition(cycleWorld,pose,cycleRace,this.desired,cycleAnchor,CAMERA_CLEARANCE.radiusMeters,previousCamera))
        this.lookDesired.lerp(new THREE.Vector3(pose.x,CYCLE_CAMERA.lookHeightMeters,-pose.s),.5);
      const blend=this.cycleOpening!==null||this.freshCamera?1:1-Math.exp(-dt*CYCLE_CAMERA.responsePerSecond);
      if(this.cycleSwitch){
        const transition=this.cycleSwitch;
        transition.elapsed+=mode==='paused'?0:dt;
        const t=THREE.MathUtils.smootherstep(Math.min(1,transition.elapsed/CYCLE_SWITCH_SECONDS),0,1);
        this.camera.position.lerpVectors(transition.position,this.desired,t);
        this.look.lerpVectors(transition.look,this.lookDesired,t);
        transition.mix=t;
      }else{
        this.camera.position.lerp(this.desired,spectatorFramed?1:blend);this.look.lerp(this.lookDesired,blend);
      }
      if(cockpitReturn&&previousCamera&&previousCamera.y<roofClearance){
        // First rise vertically on the current side of the wall, then cross.
        this.camera.position.copy(previousCamera);
        this.camera.position.y=THREE.MathUtils.lerp(previousCamera.y,roofClearance+1,blend);
      }
      // Cockpit recovery must follow the bike instead of climbing/stalling on
      // the wall. The raised anchor and rider eye are both inside the arena.
      if(this.cycleCockpitMix>.01)this.collisionRecovery.active=false;
      constrainCamera(cycleWorld,cycleAnchor,this.camera.position,previousCamera,CAMERA_CLEARANCE.radiusMeters,this.cycleOpening===null&&aerialMix===0&&!cockpitReturn,this.cycleCockpitMix>.01?null:this.collisionRecovery,dt);
      // An observer stays in first person across followed-cycle deaths and
      // switches; the view returns to the chase camera until a live target.
      const firstPerson=this.cycleFirstPerson&&bike?.alive&&this.cycleOpening===null;
      if(!bike?.alive&&!run.cycleSpectating)this.cycleFirstPerson=false;
      if(firstPerson!==this.wasCycleFirstPerson){this.cycleFirstPersonAge=0;this.wasCycleFirstPerson=firstPerson;}
      if(mode!=='paused'){
        this.cycleFirstPersonAge+=dt;
        const cameraTarget=firstPerson&&this.cycleFirstPersonAge>=CYCLE_FIRST_PERSON.fadeSeconds?1:0;
        this.cycleFirstPersonMix=THREE.MathUtils.lerp(this.cycleFirstPersonMix,cameraTarget,1-Math.exp(-dt*CYCLE_FIRST_PERSON.responsePerSecond));
        if(firstPerson)this.cycleVisibility=Math.max(0,this.cycleVisibility-dt/CYCLE_FIRST_PERSON.fadeSeconds);
      }
      const eyeYaw=this.firstPersonTurn(headingYaw,mode==='paused'?0:dt);
      const eye=new THREE.Vector3(pose.x-Math.sin(eyeYaw)*CYCLE_FIRST_PERSON.forwardMeters,CYCLE_FIRST_PERSON.eyeHeightMeters,-pose.s-Math.cos(eyeYaw)*CYCLE_FIRST_PERSON.forwardMeters);
      const eyeLook=eye.clone().add(new THREE.Vector3(-Math.sin(eyeYaw+this.cycleGlance),0,-Math.cos(eyeYaw+this.cycleGlance)).multiplyScalar(CYCLE_FIRST_PERSON.lookAheadMeters));
      this.camera.position.lerp(eye,this.cycleFirstPersonMix);
      if(!firstPerson&&mode!=='paused'){
        const dx=this.camera.position.x-pose.x,dz=this.camera.position.z+pose.s;
        const side=dx*Math.cos(pose.yaw)-dz*Math.sin(pose.yaw),along=dx*Math.sin(pose.yaw)+dz*Math.cos(pose.yaw);
        const outside=Math.abs(side)>CYCLE_FIRST_PERSON.clearanceHalfWidthMeters||Math.abs(along)>CYCLE_FIRST_PERSON.clearanceHalfLengthMeters||this.camera.position.y>CYCLE_FIRST_PERSON.clearanceHeightMeters;
        this.cycleVisibility=outside?Math.min(1,this.cycleVisibility+dt/CYCLE_FIRST_PERSON.fadeSeconds):0;
      }

      // Interpolating look-at points can flip the camera when the flight
      // path passes through one. Blend orientations toward the destination
      // framing instead, independently of the camera's translation.
      const cameraLook=this.cycleSwitch
        ?this.camera.position.clone().add(this.lookDesired.clone().sub(this.desired))
        :this.look.clone();
      if(this.cycleOpening===null&&!spectatorFramed){
        // When a wall shortens the boom, look down toward the bike instead of
        // keeping an eight-meter forward target that loses it below frame.
        const distance=Math.hypot(this.camera.position.x-pose.x,this.camera.position.z+pose.s);
        const close=1-THREE.MathUtils.smoothstep(distance,CYCLE_CAMERA.closeLookNearMeters,CYCLE_CAMERA.closeLookFarMeters);
        cameraLook.lerp(new THREE.Vector3(pose.x,CYCLE_CAMERA.lookHeightMeters,-pose.s),close*(1-this.cycleCockpitMix)*(this.cycleSwitch?0:1));
        // Keep the horizon in the follow view, including after wall avoidance.
        // Apply after wall correction without moving the collision-safe camera.
        const direction=cameraLook.clone().sub(this.camera.position),length=direction.length();
        const horizontal=Math.hypot(direction.x,direction.z);
        const pitch=Math.atan2(-direction.y,horizontal);
        const glancePitch=Math.min(pitch,THREE.MathUtils.degToRad(config.fov)*CYCLE_GLANCE.horizonPitchFovFraction);
        const followPitch=Math.min(pitch,THREE.MathUtils.degToRad(config.fov)*CYCLE_GLANCE.followPitchFovFraction);
        const basePitch=THREE.MathUtils.lerp(followPitch,pitch,modeAerialMix);
        const viewPitch=THREE.MathUtils.lerp(basePitch,glancePitch,glanceMix);
        if(horizontal>1e-6){
          direction.multiplyScalar(length*Math.cos(viewPitch)/horizontal);
          direction.y=-length*Math.sin(viewPitch);
          cameraLook.copy(this.camera.position).add(direction);
        }
      }
      cameraLook.lerp(eyeLook,this.cycleFirstPersonMix);
      this.camera.lookAt(cameraLook);
      this.camera.rotateZ(openingRoll+this.firstPersonRoll*this.cycleFirstPersonMix);
      if(this.cycleSwitch){
        const transition=this.cycleSwitch,target=this.camera.quaternion.clone();
        this.camera.quaternion.slerpQuaternions(transition.rotation,target,transition.mix);
        if(transition.mix===1)this.cycleSwitch=null;
      }
      this.camera.far=12000;
      const speedFov=this.cycleSpeedFov,fp=this.cycleFirstPersonMix;
      const speedFovDegrees=(1-aerialMix)*(speedFov>=0
        ?speedFov*THREE.MathUtils.lerp(CYCLE_SPEED_FOV.turboDegrees,CYCLE_SPEED_FOV.firstPersonTurboDegrees,fp)
        :-speedFov*THREE.MathUtils.lerp(CYCLE_SPEED_FOV.brakeDegrees,CYCLE_SPEED_FOV.firstPersonBrakeDegrees,fp));
      const cycleFov=THREE.MathUtils.lerp(config.fov,CYCLE_FIRST_PERSON.fovDegrees,fp)+speedFovDegrees;
      this.camera.fov=this.cycleOpening===null?cycleFov:THREE.MathUtils.lerp(cycleFov,THREE.MathUtils.radToDeg(2*Math.atan(Math.tan(THREE.MathUtils.degToRad(CYCLE_FORMATION_CAMERA.fovDegrees/2))*Math.max(1,CYCLE_FORMATION_CAMERA.framingAspect/this.camera.aspect))),cycleFormationBlend(this.cycleOpening));
      this.camera.near=CAMERA_NEAR_METERS;this.camera.updateProjectionMatrix();this.freshCamera=false;
      return {tankVisible:false};
    }
    this.cycleAnchor=null;
    const previousCamera=this.freshCamera?null:this.camera.position.clone();
    if(!previousCamera)this.collisionRecovery.active=false;
    const { cinematic, aerialMix:modeAerialMix, preview, gunner } = this.frame,
      { wallIntersection, lineOfSight } = this.world;
    const {mix:aerialMix,scale:aerialScale}=this.cluAerialFraming(modeAerialMix);
    const encounterWeight=1-THREE.MathUtils.smoothstep(aerialMix,0,ENCOUNTER_FRAMING.fadeOutAerialMix);
    let tankVisible = !run.crushed && !gunner;
    let overhead = null;
    // On the MCP's plinth the tank is raised: the camera rises with it, eased over steps.
    // Flying a stolen Recognizer (pilotHeight: its height): follow it, higher and farther back.
    const piloting = pilotHeight != null;
    const groundTarget = piloting ? pilotHeight + PILOT_CAMERA.aboveMeters : run.fall ? run.fall.y : groundAt(this.world, x, s, run.groundY ?? null);
    this.cameraGround = !previousCamera || this.cameraGround == null || Math.abs(groundTarget - this.cameraGround) > 4
      ? groundTarget
      : THREE.MathUtils.damp(this.cameraGround, groundTarget, piloting ? 6 : 10, dt);
    const ground = this.cameraGround;
    if (!piloting) this.pilotYaw = null;
    else {
      const behind = Math.atan2(Math.sin(yaw - (this.pilotYaw ?? yaw)), Math.cos(yaw - (this.pilotYaw ?? yaw)));
      const response = THREE.MathUtils.lerp(PILOT_CAMERA.turnResponseAtRest, PILOT_CAMERA.turnResponseMoving, Math.min(1, Math.abs(pilotSpeed) / PILOT_CAMERA.movingMetersPerSecond));
      this.pilotYaw = yaw - behind * Math.exp(-dt * response);
    }
    const cameraYaw = cinematic?.yaw ?? (piloting ? this.pilotYaw : yaw + turretYaw);
    if (
      !cinematic &&
      !preview &&
      !piloting &&
      encounterWeight > 0 &&
      this.opening == null &&
      !this.referenceCamera
    ) {
      for (const e of [...run.recognizers, ...fragments]) {
        if (e.state === 'destroyed') continue;
        const dx = e.x - x,
          dz = -e.s + s,
          distance = Math.hypot(dx, dz);
        const ahead = -Math.sin(cameraYaw) * dx - Math.cos(cameraYaw) * dz;
        const side = Math.abs(Math.cos(cameraYaw) * dx - Math.sin(cameraYaw) * dz);
        if (distance > (e.state === 'debris' ? ENCOUNTER_FRAMING.debrisMeters : ENCOUNTER_FRAMING.rangeMeters) || ahead < -8 || side > 30 + Math.max(0, ahead) * 0.7) continue;
        if (!lineOfSight({ x, s, y: config.cameraHeight + ground }, { x: e.x, s: e.s, y: e.y })) continue;
        if (!overhead || distance < overhead.distance) overhead = { e, distance };
      }
    }
    // Something that comes between for a moment doesn't let the view drop.
    if (overhead) this.encounterSeen = { ...overhead, seconds: 0 };
    else if (this.encounterSeen) {
      this.encounterSeen.seconds += dt;
      const { e, seconds } = this.encounterSeen;
      if (seconds > ENCOUNTER_FRAMING.holdSeconds || e.state === 'destroyed' || cinematic || preview || piloting || encounterWeight === 0) this.encounterSeen = null;
      else {
        // The run is copied from step to step: find it as it is now.
        const now = e.id == null ? e : run.recognizers.find((r) => r.id === e.id);
        if (now && -Math.sin(cameraYaw) * (now.x - x) + Math.cos(cameraYaw) * (now.s - s) > -8) overhead = { e: now, distance: Math.hypot(now.x - x, now.s - s) };
        else this.encounterSeen = null;
      }
    }
    const focus = overhead ? (1 - THREE.MathUtils.smoothstep(overhead.distance, ...ENCOUNTER_FRAMING.drawBackMeters))*encounterWeight : 0;
    this.encounterFocus = THREE.MathUtils.lerp(
      this.encounterFocus || 0,
      focus,
      1 - Math.exp(-dt * 2),
    );
    if (preview) {
      this.desired.set(x + 15, 9, -s + 22);
      this.lookDesired.set(x - 5, 5, -s - 22);
    } else {
      // A little extra distance makes room for both the tank and an overhead
      // craft; tilting alone would put Clu below the bottom of the frame.
      const distance = (config.cameraDistance + 32 * this.encounterFocus) + (piloting ? PILOT_CAMERA.extraDistanceMeters : 0);
      this.desired.set(
        x + Math.sin(cameraYaw) * distance,
        config.cameraHeight + ground,
        -s + Math.cos(cameraYaw) * distance,
      );
      this.lookDesired.set(x - Math.sin(cameraYaw) * 30, 5.1 + ground, -s - Math.cos(cameraYaw) * 30);
    }
    if (!preview && this.opening == null && !this.referenceCamera) {
      // Clip the driving endpoint before blending so descent stays continuous near walls.
      clipCameraSegment(this.world,new THREE.Vector3(x,CAMERA_CLEARANCE.anchorHeightMeters+ground,-s),this.desired);
      const distance = AERIAL_CAMERA.distance * aerialScale;
      this.desired.lerp(
        new THREE.Vector3(
          x + Math.sin(cameraYaw) * distance,
          AERIAL_CAMERA.height * aerialScale,
          -s + Math.cos(cameraYaw) * distance,
        ),
        aerialMix,
      );
      this.lookDesired.lerp(new THREE.Vector3(x, 0, -s), aerialMix);
    }
    const blend =
      this.freshCamera || cinematic
        ? 1
        : 1 - Math.exp(-dt * (this.reducedMotion ? 13 : config.cameraLag));
    // Keep chase smoothing independent of the displayed gunner/transition camera.
    // Feeding the blended position back here made exit pitch corrections oscillate.
    this.followPosition.lerp(this.desired, blend);
    this.camera.position.copy(this.followPosition);
    this.look.lerp(this.lookDesired, blend);
    if (!preview && aerialMix === 0) {
      clipCameraSegment(this.world,new THREE.Vector3(x,CAMERA_CLEARANCE.anchorHeightMeters+ground,-s),this.camera.position);
    }
    if (this.opening != null) {
      const t = THREE.MathUtils.smoothstep(this.opening, 0, 1);
      const height = Math.exp(
        THREE.MathUtils.lerp(Math.log(320), Math.log(config.cameraHeight), t),
      );
      const distance = THREE.MathUtils.lerp(500, config.cameraDistance, t);
      this.camera.position.set(
        x + Math.sin(cameraYaw) * distance + 70 * (1 - t),
        height,
        -s + Math.cos(cameraYaw) * distance,
      );
      this.look.set(x - Math.sin(cameraYaw) * 30 * t, 5.1 * t, -s - Math.cos(cameraYaw) * 30 * t);
    }
    if (this.referenceCamera) {
      this.camera.position.copy(this.referenceCamera.position);
      this.look.copy(this.referenceCamera.target);
    }
    const framed = !cinematic && !preview && this.opening == null && !this.referenceCamera;
    if (framed) this.easeEncounter(overhead, x, s, ground, dt);
    const encounterFov = config.fov + 8 * this.encounterFocus + this.encounterWiden * encounterWeight;
    if (framed) {
      this.lookInEncounter(x, s, ground, encounterFov, encounterWeight);
    } else this.camera.lookAt(this.look);
    this.followPosition.copy(this.camera.position);
    this.freshCamera = false;
    if (gunner) {
      // The sight looks along the barrel, from beside the turret pivot. Its place
      // follows where it looks, not the turret: motor correction must not orbit the
      // camera or feed changing parallax back into mouse aim.
      const { pivot, side, forward, height: muzzleHeight } = barrel(run);
      const pose = {
        x: x + Math.cos(yaw) * pivot[0] + Math.sin(yaw) * pivot[2],
        s: s + Math.sin(yaw) * pivot[0] - Math.cos(yaw) * pivot[2],
        y: muzzleHeight + ground,
        yaw: yaw + turretYaw,
      };
      const pitch =
        (previous.aimPitch ?? run.aimPitch) +
        (run.aimPitch - (previous.aimPitch ?? run.aimPitch)) * alpha;
      const aim = this.mouseLook || { yaw: pose.yaw, pitch };
      const level = pose.y;
      pose.x += Math.cos(aim.yaw) * side;
      pose.s += Math.sin(aim.yaw) * side;
      // Shells leave the muzzle ahead at a fixed height, so the line of fire passes above
      // the pivot when aimed down and below it when aimed up (as far as the floor allows).
      pose.y -= Math.min(Math.tan(aim.pitch) * forward, SIGHT_LOWEST_DROP_METERS);
      const obstruction = wallIntersection({ x, s, y: level }, pose, 0.2);
      // (The gunner's sight sits at the turret, so the plinth's slope can't come between.)
      if (obstruction !== null) {
        const t = Math.max(0, obstruction - 0.02);
        pose.x = x + (pose.x - x) * t;
        pose.s = s + (pose.s - s) * t;
        pose.y = level + (pose.y - level) * t;
      }
      this.camera.position.set(pose.x, pose.y, -pose.s);
      this.camera.lookAt(
        pose.x - Math.sin(aim.yaw) * Math.cos(aim.pitch) * 100,
        pose.y + Math.sin(aim.pitch) * 100,
        -pose.s - Math.cos(aim.yaw) * Math.cos(aim.pitch) * 100,
      );
    }
    const zoomTarget = GUNNER.fovs[run.gunnerZoom];
    if (!gunner || this.reducedMotion || this.zoomFov == null) {
      this.zoomFov = zoomTarget;
      this.zoomTarget = zoomTarget;
      this.zoomTransition = null;
    } else if (zoomTarget !== this.zoomTarget) {
      this.zoomTransition = { from: this.zoomFov, elapsed: 0 };
      this.zoomTarget = zoomTarget;
    }
    if (this.zoomTransition) {
      this.zoomTransition.elapsed += dt;
      const t = THREE.MathUtils.smootherstep(
        Math.min(1, this.zoomTransition.elapsed / GUNNER_ZOOM_SECONDS),
        0,
        1,
      );
      this.zoomFov = THREE.MathUtils.lerp(this.zoomTransition.from, zoomTarget, t);
      if (t === 1) this.zoomTransition = null;
    }
    this.camera.far = 12000;
    // High overhead views: push the near plane out with the camera's height. Above
    // the carrier (the highest thing, ~460 m) nothing can be close, and a 0.15 m near
    // plane left ~1 m of depth precision at 1.6 km: the MCP plinth's rim, 0.24 m
    // above the Grid, flickered through the floor.
    this.camera.near = Math.max(CAMERA_NEAR_METERS, (this.camera.position.y - 480) * 0.1);
    this.camera.fov = gunner
      ? this.zoomFov
      : (this.referenceCamera?.fov ??
        (cinematic || this.aerial || preview || this.opening != null ? config.fov : encounterFov));
    this.gunnerOpacity = gunner ? 1 : 0;
    if (this.gunnerTransition) {
      const transition = this.gunnerTransition;
      transition.elapsed += dt;
      const t = THREE.MathUtils.smootherstep(
        Math.min(1, transition.elapsed / GUNNER_TRANSITION_SECONDS),
        0,
        1,
      );
      const origin = transition.position
        .clone()
        .add(new THREE.Vector3(x - transition.x, 0, -s + transition.s));
      this.camera.position.lerpVectors(origin, this.camera.position, t);
      this.camera.quaternion.slerpQuaternions(
        transition.rotation,
        this.camera.quaternion.clone(),
        t,
      );
      this.camera.fov = THREE.MathUtils.lerp(transition.fov, this.camera.fov, t);
      this.gunnerOpacity = THREE.MathUtils.lerp(transition.opacity, gunner ? 1 : 0, t);
      // Hide the exterior model only as the camera enters its volume.
      tankVisible =
        !run.crushed &&
        (Math.hypot(this.camera.position.x - x, this.camera.position.z + s) > 7 ||
          this.camera.position.y > 5 + ground);
      if (t === 1) {
        this.gunnerTransition = null;
        if (gunner) tankVisible = false;
      }
    }
    if(!preview&&!this.referenceCamera){
      const radius=gunner?CAMERA_CLEARANCE.gunnerRadiusMeters:CAMERA_CLEARANCE.radiusMeters;
      const corrected=constrainCamera(this.world,new THREE.Vector3(x,CAMERA_CLEARANCE.anchorHeightMeters+ground,-s),this.camera.position,previousCamera,radius,aerialMix===0&&this.opening===null,this.collisionRecovery,dt,!gunner&&aerialMix===0&&this.opening==null);
      const look=()=>framed?this.lookInEncounter(x,s,ground,encounterFov,encounterWeight):this.camera.lookAt(this.look);
      if(corrected&&!gunner&&!this.gunnerTransition)look();
      // Keep the follow camera above raised ground behind the tank (the plinth's slope).
      if(!gunner){const floor=groundAt(this.world,this.camera.position.x,-this.camera.position.z,run.raised?this.camera.position.y:null)+CAMERA_GROUND_CLEARANCE;if(this.camera.position.y<floor){this.camera.position.y=floor;if(!this.gunnerTransition)look();}}
      if(!gunner&&!this.gunnerTransition)this.followPosition.copy(this.camera.position);
    }
    this.camera.updateProjectionMatrix();
    // Apply only to the final camera orientation: no drift in follow smoothing or aim.
    // Simulation time freezes the vibration on pause; impact decays in ~0.4 seconds.
    if (!preview && !this.referenceCamera && !this.reducedMotion) {
      const strength =
        (run.impact ** 1.5 * Math.tan((this.camera.fov * Math.PI) / 360)) /
        Math.tan((config.fov * Math.PI) / 360);
      const t = run.time;
      this.camera.rotateX(
        strength * IMPACT_SHAKE.pitch * (Math.sin(t * 83) + 0.35 * Math.sin(t * 139)),
      );
      this.camera.rotateY(
        strength * IMPACT_SHAKE.yaw * (Math.sin(t * 109) + 0.3 * Math.cos(t * 173)),
      );
      this.camera.rotateZ(strength * IMPACT_SHAKE.roll * Math.sin(t * 97));
    }
    this.gunScreen = null;
    if (gunner && this.mouseLook) {
      this.camera.updateMatrixWorld();
      const heading = yaw + turretYaw;
      const pitch =
        (previous.aimPitch ?? run.aimPitch) +
        (run.aimPitch - (previous.aimPitch ?? run.aimPitch)) * alpha;
      const d = new THREE.Vector3(
        -Math.sin(heading) * Math.cos(pitch),
        Math.sin(pitch),
        -Math.cos(heading) * Math.cos(pitch),
      );
      // Mark where the offset barrel's line of fire reaches the aim dot's range, so the
      // two markers meet exactly when the turret is on target, near or far.
      const muzzle = cannonPose({ ...run, x, s, yaw, turretYaw });
      this.gunScreen = d
        .multiplyScalar(this.mouseLook.range ?? 1000)
        .add(new THREE.Vector3(muzzle.x, muzzle.y, -muzzle.s))
        .project(this.camera);
    }
    return { tankVisible };
  }
}
