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
   scene.add(root);towers.towers.push({root,ray,body});
  }
  return towers;
 }
 get roots(){return this.towers.map(t=>t.root);}
 /** Call before rendering: the ray-cast pass covers the screen, so draw it only when the tower is in view. */
 update(camera,visible=true){
  if(!this.towers.length)return;
  this.matrix.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);this.frustum.setFromProjectionMatrix(this.matrix);
  for(const {root,ray} of this.towers){
   root.visible=visible;if(!ray||!visible)continue;
   this.sphere.copy(BODY_SPHERE).applyMatrix4(root.matrixWorld);
   ray.visible=this.frustum.intersectsSphere(this.sphere);
  }
 }
 dispose(){for(const {root} of this.towers){root.removeFromParent();root.traverse(o=>{o.geometry?.dispose();});}this.towers=[];}
}
