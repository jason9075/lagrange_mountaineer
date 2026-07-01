/**
 * @file Single source of truth for the math→world coordinate mapping.
 *
 * Math plane (x, y) maps to world (x, height, y): world Y is "up" and equals
 * the terrain height f(x,y)·heightScale, while world X/Z carry the math plane.
 * Every scene module must go through here so the terrain, path, hiker and
 * arrows all agree on where a point lives.
 */

import * as THREE from 'three';

/**
 * @param {number} x math x
 * @param {number} y math y
 * @param {number} z world height (already scaled)
 * @returns {THREE.Vector3}
 */
export const toWorld = (x, y, z) => new THREE.Vector3(x, z, y);

/**
 * World-space position of a math point sitting on the terrain surface.
 * @param {import('../presets.js').Preset} preset
 * @param {number} x
 * @param {number} y
 * @param {number} heightScale
 * @param {number} [lift] small offset to avoid z-fighting with the surface
 * @returns {THREE.Vector3}
 */
export function surfacePoint(preset, x, y, heightScale, lift = 0) {
  return toWorld(x, y, preset.f(x, y) * heightScale + lift);
}
