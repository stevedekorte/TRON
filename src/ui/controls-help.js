// The controls help panel (Y, the HELP button): one group per heading, each a
// list of 'KEYS / ACTION' lines, for the current vehicle and device.
//  cycle: riding a light cycle (else Clu's tank); road: the cycle is outside the arena;
//  multiplayer: the multiplayer arena; board: the Board console; mobile: a touch terminal.
import {effectiveBindings,keyLabel,padLabel,bindingActions} from '../app/key-bindings.js';
const DEFAULT_BINDINGS=effectiveBindings();

// Key names for a help line: slot by slot, the actions' keys joined (A/D), slots joined
// with OR. Four single characters read as one word (WASD); four arrows as ARROWS.
function keysText(entries,ids){
  const slots=[];
  for(let slot=0;slot<2;slot++){
    const codes=ids.map(id=>entries[id].keys[slot]);
    if(codes.some(code=>!code))continue;
    // Both Shifts, or both Enters, on one action read as one key.
    if(ids.length===1&&slot===1&&['ShiftRight','NumpadEnter'].includes(codes[0])&&slots.length&&['ShiftLeft','Enter'].includes(entries[ids[0]].keys[0])){slots[0]=codes[0]==='ShiftRight'?'SHIFT':'ENTER';continue;}
    const labels=codes.map(keyLabel);
    slots.push(labels.length===4&&labels.every(l=>['UP','DOWN','LEFT','RIGHT'].includes(l))?'ARROWS':labels.length===4&&labels.every(l=>l.length===1)?labels.join(''):labels.join('/'));
  }
  return slots.join(' OR ')||'UNBOUND';
}
const line=(entries,ids,label,{prefix='',chord=null}={})=>{
  let keys=keysText(entries,ids);
  if(chord&&chord.every(id=>entries[id].keys[0]))keys+=` OR ${chord.map(id=>keyLabel(entries[id].keys[0])).join('+')}`;
  return `${keys==='UNBOUND'?'':prefix}${keys} / ${label}`;
};
const padText=buttons=>buttons.filter(b=>b!==null).map(padLabel).join(' OR ');

// The panel's keyboard and controller lines follow the player's bindings (CONTROLS).
export function controlsHelpGroups({cycle,road=false,multiplayer=false,board=false,mobile=false,touch=false,buttons=false,bindings=DEFAULT_BINDINGS}){
  const set=cycle?(road?'road':'arena'):'tank',e=bindings[set],l=(ids,label,options)=>line(e,ids,label,options);
  const camera=()=>[l(['firstPerson'],'FIRST PERSON'),l(['glanceLeft','glanceRight'],'GLANCE'),l(['halfGlanceLeft','halfGlanceRight'],'HALF GLANCE'),l(['zoomOut','zoomIn'],'ZOOM OUT, IN'),l(['aerial'],'AERIAL')];
  const groups=cycle?[
    ['DRIVING',...(road?[l(['accelerate'],'ACCELERATE + TURBO'),l(['boost'],'HOLD TURBO'),l(['steerLeft','steerRight'],'STEER'),l(['brake'],'BRAKE / REVERSE')]:[l(['left','right'],'TURN'),l(['sidestepLeft','sidestepRight'],'SIDESTEP LEFT/RIGHT',{prefix:'HOLD '}),l(['turbo'],'TURBO'),l(['slow'],'BRAKE')])],
    ['CAMERA',...camera()],
    ['AFTER DEATH','LEFT/RIGHT / FOLLOW CYCLES',l(['restart'],'RESTART')],
    ['RENDERING','SHIFT-R / NORMAL OR POV-RAY CYCLES'],
  ]:[
    ['DRIVING',l(['forward','left','reverse','right'],'DRIVE'),l(['turbo'],'HOLD TURBO')],
    ['WEAPONS',l(['turretLeft','turretRight'],'TURRET'),l(['center'],'CENTER + LEVEL',{chord:['turretLeft','turretRight']}),l(['fire'],'FIRE'),l(['aimUp','aimDown'],'GUNNER AIM')],
    ['CAMERA',l(['gunner'],'GUNNER VIEW'),l(['gunnerZoom'],'GUNNER ZOOM'),l(['aerial'],'AERIAL'),l(['aimUp','aimDown'],'AERIAL ZOOM OUT, IN')],
    ['BIT',l(['askBit'],'HOLD, ASK A YES OR NO QUESTION, LET GO')],
    ['WHEN CLOAKED','TOUCH / TAKE A GROUNDED RECOGNIZER, SLEEPING TANK OR SUPER TANK','ENTER / TAKE A SLEEPING TANK YOU LAND A RECOGNIZER BESIDE',l(['leaveCraft'],'LEAVE RECOGNIZER')],
    ['FLYING A RECOGNIZER',l(['forward','left','reverse','right'],'FLY'),l(['turretLeft','turretRight'],'STRAFE'),l(['aimUp','aimDown'],'CLIMB, DESCEND'),l(['fire'],'STOMP')],
  ];
  if(cycle&&multiplayer)groups.push(
    ['ROSTER','COLORED GROUPS / TEAMS','FILLED CIRCLE / ACTIVE CYCLE','EMPTY COLORED CIRCLE / ELIMINATED CYCLE','WHITE OUTLINE / YOUR CYCLE','GRAY CIRCLES AT LEFT / PLAYERS WAITING TO JOIN','DOTS BELOW / WALL KILLS','HOLLOW DOTS / TRAP ASSISTS','DOT COLOR / OPPONENT TEAM'],
    ['HUMAN PLAYERS','BLACK + WHITE DIAGONAL SLASH / HUMAN PLAYER','MARKED ON BOTH THE CYCLE AND ITS ROSTER CIRCLE'],
  );
  // touch: the player turned touch controls on for this (laptop or desktop) display.
  if(!cycle&&(board||touch))groups.unshift(['TOUCH CONTROLS','◀ ▶ / STEER','▲ ▼ / FORWARD + REVERSE','HOLD CROSSHAIRS / GUNNER VIEW','SLIDE ON CROSSHAIRS / AIM','STARBURST / HOLD TO FIRE','▶▶ / HOLD TURBO','MENU / EXIT CONFIRMATION']);
  // buttons: the row of touch buttons (Board, tablets, touch laptops) rather than the phone's edge zones.
  if(cycle&&(mobile||touch))groups.unshift(['TOUCH CONTROLS',...(buttons?['◀ ▶ / TURN OR FOLLOW','▶▶ / HOLD TURBO','■ / HOLD BRAKE']:['TAP LEFT / RIGHT EDGE / TURN OR FOLLOW','HOLD TOP EDGE / TURBO','HOLD BOTTOM EDGE / BRAKE']),'MENU / EXIT CONFIRMATION','NEW MATCH / RESTART WHEN AVAILABLE']);
  const pads=bindingActions(set).filter(a=>e[a.id].pad.some(b=>b!==null)).map(a=>`${padText(e[a.id].pad)} / ${a.label}`);
  groups.push(['CONTROLLER (STANDARD MAPPING)',...(cycle?['LEFT STICK / D-PAD / DRIVE OR TURN','RIGHT STICK / GLANCE + CAMERA HEIGHT']:['RIGHT STICK / D-PAD / DRIVE','LEFT STICK / TURRET + GUNNER AIM']),...pads,'START / ENTER OR RESTART','B / CIRCLE / HOME','BACK / SHARE / HELP']);
  groups.push(['GAME',mobile?'MENU / HOME':'ESC / HOME',...(mobile||board?[]:['CONTROLS ON THE PROGRAM MENU / CHANGE KEYS'])]);
  return groups;
}

/** The panel's text: lines within a group, a blank line between groups. */
export const controlsHelpText=groups=>groups.map(group=>group.join('\n')).join('\n\n');
