// Mouse aim against the maze walls near the start: while the turret turns toward the
// aim dot, its target must not move (the offset barrel's geometry, not its current
// muzzle position, sets it), and the gun marker must end exactly on the aim dot.
import {chromium} from '@playwright/test';
import assert from 'node:assert/strict';
const browser=await chromium.launch({channel:process.env.TRON_BROWSER_CHANNEL||'chrome',headless:true,args:['--mute-audio']});
try{
 const page=await browser.newPage({viewport:{width:1440,height:900}}),errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.goto(process.env.TRON_URL||'http://127.0.0.1:5174');
 await page.waitForFunction(()=>!document.querySelector('#start').disabled,null,{timeout:120000});
 await page.locator('#start').click();await page.waitForFunction(()=>__tron.state.mode==='running',null,{timeout:120000});
 await page.evaluate(()=>__tron.place({cruiseThrottle:false,speed:0,turretYaw:0,aimPitch:0,recognizers:[],enemyTanks:[]}));
 await page.keyboard.press('KeyP');await page.mouse.click(720,450);await page.waitForFunction(()=>!!document.pointerLockElement);await page.waitForFunction(()=>!__tron.state.camera.gunnerTransition);
 for(const dx of [300,-600,450,-250,700]){
  const r=await page.evaluate(async dx=>{
   const out=[];document.dispatchEvent(new MouseEvent('mousemove',{movementX:dx,movementY:0}));
   for(let i=0;i<240;i++){await new Promise(r=>requestAnimationFrame(r));const s=__tron.state;if(s.mouseAim)out.push({goal:s.mouseAim.yaw,turret:s.yaw+s.turretYaw});}
   const b=document.querySelector('#gunner-crosshair path:last-of-type').getBoundingClientRect();
   return {out,cross:{x:b.x+b.width/2,y:b.y+b.height/2}};
  },dx);
  const goals=r.out.slice(4).map(o=>o.goal),spread=(Math.max(...goals)-Math.min(...goals))*180/Math.PI;
  const turned=(r.out.at(-1).turret-r.out[4].turret)*180/Math.PI;
  console.log(`mouse ${dx}px: turret turned ${turned.toFixed(1)}°, target moved ${spread.toFixed(4)}°, gun marker`,r.cross);
  assert.ok(Math.abs(turned)>10,'the turret turned');
  assert.ok(spread<.01,'the target stays put while the turret turns');
  assert.ok(Math.abs(r.cross.x-720)<1&&Math.abs(r.cross.y-450)<1,'gun marker ends on the aim dot');
 }
 assert.deepEqual(errors,[]);console.log('Mouse aim target holds still while the turret turns; markers converge.');
}finally{await browser.close();}
