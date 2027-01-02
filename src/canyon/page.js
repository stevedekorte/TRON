// The endless canyon (endless-canyon.html; RECOGNIZER on the program menu): fly a Recognizer through canyons
// that are made as it goes. `?seed=` chooses the canyon.
import * as T from 'three';
import craftUrl from '../../assets/runtime/models/recognizer_canyon_look.glb?url';
import {installErrorReporter,reportError,setErrorContext,describeGpu} from '../analytics/error-reporter.js';
import {saveScreenshot} from '../ui/screenshot.js';
import {randomSeed} from '../game/random.js';
import {Surroundings,Pilot,createCraft,fly,startOf,passed,FLIGHT} from './flight.js';
import {loadCraft,poseCraft,stageCraft} from './craft.js';
import {CanyonShadows} from './shadow.js';
import {CanyonSound} from './sound.js';
import {Shards} from './shards.js';
import {Hull} from './hull.js';
import {Rubble} from './rubble.js';
import {RubbleView} from './rubble-view.js';
import {CanyonMusic} from './music.js';
import {TankForce} from './tanks.js';
import {loadTanks,TankView} from './tank-view.js';
import {OPENING,risen,poseOpening,openingView,openingLight,openingLit} from './opening.js';
import {Chase,CAMERA} from './camera.js';
import {turboCharge} from '../simulation/turbo.js';
import {GAME_LIGHTING} from '../rendering/game-lighting.js';
import {controlsHelpText} from '../ui/controls-help.js';
import {GlowOverlay} from '../rendering/glow-overlay.js';
import {pieceMesh,disposePiece,CANYON_LOOK} from './mesh.js';

const ARRIVAL_FRAMES=12;   // drawn ahead of an arrival from Clu's maze, to have everything ready
const STEP=1/60,$=id=>document.getElementById(id);
const renderer=new T.WebGLRenderer({canvas:$('view'),antialias:true});renderer.outputColorSpace=T.SRGBColorSpace;
// For the tanks, which are Clu's; the canyon's own colours are left as they are (toneMapped: false).
renderer.toneMapping=GAME_LIGHTING.toneMapping;renderer.toneMappingExposure=GAME_LIGHTING.exposure;
const scene=new T.Scene();scene.background=new T.Color(CANYON_LOOK.sky);scene.fog=new T.FogExp2(CANYON_LOOK.fogColor,CANYON_LOOK.fogDensity);
const camera=new T.PerspectiveCamera(CAMERA.fov,1,.5,4000);
const resize=()=>{renderer.setPixelRatio(Math.min(2,devicePixelRatio));renderer.setSize(innerWidth,innerHeight,false);camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();};
addEventListener('resize',resize);resize();
installErrorReporter();describeGpu(renderer);
setErrorContext(()=>({game:'recognizer',mode:frames?'running':'loading',gpu:describeGpu(renderer)}));
renderer.domElement.addEventListener('webglcontextlost',()=>reportError('context-lost','WebGL context lost'));

const craftModel=await loadCraft(craftUrl),model=craftModel.root;scene.add(model);
const shards=new Shards(craftModel.parts),hull=new Hull(craftModel,shards),rubble=new Rubble(),rubbleView=new RubbleView(scene);
const shadows=new CanyonShadows(renderer,scene),sound=new CanyonSound(),music=new CanyonMusic(sound),tankView=new TankView(scene,await loadTanks(),model),glow=new GlowOverlay(renderer);

// From the menu it stands in a frame there; ESC then goes back.
const embedded=window.parent!==window;
let opening=null,force,seed,around,craft,pilot,auto=false,origin,previous,chase,stompQueued=false,helpOpen=false,playing=0,held=new Set(),paused=false,trail,showMap=false,frames=0;
const meshes=new Map();
function show(piece){
 const root=pieceMesh(piece);
 // At the end of a canyon that goes nowhere: what became of an earlier one.
 if(piece.kind==='wreck'){poseCraft(craftModel);const w=model.clone();w.position.set(0,3.4,0);w.rotation.set(.35,piece.turn,1.15,'YXZ');root.add(w);}
 meshes.set(piece.id,root);place(root);scene.add(root);
}
// Drawn relative to an origin that follows the craft: far from the start, a graphics card's
// numbers are too coarse for whole coordinates.
const place=root=>root.position.set(root.userData.origin.x-origin.x,0,-(root.userData.origin.s-origin.s));
function load(limit){
 const {added,removed}=around.update(craft.x,craft.s,limit);
 for(const p of removed){const m=meshes.get(p.id);if(m){scene.remove(m);disposePiece(m);meshes.delete(p.id);}}
 for(const p of added)show(p);if(removed.length||limit===Infinity)shadows.invalidate();return added.length;
}
let runs=0;
function start(value,withOpening=true){
 runs++;shards.reset();rubble.clear();
 for(const m of meshes.values()){scene.remove(m);disposePiece(m);}meshes.clear();
 seed=value>>>0;around=new Surroundings(seed);craft=createCraft(startOf(seed));force=new TankForce(seed,hull);pilot=null;auto=false;origin={x:craft.x,s:craft.s};previous={...craft};chase=new Chase(craft.yaw);stompQueued=false;trail=[];
 load(Infinity);if(!embedded)history.replaceState(null,'',`?seed=${seed}`);
 opening=withOpening?{time:0}:null;if(opening){const c=around.pieces.get('C:0,0');Object.assign(craft,{x:c.x,s:c.s,y:0});previous={...craft};}
}
/** The opening's end, or its cutting short: the craft whole, over the pit. */
function begin(){
 if(!opening)return;opening=null;playing=0;craft.y=OPENING.height;craft.events.length=0;previous={...craft};
}
function toggleAuto(){
 begin();
 auto=!auto;
 if(!auto){pilot=null;return;}
 // From wherever it is: on to the nearest chamber's middle, then exploring.
 pilot=new Pilot(seed);
 const near=[...around.pieces.values()].map(p=>({p,d:p.type==='chamber'?Math.hypot(p.x-craft.x,p.s-craft.s)-p.radius:Math.min(...p.line.slice(1).map((b,i)=>{const a=p.line[i],dx=b.x-a.x,ds=b.s-a.s,t=Math.max(0,Math.min(1,((craft.x-a.x)*dx+(craft.s-a.s)*ds)/(dx*dx+ds*ds)));return Math.hypot(a.x+dx*t-craft.x,a.s+ds*t-craft.s)-(a.width+(b.width-a.width)*t)/2;}))})).sort((a,b)=>a.d-b.d)[0].p;
 if(near.type==='chamber'){pilot.at=[near.i,near.j];return;}
 // Along this canyon, the way it is facing.
 const a=near.line[0],b=near.line.at(-1),forward=-Math.sin(craft.yaw)*(b.x-a.x)+Math.cos(craft.yaw)*(b.s-a.s)>=0,line=forward?near.line:[...near.line].reverse(),end=line.at(-1);
 pilot.way=line.filter(p=>Math.hypot(p.x-end.x,p.s-end.s)<Math.hypot(craft.x-end.x,craft.s-end.s)-15).map(({x,s})=>({x,s}));
 pilot.at=forward?near.to:[near.i,near.j];pilot.came=near.id;pilot.seen.add(near.id);pilot.solids=near.solids;
}
const KEYS={KeyW:'forward',ArrowUp:'forward',KeyS:'back',ArrowDown:'back',KeyA:'left',ArrowLeft:'left',KeyD:'right',ArrowRight:'right',KeyJ:'strafeLeft',KeyL:'strafeRight',KeyI:'up',KeyK:'down',ShiftLeft:'turbo',ShiftRight:'turbo'};
// Y: what the keys do, as in Clu's game. Any key or click puts it away.
const HELP=[
 ['FLYING','WASD OR ARROWS / FLY','J/L / STRAFE','I/K / CLIMB, DESCEND','SHIFT / HOLD TURBO','SPACE / STOMP'],
 ['TANKS','COME DOWN ON ONE / CRUSH IT, REPAIR','FLY YOUR LEGS THROUGH A BRIDGE / DROP THE TANK ON IT'],
 ['MORE','M / MAP','P / AUTOMATIC PILOT','N / NEW CANYON','O / SOUND','SHIFT+B / SAVE A PICTURE'],
 ['GAME',embedded?'ESC / HOME':'ESC / PAUSE'],
];
$('controls-help-text').textContent=controlsHelpText(HELP);
function showHelp(open){helpOpen=open;$('controls-help').hidden=!open;held.clear();stompQueued=false;}
const dismissed=new Set();
let saving=false,waiting=true,waited=0;   // for the browser to allow sound; s
const go=()=>{waiting=false;};
addEventListener('pointerdown',()=>{if(helpOpen)showHelp(false);});
addEventListener('keydown',e=>{
 if(e.metaKey||e.ctrlKey||e.altKey)return;
 const first=waiting;go();   // this key starts the opening, and does not cut it short
 if(helpOpen){e.preventDefault();if(!e.repeat){dismissed.add(e.code);sound.start();showHelp(false);}return;}
 // SHIFT+B: a picture of the game, as in Clu's. It stands still while a place for the file is chosen.
 if(e.code==='KeyB'&&e.shiftKey){e.preventDefault();if(!e.repeat&&!saving){saving=true;void saveScreenshot(()=>draw(carry/STEP,0),renderer.domElement,'Recognizer').finally(()=>{saving=false;});}return;}
 if(dismissed.has(e.code))return;   // still down from putting it away
 if(e.code==='KeyY'&&!e.repeat){showHelp(true);return;}
 if(opening&&KEYS[e.code]==='turbo'){sound.start();return;}   // SHIFT alone: perhaps for SHIFT+B
 if(first&&opening&&!['Escape','KeyO','KeyM','KeyP','KeyN'].includes(e.code)){sound.start();e.preventDefault();return;}
 if(opening&&!e.repeat&&!['Escape','KeyO','KeyM','KeyP','KeyN'].includes(e.code)){begin();e.preventDefault();}
 if(KEYS[e.code]){held.add(KEYS[e.code]);e.preventDefault();if(auto)toggleAuto();}
 if(e.repeat)return;
 sound.start();if(e.code==='KeyO')sound.mute();if(e.code==='KeyP')toggleAuto();if(e.code==='KeyM')showMap=!showMap;if(e.code==='KeyN')start(randomSeed());if(e.code==='Escape'){if(embedded)window.parent.postMessage({type:'canyon-home'},location.origin);else paused=!paused;}if(e.code==='Space'){e.preventDefault();if(auto)toggleAuto();stompQueued=true;}
});
addEventListener('keyup',e=>{held.delete(KEYS[e.code]);dismissed.delete(e.code);});addEventListener('blur',()=>{held.clear();dismissed.clear();});addEventListener('pointerdown',()=>{go();sound.start();});document.addEventListener('visibilitychange',()=>{if(document.hidden)music.hold();});
const axis=(a,b)=>(held.has(a)?1:0)-(held.has(b)?1:0);
function step(){
 previous={...craft};
 if(opening){
  opening.time+=STEP;   // only the music is heard: the film's sound of the parts has the engine under it
  craft.y=risen(opening.time).y;
  if(opening.time>=OPENING.seconds)begin();return;
 }
 fly(around,craft,auto?pilot.steer(craft):{throttle:axis('forward','back'),steer:axis('right','left'),strafe:axis('strafeRight','strafeLeft'),lift:axis('up','down'),turbo:held.has('turbo'),stomp:stompQueued},STEP);
 stompQueued=false;playing+=STEP;
 rubble.step(around,craft,force,STEP);
 force.step(around,craft,STEP);
 shards.step(around,craft,STEP);
 for(const e of force.events.splice(0)){sound.distant(e,craft);tankView.event(e,origin,around);}
 for(const e of rubble.events.splice(0))sound.distant(e,craft);
 for(const e of craft.events.splice(0)){
  if(e.type==='slice')for(const p of e.at)tankView.fragments.spawn({x:p.x-origin.x,y:p.y,s:p.s-origin.s});
  sound.event(e);if(e.type==='lost')tankView.lost(craft,origin,camera);
  if(e.type==='again'){   // a new craft, in the last chamber
   previous={...craft};chase.reset(craft.yaw);trail=[];load(Infinity);if(auto){pilot=new Pilot(seed);pilot.at=[...craft.haven];}
  }
 }
 sound.step(craft,passed(around,craft),craft.turboRemaining>0,STEP);
 if(!trail.length||Math.hypot(trail.at(-1).x-craft.x,trail.at(-1).s-craft.s)>30)trail.push({x:craft.x,s:craft.s});
}
const p=new T.Vector3(),look=new T.Vector3(),forward=new T.Vector3();
function draw(alpha,dt){
 const turn=(a,b)=>a+Math.atan2(Math.sin(b-a),Math.cos(b-a))*alpha,x=previous.x+(craft.x-previous.x)*alpha,s=previous.s+(craft.s-previous.s)*alpha,y=previous.y+(craft.y-previous.y)*alpha,yaw=turn(previous.yaw,craft.yaw);
 if(Math.hypot(craft.x-origin.x,craft.s-origin.s)>1500){origin={x:craft.x,s:craft.s};for(const m of meshes.values())place(m);shadows.invalidate();tankView.moved();}
 p.set(x-origin.x,y,-(s-origin.s));model.position.copy(p);model.rotation.set(craft.pitch,yaw,craft.roll,'YXZ');
 if(opening){model.rotation.y+=risen(opening.time).turn;poseOpening(craftModel,opening.time,seed);}
 else poseCraft(craftModel,shards,alpha,craft.fold);
 const c=chase.update(around,{x,s,y,yaw},dt),shake=craft.hit>0?craft.hit**2*.9:0,jolt=()=>(Math.random()-.5)*shake;
 camera.position.set(c.x-origin.x+jolt(),c.y+jolt(),-(c.s-origin.s)+jolt());
 forward.set(-c.bx,0,c.bs);look.copy(p).addScaledVector(forward,CAMERA.ahead);look.y=y+5;if(opening)openingView(opening.time,p,yaw,{position:camera.position.clone(),look:look.clone()},camera.position,look);camera.lookAt(look);
 if(opening)stageCraft(craftModel,openingLit(opening.time),openingLight(yaw),camera);else if(craftModel.stage.value)stageCraft(craftModel,0);
 if(rubbleView.update(rubble,meshes,origin,alpha))shadows.invalidate();
 tankView.update(force,origin,dt);if(opening)tankView.dot.hide();else tankView.sight({...craft,x,y,s},force,around,origin,camera);shadows.update(p,forward);
 renderer.render(scene,camera);if(tankView.glows||frames<3)glow.render(scene,camera);   // at first too, to have its shaders ready
}
function hud(){
 $('status').textContent=[auto&&'AUTOMATIC PILOT',sound.muted&&'SOUND OFF',paused&&'PAUSED',craft.lost?'RECOGNIZER LOST':craft.apart?.gather&&'RE-FORMING'].filter(Boolean).join('\n');
 $('turbo').classList.toggle('boosting',craft.turboRemaining>0);$('turbo-fill').style.transform=`scaleX(${turboCharge(craft)})`;
 $('health').classList.toggle('low',craft.health<.35);$('health-fill').style.transform=`scaleX(${craft.lost?0:craft.health})`;
 const asking=waiting&&waited>.4&&!helpOpen;$('controls-prompt').textContent=asking?'PRESS ANY KEY':'Y / CONTROLS';
 $('controls-prompt').hidden=!asking&&(!!opening||helpOpen||playing>5);
 const map=$('map');map.hidden=!showMap;if(!showMap)return;
 const g=map.getContext('2d'),w=map.width,k=w/3400,X=v=>w/2+(v.x-craft.x)*k,Y=v=>w/2-(v.s-craft.s)*k;
 g.clearRect(0,0,w,w);g.strokeStyle='#4d86c8';g.lineCap=g.lineJoin='round';
 for(const q of around.pieces.values()){
  if(q.type==='chamber'){g.lineWidth=1.5;g.beginPath();g.arc(X(q),Y(q),q.radius*k,0,7);g.stroke();continue;}
  for(const side of [q.left,q.right]){g.lineWidth=1.5;g.beginPath();side.forEach((v,i)=>i?g.lineTo(X(v),Y(v)):g.moveTo(X(v),Y(v)));g.stroke();}
 }
 g.strokeStyle='#ff8a3c';g.lineWidth=2;g.beginPath();trail.slice(-400).forEach((v,i)=>i?g.lineTo(X(v),Y(v)):g.moveTo(X(v),Y(v)));g.stroke();
 g.fillStyle='#ff4a30';for(const t of force.tanks.values())if(!t.wreck)g.fillRect(X(t)-3,Y(t)-3,6,6);
 g.save();g.translate(w/2,w/2);g.rotate(-craft.yaw);g.fillStyle='#fff';g.beginPath();g.moveTo(0,-9);g.lineTo(6,6);g.lineTo(-6,6);g.fill();g.restore();
}
const query=new URLSearchParams(location.search),wanted=query.get('seed');
// Out of Clu's maze (src/ui/canyon-panel.js): it waits, unseen, for the craft's place, and goes on from there.
let arriving=embedded&&query.get('from')==='maze';
start(wanted===null?randomSeed():Number(wanted),!arriving);
if(arriving)addEventListener('message',event=>{
 if(event.origin!==location.origin||event.source!==window.parent||event.data?.type!=='canyon-arrive'||!arriving)return;
 arriving=false;const {held:keys=[],health=1,view,...state}=event.data.state;Object.assign(craft,state,{health});previous={...craft};origin={x:craft.x,s:craft.s};for(const m of meshes.values())place(m);
 chase.reset(view??craft.yaw);load(Infinity);shadows.invalidate();for(const code of keys)if(KEYS[code])held.add(KEYS[code]);
 playing=0;waiting=false;last=performance.now();carry=0;void sound.start();
});
// The opening is not begun in silence: opened by its own address, a browser holds all sound
// back until a key or click, so the first frame stands until then. From the menu it plays at once.
if(!arriving){void sound.start();if(!sound.context)waiting=false;}
let last=performance.now(),carry=0;
renderer.setAnimationLoop(now=>{
 const dt=Math.min(.1,(now-last)/1000);last=now;
 if(arriving){if(frames>=ARRIVAL_FRAMES)return;if(frames===ARRIVAL_FRAMES-1)window.parent.postMessage({type:'canyon-ready'},location.origin);}
 if(waiting&&(!opening||sound.context?.state==='running'))go();
 if(waiting)waited+=dt;
 const still=paused||helpOpen||waiting||saving;
 if(!still){carry+=dt;while(carry>=STEP){step();carry-=STEP;}}
 // One new piece a frame, far ahead in the dark, so that making them is never felt.
 if(frames++%6===0)load(1);
 draw(carry/STEP,still?0:dt);sound.engine(craft,craft.turboRemaining>0,still||!!opening);music.update(opening?'opening':'flying',runs,still,dt);if(frames%10===0)hud();
});
if(import.meta.env.DEV)window.__canyon={get craft(){return craft;},get around(){return around;},get pilot(){return pilot;},renderer,toggleAuto,start,load,sound,music,camera,craftModel,shards,rubble,tankView,get force(){return force;},get chase(){return chase;},
 get opening(){return opening;},get waiting(){return waiting;},begin,place(v){begin();Object.assign(craft,v);previous={...craft};chase.reset(craft.yaw);load(Infinity);}};
