/**
 * @file Perspective camera + OrbitControls, with an optional "follow the
 * hiker" mode that gently eases the orbit target toward the walker.
 */

import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

/**
 * @param {THREE.WebGLRenderer} renderer
 * @param {import('../presets.js').Preset} preset
 * @returns {{
 *   camera:THREE.PerspectiveCamera,
 *   controls:OrbitControls,
 *   frame:(preset:import('../presets.js').Preset)=>void,
 *   follow:(target:THREE.Vector3|null)=>void,
 *   update:()=>void
 * }}
 */
export function setupCamera(renderer, preset) {
  const camera = new THREE.PerspectiveCamera(55, 1, 0.1, 200);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;

  /** @type {THREE.Vector3|null} */
  let followTarget = null;
  const desired = new THREE.Vector3();

  function frame(p) {
    const { xMin, xMax, yMin, yMax } = p.domain;
    const cx = (xMin + xMax) / 2;
    const cy = (yMin + yMax) / 2;
    const span = Math.max(xMax - xMin, yMax - yMin);
    camera.position.set(cx + span * 0.9, span * 0.9, cy + span * 1.1);
    controls.target.set(cx, 0, cy);
    controls.update();
  }

  /** @param {THREE.Vector3|null} target */
  function follow(target) {
    followTarget = target;
  }

  function update() {
    if (followTarget) {
      desired.copy(followTarget);
      controls.target.lerp(desired, 0.05); // ease, don't snap
    }
    controls.update();
  }

  frame(preset);
  return { camera, controls, frame, follow, update };
}
