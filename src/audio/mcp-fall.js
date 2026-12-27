// The MCP's tower coming apart (src/rendering/mcp-fall.js), an original synthesized sound:
// a rising rumble with cracks as the shell loosens, a deep blast when it is flung, and a long
// fall to silence. Times match MCP_FALL.
export const MCP_FALL_SOUND=Object.freeze({rate:24000,duration:15.5,gain:.8,peak:.86,start:1.6,blast:10});
export function mcpFallSamples(rate=MCP_FALL_SOUND.rate){
 const {duration,start,blast,peak}=MCP_FALL_SOUND,frames=Math.ceil(rate*duration),channels=[new Float32Array(frames),new Float32Array(frames)];
 let seed=827341;const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
 const cracks=Array.from({length:26},(_,i)=>({at:start+(i/26)**.8*(blast-start)+random()*.2,pan:random(),pitch:150+random()*700,decay:.05+random()*.14,weight:.12+.3*(i/26)}));
 const a=1-Math.exp(-2*Math.PI*70/rate),b=1-Math.exp(-2*Math.PI*420/rate),low=[0,0],mid=[0,0];
 for(let i=0;i<frames;i++){
  const t=i/rate,k=Math.max(0,Math.min(1,(t-start)/(blast-start))),after=t-blast;
  const rumble=after<0?.12*Math.min(1,Math.max(0,t-start)*2)+.5*k*k:Math.exp(-after/1.5)*1.4;
  const shock=after<0?0:Math.sin(2*Math.PI*(31*after+7*(1-Math.exp(-after/.12))))*Math.exp(-after/.8);
  const fade=Math.min(1,(duration-t)/1.2);
  for(let c=0;c<2;c++){
   const noise=random()*2-1;low[c]+=a*(noise-low[c]);mid[c]+=b*(noise-mid[c]);
   let v=rumble*(low[c]*5.5+mid[c]*.55*(.6+.4*Math.sin(2*Math.PI*(3+5*k)*t)))+shock*.9;
   for(const f of cracks){const age=t-f.at;if(age<0||age>1)continue;
    v+=f.weight*Math.sqrt(c?f.pan:1-f.pan)*Math.min(1,age/.002)*Math.exp(-age/f.decay)*(Math.sin(2*Math.PI*f.pitch*age*(1-.3*age))+noise*.7);}
   channels[c][i]=v*fade;
  }
 }
 let top=0;for(const ch of channels)for(const v of ch)top=Math.max(top,Math.abs(v));
 for(const ch of channels)for(let i=0;i<frames;i++)ch[i]*=peak/top;
 return channels;
}
