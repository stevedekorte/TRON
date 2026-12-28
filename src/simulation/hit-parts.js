import {BOSS_TANK as B} from '../game/boss-tank.js';
import {TANK} from '../game/tank.js';
import {RECOGNIZER_SCALE} from '../game/config.js';
import {swingOffset} from './recognizer-swing.js';
// Collision regions independent of rendering; turret bounds follow the imported model.
// Tank subdivisions are approximate armor zones, not triangle-level model hits.
export function enemyHitPart(enemy,point){
 // Up on the walls or on a lift (tank-outings.js).
 if(enemy.kind==='ground'&&enemy.groundY){point={...point,y:point.y-enemy.groundY};if(point.y<0)return null;}
 const dx=point.x-enemy.x,dz=-(point.s-enemy.s);
 const x=Math.cos(enemy.yaw)*dx-Math.sin(enemy.yaw)*dz;
 if(enemy.kind==='ground'){
  if(enemy.boss){
   const z=Math.sin(enemy.yaw)*dx+Math.cos(enemy.yaw)*dz;
   if(point.y<0||point.y>B.turretMaxHeightMeters)return null;
   const a=enemy.turretYaw||0,tx=Math.cos(a)*x-Math.sin(a)*(z-B.pivot[2]),tz=Math.sin(a)*x+Math.cos(a)*(z-B.pivot[2]);
   if(point.y>=B.turretMinHeightMeters&&Math.abs(tx)<B.turretHalfWidthMeters&&tz>B.turretFrontMeters&&tz<B.turretRearMeters)return 'turret';
   if(point.y<B.hullHeightMeters&&Math.abs(x)<B.hullHalfWidthMeters&&Math.abs(z)<B.hullHalfLengthMeters)return Math.abs(x)>2.4?(x<0?'left-track':'right-track'):'hull';
   return null;
  }
  if(Math.hypot(dx,dz)>=3.5||point.y>=3.5)return null;
  if(point.y>=1.925){
   // Imported turret bounds in its own rotating frame (including barrel).
   const z=Math.sin(enemy.yaw)*dx+Math.cos(enemy.yaw)*dz,tx=x-TANK.pivot[0],tz=z-TANK.pivot[2],yaw=enemy.turretYaw||0;
   const localX=Math.cos(yaw)*tx-Math.sin(yaw)*tz,localZ=Math.sin(yaw)*tx+Math.cos(yaw)*tz;
   return point.y<=2.777&&localX>=-3.635&&localX<=1.556&&localZ>=-7.537&&localZ<=4.161?'turret':null;
  }
  if(Math.abs(x)>2.4)return x<0?'left-track':'right-track';
  return 'hull';
 }
 // Swinging (recognizer-swing.js): into the tilted craft's own frame.
 const roll=enemy.roll||0,swing=swingOffset(roll),px=x-swing.across,dy=point.y-enemy.y-swing.up,across=Math.cos(roll)*px+Math.sin(roll)*dy,up=Math.cos(roll)*dy-Math.sin(roll)*px;
 const lx=across/RECOGNIZER_SCALE,lz=(Math.sin(enemy.yaw)*dx+Math.cos(enemy.yaw)*dz)/RECOGNIZER_SCALE,ly=up/RECOGNIZER_SCALE;
 if(Math.abs(lz)>=4.35)return null;
 const hull=Math.abs(lx)<18&&ly>-4&&ly<5,crown=Math.abs(lx)<7&&ly>=5&&ly<8;
 if(hull||crown)return Math.abs(lx)>9?(lx<0?'left-shoulder':'right-shoulder'):(ly>1?'crown':'crossbar');
 const legX=Math.abs(lx)+(enemy.fold||0)*13;
 return legX>10&&legX<17&&ly>-22&&ly<=-4?(lx<0?'left-leg':'right-leg'):null;
}
export function recordEnemyHit(enemy,point,part,time){
 enemy.lastHit={part,time,x:point.x,y:point.y,s:point.s};
 enemy.partHits??={};enemy.partHits[part]=(enemy.partHits[part]||0)+1;
}
