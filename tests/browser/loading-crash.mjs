// A graphics driver that fails while the shaders compile at startup: the page reloads
// itself, then starts gently (no warm-up, low quality) instead of failing again. And a
// model download that is cut off is retried. Needs the dev server: npm run dev.
import assert from 'node:assert/strict';
import {chromium} from '@playwright/test';
const base=process.env.TRON_URL||'http://127.0.0.1:5173/';
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--mute-audio']});
const ready=page=>page.waitForFunction(()=>window.__tron&&!document.querySelector('#start').disabled,null,{timeout:60000});
async function crash(){
 const context=await browser.newContext({viewport:{width:800,height:450}}),page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto(base);
 await page.waitForFunction(()=>window.__tronMenuWarmup?.stats.compiled>5,null,{timeout:60000,polling:20});
 const reloaded=page.waitForEvent('load',{timeout:20000});
 await page.evaluate(()=>document.querySelector('#game').getContext('webgl2').getExtension('WEBGL_lose_context').loseContext());
 await reloaded;await ready(page);
 const state=await page.evaluate(()=>({warm:__tronMenuWarmup.summary(),start:__tronMenuWarmup.getView().quality.startLevel,cycles:__tron.state.cycleRendererMode}));
 assert.equal(state.warm.compiled,0);assert.equal(state.warm.stopped,'earlier crash');assert.equal(state.start.ratio,1);assert.equal(state.start.samples,0);assert.equal(state.cycles,'normal');
 await page.locator('#start-cycles').click();
 await page.waitForFunction(()=>__tron.state.cycleRace?.phase==='racing',null,{timeout:60000});
 assert.deepEqual(errors,[]);console.log('A driver crash while loading: one reload, then a gentle start that plays.');await context.close();
}
async function dropped(){
 const page=await browser.newPage({viewport:{width:800,height:450}});let cut=0,asked=0;
 await page.route(/recognizer[^/]*\.glb/i,r=>{asked++;return cut++?r.continue():r.abort('connectionreset');});
 await page.goto(base);await ready(page);assert(asked>=2,`asked ${asked} times`);
 console.log('A model download that was cut off is retried.');await page.close();
}
try{await Promise.all([crash(),dropped()]);}finally{await browser.close();}
