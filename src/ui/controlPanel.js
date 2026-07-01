/**
 * @file lil-gui control panel. All UI strings are English (per gfx-lab rules).
 * Terrain and route are two independent dropdowns so any height field can be
 * combined with any constraint curve. The panel mutates `state` and fires
 * callbacks; it knows nothing about the 3D scene.
 */

import GUI from 'lil-gui';
import { TERRAINS, ROUTES } from '../presets.js';
import { optionsOf } from './presetSelector.js';

/**
 * @typedef {Object} PanelState
 * @property {string}  terrain
 * @property {string}  route
 * @property {number}  speed
 * @property {number}  heightScale
 * @property {boolean} showHiker
 * @property {boolean} showFlag
 * @property {boolean} showGradF
 * @property {boolean} showGradG
 * @property {boolean} showContours
 * @property {boolean} showPath
 * @property {boolean} transparentTerrain
 */

/**
 * @typedef {Object} PanelCallbacks
 * @property {(id:string)=>void}   onTerrain
 * @property {(id:string)=>void}   onRoute
 * @property {(v:number)=>void}    onHeightScale
 * @property {()=>void}            onVisibility
 * @property {()=>void}            onGo
 * @property {()=>void}            onReset
 * @property {()=>void}            onPause
 */

/**
 * @param {PanelState} state
 * @param {PanelCallbacks} cb
 * @returns {GUI}
 */
export function buildControlPanel(state, cb) {
  const gui = new GUI({ title: 'Lagrange Mountaineer' });

  const scene = gui.addFolder('Scene');
  scene
    .add(state, 'terrain', optionsOf(TERRAINS))
    .name('Terrain (f)')
    .onChange((id) => cb.onTerrain(id));
  scene
    .add(state, 'route', optionsOf(ROUTES))
    .name('Route (g=0)')
    .onChange((id) => cb.onRoute(id));
  scene
    .add(state, 'heightScale', 0.1, 1.2, 0.05)
    .name('Height Scale')
    .onChange((v) => cb.onHeightScale(v));

  const params = gui.addFolder('Parameters');
  params.add(state, 'speed', 0.1, 3, 0.1).name('Animation Speed');

  const vis = gui.addFolder('Visibility');
  vis.add(state, 'showHiker').name('Hiker').onChange(cb.onVisibility);
  vis.add(state, 'showFlag').name('Flag').onChange(cb.onVisibility);
  vis.add(state, 'showGradF').name('∇f Vector').onChange(cb.onVisibility);
  vis.add(state, 'showGradG').name('∇g Vector').onChange(cb.onVisibility);
  vis.add(state, 'showContours').name('Contour Lines').onChange(cb.onVisibility);
  vis.add(state, 'showPath').name('Constraint Path').onChange(cb.onVisibility);
  vis.add(state, 'transparentTerrain').name('Transparent Terrain').onChange(cb.onVisibility);

  const actions = gui.addFolder('Actions');
  actions.add({ go: cb.onGo }, 'go').name('Go');
  actions.add({ reset: cb.onReset }, 'reset').name('Reset');
  actions.add({ toggle: cb.onPause }, 'toggle').name('Pause / Resume');

  return gui;
}
