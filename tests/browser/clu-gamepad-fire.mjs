// Clu game with a standard gamepad: RT and A presses each spend a stored shot
// (as Space does), held RT keeps the normal cadence, and LT holds turbo like LB.
import {chromium} from '@playwright/test';
import assert from 'node:assert/strict';
const base=process.env.TRON_URL||'http://localhost:5173/';
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--mute-audio']});
try{
 const page=await browser.newPage({reducedMotion:'reduce'}),errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/api/jev/**',r=>r.fulfill({status:503,body:'{}'}));
 await page.addInitScript(()=>{
  window.testPad={index:0,connected:true,mapping:'standard',axes:[0,0,0,0],buttons:Array.from({length:17},()=>({value:0,pressed:false}))};
  navigator.getGamepads=()=>[window.testPad];
 });
 await page.goto(base);await page.waitForFunction(()=>window.__tron&&!document.querySelector('#start').disabled,null,{timeout:120000});
 await page.locator('#start').click();await page.waitForFunction(()=>document.body.classList.contains('playing'),null,{timeout:60000});
 const set=(b,v)=>page.evaluate(([b,v])=>{testPad.buttons[b]={value:v,pressed:v>.5};},[b,v]);
 const press=async b=>{await set(b,1);await page.waitForTimeout(80);await set(b,0);await page.waitForTimeout(80);};
 const state=()=>page.evaluate(()=>({shots:__tron.state.shots,extra:__tron.state.extraShots}));
 // A long cooldown: only stored shots can fire.
 await page.evaluate(()=>__tron.place({x:-5000,s:-5000,speed:0,recognizers:[],enemyTanks:[],extraShots:4,cooldown:10,shotRest:0}));
 const start=await state();
 for(const [i,button] of [[1,7],[2,7],[3,0],[4,7]]){
  await press(button);await page.waitForFunction(n=>__tron.state.shots>=n,start.shots+i,{timeout:5000});
  const s=await state();assert.equal(s.extra,4-i,`${button===7?'RT':'A'} press ${i} spends a stored shot`);
 }
 // Held RT with the reserve empty and the cooldown running: no extra shot.
 await page.evaluate(()=>__tron.place({extraShots:0,cooldown:10}));const held0=await state();
 await set(7,1);await page.waitForTimeout(600);await set(7,0);
 assert.equal((await state()).shots,held0.shots,'held fire waits for the normal recharge');
 // LT holds turbo like LB.
 await page.evaluate(()=>__tron.place({x:0,s:0,cooldown:0}));
 await set(6,1);await page.waitForTimeout(300);const lt=await page.evaluate(()=>__tron.state.turboRemaining);await set(6,0);await page.waitForTimeout(200);
 const after=await page.evaluate(()=>__tron.state.turboRemaining);
 console.log('LT turbo seconds remaining: held',lt,'released',after);
 assert(lt>0,'LT holds turbo');assert.equal(after,0,'releasing LT ends turbo');
 assert.deepEqual(errors,[]);
 console.log('Gamepad RT/A presses spend stored shots; held RT keeps cadence; LT holds turbo.');
}finally{await browser.close();}
