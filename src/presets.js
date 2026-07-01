/**
 * @file Terrain (f) and route (g) definitions for the Lagrange Mountaineer.
 *
 * Terrain and route are kept in two independent lists so any height field can
 * be paired with any constraint curve. `combinePreset()` fuses a chosen
 * terrain + route into the runtime `Preset` shape the rest of the app expects.
 *
 * All gradients are hand-written closed-form expressions (not numeric
 * differentiation): this is a teaching tool, so the arrows must be exact.
 *
 * @typedef {Object} Terrain
 * @property {string} id
 * @property {string} label
 * @property {string} tex     KaTeX source for f(x,y), shown on screen
 * @property {(x:number,y:number)=>number}          f
 * @property {(x:number,y:number)=>[number,number]} grad_f
 * @property {string} note
 *
 * @typedef {Object} Route
 * @property {string} id
 * @property {string} label
 * @property {string} tex     KaTeX source for the constraint g(x,y)=0
 * @property {(x:number,y:number)=>number}          g       constraint; path is g=0
 * @property {(x:number,y:number)=>[number,number]} grad_g
 * @property {{xMin:number,xMax:number,yMin:number,yMax:number}} domain
 * @property {[number,number]} startPoint
 * @property {string} note
 *
 * @typedef {Terrain & Route & {id:string,label:string}} Preset
 */

/** Isotropic Gaussian bump exp(-((x-a)²+(y-b)²)/2) — analytic and smooth. */
const bump = (x, y, a, b) => Math.exp(-((x - a) ** 2 + (y - b) ** 2) / 2);

/** @type {Terrain[]} */
export const TERRAINS = [
  {
    id: 'twin-peaks',
    label: 'Twin Peaks',
    tex: 'f = 2.2\\,e^{-r_1^2/2} + 1.7\\,e^{-r_2^2/2}',
    f: (x, y) => 2.2 * bump(x, y, 1.1, 1.1) + 1.7 * bump(x, y, -1.1, -1.1),
    grad_f: (x, y) => {
      const g1 = bump(x, y, 1.1, 1.1);
      const g2 = bump(x, y, -1.1, -1.1);
      return [
        2.2 * g1 * -(x - 1.1) + 1.7 * g2 * -(x + 1.1),
        2.2 * g1 * -(y - 1.1) + 1.7 * g2 * -(y + 1.1),
      ];
    },
    note: 'Two Gaussian summits of different height.',
  },
  {
    id: 'lone-peak',
    label: 'Lone Peak',
    tex: 'f = 2.6\\,e^{-(x^2+y^2)/2}',
    f: (x, y) => 2.6 * bump(x, y, 0, 0),
    grad_f: (x, y) => {
      const g = 2.6 * bump(x, y, 0, 0);
      return [-x * g, -y * g];
    },
    note: 'A single mountain rising from the plain.',
  },
  {
    id: 'ridge',
    label: 'Diagonal Ridge',
    tex: 'f = x + y',
    f: (x, y) => x + y,
    grad_f: () => [1, 1],
    note: 'A tilted slope; height grows along x + y.',
  },
  {
    id: 'valley',
    label: 'Round Valley',
    tex: 'f = 0.3\\,(x^2 + y^2)',
    f: (x, y) => 0.3 * (x * x + y * y),
    grad_f: (x, y) => [0.6 * x, 0.6 * y],
    note: 'A gentle bowl-shaped basin, lowest at the centre.',
  },
  {
    id: 'crater',
    label: 'Crater Dome',
    tex: 'f = -0.3\\,(x^2 + y^2)',
    f: (x, y) => -0.3 * (x * x + y * y),
    grad_f: (x, y) => [-0.6 * x, -0.6 * y],
    note: 'A gentle inverted bowl peaking at the centre.',
  },
  {
    id: 'saddle',
    label: 'Mountain Pass',
    tex: 'f = 0.3\\,(x^2 - y^2)',
    f: (x, y) => 0.3 * (x * x - y * y),
    grad_f: (x, y) => [0.6 * x, -0.6 * y],
    note: 'A gentle saddle / pass: up one way, down the other.',
  },
  {
    id: 'monkey',
    label: "Monkey's Bend",
    tex: 'f = 0.3\\,x^2 y',
    f: (x, y) => 0.3 * x * x * y,
    grad_f: (x, y) => [0.6 * x * y, 0.3 * x * x],
    note: 'A gentler x²y — several critical points along a route.',
  },
  {
    id: 'gorge',
    label: 'Twisting Gorge',
    tex: 'f = 0.3\\,x y',
    f: (x, y) => 0.3 * x * y,
    grad_f: (x, y) => [0.3 * y, 0.3 * x],
    note: 'A gentle hyperbolic saddle field (x·y).',
  },
];

/** @type {Route[]} */
export const ROUTES = [
  {
    id: 'loop-small',
    label: 'Small Loop · x² + y² = 1',
    tex: 'x^2 + y^2 = 1',
    g: (x, y) => x * x + y * y - 1,
    grad_g: (x, y) => [2 * x, 2 * y],
    domain: { xMin: -2, xMax: 2, yMin: -2, yMax: 2 },
    startPoint: [1, 0],
    note: 'A tight circular trail of radius 1.',
  },
  {
    id: 'loop-wide',
    label: 'Wide Loop · x² + y² = 4',
    tex: 'x^2 + y^2 = 4',
    g: (x, y) => x * x + y * y - 4,
    grad_g: (x, y) => [2 * x, 2 * y],
    domain: { xMin: -3, xMax: 3, yMin: -3, yMax: 3 },
    startPoint: [2, 0],
    note: 'A broad circular trail of radius 2.',
  },
  {
    id: 'loop-mid',
    label: 'Mid Loop · x² + y² = 3',
    tex: 'x^2 + y^2 = 3',
    g: (x, y) => x * x + y * y - 3,
    grad_g: (x, y) => [2 * x, 2 * y],
    domain: { xMin: -2.5, xMax: 2.5, yMin: -2.5, yMax: 2.5 },
    startPoint: [Math.sqrt(3), 0],
    note: 'A circular trail of radius √3.',
  },
  {
    id: 'ridgeline',
    label: 'Straight Ridgeline · x + y = 1',
    tex: 'x + y = 1',
    g: (x, y) => x + y - 1,
    grad_g: () => [1, 1],
    domain: { xMin: -2.5, xMax: 2.5, yMin: -2.5, yMax: 2.5 },
    startPoint: [1.6, -0.6],
    note: 'A straight traverse across the terrain.',
  },
  {
    id: 'oval',
    label: 'Oval Trail · x²/8 + y²/2 = 1',
    tex: '\\frac{x^2}{8} + \\frac{y^2}{2} = 1',
    g: (x, y) => (x * x) / 8 + (y * y) / 2 - 1,
    grad_g: (x, y) => [x / 4, y],
    domain: { xMin: -3.5, xMax: 3.5, yMin: -2.2, yMax: 2.2 },
    startPoint: [Math.sqrt(8), 0],
    note: 'An elliptical trail — a non-circular constraint.',
  },
  {
    id: 'offset-loop',
    label: 'Offset Loop · (x-1)² + (y-1)² = 2',
    tex: '(x-1)^2 + (y-1)^2 = 2',
    g: (x, y) => (x - 1) * (x - 1) + (y - 1) * (y - 1) - 2,
    grad_g: (x, y) => [2 * (x - 1), 2 * (y - 1)],
    domain: { xMin: -2, xMax: 3.5, yMin: -2, yMax: 3.5 },
    startPoint: [1 + Math.SQRT2, 1],
    note: 'A circular trail centred away from the origin.',
  },
];

/** Sensible default pairing shown on first load. */
export const DEFAULT_TERRAIN = 'twin-peaks';
export const DEFAULT_ROUTE = 'loop-wide';

/**
 * Fuse a terrain and a route into the runtime preset used by the scene/solver.
 * The route owns the domain and spawn point; the terrain owns f.
 * @param {Terrain} terrain
 * @param {Route} route
 * @returns {Preset}
 */
export function combinePreset(terrain, route) {
  return {
    id: `${terrain.id}__${route.id}`,
    label: `${terrain.label} on ${route.label}`,
    tex: terrain.tex,
    gtex: route.tex,
    f: terrain.f,
    grad_f: terrain.grad_f,
    g: route.g,
    grad_g: route.grad_g,
    domain: route.domain,
    startPoint: route.startPoint,
    note: `${terrain.note} · ${route.note}`,
  };
}
