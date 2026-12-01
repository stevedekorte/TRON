// Windows boot warm-up (forced with ?warmup=boot): the light-cycle shaders and
// POV-Ray cycles compile behind the loading terminal, with their own status
// line, so the menu does no compiling and spawn-in has little left.
// TRON_BROWSER=firefox for Firefox.
import {chromium,firefox} from '@playwright/test';
import assert from 'node:assert/strict';
const base=process.env.TRON_URL||'http://localhost:5173/';
const browser=process.env.TRON_BROWSER==='firefox'?await firefox.launch({headless:true}):await chromium.launch({channel:'chrome',headless:true,args:['--mute-audio']});
try{
 const page=await browser.newPage({viewport:{width:1280,height:720}}),errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/api/**',r=>r.fulfill({status:503,body:'{}'}));
 await page.goto(base+'?warmup=boot');
 const statuses=new Set();
 const watch=setInterval(()=>page.locator('#boot-status').textContent().then(t=>statuses.add(t)).catch(()=>{}),100);
 await page.waitForFunction(()=>window.__tron&&window.__tronMenuWarmup&&!document.querySelector('#start-cycles').disabled,null,{timeout:180000});
 clearInterval(watch);
 const warm=await page.evaluate(()=>__tronMenuWarmup.summary());console.log('boot warm-up:',warm);
 console.log('boot status lines seen:',[...statuses].filter(s=>/SHADER/.test(s)));
 assert.equal(warm.boot,true);assert.equal(warm.complete,true,'finished before the menu');
 assert(warm.compiled>0);
 assert([...statuses].some(s=>/LIGHT CYCLE SHADERS/.test(s)),'the loading terminal names the step');
 const before=await page.evaluate(()=>{const r=__tronMenuWarmup.getView().renderer;window.__r=r;window.__before=new Set(r.info.programs.map(p=>p.cacheKey));return r.info.programs.length;});
 await page.locator('#start-cycles').click();
 await page.waitForFunction(()=>__tron.state.cycleRace?.phase==='racing',null,{timeout:120000});
 await page.waitForTimeout(3000);
 const added=await page.evaluate(()=>window.__r.info.programs.filter(p=>!window.__before.has(p.cacheKey)).length);
 console.log('programs before start:',before,'compiled at spawn-in:',added);
 assert(added<=2,'spawn-in compiles at most the per-race cycle materials');
 assert.deepEqual(errors,[]);
 console.log('Boot warm-up compiles behind the loading terminal.');
}finally{await browser.close();}
