import * as T from 'three';
import carrierUrl from '../assets/runtime/models/tron_1982_carrier.glb?url';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { loadShuttle, dockShuttle, launchShuttle, updateShuttle, SHUTTLE_DOCK } from './rendering/carrier-shuttle.js';
let shuttle=null;const clock=new T.Clock();
const renderer=new T.WebGLRenderer({antialias:true});
renderer.setPixelRatio(Math.min(devicePixelRatio,2));
renderer.setSize(innerWidth,innerHeight);
renderer.toneMapping=T.ACESFilmicToneMapping;
document.body.append(renderer.domElement);
const scene=new T.Scene();scene.background=new T.Color(0x03050c);
const camera=new T.PerspectiveCamera(40,innerWidth/innerHeight,.1,100000);
const controls=new OrbitControls(camera,renderer.domElement);controls.enableDamping=true;
scene.add(new T.HemisphereLight(0xc2d8ff,0x262030,2));
const light=new T.DirectionalLight(0xffffff,3);light.position.set(-1,2,1);scene.add(light);
try {
  const {scene:model}=await new GLTFLoader().loadAsync(carrierUrl);
  const bounds=new T.Box3().setFromObject(model),size=bounds.getSize(new T.Vector3());
  model.position.sub(bounds.getCenter(new T.Vector3()));scene.add(model);
  const extent=Math.max(size.x,size.y,size.z);
  camera.near=extent/10000;camera.far=extent*50;camera.updateProjectionMatrix();
  camera.position.set(extent*.8,extent*.5,extent*.8);
  controls.minDistance=extent*.03;controls.maxDistance=extent*6;controls.update();
  // The shuttle docked in the superstructure; Launch backs it out and flies it off.
  shuttle=dockShuttle(model,await loadShuttle());
  const dock=new T.Vector3(...SHUTTLE_DOCK.position).add(model.position);
  const buttons=document.createElement('div');buttons.style.cssText='position:absolute;top:22px;right:24px;display:flex;gap:8px';document.body.append(buttons);
  const button=(label,action)=>{const b=document.createElement('button');b.textContent=label;b.onclick=action;buttons.append(b);return b;};
  button('Shuttle dock',()=>{camera.position.copy(dock).add(new T.Vector3(30,6,10));controls.target.copy(dock);controls.update();});
  button('Launch shuttle',()=>launchShuttle(shuttle,scene,dock.clone().add(new T.Vector3(900,-120,300))));
  button('Re-dock',async()=>{shuttle.removeFromParent();shuttle=dockShuttle(model,await loadShuttle());});
  window.shuttleView=()=>buttons.children[0].click();window.launchShuttle=()=>buttons.children[1].click();
  document.querySelector('#status').textContent='Original proportions and materials · shuttle docked in the superstructure';
  window.__carrier={scene,camera,controls,model,get shuttle(){return shuttle;}};
  renderer.render(scene,camera);window.carrierReady=true;
} catch(error){document.querySelector('#status').textContent=error.message;throw error;}
renderer.setAnimationLoop(()=>{const dt=Math.min(.1,clock.getDelta());if(shuttle)updateShuttle(shuttle,dt);controls.update();renderer.render(scene,camera);});
addEventListener('resize',()=>{camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();renderer.setSize(innerWidth,innerHeight);});
