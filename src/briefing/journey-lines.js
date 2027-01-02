// The line drawings of Alan-1's message before the MCP: the I/O tower, the maze, a canyon, the sea and
// its sailer. Line lists, xyz per end; the scene's axes (x, up, z = -s), meters except for the tower.
import {IO_TOWER,MAZE_TOWER,troughRadius,shellPoint as point,beamPoint} from '../levels/io-tower.js';
import {withNotches,WALL_HEIGHT,COURTYARD_CENTER,IO_TOWER_OFFSET,WRECK_SITES} from '../levels/labyrinth-maze.js';
import {canyon,facesOf} from '../canyon/generate.js';
import {CANYON_MOUTH,mouthPlan} from '../levels/canyon-mouth.js';
export const JOURNEY=Object.freeze({
 wreck:WRECK_SITES[0],                        // unless told where it lies in this game
 entry:Object.freeze({x:COURTYARD_CENTER.x,s:COURTYARD_CENTER.s-95}),      // where the way to it begins: before the tower, where Clu is
 way:Object.freeze({cell:12,clear:5,reach:1700}),   // looked for in steps that long, that far from walls, m
 canyon:Object.freeze({seed:7,dir:'E',posts:15}),      // m from one upright to the next
 beamTop:60,                                  // the tower's beam goes up that far, in the tower's unit
 sea:Object.freeze({beam:34,wide:1500,far:9000,every:125}),
});
const adder=()=>{const out=[];return {out,line:(a,b)=>out.push(...a,...b),chain(points,closed=false){points.forEach((p,i)=>{const q=points[i+1]??(closed?points[0]:null);if(q)out.push(...p,...q);});}};};
/** {tower, hides: its faces' triangles, beam}; unit: as in io-tower-model.js, drawn from the foot up. */
export function towerLines(){
 const {height:H,wall,fin,finFront,finLean,shelfDown,shelfEdge,beam:B}=IO_TOWER,{line,chain,out}=adder(),STEPS=28;
 const span=Array.from({length:STEPS*2+1},(_,n)=>n/STEPS-1),hides=[],face=(a,b,c,d)=>hides.push(...a,...b,...c,...a,...c,...d);
 // The shell: its foot, its front edges and its rim, inside and out.
 for(const y of [0,H]){
  for(const more of [0,wall])chain(span.map(k=>point(y,k,more)));
  for(const k of [-1,1])line(point(y,k,0),point(y,k,wall));
  if(!y)for(const k of [-1,1])for(const more of [0,wall])line(point(0,k,more),point(H,k,more));
 }
 for(let i=1;i<span.length;i++){const [a,b]=[span[i-1],span[i]];for(const more of [0,wall])face(point(0,a,more),point(0,b,more),point(H,b,more),point(H,a,more));face(point(H,a,0),point(H,b,0),point(H,b,wall),point(H,a,wall));}
 for(const k of [-1,1])face(point(0,k,0),point(0,k,wall),point(H,k,wall),point(H,k,0));
 // The fin and the shelf.
 const f=y=>finFront+finLean*(y-H),side=x=>[[x,0,0],[x,0,f(0)],[x,H,f(H)],[x,H,0]];
 for(const x of [-fin,fin]){chain(side(x));face(...side(x));}
 for(const y of [0,H])line([-fin,y,f(y)],[fin,y,f(y)]);
 face([-fin,0,f(0)],[fin,0,f(0)],[fin,H,f(H)],[-fin,H,f(H)]);face([-fin,H,0],[fin,H,0],[fin,H,f(H)],[-fin,H,f(H)]);
 const y=H-shelfDown,R=troughRadius(y),a=Math.acos(1-shelfEdge/R),shelf=Array.from({length:STEPS+1},(_,n)=>{const t=a*(2*n/STEPS-1);return [R*.985*Math.sin(t),y,R-R*.985*Math.cos(t)];});   // just off the wall
 chain(shelf,true);for(let i=1;i<STEPS;i++)hides.push(...shelf[0],...shelf[i],...shelf[i+1]);
 const at=beamPoint,beam=adder();for(const x of [-B.radius,0,B.radius]){const p=at(0),q=at(JOURNEY.beamTop);beam.line([x,p[1],p[2]],[x,q[1],q[2]]);}
 return {tower:out,hides,beam:beam.out,along:at};
}
const sharp=(a,b,c)=>{const u=Math.atan2(b.s-a.s,b.x-a.x),v=Math.atan2(c.s-b.s,c.x-b.x);return Math.abs(Math.atan2(Math.sin(v-u),Math.cos(v-u)))>.3;};
let story=null;
/** The maze as it is with the I/O tower in its middle. */
export const storyMaze=()=>story??=withNotches([],true);
/** The tower's lines and faces where it stands in the maze. */
export function towerInMaze(){
 const M=MAZE_TOWER.meters,C=COURTYARD_CENTER,put=list=>list.map((v,i)=>v*M+[C.x,0,-C.s-IO_TOWER_OFFSET][i%3]),t=towerLines();
 return {tower:put(t.tower),hides:put(t.hides),beam:[...put(beamPoint(0)),...put(beamPoint(12))]};
}
/** The maze's walls: their edges, nearest to the wreck last, and their outlines for what they hide. */
export function mazeLines(W=JOURNEY.wreck){
 const {line,out}=adder(),far=w=>Math.min(...w.points.map(p=>Math.hypot(p.x-W.x,p.s-W.s))),walls=storyMaze().WALLS.filter(w=>!w.hidden).sort((a,b)=>far(b)-far(a));
 for(const {points:p} of walls)p.forEach((b,i)=>{
  const a=p.at(i-1),c=p[(i+1)%p.length];
  for(const y of [0,WALL_HEIGHT])line([b.x,y,-b.s],[c.x,y,-c.s]);
  if(sharp(a,b,c))line([b.x,0,-b.s],[b.x,WALL_HEIGHT,-b.s]);
 });
 return {walls:out,outlines:walls.map(w=>w.points),height:WALL_HEIGHT};
}
/** The way through the maze from before the tower to the wreck: [{x, s}, …] along open floor, its corners rounded. */
export function wayToWreck(W=JOURNEY.wreck){
 const {freePosition,wallIntersection}=storyMaze(),{cell,clear}=JOURNEY.way,at=([i,j])=>({x:W.x+i*cell,s:W.s+j*cell}),key=(i,j)=>i*4096+j;
 // Outwards from the wreck, until it meets Clu; each place knows the next one on the way.
 const from=JOURNEY.entry,next=new Map([[key(0,0),null]]),queue=[[0,0]];let end=null;
 for(const q of queue){
  const p=at(q);if(Math.hypot(p.x-from.x,p.s-from.s)<=cell){end=q;break;}
  for(const [a,b] of [[1,0],[0,1],[-1,0],[0,-1]]){
   const n=[q[0]+a,q[1]+b],k=key(...n);if(next.has(k))continue;const o=at(n);
   if(Math.abs(o.x)>JOURNEY.way.reach||Math.abs(o.s)>JOURNEY.way.reach||!freePosition(o.x,o.s,clear))continue;
   next.set(k,q);queue.push(n);
  }
 }
 if(!end)return [from,W];
 const steps=[from];for(let q=end;q;q=next.get(key(...q)))steps.push(at(q));
 // Straight on as far as the walls let it.
 const way=[steps[0]];for(let i=0;i<steps.length-1;){let k=i+1;while(k+1<steps.length&&wallIntersection({...steps[i],y:2},{...steps[k+1],y:2},clear-1,true)===null)k++;way.push(steps[k]);i=k;}
 const near=(a,b)=>{const l=Math.hypot(b.x-a.x,b.s-a.s),k=Math.min(.5,cell*.5/l);return {x:a.x+(b.x-a.x)*k,s:a.s+(b.s-a.s)*k};};
 return [way[0],...way.slice(1,-1).flatMap((p,i)=>[near(p,way[i]),near(p,way[i+2])]),way.at(-1)];
}
/** The canyon outside the maze: its lines about its mouth, the blocks beside it, and where the mouth is in the maze's own places. */
export function mouthLines(){
 const {a,angle,blocks}=mouthPlan(),{walls}=canyonLines(CANYON_MOUTH),{line,out}=adder(),c=Math.cos(angle),n=Math.sin(angle);
 for(const {points:p,y1} of blocks)p.forEach((b,i)=>{const q=p[(i+1)%p.length];for(const y of [0,y1])line([b.x,y,-b.s],[q.x,y,-q.s]);line([b.x,0,-b.s],[b.x,y1,-b.s]);});
 const all=[...walls,...out],lines=[];for(let i=0;i<all.length;i+=3){const x=all[i]-a.x,s=-all[i+2]-a.s;lines.push(c*x-n*s,all[i+1],-(n*x+c*s));}
 return {lines,at:{x:Math.min(...storyMaze().WALLS.filter(w=>!w.hidden).map(w=>w.minX))-CANYON_MOUTH.fromMaze,s:CANYON_MOUTH.middle}};
}
/** A canyon of the RECOGNIZER game: its edges, its upright faces [{ax, as, bx, bs, y0, y1}] and the line down its middle. */
export function canyonLines({seed,dir}=JOURNEY.canyon){
 const {posts}=JOURNEY.canyon,piece=canyon(seed,0,0,dir),{line,out}=adder(),top=piece.height;
 const faces=facesOf(piece).map(f=>({...f,y0:Math.max(0,f.y0),y1:Math.min(top,f.y1)}));
 for(const f of faces){
  const n=Math.max(1,Math.round(Math.hypot(f.bx-f.ax,f.bs-f.as)/posts)),at=(k,y)=>[f.ax+(f.bx-f.ax)*k/n,y,-(f.as+(f.bs-f.as)*k/n)];
  for(let k=0;k<n;k++)for(const y of [f.y0,f.y1,...(k%3?[]:[f.y1*.62])])line(at(k,y),at(k+1,y));
  for(let k=0;k<=n;k++)line(at(k,f.y0),at(k,k%3===1?f.y1*.62:f.y1));
 }
 // Across its floor.
 const {left:l,right:r}=piece;
 for(let i=0;i<l.length-1;i++){const n=Math.max(1,Math.round(Math.hypot(l[i+1].x-l[i].x,l[i+1].s-l[i].s)/posts));for(let k=0;k<n;k++){const mix=p=>[p[i].x+(p[i+1].x-p[i].x)*k/n,0,-(p[i].s+(p[i+1].s-p[i].s)*k/n)];line(mix(l),mix(r));}}
 return {walls:out,faces,middle:piece.line.map(({x,s})=>({x,s}))};
}
/** The sea under the beam, flying towards -z. */
export function seaLines(){
 const {wide,far,every,beam}=JOURNEY.sea,{line,out}=adder(),b=adder();
 for(let x=-wide;x<=wide;x+=every)line([x,0,400],[x*3,0,-far]);
 for(let z=400,step=40;z>-far;z-=step,step*=1.09)line([-wide*3,0,z],[wide*3,0,z]);
 for(const [x,y] of [[-.45,0],[.45,0],[0,.45],[0,-.45]])b.line([x,beam+y,600],[x,beam+y,-far*4]);
 return {sea:out,beam:b.out};
}
/** The solar sailer, its measurements from the game's model: sails ahead (-z), cabin behind; the beam runs through 0. */
export function sailerLines(){
 const {line,chain,out}=adder(),T=21,inner=h=>1+16*Math.abs(h/T)**1.7;
 const sail=(side,x,h)=>[side*x,h,-21+10*(h/T)**2+6*((x-1)/16)**1.5];
 for(const side of [-1,1]){
  const edge=x=>Array.from({length:25},(_,i)=>{const h=-T+i*T/12;return sail(side,x(h),h);});
  chain(edge(inner));chain(edge(()=>17));
  for(const k of [.33,.66])chain(edge(h=>inner(h)+(17-inner(h))*k));
  for(let h=-T+3;h<T;h+=3)chain(Array.from({length:7},(_,i)=>sail(side,inner(h)+(17-inner(h))*i/6,h)));
  for(const h of [-13,13]){line(sail(side,13,h),[side*1.5,Math.sign(h)*1,21]);}
 }
 // The hub, the mast and the cabin.
 for(const [z,r] of [[-26,.6],[-24,2.4],[-20,2.4]])chain(Array.from({length:8},(_,i)=>[r*Math.cos(i*Math.PI/4),r*Math.sin(i*Math.PI/4),z]),true);
 for(let i=0;i<8;i++){const a=i*Math.PI/4,c=Math.cos(a),s=Math.sin(a);chain([[.6*c,.6*s,-26],[2.4*c,2.4*s,-24],[2.4*c,2.4*s,-20],[.5*c,.5*s,-16]]);}
 for(const [x,y] of [[-.5,-.5],[.5,-.5],[.5,.5],[-.5,.5]])line([x,y,-16],[x,y,20]);
 const box=(z,w,h)=>[[-w,-h,z],[w,-h,z],[w,h,z],[-w,h,z]],rings=[box(20,2.7,.8),box(22,2.7,1.7),box(28,1.6,1.6)];
 rings.forEach((r,i)=>{chain(r,true);const n=rings[i+1];if(n)r.forEach((p,k)=>line(p,n[k]));});
 return out;
}
const PEAKS=Object.freeze({
 beam:170,clear:34,                           // the beam's height; nothing nearer to it, m
 // The film's smooth ones (1:11:38), where the camera stands: [x, z, height, radius at the foot].
 smooth:[[215,190,470,125],[-205,215,205,150],[-225,400,345,105],[-345,300,520,200],[170,560,120,130],[-150,640,130,150],[330,420,300,170],[-235,10,350,165],[-420,80,430,190],[300,-40,330,150]],
 // Then the craggy ones (1:11:42): these, and two rows that make a canyon of them.
 crags:[[-250,-210,430,165],[-150,-400,270,110],[235,-250,540,170],[170,-520,330,120],[-330,-560,560,200]],
 rows:Object.freeze({from:-680,to:-1400,every:105,out:[120,185],height:[260,600],foot:[115,170]}),
 ground:Object.freeze({wide:420,from:760,to:-1400,cell:60,rough:16}),
});
export const BEAM_HEIGHT=PEAKS.beam;
const noise=(a,b,c=0)=>{const v=Math.sin(a*127.1+b*311.7+c*74.7)*43758.5453;return v-Math.floor(v);};
/** A peak's rings of points, from the foot up; the last is its top. */
function peak(x,z,height,radius,craggy){
 const sides=craggy?11:13,levels=craggy?7:9;
 return Array.from({length:levels+1},(_,l)=>{
  // The smooth ones are rounded at the top: their rings crowd together there.
  const u=craggy?l/levels:Math.sin(l/levels*Math.PI/2),round=craggy?.3:.42,taper=round*Math.sqrt(Math.max(0,1-u*u))+(1-round)*(1-u)**1.5;
  return Array.from({length:sides},(_,i)=>{
   const r=(k,w)=>(noise(x+l*w,z+i,k)-.5)*(craggy&&l&&l<levels?1:0),a=(i+(l%2&&craggy?.5:0)+r(1,1)*.5)/sides*Math.PI*2;
   const lobes=1+.13*Math.sin(3*a+x)+.08*Math.sin(5*a+z),far=radius*taper*lobes*(1+r(2,1)*.5),px=x+Math.cos(a)*far,y=height*u+r(3,1)*height/levels*.9;
   // Out of the beam's way.
   return [Math.sign(x)*Math.max(PEAKS.clear,px*Math.sign(x)),y,z+Math.sin(a)*far];
  });
 });
}
/** The mountains the sailer's beam goes through: {lines, hides: their faces' triangles}. */
export function peakLines(){
 const {line,out}=adder(),hides=[],P=PEAKS,lerp=([a,b],k)=>a+(b-a)*k;
 const add=([x,z,h,r],craggy)=>{
  const rings=peak(x,z,h,r,craggy);
  for(let l=1;l<rings.length;l++)rings[l].forEach((b,i)=>{
   const low=rings[l-1],ring=rings[l],n=ring.length,next=(i+1)%n,prev=(i+n-1)%n;
   line(low[i],b);
   if(!craggy){hides.push(...low[i],...low[next],...ring[next],...low[i],...ring[next],...b);return;}
   // Facets: each ring is turned half a side from the one below it.
   const other=l%2?next:prev;line(low[other],b);if(l<rings.length-1)line(b,ring[next]);
   hides.push(...low[i],...low[other],...b);if(l%2)hides.push(...low[next],...ring[next],...b);else hides.push(...low[i],...ring[next],...b);
  });
 };
 for(const p of P.smooth)add(p,false);for(const p of P.crags)add(p,true);
 const R=P.rows;for(let z=R.from,n=0;z>R.to;z-=R.every,n++)for(const side of [-1,1]){const c=k=>noise(n,side,k);add([side*lerp(R.out,c(1)),z+(side>0?R.every/2:0),lerp(R.height,c(2)),lerp(R.foot,c(3))],true);}
 // The ground: level lines among the smooth peaks, triangles among the others.
 const G=P.ground,nx=Math.round(2*G.wide/G.cell),nz=Math.round((G.from-G.to)/G.cell),rough=j=>G.from-j*G.cell<-120;
 const at=(i,j)=>{const k=rough(j)?1:.3,on=i&&j&&i<nx&&j<nz?1:0;return [-G.wide+(i+(noise(i,j,4)-.5)*.7*on*(k===1))*G.cell,noise(i,j,5)*G.rough*k,G.from-(j+(noise(i,j,6)-.5)*.7*on*(k===1))*G.cell];};
 for(let j=0;j<nz;j++)for(let i=0;i<nx;i++){const a=at(i,j),b=at(i+1,j),c=at(i+1,j+1),d=at(i,j+1);line(a,b);if(rough(j)){line(a,d);line(a,c);}hides.push(...a,...b,...c,...a,...c,...d);}
 return {lines:out,hides};
}
