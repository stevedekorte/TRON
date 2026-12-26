// The sleeping super tank (Clu's game): a double-turret tank like the four round the
// MCP's court, powered down at one of the labyrinth's dead ends (dead-ends.js).
// Cloaked, Clu can drive up to it and take it over with Enter (tank-takeover.js).
// Uncloaked, it sees him coming and wakes as an enemy (ground-tanks.js).
import {createDormantTank,groundTankCount} from './ground-tanks.js';
import {DEAD_ENDS} from './dead-ends.js';

/** Its fixed place in the roster of drawn tanks: after the most dormant tanks a game can have. */
export const superTankIndex=world=>groundTankCount(world)+DEAD_ENDS.maxTanks;
export const createSuperTank=(spot,world,random)=>createDormantTank(spot,superTankIndex(world),world,random,{boss:true});
