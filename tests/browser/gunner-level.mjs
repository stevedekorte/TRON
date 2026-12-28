// The turret sight below level: its limits, its gauge and the level cue. Screenshots in test-results/gunner-level/.
import {chromium} from '@playwright/test';
import assert from 'node:assert/strict';
import {mkdirSync} from 'node:fs';
const out='test-results/gunner-level';mkdirSync(out,{recursive:true});
const browser=await chromium.launch({channel:process.env.TRON_BROWSER_CHANNEL||'chrome',headless:true,args:['--mute-audio']});
try{
 const page=await browser.newPage({viewport:{width:1200,height:750}}),errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto(`${process.env.TRON_URL||'http://127.0.0.1:5173'}/?runSeed=1982&layoutSeed=1982`);
 await page.waitForFunction(()=>window.__tron&&!document.querySelector('#start').disabled,null,{timeout:120000});
 await page.locator('#start').click();await page.waitForFunction(()=>__tron.state.mode==='running',null,{timeout:60000});
 // On the walls' top beside the first lift, an enemy tank on the ground below.
 await page.evaluate(()=>{const e=__tron.state.enemyTanks.find(e=>!e.boss&&!e.dormant);__tron.configure({enemySpeed:0});
  __tron.place({x:680,s:1304,yaw:Math.PI,groundY:54,raised:true,speed:0,cruiseThrottle:false,turretYaw:0,turretHeading:null,aimPitch:0,cloakUntil:1e9,inspection:true,recognizers:[],bitNextAt:1e9,nextOuting:1e9,enemyTanks:[{...e,x:681.1,s:1138,yaw:.6,memory:null,path:[],nextRoute:1e9}]});});
 await page.keyboard.press('KeyP');await page.waitForFunction(()=>__tron.state.gunner&&!__tron.state.tankVisible&&!__tron.state.camera.gunnerTransition&&document.querySelector('#gunner-sight').style.opacity==='1');
 const sight=()=>page.evaluate(()=>{const y=id=>{const r=document.querySelector(id).getBoundingClientRect();return r.y+r.height/2;};return {pitch:__tron.state.aimPitch,level:document.querySelector('#gunner-sight').classList.contains('level'),pointer:y('#pitch-pointer'),notch:y('#pitch-level'),marks:getComputedStyle(document.querySelector('#level-marks')).visibility};});
 let s=await sight();assert.ok(s.level&&s.marks==='visible'&&Math.abs(s.pointer-s.notch)<1,JSON.stringify(s));await page.screenshot({path:`${out}/level.png`});
 await page.keyboard.down('KeyK');await page.waitForTimeout(1300);await page.keyboard.up('KeyK');await page.waitForTimeout(300);
 s=await sight();assert.ok(Math.abs(s.pitch+Math.PI/9)<1e-9,'stops 20 degrees down');assert.ok(!s.level&&s.marks==='hidden'&&s.pointer>s.notch+50,JSON.stringify(s));await page.screenshot({path:`${out}/lowest.png`});
 // The sight says whether the shell will hit; fire and see.
 const aimed=await page.evaluate(()=>{const p=[];for(let a=-.349;a<-.28;a+=.004)p.push(a);return p;});let found=null;
 for(const a of aimed){await page.evaluate(a=>__tron.place({aimPitch:a,enemyTanks:[{...__tron.state.enemyTanks[0],x:681.1,s:1138,yaw:.6,speed:0,vx:0,vs:0}]}),a);await page.waitForTimeout(150);if(await page.evaluate(()=>document.querySelector('#gunner-sight').classList.contains('on-target'))){found??=a;await page.screenshot({path:`${out}/on-target.png`});break;}}
 assert.ok(found!==null,'the tank below can be targeted');console.log('on target at',found);
 const before=await page.evaluate(()=>__tron.state.enemyTanks[0].health);await page.keyboard.press('Space');await page.waitForFunction(h=>__tron.state.enemyTanks[0].health<h||__tron.state.enemyTanks[0].state==='destroyed',before,{timeout:5000});
 await page.evaluate(()=>__tron.place({aimPitch:.5}));await page.waitForTimeout(400);s=await sight();assert.ok(!s.level&&s.pointer<s.notch-50);await page.screenshot({path:`${out}/raised.png`});
 await page.keyboard.press('KeyF');await page.waitForFunction(()=>__tron.state.aimPitch===0);await page.waitForTimeout(100);assert.ok((await sight()).level);
 assert.deepEqual(errors,[]);console.log('Gunner level: PASS');
}finally{await browser.close();}
