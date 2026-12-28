// See-through vehicles: Clu's tank while cloaked, and the tank he has just left.
import * as THREE from 'three';

// Only the surface nearest to the eye may show. Otherwise the parts inside and behind show through
// one another, in an order that changes as the vehicle turns. So its depth is drawn first, a hair
// farther away than its surfaces, after the solid world.
const ORDER = Object.freeze({ depth: .4, surfaces: .5 });
const depthMaterials = new Map();
function depthMaterial(side) {
  if (!depthMaterials.has(side)) depthMaterials.set(side, new THREE.MeshBasicMaterial({ name: 'See-through depth', side, colorWrite: false,
    transparent: true, forceSinglePass: true, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 2 }));
  return depthMaterials.get(side);
}
const materialsOf = (o) => o.material ? [].concat(o.material) : [];
const fades = (material) => !material.isShaderMaterial;

/** Fades a vehicle to `opacity` (1 restores it). Its own shader-material shadow is left alone.
 *  Call it for every picture while faded. Turning transparency on or off compiles a variant of
 *  each material once. */
export function setCraftOpacity(craft, opacity) {
  if (opacity === 1 && (craft.opacity ?? 1) === 1) return;
  const faded = opacity < 1;
  // Its materialization would otherwise make it solid again for each picture.
  if (craft.rez) craft.rez.seeThrough = faded;
  if (faded !== !!craft.depthFirst) faded ? showNearestOnly(craft) : showAll(craft);
  craft.opacity = opacity;
  craft.root.traverse((o) => {
    if (o.userData.seeThroughDepth) return;
    for (const material of materialsOf(o)) {
      if (!fades(material)) continue;
      const base = material.userData.opacityBase ??= { opacity: material.opacity, transparent: material.transparent, forceSinglePass: material.forceSinglePass };
      const transparent = base.transparent || faded;
      if (material.transparent !== transparent) { material.transparent = transparent; material.needsUpdate = true; }
      // Two passes, back faces and then front, would look up each material's program anew for each.
      material.forceSinglePass = faded || base.forceSinglePass;
      material.opacity = base.opacity * opacity;
    }
  });
}
function showNearestOnly(craft) {
  const depths = [], ordered = [];
  craft.root.traverse((o) => {
    const materials = materialsOf(o);
    if (!materials.length || !materials.every(fades)) return;
    ordered.push([o, o.renderOrder]);
    if (o.isMesh && !o.isInstancedMesh && !materials.some((m) => m.transparent || !m.depthWrite)) depths.push(o);
  });
  for (const [o, order] of ordered) o.renderOrder = order + ORDER.surfaces;
  craft.depthFirst = { ordered, meshes: depths.map((o) => {
    const mesh = new THREE.Mesh(o.geometry, depthMaterial(materialsOf(o)[0].side));
    mesh.name = 'See-through depth'; mesh.renderOrder = ORDER.depth; mesh.frustumCulled = o.frustumCulled;
    mesh.userData.seeThroughDepth = mesh.userData.breakupExclude = true; mesh.raycast = () => {};
    o.add(mesh);
    return mesh;
  }) };
}
function showAll(craft) {
  for (const mesh of craft.depthFirst.meshes) mesh.removeFromParent();
  for (const [o, order] of craft.depthFirst.ordered) o.renderOrder = order;
  craft.depthFirst = null;
}
