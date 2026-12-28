import test from 'node:test';
import assert from 'node:assert/strict';
import {controlsHelpGroups,controlsHelpText} from '../../src/ui/controls-help.js';

const headings=groups=>groups.map(group=>group[0]);

test('controls help: the cycle and tank panels have their own groups, controller and home last',()=>{
 const cycle=controlsHelpGroups({cycle:true});
 assert.deepEqual(headings(cycle),['DRIVING','CAMERA','AFTER DEATH','RENDERING','CONTROLLER (STANDARD MAPPING)','GAME']);
 assert.ok(cycle[0].includes('HOLD Q/E / SIDESTEP LEFT/RIGHT'));
 assert.ok(controlsHelpGroups({cycle:true,road:true})[0].includes('S OR DOWN / BRAKE / REVERSE'));
 const tank=controlsHelpGroups({cycle:false});
 assert.deepEqual(headings(tank),['DRIVING','WEAPONS','CAMERA','BIT','WHEN CLOAKED','FLYING A RECOGNIZER','CONTROLLER (STANDARD MAPPING)','GAME']);
 assert.ok(tank.at(-2).includes('LEFT STICK / TURRET + GUNNER AIM'));
 assert.deepEqual(tank.at(-1),['GAME','ESC / HOME','CONTROLS ON THE PROGRAM MENU / CHANGE KEYS']);
});

test('controls help: touch groups come first on the device that has them',()=>{
 assert.equal(controlsHelpGroups({cycle:false,board:true})[0][0],'TOUCH CONTROLS');
 assert.notEqual(controlsHelpGroups({cycle:true,board:true})[0][0],'TOUCH CONTROLS');
 const mobileCycle=controlsHelpGroups({cycle:true,mobile:true});
 assert.equal(mobileCycle[0][0],'TOUCH CONTROLS');
 assert.deepEqual(mobileCycle.at(-1),['GAME','MENU / HOME']);
 assert.ok(headings(controlsHelpGroups({cycle:true,multiplayer:true})).includes('ROSTER'));
 assert.ok(!headings(controlsHelpGroups({cycle:false,multiplayer:true})).includes('ROSTER'));
});

test('controls help text: a line per entry, a blank line between groups',()=>{
 assert.equal(controlsHelpText([['A','1','2'],['B','3']]),'A\n1\n2\n\nB\n3');
});
