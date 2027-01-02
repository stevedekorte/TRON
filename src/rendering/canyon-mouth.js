// Draws the canyon outside Clu's maze (src/levels/canyon-mouth.js) as its own game draws it (src/canyon/mesh.js).
import * as T from 'three';
import {mouthOf,mouthPlan} from '../levels/canyon-mouth.js';
import {pieceMesh,blocksMesh} from '../canyon/mesh.js';
export function createCanyonMouth(scene,world){
 const mouth=mouthOf(world);if(!mouth)return null;
 const {piece,a,blocks}=mouthPlan(),root=new T.Group();
 for(const o of [pieceMesh(piece),blocksMesh(blocks,a,piece.tint)]){const {x,s}=o.userData.origin;o.position.set(x-a.x,.06,-(s-a.s));root.add(o);}
 root.traverse(o=>{o.castShadow=o.receiveShadow=false;});
 root.name='Canyon';root.position.set(mouth.x,0,-mouth.s);root.rotation.y=mouth.angle;scene.add(root);return root;
}
