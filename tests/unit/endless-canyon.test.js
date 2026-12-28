import test from 'node:test';
import assert from 'node:assert/strict';
import {Quaternion,Vector3} from 'three';
import {OPENING,poseOpening,risen} from '../../src/canyon/opening.js';
import {CANYON,CRAFT,CANYON_KINDS,chamber,canyon,canyonsAt,linksFrom,facesOf,piecesNear} from '../../src/canyon/generate.js';
import {Surroundings,Pilot,createCraft,fly,startOf,FLIGHT} from '../../src/canyon/flight.js';
import {seededRandom} from '../../src/game/random.js';
const cross=(f,g)=>{
 const o=(ax,as,bx,bs,x,s)=>(bx-ax)*(s-as)-(bs-as)*(x-ax),e=1e-6;
 const a=o(f.ax,f.as,f.bx,f.bs,g.ax,g.as),b=o(f.ax,f.as,f.bx,f.bs,g.bx,g.bs),c=o(g.ax,g.as,g.bx,g.bs,f.ax,f.as),d=o(g.ax,g.as,g.bx,g.bs,f.bx,f.bs);
 return a*b<-e&&c*d<-e;
};
const piecesOf=(seed,n)=>{const out=[];for(let i=-n;i<=n;i++)for(let j=-n;j<=n;j++){out.push(chamber(seed,i,j));for(const [dir,yes] of Object.entries(linksFrom(seed,i,j)))if(yes)out.push(canyon(seed,i,j,dir));}return out;};
test('a place is always the same, whatever was made before it, and other seeds differ',()=>{
 const a=canyon(7,3,-2,linksFrom(7,3,-2).E?'E':'N');piecesOf(7,2);
 assert.deepEqual(canyon(7,3,-2,a.dir),a);assert.notDeepEqual(chamber(8,3,-2),chamber(7,3,-2));
 assert.ok(piecesNear(7,1e7,-1e7,1500).length>2,'ten thousand km out');
});
test('no two walls cross: canyons never run into one another, over 6,000 pieces',()=>{
 let n=0;const kinds=new Set();
 for(const seed of [1,2,3,4,5,6,7,8,9,10,11,12]){
  const pieces=piecesOf(seed,7).map(p=>({p,faces:facesOf({...p,solids:[]}).filter(f=>f.y1>100)}));n+=pieces.length;
  for(const {p} of pieces)if(p.line){const a=p.line[0],b=p.line.at(-1);assert.ok(Math.hypot(b.x-a.x,b.s-a.s)>230,`seed ${seed}: ${p.id} is too short`);}
  const cells=new Map();
  pieces.forEach(({p,faces},id)=>{if(p.kind)kinds.add(p.kind);for(const f of faces){
   for(let x=Math.floor(Math.min(f.ax,f.bx)/200);x<=Math.floor(Math.max(f.ax,f.bx)/200);x++)for(let s=Math.floor(Math.min(f.as,f.bs)/200);s<=Math.floor(Math.max(f.as,f.bs)/200);s++){const k=x+','+s;if(!cells.has(k))cells.set(k,[]);cells.get(k).push({f,id});}}});
  for(const list of cells.values())for(let a=0;a<list.length;a++)for(let b=a+1;b<list.length;b++)if(list[a].f!==list[b].f)
   assert.ok(!cross(list[a].f,list[b].f),`seed ${seed}: ${pieces[list[a].id].p.id} and ${pieces[list[b].id].p.id}`);
 }
 assert.ok(n>6000,`${n}`);for(const k of CANYON_KINDS)assert.ok(kinds.has(k),k);
});
test('chambers are never cut off, fork often and sometimes end; meeting canyons differ',()=>{
 const count=[0,0,0,0,0];let same=0,all=0;
 for(let i=-20;i<20;i++)for(let j=-20;j<20;j++){const m=canyonsAt(9,i,j);count[m.length]++;
  if(i%5&&j%5&&(i+4)%5&&(j+4)%5){const k=m.map(v=>canyon(9,v.i,v.j,v.dir).kind);all++;if(new Set(k).size<k.length)same++;}}
 assert.equal(count[0],0);assert.ok(count[1]>20&&count[3]+count[4]>600,count.join());assert.equal(same,0,`of ${all}`);
});
test('an automatic pilot flies hundreds of canyons without a crash, never leaving them',()=>{
 let canyons=0,hits=0;const kinds=new Set();
 for(const seed of [1982,11,12,13]){
  const around=new Surroundings(seed),e=createCraft(startOf(seed)),pilot=new Pilot(seed,seededRandom(seed));
  let checked=0,still=0;
  while(pilot.passed<=50){
   if(checked++%60===0)around.update(e.x,e.s,Infinity,300,600);
   const x=e.x,s=e.s;fly(around,e,pilot.steer(e),1/30);still=Math.hypot(e.x-x,e.s-s)<.05?still+1:0;
   assert.ok(still<300,`seed ${seed}: stuck in ${pilot.came}, bound for ${pilot.at}`);
   assert.ok(around.near(e.x,e.s,1).length,`seed ${seed}: out of the canyon near ${pilot.came}`);
   assert.ok(e.y>=CRAFT.halfHeight&&e.y<=FLIGHT.ceiling+.01);
  }
  for(const id of pilot.seen){const [dir,ij]=id.split(':');kinds.add(canyon(seed,...ij.split(',').map(Number),dir).kind);}
  canyons+=pilot.passed;hits+=e.hits;
 }
 assert.ok(canyons>=200);assert.equal(kinds.size,CANYON_KINDS.length);assert.equal(hits,0,`${hits} crashes in ${canyons} canyons`);
});
test('walls stop a craft flown straight at them at full speed, and bridges one that climbs',()=>{
 const seed=1982,around=new Surroundings(seed),e=createCraft(startOf(seed));e.yaw+=.9;around.update(e.x,e.s);
 for(let i=0;i<60*40;i++)fly(around,e,{throttle:1,turbo:true,steer:i%400<60?1:0},1/60);
 assert.ok(e.hits>0);const c=chamber(seed,0,0);assert.ok(Number.isFinite(e.x)&&Math.hypot(e.x-c.x,e.s-c.s)<4000);
 let bridge=null,piece=null;for(let i=0;!bridge;i++)for(const [dir,yes] of Object.entries(linksFrom(seed,i,0)))if(yes&&!bridge){piece=canyon(seed,i,0,dir);bridge=piece.solids.find(b=>b.bridge);}
 const under=createCraft({x:(bridge.points[0].x+bridge.points[2].x)/2,s:(bridge.points[0].s+bridge.points[2].s)/2,yaw:Math.atan2(-(piece.line[1].x-piece.line[0].x),piece.line[1].s-piece.line[0].s)});under.y=9;
 around.update(under.x,under.s);for(let i=0;i<300;i++)fly(around,under,{lift:1},1/60);
 assert.ok(under.y<=bridge.y0-CRAFT.halfHeight+.01);
});

test('J and L strafe: level when standing still, leaning the way it goes at speed, and it stops with the key',()=>{
 const around={near:()=>[]},flown=(input,more)=>{const e=Object.assign(createCraft(),more);for(let i=0;i<120;i++)fly(around,e,input,1/60);return e;};
 const right=flown({strafe:1}),left=flown({strafe:-1}),fast=flown({strafe:1,throttle:1},{speed:45}),slow=flown({strafe:1},{speed:10}),turning=flown({steer:1,throttle:1},{speed:45});
 assert.ok(right.x>20&&Math.abs(right.s)<1e-9&&Math.abs(left.x+right.x)<1e-9);assert.equal(right.yaw,0);assert.equal(Math.abs(right.roll),0);
 assert.ok(fast.x>20&&fast.s>80&&fast.yaw===0);assert.ok(fast.roll<-.15&&fast.roll>turning.roll,'a little, to the right');assert.ok(slow.roll<0&&slow.roll>-.06);
 for(let i=0;i<180;i++)fly(around,right,{},1/60);assert.equal(right.slide,0);
});
test('strafing into a wall stops it or lets it slip along slowly, and leaning on the wall does no more harm',()=>{
 const seed=1982,around=new Surroundings(seed),e=createCraft(startOf(seed));around.update(e.x,e.s);
 for(let i=0;i<60*25;i++)fly(around,e,{strafe:1},1/60);
 const {hits,health,x,s}=e;assert.ok(health>0);assert.ok(hits<=1,`${hits}`);
 for(let i=0;i<60*10;i++)fly(around,e,{strafe:1},1/60);
 assert.equal(e.hits,hits);assert.equal(e.health,health);assert.ok(Math.hypot(e.x-x,e.s-s)<20,`${Math.hypot(e.x-x,e.s-s)}`);
});

test('the opening: the pieces lie in the heap, rise in turn from the top down, and end whole',()=>{
 const parts=Array.from({length:15},(_,index)=>({index,centre:new Vector3((index%3-1)*8,8-index,0),part:{position:new Vector3(),quaternion:new Quaternion()}}));
 assert.equal(poseOpening({parts},0,7),0);for(const {part} of parts)assert.ok(part.position.y<4&&Math.hypot(part.position.x,part.position.z)<25);
 let last=0;for(let t=0;t<OPENING.seconds;t+=.05){const n=poseOpening({parts},t,7);assert.ok(n>=last);last=n;}
 assert.equal(last,15);for(const {part,centre} of parts)assert.ok(part.position.distanceTo(centre)<1e-9&&Math.abs(part.quaternion.w)>1-1e-9);
 assert.equal(risen(OPENING.seconds).y,OPENING.height);assert.equal(risen(OPENING.seconds).turn,0);
});
