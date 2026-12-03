import {chromium} from '@playwright/test';
import assert from 'node:assert/strict';
const browser=await chromium.launch({channel:process.env.TRON_BROWSER_CHANNEL||'chrome',headless:true,args:['--mute-audio']});
try{
 const page=await browser.newPage({viewport:{width:1440,height:900}}),errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.addInitScript(()=>{window.__sampleStarts=[];const nativeStart=AudioBufferSourceNode.prototype.start;AudioBufferSourceNode.prototype.start=function(...args){window.__sampleStarts.push({duration:this.buffer?.duration,time:performance.now()});return nativeStart.apply(this,args);};const NativeAudio=window.Audio;window.__testAudio=[];window.Audio=class extends NativeAudio{constructor(...args){super(...args);window.__testAudio.push(this);}};});
 await page.goto(process.env.TRON_URL||'http://127.0.0.1:5173');await page.waitForFunction(()=>!document.querySelector('#start').disabled);await page.locator('#start').click();await page.waitForFunction(()=>__tron.state.mode==='running',null,{timeout:60000});
 const kill=()=>page.evaluate(()=>{const r=__tron.state;__tron.place({x:-5000,s:-5000,speed:0,health:1,recognizers:r.recognizers.map(e=>({...e,state:'destroyed'})),enemyTanks:r.enemyTanks.map(e=>({...e,state:'destroyed'})),projectiles:[{x:-5000,y:2.3,s:-5003.6,vx:0,vs:165,vy:0,life:2,faction:'enemy',owner:100}]});});
 await page.keyboard.up('KeyW');await kill();
 await page.waitForFunction(()=>__tron.state.crushed);assert.equal(await page.evaluate(()=>__tron.state.mode),'running');
 await page.waitForTimeout(450);const early=await page.evaluate(()=>__tron.state.music);assert.ok(!early.paused&&early.gain>0&&early.gain<.55);
 await page.waitForFunction(()=>!document.querySelector('#death-fade').hidden);const late=await page.evaluate(()=>__tron.state.music);assert.ok(!late.paused&&late.gain<early.gain); const alpha=await page.locator('#death-fade').evaluate(e=>Number(e.style.opacity));assert.ok(alpha>0&&alpha<1);
 await page.waitForFunction(()=>__tron.state.mode==='ready');await page.waitForTimeout(600);await page.waitForFunction(()=>__tron.state.music.track==='terminal'&&!__tron.state.music.paused&&__tron.state.music.time>0);assert.ok(decodeURIComponent(await page.evaluate(()=>__tron.state.music.src)).includes('Only Solutions'));
 assert.equal(await page.locator('#terminal-text').textContent(),'ILLEGAL CODE\nCLU PROGRAM DETACHED FROM SYSTEM');assert.equal(await page.locator('#hud').isVisible(),false);
 // No credits: the message, then TRY AGAIN (selected) and RETURN TO PROGRAMS.
 assert.equal(await page.locator('#end-tribute').isVisible(),false);assert.equal(await page.locator('#terminal-actions').isVisible(),false);
 assert.equal(await page.locator('#detached-actions').isVisible(),true);assert.equal(await page.locator('#detached-retry').getAttribute('aria-pressed'),'true');
 assert.equal(await page.locator('#detached-retry .menu-marker').evaluate(e=>getComputedStyle(e).visibility),'visible');assert.equal(await page.locator('#detached-home .menu-marker').evaluate(e=>getComputedStyle(e).visibility),'hidden');
 assert.equal(await page.locator('#detached-retry').evaluate(e=>getComputedStyle(e).fontSize),await page.locator('#terminal-text').evaluate(e=>getComputedStyle(e).fontSize));
 assert.equal(await page.locator('#game').evaluate(e=>getComputedStyle(e).visibility),'hidden');await page.screenshot({path:'test-results/cycles/death-terminal/death-terminal.png'});
 await page.waitForTimeout(3000);assert.equal(await page.evaluate(()=>__tron.state.mode),'ready');assert.equal(await page.locator('#tribute-text').textContent(),'');
 await page.keyboard.press('ArrowDown');assert.equal(await page.locator('#detached-home').getAttribute('aria-pressed'),'true');
 await page.keyboard.press('ArrowUp');assert.equal(await page.locator('#detached-retry').getAttribute('aria-pressed'),'true');
 // TRY AGAIN: the access request types, then a fresh Clu run.
 await page.keyboard.press('Enter');await page.waitForFunction(()=>__tron.state.mode==='entering');assert.equal(await page.evaluate(()=>__tron.state.crushed),false);assert.equal(await page.locator('#detached-actions').isVisible(),false);
 await page.waitForFunction(()=>document.querySelector('#terminal-text').textContent.startsWith('REQUEST ACCESS'));
 await page.waitForFunction(()=>__tron.state.mode==='running',null,{timeout:30000});assert.equal(await page.locator('#death-fade').isVisible(),false);assert.ok(Math.abs(await page.evaluate(()=>__tron.state.music.gain)-.55)<1e-6);assert.equal(await page.evaluate(()=>__tron.state.music.track),'gameplay');
 // RETURN TO PROGRAMS from a second death.
 await kill();await page.waitForFunction(()=>__tron.state.mode==='ready'&&!document.querySelector('#detached-actions').hidden,null,{timeout:30000});
 await page.keyboard.press('KeyS');await page.keyboard.press('Enter');
 await page.waitForFunction(()=>document.querySelector('#terminal-text').textContent.startsWith('ENCOM SYSTEM'));assert.equal(await page.locator('#detached-actions').isVisible(),false);assert.equal(await page.locator('#terminal-actions').isVisible(),true);assert.deepEqual(errors,[]);
 console.log('Fatal hit shows breakup, fades to the detached message without credits, TRY AGAIN restarts Clu, RETURN TO PROGRAMS goes home.');
}finally{await browser.close();}
