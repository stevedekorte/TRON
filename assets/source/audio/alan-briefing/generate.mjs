// Alan-1's message for the briefing (src/briefing/): node assets/source/audio/alan-briefing/generate.mjs <line>…
// Costs about 5 Runway credits a line. Refuses to replace a master that is there.
import {readFile,writeFile,access} from 'node:fs/promises';
const DIR='assets/source/audio/alan-briefing/',REFERENCE='test-results/team-voices/alan-voice/alan-voice-reference.mp3';
const LINES={
 journey:{script:"Clu, this is Alan-1. We don't have much time. Find the broken Recognizer, somewhere in the maze, and bring it back to life. Fly it out through the canyons. Then follow the beam, all the way to the MCP.",
  say:"Clue, this is Alan One. We don't have much time. Find the broken Recognizer, somewhere in the maze, and bring it back to life. Fly it out through the canyons. Then follow the beam, all the way to the M.C.P.",seconds:'twelve',
  how:'The opening of a secret message: quiet, close and urgent, but clear. Natural short pauses between the sentences.'},
 canyon:{script:'Fly it over the walls, out of the maze. Find the canyon to the west, and follow it.',   // in place of "Fly it out through the canyons"
  say:'Fly it over the walls, out of the maze. Find the canyon to the west, and follow it.',seconds:'five',
  how:'The middle of a secret message: quiet, close and urgent, but clear. He gives a friend directions, in two sentences with a natural short pause between them; the voice stays up at the end, as more follows.'},
 shield:{script:"This is what you're up against. Nothing gets through its shield. But look underneath.",
  say:"This is what you're up against. Nothing gets through its shield. But look underneath.",seconds:'five',
  how:'He is explaining a drawing to a friend. Grave at first; then "But look underneath" drops a little, as one who has found the way in.'},
 gap:{script:"There's a gap. Your disc will fit. Put it in right there…",
  say:"There's a gap. Your disc will fit. Put it in, right there...",seconds:'four',
  how:'Explaining a drawing to a friend, focused and precise. "Right there" is pointed and a little slower, the voice staying up, as the sentence is not finished.'},
 finished:{script:'…and the MCP is finished. Good luck, Clu.',
  say:'And the M.C.P. is finished. Good luck, Clue.',seconds:'three and a half',
  how:'Quiet conviction in the first sentence. A short pause. Then "Good luck, Clue" warm and sincere.'},
};
const key=(await readFile('credentials/RUNWAYML_API_KEY.txt','utf8')).trim(),base='https://api.dev.runwayml.com';
async function api(path,body){const r=await fetch(base+path,{method:body?'POST':'GET',headers:{Authorization:`Bearer ${key}`,'X-Runway-Version':'2024-11-06','Content-Type':'application/json'},body:body?JSON.stringify(body):undefined,signal:AbortSignal.timeout(45000)});if(!r.ok)throw Error(`Runway HTTP ${r.status}: ${(await r.text()).slice(0,800)}`);return r.json();}
const reference=await readFile(REFERENCE);
async function make(name){
 const line=LINES[name];if(!line)throw Error(`No line ${name}`);
 const out=`${DIR}${name}.mp3`;if(await access(out).then(()=>true,()=>false))throw Error(`${out} is there already`);
 const upload=await api('/v1/uploads',{filename:'alan-voice-reference.mp3',type:'ephemeral'}),form=new FormData();
 for(const [k,v] of Object.entries(upload.fields))form.append(k,v);
 form.append('file',new Blob([reference],{type:'audio/mpeg'}),'alan-voice-reference.mp3');
 const sent=await fetch(upload.uploadUrl,{method:'POST',body:form,signal:AbortSignal.timeout(60000)});if(!sent.ok)throw Error(`Upload HTTP ${sent.status}`);
 const request={model:'seed_audio',referenceAudios:[upload.runwayUri],promptText:`Generate only a single male voice speaking the following exact line: "${line.say}" Match the voice identity, timbre and accent of the man in @Audio1. ${line.how} Natural human speech, composed, sincere and intelligent; not theatrical, not shouting, no exaggerated bass. Take about ${line.seconds} seconds. Start speaking immediately and finish promptly. Voice only, dry recording, no music, background noises or extra words. Do not repeat the words from the reference recording.`,speechRate:0,outputFormat:'mp3'};
 const task=await api('/v1/sound_effect',request);
 await writeFile(`${DIR}${name}.json`,JSON.stringify({script:line.script,request:{...request,referenceAudios:[REFERENCE]},task,source:'Runway seed_audio, voice reference: user-supplied TRON (1982) film dialogue (AlanVoice.wav)',useConstraints:'Generated using a TRON (1982) film voice reference; underlying rights remain with respective owners.'},null,1)+'\n');
 console.log(name,'credits',task.estimatedCost?.credits);
 for(let i=0;i<50;i++){
  const r=await api(`/v1/tasks/${task.id}`);
  if(r.status==='SUCCEEDED'){const a=await fetch(r.output[0]);if(!a.ok)throw Error(`Download HTTP ${a.status}`);await writeFile(out,Buffer.from(await a.arrayBuffer()));console.log('saved',out);return;}
  if(['FAILED','CANCELED'].includes(r.status))throw Error(`${name}: ${JSON.stringify(r)}`);
  await new Promise(r=>setTimeout(r,2000));
 }
 throw Error(`${name}: timed out; task id is in the json`);
}
const results=await Promise.allSettled(process.argv.slice(2).map(make));
for(const r of results)if(r.status==='rejected'){console.error(r.reason.message);process.exitCode=1;}
