// A browser without Web Audio (no AudioContext): the game starts and plays silently
// instead of throwing "Can't find variable: AudioContext" on the first gesture.
import {chromium} from '@playwright/test';
import assert from 'node:assert/strict';
const base=process.env.TRON_URL||'http://localhost:5173/';
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--mute-audio']});
try{
 const page=await browser.newPage({viewport:{width:1280,height:720}}),errors=[],reports=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/api/**',r=>{if(/api\/errors/.test(r.request().url()))reports.push(r.request().postData());r.fulfill({status:503,body:'{}'});});
 await page.addInitScript(()=>{delete window.AudioContext;delete window.webkitAudioContext;delete window.OfflineAudioContext;});
 await page.goto(base);
 await page.waitForFunction(()=>window.__tron&&!document.querySelector('#start-cycles').disabled,null,{timeout:120000});
 assert.equal(await page.evaluate(()=>typeof AudioContext),'undefined');
 await page.locator('#start-cycles').click();
 await page.waitForFunction(()=>__tron.state.cycleRace?.phase==='racing',null,{timeout:120000});
 await page.keyboard.press('KeyM');await page.waitForTimeout(1500);
 console.log({errors,reports:reports.length});
 assert.deepEqual(errors,[]);assert.equal(reports.length,0,'no error reports');
 console.log('No Web Audio: the cycles race starts silently with no errors.');
}finally{await browser.close();}
