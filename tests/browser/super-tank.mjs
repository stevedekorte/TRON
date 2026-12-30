// A sleeping super tank and an ordinary one taken by touch, cloaked, and flying a stolen Recognizer: turning on the
// spot and turbo. Screenshots in test-results/super-tank/.
import {chromium} from '@playwright/test';
import assert from 'node:assert/strict';
import {mkdirSync} from 'node:fs';
mkdirSync('test-results/super-tank',{recursive:true});
const browser=await chromium.launch({channel:process.env.TRON_BROWSER_CHANNEL||'chrome',headless:true,args:['--mute-audio']});
try{
 const page=await browser.newPage({viewport:{width:1000,height:700}}),errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 const shot=name=>page.screenshot({path:`test-results/super-tank/${name}.png`});
 const simulate=async seconds=>{const t=await page.evaluate(()=>__tron.state.time);await page.waitForFunction(t=>__tron.state.time>=t,t+seconds,{timeout:60000});};
 await page.goto(`${process.env.TRON_URL||'http://127.0.0.1:5173'}/?runSeed=1982`); // the same dead ends every time
 await page.waitForFunction(()=>window.__tron&&!document.querySelector('#start').disabled,null,{timeout:120000});
 await page.locator('#start').click();
 await page.waitForFunction(()=>__tron.state.mode==='running',null,{timeout:60000});
 await page.evaluate(()=>{
  const r=__tron.state,e=r.enemyTanks.find(t=>t.boss&&t.dormant);
  __tron.place({x:e.x-Math.sin(e.yaw)*11,s:e.s+Math.cos(e.yaw)*11,yaw:e.yaw+Math.PI,speed:0,cruiseThrottle:false,recognizers:[],radio:[],enemyTanks:[e],powerUps:[],cloakUntil:1e9});
 });
 await simulate(1.5);
 assert.match(await page.locator('#power-up-status').textContent(),/SLEEPING SUPER TANK · TOUCH IT TO TAKE IT/);
 await shot('asleep');
 await page.keyboard.down('KeyW');
 await page.waitForFunction(()=>__tron.state.boss,null,{timeout:15000});await page.keyboard.up('KeyW');
 await simulate(.4);await shot('taken');
 await simulate(2);
 const taken=await page.evaluate(()=>__tron.state);
 assert.equal(taken.health,12);assert.equal(taken.enemyTanks.length,0);
 await page.keyboard.press('Space');await simulate(.05);await shot('firing');
 assert.equal(await page.evaluate(()=>__tron.state.shots),1);
 await page.keyboard.press('KeyP');await simulate(1.2);await shot('gunner');await page.keyboard.press('KeyP');
 // An ordinary sleeping tank, the same way.
 await page.evaluate(()=>{
  __tron.reset();const r=__tron.state,e=r.enemyTanks.find(t=>!t.boss&&t.dormant);
  __tron.place({x:e.x-Math.sin(e.yaw)*12,s:e.s+Math.cos(e.yaw)*12,yaw:e.yaw+Math.PI,speed:0,cruiseThrottle:false,recognizers:[],radio:[],enemyTanks:[e],powerUps:[],cloakUntil:1e9});
 });
 await simulate(1.5);
 assert.match(await page.locator('#power-up-status').textContent(),/SLEEPING TANK · TOUCH IT TO TAKE IT/);await shot('ordinary-asleep');
 await page.keyboard.down('KeyW');await page.waitForFunction(()=>__tron.state.takenTankId!=null,null,{timeout:15000});await page.keyboard.up('KeyW');
 await simulate(1);await shot('ordinary-taken');
 const own=await page.evaluate(()=>__tron.state);assert.equal(own.boss,false);assert.equal(own.enemyTanks.length,0);
 // Flying a Recognizer above the maze.
 await page.evaluate(()=>{
  const fresh=__tron.reset()&&0||__tron.state,e=fresh.recognizers.find(r=>r.role==='patrol'&&!r.dormant);
  Object.assign(e,{y:95,yaw:0,fold:0,vx:0,vs:0,vy:0,piloted:true,state:'piloted',pilotSpeed:0,stomp:null,memory:null});
  __tron.place({pilot:{id:e.id,since:0},recognizers:[e],enemyTanks:[],radio:[]});
 });
 await simulate(1.5);await shot('fly-still');
 const before=await page.evaluate(()=>__tron.state.recognizers[0]);
 await page.keyboard.down('KeyD');await simulate(.9);await shot('fly-turning');await page.keyboard.up('KeyD');
 const turned=await page.evaluate(()=>__tron.state.recognizers[0]);
 assert.ok(turned.yaw<before.yaw-.8);assert.equal(turned.x,before.x);assert.equal(turned.s,before.s);
 await simulate(2.5);await shot('fly-settled');
 await page.keyboard.down('KeyW');await page.keyboard.down('ShiftLeft');await simulate(1.5);
 const fast=await page.evaluate(()=>__tron.state.recognizers[0].pilotSpeed);
 await page.keyboard.up('ShiftLeft');await page.keyboard.up('KeyW');
 assert.ok(fast>60,`turbo speed ${fast}`);
 // Landed beside an ordinary sleeping tank, broadside to its corridor: Enter takes it over.
 const status=()=>page.locator('#power-up-status').textContent();
 await page.evaluate(()=>__tron.reset());
 for(const [ahead,across] of [[12,0],[12,-3],[12,3],[16,0],[16,-3],[16,3]]){
  await page.evaluate(([ahead,across])=>{
   const r=__tron.state,e=r.enemyTanks.find(t=>t.dormant&&!t.boss),craft=r.recognizers.find(c=>!c.dormant),c=Math.cos(e.yaw),n=Math.sin(e.yaw);
   Object.assign(craft,{x:e.x-n*ahead+c*across,s:e.s+c*ahead+n*across,y:22,yaw:e.yaw+Math.PI/2,fold:1,vx:0,vs:0,vy:0,piloted:true,state:'piloted',pilotSpeed:0,stomp:null,memory:null});
   __tron.place({pilot:{id:craft.id,since:0},recognizers:[craft],enemyTanks:[e],radio:[],powerUps:[],cloakUntil:1e9});
  },[ahead,across]);
  await simulate(.3);
  assert.match(await status(),/SLEEPING TANK · LAND BESIDE IT/);
  await page.keyboard.down('KeyK');await simulate(1.5);await page.keyboard.up('KeyK');
  if(/ENTER/.test(await status()))break;
 }
 assert.match(await status(),/ENTER \/ TAKE THE TANK/);
 await shot('landed');
 // It takes the power-ups it touches; its health is on the meter.
 for(const kind of ['repair','radar','rapidFire']){
  await page.evaluate(kind=>{const c=__tron.state.recognizers[0];__tron.place({powerUps:[{id:0,kind,x:c.x+3,s:c.s,takenAt:null}]});},kind);
  await simulate(.2);
 }
 assert.match(await page.locator('#clu-health span').textContent(),/HEALTH \+1/);
 assert.match(await status(),/STOMP \+ CLIMB 25% FASTER/);assert.match(await status(),/RADAR · [34]:/);
 await shot('landed-powered');
 await page.keyboard.press('Enter');
 await page.waitForFunction(()=>__tron.state.takenTankId!=null);
 await simulate(.4);await shot('landed-taken');
 const moved=await page.evaluate(()=>__tron.state);
 assert.equal(moved.pilot,null);assert.equal(moved.boss,false);assert.equal(moved.radarUntil,0);assert.equal(moved.enemyTanks.length,0);
 await simulate(2);await shot('landed-later');
 assert.deepEqual(errors,[]);
 console.log('Super tank and Recognizer flight passed; turbo speed',fast.toFixed(1));
}finally{await browser.close();}
