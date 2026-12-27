// The MCP's alarm (Clu's game): the first of Clu's shells to strike its shield makes the MCP
// call every program in the maze to its tower. From then on Clu is on a clock: he has to break
// through and take the beam before they arrive and overwhelm him.
//
// While Clu stays by the tower the MCP goes on telling them where he is; if he runs, the
// calls stop and they search as they do after any report. Dormant tanks and parked
// Recognizers wake for it. The sleeping super tank does not, nor do the carrier's escorts,
// the arena's guard, or a Recognizer Clu has left behind.
import {isLive} from './vehicle-damage.js';
export const MCP_ALARM=Object.freeze({
 repeatSeconds:6,
 holdMeters:140,        // Clu this near the tower's axis: the MCP sees him
 firstSeconds:1,        // before the first call goes out
 staggerSeconds:2.5,    // spread over the units, so they don't all start at once
 moveMeters:30,         // the place it names changes when Clu has moved this far
});

export const alarmRaised=run=>!!run.mcpShield?.alarm;
export function raiseMcpAlarm(run){
 const shield=run.mcpShield;if(!shield||shield.alarm)return;
 shield.alarm={at:run.time,nextCall:run.time+MCP_ALARM.firstSeconds,calls:0,x:run.x,s:run.s};
 run.events.push({type:'mcpAlarm',x:shield.x,s:shield.s});
}
const answers=(run,e)=>isLive(run,e)&&!e.piloted&&!e.targetGone&&!['escort','arena-patrol'].includes(e.role)
 &&!(e.dormant&&(e.boss||e.leftBehind));
/** Everyone the alarm calls. */
export const calledUnits=run=>[...run.recognizers,...run.enemyTanks].filter(e=>answers(run,e));

export function updateMcpAlarm(run){
 const shield=run.mcpShield,alarm=shield?.alarm;
 if(!alarm||run.crushed||run.won||run.time<alarm.nextCall)return;
 if(Math.hypot(run.x-shield.x,run.s-shield.s)>MCP_ALARM.holdMeters)return;
 if(Math.hypot(run.x-alarm.x,run.s-alarm.s)>MCP_ALARM.moveMeters){alarm.x=run.x;alarm.s=run.s;}
 const first=!alarm.calls++;alarm.nextCall=run.time+MCP_ALARM.repeatSeconds;
 for(const e of calledUnits(run)){
  if(e.canSee)continue;   // it has better knowledge of its own
  // Delivered as radio (recognizers.js); `placed` keeps the spot as the MCP gives it.
  run.radio.push({to:e.id,deliverAt:run.time+(first?MCP_ALARM.staggerSeconds*(e.id*.618%1):0),
   sighting:{x:alarm.x,s:alarm.s,vx:0,vs:0,seenAt:run.time,source:'mcp',placed:true}});
 }
}
/** The nearest called tank to Clu, in metres (Infinity if none is left). */
export const nearestCalledTank=run=>calledUnits(run).filter(e=>e.kind==='ground').reduce((d,e)=>Math.min(d,Math.hypot(e.x-run.x,e.s-run.s)),Infinity);
