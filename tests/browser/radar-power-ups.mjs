// Radar marks the remaining power-ups through walls. Screenshots in test-results/radar-power-ups/.
import {chromium} from '@playwright/test';
import assert from 'node:assert/strict';
import {mkdirSync} from 'node:fs';
mkdirSync('test-results/radar-power-ups',{recursive:true});
const browser=await chromium.launch({channel:process.env.TRON_BROWSER_CHANNEL||'chrome',headless:true,args:['--mute-audio']});
try{
 const page=await browser.newPage({viewport:{width:1000,height:700}}),errors=[];
 page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error'&&/THREE|WebGL|shader/i.test(m.text()))errors.push(m.text());});
 const simulate=async seconds=>{const t=await page.evaluate(()=>__tron.state.time);await page.waitForFunction(t=>__tron.state.time>=t,t+seconds,{timeout:60000});};
 // Counts pixels of the marks' blue in a screenshot.
 const blue=async name=>{
  const png=(await page.screenshot({path:`test-results/radar-power-ups/${name}.png`})).toString('base64');
  return page.evaluate(async png=>{
   const image=new Image();image.src=`data:image/png;base64,${png}`;await image.decode();
   const c=document.createElement('canvas');c.width=image.width;c.height=image.height;const g=c.getContext('2d');g.drawImage(image,0,0);
   const d=g.getImageData(0,0,c.width,c.height).data;let n=0;
   // Below the HUD, and brighter than the floor and sky, which are blue too.
   for(let i=c.width*150*4;i<d.length;i+=4)if(d[i+2]>185&&d[i+2]>d[i]*1.5&&d[i+2]>d[i+1]*1.25)n++;
   return n;
  },png);
 };
 await page.goto(`${process.env.TRON_URL||'http://127.0.0.1:5173'}/?runSeed=1982`);
 await page.waitForFunction(()=>window.__tron&&!document.querySelector('#start').disabled,null,{timeout:120000});
 await page.locator('#start').click();
 await page.waitForFunction(()=>__tron.state.mode==='running',null,{timeout:60000});
 // Four kinds ahead of Clu at several distances, in the open.
 await page.evaluate(()=>{
  const r=__tron.state,f={x:-Math.sin(r.yaw),s:Math.cos(r.yaw)};
  const powerUps=[['repair',60,-14],['rapidFire',110,14],['radar',260,-50],['cloak',420,70]].map(([kind,ahead,side],id)=>({id,kind,x:r.x+f.x*ahead+f.s*side,s:r.s+f.s*ahead-f.x*side,takenAt:null}));
  __tron.place({speed:0,recognizers:[],radio:[],powerUps,radarUntil:0});
 });
 await simulate(1.5);const without=await blue('off');
 await page.evaluate(()=>__tron.place({radarUntil:1e9}));
 await simulate(1.5);const withRadar=await blue('on');
 await page.evaluate(()=>__tron.place({powerUps:__tron.state.powerUps.map(p=>({...p,takenAt:0}))}));
 await simulate(1.5);const taken=await blue('taken');
 console.log({without,withRadar,taken});
 assert.ok(withRadar>without+60);assert.ok(taken<without+20);
 // Inside the maze, at a sleeping tank's dead end, facing the nearest real power-up: walls between.
 await page.evaluate(()=>{
  __tron.reset();const r=__tron.state;let best=null;
  for(const tank of r.enemyTanks.filter(t=>t.dormant))for(const p of r.powerUps){const d=Math.hypot(p.x-tank.x,p.s-tank.s);if(d>60&&(!best||d<best.d))best={d,tank,p};}
  const {tank,p}=best;
  __tron.place({x:tank.x,s:tank.s,yaw:-Math.atan2(p.x-tank.x,p.s-tank.s),speed:0,recognizers:[],enemyTanks:[],radio:[],powerUps:[p],radarUntil:0});
 });
 await simulate(1.5);const walled=await blue('maze-off');
 await page.evaluate(()=>__tron.place({radarUntil:__tron.state.time+240}));
 await simulate(1.5);const through=await blue('maze-on');
 console.log({walled,through});assert.ok(through>walled+40);
 assert.deepEqual(errors,[]);console.log('Radar power-ups passed');
}finally{await browser.close();}
