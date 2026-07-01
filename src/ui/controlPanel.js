/**
 * @file lil-gui control panel. All UI strings are English (per gfx-lab rules).
 * The panel mutates the shared `state` object and fires callbacks so main.js
 * can react without the panel knowing anything about the 3D scene.
 */

import GUI from 'lil-gui';
import { PRESETS } from '../presets.js';
import { presetOptions } from './presetSelector.js';

/**
 * @typedef {Object} PanelState
 * @property {string}  preset
 * @property {number}  speed        walking speed multiplier
 * @property {number}  heightScale
 * @property {string}  cameraMode   'Orbit' | 'Follow'
 * @property {boolean} showHiker
 * @property {boolean} showFlag
 * @property {boolean} showGradF
 * @property {boolean} showGradG
 * @property {boolean} showContours
 * @property {boolean} showPath
 */

/**
 * @typedef {Object} PanelCallbacks
 * @property {(id:string)=>void}     onPreset
 * @property {(v:number)=>void}      onHeightScale
 * @property {()=>void}              onVisibility
 * @property {(mode:string)=>void}   onCameraMode
 * @property {()=>void}              onGo
 * @property {()=>void}              onReset
 * @property {()=>void}              onPause
 */

/**
 * @param {PanelState} state
 * @param {PanelCallbacks} cb
 * @returns {GUI}
 */
export function buildControlPanel(state, cb) {
  const gui = new GUI({ title: 'Lagrange Mountaineer' });

  const params = gui.addFolder('Parameters');
  params
    .add(state, 'preset', presetOptions(PRESETS))
    .name('Preset')
    .onChange((id) => cb.onPreset(id));
  params.add(state, 'speed', 0.1, 3, 0.1).name('Animation Speed');
  params
    .add(state, 'heightScale', 0.1, 1.2, 0.05)
    .name('Height Scale')
    .onChange((v) => cb.onHeightScale(v));
  params
    .add(state, 'cameraMode', ['Orbit', 'Follow'])
    .name('Camera')
    .onChange((m) => cb.onCameraMode(m));

  const vis = gui.addFolder('Visibility');
  vis.add(state, 'showHiker').name('Hiker').onChange(cb.onVisibility);
  vis.add(state, 'showFlag').name('Flag').onChange(cb.onVisibility);
  vis.add(state, 'showGradF').name('∇f Vector').onChange(cb.onVisibility);
  vis.add(state, 'showGradG').name('∇g Vector').onChange(cb.onVisibility);
  vis.add(state, 'showContours').name('Contour Lines').onChange(cb.onVisibility);
  vis.add(state, 'showPath').name('Constraint Path').onChange(cb.onVisibility);

  const actions = gui.addFolder('Actions');
  const paused = { toggle: cb.onPause };
  actions.add({ go: cb.onGo }, 'go').name('Go');
  actions.add({ reset: cb.onReset }, 'reset').name('Reset');
  actions.add(paused, 'toggle').name('Pause / Resume');

  return gui;
}
