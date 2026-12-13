// Built by gpt-6.3-astra against the film frames (assets/source/models/mcp-tower/CSG-NOTES.md).
// Drawn by the analytic ray caster: src/rendering/mcp-tower-raycast.js.
// MCP tower body in metres. +Y is up and the ramp faces +Z.
import {Matrix4} from 'three';
import {box, cylinder, prism, difference, union, transformed, boundsOf} from './csg-shapes.js';

export const TOWER_MATERIALS = [
  null,
  {name:'Surface_Dark', color:[.064, .074, .134]},
  {name:'Surface_Mid',  color:[.72, .975, 1]},
  {name:'Edge_Light',   color:[.64, .85, 1], emissive:[.11, .165, .205]},
  {name:'Blade',        color:[.17, .225, .31]},
  {name:'Drum',         color:[.10, .052, .081]},
  {name:'Shoulder',     color:[.224, .31, .38]},
];

const count = 16;
const pitch = 2 * Math.PI / count;
const rotateY = angle => new Matrix4().makeRotationY(angle);
const column = (lo, hi, r, top = r) => cylinder([0,lo,0], [0,hi,0], r, top);

export const towerParts = [];
function add(name, material, shape) {
  towerParts.push({name, material, shape, bounds:boundsOf(shape)});
}

// Two sloping shoulders meet the shields just beyond the ends of the arches.
// Leave a dark well inside the upper rim, below the suspended drum.
// The plinth's faceted shaft fits inside the shoulder. Continue its terminal
// aperture through both overlapping floors in the well, up to the old beam.
add('lower', 2, difference(column(15.35, 36.1, 27.45, 36.35), column(15, 37, 20.5)));
add('upper', 6, difference(column(51.9, 72.6, 36.35, 27.45), column(53, 73, 26.65), column(51, 55, 10.1)));
add('well', 1, difference(column(52, 72.45, 26.75), column(54, 73, 26.56), column(51, 55, 10.1)));

// Each step has a vertical wall, a bevel and a slightly wider bore.
for (let i = 0; i < 3; i++) {
  const y = 75.5 + i * 1.5, r = 23.6 - i * 2;
  const lip = union(column(y, y+.55, r), column(y+.52, y+1.55, r, r-1.9));
  add(`ring${i}`, 5, difference(lip, column(y-.1, y+1.7, 10.1 + i*.86)));
}

// Local +Z runs through the arch. The blades sit on the joint half a
// pitch away. Profiles are [radius, height], extruded across the blade.
function fin() {
  const mirror = y => 2 * 44 - y;
  const face = 36.6, w = face * Math.tan(pitch/2);
  const plate = box([-w,22.4,face-1.3], [w,mirror(22.4),face]);
  const arch = y => transformed(cylinder([0,0,33], [0,0,38], 1),
    new Matrix4().makeScale(3.65, 11.05, 1).setPosition(0,y,0));
  const shield = difference(plate, arch(24.8), arch(mirror(24.8)));

  const profile = [[27.18,15.4], [41.05,24.4], [41.05,35.4], [34.5,35.4]];
  const blade = points => transformed(prism(points, .36), rotateY(pitch/2 - Math.PI/2));

  // One continuous pale rib follows the shoulders out to the shield.
  const edge = transformed(prism([
    [27,15.35], [27.65,15.35], [face+.07,35.85],
    [face+.07,mirror(35.85)], [27.65,72.6], [27,72.6],
  ], .20), rotateY(-Math.PI/2));

  return [
    {name:'shield', material:1, shape:shield},
    {name:'skirt', material:4, shape:blade(profile)},
    {name:'crown', material:4, shape:blade(profile.map(([r,y]) => [r,mirror(y)]))},
    {name:'edge', material:3, shape:edge},
  ];
}

// transformed() mutates its input. Build a fresh module for every rotation
// and keep its four bounds separate so a skirt ray can skip the crown.
for (let i = 0; i < count; i++) {
  const turn = rotateY(i * pitch);
  for (const {name, material, shape} of fin()) {
    add(name + i, material, transformed(shape, turn));
  }
}

export const TOWER_BOUNDS = boundsOf(union(...towerParts.map(p => p.shape)));
