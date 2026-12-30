import * as THREE from 'three';

// Compiles the shaders a scene subtree will need, one object at a time, before
// it is first drawn. Hidden objects (bikes waiting for the race) are included.
// The game always draws through an offscreen scene target, which changes the
// compiled program (no tone mapping, linear output); compiling against the
// screen would produce programs the race never uses.

/** One representative object per distinct material/object combination. */
export function warmupTasks(root){
  const tasks=[],seen=new Set();
  root?.traverse(object=>{
    if(!(object.isMesh||object.isLine||object.isPoints||object.isSprite)||!object.material)return;
    const materials=Array.isArray(object.material)?object.material:[object.material];
    const variant=[object.type,object.isInstancedMesh,object.isSkinnedMesh,!!object.morphTargetInfluences,object.receiveShadow,!!object.geometry?.attributes?.color].join();
    const key=materials.map(m=>m.uuid).join('+')+'|'+variant;
    if(seen.has(key))return;seen.add(key);tasks.push(object);
  });
  return tasks;
}

/** Compiles one object's materials as the scene would draw them. Resolves when ready. */
export async function compileForScene(renderer,object,camera,scene,target){
  const previous=renderer.getRenderTarget(),visible=object.visible;
  let ready;
  try{
    object.visible=true;renderer.setRenderTarget(target);
    // compileAsync links synchronously, then waits on KHR_parallel_shader_compile
    // where available, so browsers with it never block here.
    ready=renderer.compileAsync(object,camera,scene);
  }finally{object.visible=visible;renderer.setRenderTarget(previous);}
  await ready;
}

const UNSEEN_LAYER=31;
/** Draws objects once, unseen, into `target` (made by warmupTarget with the game's sample count).
 *  Compiling is not all: macOS (Metal) and some phones finish a shader only when it is first
 *  drawn, for the picture's format, sample count and blending. Performance reports of December
 *  19–26 show 2.5–4.9 s freezes on Macs at the first draw, with every program compiled. */
export function drawUnseen(renderer,objects,camera,scene,target){
  const restore=[],set=(object,key,value)=>{if(object[key]!==value){restore.push([object,key,object[key]]);object[key]=value;}};
  const layer=object=>{const mask=object.layers.mask;restore.push([object.layers,'mask',mask]);object.layers.enable(UNSEEN_LAYER);};
  const previous=renderer.getRenderTarget(),mask=camera.layers.mask,shadows=renderer.shadowMap.autoUpdate,update=renderer.shadowMap.needsUpdate;
  try{
    scene.traverse(object=>{if(object.isLight)layer(object);});   // the lights are part of the program
    for(const object of objects){
      layer(object);set(object,'frustumCulled',false);
      for(let o=object;o&&o!==scene;o=o.parent)set(o,'visible',true);
    }
    camera.layers.set(UNSEEN_LAYER);renderer.shadowMap.autoUpdate=false;renderer.shadowMap.needsUpdate=false;
    renderer.setRenderTarget(target);renderer.render(scene,camera);
  }finally{
    for(const [object,key,value] of restore.reverse())object[key]=value;
    camera.layers.mask=mask;renderer.shadowMap.autoUpdate=shadows;renderer.shadowMap.needsUpdate=update;renderer.setRenderTarget(previous);
  }
}
/** Resolves when the graphics card has done what it was given, without blocking the page. */
export async function graphicsIdle(renderer,{pollMs=8,maxMs=20000}={}){
  const gl=renderer.getContext(),fence=gl.fenceSync?.(gl.SYNC_GPU_COMMANDS_COMPLETE,0);if(!fence)return;
  gl.flush();const until=performance.now()+maxMs;
  while(performance.now()<until&&!gl.isContextLost()){
    const state=gl.clientWaitSync(fence,0,0);if(state!==gl.TIMEOUT_EXPIRED)break;
    await new Promise(resolve=>setTimeout(resolve,pollMs));
  }
  gl.deleteSync(fence);
}

/** Compiles a materialization's fading variant: while a vehicle rezzes in,
 *  Materialization.update makes its solid materials transparent (a different
 *  program). Sets that state, compiles, then restores the materials. `solid`
 *  compiles the finished state instead, for a vehicle that waits hidden mid-fade
 *  (the carrier), whose plain warm-up compiles only the fading variant. */
export async function compileFading(renderer,rez,camera,scene,target,{solid=false}={}){
  const changed=[];
  for(const {material:m,live,transparent,depthWrite,blending} of rez.materials){
    if(live)continue;changed.push([m,m.transparent,m.depthWrite,m.blending]);
    if(solid)Object.assign(m,{transparent,depthWrite,blending});
    else{m.transparent=true;m.depthWrite=false;m.blending=THREE.NormalBlending;}
    m.needsUpdate=true;
  }
  try{await compileForScene(renderer,rez.root,camera,scene,target);const drawn=[];rez.root.traverse(o=>{if((o.isMesh||o.isLine||o.isPoints)&&o.material)drawn.push(o);});drawUnseen(renderer,drawn,camera,scene,target);}
  finally{for(const [m,transparent,depthWrite,blending] of changed){m.transparent=transparent;m.depthWrite=depthWrite;m.blending=blending;m.needsUpdate=true;}}
}

/** Like the game's own scene picture (antialiased-scene-pass.js), but tiny. */
export function warmupTarget(samples=0){return new THREE.WebGLRenderTarget(4,4,{type:THREE.HalfFloatType,samples,stencilBuffer:true});}
