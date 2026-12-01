// Performance report: a freeze during a cycles race is noticed; the question waits
// for a pause, shows exactly what would be sent, sends it only on SEND, and
// "No thanks" is remembered across visits.
import {chromium,firefox} from '@playwright/test';
import assert from 'node:assert/strict';
const base=(process.env.TRON_URL||'http://localhost:5173/')+'?performanceWatch=1';
// TRON_BROWSER=firefox runs the same check in Playwright Firefox.
const browser=process.env.TRON_BROWSER==='firefox'?await firefox.launch({headless:true}):await chromium.launch({channel:'chrome',headless:true,args:['--mute-audio']});
const shots=process.env.TRON_SHOTS;
try{
 const context=await browser.newContext({viewport:{width:1280,height:720}}),errors=[];
 const page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/api/**',r=>r.fulfill({status:503,body:'{}'}));
 async function freezeInRace(){
  await page.goto(base);
  await page.waitForFunction(()=>window.__tron&&!document.querySelector('#start-cycles').disabled,null,{timeout:120000});
  await page.locator('#start-cycles').click();
  await page.waitForFunction(()=>__tron.state.cycleRace?.phase==='racing'&&__tron.getView?.()?.cameraRig?.cycleOpening==null||__tron.state.cycleRace?.phase==='racing',null,{timeout:120000});
  await page.waitForTimeout(4000);
  assert.equal(await page.locator('#performance-prompt').count(),0,'no question during play');
  await page.evaluate(()=>{const end=performance.now()+700;while(performance.now()<end);}); // a 0.7 s freeze
  await page.waitForTimeout(500);
  assert.equal(await page.locator('#performance-prompt').count(),0,'still waits while racing');
  await page.keyboard.press('Escape');
 }
 await freezeInRace();
 await page.waitForSelector('#performance-prompt',{timeout:10000});
 if(shots)await page.screenshot({path:shots+'/performance-question.png'});
 assert.equal(await page.evaluate(()=>document.activeElement?.id),'performance-prompt','no button starts focused');
 await page.locator('#performance-prompt [data-action="details"]').click();
 const preview=JSON.parse(await page.locator('#performance-prompt pre').textContent());
 if(shots)await page.screenshot({path:shots+'/performance-prompt.png'});
 console.log('preview message:',preview.message);
 console.log('stalls:',JSON.stringify(preview.metrics.stalls),'gpuClass:',preview.metrics.gpuClass,'povPrepare:',JSON.stringify(preview.metrics.povPrepare));
 const stall=preview.metrics.stalls.find(s=>s.phase==='cycle-racing'&&s.ms>=650); // the injected freeze; others may be real
 assert.equal(preview.kind,'performance');assert(preview.metrics.reasons.includes('freeze'));
 assert(stall,'the injected freeze is recorded while racing');
 // Enter answers the pause menu (continue playing); it must not send the report.
 await page.keyboard.press('Enter');await page.waitForFunction(()=>!document.querySelector('#exit-confirm')?.open);await page.waitForTimeout(300);
 assert.equal(await page.evaluate(()=>window.__tronPerformanceReport??null),null,'nothing sent before SEND');
 assert.equal(await page.evaluate(()=>document.querySelector('#performance-prompt').matches(':modal')),false,'stops blocking play once the pause menu closes');
 await page.locator('#performance-prompt [data-action="send"]').click();
 await page.waitForFunction(()=>/REPORT SENT/i.test(document.querySelector('#performance-prompt')?.textContent||''));
 const sent=await page.evaluate(()=>window.__tronPerformanceReport);
 assert.equal(sent.message,preview.message);assert.deepEqual(JSON.parse(sent.metrics),preview.metrics,'sends exactly what was shown');
 // A second visit asks again; "No thanks" is remembered after that.
 await freezeInRace();
 await page.waitForSelector('#performance-prompt',{timeout:10000});
 await page.locator('#performance-prompt [data-action="decline"]').click();
 assert.equal(await page.locator('#performance-prompt').count(),0);
 await freezeInRace();await page.waitForTimeout(2000);
 assert.equal(await page.locator('#performance-prompt').count(),0,'declined: not asked again');
 assert.deepEqual(errors,[]);
 console.log('Freeze noticed; question waits for a pause; SEND sends the previewed report; No thanks is remembered.');
}finally{await browser.close();}
