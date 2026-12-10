import test from 'node:test';
import assert from 'node:assert/strict';
import {CycleRoom,wireState,restartAllowed} from '../../shared/multiplayer/room.js';
import {MP} from '../../shared/multiplayer/config.js';
const join=(room,n)=>{for(let i=0;i<n;i++)assert(room.join('u'+i));};
function racing(room){room.race.cameraStaging=false;room.race.materializing=true;room.race.remaining=0;room.step();}
function kill(room,c){const b=room.race.cycles[c.seat];b.alive=false;room.race.crashes.push({id:b.id,x:b.x,z:b.z,team:b.team,dir:b.dir,time:room.race.time});room.step();}
test('12 seats, excess spectators, random balanced teams and AI vacancies',()=>{
 const r=new CycleRoom();join(r,14);assert.equal(r.race.cycles.length,12);assert.equal(r.queue.length,2);
 assert.equal(r.race.cycles.filter(b=>b.human).length,12);
 const small=new CycleRoom();join(small,2);assert.equal(small.race.cycles.filter(b=>!b.human).length,small.race.teamCount*3-2);
 for(let i=0;i<12;i++){const prev=r.race.teamCount;r.nextRound();assert.equal(r.race.teamCount,4);for(let team=0;team<r.race.teamCount;team++)assert.equal(r.race.cycles.filter(b=>b.team===team).length,3);}
});
test('individual survivors retain seats, dead winner queues behind existing spectators',()=>{
 const r=new CycleRoom();join(r,14);racing(r);const dead=r.clients.get('u0'),survivor=r.clients.get('u1');kill(r,dead);
 assert.deepEqual(r.queue,['u12','u13','u0']);r.nextRound();
 assert.notEqual(survivor.seat,null);assert.notEqual(r.clients.get('u12').seat,null);assert.equal(dead.seat,null);assert.deepEqual(r.queue,['u13','u0']);
});
test('disconnect releases a seat, new arrivals do not replace active AI mid-match',()=>{
 const r=new CycleRoom();join(r,2);racing(r);r.join('later');assert.equal(r.clients.get('later').seat,null);
 r.leave('u0');r.nextRound();assert.notEqual(r.clients.get('later').seat,null);assert(!r.clients.has('u0'));
});
test('authority rejects spoofed timing, duplicate inputs and stale round, applies multiple humans',()=>{
 const r=new CycleRoom();join(r,2);racing(r);
 const command={type:'input',seq:1,round:r.race.round,tick:r.tick+MP.inputLeadTicks,turn:1,turbo:false,brake:false};
 const a=r.clients.get('u0'),b=r.clients.get('u1'),before=[r.race.cycles[a.seat].dir,r.race.cycles[b.seat].dir];
 assert(!r.input('unknown',command));assert(!r.input('u0',{...command,tick:r.tick+1000}));assert(!r.input('u0',{...command,round:0}));assert(!r.input('u0',{...command,turn:Infinity}));
 assert(r.input('u0',command));assert(!r.input('u0',command));assert(r.input('u1',{...command,turn:-1}));
 r.step();
 assert.equal(r.race.cycles[a.seat].dir,(before[0]+1)%4);assert.equal(r.race.cycles[b.seat].dir,(before[1]+3)%4);
 assert.equal(a.ack,1);assert.equal(b.ack,1);
});
test('snapshot excludes occupancy and delta reconstructs trails including truncation',()=>{
 const r=new CycleRoom();join(r,2);racing(r);const a=r.state();assert(!('occupied' in a.race));
 for(let i=0;i<20;i++)r.step();const b=r.state(),wire=wireState(b,a),trails=a.race.trails.slice(0,wire.trailLength);
 for(const [i,t] of wire.trailChanges)trails[i]=t;assert.deepEqual(trails,b.race.trails);assert(!wire.full);
 r.nextRound();assert(wireState(r.state(),b).full);
});
test('stuck controls time out and empty arena does no simulation work',()=>{
 const r=new CycleRoom();assert.equal(r.tick,0);r.step();assert.equal(r.tick,0);join(r,1);racing(r);
 const c=r.clients.get('u0');c.control={turbo:true,brake:true};for(let i=0;i<MP.inputTimeoutTicks+1;i++)r.step();assert.deepEqual(c.control,{turbo:false,brake:false});
 r.leave('u0');const tick=r.tick;r.step();assert.equal(r.tick,tick);
});

test('team size stays at three as the countdown population grows',()=>{
 const r=new CycleRoom();r.race.teamCount=4;r.nextRound();
 const remaining=r.race.remaining;
 for(let i=0;i<14;i++){
  r.join('g'+i);
  assert.equal(r.race.cyclesPerTeam,3);
  for(let team=0;team<r.race.teamCount;team++)assert.equal(r.race.cycles.filter(b=>b.team===team).length,3);
  assert(r.race.cycles.length>=Math.min(i+1,12));
  assert.equal(r.race.remaining,remaining,'joins do not postpone launch');
 }
 assert.equal(r.race.teamCount,4);assert.equal(r.queue.length,2);
});

test('only the sole connected human can restart the authoritative match',()=>{
 const room=new CycleRoom();room.join('solo');room.race.cameraStaging=false;room.race.materializing=true;room.race.remaining=0;room.step();
 const round=room.race.round;
 assert.equal(room.restart('unknown',round),false);
 assert.equal(room.restart('solo',round-1),false);
 assert.equal(room.restart('solo',round),true);
 assert.equal(room.race.round,round+1);assert.equal(room.race.phase,'countdown');
 assert(room.race.materializing&&!room.race.cameraStaging,'restart materializes at once');
 assert.equal(room.race.remaining,MP.materializationSeconds);
 assert.equal(room.restart('solo',round),false,'duplicate request cannot restart again');
 room.race.cameraStaging=false;room.race.materializing=true;room.race.remaining=0;room.step();room.join('spectator');
 assert.equal(room.clients.get('spectator').seat,null);
 assert.equal(room.restart('solo',room.race.round),false,'spectators count as other humans');
 room.leave('spectator');
 const bike=room.race.cycles[room.clients.get('solo').seat];bike.alive=false;
 assert.equal(room.restart('solo',room.race.round),true,'eliminated sole player can restart');
 assert(room.race.cycles[room.clients.get('solo').seat].alive);
});

test('with several humans, anyone may start a new match once no human cycle is alive',()=>{
 const room=new CycleRoom();join(room,3);racing(room);room.join('watcher');
 const [a,b,c]=['u0','u1','u2'].map(id=>room.clients.get(id));
 assert.equal(room.clients.get('watcher').seat,null);
 let round=room.race.round;
 assert.equal(room.restart('u0',round),false,'living humans block a restart');
 kill(room,a);kill(room,b);
 assert.equal(room.restart('u0',round),false,'one living human still blocks it');
 assert.equal(room.restart('watcher',round),false);
 kill(room,c);round=room.race.round;
 assert.equal(room.restart('unknown',round),false,'only connected humans');
 assert.equal(room.restart('watcher',round-1),false,'stale round');
 assert.equal(room.restart('watcher',round),true,'a waiting human may restart once every human cycle is down');
 assert.equal(room.race.round,round+1);assert(room.race.materializing);
 assert.equal(room.restart('u1',round),false,'duplicate request cannot restart again');
 assert.equal(room.restart('u1',room.race.round),false,'humans are seated and alive in the new formation');
});

test('client and server share the restart rule over snapshot state',()=>{
 const race={cycles:[{alive:true},{alive:false},{alive:true}]};
 assert.equal(restartAllowed(race,[{id:'a',seat:1}],'a'),true,'a sole human may always restart');
 assert.equal(restartAllowed(race,[{id:'a',seat:1},{id:'b',seat:0}],'a'),false,'another human is alive (AI seat 2 is irrelevant)');
 assert.equal(restartAllowed(race,[{id:'a',seat:1},{id:'b',seat:null}],'b'),true,'dead and waiting humans');
 assert.equal(restartAllowed(race,[{id:'a',seat:1}],'x'),false);
 // After a win, a survivor may skip the victory pause; a dead human still may not while one lives.
 const decided={...race,phase:'result'},humans=[{id:'a',seat:1},{id:'b',seat:0}];
 assert.equal(restartAllowed(decided,humans,'b'),true,'the surviving human skips the victory pause');
 assert.equal(restartAllowed(decided,humans,'a'),false,'a dead human cannot cut the survivor\'s pause short');
 assert.equal(restartAllowed(race,humans,'b'),false,'mid-match, surviving does not allow a restart');
});

test('humans are grouped onto as few teams as possible, every round',()=>{
 const humanTeams=room=>{const counts=new Map();for(const c of room.clients.values())if(c.seat!==null){const t=room.race.cycles[c.seat].team;counts.set(t,(counts.get(t)??0)+1);}return [...counts.values()].sort((a,b)=>b-a);};
 const colors=new Set();
 for(const [humans,expected] of [[1,[1]],[2,[2]],[3,[3]],[4,[3,1]],[7,[3,3,1]],[12,[3,3,3,3]]]){
  const room=new CycleRoom({seed:1982+humans});join(room,humans);
  for(let round=0;round<8;round++){
   assert.deepEqual(humanTeams(room),expected,`${humans} humans, round ${round}`);
   if(humans===2)colors.add(room.race.cycles[room.clients.get('u0').seat].team);
   room.nextRound();
  }
 }
 assert(colors.size>1,'the shared team still varies between rounds');
 // A human arriving during grid preparation joins the existing humans' team.
 const room=new CycleRoom();room.join('a');room.join('b');
 const team=room.race.cycles[room.clients.get('a').seat].team;
 assert.equal(room.race.cycles[room.clients.get('b').seat].team,team);
 // Overflow humans still wait for a seat.
 const full=new CycleRoom();join(full,14);assert.deepEqual(humanTeams(full),[3,3,3,3]);assert.equal(full.queue.length,2);
});

test('compact deltas reconstruct turns, deaths, rewards, joins and trail truncation',async()=>{
 const {projectState,compactSnapshot,decodeSnapshot}=await import('../../shared/multiplayer/snapshots.js');
 const room=new CycleRoom();join(room,12);racing(room);
 let previous=null,decoded=null,legacyBytes=0,compactBytes=0;
 for(let i=0;i<600;i++){
  if(i===30){room.race.cycles[1].reserveReward={revision:1,turboFrom:.2,brakeFrom:.4,target:1};}
  if(i===60)kill(room,room.clients.get('u0'));
  if(i===90){room.join('late');room.leave('u2');}
  if(i===120)room.race.trails.splice(0,1);
  room.step();if(room.tick%6)continue;
  const raw=room.state(),state=projectState(raw),wire=compactSnapshot(state,previous);
  decoded=decodeSnapshot(JSON.parse(JSON.stringify(wire)),decoded);
  assert.deepEqual(decoded.race,state.race);assert.deepEqual(decoded.clients,state.clients);
  assert(!JSON.stringify(wire).includes('reactionTiming'));assert(!JSON.stringify(wire).includes('renderPrevious'));
  assert(!JSON.stringify(wire).includes('occupied'));
  legacyBytes+=Buffer.byteLength(JSON.stringify(wireState(raw,room.lastRaw)));compactBytes+=Buffer.byteLength(JSON.stringify(wire));
  previous=state;room.lastRaw=raw;
 }
 assert(compactBytes<legacyBytes*.35,`expected >65% reduction; ${compactBytes}/${legacyBytes}`);
 room.nextRound();const state=projectState(room.state()),full=compactSnapshot(state,previous);
 assert(full.full);assert.deepEqual(decodeSnapshot(full,decoded).race,state.race);
});

test('compact stream validates its baseline and preserves optional-field removal',async()=>{
 const {projectState,compactSnapshot,decodeSnapshot}=await import('../../shared/multiplayer/snapshots.js');
 const room=new CycleRoom();join(room,1);racing(room);
 const b=room.race.cycles.find(b=>!b.human);b.reserveReward={revision:1,turboFrom:0,brakeFrom:0,target:1};
 const a=projectState(room.state());delete b.reserveReward;room.step();const next=projectState(room.state()),delta=compactSnapshot(next,a);
 assert.equal(decodeSnapshot(delta,null),null);
 assert.equal(decodeSnapshot(delta,{...a,tick:a.tick+1}),null);
 assert.equal(decodeSnapshot(delta,{...a,race:{...a.race,round:a.race.round+1}}),null);
 assert(!('reserveReward' in decodeSnapshot(delta,a).race.cycles[b.id]));
 const client=decodeSnapshot(compactSnapshot(a,null),null);assert(client.full);
});

test('applied turns and reserve input changes request an immediate authoritative snapshot',()=>{
 const room=new CycleRoom();join(room,1);racing(room);
 const tick=room.tick;room.input('u0',{round:room.race.round,seq:1,tick:tick+1,turn:1,turbo:false,brake:false});
 room.step();assert(room.urgentSnapshot);assert.notEqual(room.tick%MP.snapshotTicks,0);
});

test('compact and legacy peers share the arena; late-join baselines remain independent',async()=>{
 const {ArenaHub}=await import('../../shared/multiplayer/hub.js');
 const {decodeSnapshot}=await import('../../shared/multiplayer/snapshots.js');
 function socket(){return {messages:[],listeners:{},send(raw){this.messages.push(JSON.parse(raw));},addEventListener(type,fn){this.listeners[type]=fn;},close(){if(!this.closed){this.closed=true;this.listeners.close?.();}}};}
 const hub=new ArenaHub(),a=socket(),b=socket(),legacy=socket();
 try{
  hub.add(a,MP.protocol);hub.add(b,MP.protocol);hub.add(legacy,MP.legacyProtocol);
  hub.last=performance.now()-70;hub.pump();
  for(const peer of [a,b]){
   let state=null;for(const message of peer.messages)if(message.type==='state'){state=decodeSnapshot(message,state);assert(state);}
   assert.equal(state.clients.length,3);assert.equal(state.protocol,MP.protocol);
  }
  assert.equal(legacy.messages[0].protocol,MP.legacyProtocol);
  assert.equal(legacy.messages.at(-1).protocol,MP.legacyProtocol);
  assert.equal(legacy.messages.at(-1).clients.length,3);
  assert(Array.isArray(legacy.messages.at(-1).race.cycles));
  a.listeners.message({data:JSON.stringify({type:'resync'})});
  assert.equal(a.messages.at(-1).full,true);assert(decodeSnapshot(a.messages.at(-1),null));
 }finally{hub.dispose();}
});


test('MP presentation moves between ticks without applying a future turn early',async t=>{
 const {MultiplayerClient}=await import('../../src/multiplayer/client.js');
 const {LIGHT_CYCLES:C}=await import('../../shared/simulation/config/light-cycles.js');
 const room=new CycleRoom();join(room,1);racing(room);
 const state=room.state(),me=state.clients[0],source=state.race.cycles[me.seat];
 source.speedMultiplier=1;source.reserveTurboRequested=false;source.reserveBrakeRequested=false;
 let now=1000;t.mock.method(performance,'now',()=>now);
 const client=Object.create(MultiplayerClient.prototype);
 Object.assign(client,{state,me,received:now,rtt:0,pending:[]});
 const run={cycleRace:{round:-1,site:{x:0,s:0}}};
 const pose=()=>{client.apply(run);return {...run.cycleRace.cycles[me.seat]};};
 const sourceBefore=structuredClone(source),initial=pose();
 for(let frame=1;frame<=8;frame++){
  now=1000+frame*2;const b=pose();
  const distance=Math.hypot(b.x-initial.x,b.z-initial.z)*C.cellMeters;
  let expected=0;
  for(let start=0;start<frame*.002;){const end=Math.min(frame*.002,(Math.floor(start*MP.tickHz+1e-9)+1)/MP.tickHz);expected+=C.speedMetersPerSecond*(1+.01*((state.race.elapsed??0)+start))*(end-start);start=end;}
  assert(Math.abs(distance-expected)<1e-9,'every 2 ms frame advances smoothly with grid acceleration');
  const tail=run.cycleRace.trails[b.segment];assert.equal(tail.x2,b.x);assert.equal(tail.z2,b.z);
 }
 client.pending=[{seq:1,tick:state.tick+MP.inputLeadTicks+3,turn:1,turbo:false,brake:false}];
 now=1000+3000/MP.tickHz-.01;assert.equal(pose().dir,source.dir,'fractional prediction must not apply turn early');
 now=1000+3000/MP.tickHz+.01;const turned=pose();assert.equal(turned.dir,(source.dir+1)%4);
 assert.deepEqual(source,sourceBefore,'presentation does not mutate authority');
 now=5000;const stopped=pose();assert.equal(stopped.x,source.x);assert.equal(stopped.z,source.z,'stale state is not extrapolated');
});

test('a silent client (background tab) never holds the round and is never disconnected',async()=>{
 const {ArenaHub}=await import('../../shared/multiplayer/hub.js');
 function socket(){return {messages:[],listeners:{},send(raw){this.messages.push(JSON.parse(raw));},addEventListener(type,fn){this.listeners[type]=fn;},close(){if(!this.closed){this.closed=true;this.listeners.close?.();}}};}
 const hub=new ArenaHub(),visible=socket(),hidden=socket();
 try{
  hub.add(visible,MP.protocol);hub.add(hidden,MP.protocol);
  const room=hub.room;
  assert(room.race.materializing);
  // An older client's camera-ready message is ignored harmlessly.
  visible.listeners.message({data:JSON.stringify({type:'camera-ready',round:room.race.round,seat:0})});
  for(let i=0;i<Math.ceil(MP.materializationSeconds*MP.tickHz)+2;i++)room.step();
  assert.equal(room.race.phase,'racing','launches on time without either client reporting');
  assert(!visible.closed&&!hidden.closed,'nobody is disconnected');
  assert.equal(room.clients.size,2);
 }finally{hub.dispose();}
});

test('a rider who loses connection mid-round rides on unattended, never holds the arena, and leaves at round end',()=>{
 const room=new CycleRoom();join(room,2);racing(room);
 const gone=room.clients.get('u0'),stay=room.clients.get('u1'),bike=room.race.cycles[gone.seat];
 gone.control={turbo:true,brake:false};
 room.leave('u0');
 assert(bike.alive,'cycle is not derezzed on disconnect');assert(gone.disconnected);
 assert.deepEqual(gone.control,{turbo:false,brake:false});assert(!room.queue.includes('u0'));
 assert.equal(room.state().clients.find(c=>c.id==='u0').disconnected,true);
 const before={x:bike.x,z:bike.z,dir:bike.dir},tick=room.tick;
 for(let i=0;i<30&&bike.alive;i++)room.step();
 assert(room.tick>tick,'arena keeps running');
 assert(bike.x!==before.x||bike.z!==before.z||!bike.alive,'cycle carries on');
 if(bike.alive)assert.equal(bike.dir,before.dir,'no input, no turns');
 kill(room,stay);
 assert(restartAllowed(room.race,room.state().clients,'u1'),'an unattended cycle does not block restart');
 assert(!room.queue.includes('u0'),'disconnected rider is not queued when its cycle crashes');
 room.nextRound();
 assert(!room.clients.has('u0'),'removed when the round ends');
 assert(room.join('u0-again'));assert.notEqual(room.clients.get('u0-again').seat,null,'reconnecting rider joins like a newcomer');
});

test('disconnecting before the round launches frees the seat immediately',()=>{
 const room=new CycleRoom();join(room,2);assert.equal(room.race.phase,'countdown');
 const seat=room.clients.get('u0').seat;room.leave('u0');
 assert(!room.clients.has('u0'));assert(!room.race.cycles[seat]?.human);
});

test('human stripe patterns are unique within a team and follow each rider across rounds',async()=>{
 const {projectState}=await import('../../shared/multiplayer/snapshots.js');
 for(const humans of [1,2,3,4,5,7,12]){
  const room=new CycleRoom({seed:300+humans});join(room,humans);
  let previous=new Map();
  for(let round=0;round<12;round++){
   const seated=[...room.clients.values()].filter(c=>c.seat!==null);
   const byTeam=new Map();
   for(const c of seated){
    const bike=room.race.cycles[c.seat];
    assert(bike.human&&[1,2,3].includes(bike.pattern),`${humans} humans: seat ${c.seat} has pattern ${bike.pattern}`);
    assert.equal(bike.pattern,c.pattern);
    byTeam.set(bike.team,[...(byTeam.get(bike.team)??[]),bike.pattern]);
    // A rider changes pattern only when a teammate already holds their old one.
    const old=previous.get(c.id);
    if(old&&old!==bike.pattern)assert(seated.some(o=>o!==c&&room.race.cycles[o.seat].team===bike.team&&room.race.cycles[o.seat].pattern===old),`${humans} humans: ${c.id} lost pattern ${old} needlessly`);
   }
   for(const [team,patterns] of byTeam)assert.equal(new Set(patterns).size,patterns.length,`${humans} humans, team ${team}: ${patterns}`);
   assert(room.race.cycles.every(b=>b.human||b.pattern===undefined),'AI cycles carry no pattern');
   if(humans<=3)for(const c of seated)if(previous.has(c.id))assert.equal(c.pattern,previous.get(c.id),'a single team of humans never reshuffles patterns');
   previous=new Map(seated.map(c=>[c.id,c.pattern]));
   room.nextRound();
  }
 }
 const room=new CycleRoom();join(room,1);
 assert.equal(room.race.cycles[room.clients.get('u0').seat].pattern,1,'a lone human keeps the original single slash');
 assert.equal(projectState(room.state()).race.cycles[room.clients.get('u0').seat].pattern,1,'snapshots carry the pattern');
 room.join('second');const seat=room.clients.get('u0').seat;room.leave('u0');
 assert.equal(room.race.cycles[seat].pattern,undefined,'leaving before launch frees the pattern');
});

test('a quick sidestep keeps both turns: the second waits out the turn interval instead of being dropped',()=>{
 const room=new CycleRoom();join(room,1);racing(room);
 const c=room.clients.get('u0'),b=room.race.cycles[c.seat],dir=b.dir;
 const send=(seq,turn)=>assert(room.input('u0',{round:room.race.round,seq,tick:room.tick,turn,turbo:false,brake:false}));
 send(1,-1);send(2,1); // left then right, both arriving before the next tick
 room.step();assert.equal(b.dir,(dir+3)%4,'the first turn applies at once');
 for(let i=1;i<MP.turnIntervalTicks;i++){room.step();assert.equal(b.dir,(dir+3)%4,'the return waits');}
 room.step();assert.equal(b.dir,dir,'the return turn applies after the interval');assert.equal(c.ack,2);
});

test('the client sends turns at least the turn interval apart and reports a held turn',async()=>{
 const {MultiplayerClient}=await import('../../src/multiplayer/client.js');
 const client=Object.create(MultiplayerClient.prototype),sent=[];client.pending=[];
 Object.assign(client,{state:{tick:0,race:{round:1,phase:'racing',cycles:[{alive:true}]}},socket:{readyState:1,send:raw=>sent.push(JSON.parse(raw))},me:{seat:0},received:performance.now(),rtt:0,control:{turbo:false,brake:false},lastSent:0});
 client.estimatedRenderTick=()=>0;
 assert.equal(client.input({cycleTurn:-1}),true);
 assert.equal(client.input({cycleTurn:1}),false,'too soon: the turn stays queued');
 assert.deepEqual(sent.map(p=>p.turn),[-1]);
 client.lastTurnSent-=MP.turnIntervalTicks*1000/MP.tickHz;
 assert.equal(client.input({cycleTurn:1}),true);assert.deepEqual(sent.map(p=>p.turn),[-1,1]);
});
