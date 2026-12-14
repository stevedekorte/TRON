// Segment and normal queries against a height function (raised or sunken ground:
// src/levels/canyon-escape.js). Points are {x, s, y} in the function's own frame.

/**
 * Where the segment a→b first goes below the ground, as a fraction t, or null.
 * `lift` raises the ends to at least that far above the ground first (sight lines
 * between things standing on it). Samples every `step` metres.
 */
export function terrainHit(heightAt,a,b,{maxHeight=0,lift=null,step=1.5}={}){
 if(Math.min(a.y,b.y)>maxHeight+.5)return null;
 let ya=a.y,yb=b.y;
 if(lift!=null){ya=Math.max(ya,heightAt(a.x,a.s)+lift);yb=Math.max(yb,heightAt(b.x,b.s)+lift);}
 const dx=b.x-a.x,ds=b.s-a.s,n=Math.max(1,Math.ceil(Math.hypot(dx,ds)/step));
 const clearance=t=>ya+(yb-ya)*t-heightAt(a.x+dx*t,a.s+ds*t);
 let previousT=0,previous=clearance(0);
 if(previous<0)return 0;
 for(let i=1;i<=n;i++){
  const t=i/n,c=clearance(t);
  if(c<0)return previousT+(t-previousT)*previous/(previous-c);
  previousT=t;previous=c;
 }
 return null;
}

/** The ground's upward normal ({x, y, s}) from the height function's slope. */
export function terrainNormal(heightAt,x,s,d=.3){
 const gx=(heightAt(x+d,s)-heightAt(x-d,s))/(2*d),gs=(heightAt(x,s+d)-heightAt(x,s-d))/(2*d);
 // Steps (cliff edges) read as level ground: their faces are drawn, not sloped.
 if(Math.abs(gx)>5||Math.abs(gs)>5)return {x:0,y:1,s:0};
 const length=Math.hypot(gx,1,gs);
 return {x:-gx/length,y:1/length,s:-gs/length};
}
