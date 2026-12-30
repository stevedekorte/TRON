import {KeyTranslator} from './key-bindings.js';
/** Held manual channels and owned browser listeners. Application actions remain callbacks. */
export class InputController {
  constructor() {
    this.keys = new Set();
    this.touchKeys = new Set();
    this.gamepadKeys = new Set();
    this.gamepadAxes = {};
    // Physical key → the canonical code it was translated to (custom bindings).
    this.translator = new KeyTranslator();
    this.cleanups = [];
    this.clear();
  }
  listen(object, event, handler, options) {
    object.addEventListener(event, handler, options);
    this.cleanups.push(() => object.removeEventListener(event, handler, options));
  }
  clearKeys(){this.keys.clear();this.translator?.clear();this.touchKeys.clear();this.gamepadKeys.clear();this.gamepadAxes={};this.touchAxes={};this.turretCenterChord=false;}
  clear() {
    this.clearKeys();
    this.mouseFire = false;
    this.fireQueued = false;
    this.leaveQueued = false;
    this.takeQueued = false;
    this.cycleTurns = [];
    this.cycleReverseQueued = false;
    this.mouseTarget = null;
  }
  // force: a sidestep's return turn must never be dropped by the two-turn cap.
  queueCycleTurn(turn,pendingTurns=0,force=false){
    if(force||this.cycleTurns.length+pendingTurns<2)this.cycleTurns.push(Math.sign(turn));
  }
  release(key){
    this.keys.delete(key);
    if(!this.keys.has('KeyJ')&&!this.keys.has('KeyL'))this.turretCenterChord=false;
  }
  /** keepTurn: the queued cycle turn was not used this step (multiplayer spacing). */
  consume({keepTurn=false}={}) {
    this.fireQueued = false;
    this.leaveQueued = false;
    this.takeQueued = false;
    if(!keepTurn)this.cycleTurns.shift();
    this.cycleReverseQueued = false;
    this.mouseTarget = null;
  }
  command(run, { mouseLook, mouseTarget } = {}) {
    const held = (...keys) => keys.some((key) => this.keys.has(key)||this.touchKeys.has(key)||this.gamepadKeys.has(key));
    const road=run.playerVehicle==='cycle'&&run.cycleRace?.cycles[run.cycleRace.playerId]?.escaped;
    return {
      cycleTurn:this.cycleTurns[0]??0,
      cycleRoad:road?{cruise:true,speedAdjust:Number(held('KeyW','ArrowUp')),reverse:this.cycleReverseQueued,turbo:(held('KeyW','ArrowUp')||held('ShiftLeft','ShiftRight'))&&!held('KeyS','ArrowDown'),brake:held('KeyS','ArrowDown'),steer:Number(held('KeyD','ArrowRight'))-Number(held('KeyA','ArrowLeft'))}:{},
      cycleTurbo:run.playerVehicle==='cycle'&&held('KeyW','ArrowUp')&&!held('KeyS','ArrowDown'),
      cycleSlow:run.playerVehicle==='cycle'&&held('KeyS','ArrowDown'),
      throttle: held('KeyS', 'ArrowDown')
        ? -1
        : (held('KeyW','ArrowUp') ? 1 : this.gamepadAxes.throttle || Number(run.cruiseThrottle)),
      steer: (Number(held('KeyD', 'ArrowRight')) - Number(held('KeyA', 'ArrowLeft'))) || this.gamepadAxes.steer || 0,
      mouseTarget: mouseLook ? mouseTarget : this.mouseTarget,
      firePressed: this.fireQueued,
      fire: held('Space') || this.mouseFire || this.fireQueued,
      turret: this.turretCenterChord?0:(Number(held('KeyL')) - Number(held('KeyJ'))) || this.gamepadAxes.turret || this.touchAxes.turret || 0,
      aimPitch: run.gunner ? (Number(held('KeyI')) - Number(held('KeyK'))) || this.gamepadAxes.aimPitch || this.touchAxes.aimPitch || 0 : 0,
      // Flying a stolen Recognizer: climb and descend on the aim keys; leave it with E.
      lift: run.pilot ? (Number(held('KeyI')) - Number(held('KeyK'))) || this.gamepadAxes.aimPitch || 0 : 0,
      strafe: run.pilot ? (Number(held('KeyL')) - Number(held('KeyJ'))) || this.gamepadAxes.turret || 0 : 0,
      leaveCraft: held('KeyE') || this.leaveQueued,
      // From a landed Recognizer, take over a sleeping tank with Enter (tank-takeover.js).
      takeCraft: this.takeQueued,
    };
  }
  dispose() {
    for (const remove of this.cleanups.splice(0)) remove();
    this.clear();
  }
}
