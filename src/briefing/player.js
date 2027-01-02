// Draws the film's briefing on how to reach the MCP: glowing blue lines on black.
import * as T from 'three';
import {LineSegments2} from 'three/addons/lines/LineSegments2.js';
import {LineSegmentsGeometry} from 'three/addons/lines/LineSegmentsGeometry.js';
import {LineMaterial} from 'three/addons/lines/LineMaterial.js';
import {briefingLines,MCP_LINES} from './model.js';
import {BRIEFING,briefingAt} from './timeline.js';
import {picturesTime,MESSAGE} from './message.js';
import {Journey,partAt} from './journey.js';
const LOOK=Object.freeze({color:0x1a48a4,opacity:.78,width:1/800,glowScale:1/8,glowBlur:.016,glow:.8,glowColor:'#3a30ff'});   // widths: parts of the picture's width
const NAMES=['tower','cone','beam','disc'];
export class Briefing{
 /** Fills `host` (positioned, black). */
 constructor(host){
  this.host=host;this.time=0;
  this.canvas=document.createElement('canvas');this.glow=document.createElement('canvas');
  for(const c of [this.canvas,this.glow]){c.style.cssText='position:absolute;inset:0;width:100%;height:100%;pointer-events:none';host.append(c);}
  this.glow.style.mixBlendMode='screen';
  this.renderer=new T.WebGLRenderer({canvas:this.canvas,antialias:true});
  this.renderer.setClearColor(0x000000,1);
  this.scene=new T.Scene();this.camera=new T.PerspectiveCamera(50,1,1,90000);
  this.material=new LineMaterial({color:LOOK.color,transparent:true,opacity:LOOK.opacity,blending:T.CustomBlending,blendSrc:T.OneFactor,blendDst:T.OneMinusSrcColorFactor,premultipliedAlpha:true,depthTest:false,depthWrite:false});
  this.towerMaterial=this.material.clone();
  const lines=briefingLines();
  for(const name of NAMES){
   const g=new LineSegmentsGeometry().setPositions(lines[name]),mesh=new LineSegments2(g,name==='tower'?this.towerMaterial:this.material);
   mesh.frustumCulled=false;this.scene.add(mesh);this[name]=mesh;
  }
  this.resize=this.resize.bind(this);this.observer=new ResizeObserver(this.resize);this.observer.observe(host);this.resize();
 }
 /** With the pictures of the journey before the MCP. */
 static async create(host,{wreck}={}){const b=new Briefing(host);b.journey=await Journey.create(b.material,wreck);b.resize();return b;}
 resize(){
  const w=Math.max(1,this.host.clientWidth),h=Math.max(1,this.host.clientHeight);
  this.renderer.setPixelRatio(Math.min(2,devicePixelRatio));this.renderer.setSize(w,h,false);
  this.camera.aspect=w/h;
  // The film's lens across; on a tall screen the sides are cut rather than the tower made tiny.
  const narrow=Math.min(1,Math.max(.62,w/h/2.2)),across=narrow/BRIEFING.focal;
  this.camera.fov=2*Math.atan(across*h/w)*180/Math.PI;this.camera.updateProjectionMatrix();
  this.material.linewidth=this.towerMaterial.linewidth=Math.max(1,w*LOOK.width);
  this.journey?.resize(w/h,narrow,this.material.linewidth);
  this.glow.width=Math.ceil(w*LOOK.glowScale);this.glow.height=Math.ceil(h*LOOK.glowScale);
  this.glow.style.filter=`blur(${w*LOOK.glowBlur}px) brightness(${LOOK.glow})`;
  this.again?.();
 }
 get finished(){return this.time>=BRIEFING.seconds;}
 update(dt){this.draw(Math.min(BRIEFING.seconds,this.time+dt));}
 /** The pictures at a moment; black before they begin (null) and once they are over. */
 draw(t){
  this.again=()=>this.draw(t);
  this.scene.visible=t!==null&&t<BRIEFING.seconds;t??=0;this.time=t;
  const p=briefingAt(t,MCP_LINES.face),c=this.camera;
  c.position.set(0,p.eye,p.distance);c.up.set(0,1,0);c.lookAt(0,p.aim,0);c.rotateZ(p.roll);
  this.beam.visible=p.beam;this.tower.visible=p.tower>0;this.towerMaterial.opacity=LOOK.opacity*p.tower;this.disc.visible=!!p.disc;
  if(p.disc){this.disc.position.set(p.disc.across,MCP_LINES.point,0);this.disc.rotation.x=p.disc.upright;}
  this.paint(this.scene,c);
 }
 /** The picture at a moment of the whole message (message.js). */
 show(seconds){
  const part=this.journey&&partAt(seconds);if(!part){this.draw(picturesTime(seconds));return;}
  this.again=()=>this.show(seconds);const {scene,camera}=this.journey.frame(part);this.paint(scene,camera,part.light);
 }
 /** Draws each part once, unseen, so that none halts when its turn comes. */
 warm(){this.canvas.style.visibility=this.glow.style.visibility='hidden';for(const t of [...Object.values(MESSAGE.journey).filter(Number.isFinite).map(t=>t+.5),MESSAGE.picturesAt+8])this.show(t);this.show(0);this.canvas.style.visibility=this.glow.style.visibility='';}
 paint(scene,camera,light=1){
  this.canvas.style.opacity=this.glow.style.opacity=light;this.renderer.render(scene,camera);
  const g=this.glow.getContext('2d');g.globalCompositeOperation='copy';g.drawImage(this.canvas,0,0,this.glow.width,this.glow.height);
  g.globalCompositeOperation='multiply';g.fillStyle=LOOK.glowColor;g.fillRect(0,0,this.glow.width,this.glow.height);
 }
 dispose(){
  this.observer.disconnect();this.journey?.dispose();for(const n of NAMES)this[n].geometry.dispose();
  this.material.dispose();this.towerMaterial.dispose();this.renderer.dispose();this.canvas.remove();this.glow.remove();
 }
}
