/**
 * @file Gradient / vector helpers shared by the solver and the scene.
 * Everything here is 2D on the (x, y) math plane; the scene layer is the
 * only place that maps these into Three.js world space.
 */

/** Euclidean norm of a 2D vector. */
export const norm = ([x, y]) => Math.hypot(x, y);

/**
 * 2D cross product (scalar z-component). Zero ⇒ the two vectors are parallel.
 * @returns {number}
 */
export const cross2 = ([ax, ay], [bx, by]) => ax * by - ay * bx;

/**
 * Parallelism score in [0, 1]: |a × b| / (|a| |b|). Closer to 0 ⇒ more parallel.
 * This is the quantity that becomes ~0 exactly at a Lagrange critical point.
 */
export function parallelScore(a, b) {
  const denom = norm(a) * norm(b);
  return denom < 1e-9 ? 0 : Math.abs(cross2(a, b)) / denom;
}

/**
 * Numeric gradient fallback (central differences). Only used when a preset
 * does not supply an analytic gradient; presets normally do.
 * @param {(x:number,y:number)=>number} fn
 * @returns {[number,number]}
 */
export function numericGradient(fn, x, y, h = 1e-4) {
  return [
    (fn(x + h, y) - fn(x - h, y)) / (2 * h),
    (fn(x, y + h) - fn(x, y - h)) / (2 * h),
  ];
}

/**
 * Project a point onto the constraint curve g(x,y)=0 with a few Newton steps
 * along ∇g. Used to snap the hiker's spawn point onto the path.
 * @param {(x:number,y:number)=>number} g
 * @param {(x:number,y:number)=>[number,number]} gradG
 * @param {[number,number]} p
 * @returns {[number,number]}
 */
export function projectToConstraint(g, gradG, p, iters = 24) {
  let [x, y] = p;
  for (let i = 0; i < iters; i++) {
    const gv = g(x, y);
    const [gx, gy] = gradG(x, y);
    const g2 = gx * gx + gy * gy;
    if (g2 < 1e-12) break;
    const step = gv / g2;
    x -= step * gx;
    y -= step * gy;
    if (Math.abs(gv) < 1e-9) break;
  }
  return [x, y];
}
