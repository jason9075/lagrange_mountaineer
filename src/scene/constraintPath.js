/**
 * @file Builds the "hiking trail": the g=0 curve draped over the terrain as a
 * flat rectangular ribbon (a boardwalk-like strip), plus the ordered
 * world-space points the hiker walks along.
 */

import * as THREE from 'three';
import { surfacePoint } from './coords.js';

const UP = new THREE.Vector3(0, 1, 0);

/**
 * @param {Array<[number,number]>} pathPoints ordered (x,y) samples of g=0
 * @param {import('../presets.js').Preset} preset
 * @param {{closed?:boolean, heightScale?:number, width?:number}} [opts]
 * @returns {{ group:THREE.Group, worldPoints:THREE.Vector3[] }}
 */
export function createConstraintPath(pathPoints, preset, opts = {}) {
  const heightScale = opts.heightScale ?? 0.6;
  const closed = opts.closed ?? false;
  const width = opts.width ?? 0.18;
  const half = width / 2;

  // Lift slightly above the surface so the strip is never z-fought away.
  const worldPoints = pathPoints.map(([x, y]) =>
    surfacePoint(preset, x, y, heightScale, 0.03),
  );

  // Build a flat ribbon: two offset vertices per sample, perpendicular to the
  // curve's tangent and kept horizontal (side = up × tangent).
  const n = worldPoints.length;
  const positions = [];
  const tangent = new THREE.Vector3();
  const side = new THREE.Vector3();
  for (let i = 0; i < n; i++) {
    const prev = worldPoints[(i - 1 + n) % n];
    const next = worldPoints[(i + 1) % n];
    tangent.subVectors(next, prev);
    side.crossVectors(UP, tangent);
    if (side.lengthSq() < 1e-8) side.set(1, 0, 0);
    side.normalize().multiplyScalar(half);
    const p = worldPoints[i];
    positions.push(p.x + side.x, p.y + side.y, p.z + side.z); // left
    positions.push(p.x - side.x, p.y - side.y, p.z - side.z); // right
  }

  const indices = [];
  const segs = closed ? n : n - 1;
  for (let i = 0; i < segs; i++) {
    const a = (i * 2) % (n * 2);
    const b = a + 1;
    const c = ((i + 1) * 2) % (n * 2);
    const d = c + 1;
    indices.push(a, b, d, a, d, c); // two triangles per quad
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();

  const material = new THREE.MeshStandardMaterial({
    color: 0xb5763b, // packed-dirt trail
    roughness: 0.95,
    metalness: 0.0,
    side: THREE.DoubleSide,
  });

  const group = new THREE.Group();
  group.name = 'constraintPath';
  group.add(new THREE.Mesh(geometry, material));
  return { group, worldPoints };
}
