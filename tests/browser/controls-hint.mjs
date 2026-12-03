// An unwired key during play brings back "Y / CONTROLS" for a few seconds; a
// wired key does not.
import {chromium} from '@playwright/test';
import assert from 'node:assert/strict';
const base=process.env.TRON_URL||'http://localhost:5173/';
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--mute-audio']});
try{
 const page=await browser.newPage({viewport:{width:1280,height:720}}),errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/api/**',r=>r.fulfill({status:503,body:'{}'}));
 await page.goto(base+'?runSeed=1982&cycleRenderer=normal');
 await page.waitForFunction(()=>window.__tron&&!document.querySelector('#start-cycles').disabled,null,{timeout:120000});
 await page.locator('#start-cycles').click();
 await page.waitForFunction(()=>__tron.state.cycleRace?.phase==='racing'&&!__tron.state.arenaWaiting,null,{timeout:120000});
 const shown=()=>page.locator('#controls-prompt').isVisible();
 // The start-of-match hint hides after 5 s of play.
 await page.waitForFunction(()=>document.querySelector('#controls-prompt').hidden,null,{timeout:20000});
 await page.keyboard.press('KeyU');await page.waitForTimeout(300);assert.equal(await shown(),false,'a wired key (half glance) does not');
 await page.keyboard.press('KeyZ');await page.waitForTimeout(300);assert.equal(await shown(),true,'an unwired key shows the hint');
 assert.equal(await page.locator('#controls-prompt').textContent(),'Y / CONTROLS');
 await page.waitForFunction(()=>document.querySelector('#controls-prompt').hidden,null,{timeout:8000});
 await page.keyboard.press('ShiftLeft');await page.keyboard.down('Meta');await page.keyboard.press('KeyG');await page.keyboard.up('Meta');
 await page.waitForTimeout(300);assert.equal(await shown(),false,'modifiers and shortcuts do not');
 assert.deepEqual(errors,[]);
 console.log('Unwired keys bring back the controls hint; wired keys and shortcuts do not.');
}finally{await browser.close();}
