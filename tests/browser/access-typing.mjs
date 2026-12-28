// TRY AGAIN types the access text with Flynn's typing sounds, and mute silences it.
import {chromium} from '@playwright/test';
import assert from 'node:assert/strict';
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--mute-audio']});
try{
 const page=await browser.newPage({viewport:{width:960,height:540}}),errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.addInitScript(()=>{
  window.__started=[];const start=AudioBufferSourceNode.prototype.start;
  AudioBufferSourceNode.prototype.start=function(...a){if(this.buffer?.duration<.08&&this.buffer.duration>.01)window.__started.push({at:performance.now(),seconds:this.buffer.duration});return start.apply(this,a);};
 });
 await page.goto('http://127.0.0.1:5173/?analytics=off');
 await page.waitForFunction(()=>window.__tron&&!document.querySelector('#start').disabled,null,{timeout:60000});
 await page.locator('#start').click();await page.waitForFunction(()=>window.__tron.state.mode==='running',null,{timeout:30000});
 const again=async()=>{
  await page.evaluate(()=>window.__tron.place({health:0,crushed:true}));
  await page.waitForSelector('#detached-retry:visible',{timeout:20000});
  await page.evaluate(()=>{window.__started.length=0;window.__clicks=window.__tron.state.terminalClicks;});
  await page.locator('#detached-retry').click();
  await page.waitForFunction(()=>document.body.classList.contains('access-transition'),null,{timeout:20000});
  return page.evaluate(()=>({typed:window.__tron.state.terminalClicks-window.__clicks,sounds:window.__started.length,span:window.__started.length?window.__started.at(-1).at-window.__started[0].at:0,text:document.querySelector('#terminal-text').textContent}));
 };
 const heard=await again();console.log(heard);
 assert.equal(heard.text,'REQUEST ACCESS TO CLU PROGRAM\nCODE 6 PASSWORD TO MEMORY 0222');
 assert.equal(heard.typed,heard.text.length);
 assert.ok(heard.sounds>=heard.text.length&&heard.sounds<heard.text.length*1.8);
 await page.waitForFunction(()=>window.__tron.state.mode==='running',null,{timeout:30000});
 await page.locator('#sound').evaluate(e=>e.click());
 const muted=await again();console.log(muted);assert.equal(muted.sounds,0);
 assert.deepEqual(errors,[]);
}finally{await browser.close();}
