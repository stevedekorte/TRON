// The sleeping super tanks (Clu's game): double-turret tanks like the four round the MCP's
// court, powered down in the labyrinth's walled-off places and dead ends (dead-ends.js).
// Cloaked, Clu can drive up to one and take it over by touching it (tank-takeover.js).
// Uncloaked, it sees him coming and wakes as an enemy (ground-tanks.js).
import {createDormantTank,groundTankCount} from './ground-tanks.js';
import {DEAD_ENDS} from './dead-ends.js';

/** Their fixed places in the roster of drawn tanks: after the most dormant tanks a game can have. */
export const superTankIndices=world=>Array.from({length:DEAD_ENDS.maxSuperTanks},(_,i)=>groundTankCount(world)+DEAD_ENDS.maxTanks+i);
/** The game's `i`th. `pocket`: the walled-off place it is in, which it can't leave by itself. */
export const createSuperTank=(spot,i,world,random)=>Object.assign(createDormantTank(spot,superTankIndices(world)[i],world,random,{boss:true}),{pocket:spot.pocket??null});
