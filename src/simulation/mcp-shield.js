// The MCP's shield in the chamber under its tower (Clu's game): a ring of 12
// plates around the beam, whirled by the MCP to keep a plate between Clu and the
// beam. It moves in darts, as in the film (measured frame by frame, 1:26:33): up to about
// two turns a second, braking in a third of a second, then resting before the next one. Clu's shells break plates (one hit each) but do nothing to the beam
// itself. Once enough plates are broken, Clu drives through the gap into the
// beam and stops there: the data transfer (src/simulation/data-beams.js) wins
// the round. Any tank that touches a plate is destroyed, and while any plate stands
// so is any Recognizer that crosses the beam, at any height. Plan:
// docs/plans/mcp-finale/_index.md.
//
// The places match the model (assets/source/models/mcp-tower/interior,
// nodes MCP_Shield and MCP_Nexus), whose own plates the tiles replace, in the tower's frame: metres, +Y up, the
// tower axis at the origin, plate i centred at a turn of i·30° about +Y from
// +Z, plus the ring's own turn `angle`.
import {isLive,damageVehicle} from './vehicle-damage.js';
import {AIR_HULL} from './maneuver-geometry.js';
import {RECOGNIZER_SCALE} from '../game/config.js';
import {raiseMcpAlarm,updateMcpAlarm} from './mcp-alarm.js';
// The plates are flat tiles (src/rendering/mcp-shield-tiles.js) in a 12-sided ring; what
// shells and tanks meet is the thin curved band they stand in.
const TILE_WIDTH=5.9,TILE_RADIUS=11.3;
export const MCP_SHIELD=Object.freeze({
 plates:12,
 tileWidth:TILE_WIDTH,
 plateArc:2*Math.atan(TILE_WIDTH/2/TILE_RADIUS),   // each plate, 29.3°; the gaps are about 15 cm
 innerRadius:11,thickness:.6,bottom:2.1,top:7.1,
 // A shell is no point: one passing this close above or below a plate hits it. The super tank's
 // barrels are level at 1.95 m, just under the plates, and its shells all slipped through.
 shellRadius:.4,
 plateHits:1,
 // Darts. The film's ring peaks near 12.6 rad/s and stops at about 50 rad/s².
 maxSpin:12.6,spinAcceleration:50,   // rad/s, rad/s²
 reactionSeconds:.4,       // at rest this long after Clu is left uncovered: the chance to slip through a gap
 coveredFraction:.35,      // Clu counts as covered this far from a plate's middle (of its width)
 breakWhirlTurns:1,        // a broken plate is answered with this many whole turns more
 tankRadius:3.5,
 beamRadius:7,
 chamberRadius:52,   // Clu is in the chamber (its wall is at about 55 m): the MCP speaks
});
// The MCP's lines from the film (src/audio/sound.js plays them), each once per run.
// The first plate lost brings 'firstHit', the next 'firstBreak'.
export const MCP_VOICE_LINES=Object.freeze(['enter','firstHit','firstBreak','opened','struck']);
function say(run,line){
 const shield=run.mcpShield;if(shield.said[line])return;
 shield.said[line]=true;run.events.push({type:'mcpVoice',line});
}
const STEP=2*Math.PI/MCP_SHIELD.plates,TAU=2*Math.PI;
const wrap=a=>a-TAU*Math.round(a/TAU);

/** The shield for a world whose maze has the MCP's tower, or null. */
export function createMcpShield(world){
 const site=world?.MAZE_INSTANCES?.find(m=>m.mcpTower&&m.courtCenter);
 if(!site)return null;
 return {x:site.courtCenter.x,s:site.courtCenter.s,yaw:site.mcpTower.yaw??0,angle:0,spin:0,dart:null,exposedFor:0,whirl:0,said:{},alarm:null,
  plates:Array.from({length:MCP_SHIELD.plates},()=>({hits:0,alive:true,brokenAt:null}))};
}

// World (x, s) to the tower frame (x, z), and the bearing of a point about the
// axis as a turn about +Y from +Z (the convention of three.js rotation.y).
function toTower(shield,x,s){
 const dx=x-shield.x,dz=-(s-shield.s),c=Math.cos(shield.yaw),n=Math.sin(shield.yaw);
 return {x:dx*c-dz*n,z:dx*n+dz*c};
}
const bearing=p=>Math.atan2(p.x,p.z);
/** Index of the plate covering a tower-frame bearing, or -1 in a gap. */
export function plateAt(shield,theta){
 const local=wrap(theta-shield.angle),i=((Math.round(local/STEP)%MCP_SHIELD.plates)+MCP_SHIELD.plates)%MCP_SHIELD.plates;
 return Math.abs(wrap(local-i*STEP))<=MCP_SHIELD.plateArc/2?i:-1;
}

/** Dart the ring round so that a plate faces Clu, then rest until he is uncovered again. */
export function steerMcpShield(shield,run,dt){
 if(!shield)return;
 const S=MCP_SHIELD;
 if(!shield.dart){
  const alive=shield.plates.map((p,i)=>p.alive?i:-1).filter(i=>i>=0);
  if(!alive.length||run.crushed||run.won)return;
  const target=bearing(toTower(shield,run.x,run.s));
  // The living plate that can be brought in front of Clu with the least turn.
  let best=Infinity;
  for(const i of alive){const d=wrap(target-i*STEP-shield.angle);if(Math.abs(d)<Math.abs(best))best=d;}
  if(Math.abs(best)<=S.coveredFraction*S.plateArc&&!shield.whirl){shield.exposedFor=0;return;}
  shield.exposedFor+=dt;
  if(shield.exposedFor<S.reactionSeconds)return;
  shield.dart={left:best+(Math.sign(best)||1)*TAU*shield.whirl};
  shield.exposedFor=0;shield.whirl=0;
 }
 // Speed up, then brake to arrive: v = sqrt(2·a·distance), capped.
 const left=shield.dart.left,want=Math.sign(left)*Math.min(S.maxSpin,Math.sqrt(2*S.spinAcceleration*Math.abs(left)));
 shield.spin+=Math.max(-S.spinAcceleration*dt,Math.min(S.spinAcceleration*dt,want-shield.spin));
 let turn=shield.spin*dt;
 if(Math.abs(turn)>=Math.abs(left)||Math.abs(left)<.002){turn=left;shield.dart=null;shield.spin=0;}
 else shield.dart.left-=turn;
 shield.angle=wrap(shield.angle+turn);
}

/**
 * Where a shell segment a→b (world x, s, y) first meets a living plate
 * ({index, t}), or null. Shells pass through the beam unharmed.
 */
export function shieldImpact(shield,a,b){
 if(!shield)return null;
 const S=MCP_SHIELD,p=toTower(shield,a.x,a.s),q=toTower(shield,b.x,b.s);
 const dx=q.x-p.x,dz=q.z-p.z,dy=b.y-a.y;
 let first=null;
 const consider=(t,index)=>{if(t>=0&&t<=1&&(!first||t<first.t))first={index,t};};
 // Plates: where the segment crosses either face of the ring, or ends inside it.
 const A=dx*dx+dz*dz,B=2*(p.x*dx+p.z*dz),C0=p.x*p.x+p.z*p.z;
 for(const radius of [S.innerRadius,S.innerRadius+S.thickness]){
  if(A<1e-12)break;
  const disc=B*B-4*A*(C0-radius*radius);if(disc<0)continue;
  for(const sign of [-1,1]){
   const t=(-B+sign*Math.sqrt(disc))/(2*A),y=a.y+dy*t;
   if(t<0||t>1||y<S.bottom-S.shellRadius||y>S.top+S.shellRadius)continue;
   const index=plateAt(shield,Math.atan2(p.x+dx*t,p.z+dz*t));
   if(index>=0&&shield.plates[index].alive)consider(t,index);
  }
 }
 const inRing=(x,z,y)=>{const r=Math.hypot(x,z);return r>=S.innerRadius&&r<=S.innerRadius+S.thickness&&y>=S.bottom-S.shellRadius&&y<=S.top+S.shellRadius;};
 if(inRing(q.x,q.z,b.y)){const index=plateAt(shield,Math.atan2(q.x,q.z));if(index>=0&&shield.plates[index].alive)consider(1,index);}
 return first;
}

/** Damage a plate; returns true when it breaks. */
export function hitShieldPlate(shield,index,time){
 const plate=shield.plates[index];if(!plate?.alive)return false;
 plate.hits++;
 if(plate.hits>=MCP_SHIELD.plateHits){
  plate.alive=false;plate.brokenAt=time;
  if(!shield.dart)shield.whirl=MCP_SHIELD.breakWhirlTurns;
  return true;
 }
 return false;
}

/** Does a tank's footprint (a circle) touch a living plate? */
export function touchesShield(shield,x,s,radius=MCP_SHIELD.tankRadius){
 if(!shield)return false;
 const S=MCP_SHIELD,p=toTower(shield,x,s),r=Math.hypot(p.x,p.z);
 if(r>S.innerRadius+S.thickness+radius||r<S.innerRadius-radius)return false;
 const theta=Math.atan2(p.x,p.z),reach=Math.asin(Math.min(1,radius/Math.max(r,radius)));
 for(let i=0;i<S.plates;i++){
  if(!shield.plates[i].alive)continue;
  // Angular overlap between the plate and the tank, then the radial gap at the nearest edge.
  const centre=shield.angle+i*STEP,off=Math.abs(wrap(theta-centre));
  if(off<=S.plateArc/2)return true;   // in front of the plate, within reach radially
  if(off-S.plateArc/2<=reach){
   const edge=centre+Math.sign(wrap(theta-centre))*S.plateArc/2;
   for(const rr of [S.innerRadius,S.innerRadius+S.thickness]){
    if(Math.hypot(p.x-Math.sin(edge)*rr,p.z-Math.cos(edge)*rr)<=radius)return true;
   }
  }
 }
 return false;
}

/** Is any part of a Recognizer's hull in the beam, seen from above (the beam reaches the sky)? */
export function crossesBeam(shield,e){
 const dx=shield.x-e.x,ds=shield.s-e.s,c=Math.cos(e.yaw),n=Math.sin(e.yaw);
 const across=Math.max(0,Math.abs(c*dx+n*ds)-AIR_HULL.halfWidth),along=Math.max(0,Math.abs(-n*dx+c*ds)-4.35*RECOGNIZER_SCALE);
 return Math.hypot(across,along)<=MCP_SHIELD.beamRadius;
}

/** The MCP's own beam: the one in its tower. */
export const mcpBeam=run=>run.mcpShield?run.dataBeams.find(b=>Math.hypot(b.x-run.mcpShield.x,b.s-run.mcpShield.s)<1)??null:null;
/** Has Clu won by taking the MCP's data? Then its tower comes apart (src/rendering/mcp-fall.js). */
export const mcpFell=run=>!!run.won&&mcpBeam(run)?.collectedAt!=null;

/**
 * Each step: turn the ring, and destroy any tank touching a plate, Clu's or an
 * enemy's (the plates sweep round, so a tank that gets too close is struck).
 */
export function updateMcpShield(run,dt){
 const shield=run.mcpShield;if(!shield)return;
 // The MCP's own beam, once its data is taken, ends the round, whatever other data remains.
 const beam=mcpBeam(run);
 if(beam?.collectedAt!=null&&!run.won&&!run.crushed){run.won=true;run.speed=0;run.events.push({type:'victory'});return;}
 if(!run.crushed&&!run.won&&Math.hypot(run.x-shield.x,run.s-shield.s)<MCP_SHIELD.chamberRadius)say(run,'enter');
 steerMcpShield(shield,run,dt);updateMcpAlarm(run);
 if(!run.crushed&&!run.teleport&&!run.won&&touchesShield(shield,run.x,run.s)){
  const speed=run.speed;
  run.health=0;run.crushed=true;run.speed=0;run.killedBy=null;
  run.events.push({type:'shieldStrike',subject:'tank',x:run.x,s:run.s});
  say(run,'struck');
  run.events.push({type:'destroyed',subject:'tank',x:run.x,y:0,s:run.s,yaw:run.yaw,turretYaw:run.turretYaw,vx:-Math.sin(run.yaw)*speed,vs:Math.cos(run.yaw)*speed});
 }
 if(shield.plates.some(p=>p.alive))for(const e of run.recognizers){
  if(isLive(run,e)&&crossesBeam(shield,e))damageVehicle(run,e,e.health,{x:e.x,y:e.y,s:e.s},{source:'beam'});
 }
 for(const e of run.enemyTanks){
  if(e.teleport||e.state==='destroyed'||e.state==='materializing'||!touchesShield(shield,e.x,e.s))continue;
  e.health=0;e.state='destroyed';e.canSee=false;e.memory=null;
  run.events.push({type:'shieldStrike',subject:'enemyTank',id:e.id,x:e.x,s:e.s});
  run.events.push({type:'destroyed',subject:'enemyTank',id:e.id,x:e.x,y:0,s:e.s,yaw:e.yaw,turretYaw:e.turretYaw,vx:e.vx,vs:e.vs});
 }
}

/**
 * A shell's step a→b: stop it at the first living plate. Clu's shells damage
 * plates; enemy shells are only stopped. Returns true if the shell was stopped.
 */
export function shellMeetsShield(run,shell,a,b){
 const shield=run.mcpShield,hit=shieldImpact(shield,a,b);if(!hit)return false;
 const at={x:a.x+(b.x-a.x)*hit.t,s:a.s+(b.s-a.s)*hit.t,y:a.y+(b.y-a.y)*hit.t};
 const clus=shell.faction!=='enemy';
 const broke=clus&&hitShieldPlate(shield,hit.index,run.time);
 run.events.push({type:'hit',subject:'shieldPlate',index:hit.index,broke,...at});
 if(broke)run.events.push({type:'shieldPlateBroken',index:hit.index,...at});
 if(clus){
  raiseMcpAlarm(run);
  say(run,shield.said.firstHit?'firstBreak':'firstHit');
  // Two neighbouring plates gone: a gap wide enough to drive through.
  const n=MCP_SHIELD.plates,gone=i=>!shield.plates[(i+n)%n].alive;
  if(broke&&(gone(hit.index-1)||gone(hit.index+1)))say(run,'opened');
 }
 return true;
}
