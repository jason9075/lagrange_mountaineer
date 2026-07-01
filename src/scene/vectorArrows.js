/**
 * @file The ∇f (red) and ∇g (blue) gradient arrows that follow the hiker.
 * When the two become parallel they both turn gold to flag the critical point.
 */

import * as THREE from 'three';

const RED = 0xd1495b; // ∇f
const BLUE = 0x2e86ab; // ∇g
const GOLD = 0xf4c430; // parallel → critical point

/**
 * @returns {{
 *   group:THREE.Group,
 *   update:(origin:THREE.Vector3, gradF:[number,number], gradG:[number,number], parallel:boolean)=>void
 * }}
 */
export function createArrows() {
  const group = new THREE.Group();
  group.name = 'vectorArrows';

  const up = new THREE.Vector3(0, 1, 0);
  const arrowF = new THREE.ArrowHelper(up, new THREE.Vector3(), 0.6, RED, 0.16, 0.09);
  const arrowG = new THREE.ArrowHelper(up, new THREE.Vector3(), 0.6, BLUE, 0.16, 0.09);
  group.add(arrowF, arrowG);

  const dir = new THREE.Vector3();

  /**
   * Gradients live on the (x,y) math plane; here we lay them flat in world
   * XZ so they visibly "point along the ground" from the hiker's feet.
   * @param {THREE.Vector3} origin
   * @param {[number,number]} gradF
   * @param {[number,number]} gradG
   * @param {boolean} parallel
   */
  function update(origin, gradF, gradG, parallel) {
    arrowF.position.copy(origin);
    arrowG.position.copy(origin);

    dir.set(gradF[0], 0, gradF[1]);
    if (dir.lengthSq() > 1e-9) arrowF.setDirection(dir.normalize());
    dir.set(gradG[0], 0, gradG[1]);
    if (dir.lengthSq() > 1e-9) arrowG.setDirection(dir.normalize());

    // Normalised lengths keep arrows readable regardless of gradient scale.
    arrowF.setLength(0.7, 0.16, 0.09);
    arrowG.setLength(0.55, 0.14, 0.08);

    arrowF.setColor(parallel ? GOLD : RED);
    arrowG.setColor(parallel ? GOLD : BLUE);
  }

  return { group, update };
}
