// Finds the dead ends of the central labyrinth and writes src/levels/labyrinth-dead-ends.js.
// The labyrinth's walls are traced polygons (src/levels/labyrinth-outlines.js), so this works
// on the floor rather than a cell grid:
//  1. Rasterize the walls at one blueprint pixel (2.4 m); keep floor at least CLEAR_M from any wall.
//  2. Thin that floor to a one-pixel centreline network (Zhang-Suen).
//  3. Prune branches shorter than SPUR_M: bumps from wall corners, not corridors.
//  4. A centreline end that does not run off the map is a candidate. It counts as a dead end
//     only if it is enclosed: of RAYS directions, at most OPEN_RAYS reach OPEN_M without a wall
//     (the corridor it came from). Ends in open plazas fail this.
//  5. Candidates closer than MERGE_M are merged, keeping the deepest.
// Each dead end gets its position (maze-local metres), the yaw facing out of it (back down the
// corridor) and its depth: centreline metres to the nearest junction.
// Usage: node scripts/find-labyrinth-dead-ends.mjs [preview.ppm]
import {writeFileSync} from 'node:fs';
import {SHAPES,BLUEPRINT_SIZE,METERS_PER_PIXEL} from '../src/levels/labyrinth-outlines.js';

const CLEAR_M=4,SPUR_M=12,RAYS=24,OPEN_M=60,OPEN_RAYS=4,MERGE_M=20,MIN_DEPTH_M=10;
const [W,H]=BLUEPRINT_SIZE,M=METERS_PER_PIXEL;
const wall=new Uint8Array(W*H);
const inPoly=(p,x,y)=>{let c=false;for(let i=0,j=p.length-1;i<p.length;j=i++){const [xi,yi]=p[i],[xj,yj]=p[j];if((yi>y)!==(yj>y)&&x<(xj-xi)*(y-yi)/(yj-yi)+xi)c=!c;}return c;};
for(const {outline,holes=[]} of SHAPES){
 const xs=outline.map(p=>p[0]),ys=outline.map(p=>p[1]);
 for(let y=Math.max(0,Math.floor(Math.min(...ys)));y<=Math.min(H-1,Math.ceil(Math.max(...ys)));y++)
  for(let x=Math.max(0,Math.floor(Math.min(...xs)));x<=Math.min(W-1,Math.ceil(Math.max(...xs)));x++)
   if(inPoly(outline,x+.5,y+.5)&&!holes.some(h=>inPoly(h,x+.5,y+.5)))wall[y*W+x]=1;
}
// Distance to the nearest wall in pixels (two-pass chamfer).
const D=new Float32Array(W*H).fill(1e9);for(let i=0;i<W*H;i++)if(wall[i])D[i]=0;
for(let y=0;y<H;y++)for(let x=0;x<W;x++){const i=y*W+x;let d=D[i];if(x>0)d=Math.min(d,D[i-1]+1);if(y>0){d=Math.min(d,D[i-W]+1);if(x>0)d=Math.min(d,D[i-W-1]+Math.SQRT2);if(x<W-1)d=Math.min(d,D[i-W+1]+Math.SQRT2);}D[i]=d;}
for(let y=H-1;y>=0;y--)for(let x=W-1;x>=0;x--){const i=y*W+x;let d=D[i];if(x<W-1)d=Math.min(d,D[i+1]+1);if(y<H-1){d=Math.min(d,D[i+W]+1);if(x<W-1)d=Math.min(d,D[i+W+1]+Math.SQRT2);if(x>0)d=Math.min(d,D[i+W-1]+Math.SQRT2);}D[i]=d;}
const S=new Uint8Array(W*H);for(let i=0;i<W*H;i++)S[i]=D[i]>CLEAR_M/M?1:0;
const N=(x,y)=>(x<0||y<0||x>=W||y>=H)?0:S[y*W+x];
for(let changed=true;changed;){changed=false;for(const step of [0,1]){const kill=[];
 for(let y=0;y<H;y++)for(let x=0;x<W;x++){if(!S[y*W+x])continue;
  const p=[N(x,y-1),N(x+1,y-1),N(x+1,y),N(x+1,y+1),N(x,y+1),N(x-1,y+1),N(x-1,y),N(x-1,y-1)];
  const B=p.reduce((s,v)=>s+v,0);if(B<2||B>6)continue;let A=0;for(let k=0;k<8;k++)if(!p[k]&&p[(k+1)%8])A++;if(A!==1)continue;
  if(step===0?(p[0]*p[2]*p[4]||p[2]*p[4]*p[6]):(p[0]*p[2]*p[6]||p[0]*p[4]*p[6]))continue;kill.push(y*W+x);}
 for(const i of kill)S[i]=0;if(kill.length)changed=true;}}
const nb=(x,y)=>{const r=[];for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++)if((dx||dy)&&N(x+dx,y+dy))r.push([x+dx,y+dy]);return r;};
for(let pass=0;pass<4;pass++)for(let y=0;y<H;y++)for(let x=0;x<W;x++){
 if(!S[y*W+x]||nb(x,y).length!==1)continue;
 const path=[[x,y]];let prev=null,cur=[x,y];
 while(path.length<=SPUR_M/M){const n=nb(...cur).filter(q=>!prev||q[0]!==prev[0]||q[1]!==prev[1]).filter(q=>!path.some(p=>p[0]===q[0]&&p[1]===q[1]));if(n.length!==1)break;prev=cur;cur=n[0];if(nb(...cur).length>2)break;path.push(cur);}
 if(path.length<=SPUR_M/M)for(const [px,py] of path)S[py*W+px]=0;
}
// Pixels until a wall along a ray (or the map edge, which counts as open).
function rayMeters(x,y,angle){
 const dx=Math.cos(angle),dy=Math.sin(angle);
 for(let t=0;t<OPEN_M/M;t+=.5){const px=Math.round(x+dx*t),py=Math.round(y+dy*t);if(px<0||py<0||px>=W||py>=H)return OPEN_M;if(wall[py*W+px])return t*M;}
 return OPEN_M;
}
const margin=8,candidates=[];
for(let y=margin;y<H-margin;y++)for(let x=margin;x<W-margin;x++){
 if(!S[y*W+x]||nb(x,y).length!==1)continue;
 const seen=new Set([y*W+x]),path=[[x,y]];let cur=[x,y],out=false;
 for(;;){const n=nb(...cur).filter(q=>!seen.has(q[1]*W+q[0]));if(n.length!==1)break;cur=n[0];seen.add(cur[1]*W+cur[0]);path.push(cur);if(cur[0]<margin||cur[1]<margin||cur[0]>=W-margin||cur[1]>=H-margin){out=true;break;}}
 if(out)continue;
 const depthM=(path.length-1)*M;if(depthM<MIN_DEPTH_M)continue;
 const open=Array.from({length:RAYS},(_,k)=>rayMeters(x,y,k/RAYS*Math.PI*2)).filter(d=>d>=OPEN_M).length;
 if(open>OPEN_RAYS)continue;
 // Facing out: from the end toward the centreline a few metres along the corridor.
 const ahead=path[Math.min(path.length-1,Math.round(8/M))];
 candidates.push({x,y,ax:ahead[0],ay:ahead[1],depthM});
}
candidates.sort((a,b)=>b.depthM-a.depthM);
const ends=[];
for(const c of candidates)if(!ends.some(e=>Math.hypot(e.x-c.x,e.y-c.y)*M<MERGE_M))ends.push(c);
// Maze-local metres (outline-maze.js pixelToWorld): x right, s up the blueprint. Yaw: forward is
// (-sin yaw, cos yaw) in (x, s), so a target direction (dx, ds) has yaw -atan2(dx, ds).
const local=(px,py)=>({x:(px-W/2)*M,s:(H/2-py)*M});
const data=ends.map(e=>{const p=local(e.x+.5,e.y+.5),a=local(e.ax+.5,e.ay+.5);
 return {x:+p.x.toFixed(1),s:+p.s.toFixed(1),yaw:+(-Math.atan2(a.x-p.x,a.s-p.s)).toFixed(3),depthMeters:Math.round(e.depthM)};})
 .sort((a,b)=>b.s-a.s||a.x-b.x);
writeFileSync(new URL('../src/levels/labyrinth-dead-ends.js',import.meta.url),
`// Generated by scripts/find-labyrinth-dead-ends.mjs from src/levels/labyrinth-outlines.js; do not edit.
// The central labyrinth's dead ends in maze-local metres (x, s). yaw faces out of the dead end,
// back down its corridor; depthMeters is the corridor length to the nearest junction.
export const LABYRINTH_DEAD_ENDS=Object.freeze([
${data.map(d=>` {x:${d.x},s:${d.s},yaw:${d.yaw},depthMeters:${d.depthMeters}},`).join('\n')}
].map(Object.freeze));
`);
console.log(`${candidates.length} enclosed candidates, ${data.length} dead ends after merging.`);
if(process.argv[2]){
 const img=Buffer.alloc(W*H*3);
 for(let i=0;i<W*H;i++)img.set(wall[i]?[40,60,80]:S[i]?[0,140,200]:[0,0,0],i*3);
 const dot=(cx,cy,r,c)=>{for(let dy=-r;dy<=r;dy++)for(let dx=-r;dx<=r;dx++)if(dx*dx+dy*dy<=r*r){const x=cx+dx,y=cy+dy;if(x>=0&&y>=0&&x<W&&y<H)img.set(c,(y*W+x)*3);}};
 for(const e of ends){dot(e.x,e.y,7,[255,200,0]);dot(e.ax,e.ay,3,[255,80,40]);}
 writeFileSync(process.argv[2],Buffer.concat([Buffer.from(`P6 ${W} ${H} 255\n`),img]));
}
