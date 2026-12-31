// Flying a Recognizer through the endless canyon (generate.js): the pieces around it, its
// motion, what it runs into, and an automatic pilot. No rendering.
import {RecognizerFlight,RECOGNIZER_FLIGHT} from '../simulation/recognizer-dynamics.js';
import {startTurbo,stopTurbo,rechargeTurbo,useTurbo} from '../simulation/turbo.js';
import {SLICE,planCut,inside as insideOutline} from './bridges.js';
import {CANYON,CRAFT,piecesNear,facesOf,solidFaces,chamber,canyon,canyonsAt} from './generate.js';

const flight=new RecognizerFlight({turboSpeed:2.2,turboAcceleration:2.2,turboEase:25});
export const FLIGHT=Object.freeze({
 // How it flies: simulation/recognizer-dynamics.js, shared with Clu's game.
 maxSpeed:RECOGNIZER_FLIGHT.maxSpeed,turboSpeed:2.2,
 stepMeters:.75,floorGap:1,ceiling:38,             // the craft's centre stays below the ceiling, under the walls' crests
 loadMeters:1700,dropMeters:2100,                  // pieces are made and forgotten at these distances
 rebound:6,                                         // m/s, thrown back from a wall struck head on
 slip:1.2,                                          // a bridge or block missed by less than this is slid over or under, m
});
// What striking something does. `speed`: into the surface, m/s. A graze does nothing; harder, the
// craft comes apart and is drawn together again (as in the film, 1:00:33–1:00:40), until its
// health is gone, or at once from a blow at turbo speed.
export const HARM=Object.freeze({
 graze:8,least:.15,full:45,most:.55,fatal:70,
 apart:Object.freeze({hang:1.6,seconds:3,longer:.9}),   // its blocks (shards.js) begin to draw together, and it is whole again, s; up to so much later
 shielded:.9,                                       // after a blow nothing more is taken, s
 control:.45,                                       // of its thrust and steering while apart
 lost:Object.freeze({seconds:3.4,reform:3}),        // after the last blow; then a new one gathers itself
});
/** The part of the endless canyon that exists now. */
export class Surroundings{
 constructor(seed){this.seed=seed;this.pieces=new Map();
  this.cuts=[];     // bridges the craft has gone through in this step (rubble.js takes them)
  this.rubble=[];   // what has come down: [{x, s, radius, top}]
 }
 /** Makes what has come near and drops what is far. Returns {added, removed}. `limit`: how many to make at once. */
 update(x,s,limit=Infinity,load=FLIGHT.loadMeters,drop=FLIGHT.dropMeters){
  const keep=new Set(piecesNear(this.seed,x,s,drop).map(p=>p.id)),added=[],removed=[];
  for(const [id,p] of this.pieces)if(!keep.has(id)){this.pieces.delete(id);removed.push(p);}
  for(const {id,make} of piecesNear(this.seed,x,s,load)){
   if(this.pieces.has(id))continue;if(added.length>=limit)break;
   const piece=make();piece.faces=facesOf(piece);
   const xs=piece.faces.flatMap(f=>[f.ax,f.bx]),ss=piece.faces.flatMap(f=>[f.as,f.bs]);
   piece.bounds={minX:Math.min(...xs),maxX:Math.max(...xs),minS:Math.min(...ss),maxS:Math.max(...ss)};
   this.pieces.set(id,piece);added.push(piece);
  }
  return {added,removed};
 }
 /** A bridge gives way to what is left of it. */
 cut(piece,plan){
  piece.solids=piece.solids.filter(b=>b!==plan.bridge).concat(plan.stubs);
  piece.faces=piece.faces.filter(f=>f.solid!==plan.bridge).concat(solidFaces(plan.stubs));
  this.cuts.push({...plan,piece});
 }
 near(x,s,r){return [...this.pieces.values()].filter(({bounds:b})=>x+r>b.minX&&x-r<b.maxX&&s+r>b.minS&&s-r<b.maxS);}
}
export const createCraft=(at={x:0,s:0,yaw:0})=>({x:at.x,s:at.s,y:20,yaw:at.yaw??0,speed:0,slide:0,vy:0,turn:0,roll:0,pitch:0,acceleration:0,stomp:null,fold:0,landed:false,turboRemaining:0,turboCooldown:0,turboHeld:false,flown:0,hits:0,hit:0,health:1,apart:null,lost:0,shield:0,through:null,haven:at.haven??[0,0],events:[]});

const wing=(e,k)=>({x:e.x+Math.cos(e.yaw)*CRAFT.halfWidth*k,s:e.s+Math.sin(e.yaw)*CRAFT.halfWidth*k});
/** How low and high the craft's centre may be here, for what is under and over it. */
export function clearHeights(around,e,gap=FLIGHT.floorGap){
 let low=CRAFT.halfHeight+gap,high=FLIGHT.ceiling;
 const tips=[-1,-.5,0,.5,1].map(k=>wing(e,k));
 for(const piece of around.near(e.x,e.s,CRAFT.halfWidth)){
  if(piece.rubble&&Math.hypot(piece.x-e.x,piece.s-e.s)<piece.well.radius)low=Math.max(low,piece.rubble+CRAFT.halfHeight);
  for(const b of piece.solids){
  if(e.through?.stubs.includes(b)||!tips.some(p=>insideOutline(b.points,p.x,p.s)))continue;
  if(e.y>(b.y0+b.y1)/2)low=Math.max(low,b.y1+CRAFT.halfHeight);else high=Math.min(high,b.y0-CRAFT.halfHeight);
  }
 }
 // Over what lies on the floor, rising to it in good time; a stomp comes down on it.
 for(const r of around.rubble??[]){
  const away=Math.max(0,Math.min(...tips.map(p=>Math.hypot(p.x-r.x,p.s-r.s)))-r.radius);
  if(gap?away<30:!away)low=Math.max(low,r.top+gap*.3+CRAFT.halfHeight-away*.3);
 }
 return {low,high};
}
// The nearest points of two segments: [distance, from the wall towards the craft (x, s)].
function gapBetween(p,q,f){
 const at=(ax,as,bx,bs,x,s)=>{const dx=bx-ax,ds=bs-as,l=dx*dx+ds*ds,t=l?Math.max(0,Math.min(1,((x-ax)*dx+(s-as)*ds)/l)):0;return [ax+dx*t,as+ds*t];};
 let best=null;
 const take=(cx,cs,wx,ws)=>{const d=Math.hypot(cx-wx,cs-ws);if(!best||d<best[0])best=[d,(cx-wx)/(d||1),(cs-ws)/(d||1)];};
 for(const v of [p,q])take(v.x,v.s,...at(f.ax,f.as,f.bx,f.bs,v.x,v.s));
 for(const [x,s] of [[f.ax,f.as],[f.bx,f.bs]])take(...at(p.x,p.s,q.x,q.s,x,s),x,s);
 return best;
}
/** Moves the craft out of anything it touches. Returns the push's direction, or null. `cutting`: a bridge it goes through is returned instead, {bridge, piece}. */
export function settle(around,e,cutting=false){
 let push=null;
 for(let pass=0;pass<4;pass++){
  const p=wing(e,-1),q=wing(e,1);let deepest=null,slip=0;
  for(const piece of around.near(e.x,e.s,CRAFT.halfWidth+CRAFT.halfDepth))for(const f of piece.faces){
   if(f.solid&&e.through?.stubs.includes(f.solid))continue;
   if(e.y-CRAFT.halfHeight>=f.y1-.01||e.y+CRAFT.halfHeight<=f.y0+.01)continue;
   const reach=CRAFT.halfWidth+CRAFT.halfDepth;
   if(Math.min(f.ax,f.bx)>e.x+reach||Math.max(f.ax,f.bx)<e.x-reach||Math.min(f.as,f.bs)>e.s+reach||Math.max(f.as,f.bs)<e.s-reach)continue;
   const [d,nx,ns]=gapBetween(p,q,f);
   if(d>=CRAFT.halfDepth)continue;
   // Only just too low or too high for it: over or under it goes.
   const over=f.y1-(e.y-CRAFT.halfHeight),under=e.y+CRAFT.halfHeight-f.y0;
   if(over<FLIGHT.slip&&e.y+over<=FLIGHT.ceiling){slip=over+.02;continue;}
   if(f.y0>0&&under<FLIGHT.slip&&e.y-under>=CRAFT.halfHeight){slip=-under-.02;continue;}
   if(cutting&&f.bridge&&e.speed>=SLICE.speed&&nx*Math.sin(e.yaw)-ns*Math.cos(e.yaw)>SLICE.into)return {bridge:f.solid,piece};
   if(!deepest||d<deepest.d)deepest={d,nx,ns};
  }
  if(slip&&!deepest){e.y+=slip;continue;}
  if(!deepest)break;
  // Away from the wall, on the side of it the craft's middle is.
  e.x+=deepest.nx*(CRAFT.halfDepth-deepest.d+1e-4);e.s+=deepest.ns*(CRAFT.halfDepth-deepest.d+1e-4);push=deepest;
 }
 return push;
}
/** Through a bridge: the legs slice it at little cost; with the body it is a blow (bridges.js). */
function goThrough(around,e,{bridge,piece}){
 const plan=planCut(bridge,e),S=SLICE;around.cut(piece,plan);
 const on=e.x*plan.way.x+e.s*plan.way.s;e.through={stubs:plan.stubs,way:plan.way,from:on+plan.from,to:on+plan.to};   // it doesn't rub on what it has just cut
 const level=(bridge.y0+bridge.y1)/2,side=k=>({x:e.x+plan.way.s*k+plan.way.x*2,s:e.s-plan.way.x*k+plan.way.s*2,y:level});
 e.events.push({type:'slice',body:plan.body,strength:Math.min(1,e.speed/FLIGHT.maxSpeed),at:[-6.5,6.5].map(side)});
 if(plan.body)strike(e,e.speed*S.bodyBlow);else if(!e.shield&&!e.apart)wound(e,S.legHarm);
 e.hit=Math.max(e.hit,.6);e.speed*=plan.body?S.bodyKeep:S.legKeep;
}
/** A blow of `speed` m/s into something on `side` (-1 left, 1 right). */
/** How it is moving over the ground, m/s. */
const velocityOf=e=>({x:-Math.sin(e.yaw)*e.speed+Math.cos(e.yaw)*e.slide,s:Math.cos(e.yaw)*e.speed+Math.sin(e.yaw)*e.slide});
export function strike(e,speed,side=0){
 if(e.lost||speed<2)return;
 if(speed<HARM.graze||e.shield>0){if(!e.shield){e.events.push({type:'graze',strength:speed/HARM.graze,side});e.shield=.4;}return;}
 e.hits++;e.hit=1;e.shield=HARM.shielded;
 const t=Math.min(1,(speed-HARM.graze)/(HARM.full-HARM.graze));
 e.health=speed>=HARM.fatal?0:Math.max(0,e.health-HARM.least-t*(HARM.most-HARM.least));if(e.health<.02)e.health=0;
 e.apart={time:0,strength:.55+.45*t,side,velocity:velocityOf(e),seed:e.hits*7+Math.floor(e.flown*10)%997,float:Math.floor(e.flown*3)%10/10};
 if(e.health>0){e.events.push({type:'break',strength:.5+.5*t,side});return;}
 e.lost=HARM.lost.seconds;e.events.push({type:'lost',strength:1,side});
}
/** A shot's harm: the craft holds together, unless it is the last it can take. */
export function wound(e,harm,side=0){
 if(e.lost||e.apart?.gather)return;
 e.health=Math.max(0,e.health-harm);if(e.health<.02)e.health=0;e.hit=Math.max(e.hit,.6);
 if(e.health){e.events.push({type:'shot',strength:harm,side});return;}
 e.apart={time:0,strength:1,side,velocity:velocityOf(e),seed:e.hits+1};e.lost=HARM.lost.seconds;e.events.push({type:'lost',strength:1,side});
}
export const repair=(e,part)=>{e.health=Math.min(1,e.health+part);};
/** How far its blocks are on their way back into place: 0 to 1, whole. */
export function gathering(e){
 if(!e.apart)return 1;if(e.lost)return 0;
 const {hang,seconds,longer}=HARM.apart,more=longer*(e.apart.float??0),t=e.apart.time;
 return e.apart.gather?Math.min(1,t/HARM.lost.reform):Math.max(0,Math.min(1,(t-hang-more)/(seconds-hang)));
}
// The time of a blow running on: apart, together again; or lost, and a new craft in the last chamber.
function mend(around,e,dt){
 e.shield=Math.max(0,e.shield-dt);
 for(const p of around.near(e.x,e.s,0))if(p.type==='chamber'&&Math.hypot(p.x-e.x,p.s-e.s)<p.radius)e.haven=[p.i,p.j];
 if(!e.apart)return;
 const before=e.apart.time;e.apart.time+=dt;
 if(e.lost){
  e.lost=Math.max(0,e.lost-dt);if(e.lost)return;
  Object.assign(e,createCraft(startOf(around.seed,...e.haven)),{flown:e.flown,hits:e.hits,events:e.events,apart:{time:0,strength:1,side:0,seed:e.hits,gather:true}});
  e.events.push({type:'again'},{type:'gather'});return;
 }
 const more=HARM.apart.longer*(e.apart.float??0),hang=HARM.apart.hang+more;
 if(!e.apart.gather&&before<hang&&e.apart.time>=hang)e.events.push({type:'gather'});
 if(e.apart.time>=(e.apart.gather?HARM.lost.reform:HARM.apart.seconds+more))e.apart=null;
}
/** Its legs fold over the tank `under()` it as it began: it keeps with it, as far as the walls let it. */
export function keepOver(around,e,under,dt,tanks=[]){
 const aside=flight.home(e,velocityOf(e),tanks,dt);if(aside){e.x+=aside.x;e.s+=aside.s;settle(around,e);return;}
 const at=flight.follow(e,under,dt);if(at){Object.assign(e,at);settle(around,e);}
}
/** Where its feet would come down, if it stomped now: {x, s}. Hardly moving, straight below it. */
export function landing(around,e){
 if(!e.stomp?.moving&&(e.stomp||Math.hypot(e.speed,e.slide)<flight.stomp.moving.fromSpeed))return {x:e.x,s:e.s};
 if(e.stomp?.phase==='hold')return {x:e.x,s:e.s};
 const time=flight.landsIn(e,e.y-clearHeights(around,e,0).low),v=velocityOf(e);return {x:e.x+v.x*time,s:e.s+v.s*time};
}
/** Straight down, feet together, onto whatever is underneath. */
function stomp(around,e,dt){
 if(!e.stomp.moving)e.speed=e.slide=e.turn=e.acceleration=0;if(!e.stomp.moving)Object.assign(e,flight.lean(e,{rudder:0,speed:0,acceleration:0},dt));
 const moving=e.stomp.moving,end=flight.stomping(e,dt,by=>{
  const floor=clearHeights(around,e,0).low;e.y=Math.max(floor,e.y-by);settle(around,e);return e.y<=floor+1e-6?'landed':null;
 });
 if(e.stomp?.phase==='hold')e.y=Math.max(e.y,clearHeights(around,e,0).low);
 if(end){if(moving){e.speed*=flight.stomp.moving.keep;e.slide*=flight.stomp.moving.keep;}e.landed=true;e.hit=Math.max(e.hit,.45);e.events.push({type:'stomp'});}
}
/** One step: `input` {throttle, steer, strafe, lift: -1..1, turbo, stomp}. What happens is added to `e.events`. */
export function fly(around,e,input,dt){
 mend(around,e,dt);
 e.hit=Math.max(0,e.hit-dt*2);
 if(e.lost){Object.assign(e,{speed:0,slide:0,vy:0,turn:0,acceleration:0,stomp:null,fold:0,landed:false});stopTurbo(e);return;}
 const F=FLIGHT,throttle=input.throttle||0,clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
 // The turbo's reserve is as in Clu's game.
 const wanted=!!input.turbo&&throttle>0&&!e.apart&&!e.stomp;
 rechargeTurbo(e,dt);if(!wanted)stopTurbo(e);else if(!e.turboHeld)startTurbo(e);   // once empty, it takes a new press
 e.turboHeld=wanted;
 const boosting=e.turboRemaining>0;useTurbo(e,dt);
 if(input.stomp&&!e.stomp&&!e.apart)flight.beginStomp(e,input,Math.hypot(e.speed,e.slide));
 if(e.stomp&&!e.stomp.moving){stomp(around,e,dt);return;}
 const control=e.apart?HARM.control:flight.stompControl(e),braced=['drop','hold'].includes(e.stomp?.phase);   // coming down, walls only slow it
 if(!e.stomp)e.fold=Math.max(0,e.fold-dt/flight.stomp.unfoldSeconds);
 e.turn=flight.rudder(e.turn,input,dt,control);e.yaw-=e.turn*flight.turnRate*dt;
 e.slide=flight.strafe(e.slide,input,dt,control);
 const before=e.speed;e.speed=flight.speed(before,input,dt,{boosting,control});
 e.acceleration=(e.speed-before)/dt;Object.assign(e,flight.lean(e,{rudder:e.turn,speed:e.speed,acceleration:e.acceleration},dt));
 if(e.through){const {way,from,to}=e.through,on=e.x*way.x+e.s*way.s;if(on<from-3||on>to+3)e.through=null;}
 const steps=Math.max(1,Math.ceil(Math.hypot(e.speed,e.slide)*dt/F.stepMeters));
 for(let i=0;i<steps;i++){
  const x=e.x,s=e.s,fx=-Math.sin(e.yaw),fs=Math.cos(e.yaw),d=e.speed*dt/steps,a=e.slide*dt/steps;   // (fs, -fx) is to its right
  e.x+=fx*d+fs*a;e.s+=fs*d-fx*a;
  let push=settle(around,e,true);
  if(push?.bridge){goThrough(around,e,push);if(e.lost)return;push=settle(around,e);}
  if(push){
   // How squarely it meets the wall, with its flight and with its strafing.
   const across=-(fs*push.nx-fx*push.ns),into=-(fx*push.nx+fs*push.ns)*Math.sign(e.speed||1),beside=across*Math.sign(e.slide);
   const speed=into*Math.abs(e.speed)+beside*Math.abs(e.slide);
   if(speed>0){
    if(!braced)strike(e,speed,Math.sign(across*(1-Math.max(0,into))));if(e.lost)return;
    // Head on it stops, and is thrown back a little; along the wall it slides on.
    const back=speed>HARM.graze?F.rebound:0;
    if(into>0)e.speed=e.speed*(1-into*into)-Math.sign(e.speed)*into*into*back;
    if(beside>0)e.slide=e.slide*(1-beside*beside)-Math.sign(e.slide)*beside*beside*back;
   }
  }
  e.flown+=Math.hypot(e.x-x,e.s-s);
 }
 if(e.stomp?.moving&&e.apart)e.stomp=null;   // broken off by a blow
 if(e.stomp&&(e.stomp.phase!=='fold')){stomp(around,e,dt);return;}
 e.vy=flight.climb(e.vy,input,dt);
 // From where it has stomped it rises to its lowest flight again.
 const heights=clearHeights(around,e),{high}=heights;let {low}=heights;
 if(e.y>=low)e.landed=false;else if(e.landed)low=Math.min(low,e.y+flight.climbRate*.5*dt);
 const y=clamp(e.y+e.vy*dt,Math.min(low,Math.max(e.y,low)),Math.max(high,low));
 if(y!==e.y+e.vy*dt)e.vy=0;e.y=y;
 if(e.stomp)stomp(around,e,dt);   // the legs fold as it flies
}

/** An automatic pilot: explores, turning into canyons it hasn't flown when it can. */
export class Pilot{
 constructor(seed,random=Math.random){Object.assign(this,{seed,random,at:[0,0],came:null,way:[],seen:new Set(),passed:0});}
 /** The way from the chamber it is in through the next canyon. */
 plan(e){
  const [i,j]=this.at,c=chamber(this.seed,i,j),all=canyonsAt(this.seed,i,j),others=all.filter(m=>m.id!==this.came),choices=others.length?others:all;
  const fresh=choices.filter(m=>!this.seen.has(m.id)),pool=fresh.length?fresh:choices,next=pool[Math.floor(this.random()*pool.length)];
  const gate=c.gates.find(g=>g.id===next.id),piece=canyon(this.seed,next.i,next.j,next.dir),line=next.forward?piece.line:[...piece.line].reverse();
  // Round the middle of the chamber, the shorter way.
  const from=Math.atan2(e.s-c.s,e.x-c.x),turn=Math.atan2(Math.sin(gate.angle-from),Math.cos(gate.angle-from)),inside=Math.hypot(e.x-c.x,e.s-c.s)>25,n=inside?Math.max(1,Math.ceil(Math.abs(turn)/.7)):0,ring=c.radius*.62;
  this.way=[...Array.from({length:n},(_,k)=>{const a=from+turn*(k+1)/n;return {x:c.x+Math.cos(a)*ring,s:c.s+Math.sin(a)*ring};}),...line.map(({x,s})=>({x,s}))];
  this.seen.add(next.id);this.came=next.id;this.at=next.to;this.solids=[...piece.solids];this.passed++;
 }
 /** What to do now, as input for `fly`. */
 steer(e){
  while(this.way.length&&Math.hypot(this.way[0].x-e.x,this.way[0].s-e.s)<11)this.way.shift();
  if(!this.way.length)this.plan(e);
  const p=this.way[0],error=Math.atan2(Math.sin(-Math.atan2(p.x-e.x,p.s-e.s)-e.yaw),Math.cos(-Math.atan2(p.x-e.x,p.s-e.s)-e.yaw));
  // Over the bridges that are coming, or under those with room below.
  let height=22;
  for(const b of this.solids??[]){if(!b.bridge)continue;const x=(b.points[0].x+b.points[2].x)/2,s=(b.points[0].s+b.points[2].s)/2;if(Math.hypot(x-e.x,s-e.s)<100){const under=b.y0-CRAFT.halfHeight-1.6;height=under>=CRAFT.halfHeight+FLIGHT.floorGap?under:b.y1+CRAFT.halfHeight+2.5;}}
  const next=this.way[1],bend=next?Math.abs(Math.atan2(Math.sin(Math.atan2(next.x-p.x,next.s-p.s)-Math.atan2(p.x-e.x,p.s-e.s)),Math.cos(Math.atan2(next.x-p.x,next.s-p.s)-Math.atan2(p.x-e.x,p.s-e.s)))):0;
  const wanted=Math.abs(error)>.5?9:bend>.25&&Math.hypot(p.x-e.x,p.s-e.s)<45?24:FLIGHT.maxSpeed;
  return {throttle:e.speed<wanted-1?1:e.speed>wanted+2?-1:0,steer:Math.max(-1,Math.min(1,-error*3)),lift:Math.max(-1,Math.min(1,(height-e.y)*.4)),turbo:false};
 }
}
const abeam=new WeakMap();
/**
 * What the craft has just gone past: [{side: -1 left..1 right, near: 0..1}]. Bridges, columns,
 * blocks beside it, and the gates between canyons and chambers.
 */
export function passed(around,e){
 const out=[],fx=-Math.sin(e.yaw),fs=Math.cos(e.yaw);
 const check=(key,x,s,half,y0,y1,over)=>{
  const dx=x-e.x,ds=s-e.s;if(Math.hypot(dx,ds)>70)return;
  const ahead=dx*fx+ds*fs>0,was=abeam.get(key);abeam.set(key,ahead);
  if(!was||ahead||y1<e.y-12||y0>e.y+20)return;
  const right=dx*fs-ds*fx,gap=over?0:Math.max(0,Math.abs(right)-half-CRAFT.halfWidth);
  if(gap<24)out.push({side:over?0:Math.sign(right),near:1-gap/24});
 };
 for(const piece of around.near(e.x,e.s,70)){
  for(const b of piece.solids){if(b.ledge)continue;const [p,,q]=b.points;check(b,(p.x+q.x)/2,(p.s+q.s)/2,Math.hypot(p.x-q.x,p.s-q.s)/2.83,b.y0,b.y1,b.bridge);}
  for(const g of piece.gates??[])check(g,g.x,g.s,0,0,99,true);
 }
 return out;
}
/** Where a flight starts: in a chamber (the first, if not said), beside its middle, facing a gate. */
export function startOf(seed,i=0,j=0){
 const c=chamber(seed,i,j),g=c.gates[0],back=c.radius*.6,at={x:c.x-g.ux*back,s:c.s-g.us*back};
 // Not in a gate itself: any clear place on the way round will do.
 return {...at,haven:[i,j],yaw:-Math.atan2(g.ux,g.us)};
}
export {CANYON};
