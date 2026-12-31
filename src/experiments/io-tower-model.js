// The film's I/O tower as exact shapes for the analytic ray caster (csg-ray-kernel.js): the same
// measurements as assets/source/models/io-tower/build_io_tower.py, but its curves are true curves.
// In heights of the tower: +Y up, the open front towards +Z, the origin on the ground at the back of the trough.
import {Matrix4} from 'three';
import {box,cylinder,prism,difference,intersection,union,transformed,boundsOf} from './csg-shapes.js';

export const IO_TOWER=Object.freeze({
 meters:130,                      // its height; the film gives only proportions
 across:1.089,deep:1.229,         // the trough: half an ellipse in plan
 front:.384,lean:.504,            // the front edges: how far out at the ground, and how much farther at the top
 fin:.055,wall:.085,              // half the fin's thickness; the shell's
 shelf:.52,shelfEdge:.446,shelfThick:.006,   // so thin that it ends in points, as in the canyon and arena shots
 beam:Object.freeze({off:.018,radius:.009}),   // along the fin's front edge, and on
});
const {across,deep,front,lean,fin,wall,shelf,shelfEdge,shelfThick}=IO_TOWER;
const round=(more,y0,y1,by=1)=>transformed(cylinder([0,y0,0],[0,y1,0],1),new Matrix4().makeScale((across+more)*by,1,(deep+more)*by).setPosition(0,0,deep));
const shell=difference(round(wall,0,1),round(0,-.1,1.1));
const blade=box([-fin,0,-wall/2],[fin,1,deep]);
const ledge=intersection(round(.004,shelf-shelfThick,shelf),box([-2,shelf-1,-1],[2,shelf+1,shelfEdge]));
// Everything behind the slanting front: a profile in depth and height, drawn out across.
const behind=transformed(prism([[-1,-.2],[front-lean*.2,-.2],[front+lean*1.2,1.2],[-1,1.2]],3),new Matrix4().makeRotationY(-Math.PI/2));
export const ioTowerParts=[{name:'tower',material:1,shape:intersection(union(shell,blade,ledge),behind)}];
export const IO_TOWER_BOUNDS=boundsOf(ioTowerParts[0].shape);
