/**
 * @file Preset definitions for the Lagrange Mountaineer.
 *
 * Each preset is pure data + analytic functions. Gradients are hand-written
 * closed-form expressions (not numeric differentiation) because this is a
 * teaching tool where the arrows must be exact, not merely generic.
 *
 * @typedef {Object} Preset
 * @property {string}  id        Stable identifier.
 * @property {string}  label     English UI label.
 * @property {(x:number,y:number)=>number}         f       Terrain height field.
 * @property {(x:number,y:number)=>[number,number]} grad_f Gradient of f.
 * @property {(x:number,y:number)=>number}         g       Constraint; the path is g=0.
 * @property {(x:number,y:number)=>[number,number]} grad_g Gradient of g.
 * @property {{xMin:number,xMax:number,yMin:number,yMax:number}} domain
 * @property {[number,number]} startPoint  Hiker spawn (projected onto g=0).
 * @property {string}  note      Short English hint shown in the UI.
 */

/** @type {Preset[]} */
export const PRESETS = [
  {
    id: 'circle-linear',
    label: 'x + y  on  x² + y² = 1',
    f: (x, y) => x + y,
    grad_f: () => [1, 1],
    g: (x, y) => x * x + y * y - 1,
    grad_g: (x, y) => [2 * x, 2 * y],
    domain: { xMin: -2, xMax: 2, yMin: -2, yMax: 2 },
    startPoint: [1, 0],
    note: 'Classic entry problem. Analytic solution (±√2/2, ±√2/2).',
  },
  {
    id: 'monkey-circle',
    label: 'x²y  on  x² + y² = 3',
    f: (x, y) => x * x * y,
    grad_f: (x, y) => [2 * x * y, x * x],
    g: (x, y) => x * x + y * y - 3,
    grad_g: (x, y) => [2 * x, 2 * y],
    domain: { xMin: -2.5, xMax: 2.5, yMin: -2.5, yMax: 2.5 },
    startPoint: [Math.sqrt(3), 0],
    note: 'Several critical points: saddles vs. true extrema.',
  },
  {
    id: 'linear-distance',
    label: 'x² + y²  on  x + y = 1',
    f: (x, y) => x * x + y * y,
    grad_f: (x, y) => [2 * x, 2 * y],
    g: (x, y) => x + y - 1,
    grad_g: () => [1, 1],
    domain: { xMin: -2, xMax: 2, yMin: -2, yMax: 2 },
    startPoint: [1.5, -0.5],
    note: 'Closest point on a line — the shortest-distance problem.',
  },
  {
    id: 'ellipse-hyperbola',
    label: 'xy  on  x²/8 + y²/2 = 1',
    f: (x, y) => x * y,
    grad_f: (x, y) => [y, x],
    g: (x, y) => (x * x) / 8 + (y * y) / 2 - 1,
    grad_g: (x, y) => [x / 4, y],
    domain: { xMin: -3.5, xMax: 3.5, yMin: -2, yMax: 2 },
    startPoint: [Math.sqrt(8), 0],
    note: 'Non-circular constraint (ellipse).',
  },
  {
    id: 'offset-circle',
    label: '-(x² + y²)  on  (x-1)² + (y-1)² = 2',
    f: (x, y) => -(x * x + y * y),
    grad_f: (x, y) => [-2 * x, -2 * y],
    g: (x, y) => (x - 1) * (x - 1) + (y - 1) * (y - 1) - 2,
    grad_g: (x, y) => [2 * (x - 1), 2 * (y - 1)],
    domain: { xMin: -2, xMax: 3.5, yMin: -2, yMax: 3.5 },
    startPoint: [1 + Math.SQRT2, 1],
    note: 'Off-centre circle — gradients around a translated origin.',
  },
  {
    id: 'saddle-circle',
    label: 'x² - y²  on  x² + y² = 4',
    f: (x, y) => x * x - y * y,
    grad_f: (x, y) => [2 * x, -2 * y],
    g: (x, y) => x * x + y * y - 4,
    grad_g: (x, y) => [2 * x, 2 * y],
    domain: { xMin: -3, xMax: 3, yMin: -3, yMax: 3 },
    startPoint: [2, 0],
    note: 'Saddle terrain — how the constraint cuts through the saddle.',
  },
];
