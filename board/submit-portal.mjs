#!/usr/bin/env node
// Submits a new version of the game to the Board Developer Portal (dev.board.fun) by
// driving the portal's own page in a visible Chromium window.
//
// Sign-in: the first run opens the portal's login page and waits while you sign in there
// yourself. The script never asks for, reads or prints your email, password or tokens; it
// only checks whether the page is signed in. The session is kept in a browser profile
// outside the repo (default ~/.board-portal-profile, or BOARD_PORTAL_PROFILE), so later
// runs skip the sign-in until the session expires. Delete that folder to sign out.
//
// It submits to your Library only. It never clicks "Publish to Playground".
//
// Usage:
//   node board/submit-portal.mjs [--zip encomterminal.webapp.zip] [--title "ENCOM Terminal"]
//        [--game <gameId>] [--whats-new "line"]... [--card image.jpeg] [--dry-run]
//   --dry-run fills in the form and stops before Submit, leaving the window open.
import {chromium} from 'playwright';
import {existsSync, statSync} from 'node:fs';
import {homedir} from 'node:os';
import {join, resolve} from 'node:path';

const PORTAL='https://dev.board.fun';
// ENCOM Terminal's game id on the portal (dev.board.fun/playground/<id>); --game overrides it,
// and --game '' looks the game up by --title instead.
const GAME_ID='e1ad6f62070053da9913b077d64c343f';
const LIMIT_BYTES=100*1024*1024;
const SIGN_IN_MINUTES=10, CHECKS_MINUTES=20;

function parseArgs(argv){
 const opts={zip:'encomterminal.webapp.zip',title:'ENCOM Terminal',game:GAME_ID,whatsNew:[],card:null,dryRun:false,
  profile:process.env.BOARD_PORTAL_PROFILE||join(homedir(),'.board-portal-profile')};
 for(let i=0;i<argv.length;i++){
  const a=argv[i],next=()=>{if(i+1>=argv.length)throw new Error(`${a} needs a value`);return argv[++i];};
  if(a==='--zip')opts.zip=next();else if(a==='--title')opts.title=next();else if(a==='--game')opts.game=next();
  else if(a==='--whats-new')opts.whatsNew.push(next());else if(a==='--card')opts.card=next();
  else if(a==='--profile')opts.profile=next();else if(a==='--dry-run')opts.dryRun=true;
  else if(a==='-h'||a==='--help'){console.log(readHelp());process.exit(0);}
  else throw new Error(`Unknown option ${a}`);
 }
 if(opts.whatsNew.length>3)throw new Error('At most three --whats-new lines.');
 return opts;
}
function readHelp(){return 'node board/submit-portal.mjs [--zip file] [--title name] [--game id] [--whats-new line]... [--card image] [--dry-run] [--profile dir]';}

// Only whether a session exists; the token itself never leaves the page.
const signedIn=page=>page.evaluate(()=>!!localStorage.getItem('user-api-token')&&!location.pathname.startsWith('/login')).catch(()=>false);

async function ensureSignedIn(page){
 await page.goto(`${PORTAL}/playground`,{waitUntil:'networkidle'});
 if(await signedIn(page))return;
 console.log(`Sign in to the Board Developer Portal in the browser window (waiting up to ${SIGN_IN_MINUTES} minutes)…`);
 const deadline=Date.now()+SIGN_IN_MINUTES*60e3;
 while(!(await signedIn(page))){
  if(Date.now()>deadline)throw new Error('Timed out waiting for sign-in.');
  await page.waitForTimeout(1000);
 }
 console.log('Signed in.');
}

async function findGameId(page,title){
 await page.goto(`${PORTAL}/playground`,{waitUntil:'networkidle'});
 const games=await page.$$eval('a[href^="/playground/"]',links=>links.map(a=>({href:a.getAttribute('href'),text:a.textContent.trim()})));
 const ids=new Map();
 for(const {href,text} of games){
  const m=href.match(/^\/playground\/([^/?#]+)$/);
  if(!m||['new','submissions','creator-name'].includes(m[1]))continue;
  ids.set(decodeURIComponent(m[1]),`${ids.get(decodeURIComponent(m[1]))??''} ${text}`.trim());
 }
 const matches=[...ids].filter(([,text])=>text.toLowerCase().includes(title.toLowerCase()));
 if(matches.length===1)return matches[0][0];
 const list=[...ids].map(([id,text])=>`  ${id}  ${text}`).join('\n')||'  (none found)';
 throw new Error(`${matches.length?'Several':'No'} games match "${title}". Pass --game <id>. Games on the page:\n${list}`);
}

async function fillForm(page,{gameId,zip,whatsNew,card}){
 await page.goto(`${PORTAL}/playground/new?replaces=${encodeURIComponent(gameId)}`,{waitUntil:'networkidle'});
 const form=page.locator('form.submit-form');
 await form.waitFor({timeout:30e3});
 const intro=await form.locator('p.field-hint').filter({hasText:'New version of'}).textContent().catch(()=>null);
 if(!intro)throw new Error('The page did not open as a new version of an existing game.');
 console.log(intro.trim());

 await form.locator('input[type=file][accept*=".zip"]').setInputFiles(zip);
 await page.waitForFunction(()=>!document.body.innerText.includes('Reading the file…'),null,{timeout:120e3});

 const whatsNewSection=form.locator('section.form-section').filter({has:page.locator('h3',{hasText:"What's new"})});
 const lines=whatsNewSection.locator('input, textarea');
 for(let i=0;i<whatsNew.length;i++)await lines.nth(i).fill(whatsNew[i]);

 if(card){
  await form.getByLabel('Upload a new one').check();
  await form.locator('input[type=file]:not([accept*=".zip"])').setInputFiles(card);
 }
 const errors=(await form.locator('.field-error').allTextContents()).map(t=>t.trim()).filter(Boolean);
 return {form,errors};
}

async function waitForChecks(page){
 await page.waitForURL(/\/playground\/submissions\//,{timeout:30*60e3});
 console.log(`Uploaded. Checks: ${page.url()}`);
 const deadline=Date.now()+CHECKS_MINUTES*60e3;
 let last='';
 for(;;){
  const stages=await page.$$eval('ol.stage-list li',items=>items.map(li=>({
   status:(li.className.match(/stage--(\w+)/)||[])[1]||'?',text:li.innerText.replace(/\s+/g,' ').trim()})));
  const summary=stages.map(s=>`  [${s.status}] ${s.text}`).join('\n');
  if(summary!==last){console.log(summary||'  (waiting for checks)');last=summary;}
  const settled=stages.length&&stages.every(s=>!['pending','running','?'].includes(s.status));
  if(settled)return stages;
  if(Date.now()>deadline)throw new Error('Timed out waiting for the checks.');
  await page.waitForTimeout(5000);
 }
}

async function main(){
 const opts=parseArgs(process.argv.slice(2));
 const zip=resolve(opts.zip);
 if(!existsSync(zip))throw new Error(`No file at ${zip}. Build it with: npm run board:pack`);
 const size=statSync(zip).size;
 if(size>LIMIT_BYTES)throw new Error(`${zip} is ${(size/2**20).toFixed(1)} MB; the portal's limit is 100 MB.`);
 if(opts.card&&!existsSync(resolve(opts.card)))throw new Error(`No title card at ${resolve(opts.card)}`);

 const context=await chromium.launchPersistentContext(opts.profile,{headless:false,viewport:null});
 const page=context.pages()[0]??await context.newPage();
 try{
  await ensureSignedIn(page);
  const gameId=opts.game||await findGameId(page,opts.title);
  console.log(`Game ${gameId}; file ${zip} (${(size/2**20).toFixed(1)} MB).`);
  const {form,errors}=await fillForm(page,{gameId,zip,whatsNew:opts.whatsNew,card:opts.card&&resolve(opts.card)});
  if(errors.length)console.log(`The form shows:\n${errors.map(e=>`  ${e}`).join('\n')}`);
  if(opts.dryRun){
   console.log('Dry run: the form is filled in and not submitted. Check it in the window, then close the window.');
   await page.waitForEvent('close',{timeout:0});
   return;
  }
  await form.locator('button[type=submit]').click();
  const stages=await waitForChecks(page);
  const failed=stages.filter(s=>s.status==='failed');
  const status=await page.locator('.submission-head .status-badge').first().textContent().catch(()=>'');
  console.log(failed.length?`Checks failed (${status.trim()}).`:`Checks finished: ${status.trim()}.`);
  process.exitCode=failed.length?1:0;
 }finally{
  await context.close().catch(()=>{});
 }
}

main().catch(error=>{console.error(error.message);process.exit(1);});
