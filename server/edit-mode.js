// The editor (edit.html, development only): hands what the user asks for, with what they look at, to the
// Claude Code on this computer, which changes the project's files. Reached from this computer alone.
import {spawn,execFile} from 'node:child_process';
import {createHash,randomBytes,randomUUID,timingSafeEqual} from 'node:crypto';
import {mkdir,readFile,rename,rm,stat,writeFile} from 'node:fs/promises';
import {promisify} from 'node:util';
import {dirname,isAbsolute,join,relative,sep} from 'node:path';
import {fileURLToPath} from 'node:url';
const ROOT=fileURLToPath(new URL('../',import.meta.url)),run=promisify(execFile);
export const EDIT_LIMITS=Object.freeze({bodyBytes:12*1024*1024,textLength:4000,fileBytes:3*1024*1024,jobMs:20*60*1000,kept:40});
const TEXT=/\.(m?js|json|html|css|md|txt|py|sh|glsl|svg)$/i,quickHash=s=>s===null?null:createHash('sha256').update(s).digest('hex');
// It edits files and runs tests by itself. Nothing is committed, sent or deployed, and keys are not read.
const ALLOWED=['Read','Glob','Grep','Edit','Write','Bash(node --test:*)','Bash(node --check:*)','Bash(node tools/build/build-docs.mjs)','Bash(git diff:*)','Bash(git status:*)','Bash(git log:*)','Bash(ls:*)','Bash(grep:*)'];
const DENIED=['Read(./credentials/**)','Read(./.env*)','Read(./.dev.vars*)','Edit(./credentials/**)','Edit(./.git/**)','Bash(git commit:*)','Bash(git push:*)','Bash(git reset:*)','Bash(git checkout:*)','Bash(git clean:*)','Bash(git stash:*)','Bash(npm run site:*)','Bash(npm run worker:*)','Bash(npx wrangler:*)','WebFetch','WebSearch'];
export function claudeArguments(session){
 return ['-p','--output-format','stream-json','--verbose','--permission-mode','acceptEdits','--permission-prompts','none','--setting-sources','project,local','--strict-mcp-config','--no-chrome','--tools','Read,Glob,Grep,Edit,Write,Bash',
  '--allowedTools',...ALLOWED,'--disallowedTools',...DENIED,...(session?['--resume',session]:[])];
}
export function editPrompt({text,context,image,first}){
 return `${first?`You are working with the user inside this project's own editor: they fly about in the running game, point at things and ask for changes, which you make in the source files. Read AGENTS.md first if you have not.
- Make the change itself, as small as it can be; do not only describe it. If the request cannot be understood, ask one short question instead and change nothing.
- The editor loads the new version by itself once you finish. Do not start servers or browsers, and do not touch edit.html, src/editor, src/app/edit-mode.js, server or vite.config.js unless the request is about the editor.
- Afterwards run the unit tests that concern what you changed (node --test tests/unit/<file>). Do not commit.
- Answer in one to three plain sentences: what is different now. No code, no lists of files.

`:''}What the user looks at (data from the game; world axes x, y up, z = -s; meters):
${JSON.stringify(context,null,1)}
A picture of it: ${image?`${image} (read it)`:'none'}.

The user's request:
${text}`;
}
/** Runs Claude Code on a request: {text, session}. `onEvent` gets {progress} and {file}. */
export function claudeRunner({command=process.env.TRON_EDIT_CLAUDE||'claude',cwd=ROOT}={}){
 return ({prompt,session,signal,onEvent})=>new Promise((resolve,reject)=>{
  // Started from within another Claude Code, it must not take itself for a part of that one.
  const env=Object.fromEntries(Object.entries(process.env).filter(([k])=>!/^CLAUDE(CODE|_CODE)/.test(k)));
  const child=spawn(command,claudeArguments(session),{cwd,env,stdio:['pipe','pipe','pipe'],signal});let buffer='',errors='',result=null;
  child.stdin.on('error',()=>{});child.stdin.end(prompt);child.stderr.on('data',c=>{errors=(errors+c).slice(-1500);});
  child.stdout.on('data',c=>{
   buffer+=c;let n;
   while((n=buffer.indexOf('\n'))>=0){
    const line=buffer.slice(0,n);buffer=buffer.slice(n+1);let e;try{e=JSON.parse(line);}catch{continue;}
    if(e.type==='result')result=e;
    if(e.type==='assistant')for(const part of e.message?.content??[]){
     if(part.type==='text'&&part.text.trim())onEvent({progress:part.text.trim()});
     if(part.type==='tool_use'){
      const file=part.input?.file_path,name=file?file.split('/').pop():'';
      if(['Edit','Write'].includes(part.name)&&file)onEvent({file});
      onEvent({progress:{Read:`Reading ${name}`,Edit:`Changing ${name}`,Write:`Writing ${name}`,Grep:'Searching',Glob:'Searching',Bash:part.input?.description||'Running a check'}[part.name]??part.name});
     }
    }
   }
  });
  child.on('error',e=>reject(e.code==='ENOENT'?Error('Claude Code was not found on this computer.'):e));
  child.on('close',code=>result&&!result.is_error?resolve({text:String(result.result??'').trim(),session:result.session_id}):reject(Error((result?.result||errors.trim()||`Claude Code stopped (${code}).`).slice(0,600))));
 });
}
export function createEditMiddleware({root=ROOT,storeDir=join(root,'.local/edit-mode'),runner=claudeRunner({cwd:root}),api='/api/edit-mode'}={}){
 const token=randomBytes(24).toString('hex'),file=join(storeDir,'state.json');let state={session:null,jobs:[]},active=null,busy=false;
 const ready=(async()=>{await mkdir(storeDir,{recursive:true});try{state=JSON.parse(await readFile(file,'utf8'));}catch{}
  // Cut off when the server stopped.
  for(const j of state.jobs)if(j.status==='working')Object.assign(j,{status:'failed',message:'Interrupted: the local server was restarted.'});})();
 const save=async()=>{state.jobs=state.jobs.slice(-EDIT_LIMITS.kept);await writeFile(file+'.tmp',JSON.stringify(state,null,1));await rename(file+'.tmp',file);};
 const git=async(...args)=>(await run('git',args,{cwd:root,maxBuffer:64*1024*1024,encoding:'utf8'})).stdout;
 const content=async path=>{try{return await readFile(join(root,path),'utf8');}catch{return null;}};
 /** What files with changes not committed yet hold now: the others can be had from git. */
 async function uncommitted(){
  const kept=new Map(),paths=(await git('ls-files','-z','-m','-o','--exclude-standard')).split('\0').filter(p=>TEXT.test(p));
  for(const p of new Set(paths)){try{if((await stat(join(root,p))).size<=EDIT_LIMITS.fileBytes)kept.set(p,await readFile(join(root,p),'utf8'));}catch{kept.set(p,null);}}
  return kept;
 }
 const before=async(kept,path)=>{if(kept.has(path))return kept.get(path);try{return await git('show',`HEAD:${path}`);}catch{return null;}};
 const inside=path=>{const p=relative(root,isAbsolute(path)?path:join(root,path));return p&&!p.startsWith('..')&&!isAbsolute(p)?p.split(sep).join('/'):null;};
 async function ask({text,context,screenshot}){
  if(typeof text!=='string'||!text.trim()||text.length>EDIT_LIMITS.textLength)throw Error(`Describe the change in 1 to ${EDIT_LIMITS.textLength} characters.`);
  const id=randomUUID(),dir=join(storeDir,id);await mkdir(dir,{recursive:true});
  let image=null;const shot=/^data:image\/jpeg;base64,([A-Za-z0-9+/=]+)$/.exec(screenshot??'');
  if(shot){image=join(dir,'view.jpg');await writeFile(image,Buffer.from(shot[1],'base64'));}
  const job={id,at:new Date().toISOString(),text:text.trim(),status:'working',message:'Starting Claude Code',files:[]},kept=await uncommitted(),touched=new Set(),stop=new AbortController();
  state.jobs.push(job);await save();
  const timer=setTimeout(()=>stop.abort(),EDIT_LIMITS.jobMs);
  active={job,stop,done:(async()=>{
   try{
    const answer=await runner({prompt:editPrompt({text:job.text,context,image,first:!state.session}),session:state.session,signal:stop.signal,onEvent:e=>{if(e.progress)job.message=String(e.progress).slice(0,300);if(e.file){const p=inside(e.file);if(p)touched.add(p);}}});
    state.session=answer.session??state.session;job.message=answer.text||'Done.';job.status='done';
   }catch(error){job.status=stop.signal.aborted?'stopped':'failed';job.message=stop.signal.aborted?'Stopped.':error.message;
    // A conversation that cannot be gone on with is begun anew next time.
    if(/No conversation found|session/i.test(error.message))state.session=null;}
   clearTimeout(timer);
   for(const path of touched){
    const was=await before(kept,path),now=await content(path);if(was===now)continue;
    const n=job.files.length;if(was!==null)await writeFile(join(dir,`before-${n}`),was);
    job.files.push({path,created:was===null,after:quickHash(now)});
   }
   active=null;await save();
  })()};
  return job;
 }
 /** Takes back the last request's changes, except in files changed again since. */
 async function undo(){
  const job=state.jobs.filter(j=>j.files.length&&!j.undone).at(-1);if(!job)throw Error('There is nothing to undo.');
  const left=[];
  for(const [n,f] of job.files.entries()){
   if(quickHash(await content(f.path))!==f.after){left.push(f.path);continue;}
   if(f.created)await rm(join(root,f.path));else{await mkdir(dirname(join(root,f.path)),{recursive:true});await writeFile(join(root,f.path),await readFile(join(storeDir,job.id,`before-${n}`),'utf8'));}
  }
  job.undone=true;
  // Said to Claude with the next request, which would otherwise still count on them.
  state.jobs.push({id:randomUUID(),at:new Date().toISOString(),text:null,status:'done',message:`Undone: ${job.text}${left.length?`. Changed again since, so left as they are: ${left.join(', ')}`:''}`,files:[],undid:job.id});state.note=`(The user has undone your changes for: "${job.text}".)\n`;await save();return job;
 }
 const middleware=async(req,res,next)=>{
  const path=req.url?.split('?')[0];if(!path?.startsWith(api+'/'))return next();
  const send=(code,value)=>{if(!res.writableEnded){res.writeHead(code,{'Content-Type':'application/json','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});res.end(JSON.stringify(value));}};
  try{
   const host=new URL(`http://${req.headers.host}`).hostname,from=req.socket?.remoteAddress??'';
   if(!['localhost','127.0.0.1','[::1]'].includes(host)||!/^(::1|(::ffff:)?127\.)/.test(from))return send(403,{error:'The editor works on this computer only.'});
   if(req.headers.origin&&new URL(req.headers.origin).host!==req.headers.host||['cross-site','same-site'].includes(req.headers['sec-fetch-site']))return send(403,{error:'Origin rejected'});
  }catch{return send(403,{error:'Origin rejected'});}
  try{
   await ready;
   if(req.method==='GET'&&path===`${api}/state`)return send(200,{token,working:!!active,jobs:state.jobs});
   if(req.method!=='POST')return send(405,{error:'Method not allowed'});
   const got=Buffer.from(String(req.headers['x-edit-token']??'')),want=Buffer.from(token);
   if(got.length!==want.length||!timingSafeEqual(got,want))return send(403,{error:'The local server was restarted; try again.'});
   if(req.headers['content-type']?.split(';')[0]!=='application/json')return send(415,{error:'JSON required'});
   let size=0;const chunks=[];for await(const c of req){size+=c.length;if(size>EDIT_LIMITS.bodyBytes)return send(413,{error:'The picture is too large.'});chunks.push(c);}
   const body=JSON.parse(Buffer.concat(chunks).toString('utf8')||'{}');
   if(path===`${api}/stop`){active?.stop.abort();await active?.done;return send(200,{});}
   if(busy||active)return send(409,{error:'Claude is still working on the last request.'});
   busy=true;
   try{
    if(path===`${api}/ask`){if(state.note&&typeof body.text==='string'){body.context={note:state.note.trim(),...body.context};state.note=null;}return send(202,{job:await ask(body)});}
    if(path===`${api}/undo`)return send(200,{job:await undo()});
    if(path===`${api}/fresh`){state.session=null;state.jobs=[];await save();return send(200,{});}
    send(404,{error:'Unknown request'});
   }finally{busy=false;}
  }catch(error){send(400,{error:String(error.message||error).slice(0,400)});}
 };
 middleware.close=async()=>{active?.stop.abort();await active?.done;};middleware.settled=()=>active?.done;
 return middleware;
}
export function editModePlugin(){
 return {name:'local-edit-mode',apply:'serve',configureServer(server){const m=createEditMiddleware();server.middlewares.use(m);server.httpServer?.once('close',()=>{void m.close();});}};
}
