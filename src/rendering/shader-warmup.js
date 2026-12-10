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
  try{await compileForScene(renderer,rez.root,camera,scene,target);}
  finally{for(const [m,transparent,depthWrite,blending] of changed){m.transparent=transparent;m.depthWrite=depthWrite;m.blending=blending;m.needsUpdate=true;}}
}

export function warmupTarget(){return new THREE.WebGLRenderTarget(1,1,{type:THREE.HalfFloatType});}
