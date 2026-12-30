import {chromium} from '@playwright/test';
import assert from 'node:assert/strict';
const browser=await chromium.launch({channel:process.env.TRON_BROWSER_CHANNEL||'chrome',headless:true,args:['--mute-audio']});
try{
 const page=await browser.newPage({viewport:{width:1440,height:900}}),errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.goto(process.env.TRON_URL||'http://127.0.0.1:5174');
 await page.waitForFunction(()=>!document.querySelector('#start').disabled,null,{timeout:120000});
 await page.locator('#start').click();await page.waitForFunction(()=>__tron.state.mode==='running',null,{timeout:120000});await page.keyboard.up('KeyW');
 await page.evaluate(()=>__tron.place({cruiseThrottle:false,x:-5000,s:-5000,speed:0,yaw:0,turretYaw:0,aimPitch:0,recognizers:[],enemyTanks:[]}));
 await page.keyboard.press('KeyP');await page.mouse.click(720,450);await page.waitForFunction(()=>!!document.pointerLockElement);await page.waitForFunction(()=>!__tron.state.camera.gunnerTransition);
 const cameraBefore=await page.evaluate(()=>__tron.state.camera);
 await page.evaluate(()=>{window.aimCameraSamples=[];window.sampleAim=true;function sample(){window.aimCameraSamples.push(__tron.state.camera);if(window.sampleAim)requestAnimationFrame(sample);}requestAnimationFrame(sample);document.dispatchEvent(new MouseEvent('mousemove',{movementX:220,movementY:-100}));});
 await page.waitForFunction(()=>__tron.state.mouseAim);
 const lag=await page.evaluate(()=>Math.abs(__tron.state.turretYaw-__tron.state.mouseAim.yaw));assert.ok(lag>.1);
 assert.ok(await page.locator('#aim-dot').isVisible());
 await page.waitForFunction(()=>Math.abs(__tron.state.turretYaw-__tron.state.mouseAim.yaw)<.001&&Math.abs(__tron.state.aimPitch-__tron.state.mouseAim.pitch)<.001);
 const cameraSamples=await page.evaluate(()=>{window.sampleAim=false;return window.aimCameraSamples;});
 const settled=cameraSamples.at(-1);   // the sight stands in line with where it looks (camera-rig.js)
 for(const c of cameraSamples.slice(2))assert.ok(Math.hypot(c.x-settled.x,c.y-settled.y,c.z-settled.z)<1e-6,'The turret catching up must not move the gunner camera');
 assert.ok(Math.hypot(settled.x-cameraBefore.x,settled.z-cameraBefore.z)<2.4);
 const settledRotation=cameraSamples.at(-1).rotation;
 for(const c of cameraSamples.slice(2))assert.ok(c.rotation.every((v,i)=>Math.abs(v-settledRotation[i])<1e-6),'Mouse heading must stay steady while turret catches up');
 const center=await page.locator('#gunner-center').evaluate(el=>{const r=el.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2};});assert.ok(Math.abs(center.x-720)<3&&Math.abs(center.y-450)<3,JSON.stringify(center));
 await page.mouse.down();await page.mouse.up();await page.waitForFunction(()=>__tron.state.shots>0);
 await page.keyboard.press('KeyF');await page.waitForFunction(()=>__tron.state.turretYaw===0&&__tron.state.aimPitch===0);
 await page.keyboard.down('KeyD');await page.waitForTimeout(500);await page.keyboard.up('KeyD');assert.equal(await page.evaluate(()=>__tron.state.turretYaw),0);
 await page.evaluate(()=>document.dispatchEvent(new MouseEvent('mousemove',{movementX:40,movementY:-20})));await page.waitForFunction(()=>!__tron.state.turretLocked);
 await page.evaluate(()=>document.exitPointerLock());await page.waitForFunction(()=>__tron.state.mode==='paused');
 await page.keyboard.press('Enter');await page.keyboard.press('KeyV');assert.equal(await page.evaluate(()=>__tron.state.gunner),false);
 assert.deepEqual(errors,[]);console.log('Independent mouse view, gun lag and convergence, firing, forward lock, manual release and pointer lifecycle pass.');
}finally{await browser.close();}
