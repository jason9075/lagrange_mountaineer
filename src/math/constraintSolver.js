/**
 * @file Finds the constrained extremum of f along g=0.
 *
 * Strategy (see guidelines §5): scan f over the ordered path, collect local
 * extrema, then rank candidates by how parallel ∇f and ∇g are there. The
 * winner is the Lagrange critical point. The animation layer only ever
 * consumes the resulting target index — it needs no calculus itself.
 */

import { parallelScore } from './gradient.js';

/**
 * @param {import('../presets.js').Preset} preset
 * @param {Array<[number,number]>} path ordered (x,y) samples of g=0
 * @param {boolean} closed whether the path wraps around
 * @returns {{
 *   targetIndex:number,
 *   targetFrac:number,
 *   target:{x:number,y:number,f:number,score:number,index:number},
 *   candidates:Array<{x:number,y:number,f:number,score:number,index:number}>
 * }}
 */
export function solveConstraint(preset, path, closed) {
  const n = path.length;
  const fs = path.map(([x, y]) => preset.f(x, y));

  const isExtremum = (i) => {
    if (!closed && (i === 0 || i === n - 1)) return false;
    const a = fs[(i - 1 + n) % n];
    const b = fs[i];
    const c = fs[(i + 1) % n];
    return (b >= a && b >= c) || (b <= a && b <= c);
  };

  const candidates = [];
  for (let i = 0; i < n; i++) {
    if (!isExtremum(i)) continue;
    const [x, y] = path[i];
    const score = parallelScore(preset.grad_f(x, y), preset.grad_g(x, y));
    candidates.push({ x, y, f: fs[i], score, index: i });
  }
  // A local extremum along an *open* curve may just be a domain-boundary
  // artifact where ∇f is not parallel to ∇g. So first keep only genuinely
  // parallel candidates (the real Lagrange points); among those, pick the
  // sharpest summit/basin — the one whose height deviates most from the mean.
  // If sampling is too coarse to yield any, fall back to the most-parallel one.
  const meanF = fs.reduce((s, v) => s + v, 0) / n;
  const PARALLEL = 0.15;
  const parallelSet = candidates.filter((c) => c.score <= PARALLEL);

  let target;
  if (parallelSet.length) {
    parallelSet.sort((a, b) => Math.abs(b.f - meanF) - Math.abs(a.f - meanF));
    target = parallelSet[0];
  } else {
    candidates.sort((a, b) => a.score - b.score);
    target = candidates[0];
  }
  target = target ?? {
    x: path[Math.floor(n / 2)][0],
    y: path[Math.floor(n / 2)][1],
    f: fs[Math.floor(n / 2)],
    score: 1,
    index: Math.floor(n / 2),
  };

  return {
    targetIndex: target.index,
    targetFrac: target.index / (n - 1),
    target,
    candidates,
  };
}
