// The lifts and bridges up on the maze's walls (src/levels/high-road.js), in the running game.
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
 // The labyrinth stands at (336, 2352). The first lift: x 689.6 to 705.6, s 1300.8 to 1320.8, its mouth to -s.
 const X=697.6,place=(more)=>page.evaluate(more=>__tron.place({turretYaw:0,raised:more.groundY>0,fall:null,speed:0,cruiseThrottle:false,recognizers:[],enemyTanks:[],radio:[],bitNextAt:1e9,...more}),more);
 const state=()=>page.evaluate(()=>{const r=__tron.state;return {x:r.x,s:r.s,y:r.groundY,crushed:r.crushed,lifts:r.lifts.map(l=>l.y)};});
 const shoot=name=>page.screenshot({path:`${out}/${name}.png`});
 const until=(test,arg)=>page.waitForFunction(test,arg,{timeout:60000,polling:16});
 // A lift that is up, its face in the wall; it comes down before Clu.
 await place({x:X,s:1140,yaw:0,groundY:0});await simulate(.5);await shoot('lift-up');
 await place({x:X,s:1215,yaw:0,groundY:0});await until(()=>__tron.state.lifts[0].y<32);await shoot('lift-coming-down');
 await until(()=>__tron.state.lifts[0].y===0);await simulate(.5);await shoot('lift-down');
 // He drives on, with the real keys, and is taken up.
 await place({x:X,s:1270,yaw:0,groundY:0});await page.keyboard.down('ArrowUp');
 await until(()=>__tron.state.lifts[0].y>3);await page.keyboard.up('ArrowUp');await shoot('riding-low');
 await until(()=>__tron.state.lifts[0].y>25);await shoot('riding');
 await until(()=>__tron.state.lifts[0].y>45);await shoot('riding-high');
 await until(()=>__tron.state.lifts[0].y===54);await simulate(1);await shoot('arrived');
 assert.equal((await state()).y,54);
 // Round on it, off and on again: down.
 await place({x:X,s:1350,yaw:Math.PI,groundY:54});await simulate(1);await shoot('above-it');
 await place({x:X,s:1312,yaw:Math.PI,groundY:54});await until(()=>__tron.state.lifts[0].y<30);await shoot('riding-down');
 await until(()=>__tron.state.lifts[0].y===0);await simulate(.5);await shoot('arrived-below');assert.equal((await state()).y,0);
 // One that is down, from above; the other two, from the ground.
 await place({x:X+200,s:1345,yaw:Math.PI/2,groundY:54,lifts:(await page.evaluate(()=>__tron.state.lifts)).map((l,i)=>i?l:{...l,y:0,v:0,to:0})});
 await place({x:336+870,s:2352-488,yaw:Math.PI/2,groundY:0});await until(()=>__tron.state.lifts[1].y<38);await shoot('east');
 await place({x:336-1040,s:2352-385,yaw:Math.PI,groundY:0});await until(()=>__tron.state.lifts[2].y<38);await shoot('west');
 // [name, x, s, yaw, height] in world meters.
 const shots=[['start',X,760,0,0],['top',735,1350,-1.2,54],['before-bridge',804,1395,0,54],['on-bridge',804,1436,0,54],['beyond',804,1540,0,54],['prize',880,1608,-Math.PI/2,54],['under',760,1444,-Math.PI/2,0]];
 for(const [name,x,s,yaw,groundY] of shots){
  await place({x,s,yaw,groundY});await simulate(1.2);await shoot(name);
  const at=await state();assert.ok(!at.crushed,name);assert.ok(Math.abs(at.y-groundY)<1.5,`${name}: at ${at.y} m, expected ${groundY}`);
 }
 assert.deepEqual(errors,[]);console.log('High road: PASS');
}finally{await browser.close();}
