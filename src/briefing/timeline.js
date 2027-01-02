// Where things are at each moment of the briefing, read off the film's frames (times: seconds after
// its first one, 1:07:48.35). The film's cutaway to Tron, 2.05 s, is left out.
export const BRIEFING=Object.freeze({seconds:14.9,inSeconds:10.4,lostSeconds:14.2,focal:2.6});   // the disc at the point; the beam goes out; lens: half the picture's width at 1/2.6
const CUTAWAY=Object.freeze({from:6,seconds:2.05});
const START=4068.35;
const film=rows=>rows.map(([t,...v])=>{const s=t-START;return [s>CUTAWAY.from?s-CUTAWAY.seconds:s,...v];});
// How much of half the picture's width the tower's radius takes.
const SIZE=film([[4068.35,.006],[4068.72,.013],[4069.55,.03],[4070.05,.038],[4070.38,.055],[4070.72,.083],[4070.97,.13],[4071.13,.177],[4071.3,.258],[4072.3,.4],[4073.9,.585],[4076.5,.72],[4077.5,.88],[4078.5,1.35],[4079.6,2.48],[4080,3.68],[4080.125,4.6],[4080.5,7.9],
 [4084.6,7.9],[4084.67,4.2],[4084.75,1.7],[4084.79,.68],[4084.83,.36],[4084.875,.21],[4084.917,.13],[4084.958,.08],[4085,.055],[4085.125,.02],[4085.25,.004]]);
// How far the tower's top leans to the right, degrees.
const ROLL=film([[4068.35,-10],[4068.467,18],[4069.883,360],[4069.967,398],[4070.05,439],[4070.133,479],[4070.217,515],[4070.3,550],[4070.383,582],[4070.467,613],[4070.55,638],[4070.633,660],[4070.717,679],[4070.8,692],[4070.883,703],[4070.967,711],[4071.05,716],[4071.217,720],
 [4084.6,720],[4084.625,750],[4084.79,1070],[4084.875,1300],[4085.25,2100]]);
// The height looked at: the waist, then down to the point where the cones meet.
const AIM=film([[4068.35,0],[4074.35,0],[4077.5,-23],[4079.6,-65],[4080.125,-79],[4080.5,-85.4],[4084.6,-85.4],[4084.79,0]]);
const EYE=film([[4068.35,-58],[4079.6,-58],[4080.5,-85.4],[4084.6,-85.4],[4084.79,-58]]);
// So close to the point only the cones are drawn.
const CLOSE=film([[4080.2],[4080.42],[4084.6]]).flat();
// The disc: how far left of the point (half a picture's width), and how upright it stands, 1 to 0.
const DISC=film([[4080.5,-1.15,1],[4080.75,-.62,1],[4081.5,-.62,1],[4081.625,-.62,.82],[4081.875,-.61,.25],[4082,-.58,0],[4082.375,-.27,0],[4082.75,0,0]]);
export function valueAt(rows,t,column=1,grow=false){
 if(t<=rows[0][0])return rows[0][column];
 const i=rows.findIndex(r=>r[0]>=t);if(i<0)return rows.at(-1)[column];
 const a=rows[i-1],b=rows[i],k=(t-a[0])/(b[0]-a[0]);
 return grow?a[column]*(b[column]/a[column])**k:a[column]+(b[column]-a[column])*k;
}
/** The picture at `t` seconds: camera (distance, eye and aim heights, roll in radians), beam lit or not, how much of the tower shows, disc or null. */
export function briefingAt(t,radius=129){
 const size=valueAt(SIZE,t,1,true),distance=BRIEFING.focal*radius/size;
 return {distance,eye:valueAt(EYE,t),aim:valueAt(AIM,t),roll:valueAt(ROLL,t)*Math.PI/180,beam:t<BRIEFING.lostSeconds,tower:t<CLOSE[1]?1-Math.max(0,(t-CLOSE[0])/(CLOSE[1]-CLOSE[0])):t<CLOSE[2]?0:1,
  disc:t<DISC[0][0]?null:{across:valueAt(DISC,t)*distance/BRIEFING.focal,upright:Math.asin(valueAt(DISC,t,2))}};
}
