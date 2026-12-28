import test from 'node:test';
import assert from 'node:assert/strict';
import {createScenario} from '../../src/levels/scenario.js';
import {createRun} from '../../src/simulation/run.js';
import {deadEndSites} from '../../src/simulation/dead-ends.js';
import {bitFacts,sideOf,waysOn,wayBegins,BIT_FACTS} from '../../src/simulation/bit-facts.js';
import {updateBitGuide,askBit,answerBit,dropBitQuestion,canAskBit,BIT} from '../../src/simulation/bit-guide.js';
import {jevQuestion,BIT_FACTS_LENGTH} from '../../shared/jev-protocol.js';
import {SpeechInput,tidySpeech} from '../../src/audio/speech-input.js';
import {BitTalk} from '../../src/app/bit-talk.js';
import {JevClient} from '../../src/ai/jev-client.js';
const world=createScenario({layout:'blueprint',centralLabyrinth:true,outerMazes:false}).world;
const site=deadEndSites(world).filter(d=>d.depthMeters>50).sort((a,b)=>b.depthMeters-a.depthMeters)[0];
// Clu driving into a dead end, alone in the maze.
function entering(more={}){
 const run=createRun(1982,world);
 return Object.assign(run,{enemyTanks:[],recognizers:[],powerUps:[],time:100,speed:0,events:[],bitNextAt:1e9,
  x:site.x-Math.sin(site.yaw)*30,s:site.s+Math.cos(site.yaw)*30,yaw:site.yaw+Math.PI,turretYaw:0},more);
}
const near=(run,ahead,left,more={})=>({id:1,x:run.x-Math.sin(run.yaw)*ahead-Math.cos(run.yaw)*left,s:run.s+Math.cos(run.yaw)*ahead-Math.sin(run.yaw)*left,y:80,state:'patrol',health:3,...more});
const step=(run,seconds)=>{for(let i=0;i<Math.round(seconds*60);i++){run.time+=1/60;updateBitGuide(run,1/60);}};
const said=run=>run.events.filter(e=>e.type==='bitAnswer').map(e=>e.answer);

test('sides are those of Clu\'s view',()=>{
 const run=entering();
 for(const [a,l,side] of [[50,0,'ahead'],[0,50,'left'],[-50,0,'behind'],[0,-50,'right']])assert.equal(sideOf(run,near(run,a,l)),side);
 run.turretYaw=Math.PI/2;assert.equal(sideOf(run,near(run,0,50)),'ahead');
});
test('a dead end is told, and so is the way out of it',()=>{
 const run=entering();assert.equal(waysOn(run).deadEnd,true);assert.match(bitFacts(run),/Way ahead: dead end/);
 run.yaw=site.yaw;assert.equal(waysOn(run).deadEnd,false);
});
test('enemies: kind, distance, side, what they know; never beyond its reach',()=>{
 const run=entering();
 run.recognizers=[near(run,-60,0,{memory:{x:0,s:0,seenAt:99}}),near(run,170,0),near(run,40,0,{piloted:true})];
 run.enemyTanks=[near(run,0,40,{dormant:true})];
 const facts=bitFacts(run);
 assert.match(facts,/Enemies awake within 150 m: Recognizer, 60 m, behind, is after Clu\./);
 assert.match(facts,/Enemy behind: yes/);assert.match(facts,/Enemy ahead: no/);assert.match(facts,/Asleep near by: tank, 40 m, left/);
 assert.doesNotMatch(facts,/170 m/);assert.match(facts,/farther than 150 m: Bit does not know/);
});
test('how the way to the MCP begins',()=>{
 const run=entering({x:0,s:0,yaw:0});
 assert.deepEqual(wayBegins(run,[{x:0,s:0},{x:0,s:40},{x:60,s:40}]),{side:'ahead',turn:'right',metres:40});
 assert.equal(wayBegins(run,[{x:0,s:0},{x:0,s:-40}]).side,'behind');assert.equal(wayBegins(run,null),null);
 assert.match(bitFacts(entering()),/Best way to the MCP: Bit does not know/);
});
test('the facts stay within the relay\'s limit, whatever is near',()=>{
 assert.ok(BIT_FACTS.maxLength<=BIT_FACTS_LENGTH);
 const run=entering();run.recognizers=Array.from({length:30},(_,i)=>near(run,20+i,0,{memory:{}}));
 run.powerUps=['repair','cloak'].map((kind,id)=>({id,kind,x:run.x+20,s:run.s,takenAt:null,y:12}));run.enemyTanks=[near(run,20,0,{boss:true,dormant:true})];
 const facts=bitFacts(run);assert.ok(facts.length<BIT_FACTS.maxLength,String(facts.length));
 const state=JSON.parse(jevQuestion({controller:'bit',question:'is it safe',facts}).state);assert.equal(state.gameFacts,facts);
 for(const bad of ['',5,'x'.repeat(BIT_FACTS_LENGTH+1)])assert.throws(()=>jevQuestion({controller:'bit',question:'a',facts:bad}));
 assert.equal('gameFacts' in JSON.parse(jevQuestion({controller:'bit',question:'a'}).state),false);
});
test('asked, Bit comes out, finds the way meanwhile, answers once and goes',()=>{
 const run=entering();assert.equal(askBit(run),true);step(run,6);
 assert.equal(run.bit.phase,'ask');assert.ok(run.bitQuestion.way?.length>1);assert.deepEqual(said(run),[]);
 answerBit(run,'no');step(run,1);assert.deepEqual(said(run),['no']);
 step(run,BIT.answerSeconds+BIT.leaveSeconds+1);assert.equal(run.bit,null);assert.equal(run.bitQuestion,null);assert.equal(run.bitNextAt,1e9);
});
test('very sure: three times; not knowing: nothing said; dropped: it goes',()=>{
 const sure=entering();askBit(sure);step(sure,1);answerBit(sure,'yes',true);step(sure,4);assert.deepEqual(said(sure),['yes','yes','yes']);
 const unsure=entering();askBit(unsure);step(unsure,1);answerBit(unsure,null);step(unsure,.2);assert.ok(unsure.bit.unsureAt>0);step(unsure,4);assert.deepEqual(said(unsure),[]);assert.equal(unsure.bit,null);
 const dropped=entering();askBit(dropped);step(dropped,1);dropBitQuestion(dropped);step(dropped,3);assert.equal(dropped.bit,null);
 const forgotten=entering();askBit(forgotten);step(forgotten,BIT.maxQuestionSeconds+4);assert.equal(forgotten.bit,null);assert.equal(forgotten.bitQuestion,null);
});
test('a question while it leads the way: it goes on leading',()=>{
 const run=entering(),way=[{x:run.x,s:run.s},{x:site.x+Math.sin(site.yaw)*0,s:site.s},{x:site.x-Math.sin(site.yaw)*60,s:site.s+Math.cos(site.yaw)*60}];
 run.powerUps=[{id:7,kind:'radar',x:way[2].x,s:way[2].s,takenAt:null}];
 run.bit={phase:'lead',since:run.time,x:run.x,s:run.s,y:4,speed:0,target:{kind:'powerUp',id:7},way,along:5,answer:null,answeredAt:-Infinity,lastNoAt:-Infinity};
 askBit(run);step(run,2);assert.equal(run.bit.phase,'ask');answerBit(run,'yes');step(run,BIT.answerSeconds+.4);
 assert.equal(run.bit.phase,'lead');assert.equal(run.bit.target.id,7);
});
test('no questions from a Recognizer or a lost tank',()=>{
 assert.equal(canAskBit(entering({pilot:{id:1}})),false);assert.equal(askBit(entering({crushed:true})),false);
 const run=entering();askBit(run);step(run,1);run.crushed=true;step(run,2);assert.equal(run.bitQuestion,null);
});

// A browser whose speech recognition says what it is told to.
function browser({permission='granted',allow=true}={}){
 const made=[];
 class Recognition{constructor(){made.push(this);}start(){this.on=true;}stop(){queueMicrotask(()=>{this.on=false;this.onend?.();});}abort(){this.on=false;this.onend?.();}hear(text){this.onresult?.({results:[[{transcript:text}]]});}}
 return {made,webkitSpeechRecognition:Recognition,navigator:{permissions:{query:async()=>({state:permission})},
  mediaDevices:{getUserMedia:async()=>{if(!allow)throw Error('no');return {getTracks:()=>[{stop(){}}]};},enumerateDevices:async()=>[]}}};
}
const settle=async()=>{for(let i=0;i<20;i++)await new Promise(r=>setImmediate(r));};
function talking(scope,answer={word:'no',confidence:.8}){
 const run=entering(),lines=[],asked=[],quiet=[],holds=[];
 const talk=new BitTalk({getRun:()=>run,speech:new SpeechInput({scope}),show:t=>lines.push(t),quiet:q=>quiet.push(q),
  jev:{holdForQuestion:h=>holds.push(h),askBit:async(question,facts)=>{asked.push({question,facts});if(answer instanceof Error)throw answer;return answer;}}});
 return {run,talk,lines,asked,quiet,holds};
}
test('film names are written the game\'s way',()=>assert.equal(tidySpeech(' is the  recogniser near clue or the m c p? '),'is the Recognizer near Clu or the MCP'));
test('hold, speak, let go: the question goes with the facts, and Bit answers',async()=>{
 const scope=browser(),t=talking(scope);t.talk.update(true,true);await settle();
 assert.equal(t.quiet.at(-1),true);assert.equal(t.holds.at(-1),true);scope.made[0].hear('is this a dead end');
 t.talk.update(false,true);await settle();
 assert.equal(scope.made[0].on,false,'the microphone is closed');assert.equal(t.asked[0].question,'is this a dead end?');assert.match(t.asked[0].facts,/dead end/);
 assert.equal(t.run.bitQuestion.word,'no');assert.equal(t.quiet.at(-1),false);assert.equal(t.holds.at(-1),false);assert.match(t.lines.at(-1),/IS THIS A DEAD END\? {2}NO/);
});
test('unsure below the limit, very sure above it, and no answer without a connection',async()=>{
 for(const [answer,word,times] of [[{word:"yes",confidence:.1},null,0],[{word:'yes',confidence:.99},'yes',3],[Error('offline'),null,0]]){
  const t=talking(browser(),answer);await t.talk.ask('are you there');assert.equal(t.run.bitQuestion.word,word);assert.equal(t.run.bitQuestion.times,times);assert.equal(t.holds.at(-1),false);
 }
});
test('silence, a pause, and a new game drop the question',async()=>{
 const scope=browser(),t=talking(scope);t.talk.update(true,true);await settle();t.talk.update(false,true);await settle();
 assert.equal(t.asked.length,0);assert.equal(t.run.bitQuestion.state,'dropped');
 t.talk.update(true,true);await settle();t.talk.update(true,false);await settle();
 assert.equal(scope.made[1].on,false);assert.equal(t.quiet.at(-1),false);assert.equal(t.asked.length,0);
});
test('the first time it asks for the microphone, and records nothing',async()=>{
 for(const allow of [true,false]){
  const scope=browser({permission:'prompt',allow}),t=talking(scope);t.talk.update(true,true);await settle();
  assert.equal(scope.made.length,0);assert.equal(t.run.bitQuestion,undefined);assert.match(t.lines.at(-1),allow?/READY/:/NOT ALLOWED/);
 }
 const none=browser();delete none.webkitSpeechRecognition;const t=talking(none);t.talk.update(true,true);await settle();assert.match(t.lines.at(-1),/NO SPEECH INPUT/);
});
test('a busy relay is tried again, and enemies wait while Clu asks',async()=>{
 let calls=0;const reply=(status,body)=>({ok:status===200,status,headers:{get:()=>null},json:async()=>body});
 const jev=new JevClient(async()=>++calls<3?reply(429,{error:'busy',code:'limited'}):reply(200,{id:'m1',confidence:.9}),'',{setTimer:f=>setTimeout(f,0)});
 assert.deepEqual(await jev.askBit('is it safe?','Clu is in danger: yes.',new AbortController().signal),{word:'no',confidence:.9});assert.equal(calls,3);
});
