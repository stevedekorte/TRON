// The caret shots, the MCP's alarm, a blown disguise and the arena's walls, in the running game.
// Screenshots in test-results/mcp-alarm-and-disguise/.
import {chromium} from '@playwright/test';
import assert from 'node:assert/strict';
import {mkdirSync} from 'node:fs';
const out='test-results/mcp-alarm-and-disguise';mkdirSync(out,{recursive:true});
const browser=await chromium.launch({channel:process.env.TRON_BROWSER_CHANNEL||'chrome',headless:true,args:['--mute-audio']});
try{
 const page=await browser.newPage({viewport:{width:1200,height:750}}),errors=[];
 page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error'&&/THREE|WebGL|shader|Audio/i.test(m.text()))errors.push(m.text());});
 const simulate=async seconds=>{const t=await page.evaluate(()=>__tron.state.time);await page.waitForFunction(t=>__tron.state.time>=t,t+seconds,{timeout:60000});};
 const status=()=>page.locator('#power-up-status').innerText();
 await page.goto(`${process.env.TRON_URL||'http://127.0.0.1:5173'}/?mcp=1&runSeed=1982`);
 await page.waitForFunction(()=>window.__tron&&!document.querySelector('#start').disabled,null,{timeout:120000});
 await page.locator('#start').click();
 await page.waitForFunction(()=>__tron.state.mode==='running',null,{timeout:60000});

 // Shots, seen from behind in flight.
 await page.evaluate(()=>{const r=__tron.state;window.opening=r;__tron.place({speed:0,recognizers:[],enemyTanks:[],radio:[]});});
 await page.keyboard.down('Space');await simulate(.12);await page.screenshot({path:`${out}/shot.png`});await page.keyboard.up('Space');

 // Before the shield: the first plate broken raises the alarm.
 await page.evaluate(()=>{const r=__tron.state,t=r.mcpShield;__tron.place({x:t.x+Math.sin(t.yaw)*34,s:t.s-Math.cos(t.yaw)*34,yaw:t.yaw,speed:0,turretYaw:0,projectiles:[]});});
 await simulate(1);
 assert.doesNotMatch(await status(),/MCP ALARM/);
 const hold=()=>page.evaluate(()=>{const t=__tron.state.mcpShield;__tron.place({x:t.x+Math.sin(t.yaw)*34,s:t.s-Math.cos(t.yaw)*34,yaw:t.yaw,speed:0});});
 for(let i=0;i<12;i++){await hold();await page.keyboard.press('Space');await simulate(.3);if(await page.evaluate(()=>!!__tron.state.mcpShield.alarm))break;}
 await hold();await simulate(.2);
 assert.ok(await page.evaluate(()=>!!__tron.state.mcpShield.alarm));
 assert.match(await status(),/MCP ALARM/);await page.screenshot({path:`${out}/alarm.png`});
 const alarmText=await status();
 assert.equal(await page.evaluate(()=>__tron.state.crushed),false);

 // Flying a stolen Recognizer that a tank has seen attack: it turns on the craft and shoots.
 await page.evaluate(async()=>{
  const {createParkedRecognizer}=await import('/src/simulation/recognizers.js');
  const r=__tron.state,o=window.opening,at={x:o.x,s:o.s};
  const craft=Object.assign(createParkedRecognizer({...at,yaw:0,mazeId:0,deadEnd:0},900),{dormant:false,piloted:true,state:'piloted',pilotSpeed:0,y:85,fold:0});
  // Two tanks that have just seen it attack (src/simulation/disguise.js).
  const tanks=o.enemyTanks.filter(e=>!e.boss&&!e.dormant).slice(0,2);
  tanks.forEach((e,i)=>Object.assign(e,{x:at.x+(i?45:-25),s:at.s+130,yaw:Math.PI,path:[],patrolGoal:null,memory:null,nextSense:0,suspects:{id:900,until:r.time+60}}));
  __tron.place({x:at.x,s:at.s-300,yaw:0,speed:0,recognizers:[craft],enemyTanks:tanks,radio:[],projectiles:[],pilot:{id:900,since:0},mcpShield:{...r.mcpShield,alarm:null}});
 });
 await simulate(.3);assert.match(await status(),/DISGUISE BLOWN · 2 AFTER YOU/);const blown=await status();
 await page.waitForFunction(()=>__tron.state.projectiles.some(p=>p.craft===900),null,{timeout:30000});
 await page.screenshot({path:`${out}/disguise-blown.png`});
 await page.waitForFunction(()=>__tron.state.recognizers[0].health<3||__tron.state.crushed,null,{timeout:60000});
 assert.deepEqual(errors,[]);console.log('MCP alarm, shots: PASS',alarmText,'|',blown.replaceAll('\n',' / '));
}finally{await browser.close();}
