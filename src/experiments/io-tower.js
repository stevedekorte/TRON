// The I/O tower beside the film's shots of it, ray cast from the film's own cameras (io-tower.html).
// First every ray's surface is found; then lines are drawn where neighbouring rays meet different ones.
import * as T from 'three';
import {csgKernelGLSL} from './csg-ray-kernel.js';
import {compileCsgModel} from './csg-compile.js';
import {ioTowerParts,IO_TOWER,IO_TOWER_BOUNDS} from './io-tower-model.js';
import canyonUrl from '../../references/film/images/IO tower/0-57-38 canyon.png?url';
import sideUrl from '../../references/film/images/IO tower/1-07-36 side.png?url';
import arenaUrl from '../../references/film/images/IO tower/0-42-29 arena entrance.png?url';

// Cameras fitted to the stills (NOTES.md). `turn`: the tower's, rad; `at`: its top's middle back from the camera, right, up and
// towards it; the camera's pitch, yaw and roll; focal length, vanishing centre and size of the picture, pixels. `foot`: the ground's
// height where the tower stands deeper than in the canyon. Flat colours, the Arena's measured in the still, the others by eye:
// [sky, inside, fin's left, front edges, outside, tops, undersides, shelf's edge, lines, beam]; `line`: their width, pixels.
const SHOTS=[
 {name:'Canyon',what:'0:57:38, from the canyon',url:canyonUrl,turn:.7981,at:[-.6467,1.1832,-5.7774],camera:[.13552,.01724,.00096],focal:4141.3,centre:[875.5,648.7],size:[1500,1190],foot:-1,colors:['#2b2b2e','#5c7488','#29292c','#29292c','#29292c','#5c7488','#29292c','#a9aee8','#a9aee8','#f0261f'],line:4.6},
 {name:'Side',what:'1:07:36, from the side; painted',url:sideUrl,turn:1.2942,at:[-.847,.6056,-5.73],camera:[.1059,0,0],focal:5291,centre:[1173,326],size:[1500,1066],foot:.551,colors:['#3a3a62','#6a6f95','#4b5278','#242338','#26253a','#8a8bb0','#1e1e2e','#9a98b8','#b3a3cc','#6cc8ff'],line:5.4},
 {name:'Arena',what:'0:42:29, from the way into the arena',url:arenaUrl,turn:1.435,at:[-2.2773,.5197,-7.6851],camera:[-.0135,0,0],focal:4160.4,centre:[1617,842],size:[1000,1172],foot:.552,colors:['#171717','#5d777e','#32454f','#171717','#171717','#5d777e','#161a1c','#5a6974','#32454f','#ff2524'],line:0,glow:0,soft:.0065},
];
const ARENA=SHOTS[2];   // the tower's own colours; each shot's instead with the button
const VERTEX='void main(){gl_Position=vec4(position.xy,0.,1.);}';
const {beam,fin,height}=IO_TOWER,shelf=height-IO_TOWER.shelfDown,n=v=>v.toFixed(6);
const trace=`
uniform vec3 eye,right,up,ahead;uniform vec2 centre,size,pixels;uniform float focal,foot;
struct Hit {float t;vec3 n;int material;};
Hit emptyHit(){return Hit(1e6,vec3(0.,1.,0.),0);}
${csgKernelGLSL}
${compileCsgModel(ioTowerParts,{name:'towerHit',bounds:IO_TOWER_BOUNDS})}
void main(){
 vec2 p=gl_FragCoord.xy/pixels*size;p.y=size.y-p.y;
 vec3 rd=normalize(ahead*focal+right*(p.x-centre.x)+up*(centre.y-p.y));
 Hit h=towerHit(eye,rd);float face=0.;
 if(h.material!=0&&eye.y+rd.y*h.t<foot)h=emptyHit();   // in the ground
 if(h.material!=0){
  vec3 q=eye+rd*h.t,n=h.n;bool onShelf=abs(q.y-${n(shelf-IO_TOWER.shelfThick/2)})<${n(IO_TOWER.shelfThick/2+.0015)}&&q.z<${n(IO_TOWER.shelfEdge+.002)};
  // 1 inside, 2 the fin's sides, 3 the slanting front, 4 outside, 5 tops, 6 undersides, 7 the shelf's edge; .5 more to the right of the fin.
  if(n.y>.99)face=onShelf?5.2:5.;else if(n.y<-.99)face=onShelf?6.2:6.;
  else if(n.y<-.3&&n.z>.8)face=3.;
  else if(abs(n.x)>.999&&abs(q.x)<${n(fin+.001)})face=2.;
  else if(onShelf&&n.z>.999)face=7.;
  else face=dot(n.xz,vec2(q.x,q.z-(${n(1-IO_TOWER.flare*height)}+${n(IO_TOWER.flare)}*q.y)))<0.?1.:4.;
  if(face!=3.&&face!=5.&&face!=6.&&q.x>0.)face+=.5;
  if(face==3.)face+=q.x<-.2?0.:q.x>.2?.6:.3;
 }
 // The beam: where the ray passes nearest to it, if nothing is before it.
 float from=max(foot,0.);vec3 b=vec3(0.,from,${n(beam.front)}+(from-${n(height)})*${n(beam.lean)}),d=normalize(vec3(0.,1.,${n(beam.lean)})),w=eye-b;
 float k=dot(rd,d),den=max(1e-6,1.-k*k),t=(k*dot(w,d)-dot(w,rd))/den,s=max(0.,dot(w,d)+t*k);
 float away=t>0.&&t<h.t+.02?length(eye+rd*t-b-d*s):9.;
 gl_FragColor=vec4(face,h.t,away,1.);
}`;
const paint=`
uniform sampler2D rays;uniform vec3 colors[10];uniform vec2 pixels;uniform float line,scale,sky,glow,soft;
void main(){
 vec2 uv=gl_FragCoord.xy/pixels;vec4 total=vec4(0.);
 for(int a=0;a<4;a++){
  vec2 at=uv+(vec2(a%2,a/2)-.5)*.5/pixels;vec4 here=texture2D(rays,at);
  float edge=0.;if(line>0.)for(int i=0;i<12;i++){float g=float(i)*.5235988;if(abs(texture2D(rays,at+vec2(cos(g),sin(g))*line*.5*scale/pixels).x-here.x)>.05)edge+=1.;}edge=step(1.5,edge);   // a single stray ray is no edge

  int face=int(floor(here.x));vec4 c=vec4(colors[face],face==0?sky:1.);
  c=mix(c,vec4(colors[8],1.),edge);
  float core=1.-smoothstep(${n(beam.radius*.8)},${n(beam.radius)}+soft,here.z),halo=exp(-here.z*28.)*glow;
  c=mix(c,vec4(colors[9],1.),max(core,halo));total+=c*.25;
 }
 gl_FragColor=vec4(total.rgb*total.a,total.a);
}`;
const $=id=>document.getElementById(id);
class Picture{
 constructor(canvas,sky){
  this.canvas=canvas;this.renderer=new T.WebGLRenderer({canvas,alpha:true,premultipliedAlpha:true});this.renderer.outputColorSpace=T.LinearSRGBColorSpace;
  const v=()=>({value:new T.Vector3()});
  this.u={eye:v(),right:v(),up:v(),ahead:v(),centre:{value:new T.Vector2()},size:{value:new T.Vector2()},pixels:{value:new T.Vector2()},focal:{value:1},foot:{value:-1}};
  this.rays=new T.WebGLRenderTarget(4,4,{type:T.FloatType,minFilter:T.NearestFilter,magFilter:T.NearestFilter,depthBuffer:false});
  this.p={rays:{value:this.rays.texture},colors:{value:Array.from({length:10},()=>new T.Vector3())},pixels:{value:new T.Vector2()},line:{value:0},scale:{value:1},sky:{value:sky},glow:{value:0},soft:{value:0}};
  const full=(uniforms,fragmentShader)=>{const s=new T.Scene();const m=new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({uniforms,vertexShader:VERTEX,fragmentShader,depthTest:false,depthWrite:false,blending:T.NoBlending}));m.frustumCulled=false;s.add(m);return s;};
  this.first=full(this.u,trace);this.second=full(this.p,paint);this.camera=new T.Camera();
 }
 draw(shot,turn,paints){
  const box=this.canvas.parentElement.getBoundingClientRect();if(!box.width)return;   // not shown
  const [W,H]=shot.size,k=Math.min(box.width/W,box.height/H),w=Math.max(2,Math.round(W*k)),h=Math.max(2,Math.round(H*k)),dpr=Math.min(2,devicePixelRatio);
  this.renderer.setPixelRatio(dpr);this.renderer.setSize(w,h);const real=this.renderer.getDrawingBufferSize(new T.Vector2());this.rays.setSize(real.x*2,real.y*2);
  const [pitch,yaw,roll]=shot.camera,U=new T.Vector3(0,1,0),back=new T.Quaternion().setFromAxisAngle(U,-shot.turn);
  const F=new T.Vector3(-Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),-Math.cos(yaw)*Math.cos(pitch)),side=new T.Vector3(Math.cos(yaw),0,-Math.sin(yaw)),over=side.clone().cross(F);
  const R=side.clone().multiplyScalar(Math.cos(roll)).addScaledVector(over,Math.sin(roll)),V=over.clone().multiplyScalar(Math.cos(roll)).addScaledVector(side,-Math.sin(roll)),eye=new T.Vector3(...shot.at).negate();
  for(const v of [F,R,V,eye])v.applyQuaternion(back);eye.y+=IO_TOWER.height;
  if(turn.yaw||turn.pitch||turn.near!==1){
   const about=new T.Vector3(0,.6,.4),q=new T.Quaternion().setFromAxisAngle(U,turn.yaw).multiply(new T.Quaternion().setFromAxisAngle(R,turn.pitch));
   eye.sub(about).applyQuaternion(q).divideScalar(turn.near).add(about);for(const v of [R,F,V])v.applyQuaternion(q);
  }
  const {u,p}=this;u.eye.value.copy(eye);u.right.value.copy(R);u.up.value.copy(V);u.ahead.value.copy(F);u.focal.value=shot.focal;u.foot.value=shot.foot;u.centre.value.set(...shot.centre);u.size.value.set(W,H);u.pixels.value.copy(real).multiplyScalar(2);
  p.pixels.value.copy(real);p.line.value=paints.line;p.glow.value=paints.glow??.35;p.soft.value=paints.soft??0;p.scale.value=real.x/W;paints.colors.forEach((k,i)=>{const n=parseInt(k.slice(1),16);p.colors.value[i].set(n>>16,n>>8&255,n&255).divideScalar(255);});
  this.renderer.setRenderTarget(this.rays);this.renderer.render(this.first,this.camera);this.renderer.setRenderTarget(null);this.renderer.render(this.second,this.camera);
 }
}
const view=new Picture($('view'),1),over=new Picture($('over'),0),film={yaw:0,pitch:0,near:1};
let shot=ARENA,turn={...film},due=true,own=false;
function fit(){const img=$('still'),box=img.parentElement.getBoundingClientRect(),[W,H]=shot.size,k=Math.min(box.width/W,box.height/H);img.style.width=`${Math.round(W*k)}px`;img.style.height=`${Math.round(H*k)}px`;due=true;}
function show(next){shot=next;turn={...film};$('still').src=shot.url;$('what').textContent=`The film, ${shot.what}, with the model ray cast over it. Drag to turn the model, scroll to move nearer.`;[...$('shots').children].forEach((b,i)=>b.setAttribute('aria-pressed',SHOTS[i]===shot));fit();}
for(const s of SHOTS){const b=document.createElement('button');b.textContent=s.name;b.onclick=()=>show(s);$('shots').append(b);}
$('back').onclick=()=>{turn={...film};due=true;};$('mix').oninput=e=>{$('over').style.opacity=$('much').value=e.target.value;};
$('both').onclick=()=>{$('both').setAttribute('aria-pressed',document.body.classList.toggle('both'));fit();};
$('own').onclick=()=>{own=!own;$('own').setAttribute('aria-pressed',own);due=true;};
let held=null;
for(const canvas of [$('view'),$('over')]){
canvas.addEventListener('pointerdown',e=>{held=[e.clientX,e.clientY];canvas.setPointerCapture(e.pointerId);});
canvas.addEventListener('pointermove',e=>{if(!held)return;turn.yaw-=(e.clientX-held[0])*.006;turn.pitch=Math.max(-1.4,Math.min(.6,turn.pitch-(e.clientY-held[1])*.006));held=[e.clientX,e.clientY];due=true;});
for(const k of ['pointerup','pointercancel'])canvas.addEventListener(k,()=>{held=null;});
canvas.addEventListener('wheel',e=>{e.preventDefault();turn.near=Math.max(.3,Math.min(4,turn.near*Math.exp(-e.deltaY*.0015)));due=true;},{passive:false});
}
addEventListener('resize',fit);
show(ARENA);
(function frame(){if(due){due=false;const paints=own?shot:ARENA;view.draw(shot,turn,paints);over.draw(shot,turn,paints);}requestAnimationFrame(frame);})();
