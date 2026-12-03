// Two solo light-cycle players pair by mutual consent. Run against a fresh dev
// server (empty arena): TRON_URL=http://localhost:5177/ node tests/browser/solo-pairing.mjs
// A offers to race and keeps playing solo; nobody moves. B hears the arrival line,
// and when B accepts, both join the multiplayer arena together.
import {chromium} from '@playwright/test';
import assert from 'node:assert/strict';
import {mkdirSync} from 'node:fs';
const base=process.env.TRON_URL||'http://127.0.0.1:5173/';
const out='test-results/multiplayer/solo-pairing';mkdirSync(out,{recursive:true});
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--mute-audio']});
const errors=[];
async function open(name){
 const context=await browser.newContext({viewport:{width:900,height:600},reducedMotion:'reduce'});
 await context.route('**/api/jev/**',r=>r.fulfill({status:503,body:'{}'}));
 const page=await context.newPage();
 page.on('pageerror',e=>errors.push(`${name}: ${e.message}`));
 await page.goto(base+'?runSeed=1982');await page.waitForFunction(()=>window.__tron&&!document.querySelector('#start-multiplayer').disabled,null,{timeout:120000});
 assert.equal(await page.locator('#multiplayer-players').textContent(),'NO PLAYERS ONLINE','needs an empty arena');
 await page.locator('#start-cycles').click();await page.waitForFunction(()=>__tron.state.cycleRace?.phase==='racing'&&!__tron.state.arenaWaiting,null,{timeout:120000});
 return page;
}
const derez=page=>page.evaluate(()=>{const r=__tron.state.cycleRace;r.cycles[r.playerId].alive=false;__tron.place({cycleRace:r});});
const offerText=page=>page.locator('#multiplayer-offer-text').textContent();
const notice=page=>page.evaluate(()=>{const n=document.querySelector('#arena-arrival-notice');return n.hidden?'':n.textContent;});
const inMultiplayer=page=>page.evaluate(()=>!!__tron.state.multiplayer?.connected);
try{
 const a=await open('a'),b=await open('b');
 await a.bringToFront();
 // A: derezzed, Return -> offer to race the other solo player.
 await derez(a);await a.waitForFunction(()=>__tron.state.cycleSpectating);
 await a.keyboard.press('Enter');await a.waitForFunction(()=>!document.querySelector('#multiplayer-offer').hidden,null,{timeout:5000});
 assert.equal(await offerText(a),'1 OTHER USER PLAYING SOLO');
 assert.equal(await a.locator('#offer-join-multiplayer').textContent(),'RACE THEM');
 await a.screenshot({path:`${out}/a-offer.png`});
 const roundA=await a.evaluate(()=>__tron.state.cycleRace.round);
 await a.keyboard.press('ArrowDown');await a.keyboard.press('Enter');
 // A keeps playing solo (a new match) and waits; nobody has moved.
 await a.waitForFunction(r=>__tron.state.cycleRace.round>r,roundA,{timeout:5000});
 await a.waitForFunction(()=>document.querySelector('#arena-arrival-notice').textContent==='WAITING FOR ANOTHER RIDER',null,{timeout:5000});
 await a.screenshot({path:`${out}/a-waiting.png`});
 // B hears that a rider wants to race.
 await b.bringToFront();
 await b.waitForFunction(()=>document.querySelector('#arena-arrival-notice').textContent==='A WARRIOR IS ON THE MESA',null,{timeout:5000});
 await b.waitForTimeout(1500);
 assert.equal(await inMultiplayer(a),false,'one acceptance moves nobody');assert.equal(await inMultiplayer(b),false);
 assert.equal(await b.locator('#multiplayer-offer').isVisible(),false,'no offer while B is riding');
 // B: derezzed, Return -> the waiting rider; RACE THEM pairs both.
 await derez(b);await b.waitForFunction(()=>__tron.state.cycleSpectating);
 await b.keyboard.press('Enter');await b.waitForFunction(()=>!document.querySelector('#multiplayer-offer').hidden,null,{timeout:5000});
 assert.equal(await offerText(b),'A RIDER PLAYING SOLO WANTS TO RACE');
 await b.screenshot({path:`${out}/b-offer.png`});
 await b.keyboard.press('ArrowDown');await b.keyboard.press('Enter');
 await b.waitForFunction(()=>__tron.state.multiplayer?.connected,null,{timeout:30000});
 await a.bringToFront();await a.waitForFunction(()=>__tron.state.multiplayer?.connected,null,{timeout:30000});
 await a.waitForFunction(()=>__tron.state.multiplayer?.players===2,null,{timeout:10000});
 assert.equal(await notice(a)==='WAITING FOR ANOTHER RIDER',false);
 await a.screenshot({path:`${out}/a-joined.png`});
 assert.deepEqual(errors,[]);
 console.log('solo pairing ok');
}finally{await browser.close();}
