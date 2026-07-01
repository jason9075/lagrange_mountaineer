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
import Prism from 'prismjs';
import 'prismjs/components/prism-javascript.js';
import 'prism-themes/themes/prism-duotone-earth.css';

import hdrUrl from '../assets/horn-koppe_spring_1k.hdr?url';

import {
  TERRAINS, ROUTES, DEFAULT_TERRAIN, DEFAULT_ROUTE, combinePreset,
} from './presets.js';
import { projectToConstraint, parallelScore } from './math/gradient.js';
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
  .modal-body { display:grid; gap:0.85rem; line-height:1.7; color:var(--cream); }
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

  // Position the hiker + facing.
  const wp = lerpArray(world.worldPoints, anim.progress, world.closed, hikerPos);
  lerpArray(world.worldPoints, anim.progress + 0.5 * anim.direction, world.closed, lookPos);
  world.hiker.placeAt(wp, lookPos);

  // Gradients at the current math point drive the arrows.
  const [mx, my] = lerpArray(world.pathPoints, anim.progress, world.closed);
  tmpMath[0] = mx; tmpMath[1] = my;
  const gradF = world.preset.grad_f(mx, my);
  const gradG = world.preset.grad_g(mx, my);
  const parallel = parallelScore(gradF, gradG) < 0.05;
  world.arrows.update(hikerPos, gradF, gradG, parallel);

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
    <p>We want to <em>maximise or minimise</em> a height field $f(x,y)$ while staying
    on the trail $g(x,y)=0$. The trail is the constraint; we cannot leave it.</p>
    <p>At a constrained extremum, the level curve of $f$ is <strong>tangent</strong> to the
    constraint curve. Tangency means their normals line up, so the gradients are parallel:</p>
    <p>$$ \\nabla f = \\lambda\\, \\nabla g $$</p>
    <p>The scalar $\\lambda$ is the <em>Lagrange multiplier</em>. Two 2D vectors are parallel
    exactly when their cross product vanishes, which is the number the app watches:</p>
    <p>$$ \\text{score} = \\frac{\\lvert \\nabla f \\times \\nabla g \\rvert}{\\lVert \\nabla f \\rVert\\,\\lVert \\nabla g \\rVert} \\to 0 $$</p>
    <pre><code class="language-js">// parallel when the normalised 2D cross product ≈ 0
const cross = gradF[0] * gradG[1] - gradF[1] * gradG[0];
const score = Math.abs(cross) / (norm(gradF) * norm(gradG));
const isCritical = score < 0.05; // ∇f ∥ ∇g → plant the flag</code></pre>
    <p>The hiker walks the trail; where the red ($\\nabla f$) and blue ($\\nabla g$) arrows
    become parallel (turning gold) is the answer the multiplier method predicts.</p>
  `,
  zhTW: `
    <p>我們想在登山步道 $g(x,y)=0$ 上，尋找地形高度 $f(x,y)$ 的<em>極大或極小值</em>。
    這條步道就是限制條件，小人不能離開它。</p>
    <p>在受限極值點上，$f$ 的等高線會與限制曲線<strong>相切</strong>。
    相切代表兩者的法向量方向一致，也就是梯度互相平行：</p>
    <p>$$ \\nabla f = \\lambda\\, \\nabla g $$</p>
    <p>純量 $\\lambda$ 就是<em>拉格朗日乘數</em>。兩個 2D 向量平行的充要條件是叉積為零，
    這正是本程式即時監看的數值：</p>
    <p>$$ \\text{score} = \\frac{\\lvert \\nabla f \\times \\nabla g \\rvert}{\\lVert \\nabla f \\rVert\\,\\lVert \\nabla g \\rVert} \\to 0 $$</p>
    <pre><code class="language-js">// 正規化後的 2D 叉積 ≈ 0 時代表平行
const cross = gradF[0] * gradG[1] - gradF[1] * gradG[0];
const score = Math.abs(cross) / (norm(gradF) * norm(gradG));
const isCritical = score < 0.05; // ∇f ∥ ∇g → 插旗</code></pre>
    <p>小人沿著步道前進，當紅色（$\\nabla f$）與藍色（$\\nabla g$）箭頭轉為平行（變成金色）時，
    那裡就是乘數法所預測的答案。</p>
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
  Prism.highlightAllUnder(mathContent);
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
