import {ArenaHub} from '../../shared/multiplayer/hub.js';
import {MP,MP_PRESENCE,presenceMessage} from '../../shared/multiplayer/config.js';
import {applySoloMessage,emptySoloState,goMessage,soloCount,soloLobbyUpdate} from '../../shared/multiplayer/solo-lobby.js';
// One named object is the shared arena. No timer or storage while it is empty.
// Presence watchers use hibernatable sockets, so an empty arena with watchers sleeps;
// their keep-alive pings are answered without waking it.
export class MultiplayerArena{
 constructor(ctx){
  this.ctx=ctx;
  this.hub=new ArenaHub({onPlayers:()=>this.broadcastPresence()});
  try{ctx?.setWebSocketAutoResponse?.(new WebSocketRequestResponsePair('ping','pong'));}catch{}
 }
 watchers(){return this.ctx?.getWebSockets?.('watch')??[];}
 soloPlayers(except=null){return soloCount(this.watchers().filter(ws=>ws!==except).map(ws=>({state:ws.deserializeAttachment?.()??emptySoloState()})));}
 // Every watcher hears the arena's players and the solo games, on each change of either.
 broadcastPresence(except=null){
  const solo=this.soloPlayers(except);this.soloSent=solo;
  const message=presenceMessage(this.hub.playerCount(),solo);for(const ws of this.watchers())if(ws!==except)try{ws.send(message);}catch{}
 }
 async fetch(request){
  const url=new URL(request.url);
  if(url.pathname===MP_PRESENCE.statusPath)return Response.json({...this.hub.status(),solo:this.soloPlayers()});
  if(url.pathname===MP_PRESENCE.watchPath){
   if(request.headers.get('Upgrade')?.toLowerCase()!=='websocket')return new Response('WebSocket required',{status:400});
   if(this.watchers().length>=MP_PRESENCE.maxWatchers)return new Response('Too many watchers',{status:503});
   const [client,server]=Object.values(new WebSocketPair());this.ctx.acceptWebSocket(server,['watch']);
   server.serializeAttachment?.(emptySoloState());
   server.send(presenceMessage(this.hub.playerCount(),this.soloPlayers()));
   return new Response(null,{status:101,webSocket:client});
  }
  const protocol=Number(url.searchParams.get('v'));
  if(request.headers.get('Upgrade')?.toLowerCase()!=='websocket'||protocol!==MP.protocol)return new Response('WebSocket protocol required',{status:400});
  const [client,server]=Object.values(new WebSocketPair());server.accept();this.hub.add(server,protocol);
  return new Response(null,{status:101,webSocket:client});
 }
 // Watchers send solo-pairing messages (shared/multiplayer/solo-lobby.js); the
 // keep-alive ping is answered automatically. Pairing state lives in each socket's
 // attachment, so it survives hibernation.
 webSocketMessage(ws,raw){
  const state=applySoloMessage(ws.deserializeAttachment?.()??emptySoloState(),raw,Date.now());
  if(!state)return;ws.serializeAttachment?.(state);this.updateSolo();
 }
 updateSolo(except=null){
  const entries=this.watchers().filter(ws=>ws!==except).map(ws=>({ws,state:ws.deserializeAttachment?.()??emptySoloState()}));
  const {go,messages}=soloLobbyUpdate(entries,Date.now());
  for(const e of go){try{e.ws.serializeAttachment?.(e.state);e.ws.send(goMessage);}catch{}}
  for(const [e,message] of messages){try{e.ws.serializeAttachment?.(e.state);e.ws.send(message);}catch{}}
  if(this.soloPlayers(except)!==this.soloSent)this.broadcastPresence(except);
 }
 webSocketClose(ws,code){try{ws.close(code===1005?1000:code,'Closed');}catch{}this.updateSolo(ws);}
 webSocketError(ws){try{ws.close(1011,'Error');}catch{}}
}
