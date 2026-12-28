// Bit in Clu's game (src/simulation/bit-guide.js decides where it goes). The model, colours
// and animation are those of the Bit program (public/bit, by ControllingTransmission, MIT):
// at rest two spiky solids, one swelling and shrinking inside the other, turn and pulse; for
// "yes" a gold octahedron swells out of it, for "no" a red spiked ball.
import * as T from 'three';
import {OBJLoader} from 'three/addons/loaders/OBJLoader.js';
import idle1 from '../../assets/runtime/models/bit/bit_idle_1.obj?url';
import idle2 from '../../assets/runtime/models/bit/bit_idle_2.obj?url';
import yes from '../../assets/runtime/models/bit/bit_yes.obj?url';
import no from '../../assets/runtime/models/bit/bit_no.obj?url';
import {BIT} from '../simulation/bit-guide.js';

// Its size is the film's (6:36): 118 pixels across beside a stooping Clu of 725, so about 0.29 m
// if he stands 1.85 m tall. That is small from the tank, so from afar a faint glow helps
// to find it. Near the camera there is none, and its faces are lit apart, so that its shape shows.
const LOOK=Object.freeze({radius:.145,waitingRate:2.6,jitterMeters:.12,appearSeconds:.25,glowRadius:.75,glow:.5,glowFrom:18,glowFull:45,colours:Object.freeze({idle:0xc8c8ff,yes:0xedb354,no:0xed1414})});

function glowTexture(){
 const n=64,data=new Uint8Array(n*n*4);
 for(let y=0;y<n;y++)for(let x=0;x<n;x++){
  const r=Math.min(1,Math.hypot(x-n/2+.5,y-n/2+.5)/(n/2)),v=Math.round(255*(1-r)**2.5),i=(y*n+x)*4;
  data[i]=data[i+1]=data[i+2]=v;data[i+3]=255;
 }
 const t=new T.DataTexture(data,n,n);t.magFilter=t.minFilter=T.LinearFilter;t.needsUpdate=true;return t;
}

export class BitGuide{
 constructor(scene){
  this.root=new T.Group();this.root.name='Bit';this.root.visible=false;scene.add(this.root);
  this.spin=new T.Group();this.parts={};this.clock=0;this.pulse=0;this.root.add(this.spin);
 }
 static async create(scene){
  const guide=new BitGuide(scene),loader=new OBJLoader();
  const material=(colour,glow)=>new T.MeshPhongMaterial({color:colour,emissive:colour,emissiveIntensity:glow,flatShading:true,shininess:50,fog:false});
  const materials={idle:material(LOOK.colours.idle,.12),yes:material(LOOK.colours.yes,.22),no:material(LOOK.colours.no,.3)};
  const models=await Promise.all([idle1,idle2,yes,no].map(url=>loader.loadAsync(url)));
  // The program's own proportions: its models are 30 units in radius at a scale of .03, or .02 for the answers.
  const add=(name,object,kind,scale,parent)=>{
   object.traverse(o=>{if(o.isMesh){for(const m of [].concat(o.material))m.dispose();o.material=materials[kind];}});
   object.scale.setScalar(scale/.9*LOOK.radius);
   const holder=new T.Group();holder.add(object);parent.add(holder);guide.parts[name]=holder;
  };
  add('idle1',models[0],'idle',.03,guide.spin);add('idle2',models[1],'idle',.03,guide.spin);models[1].rotation.x=Math.PI/2;
  add('yes',models[2],'yes',.02,guide.root);add('no',models[3],'no',.02,guide.root);models[3].rotation.x=Math.PI/4;
  guide.glow=new T.Sprite(new T.SpriteMaterial({map:glowTexture(),blending:T.AdditiveBlending,transparent:true,depthWrite:false,opacity:LOOK.glow}));
  guide.glow.scale.setScalar(LOOK.glowRadius*2);guide.root.add(guide.glow);
  return guide;
 }
 update(run,previous,alpha,dt,visible=true,camera=null){
  const bit=run.bit;this.root.visible=visible&&!!bit&&!!this.parts.idle1;
  if(!this.root.visible)return;
  const old=previous?.bit??bit,mix=(a,b)=>a+(b-a)*alpha,t=this.clock+=dt;
  this.root.position.set(mix(old.x,bit.x),mix(old.y,bit.y),-mix(old.s,bit.s));
  // It swells into being, and shrinks as it flies off.
  const appear=bit.phase==='greet'||bit.phase==='ask'&&bit.fresh?Math.min(1,(run.time-bit.since)/LOOK.appearSeconds):1;
  this.root.scale.setScalar(Math.max(.001,appear*(2-appear)*(1-(bit.leaving??0))));
  // Listening and thinking it pulses faster; not knowing, it jitters on the spot.
  const lively=bit.phase==='ask'&&bit.waiting?LOOK.waitingRate:1,unsure=(run.time-(bit.unsureAt??-Infinity))/BIT.unsureSeconds;
  if(unsure>=0&&unsure<1){const a=LOOK.jitterMeters*Math.sin(Math.PI*unsure);this.root.position.x+=a*Math.sin(t*71);this.root.position.y+=a*Math.sin(t*83+1);this.root.position.z+=a*Math.sin(t*61+2);}
  this.pulse+=dt*lively;
  this.spin.rotation.y+=1.68*lively*dt*Math.sin(t*3);this.spin.rotation.x+=1.68*lively*dt*Math.cos(t*3);
  const said=(run.time-bit.answeredAt)/(bit.answerFor??BIT.answerSeconds),speaking=said>=0&&said<1;
  const shrink=speaking?Math.cos(said*Math.PI)**2*.9+.1:1;
  this.spin.scale.setScalar((1+.03*Math.sin(t*10))*shrink);
  this.parts.idle2.scale.setScalar(.1+1.1*Math.sin(this.pulse*1.9)**2);
  const far=camera?T.MathUtils.smoothstep(camera.position.distanceTo(this.root.position),LOOK.glowFrom,LOOK.glowFull):1;
  this.glow.material.opacity=LOOK.glow*far;this.glow.visible=far>0;
  this.glow.material.color.setHex(speaking?LOOK.colours[bit.answer]:LOOK.colours.idle);
  for(const word of ['yes','no']){
   const part=this.parts[word];part.visible=speaking&&bit.answer===word;
   if(part.visible)part.scale.setScalar(.1+Math.sin(said*Math.PI)*1.5);
  }
 }
 dispose(){this.glow?.material.map.dispose();this.root.removeFromParent();this.root.traverse(o=>{o.geometry?.dispose();for(const m of o.material?[].concat(o.material):[])m.dispose();});}
}
