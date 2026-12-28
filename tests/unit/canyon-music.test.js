import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
// The module's tracks are Vite URLs, which Node cannot import.
const code=readFileSync(new URL('../../src/canyon/music.js',import.meta.url),'utf8').replace(/^import (\w+) from '(.*)';$/gm,(_,name)=>`const ${name}='${name}';`);
const {CanyonMusic,MUSIC}=await import(`data:text/javascript,${encodeURIComponent(code)}`);

function setup(cues=MUSIC){
 const made=[],node=()=>({connect:n=>n,disconnect(){this.off=true;}}),sound={context:{createMediaElementSource:node,createGain:()=>({...node(),gain:{value:0}})},master:node()};
 const element=url=>{const e={url,paused:true,ended:false,currentTime:0,duration:100,play(){this.paused=false;return Promise.resolve();},pause(){this.paused=true;}};made.push(e);return e;};
 const music=new CanyonMusic(sound,cues,element);
 const go=(name,run,seconds,still=false)=>{for(let i=0;i<seconds*60;i++){music.update(name,run,still,1/60);for(const e of made)if(!e.paused){e.currentTime+=1/60;if(e.currentTime>=e.duration){e.ended=true;e.paused=true;}}}};
 return {made,music,go,sound};
}
test('the opening has its music from its own place; the flight\'s comes in as that fades',()=>{
 const {made,music,go}=setup();go('opening',1,5);
 assert.equal(made.length,1);assert.equal(made[0].url,'miracleUrl');assert.ok(Math.abs(made[0].currentTime-MUSIC.opening.from-5)<.1);
 assert.ok(Math.abs(music.current.voice.gain.gain.value-MUSIC.opening.gain)<1e-6);
 go('flying',1,1);assert.equal(made[1].url,'landingsUrl');assert.ok(!made[0].paused&&!made[1].paused,'both, for a moment');
 go('flying',1,MUSIC.opening.fadeOut);assert.ok(made[0].paused);assert.equal(music.leaving.length,0);
});
test('it waits while the game does, starts over with a new canyon, and is silent before any key',()=>{
 const {made,music,go,sound}=setup();const context=sound.context;sound.context=null;go('opening',1,1);assert.equal(made.length,0);sound.context=context;
 go('flying',1,3);const at=made[0].currentTime;go('flying',1,3,true);assert.ok(made[0].paused);assert.equal(made[0].currentTime,at);
 go('flying',1,1);assert.ok(made[0].currentTime>at+.9);music.hold();assert.ok(made[0].paused);
 go('opening',2,6);assert.equal(made.length,2);assert.ok(made[0].paused&&!made[1].paused);
});
test('a part ends where it should, and is played again after its rest, or not',()=>{
 const cue={url:'x',from:10,to:14,gain:1,fadeIn:0,fadeOut:1,again:3},{made,music,go}=setup({a:cue,b:{...cue,again:null}});
 go('a',1,3.5);assert.ok(music.current.voice.gain.gain.value<.6,'fading');go('a',1,1);assert.ok(made[0].paused);go('a',1,3);assert.equal(made.length,2);
 go('b',1,20);assert.equal(made.length,3);assert.ok(made[2].paused);
});
