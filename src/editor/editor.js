// The editor's page (edit.html): the game in a frame beside a conversation with the Claude Code on this
// computer (server/edit-mode.js). When files have changed, the new version loads in a second frame behind
// the first and takes its place once it is ready, seen from the same spot: no reload, and a version that
// does not start never replaces one that does.
const $=id=>document.getElementById(id),API='/api/edit-mode',READY_MS=45000;
const wait=ms=>new Promise(r=>setTimeout(r,ms)),seed=Math.floor(Math.random()*2**32);
let frame=null,token='',jobs=[],queue=[],working=false,loading=0,seen=new Set(),first=true;
const game=()=>frame?.contentWindow?.__edit;
const news=text=>{$('news').textContent=text;};
function showPicked(p){$('picked').textContent=p?`◆ ${p.object}${p.wall?`, wall ${p.wall.id}`:''} at x ${p.x}, y ${p.y}, s ${p.s}`:'Nothing picked: about the whole view';}
window.__editor={picked:showPicked,write(){$('text').focus();},speed(k){news(`Speed ${Math.round(k*180)} m/s`);clearTimeout(window.__speed);window.__speed=setTimeout(()=>news(''),900);}};
const address=()=>{const q=new URLSearchParams({edit:1,layoutSeed:seed,runSeed:seed});if($('game').value==='mcp')q.set('mcp',1);return `/?${q}`;};
/** Loads the files as they are now, behind what is seen; true once it is shown. */
async function load(files=[]){
 const turn=++loading,old=frame;news(old?'Loading the new version…':'Loading…');
 // A file that cannot be read says why at once.
 for(const f of files.filter(f=>/^src\/.*\.js$/.test(f))){const r=await fetch('/'+f,{headers:{Accept:'*/*'},cache:'no-store'});if(r.status>=500){const t=await r.text();return refuse(`${f} has a mistake: ${(t.match(/"message":"(.*?)","stack/)?.[1]??'it cannot be read').slice(0,300)}`);}}
 const next=document.createElement('iframe');next.title='The game';if(old)next.className='coming';next.src=address();$('stage').append(next);
 let trouble='';const t0=performance.now();
 while(performance.now()-t0<READY_MS){
  await wait(60);if(turn!==loading){next.remove();return false;}
  const w=next.contentWindow;if(!w)continue;
  if(!w.__listened&&w.location.href!=='about:blank'){w.__listened=true;w.addEventListener('error',e=>{trouble||=e.message||(e.target?.src?`${new URL(e.target.src).pathname} does not load`:'');},true);w.addEventListener('unhandledrejection',e=>{trouble||=String(e.reason?.message??e.reason);});}
  if(w.__edit?.ready){
   const pose=old?.contentWindow?.__edit?.pose;if(pose)w.__edit.pose=pose;
   await w.__edit.picture();await w.__edit.picture();   // drawn from there, twice
   if(turn!==loading){next.remove();return false;}
   const typing=document.activeElement===$('text');
   const late=old?.contentWindow?.__edit?.pose;if(late)w.__edit.pose=late;
   next.className='';old?.remove();frame=next;if(!typing)next.focus();showPicked(w.__edit.pose.picked);news('');return true;
  }
  const e=w.document?.getElementById('error');if(e&&!e.hidden){trouble||=w.document.getElementById('error-message')?.textContent||'The game stopped.';break;}
  if(trouble&&performance.now()-t0>12000)break;
 }
 next.remove();return refuse(trouble||'It did not start in time.');
}
function refuse(why){
 news('The new version does not start; this is the one before.');
 const p=document.createElement('p');p.className='failed';p.textContent=`The new version does not start: ${why}`;
 const b=document.createElement('button');b.textContent='ASK CLAUDE TO FIX IT';b.onclick=()=>{b.remove();send(`The new version does not start. Please fix it. The error: ${why}`);};
 $('log').append(p,b);$('log').scrollTop=1e9;return false;
}
async function call(path,body){
 const r=await fetch(API+path,body===undefined?{cache:'no-store'}:{method:'POST',headers:{'Content-Type':'application/json','X-Edit-Token':token},body:JSON.stringify(body)}),v=await r.json();
 if(!r.ok)throw Error(v.error);return v;
}
function draw(){
 const log=$('log'),end=log.scrollHeight-log.scrollTop-log.clientHeight<60,line=(box,cls,text)=>{const p=document.createElement('p');p.className=cls;p.textContent=text;box.append(p);};
 log.replaceChildren(...[...jobs,...queue.map(q=>({text:q.text,status:'waiting',message:'Waits for the one before',files:[]}))].map(j=>{
  const box=document.createElement('div');if(j.undone)box.className='undone';if(j.text)line(box,'asked',j.text);
  line(box,j.status==='failed'?'failed':'said',(j.status==='working'?'… ':'')+j.message);
  if(j.files.length)line(box,'files',j.files.map(f=>f.path).join(', '));return box;}));
 if(!jobs.length&&!queue.length)line(log,'said','Fly somewhere, click on what you mean, and say what should be different. Claude Code changes the files; the game shows it as soon as it is ready.');
 if(end)log.scrollTop=1e9;$('stop').hidden=!working;$('new').disabled=working||!jobs.length;$('undo').disabled=working||!jobs.some(j=>j.files.length&&!j.undone);
}
async function refresh(){
 const s=await call('/state');token=s.token;jobs=s.jobs;working=s.working;
 const fresh=jobs.filter(j=>j.status!=='working'&&!seen.has(j.id));for(const j of fresh)seen.add(j.id);
 draw();
 if(!first){const files=fresh.flatMap(j=>j.undid?jobs.find(o=>o.id===j.undid)?.files??[]:j.files).map(f=>f.path).filter(p=>!/^(docs|tests)\//.test(p));if(files.length)void load(fresh.some(j=>j.undid)?[]:files);}
 first=false;
}
async function next(){
 if(working||!queue.length)return;working=true;const q=queue.shift();
 try{await call('/ask',q);}catch(error){working=false;queue.unshift(q);draw();news(error.message);await wait(1500);return;}
 await refresh();
}
async function send(text){
 text=text.trim();if(!text)return;
 const g=game(),context={...g?.context};
 if(working||queue.length)context.asked='while you were still working on the request before: this picture shows the game without that change';
 queue.push({text,context,screenshot:g?await Promise.race([g.picture(),wait(2000).then(()=>null)]):null});draw();$('log').scrollTop=1e9;void next();
}
$('form').onsubmit=e=>{e.preventDefault();const t=$('text').value;$('text').value='';void send(t);};
$('text').onkeydown=e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing){e.preventDefault();$('form').requestSubmit();}else if(e.key==='Escape')frame?.focus();};
$('stop').onclick=()=>{queue=[];void call('/stop',{}).then(refresh);};
$('undo').onclick=()=>call('/undo',{}).then(refresh,error=>news(error.message));
$('new').onclick=()=>call('/fresh',{}).then(()=>{seen=new Set();return refresh();},error=>news(error.message));
$('reload').onclick=()=>void load();$('game').onchange=()=>void load();
showPicked(null);void load();
for(;;){try{await refresh();await next();}catch{news('The local server does not answer.');}await wait(working?600:2500);}
