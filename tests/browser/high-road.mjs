// The ramp and bridge up on the maze's walls (src/levels/high-road.js), in the running game.
// Screenshots in test-results/high-road/.
import {chromium} from '@playwright/test';
import assert from 'node:assert/strict';
import {mkdirSync} from 'node:fs';
const out='test-results/high-road';mkdirSync(out,{recursive:true});
const browser=await chromium.launch({channel:process.env.TRON_BROWSER_CHANNEL||'chrome',headless:true,args:['--mute-audio']});
try{
 const page=await browser.newPage({viewport:{width:1200,height:750}}),errors=[];
 page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error'&&/THREE|WebGL|shader/i.test(m.text()))errors.push(m.text());});
 const simulate=async seconds=>{const t=await page.evaluate(()=>__tron.state.time);await page.waitForFunction(t=>__tron.state.time>=t,t+seconds,{timeout:60000});};
 await page.goto(`${process.env.TRON_URL||'http://127.0.0.1:5173'}/?runSeed=1982&layoutSeed=1982`);
 await page.waitForFunction(()=>window.__tron&&!document.querySelector('#start').disabled,null,{timeout:120000});
 await page.locator('#start').click();
 await page.waitForFunction(()=>__tron.state.mode==='running',null,{timeout:60000});
 // [name, x, s, yaw, height] in world meters: the labyrinth stands at (336, 2352).
 const shots=[['start',697.6,760,0,0],['foot',697.6,1090,0,0],['ramp',697.6,1230,0,33],['top',735,1350,-1.2,54],['before-bridge',804,1395,0,54],['on-bridge',804,1436,0,54],['beyond',804,1540,0,54],['prize',880,1608,-Math.PI/2,54],['under',760,1444,-Math.PI/2,0]];
 for(const [name,x,s,yaw,groundY] of shots){
  await page.evaluate(([x,s,yaw,groundY])=>__tron.place({x,s,yaw,turretYaw:0,groundY,raised:groundY>0,fall:null,speed:0,cruiseThrottle:false,recognizers:[],enemyTanks:[],radio:[],bitNextAt:1e9}),[x,s,yaw,groundY]);
  await simulate(1.2);await page.screenshot({path:`${out}/${name}.png`});
  const at=await page.evaluate(()=>{const r=__tron.state;return {y:r.groundY,crushed:r.crushed};});
  assert.ok(!at.crushed,name);assert.ok(Math.abs(at.y-groundY)<1.5,`${name}: at ${at.y} m, expected ${groundY}`);
 }
 assert.deepEqual(errors,[]);console.log('High road: PASS');
}finally{await browser.close();}
