// RECOGNIZER: SHIFT+B saves a picture, by itself and from the menu; the game stands still meanwhile.
// Needs the dev server: npm run dev.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {chromium} from '@playwright/test';
const base=process.env.TRON_URL||'http://127.0.0.1:5173/',browser=await chromium.launch({channel:'chrome',headless:true,args:['--mute-audio']});
try{
 // No dialog in a headless browser: without the picker the file is downloaded; with a slow one the game waits.
 const context=await browser.newContext({viewport:{width:1000,height:560},acceptDownloads:true});
 await context.addInitScript(()=>{window.showSaveFilePicker=undefined;});
 const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
 const grab=async(where,file)=>{const [download]=await Promise.all([page.waitForEvent('download',{timeout:8000}),page.keyboard.press('Shift+KeyB')]);
  assert.match(download.suggestedFilename(),/^Recognizer-.*\.png$/);await download.saveAs(file);
  const bright=await where.evaluate(async data=>{const image=new Image();image.src=data;await image.decode();const c=document.createElement('canvas');c.width=image.width;c.height=image.height;const g=c.getContext('2d');g.drawImage(image,0,0);const d=g.getImageData(0,0,c.width,c.height).data;let n=0;for(let i=0;i<d.length;i+=4)if(d[i]+d[i+1]+d[i+2]>90)n++;return n/(d.length/4);},'data:image/png;base64,'+readFileSync(file).toString('base64'));
  assert.ok(bright>.1,`the picture is not black: ${bright}`);};
 await page.goto(base+'endless-canyon.html?seed=1982');await page.waitForFunction(()=>window.__canyon?.opening?.time>4,null,{timeout:60000});
 await grab(page,'test-results/canyon-screenshot-opening.png');assert.ok(await page.evaluate(()=>!!__canyon.opening),'the opening goes on');
 await page.evaluate(()=>__canyon.begin());await page.waitForTimeout(300);await grab(page,'test-results/canyon-screenshot.png');
 await page.evaluate(()=>{window.showSaveFilePicker=()=>new Promise((_,no)=>{window.cancel=()=>no(new DOMException('no','AbortError'));});});
 await page.keyboard.down('w');await page.waitForTimeout(400);await page.keyboard.press('Shift+KeyB');await page.waitForTimeout(100);
 const at=await page.evaluate(()=>__canyon.craft.flown);await page.waitForTimeout(500);assert.equal(await page.evaluate(()=>__canyon.craft.flown),at,'it stands still');
 await page.evaluate(()=>cancel());await page.waitForFunction(a=>__canyon.craft.flown>a,at,{timeout:3000});await page.keyboard.up('w');
 await page.goto(base);await page.waitForFunction(()=>window.__tron&&!document.querySelector('#start-recognizer').disabled,null,{timeout:60000});await page.locator('#start-recognizer').click();
 const frame=await (await page.waitForSelector('#canyon-panel')).contentFrame();await frame.waitForFunction(()=>window.__canyon?.opening?.time>1,null,{timeout:30000});await frame.evaluate(()=>__canyon.begin());await page.waitForTimeout(200);
 await grab(page,'test-results/canyon-screenshot-menu.png');
 assert.deepEqual(errors,[]);console.log('RECOGNIZER pictures saved');
}finally{await browser.close();}
