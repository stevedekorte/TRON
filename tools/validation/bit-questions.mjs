// Asks Jev questions as Clu would ask Bit, with the facts the game gives in known situations,
// and counts the right answers. Run by hand after changing the facts (src/simulation/bit-facts.js)
// or the wording (shared/jev-protocol.js); needs `npm run dev` with a Jev key. About a minute.
//   node tools/validation/bit-questions.mjs [relay address]
import {createScenario} from '../../src/levels/scenario.js';
import {createRun} from '../../src/simulation/run.js';
import {deadEndSites} from '../../src/simulation/dead-ends.js';
import {bitFacts} from '../../src/simulation/bit-facts.js';
const relay=process.argv[2]??'http://127.0.0.1:5173';
const world=createScenario({layout:'blueprint',centralLabyrinth:true,outerMazes:false}).world;
const site=deadEndSites(world).filter(d=>d.depthMeters>50).sort((a,b)=>b.depthMeters-a.depthMeters)[0];
const clu=(into,more)=>Object.assign(createRun(1982,world),{enemyTanks:[],recognizers:[],powerUps:[],time:100,x:site.x-Math.sin(site.yaw)*40,s:site.s+Math.cos(site.yaw)*40,yaw:site.yaw+(into?Math.PI:0),turretYaw:0},more);
const near=(run,ahead,left,more={})=>({id:1,x:run.x-Math.sin(run.yaw)*ahead-Math.cos(run.yaw)*left,s:run.s+Math.cos(run.yaw)*ahead-Math.sin(run.yaw)*left,y:80,state:'patrol',health:3,...more});

const trapped=clu(true,{health:1});trapped.recognizers=[near(trapped,-60,0,{memory:{},canSee:true})];
const calm=clu(false,{cloakUntil:Infinity});calm.enemyTanks=[near(calm,60,0,{boss:true,dormant:true})];calm.powerUps=[{id:0,kind:'repair',...near(calm,0,-40),y:0,takenAt:null}];
calm.mcpShield.plates.forEach((p,i)=>{p.alive=i>4;});
const way=(run,...points)=>[{x:run.x,s:run.s},...points.map(([a,l])=>near(run,a,l))];
const S=[
 [bitFacts(trapped,{way:way(trapped,[-100,0],[-100,80])}),[
  ['is there an enemy behind me','yes'],['is there a recognizer in front of me','no'],['is this a dead end','yes'],['can i get through here','no'],['am i in trouble','yes'],['am i safe here','no'],
  ['is that a tank behind me','no'],['is there a wreck a niser near by','yes'],['should i turn around to get to the mcp','yes'],['is the mcp straight ahead','no'],['are the shields down','no'],
  ['can i drive into the beam now','no'],['has anyone seen me','yes'],['am i cloaked','no'],['do i need a repair','yes'],['is there a power up around here','no'],['is the carrier still flying','yes']]],
 [bitFacts(calm,{way:way(calm,[60,0],[60,90])}),[
  ['is this a dead end','no'],['is it safe','yes'],['is anyone following me','no'],['is there a power-up near here','yes'],['is it on the left','???  no'],['is the repair to the right','yes'],['is there a super tank close by','yes'],
  ['can i take the super tank','yes'],['will the big tank wake up if i go there','no'],['should i keep going straight','yes'],['will i have to turn left for the MCB','yes'],['do i turn right for the mcp','no'],
  ['can i get through the shield','yes'],['are all the shields gone','no'],['can they see me','no'],['am i hurt','no'],['are there any tanks two hundred meters away','???'],
  ['are you a program','yes'],['are you a bit','yes'],['are you human','no'],['do you like me','yes ???'],['where is sark','???'],['what time is it','???'],['uh the','???']]],
];
let right=0,n=0;const ms=[],sure={right:[],wrong:[]};
for(const [facts,questions] of S)for(const [question,want] of questions){
 const t=performance.now(),r=await fetch(relay+'/api/jev/decision',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({controller:'bit',question:question+'?',facts})}),d=await r.json();
 ms.push(performance.now()-t);n++;
 if(!r.ok){console.log('FAILED',question,r.status,d.error);await new Promise(k=>setTimeout(k,900));continue;}
 const word={m0:'yes',m1:'no',m2:'???'}[d.id],ok=want.split(/ +/).includes(word);right+=ok;sure[ok?'right':'wrong'].push(d.confidence);
 console.log(ok?'  ':'X ',question.padEnd(46),word.padEnd(4),d.confidence.toFixed(2),ok?'':`(wanted ${want})`);
 await new Promise(k=>setTimeout(k,620));
}
ms.sort((a,b)=>a-b);
console.log(`${right} of ${n} right; ms: median ${ms[n>>1]|0}, slowest ${ms.at(-1)|0}`);
