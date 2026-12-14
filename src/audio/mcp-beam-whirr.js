// The MCP's beam spinning in its chamber: an original, synthesized whirr of fast
// rotating machinery (a big fan or turbine). Blade-pass pulses of filtered air
// rush, a motor hum and a faint machine whine, the stereo image sweeping around
// with the rotor. Every component repeats a whole number of times in the loop, and
// the noise is filtered around the loop's end, so it loops without a seam.
export const MCP_BEAM_WHIRR=Object.freeze({rate:24000,seconds:5,bladeHz:24,rotorHz:6,humHz:48,whineHz:720,meanDb:-15});
export function mcpBeamWhirrSamples({rate,seconds,bladeHz,rotorHz,humHz,whineHz,meanDb}=MCP_BEAM_WHIRR){
 const frames=Math.round(rate*seconds),out=[new Float32Array(frames),new Float32Array(frames)];
 let seed=1982;const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296*2-1;};
 // Periodic noise per channel, band-passed (two one-pole low-passes, differenced),
 // filtered twice around the loop so the end flows into the start.
 const rush=[0,1].map(()=>{
  const white=Float32Array.from({length:frames},random),band=new Float32Array(frames);
  let a=0,b=0;
  for(let pass=0;pass<2;pass++)for(let i=0;i<frames;i++){a+=.16*(white[i]-a);b+=.035*(white[i]-b);band[i]=a-b;}
  return band;
 });
 const tau=2*Math.PI;
 for(let i=0;i<frames;i++){
  const t=i/rate;
  // Sharp "whup" each time a blade passes: the fast flutter of a fan.
  const blade=.25+.75*Math.pow(.5+.5*Math.cos(tau*bladeHz*t),3);
  const hum=.5*Math.sin(tau*humHz*t)+.25*Math.sin(tau*humHz*2*t+.7)+.12*Math.sin(tau*humHz*3*t+1.9);
  const whine=.05*Math.sin(tau*whineHz*t+.3*Math.sin(tau*rotorHz*t));
  // The rotor carries the sound around: a gentle left-right sweep.
  const pan=.5+.22*Math.sin(tau*rotorHz*t);
  for(let c=0;c<2;c++){
   const side=c?pan:1-pan;
   out[c][i]=(rush[c][i]*3.2*blade*(.6+.8*side)+hum*.32*(.85+.3*blade)+whine);
  }
 }
 // Soft saturation, then to the target mean level.
 let sum=0;for(const ch of out)for(let i=0;i<frames;i++){ch[i]=Math.tanh(ch[i]*1.4);sum+=ch[i]*ch[i];}
 const rms=Math.sqrt(sum/(2*frames)),scale=10**(meanDb/20)/rms;
 let peak=0;for(const ch of out)for(let i=0;i<frames;i++){ch[i]*=scale;peak=Math.max(peak,Math.abs(ch[i]));}
 if(peak>.95)for(const ch of out)for(let i=0;i<frames;i++)ch[i]*=.95/peak;
 return out;
}

// The MCP's beam spinning in its chamber: a loop of fast rotating machinery at the
// beam (src/audio/mcp-beam-whirr.js), Clu's game only. It fades in as you cross
// into the labyrinth's central circle (its wall ~290–300 m from the tower) and
// grows with the emitter's own distance falloff, loud in the chamber.
export const MCP_BEAM_SOUND=Object.freeze({gain:1.1,refDistance:60,audibleFrom:300,fullFrom:265,y:5});
