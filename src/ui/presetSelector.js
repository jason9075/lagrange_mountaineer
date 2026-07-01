/**
 * @file Adapts the TERRAINS / ROUTES lists to lil-gui dropdowns. Keeps the
 * data-shape knowledge out of the panel and the scene.
 */

/**
 * Build a `{ label: id }` map for a lil-gui dropdown.
 * @param {Array<{id:string,label:string}>} items
 * @returns {Record<string,string>}
 */
export function optionsOf(items) {
  return Object.fromEntries(items.map((it) => [it.label, it.id]));
}

/**
 * @template {{id:string}} T
 * @param {T[]} items
 * @param {string} id
 * @returns {T|undefined}
 */
export function findById(items, id) {
  return items.find((it) => it.id === id);
}
