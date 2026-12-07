// ?outsideScene=1 on the pit floor: Shift turbo outside the arena, a cycle in a
// wall's shadow, the wall base close up, and a visible fall into a pit.
import {chromium} from '@playwright/test';
import assert from 'node:assert/strict';
const out='test-results/outside-arena/outside-route-pit-floor';
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--mute-audio','--use-angle=metal']});
try{
 const page=await browser.newPage({viewport:{width:1280,height:720},reducedMotion:'reduce'}),errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/api/jev/**',r=>r.fulfill({status:503,body:'{}'}));
 await page.goto('http://127.0.0.1:5173/?cycleStart=1&outsideScene=1',{waitUntil:'domcontentloaded'});
 await page.waitForFunction(()=>{try{const s=__tron.state;return s.cycleRace?.phase==='racing'&&s.mode==='running';}catch{return false;}},null,{timeout:90000});
 await page.waitForTimeout(1000);
 // Arena-local metres → put the player on the pit floor, facing +X.
 const put=(x,z,speed)=>page.evaluate(({x,z,speed})=>{const r=__tron.state.cycleRace,b=r.cycles[r.playerId];
  Object.assign(b,{x:x/4.8,z:z/4.8,previousX:x/4.8,previousZ:z/4.8,yaw:-Math.PI/2,roadSpeed:speed,targetRoadSpeed:speed,steering:0,lean:0,cornerLean:0,pitFall:null,fallY:0});
  __tron.place({cycleRace:r});},{x,z,speed});
 const bike=()=>page.evaluate(()=>{const r=__tron.state.cycleRace,b=r.cycles[r.playerId];return {alive:b.alive,x:b.x*4.8,z:b.z*4.8,speed:b.roadSpeed,boosting:b.boosting,fallY:b.fallY??0,falling:!!b.pitFall,crash:r.crashes.find(c=>c.id===b.id)??null};});
 // 1. In the near wall's shadow (first tile row has no pits), stopped.
 await put(500,-377,0);await page.waitForTimeout(1500);
 await page.screenshot({path:`${out}/1-cycle-in-wall-shadow.png`});
 // 2. Shift alone engages turbo outside the arena.
 const before=await bike();
 await page.keyboard.down('ShiftLeft');await page.waitForTimeout(600);const boosted=await bike();await page.keyboard.up('ShiftLeft');
 console.log('shift turbo',{before:before.speed.toFixed(1),after:boosted.speed.toFixed(1),boosting:boosted.boosting});
 assert(boosted.boosting,'Shift engages turbo');assert(boosted.speed>before.speed+3,'turbo accelerates');
 // 3. Wall base close up (where the flicker was).
 await page.evaluate(()=>{const r=__tron.state.cycleRace;__tron.reviewCamera({position:[r.site.x+530,3,-r.site.s-300],target:[r.site.x+560,4,-r.site.s-157]});});
 await page.waitForTimeout(500);await page.screenshot({path:`${out}/2-wall-base-a.png`});
 await page.waitForTimeout(250);await page.screenshot({path:`${out}/3-wall-base-b.png`});
 await page.evaluate(()=>__tron.reviewCamera({position:[0,0,0],target:[0,0,-1]})).catch(()=>{});
 // 4. Ride into a pit: falls below the floor while alive, then explodes in it.
 await page.keyboard.press('Escape').catch(()=>{});
 const zc=-477-320+20;
 await page.reload({waitUntil:'domcontentloaded'});
 await page.waitForFunction(()=>{try{const s=__tron.state;return s.cycleRace?.phase==='racing'&&s.mode==='running';}catch{return false;}},null,{timeout:90000});
 await page.waitForTimeout(800);
 await put(515,zc,14);
 let falling=null,shots=0;
 for(let i=0;i<120;i++){
  const b=await bike();
  if(b.falling&&b.alive&&b.fallY<-.4&&!falling){falling=b;await page.screenshot({path:`${out}/4-falling.png`});shots++;}
  if(!b.alive){console.log('fall',falling,'crash',b.crash);await page.waitForTimeout(300);await page.screenshot({path:`${out}/5-explosion-in-pit.png`});
   assert(falling,'seen falling below the floor before the crash');assert(b.crash?.y<-1,'explodes down in the pit');break;}
  await page.waitForTimeout(25);
  assert(i<119,'reached the pit');
 }
 assert.deepEqual(errors,[]);
 console.log('Pit floor: Shift turbo, wall shadow capture, wall base captures, fall then explosion in a pit.');
}finally{await browser.close();}
