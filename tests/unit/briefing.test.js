import test from 'node:test';
import assert from 'node:assert/strict';
import {briefingLines,MCP_LINES} from '../../src/briefing/model.js';
import {BRIEFING,briefingAt} from '../../src/briefing/timeline.js';
import {MESSAGE,captionAt,picturesTime} from '../../src/briefing/message.js';
import {JOURNEY,towerLines,mazeLines,wayToWreck,canyonLines,mouthLines,seaLines,sailerLines,peakLines} from '../../src/briefing/journey-lines.js';
import {wallAt} from '../../src/levels/labyrinth-maze.js';
test('the briefing is whole lines of finite numbers',()=>{
 for(const [name,list] of Object.entries(briefingLines())){assert.ok(list.length>0&&list.length%6===0,name);assert.ok(list.every(Number.isFinite),name);}
});
test('the briefing closes in on the point, the disc goes in there, and then the beam is gone',()=>{
 let last=Infinity;
 for(let t=0;t<=BRIEFING.inSeconds;t+=.05){const p=briefingAt(t);assert.ok(p.distance<=last+1e-6,`nearer at ${t}`);last=p.distance;assert.ok(p.beam);}
 const before=briefingAt(8.5+2),inside=briefingAt(12.6);
 assert.ok(before.disc);assert.ok(Math.abs(inside.disc.across)<1e-6);assert.equal(inside.disc.upright,0);assert.equal(inside.tower,0);
 assert.ok(Math.abs(inside.aim-MCP_LINES.point)<2);
 const end=briefingAt(BRIEFING.seconds);assert.equal(end.beam,false);assert.ok(end.distance>100*inside.distance);
});
test('captions type along with Alan-1, in order, and the pictures fit within his message',()=>{
 let end=0;
 for(const [from,to,text] of MESSAGE.captions){assert.ok(from>=end&&to>from,text);end=to;assert.equal(captionAt(to),text);assert.ok(captionAt((from+to)/2).length<text.length);}
 assert.equal(captionAt(0),'');assert.equal(picturesTime(MESSAGE.picturesAt-.1),null);
 assert.ok(MESSAGE.picturesAt+BRIEFING.seconds<MESSAGE.seconds&&end<MESSAGE.seconds);
 // "Put it in…" is said as the disc goes in; "…is finished" as the beam goes out.
 const at=words=>MESSAGE.captions.find(c=>c[2].includes(words));
 const disc=at('Put it in'),lost=at('finished');
 assert.ok(Math.abs(briefingAt(disc[1]-MESSAGE.picturesAt).disc.across)<1e-6);
 assert.ok(lost[0]-MESSAGE.picturesAt<BRIEFING.seconds&&lost[1]-MESSAGE.picturesAt>BRIEFING.lostSeconds);
});
test('the journey before the MCP: whole drawings, and an open way from the middle of the maze to the wreck',()=>{
 const sea=seaLines(),tower=towerLines();
 for(const list of [tower.tower,tower.beam,mazeLines().walls,canyonLines().walls,tower.hides,peakLines().lines,peakLines().hides,sea.sea,sea.beam,sailerLines(),mouthLines().lines]){assert.ok(list.length>0&&list.length%3===0);assert.ok(list.every(Number.isFinite));}
 const way=wayToWreck();assert.ok(way.length>2);
 assert.ok(Math.hypot(way.at(-1).x-JOURNEY.wreck.x,way.at(-1).s-JOURNEY.wreck.s)<30);assert.ok(Math.hypot(way[0].x-JOURNEY.entry.x,way[0].s-JOURNEY.entry.s)<1);
 for(let i=1;i<way.length;i++)for(let k=0;k<=10;k++){const x=way[i-1].x+(way[i].x-way[i-1].x)*k/10,s=way[i-1].s+(way[i].s-way[i-1].s)*k/10;assert.ok(!wallAt(x,s),`${x},${s}`);}
 const {maze,joins,out,canyon,sea:over}=MESSAGE.journey;assert.ok(maze<joins[0]&&joins[0]<joins[1]&&joins[1]<out&&out<canyon&&canyon<over&&over<MESSAGE.journey.peaks&&MESSAGE.journey.peaks<MESSAGE.picturesAt);
});
