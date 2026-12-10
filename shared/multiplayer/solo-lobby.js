// Pairing solo light-cycle players by mutual consent ("ready check"). Every solo
// game keeps an arena presence watcher open; it tells the arena it is playing solo
// and, when its player chooses RACE THEM, that it accepts. Nobody is moved until
// two players have accepted: then every accepted player gets {type:'go'} and joins
// the multiplayer arena together. An acceptance lapses after SOLO_INVITE.acceptSeconds.
//
// The logic is pure: the Worker keeps each watcher's state in its socket attachment
// (so it survives hibernation) and the dev server keeps it on the socket object.
//
// Watcher -> arena: {type:'solo',available}, {type:'accept'}, {type:'withdraw'}.
// Arena -> solo watcher: {type:'solo',others,waiting} (other solo players; those
// of them waiting to race) on every change, and {type:'go'} when paired.
export const SOLO_INVITE=Object.freeze({
 acceptSeconds:90,   // s an acceptance waits for a second rider before it lapses
 snoozeSeconds:300,  // s without solo invitations after CONTINUE SOLO on one
 maxMessageChars:200,// longer watcher messages are ignored
});

export const emptySoloState=()=>({solo:false,acceptedAt:null,sent:''});

/** Applies one watcher message to its state. Returns the new state, or null if ignored. */
export function applySoloMessage(state,raw,now){
 if(typeof raw!=='string'||raw.length>SOLO_INVITE.maxMessageChars)return null;
 let message;try{message=JSON.parse(raw);}catch{return null;}
 const current={...emptySoloState(),...state};
 if(message?.type==='solo'&&typeof message.available==='boolean')
  return {...current,solo:message.available,acceptedAt:message.available?current.acceptedAt:null,sent:message.available?current.sent:''};
 if(message?.type==='accept'&&current.solo)return {...current,acceptedAt:now};
 if(message?.type==='withdraw')return {...current,acceptedAt:null};
 return null;
}

const accepting=(state,now)=>state.solo&&state.acceptedAt!=null&&now-state.acceptedAt<SOLO_INVITE.acceptSeconds*1000;

/**
 * Given every watcher's state, returns what to send: `go` lists entries to move into
 * the arena (their state is reset); `messages` maps entries to a changed solo summary.
 * `entries` are {state,...}; states are updated in place (callers persist them).
 */
export function soloLobbyUpdate(entries,now){
 const solo=entries.filter(e=>e.state?.solo);
 const ready=solo.filter(e=>accepting(e.state,now));
 const go=ready.length>=2?ready:[];
 for(const e of go)e.state={...e.state,solo:false,acceptedAt:null,sent:''};
 const remaining=solo.filter(e=>!go.includes(e)),messages=[];
 for(const e of remaining){
  const others=remaining.length-1,waiting=remaining.filter(o=>o!==e&&accepting(o.state,now)).length;
  const message=JSON.stringify({type:'solo',others,waiting});
  if(message!==e.state.sent){e.state={...e.state,sent:message};messages.push([e,message]);}
 }
 return {go,messages};
}
/** How many watchers belong to solo light-cycle games. */
export const soloCount=entries=>entries.filter(e=>e.state?.solo).length;
export const goMessage=JSON.stringify({type:'go'});
