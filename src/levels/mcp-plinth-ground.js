// The ground of the MCP tower's plinth, which tanks can drive on (Clu's game).
// Shapes from Astra's interior build (assets/source/models/mcp-tower/interior/
// build_interior.py), in the tower's frame: metres, +Y up, the tower axis at the
// origin, the gate towards +z.
//
// - The stepped disc rises from 0.24 m at its rim (70 m) to 7.29 m at the drum
//   (25.5 m), about 9° on average.
// - Two ramps flank the approach lane to the gate. Each rises from 0.24 m at the
//   rim to 11.82 m (the ridge) at 36.7 m, about 19°, between the lane's cheek
//   wall and the disc.
// - The approach lane, the gate and the chamber under the tower are at y = 0.
//
// Walls replace the old solid plinth: a ring round the chamber (it stands for
// the drum and the chamber's wall), the solid shoulders between each ramp's top
// and the drum, and kerbs along the ramps' sides wherever they stand more than
// about 1 m above the ground beside them, so tanks can't drive off them.
//
// The shapes are the model's, in its own metres; the tower stands in the game at
// MCP_TOWER_SCALE times that (so the chamber is 55 m in radius, as in the film, where
// programs are bound along its wall). Everything exported here is at the game's size.
export const MCP_TOWER_SCALE=2;
const K=MCP_TOWER_SCALE,STEP=2*Math.PI/32;
const ROOM=27.32*K,DRUM=25.5*K,RIDGE=11.82*K,RAMP_TOP=36.7*K,RIM=70*K,RIM_HEIGHT=.24*K,RIM_BEVEL=.6*K;
const PROFILE=[[25.5,7.29],[35.3,5.916],[36.7,5.53],[46.2,4.136],[47.6,3.74],[57.2,2.282],[58.6,1.88],[70,.24]].map(([r,h])=>[r*K,h*K]);
const radial=(i,r)=>[r*Math.sin(i*STEP),r*Math.cos(i*STEP)];
const GATE=[12.6*K,34.5*K],FOOT=radial(1.5,RIM);
export const MCP_PLINTH=Object.freeze({
 radius:RIM+RIM_BEVEL,room:ROOM,drum:DRUM,ridge:RIDGE,rampTop:RAMP_TOP,rim:RIM,
 ringWall:28.5*K,                // the ring wall's outer face (tanks on the disc stop here)
 kerb:{thickness:.5,cheekEnd:.95,sideEnd:.84,segments:10,clearance:.3,minHeight:2.5},
 maxHeight:RIDGE,
});
// The chamber (src/rendering/mcp-chamber.js draws it): bays of wall panels with a buttress
// fin between each two, at these bearings (about +Y from +z). The fins are solid.
const BAYS=22,GATE_ANGLE=Math.asin(GATE[0]/ROOM);
export const MCP_CHAMBER=Object.freeze({
 radius:ROOM-.1,bays:BAYS,gateHalfAngle:GATE_ANGLE,finDepth:7,finWidth:1.9,finHeight:15,
 fins:Object.freeze(Array.from({length:BAYS},(_,i)=>i*2*Math.PI/BAYS).filter(t=>Math.abs(Math.atan2(Math.sin(t),Math.cos(t)))>GATE_ANGLE+.05)),
});
const rampFraction=r=>(r-RAMP_TOP)/(RIM-RAMP_TOP);
const rampHeight=f=>RIDGE+(RIM_HEIGHT-RIDGE)*f;
// The ramp's outer edge, from the ridge (3 steps off the gate axis) to the rim (2 steps).
const side=f=>radial(3-f,RAMP_TOP+(RIM-RAMP_TOP)*f);
const cheek=f=>[GATE[0]+(FOOT[0]-GATE[0])*f,GATE[1]+(FOOT[1]-GATE[1])*f];

/** The disc's height at a radius (its profile, flat inside the drum). */
export function discHeight(r){
 if(r<=PROFILE[0][0])return PROFILE[0][1];
 for(let i=1;i<PROFILE.length;i++){
  const [r1,h1]=PROFILE[i];
  if(r<=r1){const [r0,h0]=PROFILE[i-1];return h0+(h1-h0)*(r-r0)/(r1-r0);}
 }
 return RIM_HEIGHT;
}

// The ramp section through a point: sections run straight across the ramp from
// the cheek to the outer edge, each at one height. Bisection on the fraction f.
function rampSection(x,z){
 let lo=0,hi=1;
 const across=f=>{const c=cheek(f),s=side(f);return (s[0]-c[0])*(z-c[1])-(s[1]-c[1])*(x-c[0]);};
 const sign=Math.sign(across(0));
 for(let i=0;i<20;i++){const mid=(lo+hi)/2;if(Math.sign(across(mid))===sign)lo=mid;else hi=mid;}
 return (lo+hi)/2;
}

/** Ground height at a point in the tower frame. */
export function plinthHeight(x,z){
 const ax=Math.abs(x),r=Math.hypot(ax,z);
 if(r>=RIM+RIM_BEVEL)return 0;
 if(r>RIM)return RIM_HEIGHT*(1-(r-RIM)/RIM_BEVEL);
 if(r<ROOM)return 0;                       // the chamber (and the gate's passage)
 const u=Math.atan2(ax,z)/STEP;
 if(u>=3)return discHeight(r);
 // The gate's sector: the lane, then the ramps, then the disc's edge.
 const cheekX=z<=GATE[1]?GATE[0]:GATE[0]+(z-GATE[1])*(FOOT[0]-GATE[0])/(FOOT[1]-GATE[1]);
 if(ax<=cheekX)return 0;
 if(r<RAMP_TOP)return RIDGE;              // the shoulder above the gate (solid)
 if(u>=3-rampFraction(r))return discHeight(r);
 return rampHeight(rampSection(ax,z));
}

/** The walls that replace the solid plinth: [{outline:[[x, z]...], height}], in the tower frame. */
export function plinthWalls(){
 const walls=[],K=MCP_PLINTH.kerb;
 for(let i=3;i<29;i++)walls.push({outline:[radial(i,ROOM),radial(i+1,ROOM),radial(i+1,MCP_PLINTH.ringWall),radial(i,MCP_PLINTH.ringWall)]});
 const mirror=outline=>outline.map(([x,z])=>[-x,z]).reverse();
 const shoulder=[radial(3,ROOM),GATE,side(0)];
 walls.push({outline:shoulder},{outline:mirror(shoulder)});
 // A kerb: a thin wall along a polyline, thickened away from the ramp.
 const kerb=(path,end,outward)=>{
  for(let k=0;k<K.segments;k++){
   const f0=end*k/K.segments,f1=end*(k+1)/K.segments,a=path(f0),b=path(f1);
   const dx=b[0]-a[0],dz=b[1]-a[1],length=Math.hypot(dx,dz);
   let nx=dz/length,nz=-dx/length;
   if(nx*outward[0]+nz*outward[1]<0){nx=-nx;nz=-nz;}
   const t=K.thickness,height=Math.max(K.minHeight,rampHeight(f0)+K.clearance);
   const outline=[a,b,[b[0]+nx*t,b[1]+nz*t],[a[0]+nx*t,a[1]+nz*t]];
   walls.push({outline,height},{outline:mirror(outline),height});
  }
 };
 for(const theta of MCP_CHAMBER.fins){
  const n=Math.sin(theta),c=Math.cos(theta),h=MCP_CHAMBER.finWidth/2,at=(r,side)=>[n*r+c*side,c*r-n*side];
  const inner=ROOM-MCP_CHAMBER.finDepth;
  walls.push({outline:[at(inner,-h),at(inner,h),at(ROOM,h),at(ROOM,-h)],height:MCP_CHAMBER.finHeight});
 }
 kerb(cheek,K.cheekEnd,[-1,0]);           // towards the lane
 kerb(side,K.sideEnd,[1,-.4]);            // towards the disc
 return walls;
}

/**
 * Where a segment a→b ({x, z, y}, tower frame) first goes below the ground, as a
 * fraction t, or null. `lift` raises the ends to at least that far above the
 * ground first (for sight lines between things standing on it).
 */
export function plinthGroundHit(a,b,{lift=null,step=1.5}={}){
 if(Math.min(a.y,b.y)>MCP_PLINTH.maxHeight+.5)return null;
 // Clip to the plinth's circle.
 const dx=b.x-a.x,dz=b.z-a.z,A=dx*dx+dz*dz,B=2*(a.x*dx+a.z*dz),C=a.x*a.x+a.z*a.z-MCP_PLINTH.radius**2;
 let t0=0,t1=1;
 if(A<1e-12){if(C>0)return null;}
 else{
  const disc=B*B-4*A*C;if(disc<=0)return null;
  const root=Math.sqrt(disc);t0=Math.max(0,(-B-root)/(2*A));t1=Math.min(1,(-B+root)/(2*A));
  if(t0>t1)return null;
 }
 let ya=a.y,yb=b.y;
 if(lift!=null){ya=Math.max(ya,plinthHeight(a.x,a.z)+lift);yb=Math.max(yb,plinthHeight(b.x,b.z)+lift);}
 const clearance=t=>ya+(yb-ya)*t-plinthHeight(a.x+dx*t,a.z+dz*t);
 const n=Math.max(1,Math.ceil(Math.sqrt(A)*(t1-t0)/step));
 let previousT=t0,previous=clearance(t0);
 if(previous<0)return t0;
 for(let i=1;i<=n;i++){
  const t=t0+(t1-t0)*i/n,c=clearance(t);
  if(c<0)return previousT+(t-previousT)*previous/(previous-c);
  previousT=t;previous=c;
 }
 return null;
}

/** The ground's upward normal at a point in the tower frame ({x, y, z}). */
export function plinthNormal(x,z,d=.3){
 const gx=(plinthHeight(x+d,z)-plinthHeight(x-d,z))/(2*d),gz=(plinthHeight(x,z+d)-plinthHeight(x,z-d))/(2*d);
 const length=Math.hypot(gx,1,gz);
 return {x:-gx/length,y:1/length,z:-gz/length};
}
