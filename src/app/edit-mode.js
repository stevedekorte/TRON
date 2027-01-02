// The game inside the editor (edit.html, development only; `?edit=1`): it goes straight to the maze, stands
// still, and is flown about in with the free camera. A click picks what lies under the pointer.
import * as T from 'three';
const CLICK_PIXELS=5,SPEEDS=Object.freeze({min:.02,max:6,step:1.25});
const round=v=>Math.round(v*100)/100;
export async function startEditMode({getView,getRun,getMode,world,begin,finishOpening,toggleFreeCamera,sound,canvas}){
 const style=document.createElement('style');style.textContent='#home-transition,#overlay,#hud,#free-camera-help,#death-fade,#pause,#footer{display:none!important}';document.head.append(style);
 sound.muted=true;void begin();
 const until=(test,ms=30000)=>new Promise((yes,no)=>{const t0=performance.now();(function look(){let ok=false;try{ok=test();}catch{}if(ok)yes();else if(performance.now()-t0>ms)no(Error('The game did not start.'));else setTimeout(look,40);})();});
 await until(()=>{if(getMode()==='entering')finishOpening();return getMode()==='running'&&getRun().playerVehicle!=='cycle';});
 const view=getView(),free=view.cameraRig.freeCamera;if(!free.active)toggleFreeCamera();
 // The picture is taken right after it is drawn: later the canvas is empty.
 let wanted=null;const render=view.render;view.render=function(...args){const out=render.apply(this,args);if(wanted){const give=wanted;wanted=null;
  const from=view.renderer.domElement,k=Math.min(1,1400/from.width),c=document.createElement('canvas');c.width=from.width*k;c.height=from.height*k;c.getContext('2d').drawImage(from,0,0,c.width,c.height);give(c.toDataURL('image/jpeg',.85));}return out;};
 const ray=new T.Raycaster(),marker=new T.Group();marker.name='Editor marker';
 const glow=color=>new T.MeshBasicMaterial({color,depthTest:false,transparent:true,opacity:.9,fog:false});
 marker.add(new T.Mesh(new T.SphereGeometry(.35,16,12),glow(0xffe14a)),new T.Mesh(new T.RingGeometry(.9,1.05,40),glow(0xffe14a)));marker.visible=false;marker.renderOrder=999;view.scene.add(marker);
 let picked=null;
 const shown=o=>{for(let p=o;p;p=p.parent)if(!p.visible)return false;return true;};
 function mark(){marker.visible=!!picked;if(picked)marker.position.set(picked.x,picked.y,-picked.s);}
 function pick(px,py){
  const box=canvas.getBoundingClientRect();ray.setFromCamera(new T.Vector2((px-box.left)/box.width*2-1,1-(py-box.top)/box.height*2),view.camera);ray.far=view.camera.far;
  const meshes=[];view.scene.traverse(o=>{if(o.isMesh&&!o.isLineSegments2&&o.geometry?.attributes?.position&&shown(o))meshes.push(o);});
  let hit=null;for(const o of meshes){if(marker.getObjectById(o.id))continue;try{for(const h of ray.intersectObject(o,false))if(!hit||h.distance<hit.distance){const m=[].concat(h.object.material)[h.face?.materialIndex??0]??h.object.material;if(m.visible===false||m.opacity===0||m.blending===T.AdditiveBlending)continue;hit=h;}}catch{}}
  // The floor, where nothing of it is drawn that a ray can meet.
  const o=ray.ray.origin,d=ray.ray.direction,t=d.y<0?-o.y/d.y:Infinity;
  const p=hit&&hit.distance<=t+.05?hit.point:t<20000?o.clone().addScaledVector(d,t):null;if(!p){picked=null;mark();return null;}
  const x=p.x,s=-p.z,names=[];if(hit&&p===hit.point)for(let q=hit.object;q&&q!==view.scene;q=q.parent)if(q.name)names.push(q.name);
  const inward=d.clone().multiplyScalar(.3),wall=world.nearbyWalls(x,s,.6).find(w=>world.insideWall(w,x+inward.x,s-inward.z)),run=getRun();
  const near=(list,kind)=>list.filter(e=>Math.hypot(e.x-x,e.s-s)<12).map(e=>({kind,id:e.id,state:e.state}));
  picked={x:round(x),y:round(p.y),s:round(s),distance:round(p.distanceTo(o)),object:names.length?names.join(' < '):hit&&p===hit.point?'unnamed mesh':'the floor',wall:wall?{id:wall.id,height:wall.height,feature:wall.feature?wall.mazeId:undefined}:undefined,
   units:[...near(run.enemyTanks??[],'enemy tank'),...near(run.recognizers??[],'Recognizer')]};
  const maze=world.MAZE_INSTANCES?.[0];if(maze){const l=world.toLocal({x,s},maze);picked.inMazeCoordinates={x:round(l.x),s:round(l.s)};}
  mark();return picked;
 }
 const tell=(kind,value)=>{try{parent.__editor?.[kind]?.(value);}catch{}};
 let down=null;
 canvas.addEventListener('pointerdown',e=>{down=e.button===0?{x:e.clientX,y:e.clientY}:null;});
 addEventListener('pointerup',e=>{if(down&&Math.hypot(e.clientX-down.x,e.clientY-down.y)<CLICK_PIXELS)tell('picked',pick(e.clientX,e.clientY));down=null;});
 canvas.addEventListener('wheel',e=>{e.preventDefault();e.stopImmediatePropagation();free.speedScale=Math.min(SPEEDS.max,Math.max(SPEEDS.min,(free.speedScale??1)*(e.deltaY<0?SPEEDS.step:1/SPEEDS.step)));tell('speed',free.speedScale);},{capture:true,passive:false});
 addEventListener('keydown',e=>{
  if(e.code==='Escape'){e.preventDefault();e.stopImmediatePropagation();picked=null;mark();tell('picked',null);}
  else if(['Enter','NumpadEnter','Slash'].includes(e.code)){e.preventDefault();e.stopImmediatePropagation();tell('write');}
 },true);
 free.speedScale=.35;
 const api={
  ready:true,view,
  get pose(){return {position:view.camera.position.toArray(),rotation:[free.rotation.x,free.rotation.y],speed:free.speedScale,picked};},
  /** As it was in the version before. */
  set pose(p){view.camera.position.fromArray(p.position);free.rotation.set(p.rotation[0],p.rotation[1],0);view.camera.quaternion.setFromEuler(free.rotation);free.speedScale=p.speed;picked=p.picked;mark();},
  pick,clear(){picked=null;mark();},
  picture:()=>new Promise(yes=>{wanted=yes;}),
  /** What Claude is told of the view. */
  get context(){const c=view.camera,d=c.getWorldDirection(new T.Vector3()),run=getRun();
   return {page:location.pathname+location.search,camera:{x:round(c.position.x),y:round(c.position.y),s:round(-c.position.z),lookingAlong:{x:round(d.x),y:round(d.y),s:round(-d.z)}},pickedPoint:picked??'nothing picked; the request is about the view as a whole',
    places:{clu:{x:round(run.x),s:round(run.s)},mazeCentre:world.MAZE_INSTANCES?.[0]?.courtCenter,wreck:run.wreck?{x:run.wreck.x,s:run.wreck.s}:undefined}};},
 };
 window.__edit=api;return api;
}
