// Captures the development-only outside-arena study placed at the gold team's
// exterior wall (?outsideScene=1), with the player started outside (?cycleStart=1).
import {chromium} from '@playwright/test';
import assert from 'node:assert/strict';
import {mkdirSync} from 'node:fs';
const out=process.env.OUT??'test-results/outside-arena/outside-arena-in-game';mkdirSync(out,{recursive:true});
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--mute-audio','--use-angle=metal']});
try{
 const page=await browser.newPage({viewport:{width:1600,height:900},reducedMotion:'reduce'}),errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/api/jev/**',r=>r.fulfill({status:503,body:'{}'}));
 await page.goto('http://127.0.0.1:5173/?cycleStart=1&outsideScene=1',{waitUntil:'domcontentloaded'});
 await page.waitForFunction(()=>{try{const s=__tron.state;return s.cycleRace?.phase==='racing'&&s.mode==='running';}catch{return false;}},null,{timeout:90000});
 await page.waitForTimeout(2500);
 await page.screenshot({path:`${out}/01-game-start.png`});
 const site=await page.evaluate(()=>__tron.state.cycleRace.site);
 // Arena-local review poses. The tunnel block runs x=-466..466 against the gold
 // team's wall (z=-466), centreline z=-477; the test crack is at x=0. The pit
 // floor runs x=488..968, z=-797..-157, walled on all four sides; its near wall
 // has the doorway on the tunnel centreline.
 const shots=[
  ['02-crack-into-tunnel',[-4,2.2,-486],[6,12,-466]],
  ['03-tunnel-right',[-10,2.5,-480],[466,6,-477]],
  ['04-tunnel-left',[10,2.5,-474],[-466,6,-477]],
  ['05-near-far-doorway',[430,2,-477],[466,6,-477]],
  ['06-exit-onto-pit-floor',[515,3,-477],[968,30,-477]],
  ['07-pit-floor-corner',[900,40,-200],[560,30,-700]],
  ['08-aerial-route',[150,1100,-1250],[300,0,-450]],
  ['09-pit-floor-aerial',[728,900,-1150],[728,0,-477]],
 ];
 for(const [name,p,t] of shots){
  await page.evaluate(({p,t,site})=>__tron.reviewCamera({position:[p[0]+site.x,p[1],p[2]-site.s],target:[t[0]+site.x,t[1],t[2]-site.s]}),{p,t,site});
  await page.waitForTimeout(700);
  await page.screenshot({path:`${out}/${name}.png`});
 }
 assert.deepEqual(errors,[]);
 console.log('Captured',shots.length+1,'views to',out);
}finally{await browser.close();}
