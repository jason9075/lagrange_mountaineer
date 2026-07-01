/**
 * @file Builds the "hiking trail": the g=0 curve draped over the terrain as a
 * TubeGeometry, plus the ordered world-space points the hiker walks along.
 */

import * as THREE from 'three';
import { surfacePoint } from './coords.js';

/**
 * @param {Array<[number,number]>} pathPoints ordered (x,y) samples of g=0
 * @param {import('../presets.js').Preset} preset
 * @param {{closed?:boolean, heightScale?:number, radius?:number}} [opts]
 * @returns {{ group:THREE.Group, worldPoints:THREE.Vector3[], curve:THREE.CatmullRomCurve3 }}
 */
export function createConstraintPath(pathPoints, preset, opts = {}) {
  const heightScale = opts.heightScale ?? 0.6;
  const closed = opts.closed ?? false;
  const radius = opts.radius ?? 0.035;

  // Lift slightly above the surface so the trail is never z-fought away.
  const worldPoints = pathPoints.map(([x, y]) =>
    surfacePoint(preset, x, y, heightScale, 0.02),
  );

  const curve = new THREE.CatmullRomCurve3(worldPoints, closed, 'centripetal');
  const tube = new THREE.TubeGeometry(
    curve,
    Math.max(64, pathPoints.length),
    radius,
    8,
    closed,
  );
  const material = new THREE.MeshStandardMaterial({
    color: 0xb5763b, // packed-dirt trail
    roughness: 0.95,
    metalness: 0.0,
  });

  const group = new THREE.Group();
  group.name = 'constraintPath';
  group.add(new THREE.Mesh(tube, material));
  return { group, worldPoints, curve };
}
