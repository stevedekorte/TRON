// WebGL failures at startup: an Apple browser with WebGL off entirely (Lockdown Mode)
// gets per-site exception instructions; a browser that refuses only the preferred
// context settings still starts the game on the simpler fallback.
import {chromium} from '@playwright/test';
import assert from 'node:assert/strict';
const base=process.env.TRON_URL||'http://localhost:5173/';
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--mute-audio']});
try{
 const iphone='Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.7 Mobile/15E148 Safari/604.1';
 const locked=await browser.newContext({userAgent:iphone,viewport:{width:1280,height:720}});
 await locked.addInitScript(()=>{const get=HTMLCanvasElement.prototype.getContext;HTMLCanvasElement.prototype.getContext=function(type,...a){return /webgl/.test(type)?null:get.call(this,type,...a);};});
 const page=await locked.newPage();await page.route('**/api/**',r=>r.fulfill({status:503,body:'{}'}));
 await page.goto(base);
 await page.waitForFunction(()=>/Lockdown|WebGL/.test(document.querySelector('#error-message')?.textContent||''),null,{timeout:120000});
 const text=await page.locator('#error-message').textContent();console.log('Lockdown screen:',text);
 assert.match(text,/Lockdown Mode/);assert.match(text,/Website Settings/);
 // Choices work like the program menu: cursor marker, no focus box, Up/Down move it.
 const pressed=()=>page.evaluate(()=>[...document.querySelectorAll('#error .error-choice')].map(b=>b.getAttribute('aria-pressed')));
 assert.deepEqual(await pressed(),['true','false']);
 assert.equal(await page.locator('#error-home').evaluate(b=>getComputedStyle(b).outlineStyle),'none');
 await page.keyboard.press('ArrowDown');assert.deepEqual(await pressed(),['false','true']);
 await page.keyboard.press('ArrowDown');assert.deepEqual(await pressed(),['true','false'],'wraps around');
 if(process.env.TRON_SHOTS)await page.screenshot({path:process.env.TRON_SHOTS+'/webgl-unavailable.png'});
 await locked.close();
 const picky=await browser.newContext({viewport:{width:1280,height:720}});
 await picky.addInitScript(()=>{const get=HTMLCanvasElement.prototype.getContext;window.contextRequests=[];HTMLCanvasElement.prototype.getContext=function(type,options,...a){if(this.id==='game'&&type==='webgl2')window.contextRequests.push(options||{});if(type==='webgl2'&&options?.powerPreference&&!this.made)return null;const c=get.call(this,type,options,...a);if(c)this.made=true;return c;};});
 const p2=await picky.newPage();await p2.route('**/api/**',r=>r.fulfill({status:503,body:'{}'}));
 await p2.goto(base);
 await p2.waitForFunction(()=>window.__tron&&!document.querySelector('#start-cycles').disabled,null,{timeout:120000});
 const requests=await p2.evaluate(()=>window.contextRequests);console.log('context requests:',JSON.stringify(requests));
 assert.ok(requests.some(o=>o.powerPreference)&&requests.some(o=>o.stencil&&!o.powerPreference),'retried with simpler settings');
 await picky.close();
 console.log('Lockdown instructions shown; simpler-settings fallback starts the game.');
}finally{await browser.close();}
