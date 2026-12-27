// RECOGNIZER on the program menu: opens over the terminal, starts with the rubble, flies, and ESC goes back.
// Needs the dev server: npm run dev.
import assert from 'node:assert/strict';
import {chromium} from '@playwright/test';
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--mute-audio']});
try{
 const page=await browser.newPage({viewport:{width:1000,height:600}}),errors=[],lettering=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto(process.env.TRON_URL||'http://127.0.0.1:5173/');
 await page.waitForFunction(()=>window.__tron&&!document.querySelector('#start-recognizer').disabled,null,{timeout:60000});
 for(let round=0;round<2;round++){
  await page.locator('#start-recognizer').click();
  const frame=await (await page.waitForSelector('#canyon-panel',{timeout:20000})).contentFrame();
  await frame.waitForFunction(()=>window.__canyon?.opening?.time>1.5,null,{timeout:30000});
  if(!round)await page.screenshot({path:'test-results/recognizer-opening.png'});
  assert.equal(await page.evaluate(()=>document.activeElement.id),'canyon-panel');
  await page.keyboard.down('KeyW');
  await frame.waitForFunction(()=>!__canyon.opening&&__canyon.craft.speed>15,null,{timeout:8000});
  const yaw=await frame.evaluate(()=>__canyon.craft.yaw);await page.keyboard.down('KeyL');
  await frame.waitForFunction(yaw=>__canyon.craft.yaw<yaw-.2,yaw,{timeout:4000});await page.keyboard.up('KeyL');await page.keyboard.up('KeyW');
  assert.ok(await frame.evaluate(()=>!!__canyon.sound.context),'sound from the start');
  lettering.push(...await frame.evaluate(()=>[...document.querySelectorAll('#status,#vehicle-meters span,#controls-prompt,#controls-help-text')].map(e=>{const c=getComputedStyle(e);return [c.fontSize,c.fontFamily.split(',')[0]].join(' ');})));
  // Y: the controls; any key puts them away. SPACE stomps.
  await page.keyboard.press('KeyY');await frame.waitForSelector('#controls-help:visible');const at=await frame.evaluate(()=>__canyon.craft.flown);await page.waitForTimeout(200);
  assert.equal(await frame.evaluate(()=>__canyon.craft.flown),at,'it waits meanwhile');await page.keyboard.press('KeyG');await frame.waitForSelector('#controls-help',{state:'hidden'});
  await frame.evaluate(()=>{const c=__canyon.around.pieces.get('C:0,0'),g=c.gates[0];__canyon.place({x:c.x+g.ux*70,s:c.s+g.us*70,speed:0,vy:0,apart:null,health:1});});
  await page.keyboard.press('Space');await frame.waitForFunction(()=>__canyon.craft.fold===1,null,{timeout:4000});await frame.waitForFunction(()=>!__canyon.craft.stomp&&__canyon.craft.fold===0,null,{timeout:6000});
  if(!round)await page.screenshot({path:'test-results/recognizer-panel.png'});
  await page.keyboard.press('Escape');await page.waitForSelector('#canyon-panel',{state:'detached',timeout:5000});
  await page.waitForTimeout(400);assert.equal(await page.evaluate(()=>document.activeElement.id),'start-recognizer');
 }
 // Every other program still starts; its lettering is the canyon's.
 await page.locator('#start').click();await page.waitForFunction(()=>__tron.state.mode==='running',null,{timeout:60000});
 const look=e=>{const c=getComputedStyle(e);return [c.fontSize,c.fontFamily.split(',')[0]].join(' ');};
 assert.deepEqual([...new Set(lettering)],[await page.locator('#clu-health span').evaluate(look)]);
 assert.deepEqual(errors,[]);console.log('RECOGNIZER from the menu passed');
}finally{await browser.close();}
