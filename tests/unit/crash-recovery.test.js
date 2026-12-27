import test from 'node:test';
import assert from 'node:assert/strict';
import {GRAPHICS_CRASH,rememberLoadCrash,startGently,recentlyBlocked} from '../../src/app/graphics-crash.js';
import {retryDownload,connectionFailure} from '../../src/loading/retry-download.js';
import {describeError,describeGpu} from '../../src/analytics/error-reporter.js';

const memory=()=>{const m=new Map();return {getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,v)};};
test('a graphics loss while loading makes the next starts gentle, for a while',()=>{
 const storage=memory(),now=1e12;
 assert.equal(startGently({storage,now}),false);
 rememberLoadCrash({storage,now});
 assert.equal(startGently({storage,now:now+60000}),true);assert.equal(recentlyBlocked({storage,now:now+60000}),true);
 assert.equal(recentlyBlocked({storage,now:now+GRAPHICS_CRASH.blockedMinutes*60000}),false);
 assert.equal(startGently({storage,now:now+GRAPHICS_CRASH.gentleDays*86400000}),false);
 const refused={getItem(){throw Error('denied');},setItem(){throw Error('denied');}};
 rememberLoadCrash({storage:refused});assert.equal(startGently({storage:refused}),false);
});
test('a dropped connection is retried; other failures and lasting ones are not hidden',async()=>{
 const waits=[],wait=async ms=>{waits.push(ms);};let calls=0;
 assert.equal(await retryDownload(async()=>{if(++calls<3)throw new TypeError('Failed to fetch');return 'model';},'/assets/tank.glb',{wait}),'model');
 assert.equal(waits.length,2);
 await assert.rejects(retryDownload(async()=>{throw new TypeError('Load failed');},'/assets/tank-1.glb?v=2',{wait}),e=>/tank-1\.glb/.test(e.message)&&connectionFailure(e));
 calls=0;await assert.rejects(retryDownload(async()=>{calls++;throw new Error('responded with 404');},'x',{wait}),/404/);assert.equal(calls,1);
});
test('error reports say what was thrown, even when it is not an Error',()=>{
 assert.equal(describeError(new TypeError('x')),'TypeError: x');
 assert.equal(describeError({name:'AbortError',message:'gone'}),'AbortError: gone');
 assert.equal(describeError('text'),'text');assert.equal(describeError({code:4}),'{"code":4}');
 assert.match(describeError({}),/Object without a message/);
 assert.match(describeError(new Event('error')),/Event without a message \(error\)/);
 assert.equal(describeError(undefined),'undefined');assert.equal(describeError(null),'null');
});
test('a lost context does not blank the remembered GPU name',()=>{
 const renderer=name=>({getContext:()=>({getExtension:()=>null,getParameter:()=>name,RENDERER:1})});
 assert.equal(describeGpu(renderer(null)),'');assert.equal(describeGpu(renderer('Mali-G57')),'Mali-G57');assert.equal(describeGpu(renderer(null)),'Mali-G57');
});
