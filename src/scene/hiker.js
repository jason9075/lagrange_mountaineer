/**
 * @file A minimal hiker: a capsule body + sphere head. The animation layer
 * places it along the trail; it carries no math itself.
 */

import * as THREE from 'three';

/**
 * @returns {{
 *   group:THREE.Group,
 *   placeAt:(pos:THREE.Vector3, lookTarget:THREE.Vector3)=>void
 * }}
 */
export function createHiker() {
  const group = new THREE.Group();
  group.name = 'hiker';

  const bodyMat = new THREE.MeshStandardMaterial({ color: 0xc0392b, roughness: 0.6 }); // red jacket
  const headMat = new THREE.MeshStandardMaterial({ color: 0xe8b98a, roughness: 0.6 }); // skin/hat

  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.09, 0.22, 12), bodyMat);
  body.position.y = 0.11;
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.07, 16, 16), headMat);
  head.position.y = 0.29;

  group.add(body, head);

  const up = new THREE.Vector3(0, 1, 0);
  const flat = new THREE.Vector3();

  /**
   * @param {THREE.Vector3} pos foot position on the trail
   * @param {THREE.Vector3} lookTarget point to face (kept level with the hiker)
   */
  function placeAt(pos, lookTarget) {
    group.position.copy(pos);
    flat.copy(lookTarget);
    flat.y = pos.y; // keep the figure upright — only yaw toward the target
    if (flat.distanceToSquared(pos) > 1e-8) group.up.copy(up), group.lookAt(flat);
  }

  return { group, placeAt };
}
