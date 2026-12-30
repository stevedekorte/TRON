// Menu shader warm-up: nothing compiles while the menu is in use; once idle,
// the cycle shaders (and POV-Ray cycles) compile, and spawn-in then compiles
// at most the two per-race cycle materials.
import {chromium,firefox} from '@playwright/test';
import assert from 'node:assert/strict';
const base=(process.env.TRON_URL||'http://127.0.0.1:5173/')+'?warmup=menu';   // only this path waits for an idle menu; boot is the default
const browser=process.env.TRON_BROWSER==='firefox'?await firefox.launch({headless:true}):await chromium.launch({channel:'chrome',headless:true,args:['--mute-audio']});
try{
 const page=await browser.newPage({viewport:{width:1280,height:720}}),errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/api/**',r=>r.fulfill({status:503,body:'{}'}));
 await page.goto(base);
 await page.waitForFunction(()=>window.__tron&&window.__tronMenuWarmup&&!document.querySelector('#start-cycles').disabled,null,{timeout:120000});
 // Keep using the menu: the mouse moves every 400 ms for 4 s.
 for(let i=0;i<10;i++){await page.mouse.move(300+i*20,300);await page.waitForTimeout(400);}
 assert.equal((await page.evaluate(()=>__tronMenuWarmup.summary())).compiled,0,'nothing compiles while the menu is in use');
 await page.waitForFunction(()=>__tronMenuWarmup.summary().complete,null,{timeout:60000});
 const warm=await page.evaluate(()=>__tronMenuWarmup.summary());console.log('warm-up:',warm);
 assert(warm.compiled>0);
 const before=await page.evaluate(()=>{const r=__tron.getView?.()?.renderer??__tronMenuWarmup.getView().renderer;window.__r=r;window.__before=new Set(r.info.programs.map(p=>p.cacheKey));return r.info.programs.length;});
 await page.locator('#start-cycles').click();
 await page.waitForFunction(()=>__tron.state.cycleRace?.phase==='racing',null,{timeout:120000});
 await page.waitForTimeout(3000);
 const added=await page.evaluate(()=>window.__r.info.programs.filter(p=>!window.__before.has(p.cacheKey)).map(p=>p.name||'(shader)'));
 console.log('programs before start:',before,'compiled at spawn-in:',added);
 assert(added.length<=2,'spawn-in compiles at most the per-race cycle materials');
 assert.deepEqual(errors,[]);
 console.log('Menu warm-up waits for idle, completes, and leaves spawn-in with little to compile.');
}finally{await browser.close();}
