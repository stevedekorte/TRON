// The MCP as the lines of the film's briefing (1:07:48 to 1:08:05), measured from its frames.
// Unit: 1/129 of the tower's radius at its face. +Y up, the waist at 0; the same above and below it.
export const MCP_LINES=Object.freeze({
 face:129,faceTop:77,                  // the 16 panels' distance from the axis; where the slope to the shoulder begins
 panels:16,
 shoulder:97,shoulderY:100,
 fin:Object.freeze([[97,100],[140,74],[140,36],[129,33]]),finThick:2.6,   // [radius, height]; half its thickness
 arch:Object.freeze({half:13,tip:33,foot:57}),
 core:90,coreTop:46,roof:45,roofTop:62,coreFoot:-118,   // the block inside, its hollow foot a cone up to the point
 point:-86,                            // where the two cones meet: the way in
 drum:33,drumFoot:-72,drumTop:2600,    // the beam, and its cone down to the point
 steps:Object.freeze([[82,100],[74,106],[64,110],[56,116],[46,120],[40,125]]),
 spokes:60,
 disc:2,discRings:5,
});
const TAU=Math.PI*2,M=MCP_LINES;
const at=(r,a,y)=>[r*Math.sin(a),y,r*Math.cos(a)];
/** Line lists, xyz per end: `tower`, `cone` (its foot), `beam` (gone once the disc is in) and `disc` (lying flat, round its own middle). */
export function briefingLines(){
 const tower=[],cone=[],beam=[],disc=[];
 const line=(to,a,b)=>to.push(...a,...b);
 const ring=(to,r,y,n=M.spokes)=>{for(let i=0;i<n;i++)line(to,at(r,i*TAU/n,y),at(r,(i+1)*TAU/n,y));};
 const spokes=(to,r0,y0,r1,y1,n=M.spokes,turn=0)=>{for(let i=0;i<n;i++)line(to,at(r0,(i+turn)*TAU/n,y0),at(r1,(i+turn)*TAU/n,y1));};
 // The beam and the two cones.
 ring(beam,M.drum,M.drumFoot);ring(beam,M.drum,M.drumTop);
 spokes(beam,M.drum,M.drumFoot,M.drum,M.drumTop);spokes(beam,M.drum,M.drumFoot,0,M.point);
 spokes(cone,0,M.point,M.core,M.coreFoot);ring(cone,M.core,M.coreFoot);ring(tower,M.core,M.coreFoot-3);
 // The block inside.
 spokes(tower,M.core,M.coreFoot-3,M.core,M.coreTop,M.spokes,.37);ring(tower,M.core,M.coreTop);
 spokes(tower,M.core,M.coreTop,M.roof,M.roofTop);ring(tower,M.roof,M.roofTop);
 // The steps on top.
 M.steps.forEach(([r,y],i)=>{ring(tower,r,y);const next=M.steps[i+1];if(next)spokes(tower,r,y,...next);});
 ring(tower,M.shoulder,0);ring(tower,M.shoulder,M.shoulderY);ring(tower,M.shoulder,-M.shoulderY);
 // A panel and the fin beside it, 16 times round. `on` puts a point on a flat panel: across, height.
 for(let i=0;i<M.panels;i++){
  const pitch=TAU/M.panels,a=(i+.5)*pitch,joint=i*pitch,half=M.face*Math.tan(pitch/2);
  const on=(x,y,r=M.face)=>[r*Math.sin(a)+x*Math.cos(a),y,r*Math.cos(a)-x*Math.sin(a)];
  const edge=(x,s)=>{const k=Math.abs(x)/M.arch.half;return k<1?M.arch.tip+(M.arch.foot-M.arch.tip)*k**(s>0?1.4:2.4):M.arch.foot;};
  line(tower,on(-half,0),on(half,0));line(tower,at(M.face/Math.cos(pitch/2),joint,0),at(M.shoulder,joint,0));
  for(const s of [1,-1]){
   for(let n=0;n<14;n++){const x0=-M.arch.half+n*M.arch.half/7,x1=x0+M.arch.half/7;line(tower,on(x0,s*edge(x0,s)),on(x1,s*edge(x1,s)));}
   for(const s2 of [1,-1])line(tower,on(s2*M.arch.half,s*M.arch.foot),on(s2*half,s*M.arch.foot));
   line(tower,on(-half,s*M.faceTop),on(half,s*M.faceTop));
   // A fin: its outline on both sides, and across its corners.
   const sin=Math.sin(joint),cos=Math.cos(joint),p=([r,y],t)=>[r*sin+t*cos,s*y,r*cos-t*sin];
   M.fin.forEach((c,n)=>{
    const next=M.fin[n+1];
    for(const t of [-M.finThick,M.finThick])if(next)line(tower,p(c,t),p(next,t));
    line(tower,p(c,-M.finThick),p(c,M.finThick));
   });
   // A bar between the shell and the block inside.
   for(const y of [80,76])line(tower,on(-half*.6,s*y,108),on(half*.6,s*y,108));
   for(const x of [-.6,.6])line(tower,on(half*x,s*80,108),on(half*x,s*76,108));
  }
  for(const x of [-half,-20,-16.5,-9,-5,5,9,16.5,20,half]){const end=s=>Math.abs(x)<M.arch.half?edge(x,s):M.faceTop;line(tower,on(x,-end(-1)),on(x,end(1)));}
  for(const t of [-.46,-.38,-.1,.1,.38,.46])line(tower,at(M.shoulder,a+t*pitch,-M.shoulderY),at(M.shoulder,a+t*pitch,M.shoulderY));
 }
 for(let i=1;i<=M.discRings;i++)for(const y of i===M.discRings?[-.1,.1]:[.1])ring(disc,M.disc*i/M.discRings,y,40);
 return {tower,cone,beam,disc};
}
