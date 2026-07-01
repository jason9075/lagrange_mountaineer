/**
 * @file Samples the implicit constraint curve g(x,y)=0 into an ordered
 * polyline of (x,y) points, using marching squares + segment stitching.
 * This works uniformly for circles, ellipses and lines without any
 * per-preset parametrisation.
 */

/**
 * Marching squares over the domain grid for the iso-level g=0.
 * @param {(x:number,y:number)=>number} g
 * @param {{xMin:number,xMax:number,yMin:number,yMax:number}} domain
 * @param {number} nx grid cells in x
 * @param {number} ny grid cells in y
 * @returns {Array<[[number,number],[number,number]]>} line segments
 */
function marchingSquares(g, domain, nx, ny) {
  const { xMin, xMax, yMin, yMax } = domain;
  const dx = (xMax - xMin) / nx;
  const dy = (yMax - yMin) / ny;
  const val = (i, j) => g(xMin + i * dx, yMin + j * dy);
  const interp = (x1, y1, v1, x2, y2, v2) => {
    const t = v1 / (v1 - v2);
    return [x1 + t * (x2 - x1), y1 + t * (y2 - y1)];
  };

  const segments = [];
  for (let j = 0; j < ny; j++) {
    for (let i = 0; i < nx; i++) {
      const x0 = xMin + i * dx;
      const y0 = yMin + j * dy;
      const x1 = x0 + dx;
      const y1 = y0 + dy;
      const v00 = val(i, j);       // bottom-left
      const v10 = val(i + 1, j);   // bottom-right
      const v11 = val(i + 1, j + 1); // top-right
      const v01 = val(i, j + 1);   // top-left

      let idx = 0;
      if (v00 > 0) idx |= 1;
      if (v10 > 0) idx |= 2;
      if (v11 > 0) idx |= 4;
      if (v01 > 0) idx |= 8;
      if (idx === 0 || idx === 15) continue;

      const eb = () => interp(x0, y0, v00, x1, y0, v10); // bottom
      const er = () => interp(x1, y0, v10, x1, y1, v11); // right
      const et = () => interp(x1, y1, v11, x0, y1, v01); // top
      const el = () => interp(x0, y1, v01, x0, y0, v00); // left
      const push = (a, b) => segments.push([a, b]);

      switch (idx) {
        case 1: case 14: push(el(), eb()); break;
        case 2: case 13: push(eb(), er()); break;
        case 3: case 12: push(el(), er()); break;
        case 4: case 11: push(er(), et()); break;
        case 6: case 9: push(eb(), et()); break;
        case 7: case 8: push(el(), et()); break;
        case 5: push(el(), eb()); push(er(), et()); break;  // saddle
        case 10: push(eb(), er()); push(et(), el()); break; // saddle
        default: break;
      }
    }
  }
  return segments;
}

/**
 * Stitch loose segments into ordered polylines.
 *
 * Adjacent marching-squares segments share an edge crossing, but the two cells
 * compute that crossing with differently-ordered float ops, so a handful of
 * endpoints land ~1 ULP apart and an exact-key match drops them. We therefore
 * link by nearest unused endpoint within `snap` (a fraction of a cell), which
 * both connects true neighbours (distance ≈ 0) and bridges those tiny gaps
 * without ever jumping between genuinely separate curves.
 * @param {Array<[[number,number],[number,number]]>} segments
 * @param {number} snap max gap to bridge, in domain units
 * @returns {Array<Array<[number,number]>>}
 */
function chain(segments, snap) {
  const snap2 = snap * snap;
  const used = new Array(segments.length).fill(false);
  const d2 = (a, b) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2;

  const nearest = (pt) => {
    let bi = -1;
    let be = 0;
    let bd = Infinity;
    for (let i = 0; i < segments.length; i++) {
      if (used[i]) continue;
      for (const e of [0, 1]) {
        const d = d2(pt, segments[i][e]);
        if (d < bd) { bd = d; bi = i; be = e; }
      }
    }
    return bd <= snap2 ? { i: bi, e: be } : null;
  };

  const polylines = [];
  for (let start = 0; start < segments.length; start++) {
    if (used[start]) continue;
    used[start] = true;
    const poly = [segments[start][0], segments[start][1]];
    let c;
    while ((c = nearest(poly[poly.length - 1])) !== null) {
      used[c.i] = true;
      poly.push(segments[c.i][1 - c.e]);
    }
    while ((c = nearest(poly[0])) !== null) {
      used[c.i] = true;
      poly.unshift(segments[c.i][1 - c.e]);
    }
    polylines.push(poly);
  }
  return polylines;
}

/**
 * Sample g=0 and return the dominant curve as an ordered point list.
 * @param {import('../presets.js').Preset} preset
 * @param {{resolution?:number}} [opts]
 * @returns {{points:Array<[number,number]>, closed:boolean}}
 */
export function sampleConstraint(preset, opts = {}) {
  const res = opts.resolution ?? 240;
  const { xMin, xMax, yMin, yMax } = preset.domain;
  // Bridge gaps up to ~1.5 cells: covers ULP-sized breaks, never spans arcs.
  const cell = Math.max((xMax - xMin) / res, (yMax - yMin) / res);
  const segments = marchingSquares(preset.g, preset.domain, res, res);
  const polylines = chain(segments, cell * 1.5);
  if (polylines.length === 0) return { points: [], closed: false };

  // The dominant curve is the one with the most points.
  const points = polylines.reduce((a, b) => (b.length > a.length ? b : a));
  const first = points[0];
  const last = points[points.length - 1];
  const closed = Math.hypot(first[0] - last[0], first[1] - last[1]) < 5e-3;
  return { points, closed };
}
