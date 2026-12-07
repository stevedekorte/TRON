import test from 'node:test';
import assert from 'node:assert/strict';
import {CycleVoices,CYCLE_SOUND} from '../../src/audio/cycle-voices.js';
import {LIGHT_CYCLES as C} from '../../shared/simulation/config/light-cycles.js';
test('outside the arena the engine follows road speed down to silence at a standstill',()=>{
 const sounds=new CycleVoices({currentTime:0},null,{'cycle-drive':true});
 const engine={pitch:null,gain:null};
 sounds.voice=function(name,gain,position,loop=false,bike=null){
  const v={bike,positionWorld:position,position(p){this.positionWorld=p;},emitter:{gain:{gain:{setTargetAtTime(x){engine.gain=x;}}}},source:{loop,playbackRate:{setTargetAtTime(x){engine.pitch=x;}}}};
  this.voices.add(v);return v;
 };
 sounds.stop=function(voice){this.voices.delete(voice);};
 const b={id:0,team:0,alive:true,escaped:true,x:0,z:0,previousX:0,previousZ:0,yaw:0,speedMultiplier:1};
 const r={round:0,phase:'racing',time:0,site:{x:0,s:0},playerId:0,arenaPaused:true,cycles:[b],crashes:[]};
 const at=speed=>{b.speedMultiplier=speed/C.speedMetersPerSecond;sounds.update(r,true,null);return {...engine};};
 const cruise=at(C.speedMetersPerSecond),slow=at(5),stopped=at(0);
 assert.equal(cruise.pitch,1);assert.equal(cruise.gain,CYCLE_SOUND.driveGain);
 assert(slow.pitch<cruise.pitch&&slow.gain<cruise.gain&&slow.gain>0);
 assert.equal(stopped.gain,0);assert.equal(stopped.pitch,CYCLE_SOUND.roadIdlePitch);
});
