// Draws what becomes of bridges (rubble.js): takes a cut one out of its canyon's mesh, puts in
// what is left of it on the ledges, and moves the pieces that fall.
import {hideSlab,addSlab,looseSlab} from './mesh.js';
export class RubbleView{
 constructor(scene){this.scene=scene;this.shown=new Map();}
 /** `meshes`: of the canyon's pieces, by id. Returns whether something that stands has changed. */
 update(rubble,meshes,origin,alpha){
  const cuts=rubble.cuts.splice(0);
  for(const {piece,bridge,stubs} of cuts){const root=meshes.get(piece.id);if(!root)continue;hideSlab(root,bridge);for(const b of stubs)addSlab(root,b,piece.tint);}
  const now=new Set(rubble.items);let settled=false;
  for(const [i,o] of this.shown)if(!now.has(i)){this.scene.remove(o);for(const c of o.children)c.geometry.dispose();this.shown.delete(i);}
  for(const i of now){
   let o=this.shown.get(i);if(!o){this.shown.set(i,o=looseSlab(i.outline,i.half,i.tint));this.scene.add(o);}
   if(i.whole&&i.body.still&&!o.userData.settled)settled=o.userData.settled=true;
   o.position.lerpVectors(i.before.position,i.position,alpha);o.position.x-=origin.x;o.position.z+=origin.s;o.quaternion.slerpQuaternions(i.before.quaternion,i.quaternion,alpha);
  }
  return cuts.length>0||settled;
 }
}
