/**
 * @file Summit flag. Hidden (scale 0) until the hiker reaches the target, then
 * springs up with a small overshoot. Cloth waves with a cheap sine on the
 * vertices — no external tween library.
 */

import * as THREE from 'three';

/**
 * @returns {{
 *   group:THREE.Group,
 *   setAt:(pos:THREE.Vector3)=>void,
 *   setProgress:(p:number)=>void,
 *   wave:(t:number)=>void
 * }}
 */
export function createFlag() {
  const group = new THREE.Group();
  group.name = 'flag';
  group.scale.setScalar(0);

  const pole = new THREE.Mesh(
    new THREE.CylinderGeometry(0.012, 0.012, 0.5, 8),
    new THREE.MeshStandardMaterial({ color: 0xeceff4, roughness: 0.4 }),
  );
  pole.position.y = 0.25;

  const clothGeo = new THREE.PlaneGeometry(0.22, 0.14, 12, 6);
  clothGeo.translate(0.11, 0.42, 0);
  const cloth = new THREE.Mesh(
    clothGeo,
    new THREE.MeshStandardMaterial({
      color: 0xa3be8c,
      side: THREE.DoubleSide,
      roughness: 0.7,
    }),
  );

  group.add(pole, cloth);

  const base = clothGeo.attributes.position.array.slice();

  /** @param {THREE.Vector3} pos */
  function setAt(pos) {
    group.position.copy(pos);
  }

  /**
   * Spring-in with overshoot. p ∈ [0,1] drives the plant animation.
   * @param {number} p
   */
  function setProgress(p) {
    const c = Math.min(1, Math.max(0, p));
    const eased = c < 1 ? 1 - Math.pow(1 - c, 3) : 1;
    const overshoot = 1 + 0.12 * Math.sin(c * Math.PI); // gentle bounce
    group.scale.setScalar(eased * overshoot);
  }

  /** @param {number} t elapsed seconds */
  function wave(t) {
    const pos = clothGeo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = base[i * 3];
      pos.setZ(i, Math.sin(x * 22 + t * 6) * 0.02 * (x - 0.0));
    }
    pos.needsUpdate = true;
  }

  return { group, setAt, setProgress, wave };
}
