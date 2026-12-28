// Asking Bit aloud in the running game, with a stand-in for the browser's speech recognition
// and, unless the relay has no key, Jev's own answers. Screenshots in test-results/bit-questions/.
import {chromium} from '@playwright/test';
import assert from 'node:assert/strict';
import {mkdirSync} from 'node:fs';
const out='test-results/bit-questions';mkdirSync(out,{recursive:true});
const browser=await chromium.launch({channel:process.env.TRON_BROWSER_CHANNEL||'chrome',headless:true,args:['--mute-audio','--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream']});
try{
 const context=await browser.newContext({viewport:{width:1200,height:750}}),page=await context.newPage(),errors=[],asked=[];
 page.on('pageerror',e=>errors.push(e.message));
 page.on('request',r=>{if(r.url().endsWith('/api/jev/decision')){const b=r.postDataJSON();if(b.controller==='bit')asked.push(b);}});
 await page.addInitScript(()=>{
  window.heard='';window.listening=0;
  window.SpeechRecognition=window.webkitSpeechRecognition=class{
   start(){window.listening++;setTimeout(()=>this.onresult?.({results:[[{transcript:window.heard}]]}),150);}
   stop(){setTimeout(()=>{window.listening--;this.onend?.();},60);}
   abort(){window.listening--;this.onend?.();}
  };
 });
 await page.goto(`${process.env.TRON_URL||'http://127.0.0.1:5173'}/?runSeed=1982`);
 await page.waitForFunction(()=>window.__tron&&!document.querySelector('#start').disabled,null,{timeout:120000});
 await page.locator('#start').click();
 await page.waitForFunction(()=>__tron.state.mode==='running',null,{timeout:60000});
 const line=()=>page.locator('#bit-question').textContent(),bit=()=>page.evaluate(()=>({...__tron.state.bit,question:__tron.state.bitQuestion?.state}));
 const wait=(f,arg)=>page.waitForFunction(f,arg,{timeout:15000});
 // A Recognizer behind Clu that knows of him, and nothing else.
 const scene=()=>page.evaluate(()=>{const r=__tron.state;__tron.place({speed:0,enemyTanks:[],radio:[],recognizers:[],health:3});});
 await scene();
 // The first press may ask for the microphone.
 await page.keyboard.down('t');await page.waitForTimeout(700);await page.keyboard.up('t');await page.waitForTimeout(300);
 const first=await line();
 const say=async(text,held=900)=>{
  await page.evaluate(t=>{window.heard=t;},text);await page.keyboard.down('t');await wait(()=>window.listening===1);await page.waitForTimeout(held);
  await page.screenshot({path:`${out}/listening.png`});assert.match(await line(),new RegExp(text,'i'));assert.equal((await bit()).phase,'ask');
  await page.keyboard.up('t');
 };
 const configured=(await(await page.request.get(new URL('/api/jev/status',page.url()).href)).json()).configured;
 for(const [text,want] of [['are the shields down','NO'],['are you a program','YES']]){
  await say(text);await wait(w=>document.querySelector('#bit-question').textContent.endsWith(w),configured?want:'JUST NOW.');
  assert.equal(await page.evaluate(()=>window.listening),0,'the microphone is closed before Bit speaks');
  if(configured)await wait(()=>{const b=__tron.state.bit;return b?.answer&&__tron.state.time-b.answeredAt>.15;});
  await page.screenshot({path:`${out}/answer-${want.toLowerCase()}.png`});
  await wait(()=>!__tron.state.bitQuestion);
 }
 assert.equal(asked.at(-1).question,'are you a program?');assert.match(asked.at(-1).facts,/MCP shield plates still up: 12 of 12/);
 // Paused in the middle of a question: it is dropped, and the microphone closes.
 await page.evaluate(()=>{window.heard='is it safe';});await page.keyboard.down('t');await wait(()=>window.listening===1);
 const before=asked.length;await page.keyboard.press('Escape');await wait(()=>window.listening===0);await page.keyboard.up('t');
 await page.waitForTimeout(500);assert.equal(asked.length,before);
 assert.deepEqual(errors,[]);
 console.log('bit-questions PASS',{first,configured,asked:asked.length});
}finally{await browser.close();}
