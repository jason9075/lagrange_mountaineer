/**
 * @file Builds the f(x,y) terrain as a coloured height-field mesh.
 */

import * as THREE from 'three';

/** Nord-flavoured elevation ramp: low = teal/blue, high = yellow/brown. */
const RAMP = [
  { t: 0.0, c: new THREE.Color(0x5e81ac) },
  { t: 0.35, c: new THREE.Color(0x8fbcbb) },
  { t: 0.6, c: new THREE.Color(0xa3be8c) },
  { t: 0.8, c: new THREE.Color(0xebcb8b) },
  { t: 1.0, c: new THREE.Color(0xd08770) },
];

/** Sample the ramp at normalised height u ∈ [0,1]. */
function rampColor(u, out) {
  for (let k = 1; k < RAMP.length; k++) {
    if (u <= RAMP[k].t) {
      const lo = RAMP[k - 1];
      const hi = RAMP[k];
      const local = (u - lo.t) / (hi.t - lo.t || 1);
      return out.copy(lo.c).lerp(hi.c, local);
    }
  }
  return out.copy(RAMP[RAMP.length - 1].c);
}

/**
 * @param {import('../presets.js').Preset} preset
 * @param {{segments?:number, heightScale?:number, wireframe?:boolean}} [opts]
 * @returns {THREE.Mesh}
 */
export function createTerrain(preset, opts = {}) {
  const segments = opts.segments ?? 90;
  const heightScale = opts.heightScale ?? 0.6;
  const { xMin, xMax, yMin, yMax } = preset.domain;

  const geometry = new THREE.PlaneGeometry(
    xMax - xMin,
    yMax - yMin,
    segments,
    segments,
  );

  const pos = geometry.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const cx = (xMin + xMax) / 2;
  const cy = (yMin + yMax) / 2;

  // First pass: displace vertices and record height range for the colormap.
  const heights = new Float32Array(pos.count);
  let minH = Infinity;
  let maxH = -Infinity;
  for (let i = 0; i < pos.count; i++) {
    const mx = pos.getX(i) + cx;
    const my = pos.getY(i) + cy;
    const h = preset.f(mx, my) * heightScale;
    heights[i] = h;
    if (h < minH) minH = h;
    if (h > maxH) maxH = h;
    // Reshape into world space (x, height, y); overwrites the flat plane.
    pos.setXYZ(i, mx, h, my);
  }

  // Second pass: colormap by normalised height.
  const tmp = new THREE.Color();
  const span = maxH - minH || 1;
  for (let i = 0; i < pos.count; i++) {
    rampColor((heights[i] - minH) / span, tmp);
    colors[i * 3] = tmp.r;
    colors[i * 3 + 1] = tmp.g;
    colors[i * 3 + 2] = tmp.b;
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geometry.computeVertexNormals();

  const material = new THREE.MeshStandardMaterial({
    vertexColors: true,
    wireframe: opts.wireframe ?? false,
    roughness: 0.85,
    metalness: 0.05,
    flatShading: false,
    side: THREE.DoubleSide,
  });

  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'terrain';
  return mesh;
}
