import test from 'node:test';
import assert from 'node:assert/strict';
import {CRAFT,canyon,linksFrom,offsetLine} from '../../src/canyon/generate.js';
import {Surroundings,createCraft,fly,strike,wound,gathering,passed,HARM,FLIGHT} from '../../src/canyon/flight.js';
import {Chase,CAMERA} from '../../src/canyon/camera.js';
import {TankForce,tanksOf,blocked,met,TANKS} from '../../src/canyon/tanks.js';
import {seededRandom} from '../../src/game/random.js';
const bridged=(seed,n=12)=>{const out=[];for(let i=-n;i<=n;i++)for(let j=-n;j<=n;j++)for(const [d,yes] of Object.entries(linksFrom(seed,i,j)))if(yes){const c=canyon(seed,i,j,d);if(c.solids.some(b=>b.bridge))out.push(c);}return out;};
const middle=b=>({x:(b.points[0].x+b.points[2].x)/2,s:(b.points[0].s+b.points[2].s)/2});
/** Before a bridge, `back` metres, facing it. */
const facing=(b,back,y)=>{const [p,q]=b.points,l=Math.hypot(q.x-p.x,q.s-p.s),u={x:(q.x-p.x)/l,s:(q.s-p.s)/l},m=middle(b);return Object.assign(createCraft({x:m.x-u.x*back,s:m.s-u.s*back,yaw:-Math.atan2(u.x,u.s)}),{y});};
const high=c=>c.kind==='bridges'&&c.ledge.top>=25;
test('every bridge joins the two ledges: its ends on their faces, its top level with theirs, and passable',()=>{
 let n=0;
 for(const seed of [1,2,3,4])for(const c of bridged(seed)){
  const faces=[1,-1].map(side=>offsetLine(c.line,side,-c.ledge.reach));
  const off=(p,line)=>Math.min(...line.slice(1).map((b,i)=>{const a=line[i],dx=b.x-a.x,ds=b.s-a.s,t=Math.max(0,Math.min(1,((p.x-a.x)*dx+(p.s-a.s)*ds)/(dx*dx+ds*ds)));return Math.hypot(a.x+dx*t-p.x,a.s+ds*t-p.s);}));
  for(const b of c.solids.filter(b=>b.bridge)){
   n++;assert.equal(b.y1,c.ledge.top);
   for(const p of b.points.slice(0,2))assert.ok(off(p,faces[0])<1e-6);for(const p of b.points.slice(2))assert.ok(off(p,faces[1])<1e-6);
   assert.ok(b.y1+CRAFT.halfHeight<=FLIGHT.ceiling,'room above');
  }
 }
 assert.ok(n>200,`${n}`);
});
test('hard blows break the craft up, it draws together, and after a few it is lost and begins again whole',()=>{
 const c=bridged(1982).find(high),b=c.solids.find(b=>b.bridge),around=new Surroundings(1982),e=facing(b,30,14);
 around.update(e.x,e.s);e.speed=44;e.yaw+=1.35;   // at the canyon's wall
const kinds=[];let most=0,lowest=1;
 for(let i=0;i<60*6;i++){fly(around,e,{throttle:i<60?1:0},1/60);if(e.apart)most=Math.max(most,gathering(e));lowest=Math.min(lowest,e.health);kinds.push(...e.events.splice(0).map(v=>v.type));}
 assert.deepEqual(kinds.filter(k=>k!=='graze'),['break','gather']);assert.ok(most>.9);assert.equal(e.apart,null);assert.ok(lowest<.6&&lowest>.3,`${lowest}`);
 let blows=1;while(!e.lost){e.shield=0;strike(e,40,1);blows++;}
 assert.ok(blows>=2&&blows<=4);for(let i=0;i<60*8;i++)fly(around,e,{},1/60);
 assert.equal(e.health,1);assert.equal(e.lost,0);assert.equal(e.apart,null);assert.ok(e.events.some(v=>v.type==='again'));
});
test('a slow touch does no harm, and turbo speed head on is the end',()=>{
 const e=createCraft();strike(e,5,1);assert.equal(e.health,1);assert.equal(e.apart,null);e.shield=0;strike(e,HARM.fatal,1);assert.equal(e.health,0);assert.ok(e.lost>0);
});
test('the camera goes under bridges with the craft and over them with it, never through or jumping in',()=>{
 let checked=0,crossed=0;
 for(const c of bridged(1982).filter(high).slice(0,12)){
  const b=c.solids.find(b=>b.bridge);
  for(const [y,over] of [[Math.min(14,b.y0-9),false],[b.y1+9,true]])for(const speed of [40,95]){
   const around=new Surroundings(1982),e=facing(b,55,y),chase=new Chase(e.yaw);around.update(e.x,e.s,Infinity,400,800);
   // Straight on, whatever is beside: only the bridge matters here.
   let last=null;for(let t=0;t<130/speed;t+=1/60){e.x-=Math.sin(e.yaw)*speed/60;e.s+=Math.cos(e.yaw)*speed/60;const v=chase.update(around,e,1/60);
    const at=around.near(v.x,v.s,1).flatMap(p=>p.solids).filter(q=>q.bridge).filter(q=>{let sign=0;for(let i=0;i<4;i++){const p=q.points[i],r=q.points[(i+1)%4],k=Math.sign((r.x-p.x)*(v.s-p.s)-(r.s-p.s)*(v.x-p.x));if(k&&sign&&k!==sign)return false;sign||=k;}return true;});
    for(const q of at){crossed++;assert.ok(over?v.y>q.y1+1:v.y<q.y0-1,`${c.id} at ${speed}: ${v.y} at a bridge ${q.y0}–${q.y1}`);}if(last!==null)assert.ok(Math.abs(v.y-last)<1.2,`${c.id} jumps ${v.y-last}`);last=v.y;checked++;}
  }
 }
 assert.ok(checked>2000&&crossed>200,`${crossed}`);assert.ok(CAMERA.back>CAMERA.nearest);
});
test('passing beside or under something is noticed once, and on its side',()=>{
 const c=bridged(1982).find(high),b=c.solids.find(b=>b.bridge),around=new Surroundings(1982),e=facing(b,40,14);around.update(e.x,e.s,Infinity,400,800);let n=0;
 for(let i=0;i<60;i++){e.x-=Math.sin(e.yaw);e.s+=Math.cos(e.yaw);n+=passed(around,e).length;}assert.equal(n,1);
});
test('tanks: none by the start, always the same; they fire only at what they see, lead it, and are crushed from above',()=>{
 const all=bridged(1982);let count=0;for(const c of all){const t=tanksOf(c,1982);assert.deepEqual(t,tanksOf(c,1982));count+=t.length;}assert.ok(count>all.length*.3);
 const c=all.find(c=>high(c)&&tanksOf(c,1982).some(t=>t.y>0)),t=tanksOf(c,1982).find(t=>t.y>0),b=c.solids.find(b=>b.bridge&&Math.hypot(middle(b).x-t.x,middle(b).s-t.s)<25);
 const around=new Surroundings(1982),e=facing(b,75,b.y1+9),force=new TankForce(1982,seededRandom(1));around.update(e.x,e.s,Infinity,400,800);
 for(let i=0;i<60*8;i++)force.step(around,e,1/60);
 assert.ok(force.events.some(v=>v.type==='fire')&&e.health<1,'it shoots, and hits what keeps still');
 // Below the bridge, the tank on it sees nothing.
 const under=facing(b,1,9),blind=new TankForce(1982,seededRandom(1));blind.sync(around);for(const [id] of blind.tanks)if(!id.startsWith(c.id+'#')||blind.tanks.get(id).y===0)blind.tanks.delete(id);
 assert.notEqual(blocked(around,{x:t.x,s:t.s,y:t.y+TANKS.muzzle.height},{x:middle(b).x,s:middle(b).s,y:9}),null);
 const own=[...blind.tanks.values()].find(v=>v.id===t.id);assert.ok(own);
 Object.assign(under,{x:own.x,s:own.s,y:own.y+CRAFT.halfHeight+1,health:.5});blind.step(around,under,1/60);
 assert.ok(blind.crushed.has(own.id));assert.ok(under.health>.5);
 const w=createCraft();for(let i=0;i<40&&!w.lost;i++)wound(w,TANKS.harm,1);assert.ok(w.lost>0);
});
test('the stomp: legs fold, it drops onto the tank below and crushes it, waits, unfolds and rises to its lowest flight',()=>{
 const c=bridged(1982).find(c=>tanksOf(c,1982).some(t=>t.y===0&&!c.solids.some(b=>b.bridge&&Math.hypot(middle(b).x-t.x,middle(b).s-t.s)<40))),t=tanksOf(c,1982).find(t=>t.y===0);
 const around=new Surroundings(1982),e=Object.assign(createCraft({x:t.x,s:t.s,yaw:t.yaw}),{y:30,health:.5}),force=new TankForce(1982);around.update(e.x,e.s,Infinity,400,800);
 let most=0,lowest=99,last=e.y,jump=0;const events=[];
 for(let i=0;i<60*4;i++){fly(around,e,{stomp:i===0},1/60);if(!e.stomp)jump=Math.max(jump,e.y-last);last=e.y;force.step(around,e,1/60);most=Math.max(most,e.fold);lowest=Math.min(lowest,e.y);events.push(...e.events.splice(0).map(v=>v.type));}
 assert.equal(most,1);assert.ok(Math.abs(lowest-CRAFT.halfHeight)<.01,`${lowest}`);assert.equal(events.filter(v=>v==='stomp').length,1);assert.ok(force.crushed.has(t.id));
 assert.equal(e.fold,0);assert.ok(Math.abs(e.y-CRAFT.halfHeight-FLIGHT.floorGap)<.01);assert.ok(jump<.4,`${jump} m a step`);
});
test('the turbo draws on a reserve, as in Clu\'s game',()=>{
 const none={near:()=>[]},e=createCraft();let fastest=0;
 for(let i=0;i<60*12;i++){fly(none,e,{throttle:1,turbo:true},1/60);fastest=Math.max(fastest,e.speed);}
 assert.ok(fastest>FLIGHT.maxSpeed*2);assert.ok(e.speed<FLIGHT.maxSpeed*1.5,`${e.speed}: it runs out`);
});
test('a shell bursts on the face it meets: on the floor, a bridge\'s top and its side, facing where it came from',()=>{
 const c=bridged(1982).find(high),b=c.solids.find(b=>b.bridge),around=new Surroundings(1982),m=middle(b);around.update(m.x,m.s,Infinity,400,800);
 const down=met(around,{...m,y:b.y1+3},{...m,y:b.y1-.2});assert.deepEqual({...down.normal,z:0},{x:0,y:1,z:0});assert.ok(Math.abs(down.normal.z)<1e-9);
 const floor=met(around,{...m,y:1},{...m,y:-1});assert.equal(floor.t,.5);assert.equal(floor.normal.y,1);
 const e=facing(b,40,(b.y0+b.y1)/2),side=met(around,{x:e.x,s:e.s,y:e.y},{...m,y:e.y}),dx=m.x-e.x,dz=-(m.s-e.s);
 assert.ok(side.normal.y===0&&Math.abs(Math.hypot(side.normal.x,side.normal.z)-1)<1e-9&&side.normal.x*dx+side.normal.z*dz<0);
 assert.equal(blocked(around,{x:e.x,s:e.s,y:e.y},{...m,y:e.y}),side.t);
});
