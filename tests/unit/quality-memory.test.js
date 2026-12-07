import test from 'node:test';
import assert from 'node:assert/strict';
import {QualityMemory,qualitySignature,chooseBenchmarkLevel,QUALITY_MEMORY} from '../../src/rendering/quality-memory.js';

const store=()=>{const m=new Map();return {getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,String(v)),map:m};};
const SIG=qualitySignature('Apple M1','Mozilla/5.0 (Macintosh) AppleWebKit/605.1.15 Version/18 Safari/605.1.15',{width:1512,height:982,devicePixelRatio:2});

test('the level with the most play is saved per game after enough play, and starts the next session',()=>{
 const storage=store();let now=1e12;const memory=new QualityMemory({signature:SIG,storage,now:()=>now});
 assert.equal(memory.start('cycles'),null,'nothing known yet');
 memory.begin('cycles');
 for(let i=0;i<60*5;i++)memory.sample(1/60,true,{ratio:1.5,samples:4});   // 5 s high
 for(let i=0;i<60*16;i++)memory.sample(1/60,true,{ratio:1,samples:4});    // 16 s settled
 for(let i=0;i<60*2;i++)memory.sample(1/60,true,{ratio:.85,samples:0});   // brief dip at the end
 assert(memory.save());
 const next=new QualityMemory({signature:SIG,storage,now:()=>now});
 assert.deepEqual(next.start('cycles'),{ratio:1,samples:4,source:'saved'});
 assert.equal(next.start('tank'),null,'kept per game');
 assert.equal(new QualityMemory({signature:SIG.replace('safari','chrome'),storage}).start('cycles'),null,'another browser starts fresh');
 now+=(QUALITY_MEMORY.maxAgeDays+1)*86400000;assert.equal(next.start('cycles'),null,'expires');
});
test('short sessions and inactive time are not saved',()=>{
 const memory=new QualityMemory({signature:SIG,storage:store()});memory.begin('tank');
 for(let i=0;i<60*30;i++)memory.sample(1/60,false,{ratio:1,samples:0});
 for(let i=0;i<60*10;i++)memory.sample(1/60,true,{ratio:1,samples:0});
 assert.equal(memory.save(),false);assert.equal(memory.start('tank'),null);
});
test('the benchmark starts a game until a saved level exists',()=>{
 const memory=new QualityMemory({signature:SIG,storage:store()});
 const chosen=chooseBenchmarkLevel([{ratio:1.5,samples:4,ms:14},{ratio:1.25,samples:4,ms:9},{ratio:1,samples:4,ms:6}]);
 assert.deepEqual({ratio:chosen.ratio,samples:chosen.samples},{ratio:1,samples:4},'menu frame within half the 60 fps budget');
 assert.equal(chooseBenchmarkLevel([{ratio:1,samples:0,ms:30},{ratio:.7,samples:0,ms:20}]).ratio,.7,'lowest if nothing fits');
 memory.saveBenchmark(chosen);assert.equal(memory.benchmarked,true);
 assert.deepEqual(memory.start('tank'),{ratio:1,samples:4,source:'benchmark'});
});
