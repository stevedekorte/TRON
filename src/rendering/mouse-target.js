import * as THREE from 'three';
import { TANK } from '../game/tank.js';
import { BOSS_TANK } from '../game/boss-tank.js';
import { groundUnder } from '../levels/ground.js';

// The barrel is offset from the turret pivot (about 2.4 m left, 7.2 m forward of it),
// so pointing it parallel to the view would miss by that offset. Solve for the turret
// heading whose barrel line passes through the point under the aim dot, from the pivot's
// fixed geometry. It does not depend on the current turret heading: aiming from the
// muzzle's present position made the target move as the turret turned (the muzzle
// orbits the pivot), and the turret chased its own changing target.
export function barrel(run) {
  // The double-turret boss fires from the midpoint of its two centred barrels.
  if (run.boss) {
    const [m] = BOSS_TANK.muzzles;
    return { pivot: BOSS_TANK.pivot, side: 0, forward: BOSS_TANK.pivot[2] - m[2], height: m[1] };
  }
  return {
    pivot: TANK.pivot,
    side: TANK.muzzle[0] - TANK.pivot[0], // + right, in turret space
    forward: TANK.pivot[2] - TANK.muzzle[2], // muzzle ahead of the pivot
    height: TANK.muzzle[1],
  };
}

/** Turret heading and pitch that put the cannon's line of fire through world point
 * (x, y, s), plus the distance along the barrel to it. */
export function barrelAimAt(run, point) {
  const b = barrel(run),
    [px, , pz] = b.pivot;
  const pivot = {
    x: run.x + Math.cos(run.yaw) * px + Math.sin(run.yaw) * pz,
    s: run.s + Math.sin(run.yaw) * px - Math.cos(run.yaw) * pz,
  };
  const dx = point.x - pivot.x,
    ds = point.s - pivot.s,
    range = Math.hypot(dx, ds);
  const bearing = Math.atan2(-dx, ds);
  // Inside the barrel's offset no heading reaches the point; aim as near as possible.
  const offset = Math.asin(THREE.MathUtils.clamp(b.side / Math.max(range, 1e-6), -1, 1));
  const along = Math.max(range * Math.cos(offset) - b.forward, 1);
  const pitch = Math.atan2(point.y - b.height - groundUnder(run), along);
  return { yaw: bearing + offset, pitch, range: along / Math.cos(pitch) };
}

export function mouseTarget(run, look, camera, roots) {
  if (!look) return null;
  const { yaw, pitch } = look;
  const direction = new THREE.Vector3(
    -Math.sin(yaw) * Math.cos(pitch),
    Math.sin(pitch),
    -Math.cos(yaw) * Math.cos(pitch),
  );
  const ray = new THREE.Raycaster(camera.position, direction, 0, 12000),
    meshes = [];
  for (const root of roots) {
    if (!root) continue;
    root.updateWorldMatrix(true, true);
    root.traverseVisible((o) => {
      if (o.isMesh && !o.isSprite && !(o.material?.transparent && o.material?.depthWrite === false))
        meshes.push(o);
    });
  }
  const hit = ray.intersectObjects(meshes, false)[0];
  const point = hit?.point || ray.ray.at(12000, new THREE.Vector3());
  const aim = barrelAimAt(run, { x: point.x, y: point.y, s: -point.z });
  // The gun marker is drawn where the barrel line reaches this range.
  look.range = aim.range;
  return { yaw: aim.yaw, pitch: aim.pitch };
}
