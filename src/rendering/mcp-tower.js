// The MCP's tower in the big maze's courtyard (Clu's game): plinth, ramp, gate,
// the landing pad for the carrier's shuttle
// and the chamber under the tower (polygons, Astra's interior build), tower body (analytic ray caster, src/rendering/mcp-tower-raycast.js,
// or its polygon version on low-power devices) and the MCP's own beam. Only
// mazes with a `mcpTower` (src/levels/labyrinth-maze.js) get one. The plinth's
// solid parts collide as unrendered maze walls; the data transfer happens in
// the beam inside the chamber (src/simulation/data-beams.js).
import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import towerUrl from '../../assets/runtime/models/mcp_tower.glb?url';
import {createMcpTowerRaycast} from './mcp-tower-raycast.js';
import {lowPowerDevice} from './low-power.js';
import {DATA_BEAM} from '../simulation/data-beams.js';

// Tower body bounds in the model's frame, for skipping the ray-cast pass when
// the tower is off screen.
const BODY_SPHERE=new T.Sphere(new T.Vector3(0,48,0),58);

// The shuttle's landing pad (src/levels/labyrinth-maze.js SHUTTLE_PAD): a low
// slab in the tower's dark surface, pale edges, and a lit landing outline.
function createShuttlePad(pad,materials){
 const group=new T.Group();group.name='MCP shuttle pad';
 const slab=new T.Mesh(new T.BoxGeometry(pad.width,pad.height,pad.depth),materials.surface);
 slab.position.y=pad.height/2;slab.receiveShadow=true;group.add(slab);
 const edges=new T.LineSegments(new T.EdgesGeometry(slab.geometry),new T.LineBasicMaterial({color:materials.edge.color}));
 edges.position.copy(slab.position);group.add(edges);
 const w=pad.width/2-1.2,d=pad.depth/2-1.2,y=pad.height+.02;
 const outline=new T.LineLoop(new T.BufferGeometry().setFromPoints([[-w,-d],[w,-d],[w,d],[-w,d]].map(([x,z])=>new T.Vector3(x,y,z))),new T.LineBasicMaterial({color:materials.slot.emissive.clone().multiplyScalar(1.4)}));
 group.add(outline);
 group.position.set(pad.x,0,pad.z);
 return group;
}

function beamMaterial(material){
 // Sky-reaching beam: no fog, and clamped inside the far plane like the data beams.
 material.fog=false;material.toneMapped=false;
 material.onBeforeCompile=shader=>{shader.vertexShader=shader.vertexShader.replace('#include <project_vertex>','#include <project_vertex>\n gl_Position.z=min(gl_Position.z,gl_Position.w*.99999);');};
 return material;
}

// Broken plates are knocked outwards, tumble and drop, then vanish.
const BROKEN_PLATE_SECONDS=1.6;
function applyShield({shieldNode,plates},shield,time){
 if(shieldNode)shieldNode.rotation.y=shield.angle;
 plates.forEach((plate,i)=>{
  if(!plate)return;
  const {node,home,homeRotation}=plate,state=shield.plates[i];
  if(state.alive||state.brokenAt===null){node.visible=true;node.position.copy(home);node.rotation.copy(homeRotation);node.scale.setScalar(1);return;}
  const age=time-state.brokenAt;
  node.visible=age<BROKEN_PLATE_SECONDS;if(!node.visible)return;
  const out=Math.hypot(home.x,home.z)||1;
  node.position.set(home.x+home.x/out*9*age,Math.max(.3,home.y+4*age-9.8*age*age),home.z+home.z/out*9*age);
  node.rotation.set(homeRotation.x+1.7*age,homeRotation.y+.6*age,homeRotation.z+2.3*age);
  node.scale.setScalar(Math.max(.01,1-Math.max(0,age-BROKEN_PLATE_SECONDS*.6)/(BROKEN_PLATE_SECONDS*.4)));
 });
}

// The beam's colour while Clu takes its data: warm (as modelled) to blue over
// the transfer, and blue once the data is taken. A shader step re-tints each
// pixel by its brightness, so textured stripes (the nexus) turn blue too.
function tintBlue(material,beamBlue){
 const previous=material.onBeforeCompile;
 material.onBeforeCompile=(shader,renderer)=>{
  previous?.call(material,shader,renderer);
  shader.uniforms.beamBlue=beamBlue;
  shader.fragmentShader='uniform float beamBlue;\n'+shader.fragmentShader.replace('#include <dithering_fragment>',
   `{float glow=max(gl_FragColor.r,max(gl_FragColor.g,gl_FragColor.b));
    vec3 blue=glow*vec3(.32,.62,1.)+vec3(.0,.04,.12)*glow*glow;
    gl_FragColor.rgb=mix(gl_FragColor.rgb,blue,beamBlue);}
   #include <dithering_fragment>`);
 };
 material.customProgramCacheKey=()=>'mcp-beam-blue';
 material.needsUpdate=true;
}
function applyBeamColour({beamBlue},beam,time){
 beamBlue.value=!beam?0:beam.collectedAt!=null?1:beam.transferStartedAt==null?0:Math.min(1,Math.max(0,(time-beam.transferStartedAt)/DATA_BEAM.transferSeconds));
}

export class McpTowers{
 constructor(){this.towers=[];this.frustum=new T.Frustum();this.matrix=new T.Matrix4();this.sphere=new T.Sphere();}
 static async create(scene,world){
  const towers=new McpTowers(),sites=world.MAZE_INSTANCES.filter(m=>m.mcpTower&&m.courtCenter);
  if(!sites.length)return towers;
  const {scene:model}=await new GLTFLoader().loadAsync(towerUrl);
  const rayCast=!lowPowerDevice();
  for(const site of sites){
   const root=model.clone(true);root.name='MCP tower';
   root.position.set(site.courtCenter.x,0,-site.courtCenter.s);root.rotation.y=site.mcpTower.yaw??0;
   let body=null;
   root.traverse(o=>{
    if(!o.isMesh)return;
    if(/^MCP_Beam/.test(o.name)){o.material=beamMaterial(o.material.clone());o.frustumCulled=false;o.renderOrder=2;}
    if(/^MCP_Tower/.test(o.name)){body=o;o.visible=!rayCast;}
    // The chamber floor lies exactly on the maze floor (y = 0): pull it forward in depth.
    for(const m of [].concat(o.material))if(/^MCP_Interior_(Circuit|Contact)/.test(m.name)){m.polygonOffset=true;m.polygonOffsetFactor=-2;m.polygonOffsetUnits=-4;}
   });
   if(site.mcpTower.shuttlePad){
    const materials={};
    root.traverse(o=>{for(const m of [].concat(o.material??[])){if(m.name==='MCP_Surface_Dark')materials.surface??=m;if(m.name==='MCP_Edge_Light')materials.edge??=m;if(m.name==='MCP_Slot_Light')materials.slot??=m;}});
    if(materials.surface&&materials.edge&&materials.slot)root.add(createShuttlePad(site.mcpTower.shuttlePad,materials));
   }
   const ray=rayCast?createMcpTowerRaycast():null;
   if(ray)root.add(ray);
   // The shield ring (turned by the MCP, src/simulation/mcp-shield.js) and its plates.
   const shieldNode=root.getObjectByName('MCP_Shield')??null;
   const plates=Array.from({length:12},(_,i)=>root.getObjectByName(`MCP_Shield_Plate_${String(i).padStart(2,'0')}`)).map(node=>node&&{node,home:node.position.clone(),homeRotation:node.rotation.clone()});
   // Everything that glows with the beam turns from its warm colour to blue as Clu takes the data.
   const beamBlue={value:0},seen=new Set();
   root.traverse(o=>{if(!o.isMesh)return;for(const m of [].concat(o.material)){
    if(seen.has(m)||!/^MCP_(Beam|Nexus|Interior_(Core|Flux|Halo))/.test(m.name))continue;
    seen.add(m);tintBlue(m,beamBlue);
   }});
   scene.add(root);towers.towers.push({root,ray,body,shieldNode,plates,beamBlue});
  }
  return towers;
 }
 get roots(){return this.towers.map(t=>t.root);}
 /** Call before rendering: the ray-cast pass covers the screen, so draw it only when the tower is in view. */
 update(camera,visible=true,shield=null,time=0,beam=null){
  if(!this.towers.length)return;
  this.matrix.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);this.frustum.setFromProjectionMatrix(this.matrix);
  for(const tower of this.towers){
   const {root,ray}=tower;
   root.visible=visible;
   if(visible&&shield)applyShield(tower,shield,time);
   if(visible)applyBeamColour(tower,beam,time);
   if(!ray||!visible)continue;
   this.sphere.copy(BODY_SPHERE).applyMatrix4(root.matrixWorld);
   ray.visible=this.frustum.intersectsSphere(this.sphere);
  }
 }
 dispose(){for(const {root} of this.towers){root.removeFromParent();root.traverse(o=>{o.geometry?.dispose();});}this.towers=[];}
}
