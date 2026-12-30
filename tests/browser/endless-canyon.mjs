// The endless canyon's test page, flown by its automatic pilot. Screenshots in test-results/endless-canyon/.
import {chromium} from '@playwright/test';
import assert from 'node:assert/strict';
import {mkdirSync} from 'node:fs';
const out='test-results/endless-canyon';mkdirSync(out,{recursive:true});
const browser=await chromium.launch({channel:process.env.TRON_BROWSER_CHANNEL||'chrome',headless:true,args:['--mute-audio']});
try{
 const page=await browser.newPage({viewport:{width:1200,height:675}}),errors=[];
 page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
 await page.goto(`${process.env.TRON_URL||'http://127.0.0.1:5173'}/endless-canyon.html?seed=1982`);
 await page.waitForFunction(()=>window.__canyon,null,{timeout:60000});await page.waitForTimeout(600);
 await page.screenshot({path:`${out}/start.png`});
 // One view inside each kind of canyon and chamber near the start.
 const views=await page.evaluate(async()=>{
  const {canyon,chamber,linksFrom}=await import('/src/canyon/generate.js'),found={};
  for(let i=-6;i<=6;i++)for(let j=-6;j<=6;j++){
   const c=chamber(1982,i,j),g=c.gates[0];if(!found[c.kind]){const d=c.radius-22;found[c.kind]={x:c.x+g.ux*d,s:c.s+g.us*d,yaw:-Math.atan2(-g.ux,-g.us),y:20};}
   for(const [dir,yes] of Object.entries(linksFrom(1982,i,j))){if(!yes)continue;const q=canyon(1982,i,j,dir);if(found[q.kind])continue;const k=Math.min(q.line.length-2,q.kind==='straight'?1:2),a=q.line[k],b=q.line[k+1],l=Math.hypot(b.x-a.x,b.s-a.s);found[q.kind]={x:a.x+(b.x-a.x)*25/l,s:a.s+(b.s-a.s)*25/l,yaw:-Math.atan2(b.x-a.x,b.s-a.s),y:17};}
  }
  return found;
 });
 for(const [name,at] of Object.entries(views)){await page.evaluate(at=>__canyon.place({...at,speed:0,vy:0}),at);await page.waitForTimeout(250);await page.screenshot({path:`${out}/${name}.png`});}
 assert.equal(Object.keys(views).length,12);
 // A flight of its own: what is drawn stays bounded and nothing breaks.
 // N: another canyon, from the opening again.
 await page.keyboard.press('KeyN');await page.waitForFunction(()=>__canyon.opening?.time>.3,null,{timeout:5000});assert.notEqual(await page.evaluate(()=>new URLSearchParams(location.search).get('seed')),'1982');
 // Into a wall: it breaks up, shown so, and is whole again.
 await page.evaluate(()=>{__canyon.start(1982,false);__canyon.craft.yaw+=.9;__canyon.craft.speed=40;});await page.keyboard.down('w');await page.waitForFunction(()=>__canyon.craft.apart,null,{timeout:8000});await page.keyboard.up('w');await page.waitForTimeout(700);
 await page.screenshot({path:`${out}/apart.png`});
 const apart=await page.evaluate(()=>{const {parts}=__canyon.craftModel;return {blocks:parts.length,moved:parts.filter(p=>p.part.position.distanceTo(p.centre)>.5).length};});
 assert.equal(apart.blocks,15);assert.ok(apart.moved>=10,`${apart.moved} blocks moved`);
 await page.waitForFunction(()=>!__canyon.craft.apart,null,{timeout:8000});
 const sounds=await page.evaluate(()=>({loaded:Object.keys(__canyon.sound.buffers).length,played:__canyon.sound.played}));
 assert.equal(sounds.loaded,12);assert.ok(sounds.played.includes('crash')&&sounds.played.includes('reform'),sounds.played.join());
 await page.evaluate(()=>{__canyon.start(1982,false);__canyon.toggleAuto();});await page.keyboard.press('KeyM');
 const times=await page.evaluate(()=>new Promise(done=>{const t=[];let last=performance.now();const f=now=>{t.push(now-last);last=now;t.length<1500&&now-t0<25000?requestAnimationFrame(f):done(t.slice(5).sort((a,b)=>a-b));};const t0=performance.now();requestAnimationFrame(f);}));
 await page.screenshot({path:`${out}/map.png`});
 const state=await page.evaluate(()=>({flown:__canyon.craft.flown,hits:__canyon.craft.hits,pieces:__canyon.around.pieces.size,triangles:__canyon.renderer.info.render.triangles,geometries:__canyon.renderer.info.memory.geometries}));
 assert.ok(state.flown>500);assert.equal(state.hits,0);assert.ok(state.pieces<60&&state.geometries<200);
 // Ten thousand kilometres out it is as steady as at the start.
 await page.evaluate(async()=>{const {chamber}=await import('/src/canyon/generate.js'),c=chamber(1982,10000,10000),g=c.gates[0];__canyon.place({x:c.x+g.ux*60,s:c.s+g.us*60,yaw:-Math.atan2(g.ux,g.us),y:20,speed:0});});await page.waitForTimeout(400);
 await page.screenshot({path:`${out}/far.png`});
 assert.deepEqual(errors,[]);console.log('Endless canyon: PASS',{...state,medianFrameMs:times[times.length>>1].toFixed(1),slowestFrames:times.slice(-3).map(t=>t.toFixed(0)).join(' ')});
}finally{await browser.close();}
