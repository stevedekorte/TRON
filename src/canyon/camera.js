// The endless canyon's camera: behind and above the craft, drawn in where a wall is in the
// way. At a bridge it takes the way the craft took, over or under, and keeps its distance.
export const CAMERA=Object.freeze({
 back:54,up:13,ceiling:43,ahead:40,turn:3.2,fov:58,
 wall:2.5,nearest:14,drawIn:12,letOut:3,             // off a wall, m; closest, m; how fast it moves in and back out, 1/s
 bridge:Object.freeze({ahead:55,behind:6,below:1.8,above:3,response:4}),   // when it begins to give way, and by how much, m; 1/s
});
export class Chase{
 constructor(yaw){this.reset(yaw);}
 reset(yaw){this.yaw=yaw;this.reach=CAMERA.back;this.up=CAMERA.up;this.ways=new WeakMap();}
 /** `at`: the craft {x, s, y, yaw}. Returns {x, s, y, bx, bs}: the camera, and the way back to it. */
 update(around,at,dt){
  const C=CAMERA,B=C.bridge,ease=rate=>1-Math.exp(-rate*dt);
  this.yaw+=Math.atan2(Math.sin(at.yaw-this.yaw),Math.cos(at.yaw-this.yaw))*ease(C.turn);
  const bx=Math.sin(this.yaw),bs=-Math.cos(this.yaw);let low=-Infinity,high=C.ceiling,reach=C.back,inside=null;
  for(const piece of around.near(at.x,at.s,C.back+B.ahead)){
   for(const b of piece.solids){
    if(!b.bridge)continue;
    // Where it lies along the line from the craft (0) back to the camera.
    const back=b.points.map(p=>(p.x-at.x)*bx+(p.s-at.s)*bs),side=b.points.map(p=>(p.x-at.x)*bs-(p.s-at.s)*bx),from=Math.min(...back),to=Math.max(...back);
    if(Math.min(...side)>0||Math.max(...side)<0||to<-B.ahead||from>C.back+B.behind){this.ways.delete(b);continue;}
    // Over or under is settled when the craft is past it.
    if(from<4||!this.ways.has(b))this.ways.set(b,at.y>(b.y0+b.y1)/2);
    const over=this.ways.get(b);if(over)low=Math.max(low,b.y1+B.above);else high=Math.min(high,b.y0-B.below);
    if(this.reach>from-2&&this.reach<to+2)inside={over,b};
   }
  }
  const wanted=Math.max(low,Math.min(high,at.y+C.up));
  this.up+=(wanted-at.y-this.up)*ease(B.response);
  let y=Math.min(C.ceiling,at.y+this.up);
  if(inside)y=inside.over?Math.max(y,inside.b.y1+1.2):Math.min(y,inside.b.y0-1.2);
  for(const piece of around.near(at.x,at.s,C.back+5))for(const f of piece.faces){
   if(f.bridge||y>f.y1+1||y<f.y0-1)continue;
   const dx=f.bx-f.ax,ds=f.bs-f.as,det=bx*ds-bs*dx;if(Math.abs(det)<1e-9)continue;
   const t=((f.ax-at.x)*ds-(f.as-at.s)*dx)/det,u=((f.ax-at.x)*bs-(f.as-at.s)*bx)/det;
   if(t>0&&u>=0&&u<=1)reach=Math.min(reach,Math.max(C.nearest,t-C.wall));
  }
  this.reach+=(reach-this.reach)*ease(reach<this.reach?C.drawIn:C.letOut);
  return {x:at.x+bx*this.reach,s:at.s+bs*this.reach,y,bx,bs};
 }
}
