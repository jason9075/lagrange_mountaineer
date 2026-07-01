/**
 * @file Perspective camera + OrbitControls. Orbit is the only mode; the user
 * drives the view by dragging. `frame()` positions the camera once at boot and
 * is deliberately not called again on preset changes, so switching terrain or
 * route never disturbs the viewpoint.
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
 *   update:()=>void
 * }}
 */
export function setupCamera(renderer, preset) {
  const camera = new THREE.PerspectiveCamera(55, 1, 0.1, 200);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;

  function frame(p) {
    const { xMin, xMax, yMin, yMax } = p.domain;
    const cx = (xMin + xMax) / 2;
    const cy = (yMin + yMax) / 2;
    const span = Math.max(xMax - xMin, yMax - yMin);
    camera.position.set(cx + span * 0.62, span * 0.6, cy + span * 0.78);
    controls.target.set(cx, 0, cy);
    controls.update();
  }

  function update() {
    controls.update();
  }

  frame(preset);
  return { camera, controls, frame, update };
}
