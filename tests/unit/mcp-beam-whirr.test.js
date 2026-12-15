import test from 'node:test';
import assert from 'node:assert/strict';
import {MCP_BEAM_WHIRR,MCP_BEAM_SOUND,mcpBeamWhirrSamples} from '../../src/audio/mcp-beam-whirr.js';

test('the beam whirr is a seamless, level loop: a low roar that throbs',()=>{
 const [left,right]=mcpBeamWhirrSamples(),n=left.length;
 assert.equal(n,MCP_BEAM_WHIRR.frames);
 let sum=0,peak=0,step=0,jump=0;
 for(const ch of [left,right])for(let i=0;i<n;i++){sum+=ch[i]**2;peak=Math.max(peak,Math.abs(ch[i]));step=Math.max(step,Math.abs(ch[i]-ch[(i+n-1)%n]));}
 for(const ch of [left,right])jump=Math.max(jump,Math.abs(ch[0]-ch[n-1]));
 const db=10*Math.log10(sum/(2*n));
 assert.ok(Math.abs(db-MCP_BEAM_WHIRR.meanDb)<1.5,`level ${db}`);assert.ok(peak<=.95);
 assert.ok(jump<=step,'the end flows into the start like any other sample step');
 // Energy swells at the throb's rate (whole cycles over the loop).
 const cycles=2*Math.round(MCP_BEAM_WHIRR.throbHz/2*n/MCP_BEAM_WHIRR.rate),phases=[0,0];
 for(let i=0;i<n;i++){const p=(i*cycles/n)%1;phases[p<.25||p>.75?0:1]+=left[i]**2+right[i]**2;}
 assert.ok(phases[0]>phases[1]*1.5,`throb ${phases[0]/phases[1]}`);
 // A dark roar: most energy below 500 Hz, so a sign change between samples is rare.
 let crossings=0;for(let i=1;i<n;i++)if((left[i]>0)!==(left[i-1]>0))crossings++;
 const hz=crossings/2/(n/MCP_BEAM_WHIRR.rate);
 assert.ok(hz>80&&hz<400,`zero-crossing rate ${hz} Hz`);
});
test('the whirr starts at the labyrinth\'s central circle',()=>{
 assert.ok(MCP_BEAM_SOUND.audibleFrom>=290&&MCP_BEAM_SOUND.audibleFrom<=310);
 assert.ok(MCP_BEAM_SOUND.fullFrom<MCP_BEAM_SOUND.audibleFrom);
});
