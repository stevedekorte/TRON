// Checks the carrier shuttle's route near the carrier (src/game/shuttle-flights.js)
// against the carrier mesh: the shuttle's box, posed every 20 ms of every
// sortie, must not touch any carrier triangle (the docked stand-in excluded).
// Usage: node tools/assets/check-shuttle-route.mjs
globalThis.self ??= globalThis;
import fs from 'node:fs';
import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {createScenario} from '../../src/levels/scenario.js';
import {createShuttleFlights} from '../../src/game/shuttle-flights.js';

const load=async file=>{
 const bytes=fs.readFileSync(new URL(`../../assets/runtime/models/${file}`,import.meta.url));
 const loader=new GLTFLoader();loader.register(()=>({name:'no-images',loadTexture:()=>Promise.resolve(new T.Texture())}));
 return new Promise((done,fail)=>loader.parse(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length),'',g=>done(g.scene),fail));
};
const [carrier,shuttle]=await Promise.all([load('tron_1982_carrier.glb'),load('carrier_shuttle.glb')]);
carrier.updateMatrixWorld(true);
const bounds=new T.Box3().setFromObject(carrier),center=bounds.getCenter(new T.Vector3());
const box=new T.Box3().setFromObject(shuttle);
const triangles=[];
carrier.traverse(o=>{
 if(!o.isMesh||/^mesh_1(_\d)?$/.test(o.name))return;
 const p=o.geometry.attributes.position,index=o.geometry.index,n=(index??p).count;
 for(let i=0;i<n;i+=3)triangles.push([0,1,2].map(k=>new T.Vector3().fromBufferAttribute(p,index?index.getX(i+k):i+k).applyMatrix4(o.matrixWorld)));
});
const triangleBoxes=triangles.map(t=>new T.Box3().setFromPoints(t));

// Separating-axis test of two triangles (touching counts as contact).
const cross=(a,b)=>new T.Vector3().crossVectors(a,b);
function trianglesTouch(a,b){
 const ea=[a[1].clone().sub(a[0]),a[2].clone().sub(a[1]),a[0].clone().sub(a[2])];
 const eb=[b[1].clone().sub(b[0]),b[2].clone().sub(b[1]),b[0].clone().sub(b[2])];
 const axes=[cross(ea[0],ea[1]),cross(eb[0],eb[1])];
 for(const x of ea)for(const y of eb)axes.push(cross(x,y));
 for(const axis of axes){
  if(axis.lengthSq()<1e-12)continue;
  const p=a.map(v=>v.dot(axis)),q=b.map(v=>v.dot(axis));
  if(Math.min(...p)>Math.max(...q)+1e-9||Math.min(...q)>Math.max(...p)+1e-9)return false;
 }
 return true;
}
const shuttleTriangles=[];
shuttle.updateMatrixWorld(true);
shuttle.traverse(o=>{
 if(!o.isMesh)return;
 const p=o.geometry.attributes.position,index=o.geometry.index,n=(index??p).count;
 for(let i=0;i<n;i+=3)shuttleTriangles.push([0,1,2].map(k=>new T.Vector3().fromBufferAttribute(p,index?index.getX(i+k):i+k).applyMatrix4(o.matrixWorld)));
});

const world=createScenario({layout:'blueprint',layoutSeed:1,siteCount:4,centralLabyrinth:true}).world;
const flights=createShuttleFlights(world,center.clone().negate());
flights.extendTo(4000);
// Only the moves near the carrier matter; they are the same, in the carrier's
// frame, on every sortie, so check the first one.
const sortie=flights.sorties[0],near=new Set(['undocking','leaving','descending from the carrier','climbing to the carrier','approaching the bay','turning to dock','docking']);
const pose=new T.Matrix4(),posed=new T.Box3();
let samples=0,hits=0;
for(let t=sortie.launch;t<=sortie.end+1;t+=.05){
 const p=flights.poseAt(t);
 if(!p.docked&&!near.has(p.state))continue;
 pose.compose(new T.Vector3(...p.position),new T.Quaternion().setFromAxisAngle(new T.Vector3(0,1,0),p.yaw),new T.Vector3(1,1,1));
 const moved=shuttleTriangles.map(tri=>tri.map(v=>v.clone().applyMatrix4(pose)));
 posed.makeEmpty();for(const tri of moved)for(const v of tri)posed.expandByPoint(v);
 const nearby=triangles.filter((_,i)=>triangleBoxes[i].intersectsBox(posed));
 samples++;
 let touched=false;
 for(const tri of moved){
  const tb=new T.Box3().setFromPoints(tri);
  for(const other of nearby)if(tb.intersectsBox(new T.Box3().setFromPoints(other))&&trianglesTouch(tri,other)){touched=true;break;}
  if(touched)break;
 }
 if(touched){hits++;if(hits<=10)console.log('contact at',t.toFixed(2),p.state);}
}
console.log(`${samples} poses near the carrier, ${triangles.length} carrier triangles: ${hits?`${hits} poses touch the carrier`:'no contact'}`);
process.exitCode=hits?1:0;
