/**
 * @file Entry point. Wires the lil-gui control panel to the Three.js scene,
 * runs the solve → walk → plant animation, and owns the 💡 math modal.
 *
 * Layering: math modules (presets/gradient/curveSampler/constraintSolver) know
 * no Three.js; scene modules know no calculus; this file is the only place the
 * two meet.
 */

import * as THREE from 'three';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';
import katex from 'katex';
import renderMathInElement from 'katex/dist/contrib/auto-render';
import 'katex/dist/katex.min.css';

import hdrUrl from '../assets/horn-koppe_spring_1k.hdr?url';

import {
  TERRAINS, ROUTES, DEFAULT_TERRAIN, DEFAULT_ROUTE, combinePreset,
} from './presets.js';
import { projectToConstraint } from './math/gradient.js';
import { sampleConstraint } from './math/curveSampler.js';
import { solveConstraint } from './math/constraintSolver.js';

import { surfacePoint } from './scene/coords.js';
import { createTerrain } from './scene/terrain.js';
import { createContours } from './scene/contour.js';
import { createConstraintPath } from './scene/constraintPath.js';
import { createHiker } from './scene/hiker.js';
import { createFlag } from './scene/flag.js';
import { createArrows } from './scene/vectorArrows.js';
import { setupCamera } from './scene/camera.js';

import { buildControlPanel } from './ui/controlPanel.js';
import { findById } from './ui/presetSelector.js';

/* ─── Styling (outdoor / earth palette) ───────────────────────────── */
const style = document.createElement('style');
style.textContent = `
  :root {
    --earth-dark:#2b2016;   /* dark soil (panels)   */
    --earth:#3c2e1e;        /* bark                 */
    --stone:#7a6b57;        /* rock border          */
    --cream:#f3ead8;        /* parchment text       */
    --moss:#8bbf5a;         /* accent green         */
    --sky:#9ec3dd;          /* fallback sky         */
  }
  *, *::before, *::after { margin:0; padding:0; box-sizing:border-box; }
  body { background:var(--sky); color:var(--cream);
    font-family:'JetBrains Mono', monospace, sans-serif; overflow:hidden; }
  canvas { display:block; }
  #info { position:absolute; top:1rem; left:1rem; z-index:10;
    display:flex; flex-direction:column; gap:0.25rem;
    text-shadow:0 1px 3px rgba(0,0,0,0.55); }
  #info strong { color:#fff; font-size:0.95rem; }
  #info #status { color:#f3ead8; font-size:0.8rem; }
  #formula { display:flex; flex-direction:column; gap:0.15rem; margin:0.15rem 0; }
  .formula-row { display:flex; align-items:center; gap:0.5rem;
    background:rgba(43,32,22,0.55); border:1px solid rgba(122,107,87,0.6);
    border-radius:8px; padding:0.2rem 0.55rem; width:max-content; }
  .formula-key { color:#8bbf5a; font-size:0.7rem; text-transform:uppercase;
    letter-spacing:0.04em; min-width:3.6rem; }
  #formula-f, #formula-g { color:#fff; font-size:0.9rem; }
  #flag-tip { position:fixed; z-index:40; pointer-events:none; max-width:15rem;
    background:var(--earth-dark); border:1px solid var(--stone); border-radius:10px;
    padding:0.5rem 0.7rem; font-size:0.75rem; line-height:1.5; color:var(--cream);
    box-shadow:0 8px 20px rgba(0,0,0,0.45); }
  #flag-tip[hidden] { display:none; }
  #flag-tip .tip-title { display:block; font-weight:bold; margin-bottom:0.2rem; }
  #flag-tip .tip-max { color:#e74c3c; }
  #flag-tip .tip-min { color:#5aa9d6; }
  #open-math { position:fixed; bottom:1.25rem; right:1.25rem; z-index:30;
    border:1px solid var(--stone); border-radius:999px; background:var(--earth);
    color:var(--cream); width:3rem; height:3rem; font-size:1.3rem; cursor:pointer;
    box-shadow:0 6px 18px rgba(0,0,0,0.4); }
  .icon-button { line-height:1; }
  #math-modal[hidden] { display:none; }
  #math-modal { position:fixed; inset:0; display:grid; place-items:center;
    background:rgba(30,22,14,0.72); z-index:50; }
  .modal-panel { width:min(760px, calc(100vw - 2rem)); max-height:calc(100vh - 2rem);
    overflow:auto; background:var(--earth-dark); border:1px solid var(--stone);
    border-radius:20px; box-shadow:0 20px 60px rgba(0,0,0,0.45); padding:1.25rem; }
  .modal-header { display:flex; justify-content:space-between; align-items:center;
    gap:1rem; margin-bottom:1rem; }
  .modal-header h2 { font-size:1rem; color:var(--moss); }
  .modal-actions { display:flex; gap:0.5rem; align-items:center; }
  .modal-toggle { border:1px solid var(--stone); border-radius:999px;
    background:var(--earth); color:var(--cream); padding:0.4rem 0.8rem; cursor:pointer; }
  .modal-body { display:grid; gap:0.7rem; line-height:1.7; color:var(--cream); }
  .modal-body h3 { color:var(--moss); font-size:0.92rem; margin-top:0.4rem; }
  .modal-body p { margin:0; }
  .modal-body pre[class*="language-"] { border-radius:8px; overflow-x:auto;
    font-size:0.82rem; margin:0; }
`;
document.head.appendChild(style);

/* ─── Renderer / scene ────────────────────────────────────────────── */
const canvas = document.getElementById('canvas');
const statusEl = document.getElementById('status');
const formulaFEl = document.getElementById('formula-f');
const formulaGEl = document.getElementById('formula-g');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(window.devicePixelRatio);
renderer.toneMapping = THREE.ACESFilmicToneMapping; // pairs with HDR lighting
renderer.toneMappingExposure = 1.0;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x9ec3dd); // fallback sky until the HDR loads
scene.fog = new THREE.Fog(0xc8d8e4, 14, 34);   // mountain haze for depth

// A soft sun for surface relief; the HDR dome supplies the ambient fill.
const sun = new THREE.DirectionalLight(0xfff2dd, 1.4);
sun.position.set(4, 7, 3);
scene.add(sun);
scene.add(new THREE.AmbientLight(0xdfeaf2, 0.35));

// Image-based "dome light": load the spring HDR, prefilter it into an
// environment map for IBL, and show the raw equirect panorama as the sky.
const pmrem = new THREE.PMREMGenerator(renderer);
pmrem.compileEquirectangularShader();
new RGBELoader().load(hdrUrl, (hdr) => {
  hdr.mapping = THREE.EquirectangularReflectionMapping;
  scene.environment = pmrem.fromEquirectangular(hdr).texture;
  scene.background = hdr; // real outdoor sky as the backdrop
  pmrem.dispose();
});

const defaultPreset = combinePreset(
  findById(TERRAINS, DEFAULT_TERRAIN),
  findById(ROUTES, DEFAULT_ROUTE),
);
let cameraRig = setupCamera(renderer, defaultPreset);

/* ─── Shared UI state ─────────────────────────────────────────────── */
const WALK_SPEED = 1; // fixed traversal speed (not user-adjustable)

const state = {
  terrain: DEFAULT_TERRAIN,
  route: DEFAULT_ROUTE,
  heightScale: 0.6,
  showHiker: true,
  showFlag: true,
  showGradF: true,
  showGradG: true,
  showContours: true,
  showPath: true,
  transparentTerrain: false,
};

/* ─── World (rebuilt on preset / height change) ───────────────────── */
const worldGroup = new THREE.Group();
scene.add(worldGroup);

/** @type {{
 *   preset:import('./presets.js').Preset, pathPoints:Array<[number,number]>,
 *   closed:boolean, solution:ReturnType<typeof solveConstraint>,
 *   criticals:Array<Object>, worldPoints:THREE.Vector3[], startFrac:number,
 *   terrain:THREE.Object3D, contours:THREE.Object3D, path:THREE.Object3D,
 *   hiker:ReturnType<typeof createHiker>,
 *   flags:Array<{fl:ReturnType<typeof createFlag>, info:Object, plant:number, triggered:boolean}>,
 *   flagsGroup:THREE.Group, arrows:ReturnType<typeof createArrows>
 * }|null} */
let world = null;

/** The flag wrapper currently under the pointer (for hover highlight). */
let hoveredFlag = null;

/* ─── Animation state ─────────────────────────────────────────────── */
const anim = {
  progress: 0,     // fractional index along the path
  walking: false,
  paused: false,
  direction: 1,
  queue: [],       // flag indices to visit, in walking order
  queuePos: 0,
  jumping: false,  // "no extremum" acknowledgement: two little hops
  jumpT: 0,
};

const clock = new THREE.Clock();

/** Nearest sample index on the path to an arbitrary (x,y). */
function nearestIndex(points, x, y) {
  let best = 0;
  let bestD = Infinity;
  points.forEach(([px, py], i) => {
    const d = (px - x) ** 2 + (py - y) ** 2;
    if (d < bestD) { bestD = d; best = i; }
  });
  return best;
}

/** Wrapping / clamping linear interpolation over an ordered array. */
function lerpArray(arr, frac, closed, out) {
  const n = arr.length;
  const i = Math.floor(frac);
  const t = frac - i;
  const a = arr[(i % n + n) % n];
  const b = arr[((i + 1) % n + n) % n];
  if (out) return out.copy(a).lerp(b, t);
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
}

/** Build all meshes for the current preset + heightScale. */
function buildWorld() {
  worldGroup.clear();
  const p = world.preset;
  const hs = state.heightScale;

  world.terrain = createTerrain(p, { heightScale: hs });
  world.contours = createContours(p, { heightScale: hs });
  const path = createConstraintPath(world.pathPoints, p, {
    closed: world.closed,
    heightScale: hs,
  });
  world.path = path.group;
  world.worldPoints = path.worldPoints;

  world.hiker = createHiker();
  world.arrows = createArrows();

  // One flag per critical point: red at a high point, blue at a low point.
  world.flagsGroup = new THREE.Group();
  world.flags = world.criticals.map((c) => {
    const fl = createFlag();
    fl.setKind(c.kind);
    fl.setAt(surfacePoint(p, c.x, c.y, hs, 0.0));
    fl.group.userData.info = c;
    world.flagsGroup.add(fl.group);
    return { fl, info: c, plant: 0, triggered: false };
  });

  worldGroup.add(
    world.terrain,
    world.contours,
    world.path,
    world.hiker.group,
    world.flagsGroup,
    world.arrows.group,
  );
  applyVisibility();
}

/** Load a preset from scratch (resamples the curve and re-solves). */
function loadPreset(preset) {
  const { points, closed } = sampleConstraint(preset);
  const solution = solveConstraint(preset, points, closed);
  const [sx, sy] = projectToConstraint(preset.g, preset.grad_g, preset.startPoint);

  world = {
    preset, pathPoints: points, closed, solution,
    criticals: solution.criticals,
    worldPoints: [], startFrac: nearestIndex(points, sx, sy),
    terrain: null, contours: null, path: null,
    hiker: null, flags: [], flagsGroup: null, arrows: null,
  };

  anim.progress = world.startFrac;
  anim.walking = false;
  anim.queue = [];
  anim.queuePos = 0;
  anim.jumping = false;
  hoveredFlag = null; // flags are rebuilt; drop any stale hover reference
  buildWorld();
  updateFormula();

  // Note: the camera is intentionally NOT re-framed here — changing terrain or
  // route must never disturb the user's current orbit view.
  if (solution.degenerate) {
    statusEl.textContent = degenerateMessage();
  } else {
    const nCrit = world.criticals.length;
    statusEl.textContent = `Loaded: ${preset.label}. ${nCrit} extremum(s). Press Go.`;
  }
}

/** Explanation shown when f is constant along the route (no unique extremum). */
function degenerateMessage() {
  const c = world.solution.fConst.toFixed(2);
  return `No unique extremum on this route: f is constant (f = ${c}) along g = 0. `
    + 'Try a different terrain or route.';
}

/** Render the current terrain / route formulas (KaTeX) in the top-left panel. */
function updateFormula() {
  katex.render(world.preset.tex, formulaFEl, { throwOnError: false });
  katex.render(world.preset.gtex, formulaGEl, { throwOnError: false });
}

function applyVisibility() {
  if (!world) return;
  world.hiker.group.visible = state.showHiker;
  world.flagsGroup.visible = state.showFlag;
  world.contours.visible = state.showContours;
  world.path.visible = state.showPath;
  const [aF, aG] = world.arrows.group.children;
  aF.visible = state.showGradF;
  aG.visible = state.showGradG;

  // Semi-transparent terrain keeps gradient arrows visible where they dip into
  // the surface. depthWrite off so the arrows are no longer occluded by it.
  const mat = world.terrain.material;
  mat.transparent = state.transparentTerrain;
  mat.opacity = state.transparentTerrain ? 0.45 : 1;
  mat.depthWrite = !state.transparentTerrain;
  mat.needsUpdate = true;
}

/** Combine the currently-selected terrain + route into a runtime preset. */
function currentPreset() {
  return combinePreset(
    findById(TERRAINS, state.terrain),
    findById(ROUTES, state.route),
  );
}

/* ─── Panel wiring ────────────────────────────────────────────────── */
buildControlPanel(state, {
  onTerrain: () => loadPreset(currentPreset()),
  onRoute: () => loadPreset(currentPreset()),
  onHeightScale: () => { if (world) buildWorld(); },
  onVisibility: applyVisibility,
  onGo: startWalk,
  onReset: resetWalk,
  onPause: () => { anim.paused = !anim.paused; },
});

/**
 * Begin the tour: order the flags into a visit queue, then walk and plant each
 * in turn. On a closed loop we go forward (wrapping) in ascending distance from
 * the start; on an open trail we visit them in path order.
 */
function startWalk() {
  if (!world) return;
  if (world.solution.degenerate || world.flags.length === 0) {
    // Nothing to climb to — the hiker hops twice to acknowledge the press.
    anim.jumping = true;
    anim.jumpT = 0;
    statusEl.textContent = degenerateMessage();
    return;
  }
  const n = world.pathPoints.length;
  const cur = Math.round(anim.progress);
  const order = world.flags.map((_, i) => i);

  if (world.closed) {
    const fwd = (idx) => (idx - cur + n) % n;
    order.sort((a, b) => fwd(world.flags[a].info.index) - fwd(world.flags[b].info.index));
  } else {
    order.sort((a, b) => world.flags[a].info.index - world.flags[b].info.index);
  }

  anim.queue = order;
  anim.queuePos = 0;
  anim.walking = true;
  statusEl.textContent = 'Climbing… planting a flag at each Lagrange point.';
}

function resetWalk() {
  if (!world) return;
  anim.progress = world.startFrac;
  anim.walking = false;
  anim.queue = [];
  anim.queuePos = 0;
  anim.jumping = false;
  world.flags.forEach((f) => { f.plant = 0; f.triggered = false; f.fl.setProgress(0); });
  statusEl.textContent = 'Reset to start. Press Go.';
}

/* ─── Per-frame update ────────────────────────────────────────────── */
const hikerPos = new THREE.Vector3();
const lookPos = new THREE.Vector3();
const tmpMath = [0, 0];

function stepAnimation(dt) {
  if (!world) return;
  const n = world.pathPoints.length;

  // Walk toward the next queued flag; plant it on arrival, then move to the
  // one after it, until every critical point has a flag.
  if (anim.walking && !anim.paused && anim.queuePos < anim.queue.length) {
    const fi = anim.queue[anim.queuePos];
    const target = world.flags[fi].info.index;
    const velocity = WALK_SPEED * n * 0.14; // indices per second

    let dir;
    let remaining;
    if (world.closed) {
      dir = 1;
      remaining = (target - anim.progress + n) % n;
    } else {
      dir = target >= anim.progress ? 1 : -1;
      remaining = Math.abs(target - anim.progress);
    }
    anim.direction = dir;

    const move = Math.min(velocity * dt, remaining);
    anim.progress += dir * move;
    if (world.closed) anim.progress = (anim.progress % n + n) % n;
    else anim.progress = Math.max(0, Math.min(n - 1, anim.progress));

    if (remaining - move <= 1e-3) {
      anim.progress = world.closed ? ((target % n) + n) % n : target;
      world.flags[fi].triggered = true;
      anim.queuePos += 1;
      if (anim.queuePos >= anim.queue.length) {
        anim.walking = false;
        const maxN = world.flags.filter((f) => f.info.kind === 'max').length;
        const minN = world.flags.length - maxN;
        statusEl.textContent =
          `Planted ${world.flags.length} flag(s): ${maxN} maxima (red), ${minN} minima (blue).`;
      }
    }
  }

  // Ground position + facing along the trail.
  lerpArray(world.worldPoints, anim.progress, world.closed, hikerPos);
  lerpArray(world.worldPoints, anim.progress + 0.5 * anim.direction, world.closed, lookPos);

  // Gradients at the current math point drive the (fixed-colour) arrows,
  // anchored at the hiker's ground position.
  const [mx, my] = lerpArray(world.pathPoints, anim.progress, world.closed);
  tmpMath[0] = mx; tmpMath[1] = my;
  world.arrows.update(hikerPos, world.preset.grad_f(mx, my), world.preset.grad_g(mx, my));

  // Two little hops when there is no extremum to walk to.
  if (anim.jumping) {
    anim.jumpT += dt;
    const phase = anim.jumpT / 0.9; // ~0.9s for two hops
    if (phase >= 1) anim.jumping = false;
    else hikerPos.y += Math.abs(Math.sin(phase * Math.PI * 2)) * 0.35;
  }
  world.hiker.placeAt(hikerPos, lookPos);

  // Advance the plant animation + cloth wave of every triggered flag.
  for (const f of world.flags) {
    if (f.triggered && f.plant < 1) f.plant = Math.min(1, f.plant + dt * 1.6);
    f.fl.setProgress(f.plant);
    f.fl.wave(clock.elapsedTime);
  }
}

/* ─── Modal (only place Traditional Chinese is allowed) ───────────── */
const openMathBtn = document.getElementById('open-math');
const closeMathBtn = document.getElementById('close-math');
const languageToggle = document.getElementById('language-toggle');
const mathModal = document.getElementById('math-modal');
const mathContent = document.getElementById('math-content');
let modalLanguage = 'en';

const modalCopy = {
  en: `
    <h3>Core idea: from the total derivative to Lagrange multipliers</h3>
    <p>Lagrange Mountaineer solves a constrained optimisation problem on the 2-D
    Euclidean plane $\\mathbb{R}^2$. In the default scene the twin-peak terrain is
    the objective $f:\\mathbb{R}^2 \\to \\mathbb{R}$:</p>
    <p>$$ f(x,y) = 2.2\\,e^{-\\frac{r_1^2}{2}} + 1.7\\,e^{-\\frac{r_2^2}{2}} $$</p>
    <p>The circular trail that constrains the hiker is a smooth curve
    (geometrically a 1-D submanifold) defined implicitly by
    $g:\\mathbb{R}^2 \\to \\mathbb{R}$:</p>
    <p>$$ g(x,y) = x^2 + y^2 - 4 = 0 $$</p>
    <p>The goal is to find the local extrema of $f$ on the constraint set
    $S = \\{(x,y) \\in \\mathbb{R}^2 \\mid g(x,y) = 0\\}$.</p>

    <h3>1 · Geometric intuition and the tangent space</h3>
    <p>Let the hiker move along a parametrised curve
    $\\mathbf{r}(t) = (x(t), y(t))$ with $\\mathbf{r}(t) \\in S$, so at every instant
    $g(x(t), y(t)) = 0$. Differentiating in $t$ with the chain rule, the total
    derivative of the constraint along the motion must vanish:</p>
    <p>$$ \\frac{dg}{dt} = \\frac{\\partial g}{\\partial x}\\frac{dx}{dt} + \\frac{\\partial g}{\\partial y}\\frac{dy}{dt} = 0 $$</p>
    <p>As a dot product: $ \\nabla g \\cdot \\mathbf{r}'(t) = 0 $.</p>
    <p>💡 The velocity $\\mathbf{r}'(t)$ always lies in the <em>tangent space</em> of
    the trail, and the vanishing dot product shows that $\\nabla g$ — the
    <strong>blue arrow</strong> — is always orthogonal to that tangent space.</p>

    <h3>2 · First-order necessary condition</h3>
    <p>If the hiker reaches an extremum at $\\mathbf{r}(t_0) = (x_0, y_0)$ (where a
    red or blue flag is planted), the directional derivative of the height along
    the trail must be zero:</p>
    <p>$$ \\left.\\frac{df}{dt}\\right|_{t=t_0} = \\nabla f(x_0,y_0) \\cdot \\mathbf{r}'(t_0) = 0 $$</p>
    <p>Two geometric facts now hold at that point:</p>
    <p>• $\\mathbf{r}'(t_0) \\perp \\nabla g$ &nbsp;(from the constraint — perpendicular to the <strong>blue arrow</strong>)<br>
    • $\\mathbf{r}'(t_0) \\perp \\nabla f$ &nbsp;(from the extremum — perpendicular to the <strong>red arrow</strong>)</p>
    <p>In 2-D, a single non-zero vector perpendicular to both $\\nabla f$ and
    $\\nabla g$ forces them to be <em>collinear</em>. Hence there is a scalar
    $\\lambda \\in \\mathbb{R}$ with</p>
    <p>$$ \\nabla f(x_0,y_0) = \\lambda\\, \\nabla g(x_0,y_0) $$</p>
    <p>This is the moment the <strong>red arrow</strong> ($\\nabla f$) and the
    <strong>blue arrow</strong> ($\\nabla g$) become perfectly parallel — exactly
    the condition the multiplier method detects, and where the hiker plants a
    flag (red for a maximum, blue for a minimum).</p>

    <h3>3 · The Lagrangian function</h3>
    <p>To turn this geometric root-finding into a standard algorithm, define the
    Lagrangian $L:\\mathbb{R}^3 \\to \\mathbb{R}$, folding the constraint in as a
    penalty term:</p>
    <p>$$ L(x, y, \\lambda) = f(x, y) - \\lambda \\cdot g(x, y) $$</p>
    <p>Finding the constrained extrema is then equivalent to finding the
    stationary points of $L$, i.e. $\\nabla L = \\mathbf{0}$:</p>
    <p>$$ \\begin{cases} \\frac{\\partial L}{\\partial x} = \\frac{\\partial f}{\\partial x} - \\lambda \\frac{\\partial g}{\\partial x} = 0 \\\\ \\frac{\\partial L}{\\partial y} = \\frac{\\partial f}{\\partial y} - \\lambda \\frac{\\partial g}{\\partial y} = 0 \\\\ \\frac{\\partial L}{\\partial \\lambda} = -g(x, y) = 0 \\end{cases} $$</p>
    <p>The first two equations fix the parallelism of the gradient vectors (the
    <strong>red</strong> and <strong>blue</strong> arrows); the third forces the
    solution onto the radius-2 trail $x^2 + y^2 = 4$. When you press
    <strong>Go</strong>, the flag-planting routine is, in essence, scanning this
    critical manifold for the real solutions of $\\nabla L = \\mathbf{0}$.</p>
  `,
  zhTW: `
    <h3>核心數學原理：從全微分到拉格朗日乘數</h3>
    <p>在 Lagrange Mountaineer 模擬中，我們探討的是二維歐幾里得空間 $\\mathbb{R}^2$
    上的最佳化問題。</p>

    <h3>1. 問題的數學形式化</h3>
    <p>我們定義地圖上的雙峰地形為目標函數 $f:\\mathbb{R}^2 \\to \\mathbb{R}$：</p>
    <p>$$ f(x,y) = 2.2\\,e^{-\\frac{r_1^2}{2}} + 1.7\\,e^{-\\frac{r_2^2}{2}} $$</p>
    <p>而限制登山客移動的圓形步道，則是一個隱函數定義的平滑曲線（在幾何上是一個
    1-維子流形 Submanifold）$g:\\mathbb{R}^2 \\to \\mathbb{R}$：</p>
    <p>$$ g(x,y) = x^2 + y^2 - 4 = 0 $$</p>
    <p>我們的目標是在約束集合 $S = \\{(x,y) \\in \\mathbb{R}^2 \\mid g(x,y) = 0\\}$ 上，
    尋找 $f(x,y)$ 的局域極值（Local Extrema）。</p>

    <h3>2. 幾何直覺與切向量空間</h3>
    <p>假設登山客在步道上沿著參數化曲線 $\\mathbf{r}(t) = (x(t), y(t))$ 移動，其中
    $\\mathbf{r}(t) \\in S$。這意味著在任意時間 $t$，其位置都必須滿足約束方程
    $g(x(t), y(t)) = 0$。根據連鎖律對時間 $t$ 微分，約束函數沿移動方向的全微分必須為零：</p>
    <p>$$ \\frac{dg}{dt} = \\frac{\\partial g}{\\partial x}\\frac{dx}{dt} + \\frac{\\partial g}{\\partial y}\\frac{dy}{dt} = 0 $$</p>
    <p>寫成內積形式：$ \\nabla g \\cdot \\mathbf{r}'(t) = 0 $。</p>
    <p>💡 這代表登山客的速度向量 $\\mathbf{r}'(t)$ 永遠位於約束曲線的切空間（Tangent
    Space）中；而內積為零，說明約束函數的梯度 $\\nabla g$ 永遠正交於該切空間——
    這就是你在畫面上看到的<strong>藍色箭頭</strong>。</p>

    <h3>3. 極值發生的必要條件</h3>
    <p>若登山客在某點 $\\mathbf{r}(t_0) = (x_0, y_0)$ 達到極值（即畫面中插上紅旗或藍旗
    的位置），則地形高度對時間的變化率（方向導數）必須為零：</p>
    <p>$$ \\left.\\frac{df}{dt}\\right|_{t=t_0} = \\nabla f(x_0,y_0) \\cdot \\mathbf{r}'(t_0) = 0 $$</p>
    <p>此時我們手上有兩個幾何事實：</p>
    <p>• $\\mathbf{r}'(t_0) \\perp \\nabla g$ &nbsp;（由約束條件決定，即垂直於<strong>藍色箭頭</strong>）<br>
    • $\\mathbf{r}'(t_0) \\perp \\nabla f$ &nbsp;（由極值條件決定，即垂直於<strong>紅色箭頭</strong>）</p>
    <p>在二維空間中，若一個非零向量 $\\mathbf{r}'(t_0)$ 同時垂直於 $\\nabla f$ 與
    $\\nabla g$，這迫使兩者必須共線（Collinear）。也就是說，存在一個實數
    $\\lambda \\in \\mathbb{R}$，使得：</p>
    <p>$$ \\nabla f(x_0,y_0) = \\lambda\\, \\nabla g(x_0,y_0) $$</p>
    <p>這就是代表地形梯度的<strong>紅色箭頭</strong>（$\\nabla f$）與代表步道法向量的
    <strong>藍色箭頭</strong>（$\\nabla g$）在極值點完美平行的數學實證——這正是乘數
    條件偵測到的時刻，小人便在該處插旗（紅旗代表極大、藍旗代表極小）。</p>

    <h3>4. 構建拉格朗日函數</h3>
    <p>為了將這個幾何約束尋根問題轉化為標準的求根演算法，我們定義拉格朗日函數
    $L:\\mathbb{R}^3 \\to \\mathbb{R}$，將約束條件以懲罰項的形式引入：</p>
    <p>$$ L(x, y, \\lambda) = f(x, y) - \\lambda \\cdot g(x, y) $$</p>
    <p>此時，尋找受約束極值點的問題，完美等價於尋找 $L$ 的駐點（Stationary Points），
    即令全梯度為零 $\\nabla L = \\mathbf{0}$：</p>
    <p>$$ \\begin{cases} \\frac{\\partial L}{\\partial x} = \\frac{\\partial f}{\\partial x} - \\lambda \\frac{\\partial g}{\\partial x} = 0 \\\\ \\frac{\\partial L}{\\partial y} = \\frac{\\partial f}{\\partial y} - \\lambda \\frac{\\partial g}{\\partial y} = 0 \\\\ \\frac{\\partial L}{\\partial \\lambda} = -g(x, y) = 0 \\end{cases} $$</p>
    <p>前兩個方程確定了梯度向量（<strong>紅色</strong>與<strong>藍色</strong>箭頭）的平行度，
    第三個方程則強迫解收斂在半徑為 2 的圓形步道 $x^2 + y^2 = 4$ 上。當你按下
    <strong>Go</strong> 時，插旗演算法本質上就是在這個臨界流形上掃描
    $\\nabla L = \\mathbf{0}$ 的實數解。</p>
  `,
};

function renderModal() {
  mathContent.innerHTML = modalCopy[modalLanguage];
  renderMathInElement(mathContent, {
    delimiters: [
      { left: '$$', right: '$$', display: true },
      { left: '$', right: '$', display: false },
    ],
  });
}

openMathBtn.addEventListener('click', () => { renderModal(); mathModal.hidden = false; });
closeMathBtn.addEventListener('click', () => { mathModal.hidden = true; });
languageToggle.addEventListener('click', () => {
  modalLanguage = modalLanguage === 'en' ? 'zhTW' : 'en';
  renderModal();
});

/* ─── Resize + loop ───────────────────────────────────────────────── */
function resize() {
  const w = window.innerWidth;
  const h = window.innerHeight;
  renderer.setSize(w, h);
  cameraRig.camera.aspect = w / h;
  cameraRig.camera.updateProjectionMatrix();
}
window.addEventListener('resize', resize);

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);
  stepAnimation(dt);
  cameraRig.update();
  renderer.render(scene, cameraRig.camera);
}

/* ─── Flag hover tooltip ──────────────────────────────────────────── */
const tip = document.createElement('div');
tip.id = 'flag-tip';
tip.hidden = true;
document.body.appendChild(tip);

const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();

/** Walk up the object graph to the flag group carrying the critical-point info. */
function flagInfoFrom(object) {
  let o = object;
  while (o) {
    if (o.userData && o.userData.info) return o.userData.info;
    o = o.parent;
  }
  return null;
}

/** Set (or clear) the hover highlight on a single flag wrapper. */
function setHoveredFlag(next) {
  if (next === hoveredFlag) return;
  if (hoveredFlag) hoveredFlag.fl.setHighlight(false);
  if (next) next.fl.setHighlight(true);
  hoveredFlag = next;
}

canvas.addEventListener('pointermove', (event) => {
  if (!world || !state.showFlag || !world.flags.length) {
    tip.hidden = true;
    setHoveredFlag(null);
    canvas.style.cursor = '';
    return;
  }
  pointer.x = (event.clientX / window.innerWidth) * 2 - 1;
  pointer.y = -(event.clientY / window.innerHeight) * 2 + 1;
  raycaster.setFromCamera(pointer, cameraRig.camera);

  const hits = raycaster.intersectObjects(world.flagsGroup.children, true);
  const info = hits.length ? flagInfoFrom(hits[0].object) : null;
  if (!info) {
    tip.hidden = true;
    setHoveredFlag(null);
    canvas.style.cursor = '';
    return;
  }

  setHoveredFlag(world.flags.find((f) => f.info === info) ?? null);
  canvas.style.cursor = 'pointer';

  const kindLabel = info.kind === 'min' ? 'Local Minimum' : 'Local Maximum';
  const kindClass = info.kind === 'min' ? 'tip-min' : 'tip-max';
  tip.innerHTML =
    `<span class="tip-title ${kindClass}">${kindLabel} (${info.kind === 'min' ? 'low' : 'high'} point)</span>` +
    `Point: (${info.x.toFixed(3)}, ${info.y.toFixed(3)})<br>` +
    `f = ${info.f.toFixed(3)}<br>` +
    `λ (multiplier) = ${info.lambda.toFixed(3)}<br>` +
    `∥ score = ${info.score.toExponential(1)} &nbsp;(∇f ∥ ∇g)`;
  tip.style.left = `${event.clientX + 14}px`;
  tip.style.top = `${event.clientY + 14}px`;
  tip.hidden = false;
});

/* ─── Boot ────────────────────────────────────────────────────────── */
loadPreset(currentPreset());
resize();
animate();
