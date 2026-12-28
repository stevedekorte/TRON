// An enemy tank takes a lift up to the walls' tops and down again (src/simulation/tank-outings.js),
// in the running game, watched by Clu. Screenshots in test-results/tank-outings/.
import {chromium} from '@playwright/test';
import assert from 'node:assert/strict';
import {mkdirSync} from 'node:fs';
const out='test-results/tank-outings';mkdirSync(out,{recursive:true});
const browser=await chromium.launch({channel:process.env.TRON_BROWSER_CHANNEL||'chrome',headless:true,args:['--mute-audio']});
try{
 const page=await browser.newPage({viewport:{width:1200,height:750}}),errors=[];
 page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error'&&/THREE|WebGL|shader/i.test(m.text()))errors.push(m.text());});
 await page.goto(`${process.env.TRON_URL||'http://127.0.0.1:5173'}/?runSeed=1982&layoutSeed=1982`);
 await page.waitForFunction(()=>window.__tron&&!document.querySelector('#start').disabled,null,{timeout:120000});
 await page.locator('#start').click();await page.waitForFunction(()=>__tron.state.mode==='running',null,{timeout:60000});
 // The first lift: x 689.6 to 705.6, s 1300.8 to 1320.8, its mouth to -s. Clu is cloaked, so it goes about its business.
 const enemies=await page.evaluate(()=>__tron.state.enemyTanks);const e=enemies.find(e=>e.role==='patrol'&&!e.boss&&!e.dormant);
 const clu=more=>page.evaluate(more=>__tron.place({turretYaw:0,fall:null,speed:0,cruiseThrottle:false,recognizers:[],radio:[],bitNextAt:1e9,cloakUntil:1e9,nextOuting:1e9,...more}),more);
 await clu({x:660,s:1235,yaw:-.45,groundY:0,raised:false,inspection:true,enemyTanks:[{...e,x:697.6,s:1262,yaw:0,turretYaw:0,turretHeading:null,speed:0,path:[],nextRoute:0,memory:null,outing:{lift:0,phase:'approach',since:0}}]});
 const phase=(name,more='true')=>page.waitForFunction(([name,more])=>{const s=__tron.state,e=s.enemyTanks[0];return e.outing?.phase===name&&new Function('s','e',`return ${more}`)(s,e);},[name,more],{timeout:90000,polling:16});
 const shoot=name=>page.screenshot({path:`${out}/${name}.png`});
 await phase('board','s.lifts[0].y===0&&e.s>1290');await shoot('getting-on');
 await phase('up','s.lifts[0].y>22');await shoot('riding-up');
 const shadow=()=>page.evaluate(()=>{const s=__tron.state;return s.enemyTankVisuals[s.enemyTanks[0].id-100].floorShadow;});
 await phase('off');assert.equal(await shadow(),false,'no shadow on the floor from up there');await shoot('getting-off');await phase('roam');
 const at=await page.evaluate(()=>{const e=__tron.state.enemyTanks[0];return {x:e.x,s:e.s};});
 await clu({x:at.x-30,s:at.s,yaw:-Math.PI/2,groundY:54,raised:true});await page.waitForTimeout(700);await shoot('on-the-walls');
 // Its tour can take two minutes: call it back now, and watch from beside the shaft.
 const now=await page.evaluate(()=>__tron.state.enemyTanks[0]);
 await clu({x:670,s:1235,yaw:-.45,groundY:0,raised:false,enemyTanks:[{...now,memory:null,canSee:false,outing:{lift:0,phase:'return',since:0,way:[]}}],lifts:(await page.evaluate(()=>__tron.state.lifts)),s:760});
 await phase('enter');await clu({x:660,s:1215,yaw:-.5,groundY:0,raised:false});
 await phase('down','s.lifts[0].y<35');await shoot('riding-down');
 await page.waitForFunction(()=>!__tron.state.enemyTanks[0].outing,null,{timeout:60000});
 assert.equal(await page.evaluate(()=>__tron.state.enemyTanks[0].groundY),null);
 await page.waitForTimeout(100);assert.equal(await shadow(),true);
 assert.deepEqual(errors,[]);console.log('Tank outings: PASS');
}finally{await browser.close();}
