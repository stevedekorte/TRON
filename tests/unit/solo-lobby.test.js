// Solo players pair only by mutual consent: nobody moves into the multiplayer arena
// until two solo players have accepted.
import test from 'node:test';
import assert from 'node:assert/strict';
import {SOLO_INVITE,applySoloMessage,emptySoloState,soloLobbyUpdate} from '../../shared/multiplayer/solo-lobby.js';
import {ArenaPresence} from '../../src/multiplayer/arena-presence.js';

const send=(entry,message,now=0)=>{const s=applySoloMessage(entry.state,JSON.stringify(message),now);if(s)entry.state=s;return !!s;};
const lobby=n=>Array.from({length:n},(_,i)=>({id:i,state:emptySoloState()}));
const summary=(result,entry)=>{const m=result.messages.find(([e])=>e===entry);return m?JSON.parse(m[1]):null;};

test('solo players learn of each other; menu watchers are not counted',()=>{
 const [a,b,menu]=lobby(3);
 send(a,{type:'solo',available:true});let r=soloLobbyUpdate([a,b,menu],0);
 assert.deepEqual(summary(r,a),{type:'solo',others:0,waiting:0});assert.equal(summary(r,menu),null);
 send(b,{type:'solo',available:true});r=soloLobbyUpdate([a,b,menu],0);
 assert.deepEqual(summary(r,a),{type:'solo',others:1,waiting:0});assert.deepEqual(summary(r,b),{type:'solo',others:1,waiting:0});
 r=soloLobbyUpdate([a,b,menu],0);assert.equal(r.messages.length,0,'unchanged summaries are not resent');
});

test('one acceptance moves nobody; the second moves both',()=>{
 const [a,b,c]=lobby(3);for(const e of [a,b,c])send(e,{type:'solo',available:true});soloLobbyUpdate([a,b,c],0);
 send(a,{type:'accept'},1000);let r=soloLobbyUpdate([a,b,c],1000);
 assert.deepEqual(r.go,[]);
 assert.deepEqual(summary(r,b),{type:'solo',others:2,waiting:1});assert.deepEqual(summary(r,a),null,"a's own acceptance does not count for a");
 send(b,{type:'accept'},2000);r=soloLobbyUpdate([a,b,c],2000);
 assert.deepEqual(r.go.map(e=>e.id),[0,1]);
 assert.equal(a.state.solo,false);assert.equal(a.state.acceptedAt,null);
 assert.deepEqual(summary(r,c),{type:'solo',others:0,waiting:0},'the one who did not accept stays solo');
});

test('an acceptance lapses, can be withdrawn, and ends when the player leaves solo play',()=>{
 const [a,b]=lobby(2);for(const e of [a,b])send(e,{type:'solo',available:true});
 send(a,{type:'accept'},0);
 send(b,{type:'accept'},SOLO_INVITE.acceptSeconds*1000+1);
 assert.deepEqual(soloLobbyUpdate([a,b],SOLO_INVITE.acceptSeconds*1000+1).go,[],'a lapsed acceptance does not pair');
 send(a,{type:'accept'},0);send(b,{type:'withdraw'},0);assert.deepEqual(soloLobbyUpdate([a,b],10).go,[]);
 send(b,{type:'solo',available:false});send(b,{type:'accept'},0);
 assert.equal(b.state.acceptedAt,null,'only a solo game can accept');
 assert.deepEqual(soloLobbyUpdate([a,b],10).go,[]);
});

test('malformed or oversized watcher messages are ignored',()=>{
 const s=emptySoloState();
 assert.equal(applySoloMessage(s,'not json',0),null);
 assert.equal(applySoloMessage(s,JSON.stringify({type:'solo',available:'yes'}),0),null);
 assert.equal(applySoloMessage(s,JSON.stringify({type:'solo',available:true,pad:'x'.repeat(SOLO_INVITE.maxMessageChars)}),0),null);
 assert.equal(applySoloMessage(s,new ArrayBuffer(4),0),null);
});

test('the presence client announces solo play, accepts, and reports pairing',()=>{
 class FakeSocket{static last;constructor(){this.sent=[];this.readyState=0;FakeSocket.last=this;}send(m){this.sent.push(m);}close(){}}
 const solos=[];let went=0;
 const p=new ArenaPresence({base:'https://arena.example',WebSocketImpl:FakeSocket,fetchImpl:async()=>({ok:false}),onSolo:s=>solos.push(s),onGo:()=>went++});
 p.start();p.setSolo(true);
 const ws=FakeSocket.last;assert.deepEqual(ws.sent,[],'nothing is sent before the socket opens');
 ws.readyState=1;ws.onopen();assert.deepEqual(ws.sent.map(m=>JSON.parse(m)),[{type:'solo',available:true}]);
 ws.onmessage({data:JSON.stringify({type:'solo',others:1,waiting:1})});
 assert.deepEqual(solos,[{others:1,waiting:1}]);
 assert.equal(p.accept(),true);assert.equal(p.accepted,true);assert.deepEqual(JSON.parse(ws.sent.at(-1)),{type:'accept'});
 ws.onmessage({data:JSON.stringify({type:'go'})});
 assert.equal(went,1);assert.equal(p.accepted,false);assert.equal(p.soloOthers,0);
 p.setSolo(false);assert.deepEqual(JSON.parse(ws.sent.at(-1)),{type:'solo',available:false});
 p.stop();
});

test('the Worker arena pairs solo watchers through their socket attachments',async()=>{
 const {MultiplayerArena}=await import('../../workers/jev/multiplayer.js');
 const sockets=[];
 const watcher=()=>{const ws={sent:[],attachment:null,send(m){this.sent.push(JSON.parse(m));},serializeAttachment(v){this.attachment=structuredClone(v);},deserializeAttachment(){return structuredClone(this.attachment);},close(){}};ws.serializeAttachment(emptySoloState());sockets.push(ws);return ws;};
 const solo=ws=>ws.sent.filter(m=>m.type==='solo').at(-1),arena=ws=>ws.sent.filter(m=>m.type==='arena').at(-1);
 const room=new MultiplayerArena({getWebSockets:tag=>tag==='watch'?[...sockets]:[]});
 try{
  const a=watcher(),b=watcher();
  room.webSocketMessage(a,JSON.stringify({type:'solo',available:true}));
  room.webSocketMessage(b,JSON.stringify({type:'solo',available:true}));
  assert.deepEqual(solo(a),{type:'solo',others:1,waiting:0});
  room.webSocketMessage(a,JSON.stringify({type:'accept'}));
  assert.deepEqual(solo(b),{type:'solo',others:1,waiting:1});
  assert.equal(a.sent.some(m=>m.type==='go'),false);
  room.webSocketMessage(b,JSON.stringify({type:'accept'}));
  assert.ok(a.sent.some(m=>m.type==='go')&&b.sent.some(m=>m.type==='go'));
  assert.equal(arena(a).solo,0,'paired players leave the solo count');
  // A third solo player who closes leaves the others' count.
  const c=watcher();room.webSocketMessage(c,JSON.stringify({type:'solo',available:true}));
  room.webSocketMessage(a,JSON.stringify({type:'solo',available:true}));
  assert.deepEqual(solo(a),{type:'solo',others:1,waiting:0});
  sockets.splice(sockets.indexOf(c),1);room.webSocketClose(c,1000);
  assert.deepEqual(solo(a),{type:'solo',others:0,waiting:0});
  // Every watcher, the menu's included, hears the solo count; so does the status route.
  const menu=watcher();assert.equal(arena(a).solo,1);
  assert.deepEqual(await (await room.fetch(new Request('https://w.example/api/multiplayer/status'))).json(),{players:0,round:0,phase:'empty',solo:1});
  room.webSocketMessage(a,JSON.stringify({type:'solo',available:false}));
  assert.deepEqual(arena(menu),{type:'arena',players:0,solo:0});
 }finally{room.hub.dispose();}
});
