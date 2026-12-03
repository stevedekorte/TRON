import test from 'node:test';
import assert from 'node:assert/strict';
globalThis.PointerEvent??=class{constructor(type,init){this.type=type;Object.assign(this,init);}};
globalThis.MouseEvent??=class{constructor(type,init){this.type=type;Object.assign(this,init);}};
const {createBoardInput,BOARD_TOUCH_MATCH}=await import('../../src/board/board-device.js');
const Phase={Began:0,Moved:1,Stationary:2,Ended:3,Canceled:4};

function rig(){
 let t=0;const events=[];const target={contains:o=>o===target,closest:()=>null,focus(){}};
 const input=createBoardInput({now:()=>t,elementAt:()=>target,dispatch:(_,e)=>events.push(e.type)});
 return {input,events,advance:ms=>{t+=ms;}};
}
const contact=(contactId,x,y,phase=Phase.Began)=>({contactId,x,y,phase,glyphId:0});

test('a native touch acts at once and its SDK copy is dropped',()=>{
 const {input,events,advance}=rig();
 input.nativeDown(1,100,500);assert.deepEqual(events,['pointerdown']);
 advance(25);input.contacts([contact(7,103,498)],Phase);
 advance(80);input.contacts([contact(7,103,498,Phase.Ended)],Phase);input.nativeUp(1,100,500);input.contacts([],Phase);
 assert.deepEqual(events.filter(e=>e!=='pointermove'),['pointerdown','pointerup','click']);
});

test('a quick tap that ends before the SDK reports it is still one tap',()=>{
 const {input,events,advance}=rig();
 input.nativeDown(1,100,500);advance(10);input.nativeUp(1,100,500);
 advance(30);input.contacts([contact(7,101,500)],Phase);advance(16);input.contacts([contact(7,101,500,Phase.Ended)],Phase);input.contacts([],Phase);
 assert.deepEqual(events,['pointerdown','pointerup','click']);
});

test('a touch only the SDK sees still works, and two fingers stay separate',()=>{
 const {input,events}=rig();
 input.contacts([contact(1,100,500),contact(2,1800,500)],Phase);
 assert.deepEqual(events,['pointerdown','pointerdown']);
 input.contacts([contact(1,100,500,Phase.Ended)],Phase);input.contacts([],Phase);
 assert.deepEqual(events,['pointerdown','pointerdown','pointerup','click','pointerup','click']);
});

test('an SDK contact far away or long after a native touch is a different finger',()=>{
 const {input,events,advance}=rig();
 input.nativeDown(1,100,500);
 input.contacts([contact(5,100+BOARD_TOUCH_MATCH.pixels*2,500)],Phase);
 assert.deepEqual(events,['pointerdown','pointerdown']);
 advance(BOARD_TOUCH_MATCH.milliseconds+1);input.contacts([contact(5,100+BOARD_TOUCH_MATCH.pixels*2,500),contact(6,100,500)],Phase);
 assert.equal(events.filter(e=>e==='pointerdown').length,3);
});

test('an SDK contact that arrives first is not doubled by the native touch after it',()=>{
 const {input,events,advance}=rig();
 input.contacts([contact(7,100,500)],Phase);advance(20);input.nativeDown(1,102,501);
 advance(60);input.nativeUp(1,102,501);input.contacts([contact(7,100,500,Phase.Ended)],Phase);input.contacts([],Phase);
 assert.deepEqual(events.filter(e=>e!=='pointermove'),['pointerdown','pointerup','click']);
});

test('a finger the sensor loses for a moment is not a second tap; a deliberate second tap is',()=>{
 const {input,events,advance}=rig();
 input.contacts([contact(1,100,500)],Phase);advance(16);input.contacts([],Phase);
 advance(16);input.contacts([contact(2,104,503)],Phase);advance(16);input.contacts([],Phase);
 assert.equal(events.filter(e=>e==='pointerdown').length,1,'re-detection dropped');
 advance(BOARD_TOUCH_MATCH.ghostMilliseconds+200);input.contacts([contact(3,100,500)],Phase);
 assert.equal(events.filter(e=>e==='pointerdown').length,2,'a real second tap still counts');
});

test('a native touch reported at x=0 is ignored; the SDK copy places the finger',()=>{
 const events=[];const left={side:'left',contains:o=>o===left,closest:()=>null,focus(){}},right={side:'right',contains:o=>o===right,closest:()=>null,focus(){}};
 const input=createBoardInput({now:()=>0,elementAt:x=>x<500?left:right,dispatch:(target,e)=>events.push(`${e.type}:${target.side}`)});
 input.contacts([contact(7,1847,698)],Phase);input.nativeDown(1,1847,696);
 input.nativeDown(2,0,709);input.nativeUp(2,0,709);
 assert.deepEqual(events.filter(e=>e.startsWith('pointerdown')),['pointerdown:right']);
});
