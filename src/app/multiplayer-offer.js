// Multiplayer arena presence. The menu shows how many humans are in the arena;
// a solo game hears "a warrior is on the mesa" when it goes from empty to
// occupied, and is offered the multiplayer game at the end of the match, or
// when the player asks to restart after being derezzed while the match goes on.
// A multiplayer game hears the line for every arrival in the arena or its queue.
// With the arena empty, the same offer pairs solo players by mutual consent
// (shared/multiplayer/solo-lobby.js): RACE THEM accepts and play goes on; only
// when a second solo player accepts do both move to the arena together.
//
// The offer works like the Escape dialog: a blinking cursor marks the choice;
// Up/Down (or W/S) move it, Return chooses, the pointer selects on hover. M joins directly.
import {ArenaPresence,arenaPlayersLabel} from '../multiplayer/arena-presence.js';
import {ARENA_ARRIVAL_VOICE} from '../audio/arena-arrival-voice.js';
import {SOLO_INVITE} from '../../shared/multiplayer/solo-lobby.js';

/**
 * `state`: live app values, read through getters: multiplayer (the client or null),
 * game (the selected program), mode, run, disposed, ending (the ending screen or null).
 * `start()` / `selectGame(game)`: the menu's own; `restartSolo()`: restarts the solo match.
 */
export function createMultiplayerOffer({$,listen,sound,homeTransition,state,start,selectGame,restartSolo}){
  let soloSnoozeUntil=0,soloWaitUntil=0,pairing=false,pairingTimer=0,soloNotice='',soloNoticeUntil=0;
  let offerRequested=false,arrivalCaptionUntil=0,multiplayerArrivals=0,lastMultiplayerArrival=-Infinity,prepared=null,offerConnecting=false,offerMessageUntil=0;
  const soloCycles=()=>!state.multiplayer&&state.game==='cycles'&&['running','paused'].includes(state.mode)&&state.run.playerVehicle==='cycle';
  const announceArenaArrival=()=>{sound.announceArenaArrival();arrivalCaptionUntil=performance.now()+ARENA_ARRIVAL_VOICE.captionSeconds*1000;};
  const arenaPresence=new ArenaPresence({onChange:(players,previous)=>{
    $('multiplayer-players').textContent=arenaPlayersLabel(players,arenaPresence.soloPlayers);
    if(previous===0&&players>0&&soloCycles())announceArenaArrival();
  },
  // Another solo player is waiting to race: the arrival line, as for the arena.
  onSolo:({waiting},previous)=>{if(waiting>previous.waiting&&soloCycles()&&!arenaPresence.accepted&&arenaPresence.players===0&&performance.now()>=soloSnoozeUntil)announceArenaArrival();},
  onGo:()=>{void joinMultiplayerFromSolo({paired:true});}});
  const soloPlayerDerezzed=()=>{const run=state.run;return soloCycles()&&!!run.cycleRace&&!run.cycleRace.cycles[run.cycleRace.playerId]?.alive;};
  /** 'multiplayer' (humans in the arena), 'solo' (other solo players to pair with), or null. */
  function offerKind(){
    if(arenaPresence.players>0)return 'multiplayer';
    if(arenaPresence.soloOthers>0&&!arenaPresence.accepted&&performance.now()>=soloSnoozeUntil)return 'solo';
    return null;
  }
  function visible(){
    return soloCycles()&&state.mode==='running'&&(state.run.cycleRace?.phase==='result'||offerRequested&&soloPlayerDerezzed())&&!!offerKind()&&!homeTransition.active;
  }
  // Return after being derezzed: offer the multiplayer game before restarting,
  // without waiting for the remaining cycles to finish the match.
  function request(){
    if(offerRequested||!soloPlayerDerezzed()||state.run.cycleRace.phase==='result'||!offerKind()||homeTransition.active)return false;
    offerRequested=true;return true;
  }
  // Connect first, so the solo match stays on screen until the arena answers.
  // `paired`: two solo players accepted each other; they move whatever they are doing.
  async function joinMultiplayerFromSolo({paired=false}={}){
    if(!(paired?soloCycles():visible())||offerConnecting)return;
    clearTimeout(pairingTimer);pairing=false;arenaPresence.withdraw();
    offerConnecting=true;$('multiplayer-offer-text').textContent='CONNECTING TO MULTIPLAYER';
    let client=null;
    try{
      const {MultiplayerClient}=await import('../multiplayer/client.js');
      client=new MultiplayerClient();await client.connect();
      if(state.disposed||!soloCycles()){client.close();return;}
      prepared=client;selectGame('multiplayer');await start();
      if(prepared===client){prepared=null;client.close();selectGame('cycles');}
    }catch(error){client?.close();prepared=null;$('multiplayer-offer-text').textContent=error.message;offerMessageUntil=performance.now()+4000;}
    finally{offerConnecting=false;}
  }
  function continueSolo(){if(soloCycles())restartSolo();}
  // RACE THEM: accept. If another solo player is already waiting, the arena pairs
  // us at once; otherwise play continues and the acceptance waits, then lapses.
  function raceSoloPlayers(){
    if(!arenaPresence.accept()){soloNotice='MULTIPLAYER IS UNAVAILABLE';soloNoticeUntil=performance.now()+4000;continueSolo();return;}
    soloWaitUntil=performance.now()+SOLO_INVITE.acceptSeconds*1000;
    if(arenaPresence.soloWaiting>0){
      pairing=true;$('multiplayer-offer-text').textContent='CONNECTING TO MULTIPLAYER';
      // The other rider withdrew at the same moment: keep waiting, as if nobody had been.
      clearTimeout(pairingTimer);pairingTimer=setTimeout(()=>{pairing=false;continueSolo();},5000);
    }else continueSolo();
  }
  function chooseJoin(){
    if(offerKind()==='solo')raceSoloPlayers();else void joinMultiplayerFromSolo();
  }
  function chooseContinue(){
    if(offerKind()==='solo')soloSnoozeUntil=performance.now()+SOLO_INVITE.snoozeSeconds*1000;
    continueSolo();
  }
  const offerChoices={solo:$('offer-continue-solo'),multiplayer:$('offer-join-multiplayer')};
  let offerChoice='solo';
  function selectOfferChoice(choice){offerChoice=choice;for(const [name,button] of Object.entries(offerChoices))button.setAttribute('aria-pressed',String(name===choice));}
  for(const [name,button] of Object.entries(offerChoices))listen(button,'pointerenter',()=>{if(!button.disabled)selectOfferChoice(name);});
  listen($('offer-join-multiplayer'),'click',event=>{event.stopPropagation();if(visible()&&!offerConnecting&&!pairing)chooseJoin();});
  listen($('offer-continue-solo'),'click',event=>{event.stopPropagation();if(visible()&&!offerConnecting&&!pairing)chooseContinue();});
  for(const id of ['offer-join-multiplayer','offer-continue-solo'])listen($(id),'pointerdown',event=>event.stopPropagation());

  /** Once per frame: presence watching, arrival captions, and the offer panel. */
  function update(){
    const run=state.run,multiplayer=state.multiplayer;
    if(offerRequested&&!soloPlayerDerezzed()&&!offerConnecting)offerRequested=false;
    const watching=!globalThis.tronBoardDevice&&!multiplayer&&!state.disposed&&(state.mode==='ready'&&!state.ending||soloCycles());
    if(watching)arenaPresence.start();else arenaPresence.stop();
    arenaPresence.setSolo(watching&&soloCycles());
    if(arenaPresence.accepted&&performance.now()>=soloWaitUntil&&!pairing){
      arenaPresence.withdraw();soloNotice='NO OTHER RIDER ANSWERED';soloNoticeUntil=performance.now()+4000;
    }
    const arrivals=run.multiplayer?.arrivals??0;
    if(multiplayer&&arrivals>multiplayerArrivals&&performance.now()-lastMultiplayerArrival>=ARENA_ARRIVAL_VOICE.multiplayerIntervalSeconds*1000){lastMultiplayerArrival=performance.now();announceArenaArrival();}
    multiplayerArrivals=multiplayer?arrivals:0;
    const caption=$('arena-arrival-notice'),showCaption=performance.now()<arrivalCaptionUntil&&state.mode==='running'&&run.playerVehicle==='cycle';
    const soloLine=!soloCycles()||state.mode!=='running'?'':performance.now()<soloNoticeUntil?soloNotice:arenaPresence.accepted&&!pairing?'WAITING FOR ANOTHER RIDER':'';
    const captionText=showCaption?ARENA_ARRIVAL_VOICE.caption:soloLine;
    caption.hidden=!captionText;if(caption.textContent!==captionText)caption.textContent=captionText;
    const offer=$('multiplayer-offer'),shown=visible()&&!pairing,kind=offerKind();
    if(shown&&!offerConnecting&&performance.now()>=offerMessageUntil){
      const n=arenaPresence.players,others=arenaPresence.soloOthers,waiting=arenaPresence.soloWaiting;
      const text=kind==='multiplayer'?`${n} ${n===1?'USER':'USERS'} IN MULTIPLAYER`:
        waiting>0?(waiting===1?'A RIDER PLAYING SOLO WANTS TO RACE':`${waiting} RIDERS PLAYING SOLO WANT TO RACE`):
        `${others} OTHER ${others===1?'USER':'USERS'} PLAYING SOLO`;
      if($('multiplayer-offer-text').textContent!==text)$('multiplayer-offer-text').textContent=text;
      const label=$('offer-join-multiplayer').lastElementChild,join=kind==='solo'?'RACE THEM':'JOIN MULTIPLAYER';
      if(label.textContent!==join)label.textContent=join;
    }
    // Each time it appears, CONTINUE SOLO is selected, as CONTINUE PLAYING is in the Escape dialog.
    if(offer.hidden&&(shown||offerConnecting||pairing))selectOfferChoice('solo');
    offer.hidden=!shown&&!offerConnecting&&!pairing;
    $('offer-join-multiplayer').disabled=$('offer-continue-solo').disabled=offerConnecting||pairing;
  }
  /** Keys while the offer is up; returns true when the key was the offer's. */
  function key(event){
    const busy=offerConnecting||pairing;
    if(!visible()&&!busy)return false;
    if(['ArrowUp','ArrowDown','KeyW','KeyS'].includes(event.code)){event.preventDefault();if(!event.repeat&&!busy)selectOfferChoice(offerChoice==='solo'?'multiplayer':'solo');return true;}
    if(['Enter','NumpadEnter','Space'].includes(event.code)){event.preventDefault();if(!event.repeat&&!busy){if(offerChoice==='multiplayer')chooseJoin();else chooseContinue();}return true;}
    if(event.code==='KeyM'){event.preventDefault();if(!event.repeat&&!busy){selectOfferChoice('multiplayer');chooseJoin();}return true;}
    return false;
  }
  return {
    update,key,visible,request,
    /** The client connected by JOIN MULTIPLAYER / RACE THEM, for start() to use (once). */
    takePrepared(){const client=prepared;prepared=null;return client;},
    stop(){arenaPresence.stop();},
  };
}
