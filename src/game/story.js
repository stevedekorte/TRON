// The story: the games as stages of one journey (docs/plans/campaign/_index.md). The program menu
// chooses the stage it starts at, and it goes on from there. From the wreck in Clu's maze to the canyons
// always; from a light cycle race to the maze only with `?story=1`, being tried out.
import {inCanyon} from '../simulation/wreck.js';
export const STORY=Object.freeze({
 stages:Object.freeze(['arena','maze','canyons']),
 games:Object.freeze({arena:'cycles',maze:'space',canyons:'recognizer'}),   // as the menu names them
 wonSeconds:3.5,fadeSeconds:1.2,                  // a race won is seen this long; the fade to the next stage
 mazeMeters:20,                                   // an escaped cycle this near the maze has arrived
});
/** Whether this stage is over, and how: {to, seconds (until it is left)}, or null. */
export function passage(run,story=true){
 const race=run.cycleRace;
 if(run.playerVehicle==='cycle'){
  if(!story)return null;
  const bike=race?.cycles[race.playerId];if(!bike)return null;
  if(bike.escaped){
   const b=run.world?.MAZE_INSTANCES?.find(m=>m.kind==='labyrinth')?.bounds,d=STORY.mazeMeters;
   return bike.alive&&b&&run.x>b.minX-d&&run.x<b.maxX+d&&run.s>b.minS-d&&run.s<b.maxS+d?{to:'maze',seconds:STORY.fadeSeconds}:null;
  }
  return race.phase==='result'&&race.winner===bike.team?{to:'maze',seconds:STORY.wonSeconds}:null;
 }
 // Clu flies the Recognizer he got out of the wreck into the canyon; it goes on without a break.
 return !run.crushed&&inCanyon(run)?{to:'canyons',seconds:0}:null;
}
