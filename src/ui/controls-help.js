// The controls help panel (Y, the HELP button): one group per heading, each a
// list of 'KEYS / ACTION' lines, for the current vehicle and device.
//  cycle: riding a light cycle (else Clu's tank); road: the cycle is outside the arena;
//  multiplayer: the multiplayer arena; board: the Board console; mobile: a touch terminal.
export function controlsHelpGroups({cycle,road=false,multiplayer=false,board=false,mobile=false}){
  const groups=cycle?[
    ['DRIVING',...(road?['W OR UP / ACCELERATE + TURBO','SHIFT / HOLD TURBO','A/D OR ARROWS / STEER','S OR DOWN / BRAKE / REVERSE']:['A/D OR LEFT/RIGHT / TURN','HOLD Q/E / SIDESTEP LEFT/RIGHT','W OR UP / TURBO','S OR DOWN / BRAKE'])],
    ['CAMERA','P / FIRST PERSON','J/L / GLANCE','U/O / HALF GLANCE','I/K / ZOOM','V / AERIAL'],
    ['AFTER DEATH','LEFT/RIGHT / FOLLOW CYCLES','ENTER / RESTART'],
    ['RENDERING','SHIFT-R / NORMAL OR POV-RAY CYCLES'],
  ]:[
    ['DRIVING','WASD OR ARROWS / DRIVE','SHIFT / HOLD TURBO'],
    ['WEAPONS','J/L / TURRET','F OR J+L / CENTER + LEVEL','SPACE / FIRE','I/K / GUNNER AIM'],
    ['CAMERA','P / GUNNER VIEW','O / GUNNER ZOOM','V / AERIAL','I/K / AERIAL ZOOM'],
  ];
  if(cycle&&multiplayer)groups.push(
    ['ROSTER','COLORED GROUPS / TEAMS','FILLED CIRCLE / ACTIVE CYCLE','EMPTY COLORED CIRCLE / ELIMINATED CYCLE','WHITE OUTLINE / YOUR CYCLE','GRAY CIRCLES AT LEFT / PLAYERS WAITING TO JOIN','DOTS BELOW / WALL KILLS','HOLLOW DOTS / TRAP ASSISTS','DOT COLOR / OPPONENT TEAM'],
    ['HUMAN PLAYERS','BLACK + WHITE DIAGONAL SLASH / HUMAN PLAYER','MARKED ON BOTH THE CYCLE AND ITS ROSTER CIRCLE'],
  );
  if(!cycle&&board)groups.unshift(['TOUCH CONTROLS','◀ ▶ / STEER','▲ ▼ / FORWARD + REVERSE','HOLD CROSSHAIRS / GUNNER VIEW','SLIDE ON CROSSHAIRS / AIM','STARBURST / HOLD TO FIRE','▶▶ / HOLD TURBO','MENU / EXIT CONFIRMATION']);
  if(cycle&&mobile)groups.unshift(['TOUCH CONTROLS','TAP LEFT / RIGHT EDGE / TURN OR FOLLOW','HOLD TOP EDGE / TURBO','HOLD BOTTOM EDGE / BRAKE','MENU / EXIT CONFIRMATION','NEW MATCH / RESTART WHEN AVAILABLE']);
  groups.push(['CONTROLLER (STANDARD MAPPING)',...(cycle?['LEFT STICK / D-PAD / DRIVE OR TURN','RT / TURBO','LT / BRAKE','HOLD LB/RB / SIDESTEP','RIGHT STICK / GLANCE + CAMERA HEIGHT']:['RIGHT STICK / D-PAD / DRIVE','LEFT STICK / TURRET + GUNNER AIM','A / CROSS OR RT / FIRE','LB OR LT / HOLD TURBO','X / SQUARE / CENTER TURRET','RB / GUNNER ZOOM']),'Y / TRIANGLE / FIRST PERSON','LEFT STICK CLICK / AERIAL','START / ENTER OR RESTART','B / CIRCLE / HOME','BACK / SHARE / HELP']);
  groups.push(['GAME',mobile?'MENU / HOME':'ESC / HOME']);
  return groups;
}

/** The panel's text: lines within a group, a blank line between groups. */
export const controlsHelpText=groups=>groups.map(group=>group.join('\n')).join('\n\n');
