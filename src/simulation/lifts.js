// The lifts in the maze's walls (src/levels/high-road.js), in Clu's game. A lift comes down
// when Clu's tank is before it on the ground, and up when he is near it on the walls' tops.
// Once he is on it, it takes him to the other end, and waits there until he has left it.
// On the tops he has to stop on it, so that driving over one doesn't take him down.
// Enemy tanks ride them too, now and then (tank-outings.js): a lift is theirs while one gets on, rides
// and gets off, and otherwise Clu's.
//
// `run.lifts` holds each one's height and motion; the world's surfaces and walls follow it
// (syncLifts). Entries are replaced each step, never changed, so the previous step's can be
// interpolated from.
import {worldFor} from '../levels/scenario.js';
import {groundUnder} from '../levels/ground.js';
import {fromMouth} from '../levels/high-road.js';
import {tankHullPoints} from './tank-hull-collision.js';
import {outingCall,onLift} from './tank-outings.js';

export const LIFT=Object.freeze({
 speed:14,acceleration:8,                    // m/s, m/s²: 5.6 s from end to end
 callMeters:135,callSideMeters:40,           // before its mouth, on the ground and in sight of it: it is down when he gets there
 callAboveMeters:220,                        // round it, on the walls' tops: it is up again before he gets there
 aboardMeters:4.5,aboardAboveMeters:1,       // the tank's middle this far in from the mouth is on it, below and above
 boardSeconds:.25,stopSeconds:.6,stopSpeed:2,// waits before it starts, below and above; how slow he has to be above
 brake:80,settleSpeed:6,marginMeters:.02,mouthMeters:2.5,    // m/s², m/s: it holds the tank, whole, within its edges, and this far in from the open one
});
const featuresOf=world=>world.liftFeatures??=(world.features??[]).filter(f=>f.source.LIFT);

export const createLifts=world=>featuresOf(world).map(f=>({y:f.source.LIFT.top,v:0,to:f.source.LIFT.top,since:null,rode:false,riding:false}));
/** Puts the world's surfaces where this run's lifts are. */
export function syncLifts(run){
 featuresOf(worldFor(run)).forEach((f,i)=>{
  const y=run.lifts?.[i]?.y??f.source.LIFT.top;if(f.liftHeight===y)return;
  f.liftHeight=y;f.source.setHeight(y);for(const w of f.walls)w.height=y;
 });
}
const present=run=>!run.crushed&&!run.teleport&&!run.pilot&&!run.fall;
/** The index of the lift under Clu's tank, or -1. */
export function liftUnder(run){
 const world=worldFor(run);
 return featuresOf(world).findIndex((f,i)=>{
  const r=f.source.LIFT,y=run.lifts?.[i]?.y;if(y===undefined||Math.abs((run.groundY??0)-y)>2.5)return false;
  const p=world.toLocal(run,f),{out}=fromMouth(r,p.x,p.s);
  return out<=-(y>r.top/2?LIFT.aboardAboveMeters:LIFT.aboardMeters)&&p.x>r.x0&&p.x<r.x1&&p.s>r.s0&&p.s<r.s1;
 });
}
/** Slides the tank until all of its hull is on the lift. Returns whether it is. */
function settle(run,f,most){
 const world=worldFor(run),r=f.source.LIFT,hull=tankHullPoints(run).map(p=>world.toLocal(p,f)),m=side=>side===r.mouth?LIFT.mouthMeters:LIFT.marginMeters;
 const shift=(values,lo,hi)=>Math.max(0,lo-Math.min(...values))-Math.max(0,Math.max(...values)-hi);
 const dx=shift(hull.map(p=>p.x),r.x0+m('W'),r.x1-m('E')),ds=shift(hull.map(p=>p.s),r.s0+m('S'),r.s1-m('N')),d=Math.hypot(dx,ds);
 if(d<1e-6)return true;
 const k=Math.min(1,most/d),p=world.toLocal(run,f),q=world.toWorld({x:p.x+dx*k,s:p.s+ds*k},f);
 run.x=q.x;run.s=q.s;return k===1;
}
/** Where Clu wants a lift that he isn't on: its top, 0 for the ground, or null when he isn't near. */
function wanted(run,f){
 const world=worldFor(run),r=f.source.LIFT,p=world.toLocal(run,f),level=groundUnder(run);
 if(level>r.top-4)return Math.hypot(p.x-(r.x0+r.x1)/2,p.s-(r.s0+r.s1)/2)<=LIFT.callAboveMeters?r.top:null;
 const {out,side}=fromMouth(r,p.x,p.s);
 if(level>4||out>LIFT.callMeters||Math.abs(side)>LIFT.callSideMeters||out<-LIFT.aboardMeters-1)return null;
 if(out<8)return Math.abs(side)<16?0:null;
 // In sight of its mouth: not from the next corridor.
 const [mx,ms]={S:[(r.x0+r.x1)/2,r.s0-1],N:[(r.x0+r.x1)/2,r.s1+1],E:[r.x1+1,(r.s0+r.s1)/2],W:[r.x0-1,(r.s0+r.s1)/2]}[r.mouth];
 return world.lineOfSight({x:run.x,s:run.s,y:3},{...world.toWorld({x:mx,s:ms},f),y:3})?0:null;
}
/** Moves the lifts, before the tank moves. */
export function updateLifts(run,dt){
 const world=worldFor(run),features=featuresOf(world);if(!features.length||!run.lifts)return;
 syncLifts(run);
 const here=present(run),on=here?liftUnder(run):-1;
 const carried=(run.enemyTanks??[]).filter(e=>e.outing&&e.groundY!=null&&onLift(run,e,e.outing.lift));
 run.lifts=run.lifts.map((old,i)=>{
  const f=features[i],top=f.source.LIFT.top,lift={...old};
  const enemy=outingCall(run,i);
  if(enemy?.held){Object.assign(lift,{since:null,rode:false,riding:false,to:enemy.to==='top'?top:0});}
  else if(i===on){
   const above=lift.y>top/2;
   if(lift.since===null||above&&!lift.rode&&!lift.riding&&Math.abs(run.speed)>LIFT.stopSpeed)lift.since=run.time;
   if(!lift.riding&&!lift.rode&&lift.y===lift.to&&run.time-lift.since>=(above?LIFT.stopSeconds:0))lift.riding=true;
   if(lift.riding){
    run.speed=Math.sign(run.speed)*Math.max(0,Math.abs(run.speed)-LIFT.brake*dt);
    const settled=settle(run,f,LIFT.settleSpeed*dt);
    if(!lift.rode&&settled&&!run.barrelJam&&run.speed===0&&run.time-lift.since>=LIFT.boardSeconds){lift.rode=true;lift.to=above?0:top;}
   }
  }else{
   Object.assign(lift,{since:null,rode:false,riding:false});
   const to=(here?wanted(run,f):null)??(enemy?enemy.to==='top'?top:0:null);if(to!==null)lift.to=to;
  }
  const left=lift.to-lift.y;
  if(left){
   if(!old.v)run.events.push({type:'lift',moving:true,up:left>0,meters:Math.abs(left),...world.toWorld({x:(f.source.LIFT.x0+f.source.LIFT.x1)/2,s:(f.source.LIFT.s0+f.source.LIFT.s1)/2},f),y:lift.y});
   const speed=Math.sign(left)*Math.min(LIFT.speed,Math.sqrt(2*LIFT.acceleration*Math.abs(left)));
   lift.v+=Math.max(-LIFT.acceleration*dt,Math.min(LIFT.acceleration*dt,speed-lift.v));
   // Slowing down follows the distance left; the rate only limits speeding up and turning back.
   if(lift.v*left>0&&Math.abs(lift.v)>Math.abs(speed))lift.v=speed;
   lift.y=Math.max(0,Math.min(top,lift.y+lift.v*dt));
   if(Math.abs(lift.to-lift.y)<.03){
    lift.y=lift.to;lift.v=0;lift.riding=false;
    run.events.push({type:'lift',moving:false,...world.toWorld({x:(f.source.LIFT.x0+f.source.LIFT.x1)/2,s:(f.source.LIFT.s0+f.source.LIFT.s1)/2},f),y:lift.y});
   }
  }
  return lift;
 });
 syncLifts(run);
 for(const e of carried)e.groundY=run.lifts[e.outing.lift].y;
 if(on>=0&&Math.abs(run.lifts[on].y-(run.groundY??0))<=2.5){run.groundY=run.lifts[on].y;run.raised=run.groundY>.01;}
}
/** After the tank has moved: a lift on its way keeps it aboard. */
export function holdOnLift(run){
 const i=run.lifts?.findIndex(l=>l.riding&&l.rode)??-1;
 if(i>=0&&present(run))settle(run,featuresOf(worldFor(run))[i],Infinity);
}
