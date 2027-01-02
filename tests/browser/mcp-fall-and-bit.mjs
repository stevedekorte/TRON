// The MCP tower's fall after Clu takes its data, its return on a new run, and Bit's visit.
// Needs the dev server: npm run dev. Pictures go to test-results/.
import assert from 'node:assert/strict';
import {chromium} from '@playwright/test';
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--mute-audio']});
try{
 const page=await browser.newPage({viewport:{width:800,height:420}}),errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 page.on('console',m=>{if(m.type()==='error'&&/shader|WebGL|MCP|Bit/i.test(m.text()))errors.push(m.text());});
 await page.goto((process.env.TRON_URL||'http://127.0.0.1:5173/')+'?mcp=1&runSeed=1982');
 await page.waitForFunction(()=>window.__tron&&!document.querySelector('#start').disabled,null,{timeout:60000});
 await page.locator('#start').click();await page.waitForFunction(()=>__tron.state.mode==='running',null,{timeout:60000});
 // Bit: greets by the tank, then leads.
 await page.evaluate(()=>__tron.place({recognizers:[],enemyTanks:[],powerUps:[],radio:[],speed:0,bitNextAt:0}));
 await page.waitForFunction(()=>__tron.state.bit,null,{timeout:30000,polling:50});
 assert.equal(await page.evaluate(()=>__tron.state.bit.answer),'yes');
 await page.waitForFunction(()=>{const {bit,x,s}=__tron.state;return bit?.phase==='lead'&&Math.hypot(bit.x-x,bit.s-s)>12;},null,{timeout:8000});
 await page.screenshot({path:'test-results/bit-leads.png'});
 assert.deepEqual(await page.evaluate(()=>__tron.state.audioSampleErrors),[]);
 // The fall.
 await page.evaluate(()=>{const s=__tron.state,sh=s.mcpShield;__tron.place({x:sh.x+1,s:sh.s,speed:0,dataBeams:s.dataBeams.map(b=>Math.hypot(b.x-sh.x,b.s-sh.s)<1?{...b,transferStartedAt:0,collectedAt:.1}:b)});});
 await page.waitForFunction(()=>__tron.state.won,null,{timeout:5000});
 assert.equal(await page.evaluate(()=>getComputedStyle(document.querySelector('#hud')).visibility),'hidden');
 await page.waitForTimeout(7000);await page.screenshot({path:'test-results/mcp-fall.png'});
 assert.equal(await page.evaluate(()=>__tron.state.mode),'running','the victory screen waits');
 // A new run: the tower stands again.
 await page.evaluate(()=>{const s=__tron.state;__tron.place({won:false,x:s.mcpShield.x,s:s.mcpShield.s-240,yaw:0,dataBeams:s.dataBeams.map(b=>({...b,transferStartedAt:null,collectedAt:null}))});});
 await page.waitForTimeout(500);await page.screenshot({path:'test-results/mcp-stands-again.png'});
 assert.equal(await page.evaluate(()=>document.body.classList.contains('mcp-fall')),false);
 // Enter skips the fall.
 await page.evaluate(()=>{const s=__tron.state,sh=s.mcpShield;__tron.place({x:sh.x+1,s:sh.s,speed:0,dataBeams:s.dataBeams.map(b=>Math.hypot(b.x-sh.x,b.s-sh.s)<1?{...b,transferStartedAt:0,collectedAt:.1}:b)});});
 await page.waitForFunction(()=>__tron.state.won,null,{timeout:5000});await page.waitForTimeout(1500);await page.keyboard.press('Enter');
 await page.waitForFunction(()=>__tron.state.mode==='ready',null,{timeout:5000});
 assert.deepEqual(errors,[]);
 console.log('MCP fall and Bit passed');
}finally{await browser.close();}
