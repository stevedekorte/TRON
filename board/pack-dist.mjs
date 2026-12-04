// Builds the Board package input: a copy of the site build (dist) without what
// the Board never loads, so the upload stays under the Developer Portal's 100 MB
// limit. Run by `npm run board:pack`; the website build is left untouched.
//  - docs/ (the documentation site) and the MCP page with its badge image
//  - plain-named audio that also ships under a hashed name (the game requests
//    only the hashed copies; the plain names are just lookup keys)
//  - the solar sailer model (low-power settings never load it)
//  - website-only pages (offline-cache pages and sw.js, events/ launch pages, developer pages)
//  - BIT (bit/, except exit-confirm.js which index.html loads) and the MCP page's
//    code: both use the microphone / speech recognition, which Board games may not
// Board rejects packages with eval() or inline scripts, so index.html's inline
// scripts move to files loaded at the same place (same order), its inline click
// handler becomes a listener, and the Cloudflare analytics loader is dropped (the
// Board runs offline). The build fails if any inline script or handler remains.
// Usage: node board/pack-dist.mjs <dist> <out>
import {cpSync,rmSync,readdirSync,existsSync,statSync,readFileSync,writeFileSync} from 'node:fs';
import {join,relative} from 'node:path';

const [source='dist',out='dist-board']=process.argv.slice(2);
const HASHED=/^(.*)-[0-9a-f]{16}(\.[a-z0-9]+)$/;

rmSync(out,{recursive:true,force:true});
cpSync(source,out,{recursive:true});

const removed=[];
const remove=path=>{const size=sizeOf(path);rmSync(path,{recursive:true,force:true});removed.push([relative(out,path),size]);};
function sizeOf(path){const s=statSync(path);return s.isDirectory()?readdirSync(path).reduce((n,e)=>n+sizeOf(join(path,e)),0):s.size;}

for(const path of ['docs','mcp.html','mcp-voice-comparison.html','events','pwa-start.html','update.html','audio.html','carrier.html','raycast-cycle.html','sw.js'].map(p=>join(out,p)))if(existsSync(path))remove(path);
if(existsSync(join(out,'bit')))for(const name of readdirSync(join(out,'bit')))if(name!=='exit-confirm.js')remove(join(out,'bit',name));
if(existsSync(join(out,'src/analytics/bit-play.js')))remove(join(out,'src'));
for(const name of readdirSync(join(out,'assets'))){
  if(/^MCP-.*\.png$/.test(name)||/^(mcp|face)-.*\.js$/.test(name)||/^tron_1982_solar_sailer-.*\.glb$/.test(name))remove(join(out,'assets',name));
}
// Plain copies in assets/audio and audio/ whose hashed twin is in assets/audio.
const hashed=new Set(readdirSync(join(out,'assets/audio')).map(n=>n.match(HASHED)).filter(Boolean).map(m=>m[1]+m[2]));
for(const dir of ['assets/audio','audio'].map(d=>join(out,d)).filter(existsSync)){
  for(const name of readdirSync(dir))if(!HASHED.test(name)&&hashed.has(name))remove(join(dir,name));
}
// Inline code out of index.html.
const indexPath=join(out,'index.html');
let html=readFileSync(indexPath,'utf8');
// Cloudflare Web Analytics: its template and the inline loader that follows it.
html=html.replace(/[ \t]*<!-- Cloudflare Web Analytics[\s\S]*?<\/template>\s*<script>[\s\S]*?<\/script>\n?/,'');
let inlineCount=0;
html=html.replace(/<script>([\s\S]*?)<\/script>/g,(_,code)=>{
  const name=`board-inline-${++inlineCount}.js`;
  writeFileSync(join(out,name),code.trim()+'\n');
  return `<script src="./${name}"></script>`;
});
let reloads=0;
html=html.replace(/ onclick="location\.reload\(\)"/g,()=>{reloads++;return ' data-board-reload';});
if(reloads){
  writeFileSync(join(out,'board-handlers.js'),"document.addEventListener('click',event=>{if(event.target.closest?.('[data-board-reload]'))location.reload();});\n");
  html=html.replace('</body>','<script src="./board-handlers.js"></script>\n</body>');
}
writeFileSync(indexPath,html);
// Nothing inline may remain in any page Board will open.
const pages=[];(function walk(d){for(const e of readdirSync(d,{withFileTypes:true})){const p=join(d,e.name);if(e.isDirectory())walk(p);else if(e.name.endsWith('.html'))pages.push(p);}})(out);
for(const page of pages){
  const text=readFileSync(page,'utf8');
  const inline=[...text.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/g)].filter(([,attrs,code])=>!/\bsrc=/.test(attrs)&&code.trim()&&!/type="application\/(ld\+)?json"/.test(attrs));
  const handlers=text.match(/<[^<>]*\son[a-z]+="[^"]*"[^<>]*>/g)??[];
  if(inline.length||handlers.length)throw new Error(`${relative(out,page)} still has ${inline.length} inline script(s) and ${handlers.length} inline handler(s)`);
}
// No eval, and none of the permission-gated APIs Board games may not use.
const FORBIDDEN=/\beval\(|new Function\(|getUserMedia|SpeechRecognition|geolocation\.|navigator\.vibrate|requestMIDIAccess|navigator\.(bluetooth|usb|serial|hid)\b/;
const scripts=[];(function walk(d){for(const e of readdirSync(d,{withFileTypes:true})){const p=join(d,e.name);if(e.isDirectory())walk(p);else if(e.name.endsWith('.js'))scripts.push(p);}})(out);
for(const path of scripts){const hit=readFileSync(path,'utf8').match(FORBIDDEN);if(hit)throw new Error(`${relative(out,path)} uses ${hit[0]}`);}
console.log(`Board package input: ${inlineCount} inline script(s) moved to files, ${reloads} inline handler(s) replaced; ${pages.length} page(s) checked.`);
const mb=n=>(n/1048576).toFixed(1);
console.log(`Board package input: removed ${removed.length} entries (${mb(removed.reduce((n,[,s])=>n+s,0))} MB); ${mb(sizeOf(out))} MB remain in ${out}.`);
