// Keys that do nothing in the current game bring back the "Y / CONTROLS" hint.
import test from 'node:test';
import assert from 'node:assert/strict';
import {unwiredKey} from '../../src/ui/controls-hint.js';
const key=(code,mods={})=>({code,ctrlKey:false,metaKey:false,altKey:false,shiftKey:false,...mods});

test('wired keys never show the hint; unwired ones do, per game',()=>{
 for(const code of ['KeyW','ArrowLeft','KeyQ','KeyE','KeyJ','KeyU','KeyI','KeyP','KeyV','KeyY','Enter','Escape'])assert.equal(unwiredKey(key(code),'cycle'),false,code);
 for(const code of ['KeyZ','KeyG','Digit1','Space','KeyF','Slash'])assert.equal(unwiredKey(key(code),'cycle'),true,code);
 for(const code of ['Space','KeyF','KeyJ','KeyI','KeyO','ArrowUp'])assert.equal(unwiredKey(key(code),'tank'),false,code);
 for(const code of ['KeyQ','KeyE','KeyZ','KeyM'])assert.equal(unwiredKey(key(code),'tank'),true,code);
});

test('modifiers, function keys, shortcuts and shifted commands never show it',()=>{
 for(const code of ['ShiftLeft','ControlRight','AltLeft','MetaLeft','CapsLock','F5','F11','AudioVolumeUp','PrintScreen'])assert.equal(unwiredKey(key(code),'cycle'),false,code);
 assert.equal(unwiredKey(key('KeyC',{metaKey:true}),'cycle'),false,'Cmd-C');
 assert.equal(unwiredKey(key('KeyR',{ctrlKey:true}),'tank'),false,'Ctrl-R');
 assert.equal(unwiredKey(key('KeyR',{shiftKey:true}),'cycle'),false,'Shift-R renderer');
 assert.equal(unwiredKey(key('KeyR'),'cycle'),true,'plain R does nothing');
});
