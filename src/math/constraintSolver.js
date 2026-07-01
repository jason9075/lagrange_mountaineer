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

  // Degenerate case: f is (essentially) constant along the whole constraint,
  // e.g. f = 0.3(x²+y²) on x²+y² = 4 ⇒ f ≡ 1.2. Then ∇f ∥ ∇g everywhere and
  // every point is a critical point — there is no unique extremum, so we
  // report it instead of forcing a flag.
  let minF = Infinity;
  let maxF = -Infinity;
  let absMax = 1e-9;
  for (const v of fs) {
    if (v < minF) minF = v;
    if (v > maxF) maxF = v;
    if (Math.abs(v) > absMax) absMax = Math.abs(v);
  }
  if (maxF - minF <= 1e-4 * absMax + 1e-9) {
    const mid = Math.floor(n / 2);
    const [mx, my] = path[mid];
    const gf = preset.grad_f(mx, my);
    const gg = preset.grad_g(mx, my);
    const gg2 = gg[0] * gg[0] + gg[1] * gg[1];
    return {
      degenerate: true,
      fConst: fs.reduce((s, v) => s + v, 0) / n,
      lambda: gg2 < 1e-9 ? 0 : (gf[0] * gg[0] + gf[1] * gg[1]) / gg2,
      criticals: [],
      targetIndex: mid,
      targetFrac: mid / (n - 1),
      target: null,
      candidates: [],
    };
  }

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
    const gf = preset.grad_f(x, y);
    const gfMag = Math.hypot(gf[0], gf[1]);
    const score = parallelScore(gf, preset.grad_g(x, y));
    candidates.push({ x, y, f: fs[i], score, gfMag, index: i });
  }
  // Keep only genuinely parallel candidates — the real Lagrange points. This
  // also rejects sampling noise and open-curve boundary artifacts (both have a
  // high parallel score). We additionally keep any point where ∇f ≈ 0: an
  // unconstrained critical point sitting on the curve (e.g. a paraboloid's apex
  // lying on the trail) is trivially a Lagrange point (λ = 0) but its parallel
  // score is undefined/noisy. "≈ 0" is relative to how steep this terrain gets,
  // so it works for both gentle and steep peaks without admitting noise.
  const meanF = fs.reduce((s, v) => s + v, 0) / n;
  const PARALLEL = 0.15;
  const maxGf = candidates.reduce((m, c) => Math.max(m, c.gfMag), 0);
  const FLAT_GRAD = Math.max(1e-6, 0.04 * maxGf);
  let parallelSet = candidates.filter((c) => c.score <= PARALLEL || c.gfMag <= FLAT_GRAD);

  // Dense sampling (and flat plateaus) can flag many adjacent indices for the
  // same extremum. Cluster candidates whose indices are close and keep the
  // sharpest per cluster, so each real critical point yields exactly one flag.
  const gap = Math.max(3, Math.floor(n * 0.03));
  parallelSet.sort((a, b) => a.index - b.index);
  const clusters = [];
  for (const c of parallelSet) {
    const cur = clusters[clusters.length - 1];
    if (cur && c.index - cur.lastIndex <= gap) {
      cur.lastIndex = c.index;
      if (Math.abs(c.f - meanF) > Math.abs(cur.rep.f - meanF)) cur.rep = c;
    } else {
      clusters.push({ rep: c, lastIndex: c.index });
    }
  }
  // On a closed curve, merge a cluster straddling the sample seam (index 0/n-1).
  if (closed && clusters.length > 1) {
    const first = clusters[0];
    const last = clusters[clusters.length - 1];
    if (n - 1 - last.lastIndex + first.rep.index <= gap) {
      if (Math.abs(last.rep.f - meanF) <= Math.abs(first.rep.f - meanF)) clusters.pop();
      else clusters.shift();
    }
  }

  let criticals = clusters.map((k) => k.rep);
  // A constant field on the curve produces critical points everywhere; that is
  // degenerate, so collapse an implausibly large set to its single sharpest.
  if (criticals.length > 12) {
    criticals = [criticals.reduce((a, b) =>
      (Math.abs(b.f - meanF) > Math.abs(a.f - meanF) ? b : a))];
  }
  // Fallback: if nothing was parallel, use the single most-parallel candidate.
  if (criticals.length === 0) {
    const best = candidates.slice().sort((a, b) => a.score - b.score)[0] ?? {
      x: path[Math.floor(n / 2)][0],
      y: path[Math.floor(n / 2)][1],
      f: fs[Math.floor(n / 2)],
      score: 1,
      index: Math.floor(n / 2),
    };
    criticals = [best];
  }

  // Classify each critical point (local max/min) and compute its multiplier λ,
  // where ∇f = λ∇g ⇒ λ = (∇f · ∇g) / (∇g · ∇g).
  // Compare a few steps away (not ±1) so a closed loop's duplicate seam point
  // never skews the max/min classification.
  const w = Math.max(2, Math.floor(gap / 2));
  for (const c of criticals) {
    const i = c.index;
    const a = fs[(i - w + n) % n];
    const b = fs[(i + w) % n];
    c.kind = c.f >= a && c.f >= b ? 'max' : c.f <= a && c.f <= b ? 'min' : 'max';
    const gf = preset.grad_f(c.x, c.y);
    const gg = preset.grad_g(c.x, c.y);
    const gg2 = gg[0] * gg[0] + gg[1] * gg[1];
    c.lambda = gg2 < 1e-9 ? 0 : (gf[0] * gg[0] + gf[1] * gg[1]) / gg2;
  }
  criticals.sort((a, b) => a.index - b.index);

  // The "primary" target is the sharpest summit/basin.
  const target = criticals.reduce((a, b) =>
    (Math.abs(b.f - meanF) > Math.abs(a.f - meanF) ? b : a));

  return {
    degenerate: false,
    criticals,
    targetIndex: target.index,
    targetFrac: target.index / (n - 1),
    target,
    candidates,
  };
}
