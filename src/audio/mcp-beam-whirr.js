// The MCP's beam spinning in its chamber: an original, synthesized whirr of fast
// rotating machinery, a low tonal roar that throbs about nine times a second.
// - The roar is built in the frequency domain: a cluster of slowly beating tones
//   between about 90 and 240 Hz over a dark bed that falls away above 500 Hz,
//   with random phases, turned into sound by one inverse FFT. Every component is
//   a whole number of cycles over the loop, so the loop has no seam.
// - The throb is an amplitude swell at `throbHz` with a weaker accent every
//   other swell, and the stereo image sways with the rotor.
export const MCP_BEAM_WHIRR=Object.freeze({rate:24000,frames:1<<17,throbHz:9.5,depth:.6,meanDb:-15});
// The tonal cluster: [frequency (Hz), level (dB), spread (Hz)]. The spread makes
// each a narrow band whose parts beat slowly against each other.
const TONES=[[96,-8,3],[132,-1,4],[150,-3,3],[174,-7,4],[234,0,5],[337,-16,6],[375,-14,6],[480,-20,8]];
// The bed under the tones: dB at each frequency, interpolated in log frequency.
const BED=[[40,-24],[90,-12],[180,-6],[350,-14],[700,-25],[1400,-37],[2800,-50],[6000,-66]];

function fft(re,im,inverse){
 const n=re.length;
 for(let i=1,j=0;i<n;i++){let bit=n>>1;for(;j&bit;bit>>=1)j^=bit;j^=bit;if(i<j){let t=re[i];re[i]=re[j];re[j]=t;t=im[i];im[i]=im[j];im[j]=t;}}
 for(let len=2;len<=n;len<<=1){
  const a=(inverse?2:-2)*Math.PI/len,wr=Math.cos(a),wi=Math.sin(a),h=len>>1;
  for(let i=0;i<n;i+=len){let cr=1,ci=0;for(let k=0;k<h;k++){
   const p=i+k,q=p+h,vr=re[q]*cr-im[q]*ci,vi=re[q]*ci+im[q]*cr;
   re[q]=re[p]-vr;im[q]=im[p]-vi;re[p]+=vr;im[p]+=vi;
   const t=cr*wr-ci*wi;ci=cr*wi+ci*wr;cr=t;}}
 }
}
function bedDb(f){
 if(f<=BED[0][0])return BED[0][1]-12*Math.log2(BED[0][0]/f);
 for(let i=1;i<BED.length;i++)if(f<=BED[i][0]){const [f0,d0]=BED[i-1],[f1,d1]=BED[i],u=Math.log2(f/f0)/Math.log2(f1/f0);return d0+(d1-d0)*u;}
 return BED[BED.length-1][1];
}
// Noise with the roar's spectrum that repeats exactly every `frames` samples.
function roar(frames,rate,random){
 const re=new Float64Array(frames),im=new Float64Array(frames),bin=rate/frames;
 for(let k=1;k<frames/2;k++){
  const f=k*bin;if(f<25||f>9000)continue;
  let power=10**(bedDb(f)/10);
  for(const [tf,db,spread] of TONES)power+=10**(db/10)*Math.exp(-.5*((f-tf)/spread)**2)*6;
  const amp=Math.sqrt(power)*Math.sqrt(-2*Math.log(1e-12+(random()+1)/2)),ph=Math.PI*random();
  re[k]=amp*Math.cos(ph);im[k]=amp*Math.sin(ph);re[frames-k]=re[k];im[frames-k]=-im[k];
 }
 fft(re,im,true);
 return re;
}
export function mcpBeamWhirrSamples({rate,frames,throbHz,depth,meanDb}=MCP_BEAM_WHIRR){
 let seed=1982;const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296*2-1;};
 // Whole cycles over the loop for the throb, its accent and the sway.
 const seconds=frames/rate,throb=2*Math.round(throbHz/2*seconds)/seconds,sway=Math.round(throbHz/4*seconds)/seconds;
 const a=roar(frames,rate,random),b=roar(frames,rate,random),out=[new Float32Array(frames),new Float32Array(frames)];
 const tau=2*Math.PI;
 for(let i=0;i<frames;i++){
  const t=i/rate,swell=.5+.5*Math.cos(tau*throb*t),accent=.5+.5*Math.cos(tau*throb/2*t);
  const gain=1-depth+depth*Math.pow(swell,2.2)*(.75+.25*accent);
  const pan=.5+.18*Math.sin(tau*sway*t);
  out[0][i]=gain*(a[i]*.8+b[i]*.35)*(.75+.5*(1-pan));
  out[1][i]=gain*(b[i]*.8+a[i]*.35)*(.75+.5*pan);
 }
 let sum=0;for(const ch of out)for(let i=0;i<frames;i++)sum+=ch[i]*ch[i];
 const scale=10**(meanDb/20)/Math.sqrt(sum/(2*frames));
 for(const ch of out)for(let i=0;i<frames;i++)ch[i]=Math.tanh(ch[i]*scale*1.2)/1.2;
 let peak=0;for(const ch of out)for(let i=0;i<frames;i++)peak=Math.max(peak,Math.abs(ch[i]));
 if(peak>.95)for(const ch of out)for(let i=0;i<frames;i++)ch[i]*=.95/peak;
 return out;
}

// The MCP's beam spinning in its chamber: a loop of fast rotating machinery at the
// beam (src/audio/mcp-beam-whirr.js), Clu's game only. It fades in as you cross
// into the labyrinth's central circle (its wall ~290–300 m from the tower) and
// grows with the emitter's own distance falloff, loud in the chamber.
export const MCP_BEAM_SOUND=Object.freeze({gain:1.1,refDistance:60,audibleFrom:300,fullFrom:265,y:5});
