// The MCP's tower in the big maze's courtyard (Clu's game): plinth, ramp, gate,
// the landing pad for the carrier's shuttle
// and the chamber under the tower (polygons, Astra's interior build), tower body (analytic ray caster, src/rendering/mcp-tower-raycast.js,
// or its polygon version on low-power devices) and the MCP's own beam. Only
// mazes with a `mcpTower` (src/levels/labyrinth-maze.js) get one. The plinth's
// solid parts collide as unrendered maze walls; the data transfer happens in
// the beam inside the chamber (src/simulation/data-beams.js).
import * as T from 'three';
import {loadGltf} from '../loading/load-gltf.js';
import towerUrl from '../../assets/runtime/models/mcp_tower.glb?url';
import {createMcpTowerRaycast} from './mcp-tower-raycast.js';
import {createShieldTileGeometry,createShieldTileMaterial} from './mcp-shield-tiles.js';
import {createMcpChamber,createChamberBeam,CHAMBER_LOOK} from './mcp-chamber.js';
import {polishTower,towerFrame} from './mcp-tower-metal.js';
import {MCP_ENDING} from './mcp-ending.js';
import {lowPowerDevice} from './low-power.js';
import {MCP_SHIELD} from '../simulation/mcp-shield.js';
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

// The beam in the chamber (MCP_Beam_Spin) spins about its axis, as in the
// film. Its 16 flutes are 22.5° apart: below half a flute per frame (11.25°,
// 5.9 rad/s at 30 fps) the turn reads as a spin rather than strobing.
export const MCP_BEAM_SPIN=Object.freeze({radiansPerSecond:5});

// Fine detail (MCP_Detail_* materials: lines, grooves, light strips) fades into
// the surface it sits on with distance, so it never shrinks below a pixel and
// shimmers. Detail material → the surface material under it (Astra's NOTES.md).
const MCP_DETAIL_SURFACES={
 MCP_Detail_Step:'MCP_Deck',MCP_Detail_RampSpine:'MCP_Ramp',MCP_Detail_RampRed:'MCP_Ramp',
 MCP_Detail_CasingLamp:'MCP_Casing',MCP_Detail_CasingRail:'MCP_Casing',
 MCP_Detail_ApproachJoint:'MCP_Approach',MCP_Detail_ApproachLight:'MCP_Approach',
 MCP_Detail_PanelSlot:'MCP_Interior_Panels',MCP_Detail_PanelPilot:'MCP_Interior_Panels',MCP_Detail_PanelLine:'MCP_Interior_Panels',
 MCP_Detail_ShaftLight:'MCP_Interior_Panels',MCP_Detail_ShaftRed:'MCP_Interior_Panels',MCP_Detail_ShaftRing:'MCP_Interior_Vault',
 MCP_Detail_Stop:'MCP_Interior_Apron',MCP_Detail_DialJoint:'MCP_Interior_Circuit',MCP_Detail_DialIndex:'MCP_Interior_Dial',
 MCP_Detail_DialRed:'MCP_Interior_Circuit',MCP_Detail_OrbitRed:'MCP_Interior_Orbit',MCP_Detail_OrbitLight:'MCP_Interior_Orbit',
};
export const MCP_DETAIL_FADE=Object.freeze({near:45,far:110});
function fadeDetail(material,surfaceColour){
 const uniforms={detailSurface:{value:surfaceColour},detailNear:{value:MCP_DETAIL_FADE.near},detailFar:{value:MCP_DETAIL_FADE.far}};
 const previous=material.onBeforeCompile;
 material.onBeforeCompile=(shader,renderer)=>{
  previous?.call(material,shader,renderer);
  Object.assign(shader.uniforms,uniforms);
  shader.fragmentShader='uniform vec3 detailSurface;uniform float detailNear,detailFar;\n'+shader.fragmentShader
   .replace('#include <color_fragment>','#include <color_fragment>\nfloat detailFade=smoothstep(detailNear,detailFar,length(vViewPosition));\ndiffuseColor.rgb=mix(diffuseColor.rgb,detailSurface,detailFade);')
   .replace('#include <emissivemap_fragment>','#include <emissivemap_fragment>\ntotalEmissiveRadiance*=1.-detailFade;');
 };
 const key=material.customProgramCacheKey?.bind(material);
 material.customProgramCacheKey=()=>(key?.()??'')+'|mcp-detail-fade';
 material.needsUpdate=true;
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
function tintBlue(material,beamBlue,beamPale){
 const previous=material.onBeforeCompile;
 material.onBeforeCompile=(shader,renderer)=>{
  previous?.call(material,shader,renderer);
  shader.uniforms.beamBlue=beamBlue;shader.uniforms.beamPale=beamPale;
  shader.fragmentShader='uniform float beamBlue,beamPale;\n'+shader.fragmentShader.replace('#include <dithering_fragment>',
   `{float glow=max(gl_FragColor.r,max(gl_FragColor.g,gl_FragColor.b));
    vec3 blue=glow*vec3(.32,.62,1.)+vec3(.0,.04,.12)*glow*glow;
    gl_FragColor.rgb=mix(gl_FragColor.rgb,blue,beamBlue);
    gl_FragColor.rgb=mix(gl_FragColor.rgb,min(glow,1.)*vec3(.8,.78,.86),beamPale);}
   #include <dithering_fragment>`);
 };
 material.customProgramCacheKey=()=>'mcp-beam-blue';
 material.needsUpdate=true;
}
function applyBeamColour({beamBlue},beam,time){
 beamBlue.value=!beam?0:beam.collectedAt!=null?1:beam.transferStartedAt==null?0:Math.min(1,Math.max(0,(time-beam.transferStartedAt)/DATA_BEAM.transferSeconds));
}

// The model's own chamber gives way to src/rendering/mcp-chamber.js: its furniture goes, its
// floor goes dark, and of its wall panels only the gate's passage stays (z beyond the ring).
const OLD_CHAMBER=/^MCP_(Interior_(Vault|Contact|Dial|Apron|Orbit|Core|Halo|Flux\w*)$|Nexus|Detail_(Panel|Shaft|Dial|Orbit|Stop))/;
const GATE_PASSAGE=Object.freeze({halfWidth:12.6,end:34.5,height:12});
const OLD_ROOM_RADIUS=27.4;   // in the model's metres
function clearOldChamber(root){
 root.traverse(o=>{
  if(!o.isMesh||Array.isArray(o.material))return;
  const name=o.material.name;
  if(OLD_CHAMBER.test(name)){o.visible=false;return;}
  if(name==='MCP_Interior_Circuit'){o.material=new T.MeshBasicMaterial({name,color:0x04060f});return;}
  if(!['MCP_Interior_Panels','MCP_Deck','MCP_Casing'].includes(name))return;
  // Drop the triangles that lie wholly within the round room.
  const g=o.geometry=o.geometry.clone(),p=g.attributes.position,index=g.index?.array??Array.from({length:p.count},(_,i)=>i),keep=[];
  const inside=i=>Math.hypot(p.getX(i),p.getZ(i))<OLD_ROOM_RADIUS+.2;
  for(let i=0;i<index.length;i+=3)if(!(inside(index[i])&&inside(index[i+1])&&inside(index[i+2])))keep.push(index[i],index[i+1],index[i+2]);
  g.setIndex(keep);
 });
}
// The ground before the gate is thin layers, 6 cm apart, which the depth buffer cannot tell apart from
// some hundred metres off. They are drawn from the lowest up, after the maze's floor, and the lowest leaves
// no depth of its own: the paving over it always covers it. The offsets, in steps of the depth buffer,
// keep them clear of the maze's floor. (By the name of the mesh, or of its material.)
const GROUND_LAYERS=Object.freeze({MCP_Interior_Circuit:1,'MCP chamber':2,MCP_Approach:2,MCP_Detail_ApproachJoint:3,MCP_Detail_ApproachLight:3});
const LAYER_STEPS=4;
function orderGroundLayers(root){
 root.traverse(o=>{
  const layer=!Array.isArray(o.material)&&(GROUND_LAYERS[o.name]??GROUND_LAYERS[o.material?.name]);if(!layer)return;
  o.renderOrder=layer*.1;
  Object.assign(o.material,{polygonOffset:true,polygonOffsetFactor:0,polygonOffsetUnits:-layer*LAYER_STEPS,depthWrite:layer>1});
 });
}
export class McpTowers{
 constructor(){this.towers=[];this.frustum=new T.Frustum();this.matrix=new T.Matrix4();this.sphere=new T.Sphere();this.eye=new T.Vector3();}
 /** `trace`: whether the body may be ray-cast (graphics-kind.js); else its polygons are drawn. */
 static async create(scene,world,{trace=true}={}){
  const towers=new McpTowers(),sites=world.MAZE_INSTANCES.filter(m=>m.mcpTower&&m.courtCenter);
  if(!sites.length)return towers;
  const {scene:model}=await loadGltf(towerUrl);
  const rayCast=trace&&!lowPowerDevice();
  for(const site of sites){
   const root=model.clone(true);root.name='MCP tower';
   root.position.set(site.courtCenter.x,0,-site.courtCenter.s);root.rotation.y=site.mcpTower.yaw??0;
   // The tower stands larger than its model; the shield, the pad and the chamber are already at the game's size.
   const scale=site.mcpTower.scale??1,actualSize=new T.Group();
   root.scale.setScalar(scale);actualSize.scale.setScalar(1/scale);root.add(actualSize);
   clearOldChamber(root);
   const chamber=createMcpChamber();actualSize.add(chamber);
   orderGroundLayers(root);
   root.getObjectByName('MCP_Shield')?.scale.setScalar(1/scale);
   let body;
   root.traverse(o=>{
    if(!o.isMesh)return;
    if(/^MCP_Beam/.test(o.name)){o.material=beamMaterial(o.material.clone());o.frustumCulled=false;o.renderOrder=2;}
   });
   // The body's polygons (several meshes under one node) stand in for the ray caster, and are cut up when the tower falls.
   body=root.getObjectByName('MCP_Tower')??null;if(body)body.visible=!rayCast;
   if(body&&!rayCast)polishTower(body,towerFrame(root));
   if(site.mcpTower.shuttlePad){
    const materials={};
    root.traverse(o=>{for(const m of [].concat(o.material??[])){if(m.name==='MCP_Surface_Dark')materials.surface??=m;if(m.name==='MCP_Edge_Light')materials.edge??=m;if(m.name==='MCP_Slot_Light')materials.slot??=m;}});
    if(materials.surface&&materials.edge&&materials.slot)actualSize.add(createShuttlePad(site.mcpTower.shuttlePad,materials));
   }
   const ray=rayCast?createMcpTowerRaycast():null;
   if(ray)root.add(ray);
   // The shield ring (turned by the MCP, src/simulation/mcp-shield.js) and its plates.
   const shieldNode=root.getObjectByName('MCP_Shield')??null;
   const plates=Array.from({length:12},(_,i)=>root.getObjectByName(`MCP_Shield_Plate_${String(i).padStart(2,'0')}`)).map(node=>node&&{node,home:node.position.clone(),homeRotation:node.rotation.clone()});
   // The model's own plates are replaced by flat, mirroring tiles.
   if(plates.some(Boolean)){
    root.updateMatrixWorld(true);
    const geometry=createShieldTileGeometry(),material=createShieldTileMaterial(actualSize.matrixWorld.clone().invert());
    for(const plate of plates)if(plate){plate.node.clear();plate.node.add(new T.Mesh(geometry,material));}
   }
   // Everything that glows with the beam turns from its warm colour to blue as Clu takes the data.
   const beamBlue={value:0},beamPale={value:0},seen=new Set();
   root.traverse(o=>{if(!o.isMesh)return;for(const m of [].concat(o.material)){
    if(seen.has(m)||!/^MCP_(Beam|Nexus|Interior_(Core|Flux|Halo))/.test(m.name))continue;
    seen.add(m);tintBlue(m,beamBlue,beamPale);
   }});
   // Detail materials fade into their surface with distance (see fadeDetail):
   // the surface's colour times its average (greyscale) vertex colour.
   const byName=new Map(),shade=new Map(),faded=new Set();
   root.traverse(o=>{
    if(!o.isMesh)return;
    for(const m of [].concat(o.material))byName.set(m.name,m);
    const c=o.geometry.attributes.color;if(!c||Array.isArray(o.material))return;
    let sum=0;for(let i=0;i<c.count;i++)sum+=(c.getX(i)+c.getY(i)+c.getZ(i))/3;
    const [total,n]=shade.get(o.material.name)??[0,0];shade.set(o.material.name,[total+sum,n+c.count]);
   });
   for(const [name,m] of byName){
    if(!/^MCP_Detail_/.test(name)||faded.has(m))continue;
    const surfaceName=MCP_DETAIL_SURFACES[name],surface=byName.get(surfaceName);if(!surface)continue;
    const [total,n]=shade.get(surfaceName)??[1,1];
    faded.add(m);fadeDetail(m,surface.color.clone().multiplyScalar(total/n));
   }
   const beamSpin=root.getObjectByName('MCP_Beam_Spin')??null;
   const chamberBeam=createChamberBeam({beamBlue,beamPale},(MCP_SHIELD.bottom+MCP_SHIELD.top)/2);
   chamberBeam.scale.setScalar(1/scale);beamSpin?.add(chamberBeam);
   scene.add(root);towers.towers.push({root,ray,body,shieldNode,plates,beamBlue,beamPale,beamSpin,chamber:chamber.children[0],beams:['MCP_Beam','MCP_Beam_Pole'].map(n=>root.getObjectByName(n)).concat(chamberBeam).filter(Boolean).map(node=>({node,x:node.scale.x,z:node.scale.z})),pieces:null,fallen:false});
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
   if(visible&&tower.beamSpin)tower.beamSpin.rotation.y=(time*MCP_BEAM_SPIN.radiansPerSecond)%(2*Math.PI);
   if(!visible)continue;
   const eye=root.worldToLocal(this.eye.setFromMatrixPosition(camera.matrixWorld));
   const inside=Math.hypot(eye.x,eye.z)<OLD_ROOM_RADIUS-.2&&eye.y<CHAMBER_LOOK.wallHeight/root.scale.x
    ||Math.abs(eye.x)<GATE_PASSAGE.halfWidth&&eye.z>0&&eye.z<GATE_PASSAGE.end&&eye.y<GATE_PASSAGE.height;
   if(!ray){if(tower.body)tower.body.visible=!inside;continue;}
   this.sphere.copy(BODY_SPHERE).applyMatrix4(root.matrixWorld);
   // From inside the chamber its wall runs straight up, where the tower's body would cut across it.
   ray.visible=!inside&&this.frustum.intersectsSphere(this.sphere);
  }
 }
 /** The tower coming apart (mcp-ending.js), `t` seconds in; 0 puts it back. Call after update(). */
 fall(t,reducedMotion=false){
  for(const tower of this.towers){
   if(t<=0&&!tower.fallen)continue;
   const state=MCP_ENDING.state(t),started=t>0&&state.apart;tower.fallen=t>0;
   tower.beamPale.value=t>0?state.pale:0;
   for(const {node,x,z} of tower.beams){const thin=started?state.thin:1;node.scale.x=x*thin;node.scale.z=z*thin;}
   tower.chamber.visible=!started;if(tower.shieldNode)tower.shieldNode.visible=!started;
   if(tower.pieces)tower.pieces.update(started?t:0,reducedMotion);
   if(started){if(tower.ray)tower.ray.visible=false;if(tower.body)tower.body.visible=false;}
   else if(t<=0&&tower.body)tower.body.visible=!tower.ray;
  }
 }
 /** Cut the pieces ahead of time, while Clu takes the data. */
 prepareFall(){for(const tower of this.towers)tower.pieces??=new MCP_ENDING.Pieces(tower.root,tower.body);}
 dispose(){for(const {root} of this.towers){root.removeFromParent();root.traverse(o=>{o.geometry?.dispose();});}this.towers=[];}
}
