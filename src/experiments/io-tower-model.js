// The film's I/O tower as exact shapes for the analytic ray caster (csg-ray-kernel.js), fitted to
// the canyon shot (0:57:38): NOTES.md in assets/source/models/io-tower, whose mesh has the same measurements.
// Its trough is a round cone, open upwards, whose back stands upright; the front is cut off aslant.
// Unit: the trough's radius at the top. +Y up, the ground at 0, the open front towards +Z, z = 0 at the trough's back.
import {Matrix4} from 'three';
import {IO_TOWER,troughRadius} from '../levels/io-tower.js';
import {box,cylinder,prism,difference,intersection,union,transformed,boundsOf} from './csg-shapes.js';

export {IO_TOWER,troughRadius};
const {height:H,flare,wall,fin,front,lean,finFront,finLean,shelfDown,shelfEdge,shelfThick}=IO_TOWER;
const cone=(more,y0,y1)=>transformed(cylinder([0,y0,0],[0,y1,0],troughRadius(y0)+more,troughRadius(y1)+more),new Matrix4().set(1,0,0,0, 0,1,0,0, 0,flare,1,troughRadius(0), 0,0,0,1));
// Everything behind a slanting front: a profile in depth and height, drawn out across.
const behind=(z,slant)=>transformed(prism([[-1,-.2],[z-slant*(H+.2),-.2],[z+slant*.2,H+.2],[-1,H+.2]],3),new Matrix4().makeRotationY(-Math.PI/2));
const shelf=H-shelfDown;
export const ioTowerParts=[{name:'tower',material:1,shape:union(
 intersection(difference(cone(wall,0,H),cone(0,-.1,H+.1)),behind(front,lean)),
 intersection(box([-fin,0,-wall/2],[fin,H,1]),behind(finFront,finLean)),
 intersection(cone(.004,shelf-shelfThick,shelf),box([-2,shelf-1,-1],[2,shelf+1,shelfEdge])))}];
export const IO_TOWER_BOUNDS=boundsOf(ioTowerParts[0].shape);
