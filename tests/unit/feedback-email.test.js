// FEEDBACK emails carry machine details below the player's message.
import test from 'node:test';
import assert from 'node:assert/strict';
import {FEEDBACK_EMAIL,feedbackBodyParameter,machineInfoLines} from '../../src/app/feedback-email.js';

const info={build:'3b974ef',userAgent:'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/154.0.0.0',gpu:'ANGLE (NVIDIA, NVIDIA GeForce GTX 1650 SUPER Direct3D11 vs_5_0 ps_5_0, D3D11)',
 screen:{width:1920,height:1080},viewport:{width:1920,height:960},devicePixelRatio:1,cpuCores:12,deviceMemoryGB:8,touchPoints:0,
 quality:{ratio:1.5,samples:4,pov:true},cycleRenderer:'pov',warmup:{complete:true,boot:true,bootMs:12345}};

test('the body leaves room to write, then lists the machine',()=>{
 const param=feedbackBodyParameter(info);assert.match(param,/^&body=/);
 const body=decodeURIComponent(param.slice(6));
 assert.match(body,/^\n\n\n--- Machine details/);
 for(const line of ['Build: 3b974ef','Graphics: ANGLE (NVIDIA, NVIDIA GeForce GTX 1650 SUPER','Screen: 1920x1080 at 1x; window 1920x960',
  'CPU cores: 12; memory: 8 GB; touch: no','Quality: 1.5x / 4 samples','Cycle renderer: pov','Shader warm-up: complete at boot in 12.3 s'])assert(body.includes(line),line);
});

test('missing details read "unknown"; optional lines are left out; long bodies are capped',()=>{
 const lines=machineInfoLines({});
 assert.equal(lines.length,5);assert.equal(lines[2],'Graphics: unknown');
 const body=decodeURIComponent(feedbackBodyParameter({...info,userAgent:'x'.repeat(5000)}).slice(6));
 assert(body.length<=FEEDBACK_EMAIL.maxBodyChars);
});
