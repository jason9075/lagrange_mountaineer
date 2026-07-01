/**
 * @file Draws f(x,y) contour lines hugging the terrain surface.
 *
 * Uses the same marching-squares idea as the constraint sampler, but at
 * several f-levels. Seeing the contour tangent to the constraint path at the
 * critical point is the whole pedagogical point (guidelines §10).
 */

import * as THREE from 'three';
import { toWorld } from './coords.js';

/** Marching squares returning raw segments for a single iso-level. */
function isoSegments(preset, level, res) {
  const { xMin, xMax, yMin, yMax } = preset.domain;
  const dx = (xMax - xMin) / res;
  const dy = (yMax - yMin) / res;
  const val = (i, j) => preset.f(xMin + i * dx, yMin + j * dy) - level;
  const interp = (x1, y1, v1, x2, y2, v2) => {
    const t = v1 / (v1 - v2);
    return [x1 + t * (x2 - x1), y1 + t * (y2 - y1)];
  };
  const segs = [];
  for (let j = 0; j < res; j++) {
    for (let i = 0; i < res; i++) {
      const x0 = xMin + i * dx;
      const y0 = yMin + j * dy;
      const x1 = x0 + dx;
      const y1 = y0 + dy;
      const v00 = val(i, j);
      const v10 = val(i + 1, j);
      const v11 = val(i + 1, j + 1);
      const v01 = val(i, j + 1);
      let idx = 0;
      if (v00 > 0) idx |= 1;
      if (v10 > 0) idx |= 2;
      if (v11 > 0) idx |= 4;
      if (v01 > 0) idx |= 8;
      if (idx === 0 || idx === 15) continue;
      const eb = () => interp(x0, y0, v00, x1, y0, v10);
      const er = () => interp(x1, y0, v10, x1, y1, v11);
      const et = () => interp(x1, y1, v11, x0, y1, v01);
      const el = () => interp(x0, y1, v01, x0, y0, v00);
      const push = (a, b) => segs.push(a, b);
      switch (idx) {
        case 1: case 14: push(el(), eb()); break;
        case 2: case 13: push(eb(), er()); break;
        case 3: case 12: push(el(), er()); break;
        case 4: case 11: push(er(), et()); break;
        case 6: case 9: push(eb(), et()); break;
        case 7: case 8: push(el(), et()); break;
        case 5: push(el(), eb()); push(er(), et()); break;
        case 10: push(eb(), er()); push(et(), el()); break;
        default: break;
      }
    }
  }
  return segs;
}

/**
 * @param {import('../presets.js').Preset} preset
 * @param {{levels?:number, resolution?:number, heightScale?:number}} [opts]
 * @returns {THREE.LineSegments}
 */
export function createContours(preset, opts = {}) {
  const levels = opts.levels ?? 12;
  const res = opts.resolution ?? 120;
  const heightScale = opts.heightScale ?? 0.6;
  const { xMin, xMax, yMin, yMax } = preset.domain;

  // Determine the f range by sampling the domain corners + a coarse grid.
  let minF = Infinity;
  let maxF = -Infinity;
  const probe = 24;
  for (let i = 0; i <= probe; i++) {
    for (let j = 0; j <= probe; j++) {
      const v = preset.f(
        xMin + ((xMax - xMin) * i) / probe,
        yMin + ((yMax - yMin) * j) / probe,
      );
      if (v < minF) minF = v;
      if (v > maxF) maxF = v;
    }
  }

  const vertices = [];
  for (let l = 1; l <= levels; l++) {
    const level = minF + ((maxF - minF) * l) / (levels + 1);
    const segs = isoSegments(preset, level, res);
    for (const [x, y] of segs) {
      const p = toWorld(x, y, level * heightScale + 0.01);
      vertices.push(p.x, p.y, p.z);
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  const material = new THREE.LineBasicMaterial({
    color: 0x3b2f22, // dark earthy brown, readable on grass/rock/snow
    transparent: true,
    opacity: 0.35,
  });
  const lines = new THREE.LineSegments(geometry, material);
  lines.name = 'contours';
  return lines;
}
