// RECOGNIZER: its legs through a bridge with a tank on it. Screenshots in test-results/canyon-bridges/.
import {chromium} from '@playwright/test';
import assert from 'node:assert/strict';
import {mkdirSync} from 'node:fs';
const out='test-results/canyon-bridges';mkdirSync(out,{recursive:true});
const browser=await chromium.launch({channel:process.env.TRON_BROWSER_CHANNEL||'chrome',headless:true,args:['--mute-audio']});
try{
 const page=await browser.newPage({viewport:{width:1200,height:675}}),errors=[];
 page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
 await page.goto(`${process.env.TRON_URL||'http://127.0.0.1:5173'}/endless-canyon.html?seed=1982&analytics=off`);
 await page.waitForFunction(()=>window.__canyon,null,{timeout:60000});
 // The first manned bridge there is of this height, met `over` metres above its top (the craft's middle).
 const meet=(high,over)=>page.evaluate(async({high,over})=>{
  const {canyon,linksFrom}=await import('/src/canyon/generate.js'),{tanksOf}=await import('/src/canyon/tanks.js');
  for(let i=-12;i<=12;i++)for(let j=-12;j<=12;j++)for(const [d,yes] of Object.entries(linksFrom(1982,i,j))){
   if(!yes)continue;const c=canyon(1982,i,j,d);if(c.kind!=='bridges')continue;const t=tanksOf(c,1982).find(t=>(high?t.y>=25:t.y===15));if(!t||window.__met?.includes(t.id))continue;(window.__met??=[]).push(t.id);
   const b=c.solids.filter(b=>b.bridge).sort((p,q)=>Math.hypot(p.points[0].x-t.x,p.points[0].s-t.s)-Math.hypot(q.points[0].x-t.x,q.points[0].s-t.s))[0],[p,q]=b.points,l=Math.hypot(q.x-p.x,q.s-p.s),f={x:(q.x-p.x)/l,s:(q.s-p.s)/l};
   __canyon.place({x:t.x-f.x*32,s:t.s-f.s*32,yaw:-Math.atan2(f.x,f.s),y:b.y1+over,speed:40,slide:0,vy:0,turn:0,health:1});
   __canyon.force.sync(__canyon.around);const own=__canyon.force.tanks.get(t.id);own.run=null;own.cooldown=1e9;return t.id;
  }
 },{high,over});
 const state=id=>page.evaluate(id=>({fell:!!__canyon.force.tanks.get(id)?.falling,gone:__canyon.force.crushed.has(id),pieces:__canyon.rubble.items.length,health:__canyon.craft.health,apart:!!__canyon.craft.apart,landed:__canyon.rubble.items.filter(i=>i.whole&&i.landed).length}),id);
 for(const [name,high] of [['high',true],['low',false]]){
  const before=await page.evaluate(()=>__canyon.rubble.count),id=await meet(high,4);await page.keyboard.down('w');
  await page.waitForFunction(n=>__canyon.rubble.count>n,before,{timeout:8000});await page.screenshot({path:`${out}/${name}-1-cut.png`});
  await page.waitForFunction(id=>__canyon.force.tanks.get(id)?.falling&&__canyon.force.tanks.get(id).falling.body.velocity.y<-4,id,{timeout:4000});await page.screenshot({path:`${out}/${name}-2-falling.png`});
  await page.keyboard.up('w');await page.waitForFunction(id=>__canyon.force.crushed.has(id),id,{timeout:6000});await page.screenshot({path:`${out}/${name}-3-landed.png`});
  const s=await state(id);assert.ok(s.gone&&s.landed>=1&&!s.apart&&s.health>.9,JSON.stringify(s));
  // What it looks like from before it, afterwards.
  await page.evaluate(()=>{const e=__canyon.craft,i=__canyon.rubble.items.filter(i=>i.whole).at(-1),fx=-Math.sin(e.yaw),fs=Math.cos(e.yaw);__canyon.place({x:i.position.x-fx*45,s:-i.position.z-fs*45,speed:0,vy:0,y:20});});await page.waitForTimeout(1500);await page.screenshot({path:`${out}/${name}-4-after.png`});
 }
 // With the body: smashed, and the craft comes apart.
 await meet(true,-3);await page.keyboard.down('w');await page.waitForFunction(()=>__canyon.craft.apart,null,{timeout:8000});await page.waitForTimeout(350);await page.screenshot({path:`${out}/body.png`});await page.keyboard.up('w');
 assert.ok(await page.evaluate(()=>__canyon.craft.health<.85&&!__canyon.craft.lost));
 const played=await page.evaluate(()=>__canyon.sound.played);assert.ok(played.includes('crash')&&played.includes('stomp')&&played.includes('tank'),played.join());
 await page.evaluate(()=>__canyon.start(7,false));await page.waitForTimeout(300);assert.equal(await page.evaluate(()=>__canyon.rubble.items.length),0);
 assert.deepEqual(errors,[]);console.log('Canyon bridges: PASS');
}finally{await browser.close();}
