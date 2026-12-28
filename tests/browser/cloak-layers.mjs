// Two cloaks: the HUD counts them, a shot takes one and the tank stays see-through, the next ends it.
import {chromium} from '@playwright/test';
import assert from 'node:assert/strict';
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--mute-audio']});
try{
 const page=await browser.newPage({viewport:{width:1000,height:600}}),errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('http://127.0.0.1:5173/?runSeed=1982&layoutSeed=1982&analytics=off');
 await page.waitForFunction(()=>window.__tron&&!document.querySelector('#start').disabled,null,{timeout:60000});
 await page.locator('#start').click();await page.waitForFunction(()=>__tron.state.mode==='running',null,{timeout:30000});
 const hud=()=>page.locator('#power-up-status').innerText();
 await page.evaluate(()=>{const r=__tron.state;__tron.place({x:697.6,s:760,yaw:0,speed:0,cruiseThrottle:false,enemyTanks:[],recognizers:[],bitNextAt:1e9,cooldown:0,
  powerUps:[0,1].map(id=>({id,kind:'cloak',x:697.6,s:760,takenAt:null}))});});
 await page.waitForTimeout(400);assert.match(await hud(),/CLOAK X2 · ONE PER SHOT/);
 if(process.argv[2])await page.screenshot({path:process.argv[2]});
 await page.keyboard.press('Space');await page.waitForTimeout(500);
 assert.match(await hud(),/CLOAK · UNTIL YOU FIRE/);assert.ok(await page.evaluate(()=>__tron.state.shots)===1);
 await page.waitForTimeout(1500);await page.keyboard.press('Space');await page.waitForTimeout(500);
 assert.doesNotMatch(await hud(),/CLOAK/);assert.deepEqual(errors,[]);console.log('Two cloaks last two shots.');
}finally{await browser.close();}
