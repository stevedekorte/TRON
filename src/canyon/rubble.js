// What falls when a Recognizer goes through a bridge (bridges.js): the section from between its
// legs, whole, and the bits the legs knock out, as rigid bodies (rendering/debris.js). A tank on
// the section goes down with it, and one underneath is struck by it. What has come down stays, and
// is given to the flight as something to pass over. World coordinates: x, y up, z = -s. No drawing.
import * as T from 'three';
import {DebrisBody} from '../rendering/debris.js';
import {groundOf} from './shards.js';
import {areaOf,inside,middleOf,meetsBody,SLICE} from './bridges.js';
import {TANKS,alongRun,placeOn,partOf,runLength} from './tanks.js';

export const RUBBLE=Object.freeze({
 gravity:22,drag:.04,substeps:2,near:45,most:140,    // m round the cut where walls count; bodies at once, the oldest go first
 whole:Object.freeze({carry:.07,turn:.22}),          // of the craft's speed; rad/s
 bits:Object.freeze({carry:.45,out:7,up:3,turn:4}),  // and m/s
 highest:4,                                          // no more than this is to be passed over, m
});
const up=new T.Vector3(0,1,0),v=new T.Vector3();
export class Rubble{
 /** `random`: () => 0 to 1, for how the pieces are thrown. */
 constructor(random=Math.random){Object.assign(this,{random,items:[],cuts:[],events:[],count:0});}
 clear(){this.items=[];this.cuts=[];this.events=[];}
 add(around,e,force,cut){
  this.cuts.push(cut);
  const ground=groundOf(around,cut.centre,RUBBLE.near),r=this.random,any=()=>r()*2-1,{way,speed}=cut,items=[];
  for(const f of cut.fallen){
   const m=middleOf(f.points),half=(f.y1-f.y0)/2,K=f.whole?RUBBLE.whole:RUBBLE.bits;
   const points=f.points.flatMap(p=>[-half,half].map(y=>[p.x-m.x,y,-(p.s-m.s)])),position=new T.Vector3(m.x,f.y0+half,-m.s);
   const velocity=new T.Vector3(way.x,0,-way.s).multiplyScalar(speed*K.carry*(f.whole?1:.5+r()));
   if(!f.whole)velocity.add(v.set(any()*K.out,any()*K.up,any()*K.out));
   const body=new DebrisBody({points,position,quaternion:new T.Quaternion(),velocity,spin:new T.Vector3(any(),any()*.4,any()).multiplyScalar(K.turn)});
   items.push({id:++this.count,piece:cut.piece.id,tint:cut.piece.tint,outline:f.points.map(p=>({x:p.x-m.x,s:p.s-m.s})),half,points:f.points,whole:f.whole,delay:f.delay,radius:Math.sqrt(areaOf(f.points)/Math.PI),
    body,ground,landed:false,rest:null,position:position.clone(),quaternion:new T.Quaternion(),before:{position:position.clone(),quaternion:new T.Quaternion()}});
  }
  this.items.push(...items);if(this.items.length>RUBBLE.most)this.items.splice(0,this.items.length-RUBBLE.most);
  // The tanks on it.
  for(const t of [...force.tanks.values()]){
   if(t.falling||t.piece!==cut.piece.id||Math.abs(t.y-cut.bridge.y1)>.1)continue;
   if(!inside(cut.bridge.points,t.x,t.s)){keepOn(t,cut.piece);continue;}   // on a ledge: the way across may be gone
   const under=items.find(i=>inside(i.points,t.x,t.s)),rammed=cut.body||t.y+TANKS.size.height>e.y+SLICE.body;
   if(under?.whole&&!rammed){t.falling=under;t.speed=0;t.fell={place:new T.Vector3(t.x,t.y,-t.s).sub(under.body.position),turn:new T.Quaternion().setFromAxisAngle(up,t.yaw)};}
   else if(under)force.crush(e,t);
   else keepOn(t,cut.piece);
  }
 }
 step(around,e,force,dt){
  for(const cut of around.cuts.splice(0))this.add(around,e,force,cut);
  this.items=this.items.filter(i=>around.pieces.has(i.piece));
  const world={gravity:RUBBLE.gravity,drag:RUBBLE.drag,ground:null};
  for(const i of this.items){
   const {body}=i;i.before.position.copy(i.position);i.before.quaternion.copy(i.quaternion);
   if(i.delay>0){i.delay-=dt;continue;}
   if(body.still)continue;
   world.ground=i.ground;const falling=body.velocity.y;
   for(let k=0;k<RUBBLE.substeps;k++){
    body.step(dt/RUBBLE.substeps,world);
    // Coming down on the floor, not brushing a wall on the way.
    if(!i.landed&&body.contacts.some(c=>c.out.y>.7)){i.landed=true;if(i.whole)this.events.push({type:'land',x:body.position.x,s:-body.position.z,y:body.position.y,strength:Math.min(1,-falling/20)});}
   }
   body.origin(i.position);i.quaternion.copy(body.quaternion);
   if(i.whole&&!i.landed&&falling<-4)for(const t of [...force.tanks.values()]){
    const over=i.position.y-i.half-t.y;if(!t.falling&&over>0&&over<TANKS.size.height&&Math.hypot(t.x-i.position.x,t.s+i.position.z)<i.radius+TANKS.size.halfWidth*.5)force.crush(e,t);
   }
   if(i.landed){let top=0;for(const p of body.points)top=Math.max(top,v.copy(p).applyQuaternion(body.quaternion).y+body.position.y);i.rest={x:body.position.x,s:-body.position.z,radius:i.radius,top:Math.min(RUBBLE.highest,top)};}
  }
  for(const t of [...force.tanks.values()]){
   const i=t.falling;if(!i)continue;
   v.copy(t.fell.place).applyQuaternion(i.quaternion).add(i.position);t.x=v.x;t.y=v.y;t.s=-v.z;(t.tumble??=new T.Quaternion()).copy(i.quaternion).multiply(t.fell.turn);
   if(i.landed||!this.items.includes(i))force.crush(e,t);
  }
  around.rubble=this.items.filter(i=>i.rest).map(i=>i.rest);
 }
}
/** After a cut a tank drives no farther than what is left of the bridge, and the ledges, carry it. */
function keepOn(t,piece){
 if(!t.run)return;
 const decks=piece.solids.filter(b=>(b.bridge||b.ledge)&&Math.abs(b.y1-t.y)<.1),half=TANKS.size.halfLength,end=runLength(t.run),here=alongRun(t.run,t).on,step=.25;
 const carried=on=>{const {x,s,ux,us}=placeOn(t.run,on);return [-half,0,half].every(d=>decks.some(b=>inside(b.points,x+ux*d,s+us*d)));};
 let from=here,to=here;while(from-step>=0&&carried(from-step))from-=step;while(to+step<=end&&carried(to+step))to+=step;
 t.run=partOf(t.run,from,to);t.on=here-from;
}
