/**
 * @file Helpers that adapt the PRESETS list to a lil-gui dropdown.
 * Kept separate from the panel so the preset data shape is the only thing
 * this module knows about.
 */

/**
 * Build a `{ label: id }` map for lil-gui's dropdown options.
 * @param {import('../presets.js').Preset[]} presets
 * @returns {Record<string,string>}
 */
export function presetOptions(presets) {
  return Object.fromEntries(presets.map((p) => [p.label, p.id]));
}

/**
 * @param {import('../presets.js').Preset[]} presets
 * @param {string} id
 * @returns {import('../presets.js').Preset|undefined}
 */
export function findPreset(presets, id) {
  return presets.find((p) => p.id === id);
}
