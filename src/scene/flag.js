/**
 * @file Summit / basin flag. Hidden (scale 0) until the hiker arrives, then
 * springs up with a small overshoot. Red marks a high point (local maximum),
 * blue a low point (local minimum). Cloth waves with a cheap sine on the
 * vertices — no external tween library.
 */

import * as THREE from 'three';

const FLAG_RED = 0xe74c3c; // high point (maximum)
const FLAG_BLUE = 0x2e86ab; // low point (minimum)

/**
 * @returns {{
 *   group:THREE.Group,
 *   setAt:(pos:THREE.Vector3)=>void,
 *   setKind:(kind:'max'|'min')=>void,
 *   setHighlight:(on:boolean)=>void,
 *   setProgress:(p:number)=>void,
 *   wave:(t:number)=>void
 * }}
 */
export function createFlag() {
  const group = new THREE.Group();
  group.name = 'flag';
  group.scale.setScalar(0);

  const POLE_H = 0.95; // taller pole so the flag stands well clear of the summit
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x8a6a3d, roughness: 0.8 }); // wood
  const pole = new THREE.Mesh(
    new THREE.CylinderGeometry(0.014, 0.014, POLE_H, 8),
    poleMat,
  );
  pole.position.y = POLE_H / 2;

  const clothGeo = new THREE.PlaneGeometry(0.26, 0.16, 12, 6);
  clothGeo.translate(0.13, POLE_H - 0.12, 0);
  const clothMat = new THREE.MeshStandardMaterial({
    color: FLAG_RED,
    side: THREE.DoubleSide,
    roughness: 0.7,
  });
  const cloth = new THREE.Mesh(clothGeo, clothMat);

  group.add(pole, cloth);

  const base = clothGeo.attributes.position.array.slice();

  /** @param {THREE.Vector3} pos */
  function setAt(pos) {
    group.position.copy(pos);
  }

  /** @param {'max'|'min'} kind red = high point, blue = low point */
  function setKind(kind) {
    clothMat.color.set(kind === 'min' ? FLAG_BLUE : FLAG_RED);
  }

  /** Glow the flag on hover. @param {boolean} on */
  function setHighlight(on) {
    const intensity = on ? 0.7 : 0;
    clothMat.emissive.set(0xfff2cc);
    clothMat.emissiveIntensity = intensity;
    poleMat.emissive.set(0xfff2cc);
    poleMat.emissiveIntensity = intensity;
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

  return { group, setAt, setKind, setHighlight, setProgress, wave };
}
