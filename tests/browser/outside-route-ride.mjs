// ?outsideScene=1: ride the exit tunnel in the live game. The cycle must stay
// inside the tunnel block and the follow camera must not pass through its walls.
import {chromium} from '@playwright/test';
import assert from 'node:assert/strict';
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--mute-audio','--use-angle=metal']});
try{
 const page=await browser.newPage({viewport:{width:1280,height:720},reducedMotion:'reduce'}),errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/api/jev/**',r=>r.fulfill({status:503,body:'{}'}));
 await page.goto('http://127.0.0.1:5173/?cycleStart=1&outsideScene=1',{waitUntil:'domcontentloaded'});
 await page.waitForFunction(()=>{try{const s=__tron.state;return s.cycleRace?.phase==='racing'&&s.mode==='running';}catch{return false;}},null,{timeout:90000});
 await page.waitForTimeout(1500);
 const sample=()=>page.evaluate(()=>{const s=__tron.state,r=s.cycleRace,b=r.cycles[r.playerId];
  return {alive:b.alive,x:b.x*4.8,z:b.z*4.8,yaw:b.yaw,speed:b.roadSpeed,cam:{x:s.camera.x-r.site.x,y:s.camera.y,z:s.camera.z+r.site.s}};});
 const start=await sample();
 // Turn right (toward +X) from the start facing the tunnel's outer wall, then ride along it.
 await page.keyboard.down('KeyD');await page.keyboard.down('KeyW');
 const samples=[];
 // Release once heading along +X (yaw -π/2); low-speed steering turns tightly.
 // Turning is quick, so release early and then hold the heading like a rider: correct with A/D.
 for(let i=0;i<60;i++){await page.waitForTimeout(25);const s=await sample();samples.push(s);if(s.yaw<=-Math.PI/2+.45)break;}
 await page.keyboard.up('KeyD');
 let held=null;const hold=async key=>{if(held===key)return;if(held)await page.keyboard.up(held);held=key;if(key)await page.keyboard.down(key);};
 for(let i=0;i<80;i++){await page.waitForTimeout(50);const s=await sample();samples.push(s);
  // Heading error plus a pull back toward the tunnel centreline (z=-477).
  const error=s.yaw+Math.PI/2-(s.z+477)*.02;await hold(error>.04?'KeyD':error<-.04?'KeyA':null);}
 await hold(null);
 await page.keyboard.up('KeyW');
 await page.screenshot({path:'test-results/outside-arena/outside-route-ride/outside-route-ride.png'});
 const last=samples.at(-1);
 console.log('start',start,'\nend',last,'\nmin cam z',Math.min(...samples.map(s=>s.cam.z)).toFixed(2),'max cam z',Math.max(...samples.map(s=>s.cam.z)).toFixed(2),'max cam y',Math.max(...samples.map(s=>s.cam.y)).toFixed(2));
 assert(last.alive,'rides the tunnel without crashing');
 assert(last.x>start.x+60,`travels along the tunnel (${last.x.toFixed(1)} m)`);
 for(const s of samples){
  assert(s.z>-488&&s.z<-466,`cycle stays in the tunnel: z=${s.z.toFixed(2)}`);
  if(s.cam.x>-466&&s.cam.x<466)assert(s.cam.z>-488&&s.cam.z<-465.7&&s.cam.y<55,`camera stays inside the tunnel: ${JSON.stringify(s.cam)}`);
 }
 assert.deepEqual(errors,[]);
 console.log('Tunnel ride: turned right, stayed inside, camera clear of the walls.');
}finally{await browser.close();}
