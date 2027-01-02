import test from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {execFileSync} from 'node:child_process';
import {mkdtemp,writeFile,readFile,rm,mkdir} from 'node:fs/promises';
import {existsSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createEditMiddleware,claudeArguments} from '../../server/edit-mode.js';
async function studio(t,runner){
 const root=await mkdtemp(join(tmpdir(),'tron-edit-')),git=(...a)=>execFileSync('git',['-c','user.name=t','-c','user.email=t@t',...a],{cwd:root,stdio:'pipe'});
 await mkdir(join(root,'src'));await writeFile(join(root,'.gitignore'),'.local/\n');await writeFile(join(root,'src/a.js'),'a1\n');await writeFile(join(root,'src/b.js'),'b1\n');git('init','-q');git('add','-A');git('commit','-qm','x');
 await writeFile(join(root,'src/b.js'),'b2, not committed\n');
 const m=createEditMiddleware({root,runner:args=>runner({...args,root})}),server=createServer((q,s)=>m(q,s,()=>{s.statusCode=404;s.end();}));
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const base=`http://127.0.0.1:${server.address().port}/api/edit-mode`;
 t.after(async()=>{await m.close();server.close();await rm(root,{recursive:true});});
 const state=async()=>(await fetch(base+'/state')).json(),{token}=await state();
 const post=(path,body,headers={})=>fetch(base+path,{method:'POST',headers:{'Content-Type':'application/json','X-Edit-Token':token,...headers},body:JSON.stringify(body)});
 return {root,state,post,settled:m.settled,read:p=>readFile(join(root,p),'utf8')};
}
test('a request changes files, goes on in the same conversation, and can be undone, also over changes not committed',async t=>{
 const asked=[];const s=await studio(t,async({prompt,session,root,onEvent})=>{
  asked.push({prompt,session});for(const [p,v] of [['src/a.js','a2\n'],['src/b.js','b3\n'],['src/new.js','n\n']]){await writeFile(join(root,p),v);onEvent({file:join(root,p)});}
  onEvent({file:'/etc/hosts'});return {text:'Changed.',session:'one'};});
 assert.equal((await s.post('/ask',{text:'make it taller',context:{camera:1}})).status,202);await s.settled();
 let {jobs}=await s.state();assert.equal(jobs[0].status,'done');assert.deepEqual(jobs[0].files.map(f=>f.path),['src/a.js','src/b.js','src/new.js']);assert.match(asked[0].prompt,/make it taller/);
 assert.equal((await s.post('/undo',{})).status,200);
 assert.equal(await s.read('src/a.js'),'a1\n');assert.equal(await s.read('src/b.js'),'b2, not committed\n');assert.ok(!existsSync(join(s.root,'src/new.js')));
 await s.post('/ask',{text:'again'});await s.settled();assert.equal(asked[1].session,'one');assert.match(asked[1].prompt,/has undone/);
 await writeFile(join(s.root,'src/a.js'),'changed by hand\n');await s.post('/undo',{});
 assert.equal(await s.read('src/a.js'),'changed by hand\n','later work is not lost');assert.equal(await s.read('src/b.js'),'b2, not committed\n');
});
test('one request at a time; it can be stopped; a failure is told',async t=>{
 const s=await studio(t,({signal,prompt})=>/fail/.test(prompt)?Promise.reject(Error('no sign-in')):new Promise((_,no)=>signal.addEventListener('abort',()=>no(Error('aborted')))));
 await s.post('/ask',{text:'long'});assert.equal((await s.post('/ask',{text:'two'})).status,409);assert.equal((await s.post('/undo',{})).status,409);
 await s.post('/stop',{});assert.equal((await s.state()).jobs[0].status,'stopped');
 await s.post('/ask',{text:'fail'});await s.settled();assert.equal((await s.state()).jobs[1].message,'no sign-in');
});
test('only this page on this computer may ask, and Claude may neither commit nor deploy',async t=>{
 const s=await studio(t,async()=>({text:'',session:'x'}));
 assert.equal((await s.post('/ask',{text:'x'},{'X-Edit-Token':'wrong'})).status,403);
 assert.equal((await s.post('/ask',{text:'x'},{Origin:'https://elsewhere.example'})).status,403);
 assert.equal((await s.post('/ask',{text:'x'},{'Content-Type':'text/plain'})).status,415);
 assert.equal((await s.post('/ask',{text:' '})).status,400);assert.equal((await s.state()).jobs.length,0);
 const a=claudeArguments('abc'),denied=a.slice(a.indexOf('--disallowedTools'));for(const d of ['Bash(git commit:*)','Bash(git push:*)','Bash(npm run site:*)','Read(./credentials/**)'])assert.ok(denied.includes(d));
 assert.ok(!a.some(v=>/bypass|dangerously/.test(v)));assert.deepEqual(a.slice(-2),['--resume','abc']);
});
