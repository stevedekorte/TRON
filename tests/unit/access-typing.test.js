import test from 'node:test';
import assert from 'node:assert/strict';
import {existsSync} from 'node:fs';
import {ACCESS_TYPING,typedSounds} from '../../src/audio/access-typing.js';
import {HumanTerminalPrinter} from '../../src/ui/terminal.js';
const kinds=s=>s.map(x=>x.name.split('-')[1]).join();
test('each character beeps, now and then with a key under it; the space bar and Return only click',()=>{
 assert.equal(kinds(typedSounds('A',{},()=>.9)),'beep');assert.equal(kinds(typedSounds('A',{},()=>.1)),'beep,click');
 for(const blank of [' ','\n'])assert.equal(kinds(typedSounds(blank,{},()=>.9)),'click');
 const last={};let before='';for(let i=0;i<200;i++){const name=typedSounds('A',last)[0].name;assert.notEqual(name,before);before=name;}
});
test('all its samples are there',()=>{for(const n of [...ACCESS_TYPING.beeps,...ACCESS_TYPING.clicks])assert.ok(existsSync(`public/assets/audio/${n}.wav`),n);});
test('the access text tells of every character once, in order',()=>{
 let now=0;const node=()=>({replaceChildren(){},appendChild(){}}),output={...node(),ownerDocument:{createElement:node,createTextNode:()=>({})}},typed=[];
 const p=new HumanTerminalPrinter(output,'CODE 6\nTO',{clock:()=>now,onType:c=>typed.push(c)});p.start();
 for(let i=0;i<400&&p.active;i++){now+=16;p.update();}
 assert.equal(typed.join(''),'CODE 6\nTO');
});
