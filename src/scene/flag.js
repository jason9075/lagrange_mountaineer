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

  const POLE_H = 0.95; // taller pole so the flag stands well clear of the summit
  const pole = new THREE.Mesh(
    new THREE.CylinderGeometry(0.014, 0.014, POLE_H, 8),
    new THREE.MeshStandardMaterial({ color: 0x8a6a3d, roughness: 0.8 }), // wooden pole
  );
  pole.position.y = POLE_H / 2;

  const clothGeo = new THREE.PlaneGeometry(0.26, 0.16, 12, 6);
  clothGeo.translate(0.13, POLE_H - 0.12, 0);
  const cloth = new THREE.Mesh(
    clothGeo,
    new THREE.MeshStandardMaterial({
      color: 0xe74c3c, // bright summit pennant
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
