import {WebSocketServer} from 'ws';
import {ArenaHub} from '../shared/multiplayer/hub.js';
import {MP,MP_PRESENCE,presenceMessage} from '../shared/multiplayer/config.js';
import {applySoloMessage,emptySoloState,goMessage,soloCount,soloLobbyUpdate} from '../shared/multiplayer/solo-lobby.js';
export function multiplayerPlugin(){
 const configure=server=>{
  const watchers=new Set();
  let soloSent=0;
  const soloPlayers=()=>soloCount([...watchers].map(ws=>({state:ws.soloState})));
  const broadcastPresence=()=>{soloSent=soloPlayers();const message=presenceMessage(hub.playerCount(),soloSent);for(const ws of watchers)try{ws.send(message);}catch{}};
  const hub=new ArenaHub({onPlayers:broadcastPresence});
  const updateSolo=()=>{
   const entries=[...watchers].map(ws=>({ws,state:ws.soloState}));
   const {go,messages}=soloLobbyUpdate(entries,Date.now());
   for(const e of go){e.ws.soloState=e.state;try{e.ws.send(goMessage);}catch{}}
   for(const [e,message] of messages){e.ws.soloState=e.state;try{e.ws.send(message);}catch{}}
   if(soloPlayers()!==soloSent)broadcastPresence();
  };
  const sockets=new WebSocketServer({noServer:true,maxPayload:MP.maxMessageBytes});
  const upgrade=(request,socket,head)=>{
   const url=new URL(request.url,'http://localhost');if(url.pathname!=='/api/multiplayer'&&url.pathname!==MP_PRESENCE.watchPath)return;
   let valid=false;try{valid=new URL(request.headers.origin).host===request.headers.host;}catch{}
   if(url.pathname===MP_PRESENCE.watchPath){
    if(!valid||watchers.size>=MP_PRESENCE.maxWatchers){socket.write('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n');socket.destroy();return;}
    sockets.handleUpgrade(request,socket,head,ws=>{
     ws.soloState=emptySoloState();watchers.add(ws);ws.send(presenceMessage(hub.playerCount(),soloPlayers()));
     ws.on('message',data=>{
      const raw=String(data);if(raw==='ping'){ws.send('pong');return;}
      const state=applySoloMessage(ws.soloState,raw,Date.now());if(state){ws.soloState=state;updateSolo();}
     });
     ws.on('close',()=>{watchers.delete(ws);updateSolo();});ws.on('error',()=>{watchers.delete(ws);ws.close();updateSolo();});
    });
    return;
   }
   const protocol=Number(url.searchParams.get('v'));
   if(!valid||protocol!==MP.protocol){socket.write('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n');socket.destroy();return;}
   sockets.handleUpgrade(request,socket,head,ws=>hub.add(ws,protocol));
  };
  server.middlewares?.use(MP_PRESENCE.statusPath,(request,response)=>{
   response.setHeader('Content-Type','application/json');response.setHeader('Cache-Control','no-store');
   response.end(JSON.stringify({...hub.status(),solo:soloPlayers()}));
  });
  server.httpServer?.on('upgrade',upgrade);
  server.httpServer?.once('close',()=>{hub.dispose();for(const ws of watchers)ws.close();watchers.clear();sockets.close();server.httpServer.off('upgrade',upgrade);});
 };
 return {name:'cycle-multiplayer',configureServer:configure,configurePreviewServer:configure};
}
