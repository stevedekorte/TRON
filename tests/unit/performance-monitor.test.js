import test from 'node:test';
import assert from 'node:assert/strict';
import {PerformanceMonitor,PERFORMANCE_WATCH,classifyGpu,meetsQualityExpectation} from '../../src/analytics/performance-monitor.js';

const top={ratio:1.5,samples:4,pov:true};
function play(monitor,seconds,{fps=60,phase='cycle-racing',quality=top,gpuClass='discrete',start=0,povSelected=true,programs=0}={}){
 let now=start;const found=[];
 for(let t=0;t<seconds;t+=1/fps){now+=1000/fps;found.push(...monitor.frame({now,active:true,phase,quality,gpuClass,povSelected,programs}));}
 return {now,found};
}
test('GPU classes from WebGL renderer strings',()=>{
 const win='Mozilla/5.0 (Windows NT 10.0; Win64; x64)';
 assert.equal(classifyGpu('ANGLE (NVIDIA, NVIDIA GeForce RTX 5080 (0x00002C02) Direct3D11 vs_5_0 ps_5_0, D3D11)',win),'discrete');
 assert.equal(classifyGpu('NVIDIA GeForce GTX 980, or similar',win),'discrete');
 assert.equal(classifyGpu('ANGLE (Intel, Intel(R) UHD Graphics 770 (0x0000A780) Direct3D11 vs_5_0 ps_5_0, D3D11)',win),'integrated');
 assert.equal(classifyGpu('AMD Radeon(TM) Graphics',win),'integrated');
 assert.equal(classifyGpu('ANGLE Metal Renderer: Apple M2 Max','Macintosh'),'apple-silicon');
 assert.equal(classifyGpu('Apple GPU','Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X)'),'mobile');
 assert.equal(classifyGpu('Adreno (TM) 750','Mozilla/5.0 (Linux; Android 16)'),'mobile');
 assert.equal(classifyGpu('ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device), SwiftShader driver)',win),'software');
});
test('quality expectations depend on the device class',()=>{
 assert(meetsQualityExpectation('discrete',top,{povSelected:true}));
 assert(!meetsQualityExpectation('discrete',{ratio:1,samples:4,pov:false},{povSelected:true}),'POV-Ray cycles suspended on a discrete GPU');
 assert(meetsQualityExpectation('discrete',{ratio:1,samples:4,pov:false},{povSelected:false}));
 assert(meetsQualityExpectation('integrated',{ratio:1,samples:0,pov:false}));
 assert(!meetsQualityExpectation('integrated',{ratio:.85,samples:0,pov:false}),'below one render pixel per CSS pixel');
});
test('a steady 60 fps raises nothing',()=>{
 const m=new PerformanceMonitor();assert.deepEqual(play(m,60).found,[]);
 assert.deepEqual(m.summary().reasons,[]);assert(m.summary().windows.length>=4);
});
test('a single long frame during play is a freeze, labelled with phase, action and compiled shaders',()=>{
 const m=new PerformanceMonitor();let {now}=play(m,5);
 m.note('shift-r',now-3000); // old enough: no transition allowance
 now+=400;const found=m.frame({now,active:true,phase:'cycle-racing',quality:top,gpuClass:'discrete',povSelected:true,programs:2});
 assert.deepEqual(found,['freeze']);
 assert.deepEqual(m.summary().stalls[0],{ms:400,phase:'cycle-racing',action:null,programsCompiled:2,atPlaySeconds:5});
});
test('phase changes and Shift-R get a one-second allowance, but are still recorded',()=>{
 const m=new PerformanceMonitor();let {now}=play(m,5);
 m.note('shift-r',now);now+=600;
 assert.deepEqual(m.frame({now,active:true,phase:'cycle-racing',quality:top,gpuClass:'discrete',povSelected:true}),[]);
 assert.equal(m.summary().stalls[0].action,'shift-r');
 m.note('shift-r',now);now+=1500;
 assert.deepEqual(m.frame({now,active:true,phase:'cycle-racing',quality:top,gpuClass:'discrete',povSelected:true}),['freeze']);
});
test('gaps while paused or hidden are not freezes',()=>{
 const m=new PerformanceMonitor();let {now}=play(m,5);
 m.frame({now:now+16,active:false});now+=30000;
 assert.deepEqual(m.frame({now,active:true,phase:'cycle-racing',quality:top,gpuClass:'discrete',povSelected:true}),[]);
 assert.deepEqual(play(m,2,{start:now}).found,[]);
});
test('a sustained low frame rate is reported after warm-up and two windows',()=>{
 const m=new PerformanceMonitor(),warm=PERFORMANCE_WATCH.warmupSeconds,w=PERFORMANCE_WATCH.windowSeconds;
 const first=play(m,warm+w*1.5,{fps:40});assert.deepEqual(first.found,[]);
 assert.deepEqual(play(m,w,{fps:40,start:first.now}).found,['low frame rate']);
 assert.equal(m.summary().windows.at(-1).medianFps,40);
});
test('one 1-in-10 hitch pattern fails the p95 bar even at a good median',()=>{
 const m=new PerformanceMonitor();let now=0,found=[];
 for(let i=0;i<60*40;i++){now+=i%10?16.7:40;found.push(...m.frame({now,active:true,phase:'tank',quality:top,gpuClass:'integrated'}));}
 assert(found.includes('low frame rate'));
});
test('staying below the expected quality is reported',()=>{
 const m=new PerformanceMonitor(),soft={ratio:.7,samples:0,pov:false};
 assert(play(m,PERFORMANCE_WATCH.warmupSeconds+PERFORMANCE_WATCH.qualityShortfallSeconds+1,{quality:soft,gpuClass:'integrated'}).found.includes('reduced quality'));
 assert.deepEqual(m.summary().qualityShortfall,soft);
});
