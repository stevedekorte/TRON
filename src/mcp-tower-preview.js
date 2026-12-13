// Development preview of the MCP tower model (assets/source/models/mcp-tower),
// lit with the game's lights and tone mapping. Opens at /mcp-tower.html.
import * as T from 'three';
import modelUrl from '../assets/source/models/mcp-tower/mcp_tower.glb?url';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GAME_LIGHTING, createGameLights } from './rendering/game-lighting.js';
import { createMcpTowerRaycast } from './rendering/mcp-tower-raycast.js';
const renderer=new T.WebGLRenderer({antialias:true});
renderer.setPixelRatio(Math.min(devicePixelRatio,2));renderer.setSize(innerWidth,innerHeight);
renderer.toneMapping=GAME_LIGHTING.toneMapping;renderer.toneMappingExposure=GAME_LIGHTING.exposure;
document.body.append(renderer.domElement);
const scene=new T.Scene();scene.background=new T.Color(0);scene.add(createGameLights());
const camera=new T.PerspectiveCamera(50,innerWidth/innerHeight,.5,40000);
const controls=new OrbitControls(camera,renderer.domElement);controls.enableDamping=true;controls.maxDistance=12000;
// Named views: [camera position, target] in meters; the plaza centre is the origin.
const VIEWS={
  Aerial:[[420,260,420],[0,40,0]],
  Plaza:[[0,2,300],[0,45,0]],
  Plinth:[[0,4,120],[0,30,0]],
  Overhead:[[1,900,1],[0,0,0]],
  Mesa:[[-1500,-320,1300],[0,-80,0]],
  Approach:[[-3200,300,3000],[0,0,0]],
};
const show=([p,t])=>{camera.position.set(...p);controls.target.set(...t);controls.update();};
for(const [name,view] of Object.entries(VIEWS)){const b=document.createElement('button');b.textContent=name;b.onclick=()=>show(view);document.querySelector('#views').append(b);}
try{
  const {scene:model}=await new GLTFLoader().loadAsync(modelUrl);scene.add(model);
  // The tower body is ray-cast (src/rendering/mcp-tower-raycast.js); the polygon
  // tower stays for comparison.
  const polygonTower=[],ray=createMcpTowerRaycast();scene.add(ray);
  let triangles=0,towerTriangles=0;model.traverse(o=>{if(!o.isMesh)return;const n=(o.geometry.index?.count??o.geometry.attributes.position.count)/3;triangles+=n;if(/^MCP_Tower/.test(o.name)){polygonTower.push(o);towerTriangles+=n;}});
  const status=document.querySelector('#status'),toggle=document.createElement('button');
  const setTower=rayCast=>{ray.visible=rayCast;for(const o of polygonTower)o.visible=!rayCast;toggle.textContent=rayCast?'Tower: ray-cast':'Tower: polygons';
   status.textContent=rayCast?`Tower ray-cast from 110 CSG primitives · rest ${(triangles-towerTriangles).toLocaleString()} triangles`:`${triangles.toLocaleString()} triangles (tower ${towerTriangles.toLocaleString()})`;};
  toggle.onclick=()=>setTower(!ray.visible);document.querySelector('#views').prepend(toggle);setTower(true);
  show(VIEWS.Aerial);window.mcpTowerReady=true;
}catch(error){document.querySelector('#status').textContent=error.message;throw error;}
renderer.setAnimationLoop(()=>{controls.update();renderer.render(scene,camera);});
addEventListener('resize',()=>{camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();renderer.setSize(innerWidth,innerHeight);});
