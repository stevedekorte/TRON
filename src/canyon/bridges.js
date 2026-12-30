// What a Recognizer does to a bridge it flies into, as Flynn's does in the film: a bridge is
// thin, and the legs slice it. What was between them falls, with a tank that stands on it; the
// ends stay on their ledges. Met with the body it is smashed over the craft's whole width.
// Only plans in x, s here; what falls is rubble.js, what it costs the craft flight.js. No rendering.
import {CRAFT} from './generate.js';

export const SLICE=Object.freeze({
 speed:14,into:.5,                          // m/s and how squarely (1: head on) a bridge must be met; else it stops the craft
 legs:Object.freeze({inner:4.3,outer:8.9}), // across, from the craft's middle, m: what each leg takes out
 body:.8,                                   // the body's underside, over the craft's middle, m: higher than this a bridge meets the body
 legHarm:.06,legKeep:.88,                   // of its health; of its speed that is left
 bodyBlow:.6,bodyKeep:.6,                   // a blow as from a wall at this part of its speed
 chunk:3.4,least:.8,                        // m; m²: smaller bits are forgotten
});
/** The part of a convex outline where a*x + b*s <= c. */
function clip(points,a,b,c){
 const out=[],over=p=>a*p.x+b*p.s-c;
 points.forEach((p,i)=>{const q=points[(i+1)%points.length],u=over(p),v=over(q);if(u<=0)out.push(p);if(u<0&&v>0||u>0&&v<0){const t=u/(u-v);out.push({x:p.x+(q.x-p.x)*t,s:p.s+(q.s-p.s)*t});}});
 return out;
}
export const areaOf=points=>Math.abs(points.reduce((sum,p,i)=>{const q=points[(i+1)%points.length],o=points[0];return sum+(p.x-o.x)*(q.s-o.s)-(q.x-o.x)*(p.s-o.s);},0))/2;
export const middleOf=points=>({x:points.reduce((n,p)=>n+p.x,0)/points.length,s:points.reduce((n,p)=>n+p.s,0)/points.length});
export function inside(points,x,s){
 let sign=0;
 for(let i=0;i<points.length;i++){const a=points[i],b=points[(i+1)%points.length],k=Math.sign((b.x-a.x)*(s-a.s)-(b.s-a.s)*(x-a.x));if(k&&sign&&k!==sign)return false;sign||=k;}
 return true;
}
/** Which of a bridge's ends on the ledges an outline still has: [[p, q], …]. */
const holds=(points,ends)=>ends.filter(([p,q])=>{
 const dx=q.x-p.x,ds=q.s-p.s,l=Math.hypot(dx,ds)||1,on=points.filter(v=>Math.abs((v.x-p.x)*ds-(v.s-p.s)*dx)/l<.05).map(v=>((v.x-p.x)*dx+(v.s-p.s)*ds)/l);
 return on.length>1&&Math.max(...on)-Math.min(...on)>1.5;
});
/** Whether the craft meets this bridge with its body, not only with its legs. */
export const meetsBody=(e,b)=>b.y1>e.y+SLICE.body;
/**
 * How the craft, as it flies, cuts a bridge:
 * {bridge, stubs: solids that stay, fallen: [{points, y0, y1, whole, delay}], body, centre, from, to}.
 * `delay`: s until the craft has got there; `from`, `to`: how far on the cut begins and ends, m.
 */
export function planCut(b,e){
 const L=SLICE.legs,body=meetsBody(e,b),fx=-Math.sin(e.yaw),fs=Math.cos(e.yaw),rx=fs,rs=-fx,here=rx*e.x+rs*e.s,on=fx*e.x+fs*e.s,ends=b.ends??[[b.points[0],b.points[1]],[b.points[2],b.points[3]]];
 const strip=(points,from,to)=>clip(clip(points,rx,rs,here+to),-rx,-rs,-(here+from)),ahead=points=>points.map(p=>fx*p.x+fs*p.s-on);
 const broken=body?[[-L.outer,L.outer]]:[[-L.outer,-L.inner],[L.inner,L.outer]],sections=[[-1e3,-L.outer],...body?[]:[[-L.inner,L.inner]],[L.outer,1e3]];
 const cut=strip(b.points,-L.outer,L.outer),from=Math.min(...ahead(cut)),to=Math.max(...ahead(cut)),speed=Math.max(SLICE.speed,e.speed),stubs=[],fallen=[];
 for(const [p,q] of sections){
  const points=strip(b.points,p,q);if(points.length<3||areaOf(points)<SLICE.least)continue;
  const held=holds(points,ends);
  if(held.length)stubs.push({points,y0:b.y0,y1:b.y1,bridge:true,ends:held});
  else fallen.push({points,y0:b.y0,y1:b.y1,whole:true,delay:(to-from)*.8/speed});
 }
 for(const [p,q] of broken){
  const wide=Math.max(1,Math.round((q-p)/SLICE.chunk)),long=Math.max(1,Math.round((to-from)/SLICE.chunk));
  for(let i=0;i<wide;i++)for(let k=0;k<long;k++){
   const start=from+(to-from)*k/long,end=from+(to-from)*(k+1)/long;
   const points=clip(clip(strip(b.points,p+(q-p)*i/wide,p+(q-p)*(i+1)/wide),fx,fs,on+end),-fx,-fs,-(on+start));
   if(points.length>2&&areaOf(points)>=SLICE.least)fallen.push({points,y0:b.y0,y1:b.y1,whole:false,delay:(start-from)/speed});
  }
 }
 return {bridge:b,stubs,fallen,body,centre:middleOf(cut),from,to,way:{x:fx,s:fs},speed:e.speed};
}
