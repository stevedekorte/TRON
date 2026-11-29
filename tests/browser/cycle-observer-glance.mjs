// Observer mode: the gamepad's right stick glances away from the automatic
// framing (followed cycle plus nearest opponent); centred, the view eases back.
// Right stick up/down raises/lowers the camera (like K/I) while driving and observing.
import {chromium} from '@playwright/test';
import assert from 'node:assert/strict';
const base=process.env.TRON_URL||'http://localhost:5173/';
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--mute-audio']});
try{
 const page=await browser.newPage({viewport:{width:1280,height:720}}),errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/api/jev/**',r=>r.fulfill({status:503,body:'{}'}));
 await page.addInitScript(()=>{
  window.testPad={index:0,connected:true,mapping:'standard',axes:[0,0,0,0],buttons:Array.from({length:17},()=>({value:0,pressed:false}))};
  navigator.getGamepads=()=>[window.testPad];
 });
 await page.goto(base);await page.waitForFunction(()=>window.__tron&&!document.querySelector('#start-cycles').disabled,null,{timeout:120000});
 await page.locator('#start-cycles').click();await page.waitForFunction(()=>__tron.state.cycleRace?.phase==='racing',null,{timeout:120000});
 // Push up raises (follow zoom grows), push down lowers.
 const height=async label=>{
  const zoom=()=>page.evaluate(()=>__tron.state.followZoom),z0=await zoom();
  await page.evaluate(()=>{testPad.axes[3]=-1;});await page.waitForTimeout(800);const up=await zoom();
  await page.evaluate(()=>{testPad.axes[3]=1;});await page.waitForTimeout(800);const down=await zoom();
  await page.evaluate(()=>{testPad.axes[3]=0;});
  console.log(label,{start:+z0.toFixed(2),afterUp:+up.toFixed(2),afterDown:+down.toFixed(2)});
  assert(up>z0*1.15,`${label}: stick up raises the camera`);assert(down<up/1.15,`${label}: stick down lowers it`);
 };
 await page.waitForFunction(()=>{const r=__tron.state.cycleRace,b=r.cycles[r.playerId];return (window.__x0??=b.x+','+b.z)!==b.x+','+b.z;},null,{timeout:120000});
 await page.waitForFunction(()=>__tron.state.camera.cycleOpening==null,null,{timeout:30000}).catch(()=>{});await page.waitForTimeout(1500); // past the launch camera
 await height('driving');
 // Freeze the arena with the player dead and the others in a row, as in cycle-follow-spectator.mjs.
 await page.evaluate(()=>{
  const r=__tron.state.cycleRace;r.arenaPaused=true;
  for(const b of r.cycles)Object.assign(b,{alive:b.id!==r.playerId,x:b.id*10,previousX:b.id*10,z:0,previousZ:0,progress:1,dir:0});
  __tron.place({cycleRace:r});
 });
 await page.waitForFunction(()=>__tron.state.cycleSpectating);
 await page.waitForTimeout(3500);
 // D-pad right follows a cycle; wait for the camera to settle on its framing.
 const tap=async b=>{await page.evaluate(b=>{testPad.buttons[b]={value:1,pressed:true};},b);await page.waitForTimeout(120);await page.evaluate(b=>{testPad.buttons[b]={value:0,pressed:false};},b);};
 await tap(15);await page.waitForFunction(()=>__tron.state.cycleFollowId!=null);
 await page.waitForTimeout(3000);
 const view=()=>page.evaluate(()=>{const [x,y,z,w]=__tron.state.camera.rotation;return Math.atan2(2*(x*z+w*y),1-2*(x*x+y*y));});
 const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a)),deg=a=>+(a*180/Math.PI).toFixed(1);
 await height('observing');await page.waitForTimeout(3000);
 const framed=await view();
 await page.evaluate(()=>{testPad.axes[2]=1;});await page.waitForTimeout(600);
 const held=wrap(await view()-framed);
 await page.evaluate(()=>{testPad.axes[2]=0;});await page.waitForTimeout(100);
 const early=wrap(await view()-framed);
 await page.waitForTimeout(3000);
 const settled=wrap(await view()-framed);
 console.log({heldDegrees:deg(held),after100msDegrees:deg(early),after3sDegrees:deg(settled)});
 assert(Math.abs(deg(held))>45,'the right stick turns the observer view');
 assert(Math.abs(early)>Math.abs(held)*.6,'centred: eases back, no snap');
 assert(Math.abs(deg(settled))<3,'back on the opponent framing');
 assert.deepEqual(errors,[]);
 console.log('Right stick: camera height in play and observer mode; observer glance eases back to the opponent framing.');
}finally{await browser.close();}
