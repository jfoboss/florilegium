// oak.js — a port of florilegium-theme-oak.lua (florilegium; the oaks by Ilse Funkhouser, MIT):
// one huge old oak, verdant, with things in it, and a forest of them.
// Copyright (c) 2026 Ilse Funkhouser; JavaScript port (c) 2026 jfoboss. MIT License: see LICENSE.
// Points are [x, y] arrays, point lists 0-indexed; a Lua function that returns x, y returns [x, y].
// Not byte-identical to the Lua (built-in math, a stable sort); the same picture.
// Left out: the seasonal initials (initial_for, TeX only) and the cats (a theme of its own).
"use strict";
const ink = require("./ink.js");
const flora = require("./flora.js");

const { sin, cos, sqrt, abs, floor, max, min, exp } = Math;
const pi = Math.PI;
const rad = pi / 180;
const tone = (t) => ink.tone(t);
const white = ink.white;
const streak3 = flora.streak3;
const lerp = (a, b, t) => a + (b - a) * t;
const sq = (x) => x * x;
const M = {};

// ---------------------------------------------------------------- the tube
// spine = control points [x, y], width(v) the full width at v in 0..1. Returns { P, outline, total }:
// P(u, v) -> [x, y], u in -1..1 across the tube, foreshortened like a cylinder.
function tube(rng, spine, width, rough, torn) {
  const pts = ink.catmull(spine, 10);
  const s = ink.arclen(pts), total = s.total;
  const nrm = ink.normals(pts);
  const n = pts.length;
  const wob = ink.fbm1(rng, 3);
  function at(v) {
    const d = v * total;
    let i = 0, hi = n - 2;                               // the last i < n - 1 with s[i] <= d, by halving
    while (i < hi) {
      const m = floor((i + hi + 1) / 2);
      if (s[m] < d) i = m; else hi = m - 1;
    }
    const f = s[i + 1] > s[i] ? (d - s[i]) / (s[i + 1] - s[i]) : 0;
    return [lerp(pts[i][0], pts[i + 1][0], f), lerp(pts[i][1], pts[i + 1][1], f),
      lerp(nrm[i][0], nrm[i + 1][0], f), lerp(nrm[i][1], nrm[i + 1][1], f)];
  }
  function P(u, v) {
    const [x, y, nx, ny] = at(max(0, min(1, v)));
    const h = width(v) / 2;
    const a = sin(u * pi / 2);
    return [x + nx * h * a, y + ny * h * a];
  }
  const outline = [], back = [];
  const steps = max(14, floor(total / 0.14));
  for (let k = 0; k <= steps; k++) {
    const v = k / steps;
    const [x, y, nx, ny] = at(v);
    const h = width(v) / 2;
    const e1 = rough * h * (wob(v * total * 0.9) + 0.45 * wob(v * total * 2.3));
    const e2 = rough * h * (wob(v * total * 0.9 + 40) + 0.45 * wob(v * total * 2.3 + 70));
    outline.push([x + nx * (h + e1), y + ny * (h + e1)]);
    back.push([x - nx * (h + e2), y - ny * (h + e2)]);
  }
  for (let i = back.length - 1; i >= 0; i--) outline.push(back[i]);
  if (torn) {                                            // teeth a plate long, not a straight cut
    const k = torn.teeth;
    for (let t_ = 1; t_ <= k - 1; t_++) {
      const u = -1 + 2 * t_ / k;
      outline.push(P(u, (t_ % 2 === 1 ? rng.range(0.7, 1) : rng.range(0, 0.25)) * min(0.45, torn.len / total)));
    }
  }
  return { P, outline, total };
}

// ---------------------------------------------------------------- plates
function clip_half(poly, ax, ay, bx, by) {               // keep the side of the bisector nearer (ax, ay)
  const mx = (ax + bx) / 2, my = (ay + by) / 2, nx = bx - ax, ny = by - ay;
  const out = [];
  const n = poly.length;
  for (let i = 0; i < n; i++) {
    const p = poly[i], q = poly[(i + 1) % n];
    const dp = (p[0] - mx) * nx + (p[1] - my) * ny;
    const dq = (q[0] - mx) * nx + (q[1] - my) * ny;
    if (dp <= 0) out.push(p);
    if ((dp < 0 && dq > 0) || (dp > 0 && dq < 0)) {
      const t = dp / (dp - dq);
      out.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]);
    }
  }
  return out;
}
// the Voronoi cell of each seed, within a box around it; cheap with a coarse grid
function cells(seeds, reach) {
  const buckets = new Map();
  const key = (x, y) => floor(x / reach) * 100000 + floor(y / reach);
  seeds.forEach((s, i) => {
    const k = key(s[0], s[1]);
    let b = buckets.get(k);
    if (!b) { b = []; buckets.set(k, b); }
    b.push(i);
  });
  const out = [];
  seeds.forEach((s, i) => {
    const x = s[0], y = s[1];
    let poly = [[x - reach, y - reach], [x + reach, y - reach], [x + reach, y + reach], [x - reach, y + reach]];
    let R2 = 2 * reach * reach;
    for (let pass = 1; pass <= 2; pass++) {
      for (let gx = -1; gx <= 1; gx++) for (let gy = -1; gy <= 1; gy++) {
        if ((gx === 0 && gy === 0) === (pass === 1)) {
          const b = buckets.get(key(x + gx * reach, y + gy * reach));
          if (b) {
            for (const j of b) {
              const sj = seeds[j];
              const dx = sj[0] - x, dy = sj[1] - y;
              if (j !== i && poly.length > 2 && dx * dx + dy * dy < 4 * R2) {
                poly = clip_half(poly, x, y, sj[0], sj[1]);
                R2 = 0;
                for (const p of poly) {
                  const ex = p[0] - x, ey = p[1] - y;
                  if (ex * ex + ey * ey > R2) R2 = ex * ex + ey * ey;
                }
              }
            }
          }
        }
      }
    }
    if (poly.length > 2) out.push({ poly, seed: s });
  });
  return out;
}
// a plate: shrunk toward its middle for the groove, its edges broken; returns { out, cx, cy }
function plate_outline(rng, poly, shrink, plain) {
  let cx = 0, cy = 0;
  for (const p of poly) { cx += p[0]; cy += p[1]; }
  cx /= poly.length; cy /= poly.length;
  const out = [];
  const n = poly.length;
  for (let i = 0; i < n; i++) {
    const p = poly[i], q = poly[(i + 1) % n];
    const px = cx + (p[0] - cx) * shrink, py = cy + (p[1] - cy) * shrink;
    const qx = cx + (q[0] - cx) * shrink, qy = cy + (q[1] - cy) * shrink;
    out.push([px, py]);
    const dx = qx - px, dy = qy - py;
    const len = sqrt(dx * dx + dy * dy);
    if (len > 0.2 && !plain) {
      const parts = len > 0.8 ? 4 : len > 0.45 ? 3 : 2;
      for (let k = 1; k <= parts - 1; k++) {
        const t = k / parts + rng.sym(0.1);
        const j = rng.sym(0.055);
        out.push([px + dx * t - dy / len * j, py + dy * t + dx / len * j]);
      }
    }
  }
  return { out, cx, cy };
}
// paint one plate from its page outline: the dark body, a lit face moved toward the light, ticks
function paint_plate(rng, pts, t, big, maxdim, flat) {
  let cx = 0, cy = 0, x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (const p of pts) {
    cx += p[0]; cy += p[1];
    x0 = min(x0, p[0]); x1 = max(x1, p[0]); y0 = min(y0, p[1]); y1 = max(y1, p[1]);
  }
  cx /= pts.length; cy /= pts.length;
  if (maxdim && max(x1 - x0, y1 - y0) > maxdim) return;   // squashed against the end of the tube
  if (flat) {                                            // far away: still lit on one side, in fewer shapes
    ink.poly(pts, true); ink.fill(tone(min(0.95, t)));
    if (t > 0.14) {
      let pa = pts[0], pb = pts[0], far = -1;
      for (let i = 0; i < pts.length; i++) for (let j = i + 1; j < pts.length; j++) {
        const d = sq(pts[i][0] - pts[j][0]) + sq(pts[i][1] - pts[j][1]);
        if (d > far) { far = d; pa = pts[i]; pb = pts[j]; }
      }
      const ox = -(y1 - y0) * 0.1 - (x1 - x0) * 0.1, oy = (y1 - y0) * 0.08 + (x1 - x0) * 0.08;
      ink.moveto(lerp(cx, pa[0], 0.42) + ox, lerp(cy, pa[1], 0.42) + oy); ink.lineto(lerp(cx, pb[0], 0.42) + ox, lerp(cy, pb[1], 0.42) + oy);
      ink.stroke(white, max(0.2, min(x1 - x0, y1 - y0) * 0.08 * ink.unit() * ink.CM), 0.2);
    }
    return;
  }
  ink.poly(pts, true); ink.fill(tone(max(0.03, t - 0.13)));
  const ox = -(x1 - x0) * 0.09, oy = (y1 - y0) * 0.05;
  const face = pts.map((p) => [cx + (p[0] - cx) * 0.74 + ox, cy + (p[1] - cy) * 0.8 + oy]);
  ink.poly(face, true); ink.fill(tone(min(0.95, t + 0.03)));
  if (big) {
    const tall = (y1 - y0) >= (x1 - x0);
    if (t > 0.14) {
      if (tall) streak3(x0 + (x1 - x0) * 0.16, y1 - (y1 - y0) * 0.2, x0 + (x1 - x0) * 0.1, cy + (y1 - y0) * 0.1, x0 + (x1 - x0) * 0.13, cy - (y1 - y0) * 0.1, x0 + (x1 - x0) * 0.2, y0 + (y1 - y0) * 0.2, (x1 - x0) * 0.13, (x1 - x0) * 0.03, white, rng.range(0.2, 0.46));
      else streak3(x0 + (x1 - x0) * 0.2, y1 - (y1 - y0) * 0.16, cx - (x1 - x0) * 0.1, y1 - (y1 - y0) * 0.1, cx + (x1 - x0) * 0.1, y1 - (y1 - y0) * 0.12, x1 - (x1 - x0) * 0.2, y1 - (y1 - y0) * 0.2, (y1 - y0) * 0.13, (y1 - y0) * 0.03, white, rng.range(0.2, 0.46));
    }
    for (let k = rng.int(1, 3); k >= 1; k--) {
      const x = rng.range(x0 + (x1 - x0) * 0.25, x1 - (x1 - x0) * 0.2), y = rng.range(y0 + (y1 - y0) * 0.25, y1 - (y1 - y0) * 0.25);
      let dx, dy;
      if (tall) { dx = rng.sym((x1 - x0) * 0.08); dy = (y1 - y0) * rng.range(0.1, 0.24); }
      else { dx = (x1 - x0) * rng.range(0.1, 0.24); dy = rng.sym((y1 - y0) * 0.08); }
      ink.moveto(x - dx, y - dy); ink.curveto(x - dx * 0.3 + dy * 0.1, y - dy * 0.3, x + dx * 0.3 - dy * 0.1, y + dy * 0.3, x + dx, y + dy);
    }
    ink.stroke(tone(0.04), 0.4, 0.55, true);
  }
}

// ---------------------------------------------------------------- limbs and bark
const LIGHT = [-0.52, 0.7, 0.49];                         // toward the light: upper left, and toward us
M.limb = function (rng, spine, width, o) {
  o = o || {};
  const lit_t = o.tone !== undefined ? o.tone : 0.5;
  const wm = width(0.5);
  const pw = o.plate || max(0.1, min(0.24, wm * 0.075));
  const stretch = o.stretch || 5.5;
  const { P, outline, total } = tube(rng, spine, width, o.rough !== undefined ? o.rough : 0.055,
    o.torn ? { teeth: max(4, floor(width(0) / pw * 0.75)), len: pw * stretch * 0.6 } : null);
  const cols = max(4, floor(wm * 1.15 / pw + 0.5));
  const plen = pw * stretch;
  const rows = max(3, floor(total / plen + 0.5));
  const seeds = [];
  const wander = ink.fbm1(rng, 2);
  for (let c = -1; c <= cols + 1; c++) {
    let r = rng.range(-2, 0);
    while (r < rows + 2) {
      const x = c + 0.42 * wander(r * 0.3 + c * 7.3) + rng.sym(0.22);
      seeds.push([x, r]);
      r = r + (rng.chance(0.2) ? rng.range(1.5, 2.1) : rng.range(0.55, 1.1));
    }
  }
  const knots = (o.knots || []).map((kn) => [(kn[0] + 1) / 2 * cols, kn[1] * rows, kn[2]]);
  function warp(x, y) {
    for (const k of knots) {
      const dx = x - k[0], dy = y - k[1];
      const d = sqrt(dx * dx + dy * dy) + 1e-6;
      const nd = sqrt(d * d + k[2] * k[2]);
      x = k[0] + dx / d * nd; y = k[1] + dy / d * nd;
    }
    return [x, y];
  }
  const burls = [];
  for (const b of o.burls || []) {
    const bx = (b[0] + 1) / 2 * cols, by = b[1] * rows, bR = b[2];
    burls.push([bx, by, bR]);
    for (let k = floor(bR * bR * 5); k >= 1; k--) {
      const a_ = rng.range(0, 2 * pi), d_ = bR * sqrt(rng.u());
      seeds.push([bx + d_ * cos(a_), by + d_ * sin(a_) * 0.8]);
    }
  }
  function G(x, y, nowarp) {
    if (!nowarp) [x, y] = warp(x, y);
    return P(max(-1.08, min(1.08, x / cols * 2 - 1)), y / rows);
  }
  ink.smooth(outline, true, 0.8); ink.fill(tone(o.peel ? 0.66 : 0.03));
  ink.smooth(outline, true, 0.8); ink.clip();
  const pa_ = rng.range(0, 6), pb_ = rng.range(0, 6);
  const big = pw * ink.unit() > (o.detail || 0.16);
  for (const cl of cells(seeds, 2.8)) {
    const { out: g, cx: gx } = plate_outline(rng, cl.poly, rng.range(0.72, 0.86), o.flat);
    const wx = warp(gx, cl.seed[1])[0];
    const u = wx / cols * 2 - 1;
    const gone = o.peel && sin(gx * 0.9 + pa_) + sin(cl.seed[1] * 0.55 + pb_) > 1 - 2 * o.peel;
    if (u > -1.3 && u < 1.3 && !gone) {
      const pts = g.map((q) => G(q[0], q[1]));
      const vv = cl.seed[1] / rows;
      const [ax_, ay_] = P(1, vv);
      const [bx_, by_] = P(-1, vv);
      const dx_ = ax_ - bx_, dy_ = ay_ - by_;
      const dl = sqrt(dx_ * dx_ + dy_ * dy_) + 1e-9;
      const uu = max(-1, min(1, u));
      const sn = sin(uu * pi / 2), cs = cos(uu * pi / 2);
      let l = dx_ / dl * sn * LIGHT[0] + dy_ / dl * sn * LIGHT[1] + cs * LIGHT[2];
      for (const b of burls) {
        const ddx = (gx - b[0]) / b[2], ddy = (cl.seed[1] - b[1]) / (b[2] * 0.8);
        const f = ddx * ddx + ddy * ddy;
        if (f < 1) {
          const [ex_, ey_] = G(gx + 0.5, cl.seed[1]);
          const [fx_, fy_] = G(gx, cl.seed[1]);
          const [gx_, gy_] = G(gx, cl.seed[1] + 0.5);
          const a1 = ex_ - fx_, a2 = ey_ - fy_;
          const c1 = gx_ - fx_, c2 = gy_ - fy_;
          const la = sqrt(a1 * a1 + a2 * a2) + 1e-9, lc = sqrt(c1 * c1 + c2 * c2) + 1e-9;
          const wx_ = ddx * a1 / la + ddy * c1 / lc, wy_ = ddx * a2 / la + ddy * c2 / lc;
          l = l * (1 - f * 0.3) + (wx_ * LIGHT[0] + wy_ * LIGHT[1]) * 0.85 * (1 - sq(1 - sqrt(f))) * (1 - f * f);
        }
      }
      l = max(0, min(1, l));
      paint_plate(rng, pts, max(0.05, (lit_t * l + 0.05) * rng.range(0.78, 1.14)), big, max(pw, plen) * 3.2, o.flat);
    }
  }
  for (const b of burls) {
    const out = [];
    for (let i = 0; i <= 11; i++) {
      const a = pi * 1.1 + pi * 1.25 * i / 11;
      out.push(G(b[0] + b[2] * 1.05 * cos(a), b[1] + b[2] * 0.88 * sin(a)));
    }
    ink.smooth(out, false); ink.stroke(tone(0.02), 1.6 + 0.6 * b[2], 0.55, true);
  }
  // knots: an old wound healed over, a dark eye with rolled lips
  for (const k of knots) {
    const ring = (f, wob_) => {
      const a0 = rng.range(0, 6), out = [];
      for (let i = 0; i <= 13; i++) {
        const a = 2 * pi * i / 14;
        const rr = k[2] * f * (1 + wob_ * (0.6 * sin(3 * a + a0) + 0.4 * sin(5 * a + a0 * 2)));
        out.push(G(k[0] + rr * cos(a), k[1] + rr * sin(a), true));
      }
      return out;
    };
    ink.smooth(ring(1.05, 0.07), true); ink.fill(tone(0.04));
    ink.smooth(ring(0.98, 0.08), true); ink.fill(tone(max(0.14, lit_t * 0.55)));
    ink.smooth(ring(0.82, 0.08), true); ink.fill(tone(0.08));
    ink.smooth(ring(0.68, 0.07), true); ink.fill(tone(max(0.2, lit_t * 0.7)));
    ink.smooth(ring(0.5, 0.1), true); ink.fill(tone(0.03));
    const rim = ring(0.92, 0.03);
    ink.smooth([rim[5], rim[6], rim[7], rim[8], rim[9]], false); ink.stroke(white, 0.6, 0.5);
  }
  // the round of it, in soft steps, so the plates sit on a cylinder
  let shaded = 1;
  {
    const [ax_, ay_] = P(1, 0.5);
    const [bx_, by_] = P(-1, 0.5);
    if ((ax_ - bx_) * LIGHT[0] + (ay_ - by_) * LIGHT[1] > 0) shaded = -1;
  }
  for (let s = 0; s <= 5; s++) {
    const u0 = (0.2 + 0.16 * s) * shaded;
    const poly = [];
    for (let j = 0; j <= 12; j++) poly.push(P(u0, j / 12));
    for (let j = 12; j >= 0; j--) poly.push(P(1.3 * shaded, j / 12));
    ink.poly(poly, true); ink.fill(tone(0.03), 0.1, true);
  }
  for (let j = 0; j <= 1; j++) {
    const poly = [];
    for (let i = 0; i <= 12; i++) poly.push(P(j === 0 ? -1.3 : 1.3, i / 12));
    for (let i = 12; i >= 0; i--) poly.push(P(j === 0 ? -0.86 : 0.8, i / 12));
    ink.poly(poly, true); ink.fill(tone(0.03), 0.28, true);
  }
  if (o.collar) {
    for (let k = 1; k <= 5; k++) {
      const v = (k - 0.5) * o.collar / 5 + rng.sym(0.004);
      const pts = [];
      for (let i = 0; i <= 8; i++) pts.push(P(-1 + i / 4, v + 0.02 * o.collar * sin(i * 1.3 + k) + 0.05 * o.collar * (1 - sq(i / 4 - 1))));
      ink.smooth(pts, false); ink.stroke(tone(0.03), 0.7, 0.6, true);
    }
  }
  if (o.moss && o.moss > 0) {
    for (let m = floor(total * 4 * o.moss); m >= 1; m--) {
      const [cx, cy] = P(rng.range(0.1, 0.95) * shaded, rng.u());
      const rr = rng.range(0.08, 0.22) * (0.6 + wm * 0.25);
      for (let q = 1; q <= 10; q++) {
        const a_ = rng.range(0, 2 * pi), d_ = rr * sqrt(rng.u());
        ink.circle(cx + d_ * cos(a_), cy + d_ * sin(a_) * 1.4, rng.range(0.012, 0.03));
      }
      ink.fill(tone(rng.range(0.58, 0.8)), rng.range(0.55, 0.85));
    }
  }
  ink.unclip();
  return P;
};

// A burl: a great round growth on the bark, centered on the origin, radius R.
M.burl = function (rng, R, o) {
  o = o || {};
  const a0 = rng.range(0, 6), a1 = rng.range(0, 6), outline = [];
  for (let i = 0; i <= 17; i++) {
    const a = 2 * pi * i / 18;
    const rr = R * (1 + 0.09 * sin(3 * a + a0) + 0.05 * sin(7 * a + a1) + rng.sym(0.018));
    outline.push([rr * cos(a) * 1.08, rr * sin(a) * 0.94]);
  }
  const shadow = outline.map((p) => [p[0] + R * 0.12, p[1] - R * 0.16]);
  ink.smooth(shadow, true); ink.fill(tone(0.03), 0.55, true);
  ink.smooth(outline, true); ink.fill(tone(0.03));
  ink.smooth(outline, true); ink.clip();
  const n = o.plates || 8;
  const seeds = [];
  for (let r = -1; r <= n + 1; r++) for (let c = -1; c <= n + 1; c++) {
    seeds.push([c + (((r % 2) + 2) % 2) * 0.5 + rng.sym(0.4), r + rng.sym(0.4)]);
  }
  const big = 2 * R / n * ink.unit() > 0.1;
  for (const cl of cells(seeds, 2)) {
    const { out: g, cx: gx, cy: gy } = plate_outline(rng, cl.poly, rng.range(0.74, 0.86));
    const cu = gx / n * 2 - 1, cv = gy / n * 2 - 1;
    const d = sqrt(cu * cu + cv * cv);
    if (d < 1.2) {
      const map = (x, y) => {
        const u = x / n * 2 - 1, v = y / n * 2 - 1;
        const e = sqrt(u * u + v * v) + 1e-6;
        const b = sin(min(e, 1.3) * pi / 2 * 0.77) / 0.94;
        return [u / e * b * R * 1.1, v / e * b * R];
      };
      const pts = g.map((q) => map(q[0], q[1]));
      const l = max(0, (-cu * 0.55 + cv * 0.65 + 0.62) / 1.5) * max(0, 1 - d * d * 0.55);
      paint_plate(rng, pts, max(0.06, (o.tone || 0.78) * l * rng.range(0.85, 1.15) + 0.07), big);
    }
  }
  ink.smooth(outline, true); ink.stroke(tone(0.02), 1.4, 0.55, true);
  ink.unclip();
};

// ---------------------------------------------------------------- leaves
const LOBE = [[0.1, 0.07], [0.26, 0.24], [0.38, 0.13], [0.54, 0.32], [0.67, 0.17], [0.82, 0.25], [1, 0.03]];
const LOBE_SMALL = [[0.34, 0.23], [0.55, 0.13], [0.78, 0.2], [1, 0.01]];
function leaf_outline(rng, L, small) {
  const left = [], right = [];
  for (const q of small ? LOBE_SMALL : LOBE) {
    const j = 1 + rng.sym(0.08);
    left.push([-q[1] * L * j, q[0] * L]);
    right.push([q[1] * L * (1 + rng.sym(0.08)), q[0] * L]);
  }
  const out = [[0, 0]];
  for (const p of right) out.push(p);
  for (let i = left.length - 2; i >= 0; i--) out.push(left[i]);
  return out;
}
M.leaf = function (rng, L, o) {
  o = o || {};
  const t0 = o.tone !== undefined ? o.tone : rng.range(0.3, 0.45);
  const out = leaf_outline(rng, L, L * ink.unit() < 0.62);
  ink.smooth(out, true, 1);
  ink.fill(tone(t0), o.op);
  if (L * ink.unit() > 0.6) {
    streak3(0, 0, 0, L * 0.3, rng.sym(L * 0.03), L * 0.6, rng.sym(L * 0.03), L * 0.93, L * 0.035, L * 0.008, o.rib || white, 0.55);
  }
};

// an acorn, hanging from the origin: a cap in dark and a copper nut
M.acorn = function (rng, s) {
  const nut = [[-0.3, -0.25], [-0.32, -0.6], [-0.14, -0.92], [0, -1.02], [0.14, -0.92], [0.32, -0.6], [0.3, -0.25]].map((p) => [p[0] * s, p[1] * s]);
  ink.smooth(nut, true); ink.fill(ink.accent(0.1));
  ink.moveto(-0.14 * s, -0.4 * s); ink.curveto(-0.16 * s, -0.6 * s, -0.1 * s, -0.75 * s, -0.04 * s, -0.85 * s); ink.stroke(white, 0.3, 0.6);
  ink.smooth([[-0.36 * s, -0.3 * s], [-0.3 * s, -0.06 * s], [0, 0], [0.3 * s, -0.06 * s], [0.36 * s, -0.3 * s], [0, -0.36 * s]], true);
  ink.fill(tone(0.15));
  ink.moveto(0, 0); ink.lineto(rng.sym(0.06) * s, 0.16 * s); ink.stroke(tone(0.1), 0.5);
};

// ---------------------------------------------------------------- foliage
const DEPTH = {
  back: { core: 0.8, lo: 0.68, hi: 0.86, op: 0.85, n: 0.8, shade: 0, small: true },
  mid: { core: 0.09, lo: 0.08, hi: 0.28, op: 1, n: 1.05, shade: 0 },
  front: { core: 0.2, lo: 0.17, hi: 0.68, op: 1, n: 1.1, shade: 0.22 },
};
M.clump = function (rng, R, depth, o) {
  o = o || {};
  const D = DEPTH[depth || "front"];
  const L = o.leaf || 0.34;
  const nb = floor(3 + R * R * 5);
  const bs = [];
  for (let k = 1; k <= nb; k++) {
    const a = rng.range(0, 2 * pi), d = R * sqrt(rng.u()) * 0.82;
    bs.push([d * cos(a) * 1.12, d * sin(a) * 0.82, rng.range(0.28, 0.46) * max(R, 0.9) * (k === 1 ? 1.2 : 1)]);
  }
  bs.sort((p, q) => q[1] - p[1]);
  for (const b of bs) {
    const bx = b[0], by = b[1], r = b[2];
    const solid = !o.clear || o.clear(bx, by) > r * 2 + 0.6;
    if (!solid) { /* leaves only */ }
    else if (D.small) {
      for (let k = 1; k <= 3; k++) {
        ink.smooth(ink.blob(rng, bx + rng.sym(r * 0.3), by + rng.sym(r * 0.26), r * 0.3, r * 0.26, 0.4, 8), true);
        ink.fill(tone(0.84), 0.5);
      }
    } else {
      for (let k = 1; k <= 3; k++) {
        ink.smooth(ink.blob(rng, bx + rng.sym(r * 0.2), by + rng.sym(r * 0.18), r * 0.34, r * 0.3, 0.35, 8), true);
        ink.fill(tone(D.core), D.op);
      }
    }
    if (D.shade > 0 && solid) {
      ink.smooth(ink.blob(rng, bx, by - r * 0.5, r * 0.6, r * 0.22, 0.2, 8), true); ink.fill(tone(0.03), D.shade, true);
    }
    const count = floor((o.n || 1) * D.n * (9 + 4.6 * r * r / (L * L)));
    const ls = [];
    for (let k = 1; k <= count; k++) {
      const a = rng.range(0, 2 * pi);
      const d = r * (rng.chance(0.55) ? rng.range(0.72, 1.02) : sqrt(rng.u()) * 0.8);
      ls.push([bx + d * cos(a) * 1.08, by + d * sin(a), a, d / r]);
    }
    ls.sort((p, q) => p[1] - q[1]);
    for (const q of ls) {
      const gap = o.clear ? o.clear(q[0], q[1]) : 9;
      if (gap > 0.5 && (gap > 1.2 || rng.u() < (gap - 0.5) / 0.7)) {
        const lit = (q[1] - by) / r;
        const t = lerp(D.lo, D.hi, max(0, min(1, (lit + 0.75) / 1.6 + rng.sym(0.14))));
        let ang = q[2] / rad - 90 + rng.sym(32);
        if (abs((((ang % 360) + 360) % 360) - 180) < 70) ang = ang + (rng.chance(0.5) ? 40 : -40);
        ink.push(); ink.translate(q[0], q[1]); ink.rotate(ang);
        M.leaf(rng, L * rng.range(0.8, 1.2), { tone: t, op: D.op < 1 ? D.op : undefined });
        ink.pop();
      }
    }
  }
};

function ellipse_(cx, cy, rx, ry) {
  const p = [];
  for (let k = 0; k <= 9; k++) { const a = 2 * pi * k / 10; p.push([cx + rx * cos(a), cy + ry * sin(a)]); }
  return p;
}

// A spray of acorns hanging from the origin along -y, with leaves and two or three acorns.
M.sprig = function (rng, s, o) {
  o = o || {};
  const n = o.acorns || rng.int(2, 3);
  ink.smooth([[0, 0], [0.12 * s, -0.5 * s], [-0.05 * s, -1.05 * s], [0.08 * s, -1.6 * s]], false);
  ink.stroke(tone(0.08), 0.9);
  for (let k = 1; k <= 5; k++) {
    const a = (k % 2 === 0 ? 70 : -70) + 180 + rng.sym(25);
    ink.push(); ink.translate(rng.sym(0.08) * s, -k * 0.3 * s); ink.rotate(a);
    M.leaf(rng, s * rng.range(0.7, 0.95), { tone: rng.range(0.28, 0.52) });
    ink.pop();
  }
  for (let k = 1; k <= n; k++) {
    const dx = (k - (n + 1) / 2) * 0.32 * s;
    const y = -1.6 * s;
    ink.moveto(0.08 * s, y); ink.curveto(dx * 0.4, y - 0.05 * s, dx, y - 0.1 * s, dx, y - 0.24 * s);
    ink.stroke(tone(0.1), 0.6);
    ink.push(); ink.translate(dx, y - 0.24 * s); M.acorn(rng, s * 0.42); ink.pop();
  }
};

// A bird's nest sitting on the origin, width s.
M.nest = function (rng, s, o) {
  o = o || {};
  const w = s / 2, h = s * 0.44;
  const cy = h * 0.72;
  function twig(a0, a1, f) {
    const dr = rng.sym(0.08);
    const pt = (a, e) => [w * f * (1 + e) * cos(a), cy + cy * f * (1 + e) * sin(a) * 1.02];
    const [x0, y0] = pt(a0, dr + rng.sym(0.05));
    const [x1, y1] = pt(lerp(a0, a1, 0.33), dr);
    const [x2, y2] = pt(lerp(a0, a1, 0.66), dr);
    const [x3, y3] = pt(a1, dr + rng.sym(0.05));
    ink.moveto(x0, y0); ink.curveto(x1, y1, x2, y2, x3, y3);
  }
  function weave(n, lo, hi, f0, f1, c, wd, op) {
    for (let k = 1; k <= n; k++) {
      const a = rng.range(lo, hi);
      twig(a, a + rng.range(0.35, 0.95) * (rng.chance(0.5) ? 1 : -1), rng.range(f0, f1));
    }
    ink.stroke(c, wd, op);
  }
  function far(n, c, wd) {
    for (let k = 1; k <= n; k++) {
      const a = rng.range(0.1, pi - 0.1);
      const da = rng.range(0.3, 0.7);
      const dr = rng.range(0.85, 1.06);
      const x0 = w * dr * cos(a), x3 = w * dr * cos(a + da);
      const y0 = cy + h * 0.2 * sin(a) + rng.sym(0.02 * s);
      const y3 = cy + h * 0.2 * sin(a + da) + rng.sym(0.02 * s);
      ink.moveto(x0, y0); ink.lineto(x3, y3);
    }
    ink.stroke(c, wd);
  }
  ink.smooth(ellipse_(0, cy, w * 0.98, h * 0.26), true); ink.fill(tone(0.05));
  far(22, tone(0.16), 0.6);
  far(14, tone(0.45), 0.4);
  if (o.chick) {
    for (const x of [-0.13, 0.15]) {
      const bx = x * s, by = cy;
      ink.smooth([[bx - s * 0.08, by], [bx - s * 0.07, by + s * 0.14], [bx, by + s * 0.2], [bx + s * 0.07, by + s * 0.14], [bx + s * 0.08, by]], true);
      ink.fill(tone(0.7));
      ink.poly([[bx - s * 0.05, by + s * 0.17], [bx, by + s * 0.34], [bx + s * 0.05, by + s * 0.17], [bx, by + s * 0.11]], true);
      ink.fill(ink.accent(0.05));
      ink.circle(bx - s * 0.04, by + s * 0.12, s * 0.014); ink.fill(tone(0.03));
      ink.circle(bx + s * 0.04, by + s * 0.12, s * 0.014); ink.fill(tone(0.03));
    }
  } else {
    for (const x of [-0.19, 0.01, 0.21]) {
      const ex = x * s + rng.sym(0.012) * s, ey = cy + s * 0.03 + rng.sym(0.012) * s;
      ink.smooth(ellipse_(ex, ey, s * 0.095, s * 0.115), true); ink.fill(tone(0.94));
      ink.smooth(ellipse_(ex + s * 0.03, ey - s * 0.03, s * 0.05, s * 0.06), true); ink.fill(tone(0.68), 0.5);
      for (let k = 1; k <= 6; k++) ink.circle(ex + rng.sym(s * 0.07), ey + rng.sym(s * 0.085), s * 0.006);
      ink.fill(ink.accent(-0.05), 0.85);
    }
  }
  const cup = [];
  for (let k = 0; k <= 16; k++) { const a = pi + pi * k / 16; cup.push([w * cos(a), cy + cy * sin(a)]); }
  ink.smooth(cup, true); ink.fill(tone(0.05));
  weave(30, pi + 0.15, 2 * pi - 0.15, 0.35, 1.02, tone(0.06), 0.8);
  weave(26, pi + 0.1, 2 * pi - 0.1, 0.45, 1.04, tone(0.24), 0.6);
  weave(18, pi + 0.1, pi + 1.5, 0.75, 1.05, tone(0.5), 0.45);
  for (let k = 1; k <= 20; k++) {
    const a = rng.range(pi - 0.1, 2 * pi + 0.1);
    const da = rng.range(0.3, 0.7);
    const e = rng.range(0.94, 1.08);
    ink.moveto(w * e * cos(a), cy + h * 0.1 * sin(a) + rng.sym(0.015 * s));
    ink.lineto(w * e * cos(a + da), cy + h * 0.1 * sin(a + da) + rng.sym(0.015 * s));
  }
  ink.stroke(tone(0.3), 0.6);
  for (let k = 1; k <= 10; k++) {
    const a = rng.range(pi, 2 * pi);
    ink.moveto(w * cos(a), cy + h * 0.08 * sin(a)); ink.lineto(w * cos(a + 0.4), cy + h * 0.08 * sin(a + 0.4));
  }
  ink.stroke(white, 0.3, 0.6);
  for (let k = 1; k <= 7; k++) {
    const a = rng.range(0, 2 * pi);
    const x = w * cos(a), y = cy + cy * sin(a);
    ink.moveto(x, y); ink.lineto(x + cos(a) * s * 0.11, y + sin(a) * s * 0.05);
  }
  ink.stroke(tone(0.14), 0.5);
};

// ---------------------------------------------------------------- the skeleton
// Space colonization (Runions, Lane & Prusinkiewicz, 2007). Returns nodes
// { x, y, z, parent, kids, r }, r from the pipe model.
M.skeleton = function (rng, o) {
  const D = o.D || 0.5, di = o.di || 4.2, dk = o.dk || 1.0;
  const pts = [];
  const keep = o.keepouts || [];
  function allowed(x, y) {
    const m = o.margin || 0;
    for (const q of keep) if (x > q[0] - m && x < q[2] + m && y > q[1] - m && y < q[3] + m) return false;
    return true;
  }
  const e = o.envelope;                                    // [cx, cy, rx, ry, rz]
  if (o.fill) {
    const F = o.fill;
    const c = 0.7;
    const seen = new Map(), queue = [];
    const key = (i, j) => i * 10000 + j;
    const i0 = floor(o.base[0] / c), j0 = floor((o.base[1] + (o.trunk || 6)) / c);
    seen.set(key(i0, j0), 0); queue.push([i0, j0]);
    let ncells = 0, head = 0;
    const reach_ = F.reach / c;
    const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    while (head < queue.length) {
      const q = queue[head]; head++;
      if ((q[1] + 0.5) * c >= F.ylo) ncells++;
      for (const d of DIRS) {
        const i = q[0] + d[0], j = q[1] + d[1];
        const x_ = (i + 0.5) * c, y_ = (j + 0.5) * c;
        const steps_ = seen.get(key(q[0], q[1])) + 1;
        if (!seen.has(key(i, j)) && steps_ <= reach_ && x_ > -1 && x_ < F.w + 1 && y_ > o.base[1] + 1 && y_ < F.h && allowed(x_, y_)) {
          seen.set(key(i, j), steps_); queue.push([i, j]);
        }
      }
    }
    const want = min(o.N || 1100, floor(ncells * c * c * 3));
    let tries = 0;
    while (pts.length < want && tries < want * 60) {
      tries++;
      const x_ = rng.range(-0.8, F.w + 0.8), y_ = rng.range(F.ylo, F.h - 0.2);
      if (seen.has(key(floor(x_ / c), floor(y_ / c))) && allowed(x_, y_)) {
        pts.push({ 0: x_, 1: y_, 2: rng.sym(1) * e[4], near: null, dist: di });
      }
    }
  }
  while (!o.fill && pts.length < (o.N || 900)) {
    const x = rng.sym(1); let y = rng.sym(1); const z = rng.sym(1);
    if (x * x + y * y + z * z <= 1 && x * x + y * y + z * z > 0.04 + rng.u() * 0.32) {
      if (y < 0) y = y * (keep.length > 0 ? 0.95 : 0.62);
      const px = e[0] + x * e[2], py = e[1] + y * e[3];
      if (allowed(px, py)) pts.push({ 0: px, 1: py, 2: z * e[4], near: null, dist: di });
    }
  }
  let nodes = [];
  function add(x, y, z, parent) {
    const n = { x, y, z, parent, kids: [], r: 0 };
    nodes.push(n);
    if (parent) parent.kids.push(n);
    return n;
  }
  let prev = add(o.base[0], o.base[1], 0, null);
  const tilt = rng.sym(0.22), bend = rng.sym(0.4);
  const steps = floor((o.trunk || 6) / D);
  for (let k = 1; k <= steps; k++) {
    const t = k / steps;
    prev = add(prev.x + D * (tilt + bend * sin(t * 3.4)), prev.y + D, rng.sym(0.05), prev);
  }
  function reach(list) {
    for (const p of pts) {
      if (!p.dead) {
        for (const n of list) {
          const dx = p[0] - n.x, dy = p[1] - n.y, dz = p[2] - n.z;
          const d2 = dx * dx + dy * dy + dz * dz;
          if (d2 < dk * dk) { p.dead = true; break; }
          if (d2 < p.dist * p.dist) { p.dist = sqrt(d2); p.near = n; }
        }
      }
    }
  }
  reach(nodes);
  const reached = () => { for (const p of pts) if (p.near && !p.dead) return true; return false; };
  for (let k = 1; k <= 200; k++) {
    if (reached()) break;
    if (!allowed(prev.x, prev.y + D)) break;
    const pull = o.fill ? 0 : D * (e[0] - prev.x) / e[2] * 0.25;
    prev = add(prev.x + pull + D * rng.sym(o.fill ? 0.08 : 0.2), prev.y + D, rng.sym(0.05), prev);
    reach([prev]);
  }
  const gx = o.bias ? o.bias[0] : 0, gy = o.bias ? o.bias[1] : -0.1;
  const inertia = o.inertia || 0, outward = o.outward || 0;
  const TURNS = [0.6, -0.6, 1.1, -1.1, 1.6, -1.6];
  for (let it = 1; it <= (o.iters || 70); it++) {
    const pull = new Map(), order = [];
    let any = false;
    for (const p of pts) {
      if (!p.dead && p.near) {
        any = true;
        const n = p.near;
        const dx = p[0] - n.x, dy = p[1] - n.y, dz = p[2] - n.z;
        const d = sqrt(dx * dx + dy * dy + dz * dz) + 1e-9;
        let a = pull.get(n);
        if (!a) { a = [0, 0, 0]; a.n = n; pull.set(n, a); order.push(a); }
        a[0] += dx / d; a[1] += dy / d; a[2] += dz / d;
      }
    }
    if (!any) break;
    const fresh = [];
    for (const a of order) {                               // in insertion order
      const L = sqrt(a[0] * a[0] + a[1] * a[1] + a[2] * a[2]) + 1e-9;
      let x = a[0] / L + gx + rng.sym(0.06), y = a[1] / L + gy + rng.sym(0.06), z = a[2] / L + rng.sym(0.06);
      const n = a.n;
      const up = n.parent;
      if (up) {
        const px = n.x - up.x, py = n.y - up.y, pz = n.z - up.z;
        const pL = sqrt(px * px + py * py + pz * pz) + 1e-9;
        x += inertia * px / pL; y += inertia * py / pL; z += inertia * pz / pL;
      }
      const ox = n.x - o.base[0];
      x = x + outward * ox / (abs(ox) + 1);
      const L2 = sqrt(x * x + y * y + z * z) + 1e-9;
      let nx_ = n.x + D * x / L2, ny_ = n.y + D * y / L2;
      if (o.fill && !allowed(nx_, ny_)) {
        const dx0 = x / L2, dy0 = y / L2;
        for (const turn of TURNS) {
          const dx1 = dx0 * cos(turn) - dy0 * sin(turn), dy1 = dx0 * sin(turn) + dy0 * cos(turn);
          if (allowed(n.x + D * dx1, n.y + D * dy1)) { nx_ = n.x + D * dx1; ny_ = n.y + D * dy1; break; }
        }
      }
      if (n.kids.length < 3 && allowed(nx_, ny_)) fresh.push(add(nx_, ny_, n.z + D * z / L2, n));
    }
    if (fresh.length === 0) break;
    reach(fresh);
  }
  // no hooks
  {
    const back = (n, k) => { for (let i = 1; i <= k; i++) n = n.parent || n; return n; };
    for (const n of nodes) {
      if (n.parent && n.parent.cut) n.cut = true;
      else {
        const a = back(n, 2), b = back(n, 8);
        const c = back(b, 2);
        const dx = n.x - a.x, dy = n.y - a.y, ex = b.x - c.x, ey = b.y - c.y;
        if (c !== b && dx * ex + dy * ey < 0.1 * sqrt((dx * dx + dy * dy) * (ex * ex + ey * ey))) n.cut = true;
      }
    }
    const out = [];
    for (const n of nodes) {
      if (n.cut) n.parent.kids = n.parent.kids.filter((k) => k !== n);
      else out.push(n);
    }
    nodes = out;
  }
  // no stubs
  {
    const size = new Map();
    for (let i = nodes.length - 1; i >= 0; i--) {
      const n = nodes[i];
      let c = 1;
      for (const k of n.kids) c += size.get(k) || 1;
      size.set(n, c);
    }
    for (const n of nodes) {
      if (n.kids.length > 1) {
        const kept = [];
        let biggest = 0;
        for (const k of n.kids) biggest = max(biggest, size.get(k));
        for (const k of n.kids) {
          const weak = size.get(n) > 150 && size.get(k) < size.get(n) * 0.05;
          if ((size.get(k) >= (o.minbranch || 4) && !weak) || size.get(k) === biggest) kept.push(k); else k.pruned = true;
        }
        n.kids = kept;
      }
    }
    const out = [];
    for (const n of nodes) {
      if (!n.pruned && !(n.parent && n.parent.pruned)) out.push(n); else n.pruned = true;
    }
    nodes = out;
  }
  // relax the path
  for (let it = 1; it <= (o.relax || 4); it++) {
    const pxy = new Map();
    for (const n of nodes) {
      if (n.parent && n.kids.length === 1) {
        const a = n.parent, b = n.kids[0];
        pxy.set(n, [lerp(n.x, (a.x + b.x) / 2, 0.6), lerp(n.y, (a.y + b.y) / 2, 0.6)]);
      } else if (n.parent && n.kids.length === 0) {
        const a = n.parent;
        const g = a.parent || a;
        pxy.set(n, [lerp(n.x, a.x + (a.x - g.x), 0.5), lerp(n.y, a.y + (a.y - g.y), 0.5)]);
      }
    }
    for (const n of nodes) { const p = pxy.get(n); if (p) { n.x = p[0]; n.y = p[1]; } }
  }
  // the pipe model, tips to base
  const en = o.pipe || 2.1;
  for (let i = nodes.length - 1; i >= 0; i--) {
    const n = nodes[i];
    if (n.kids.length === 0) n.r = 1;
    else {
      let sum = 0;
      for (const k of n.kids) sum += Math.pow(k.r, en);
      n.r = Math.pow(sum, 1 / en);
    }
  }
  return nodes;
};

// The chains: from the root follow the thickest child; every other child starts a chain of its own.
function chains(nodes) {
  const out = [];
  function walk(start, parent_prev) {
    const chain = { parent_prev, start, side: [] };
    let n = start;
    const list = [n];
    while (n.kids.length > 0) {
      const up = n.parent || n;
      let ax = n.x - up.x, ay = n.y - up.y;
      if (up === n) { ax = 0; ay = 1; }
      const aL = sqrt(ax * ax + ay * ay) + 1e-9;
      const nn = n;
      const score = (k) => {
        const dx = k.x - nn.x, dy = k.y - nn.y;
        const d = sqrt(dx * dx + dy * dy) + 1e-9;
        return k.r * (1 + 0.9 * (dx * ax + dy * ay) / (d * aL));
      };
      n.kids.sort((p, q) => {
        const a_ = score(p), b_ = score(q);
        if (a_ !== b_) return b_ - a_;
        return q.r - p.r;
      });
      for (let i = 1; i < n.kids.length; i++) chain.side.push([n, n.kids[i]]);
      n = n.kids[0];
      list.push(n);
    }
    chain.list = list;
    out.push(chain);
    for (const s of chain.side) walk(s[1], s[0]);
  }
  walk(nodes[0], null);
  return out;
}

M.SEASONS = {
  summer: { butterflies: 2, bees: 2 },
  spring: { leaves: [[0x5F, 0x9A, 0x3F], [0x74, 0xA8, 0x46], [0x4F, 0x8C, 0x4A]], size: 0.82, fill: 0.62, leaf: 0.8, flowers: true, butterflies: 4 },
  autumn: { bark: [0x54, 0x3C, 0x2E], leaves: [[0xB0, 0x68, 0x22], [0xC4, 0x88, 0x20], [0xA0, 0x58, 0x1C], [0xBC, 0x9C, 0x30], [0x6B, 0x70, 0x3A]], fill: 0.8, fall: 1.1, litter: 7, wind: true, sway: 0.9, pumpkins: true, bats: 7 },
  winter: { bark: [0x4E, 0x48, 0x42], bare: true, twigs: 0.8, snow: true, grass: 0.12, props: 0, birds: "robin", nbirds: 3, icicles: true, holly: true, snowman: true },
  dead: { bark: [0x5A, 0x54, 0x4C], bare: true, twigs: 0.2, snap: true, peel: 0.42, grass: 0.5, props: 0.5, birds: "crow", nbirds: 4, bats: 3 },
};
const or1 = (v) => (v === undefined || v === null ? 1 : v);

// The end of a limb cut long ago, at x, y, its axis at ang. snap: a limb broken off.
M.stump_end = function (rng, x, y, ang, w, snap) {
  ink.push(); ink.translate(x, y); ink.rotate(ang);
  const a = w * 0.58;
  if (snap) {
    const pts = [[-a, -w * 0.15]];
    const k = rng.int(4, 6);
    for (let i = 0; i <= k; i++) {
      const u = -1 + 2 * i / k;
      pts.push([u * a * 0.95, (i % 2 === 0) ? rng.range(0.02, 0.12) * w : rng.range(0.35, 1) * w]);
    }
    pts.push([a, -w * 0.15]);
    ink.poly(pts, true); ink.fill(tone(0.74));
    for (let i = 1; i <= k + 1; i++) {
      const u = rng.sym(a * 0.8);
      ink.moveto(u, -w * 0.1); ink.lineto(u + rng.sym(w * 0.05), rng.range(0.1, 0.5) * w);
    }
    ink.stroke(tone(0.28), 0.35);
    ink.pop();
    return;
  }
  const rx = w * 0.5, ry = w * 0.15;
  const oval = (f, dy) => ellipse_(0, dy || 0, rx * f, ry * f);
  ink.smooth(oval(1.05), true); ink.fill(tone(0.06));
  ink.smooth(oval(0.84, ry * 0.05), true); ink.fill(tone(0.56));
  ink.smooth([[-rx * 0.84, 0], [0, -ry * 0.82], [rx * 0.84, 0], [0, -ry * 0.34]], true); ink.fill(tone(0.2), 0.5);
  ink.smooth(oval(0.46, ry * 0.05), true); ink.stroke(tone(0.34), 0.25, 0.7);
  const rot = ang * rad;
  const arc = [];
  for (let k = 0; k <= 16; k++) {
    const t = 2 * pi * k / 16;
    const px = rx * 0.95 * cos(t), py = ry * 0.95 * sin(t);
    arc.push([px, py, px * cos(rot) - py * sin(rot), px * sin(rot) + py * cos(rot)]);
  }
  for (let k = 0; k < 16; k++) {
    const q0 = arc[k], q1 = arc[k + 1];
    const l = (q0[2] * -0.6 + q0[3] * 0.8) / rx;
    if (l > -0.15) {
      ink.moveto(q0[0], q0[1]); ink.lineto(q1[0], q1[1]);
      ink.stroke(tone(0.34 + 0.2 * max(0, l)), max(0.3, w * 0.9), 0.9);
    }
  }
  ink.pop();
};

// A swing on two ropes from a limb.
M.swing = function (rng, x, y, w, seat_y, a, sway, snow) {
  sway = sway || 0;
  const gap = 0.8;
  for (const sd of [-1, 1]) {
    const rx = x + sd * gap;
    const ty = y + sd * gap * Math.tan(a);
    for (let k = -1; k <= 1; k++) {
      ink.moveto(rx + k * 0.09 - 0.03, ty + w * 0.5); ink.lineto(rx + k * 0.09 + 0.03, ty - w * 0.5);
      ink.stroke(tone(0.8), 0.9);
      ink.moveto(rx + k * 0.09 - 0.03, ty + w * 0.5); ink.lineto(rx + k * 0.09 + 0.03, ty - w * 0.5);
      ink.stroke(tone(0.35), 0.25);
    }
    ink.moveto(rx, ty - w * 0.5); ink.lineto(rx + sway, seat_y + 0.04);
    ink.stroke(tone(0.2), 1.1);
    ink.moveto(rx, ty - w * 0.5); ink.lineto(rx + sway, seat_y + 0.04);
    ink.stroke(tone(0.82), 0.5, 1, false, "[1.2 1.2] 0");
  }
  x = x + sway;
  const hw = gap + 0.42;
  ink.smooth([[x - hw, seat_y + 0.11], [x + hw, seat_y + 0.11], [x + hw + 0.02, seat_y], [x + hw, seat_y - 0.1], [x - hw, seat_y - 0.1], [x - hw - 0.02, seat_y]], true, 0.3);
  ink.fill(ink.accent(-0.12));
  ink.moveto(x - hw + 0.04, seat_y + 0.06); ink.lineto(x + hw - 0.04, seat_y + 0.06);
  ink.stroke(ink.accent(0.25), 0.5);
  ink.moveto(x - hw + 0.1, seat_y - 0.05); ink.lineto(x + hw - 0.1, seat_y - 0.05);
  ink.stroke(ink.accent(-0.45), 0.3);
  if (snow) {
    const top = [[x - hw * 0.95, seat_y + 0.1], [x - hw * 0.6, seat_y + 0.24], [x, seat_y + 0.3], [x + hw * 0.6, seat_y + 0.24], [x + hw * 0.95, seat_y + 0.1]];
    ink.smooth(top, true); ink.fill(white);
    ink.smooth(top, false); ink.stroke(tone(0.72), 0.3);
    M.icicles(rng, x - hw * 0.8, x + hw * 0.8, seat_y - 0.1, 0.32);
  }
};

const ICE = [0.8, 0.88, 0.94], ICE_EDGE = [0.42, 0.56, 0.68];
M.icicles = function (rng, x0, x1, y, L) {
  let x = x0;
  while (x < x1) {
    const w_ = rng.range(0.018, 0.04), l = L * rng.range(0.35, 1);
    ink.poly([[x - w_, y + 0.02], [x + w_, y + 0.02], [x + rng.sym(0.01), y - l]], true); ink.fill(ICE);
    ink.poly([[x - w_, y + 0.02], [x + rng.sym(0.01), y - l], [x + w_, y + 0.02]], false); ink.stroke(ICE_EDGE, 0.2);
    x = x + rng.range(0.1, 0.3);
  }
};

// A pumpkin on the ground at the origin, radius r; call it in an orange ramp.
M.pumpkin = function (rng, r, carved) {
  const h = r * rng.range(0.74, 0.88);
  ink.poly(ellipse_(0, h * 0.9, r * 1.02, h * 0.98), true); ink.fill(tone(0.1));
  for (const i of [-2, 2, -1, 1, 0]) {
    const cx = i * r * 0.36;
    const rx = r * (0.34 - 0.03 * abs(i));
    const lit = 0.5 - 0.09 * i;
    ink.smooth(ellipse_(cx, h * 0.92, rx, h * (0.96 - 0.05 * abs(i))), true); ink.fill(tone(lit - 0.14));
    ink.smooth(ellipse_(cx - rx * 0.16, h * 1.02, rx * 0.68, h * (0.74 - 0.05 * abs(i))), true); ink.fill(tone(lit));
    streak3(cx - rx * 0.42, h * 1.5, cx - rx * 0.55, h * 1.25, cx - rx * 0.55, h * 0.95, cx - rx * 0.42, h * 0.65, r * 0.035, r * 0.008, white, 0.3);
  }
  if (carved) {
    const face = (p) => { ink.poly(p, true); ink.fill([0.12, 0.07, 0.03]); };
    face([[-r * 0.42, h * 1.06], [-r * 0.14, h * 1.06], [-r * 0.28, h * 1.36]]);
    face([[r * 0.14, h * 1.06], [r * 0.42, h * 1.06], [r * 0.28, h * 1.36]]);
    face([[-r * 0.55, h * 0.74], [-r * 0.3, h * 0.56], [-r * 0.18, h * 0.7], [0, h * 0.5], [r * 0.18, h * 0.7], [r * 0.3, h * 0.56], [r * 0.55, h * 0.74], [r * 0.2, h * 0.34], [-r * 0.2, h * 0.34]]);
  }
  ink.smooth([[-r * 0.1, h * 1.82], [-r * 0.06, h * 2.2], [r * 0.16, h * 2.34], [r * 0.12, h * 1.82]], true); ink.fill(tone(0.1));
};

// A bat in the air, centered, wings s across: flat black, flap -1..1.
M.bat = function (rng, s, flap) {
  const f = (flap || 0) * 0.2;
  const wing = [[0.07, 0.1], [0.2, 0.17 + f * 0.3], [0.36, 0.28 + f * 0.8], [0.42, 0.33 + f]];
  for (let t = 1; t <= 4; t++) wing.push([0.42 + 0.58 * t / 4, 0.33 + f + (0.02 - f * 0.15) * t - 0.02 * t * t]);
  const tips_ = [[1, 0.31 + f * 0.4], [0.72, 0.02 + f * 0.5], [0.48, -0.1 + f * 0.5], [0.26, -0.18 + f * 0.2], [0.06, -0.3]];
  for (let i = 0; i < tips_.length - 1; i++) {
    const a_ = tips_[i], b_ = tips_[i + 1];
    for (let t = 1; t <= 5; t++) {
      const u = t / 5;
      const sag = 0.09 * sin(u * pi);
      wing.push([lerp(a_[0], b_[0], u), lerp(a_[1], b_[1], u) + sag]);
    }
  }
  const pts = [[-0.07, 0.1], [-0.075, 0.25], [-0.035, 0.19], [0.035, 0.19], [0.075, 0.25]];
  for (const q of wing) pts.push(q);
  pts.push([0, -0.36]);
  for (let i = wing.length - 1; i >= 0; i--) pts.push([-wing[i][0], wing[i][1]]);
  ink.poly(pts.map((q) => [q[0] * s * 0.5, q[1] * s * 0.5]), true); ink.fill(tone(0.03));
};

// A small bird standing at the origin, s about 1 cm long. kind: "robin" or "crow".
M.perched = function (rng, s, facing, kind) {
  ink.push(); ink.scale(facing * s, s);
  const crow = kind === "crow";
  const back = crow ? tone(0.04) : tone(0.3);
  ink.moveto(0.05, 0.14); ink.lineto(0.06, 0); ink.moveto(-0.07, 0.14); ink.lineto(-0.07, 0); ink.stroke(tone(0.08), 0.4);
  ink.smooth([[-0.28, 0.3], [-0.62, 0.12], [-0.72, 0.15], [-0.42, 0.42]], true); ink.fill(back);
  ink.smooth(ellipse_(0, 0.36, 0.33, 0.25), true); ink.fill(back);
  ink.smooth(ellipse_(0.24, 0.6, 0.16, 0.15), true); ink.fill(back);
  if (!crow) {
    ink.smooth([[0.34, 0.62], [0.38, 0.45], [0.3, 0.2], [0.06, 0.12], [0.1, 0.32], [0.2, 0.5]], true); ink.fill(ink.accent(-0.02));
    ink.smooth([[-0.28, 0.44], [0.02, 0.5], [0.08, 0.34], [-0.2, 0.28]], true); ink.fill(tone(0.18));
  } else {
    ink.smooth([[-0.3, 0.44], [0.06, 0.52], [0.1, 0.32], [-0.28, 0.24]], true); ink.fill(tone(0.14));
  }
  const bl = crow ? 0.24 : 0.12;
  ink.poly([[0.36, 0.65], [0.38 + bl, 0.59], [0.36, 0.55]], true); ink.fill(tone(0.08));
  ink.circle(0.28, 0.63, 0.028); ink.fill(crow ? tone(0.5) : tone(0.02));
  ink.pop();
};

// A holly bush on the ground, about r wide each way.
M.holly = function (rng, r, berry) {
  const Q = [[0.12, 1], [0.3, 0.55], [0.46, 1], [0.62, 0.5], [0.78, 0.8]];
  function leaf(x, y, ang, L) {
    ink.push(); ink.translate(x, y); ink.rotate(ang);
    const w_ = L * 0.34;
    const pts = [[0, 0]];
    for (const q of Q) pts.push([w_ * q[1], L * q[0]]);
    pts.push([0, L]);
    for (let i = Q.length - 1; i >= 0; i--) pts.push([-w_ * Q[i][1], L * Q[i][0]]);
    const t = rng.range(0.1, 0.2);
    ink.poly(pts, true); ink.fill(tone(t));
    const half = [[0, 0]];
    for (let i = 11; i >= 6; i--) half.push(pts[i]);
    ink.poly(half, true); ink.fill(tone(t + 0.14));
    ink.moveto(0, 0); ink.lineto(0, L * 0.95); ink.stroke(tone(0.5), 0.2);
    ink.pop();
  }
  const n = floor(30 + r * 34);
  const ps = [];
  for (let k = 1; k <= n; k++) {
    const a = rng.range(0, pi), d = Math.pow(rng.u(), 0.6);
    ps.push([d * r * cos(a), d * r * 0.95 * sin(a), a]);
  }
  ps.sort((p, q) => q[1] - p[1]);
  for (const q of ps) leaf(q[0], q[1], rng.range(-60, 60) + (q[0] > 0 ? -40 : 40), rng.range(0.34, 0.48));
  for (let k = floor(5 + r * 5); k >= 1; k--) {
    const a = rng.range(0.1, pi - 0.1), d = rng.range(0.15, 0.85);
    const x = d * r * cos(a), y = d * r * 0.9 * sin(a);
    ink.circle(x, y, 0.065); ink.fill(berry);
    ink.circle(x - 0.02, y + 0.02, 0.018); ink.fill(white, 0.8);
  }
};

// A snowman on the ground, h tall.
M.snowman = function (rng, h, scarf) {
  const rs = [h * 0.25, h * 0.19, h * 0.14];
  let y = rs[0] * 0.85;
  const at = [];
  rs.forEach((r, i) => {
    at[i] = y;
    ink.smooth(ellipse_(rng.sym(0.02), y, r, r * 0.96), true); ink.fill(white);
    ink.smooth(ellipse_(0, y, r, r * 0.96), true); ink.stroke(tone(0.62), 0.4);
    const cres = [];
    for (let k = 0; k <= 8; k++) { const a = -1.25 + 1.5 * k / 8; cres.push([r * 0.97 * cos(a), y + r * 0.93 * sin(a)]); }
    for (let k = 8; k >= 0; k--) {
      const a = -1.25 + 1.5 * k / 8;
      cres.push([r * 0.97 * cos(a) - r * 0.2 * cos(a * 0.5) * (1 - sq((k - 4) / 4)), y + r * 0.93 * sin(a) + r * 0.08 * (1 - sq((k - 4) / 4))]);
    }
    ink.smooth(cres, true); ink.fill(tone(0.9), 0.75);
    y = y + r + (rs[i + 1] || 0) * 0.82;
  });
  const hy = at[2];
  const r3 = rs[2];
  ink.circle(-r3 * 0.35, hy + r3 * 0.2, 0.035); ink.fill(tone(0.03));
  ink.circle(r3 * 0.25, hy + r3 * 0.2, 0.035); ink.fill(tone(0.03));
  ink.poly([[-r3 * 0.05, hy + r3 * 0.05], [r3 * 1.15, hy - r3 * 0.05], [-r3 * 0.05, hy - r3 * 0.18]], true); ink.fill(ink.accent(0));
  ink.smooth([[-r3 * 0.85, hy - r3 * 0.72], [0, hy - r3 * 1.02], [r3 * 0.85, hy - r3 * 0.72], [r3 * 0.85, hy - r3 * 0.98], [0, hy - r3 * 1.28], [-r3 * 0.85, hy - r3 * 0.98]], true); ink.fill(scarf);
  ink.poly([[r3 * 0.3, hy - r3 * 1.05], [r3 * 0.65, hy - r3 * 1.05], [r3 * 0.72, hy - r3 * 1.95], [r3 * 0.34, hy - r3 * 1.95]], true); ink.fill(scarf);
  for (const sd of [-1, 1]) {
    const ax = sd * rs[1] * 0.9, ay = at[1] + rs[1] * 0.2;
    const tx = ax + sd * h * 0.26, ty = ay + h * 0.14;
    ink.moveto(ax, ay); ink.lineto(tx, ty);
    ink.moveto(lerp(ax, tx, 0.65), lerp(ay, ty, 0.65)); ink.lineto(tx + sd * 0.02, ty + 0.13);
    ink.stroke(tone(0.12), 0.65);
  }
};

// A wind line: a long easy curve ending in a curl. dir = +1 blows left to right.
M.gust = function (x, y, L, dir, op) {
  const pts = [];
  for (let k = 0; k <= 10; k++) { const t = k / 10; pts.push([x + dir * L * t, y + 0.25 * sin(t * pi * 1.3)]); }
  const ex = pts[pts.length - 1][0], ey = pts[pts.length - 1][1];
  const r0 = L * 0.05;
  for (let k = 1; k <= 9; k++) {
    const a = -pi / 2 + k * 0.72;
    const r_ = r0 * (1 - k / 11);
    pts.push([ex + dir * r_ * cos(a), ey + r0 + r_ * sin(a)]);
  }
  ink.smooth(pts, false); ink.stroke(tone(0.62), 0.4, op || 0.55);
};

// A heart cut into bark with a knife, I + C inside it, centered on the origin.
M.heart = function (rng, s) {
  function cut(pts, wide) {
    const p = pts.map((q) => [q[0] * s + rng.sym(0.012), q[1] * s + rng.sym(0.012)]);
    ink.poly(p, false); ink.stroke(tone(0.02), wide);
    ink.poly(p.map((q) => [q[0] + 0.022, q[1] - 0.022]), false); ink.stroke(tone(0.82), wide * 0.42);
  }
  const outline = [];
  for (let k = 0; k <= 28; k++) {
    const t = 2 * pi * k / 28;
    const hx = 16 * Math.pow(sin(t), 3);
    const hy = 13 * cos(t) - 5 * cos(2 * t) - 2 * cos(3 * t) - cos(4 * t);
    outline.push([hx * 0.062, hy * 0.062 + 0.1]);
  }
  ink.poly(outline.map((q) => [q[0] * s * 0.99, q[1] * s * 0.99]), true); ink.fill(tone(0.24), 0.92);
  cut(outline, 1.5);
  const lx = -0.48, ly = 0.16;
  cut([[lx, ly + 0.25], [lx, ly - 0.25]], 1.2);
  cut([[lx - 0.09, ly + 0.25], [lx + 0.09, ly + 0.25]], 0.9);
  cut([[lx - 0.09, ly - 0.25], [lx + 0.09, ly - 0.25]], 0.9);
  cut([[0, ly + 0.14], [0, ly - 0.14]], 1);
  cut([[-0.14, ly], [0.14, ly]], 1);
  const c = [];
  for (let k = 0; k <= 9; k++) {
    const t = (45 + 270 * k / 9) * rad;
    c.push([0.48 + 0.2 * cos(t), ly + 0.26 * sin(t)]);
  }
  cut(c, 1.2);
};

// A beard of Spanish moss hanging from x, y.
M.beard = function (rng, x, y, L, w) {
  const locks = [];
  for (let k = rng.int(2, 4); k >= 1; k--) locks.push([x + rng.sym(w * 0.9), L * rng.range(0.5, 1)]);
  const n = floor(12 + L * 9);
  for (let i = 1; i <= n; i++) {
    const lk = locks[rng.int(1, locks.length) - 1];
    const x0 = x + rng.sym(w);
    const l = lk[1] * rng.range(0.55, 1);
    const tx = lk[0] + rng.sym(0.05);
    const sw = rng.sym(0.14);
    streak3(x0, y + rng.sym(0.06), lerp(x0, tx, 0.45) + sw, y - l * 0.35, lerp(x0, tx, 0.8) - sw, y - l * 0.7, tx + sw * 0.5, y - l,
      0.03, 0.006, tone(rng.range(0.45, 0.82)), rng.range(0.6, 0.95));
  }
};

// a root running out from the flare, sinking into the ground
function O_root(rng, x, y, sd, L, w, y0_, peel) {
  const g_ = y0_ !== undefined ? y0_ : y;
  const spine = [[x, y + w * 0.5], [x + sd * L * 0.35, lerp(y, g_, 0.5) + w * 0.12], [x + sd * L * 0.7, g_ + w * 0.02], [x + sd * L, g_ - 0.4]];
  M.limb(rng, spine, (v) => w * (1 - 0.7 * v), { rough: 0.08, plate: 0.11, stretch: 3, moss: 0.3, peel });
}

// ---------------------------------------------------------------- one huge oak
// Layers: 1 back, 2 limbs, 3 mid, 4 life, 5 front, 6 ground.
M.tree = function (rng, o) {
  const W = o.w, H = o.h;
  const layout = rng.fork();
  let groundy = o.ground !== undefined ? o.ground : 1.0;
  const season = o.season || "summer";
  const S = M.SEASONS[season] || M.SEASONS.summer;
  const leafless = S.bare || o.bare;
  const blue = o.ink === "blue";
  if (S.bark && !blue) ink.set_ink(S.bark[0] / 255, S.bark[1] / 255, S.bark[2] / 255);
  const bark_ramp = ink.get_ramp();
  function ramp_of(c) {
    ink.use_ramp(ink.get_ramp());
    ink.set_ink(c[0] / 255, c[1] / 255, c[2] / 255);
    const r = ink.get_ramp();
    ink.use_ramp(bark_ramp);
    return r;
  }
  const hues = [];
  if (!blue || season === "autumn") for (const c of S.leaves || []) hues.push(ramp_of(c));
  const pick_hue = (r) => hues[r.int(1, hues.length) - 1];
  const keeps = o.keepouts || [];
  let trunkw_ = o.trunkw || W * 0.2;
  let basex = W * (0.46 + layout.sym(0.05));
  const filling = keeps.length > 0;
  if (filling) {
    const noise = [];
    for (let k = 1; k <= 25; k++) noise.push(layout.range(0, 1.2));
    const best_at = (g) => {
      const avail = H - g;
      let top_x, top_w, top_h, top_s;
      for (let k = 1; k <= 25; k++) {
        const x = W * (0.08 + 0.84 * (k - 1) / 24);
        for (const zone of [0.3, 0.5]) {
          let lo = 0, hi = W;
          for (const q of keeps) {
            if (q[3] > g && q[1] < g + avail * zone) {
              if (q[2] <= x) lo = max(lo, q[2]);
              else if (q[0] >= x) hi = min(hi, q[0]);
            }
          }
          const gap = hi - lo;
          const tw = o.trunkw || min(W * 0.2, gap * 0.42, avail * 0.25);
          let h = avail;
          for (const q of keeps) {
            if (q[3] > g && x + tw * 0.75 > q[0] && x - tw * 0.75 < q[2]) h = min(h, q[1] - g);
          }
          if (x - lo > tw * 0.6 && hi - x > tw * 0.6) {
            const sc = h + tw * 3.5 - abs(x - W * 0.46) * 0.25 + noise[k - 1] - (tw < W * 0.1 ? 4 : 0);
            if (h > 2 && (top_s === undefined || sc > top_s)) { top_x = x; top_w = tw; top_h = h; top_s = sc; }
          }
        }
      }
      return [top_x, top_w, top_h];
    };
    let [x0, w0, h0] = best_at(groundy);
    let lowest;
    for (const q of keeps) {
      if (q[2] - q[0] > W * 0.5 && q[1] < H * 0.45 && (lowest === undefined || q[3] > lowest)) lowest = q[3];
    }
    if (lowest !== undefined && (x0 === undefined || w0 < W * 0.1 || h0 < (H - groundy) * 0.3)) {
      const g1 = lowest + 0.9;
      const [x1, w1, h1] = best_at(g1);
      if (x1 !== undefined && h1 > H * 0.3 && (w0 === undefined || w1 > w0)) {
        groundy = g1; x0 = x1; w0 = w1; h0 = h1;
      }
    }
    if (x0 !== undefined) { basex = x0; trunkw_ = w0; }
  }
  let nodes = M.skeleton(layout, {
    margin: filling ? 0.45 : trunkw_ * 0.12,
    fill: filling ? { w: W, h: H, ylo: groundy + max(3, (H - groundy) * 0.3), reach: o.reach || max(W, H) * 0.84 } : null,
    envelope: [W * 0.5, H * 0.6, W * 0.6, H * 0.36, W * 0.3],
    base: [basex, groundy], trunk: filling ? (H - groundy) * 0.16 : H * 0.2, N: o.N || 1100, D: 0.6, di: 5, dk: 1.0, minbranch: 7,
    keepouts: o.keepouts, iters: 80, pipe: 1.55, inertia: o.inertia || 1.4, outward: o.outward !== undefined ? o.outward : 0.25,
  });
  const trunkw = trunkw_;
  const rmax = nodes[0].r;
  function W_of(n) {
    let w = trunkw * (n.r / rmax);
    if (filling) {
      if (n.room_ === undefined) {
        let best = 99;
        for (const q of keeps) {
          const dx = max(q[0] - n.x, 0, n.x - q[2]), dy = max(q[1] - n.y, 0, n.y - q[3]);
          best = min(best, sqrt(dx * dx + dy * dy));
        }
        n.room_ = best;
      }
      w = min(w, max(0.1, n.room_ * 1.7));
    }
    if (n.stump) return w * 1.14;
    let up = n;
    for (let k = 0; k <= 3; k++) {
      if (up.stump) return w;
      if (up.kids.length === 0) return w * (0.3 + 0.175 * k);
      up = up.kids[0];
    }
    return w;
  }
  const stumps = [];
  {
    const size = new Map();
    for (let i = nodes.length - 1; i >= 0; i--) {
      const n = nodes[i];
      let c = 1;
      for (const k of n.kids) c += size.get(k);
      size.set(n, c);
    }
    let top_ = nodes[0];
    while (top_.kids.length === 1) top_ = top_.kids[0];
    let cand = [];
    const lo_w = S.snap ? 0.22 : 0.45;
    for (const n of nodes) {
      const w = W_of(n);
      if (n.parent && w > lo_w && w < 1.3 && size.get(n) > (S.snap ? 6 : 18) && size.get(n) < nodes.length * (S.snap ? 0.2 : 0.1)
        && sq(n.x - top_.x) + sq(n.y - top_.y) > 9) cand.push(n);
    }
    for (let i = cand.length; i >= 2; i--) { const j = layout.int(1, i); const t = cand[i - 1]; cand[i - 1] = cand[j - 1]; cand[j - 1] = t; }
    if (!S.snap) {
      const low = [], high = [];
      for (const n of cand) {
        if (n.y < top_.y + 5.5 && abs(n.x - top_.x) > 3) low.push(n); else high.push(n);
      }
      cand = low.concat(high);
    }
    const want = o.stumps !== undefined ? o.stumps : (S.snap ? 16 : layout.int(1, 2));
    for (const n of cand) {
      if (stumps.length >= want) break;
      let ok = !n.gone;
      for (const q of stumps) if (sq(q.x - n.x) + sq(q.y - n.y) < (S.snap ? 4 : 25)) ok = false;
      let up = n.parent;
      while (up && ok) { if (up.stump) ok = false; up = up.parent; }
      if (ok) {
        const w = W_of(n);
        const drop = (k) => { k.gone = true; for (const c of k.kids) drop(c); };
        for (const k of n.kids) drop(k);
        n.kids = [];
        n.stump = true;
        n.stump_w = w;
        stumps.push(n);
        n.stump_i = stumps.length;
      }
    }
    nodes = nodes.filter((n) => !n.gone);
    if (!S.snap) {
      for (const n of stumps) {
        n.shoots = [];
        const w = n.stump_w;
        const count = layout.int(5, 9);
        const dx_ = n.x - n.parent.x;
        const out_ = dx_ >= 0 ? 1 : -1;
        for (let i = 1; i <= count; i++) {
          const sprout = [];
          let prev_ = null;
          const f = (i - 0.5) / count * 2 - 1;
          const x_ = n.x - (n.x - n.parent.x) * layout.range(0.1, 0.9) + f * w * 0.3, y_ = n.y - (n.y - n.parent.y) * 0.5 + w * 0.42;
          const lean = f * 0.1 + layout.sym(0.05) + out_ * 0.02;
          const steps_ = layout.chance(0.35) ? layout.int(2, 4) : layout.int(5, 11);
          const base_w = layout.range(0.1, 0.17);
          const bow_ = layout.sym(1);
          for (let k = 0; k <= steps_; k++) {
            let nearbox = false;
            for (const q of keeps) {
              const px = x_ + k * lean, py = y_ + k * 0.55;
              if (px > q[0] - 0.5 && px < q[2] + 0.5 && py > q[1] - 0.5 && py < q[3] + 0.5) nearbox = true;
            }
            if (nearbox) break;
            const nw = { x: x_ + k * lean + 0.03 * bow_ * sin(k * 0.6) * k, y: y_ + k * 0.55, z: 0, kids: [], sprout: true, parent: prev_ || n, r: base_w * (1 - 0.55 * k / steps_) * rmax / trunkw };
            if (prev_) prev_.kids[0] = nw;
            sprout.push(nw);
            prev_ = nw;
          }
          if (sprout.length >= 3) n.shoots.push(sprout);
        }
      }
    }
  }
  const chs = chains(nodes);
  M.last_stumps = stumps;
  const stats = { nodes: nodes.length, chains: chs.length };
  function holes() {
    const pts = [[-2, groundy - 0.12]];
    const nw = 40;
    const gr = rng.fork();
    for (let i = 0; i <= nw; i++) pts.push([W * i / nw, groundy - 0.12 + gr.sym(0.05)]);
    const sd = o.side !== undefined ? o.side : 2;
    let lo = -sd, hi = W + sd;
    if (o.xlim) { lo = max(lo, o.xlim[0]); hi = min(hi, o.xlim[1]); }
    for (const q of pts) q[0] = max(lo, min(hi, q[0]));
    pts[0][0] = lo;
    pts.push([hi, groundy - 0.12]); pts.push([hi, H + 2]); pts.push([lo, H + 2]);
    ink.poly(pts, true);
    for (const q of o.keepouts || []) {
      const y0 = max(q[1], groundy - 0.05);
      const x0_ = max(q[0], lo + 0.01), x1_ = min(q[2], hi - 0.01);
      if (q[3] > y0 && x1_ > x0_) ink.poly([[x0_, y0], [x0_, q[3]], [x1_, q[3]], [x1_, y0]], true);
    }
  }
  for (const ly of [1, 2, 3, 4, 5]) { ink.layer(ly); holes(); ink.clip(); }
  if (o.xlim) {
    ink.layer(6); ink.poly([[o.xlim[0], -50], [o.xlim[1], -50], [o.xlim[1], H + 50], [o.xlim[0], H + 50]], true); ink.clip();
  }
  const forks = [];
  let perches = [];
  ink.layer(2);
  let cur_chain = null;
  function stretch(sp, ws, isroot) {
    const dist = [0];
    for (let i = 1; i < sp.length; i++) dist[i] = dist[i - 1] + sqrt(sq(sp[i][0] - sp[i - 1][0]) + sq(sp[i][1] - sp[i - 1][1]));
    const total = dist[dist.length - 1];
    if (total < 1e-3) return;
    const width = (v) => {
      const d = v * total;
      let i = 0;
      while (i < sp.length - 2 && dist[i + 1] < d) i++;
      const f = dist[i + 1] > dist[i] ? (d - dist[i]) / (dist[i + 1] - dist[i]) : 0;
      let w = lerp(ws[i], ws[i + 1], f);
      if (isroot) {
        const e = max(0, d - 1.5);
        w = w * (1 + 0.6 * exp(-e / 1.1)) + 0.5 * exp(-e / 0.5);
      }
      return w;
    };
    const wm = width(0.5);
    if (wm >= 0.3) {
      let kn = [], bl = [];
      if (wm > 0.8 && layout.chance(0.7)) kn.push([layout.range(-0.5, 0.45), layout.range(0.2, 0.8), layout.range(0.55, 0.95)]);
      if (isroot) { bl.push([-0.42 + layout.sym(0.15), 0.42, 2.6]); kn = [[0.42, 0.66, 1.05]]; }
      if (wm > 1.3 && !isroot && layout.chance(0.5)) bl.push([layout.range(-0.5, 0.5), layout.range(0.3, 0.7), 1.7]);
      if (cur_chain) {
        const near_fork = (v) => {
          const d = v * total;
          let i = 0;
          while (i < sp.length - 2 && dist[i + 1] < d) i++;
          for (const sd of cur_chain.side) {
            const q = sd[0];
            if (sq(q.x - sp[i][0]) + sq(q.y - sp[i][1]) < sq(wm * 1.3 + 0.8)) return true;
          }
          return false;
        };
        kn = kn.filter((q) => !near_fork(q[1]));
        const tip_ = cur_chain.list && cur_chain.list[cur_chain.list.length - 1];
        if (tip_ && tip_.stump) {
          const e_ = sp[sp.length - 1];
          if (sq(e_[0] - tip_.x) + sq(e_[1] - tip_.y) < 0.01) { kn = []; bl = []; }
        }
      }
      M.limb(rng.fork(), sp, width, { knots: kn, burls: bl, moss: wm > 1.1 ? 0.5 : 0.08, rough: 0.05,
        plate: max(0.1, min(0.21, wm * 0.14)), stretch: wm > 1 ? 4.6 : 4.2, detail: wm > 1.8 ? 0.16 : 9, flat: wm < 0.7, torn: !isroot, peel: S.peel });
      if (wm > 0.42 && wm < 1.7) {
        for (let i = 0; i < sp.length - 1; i++) {
          const dx = sp[i + 1][0] - sp[i][0], dy = sp[i + 1][1] - sp[i][1];
          if (abs(dx) > 1e-6 && abs(dy / dx) < 0.62) {
            perches.push({ x: (sp[i][0] + sp[i + 1][0]) / 2, y: (sp[i][1] + sp[i + 1][1]) / 2, w: lerp(ws[i], ws[i + 1], 0.5), a: Math.atan(dy / dx) / rad });
          }
        }
      }
    } else if (wm >= 0.07) {
      const { P: P_, outline } = tube(rng.fork(), sp, width, 0.03);
      ink.smooth(outline, true, 0.8); ink.fill(tone(0.16));
      const a_ = P_(1, 0.5)[0], b_ = P_(-1, 0.5)[0];
      const side = (a_ < b_) ? 0.45 : -0.45;
      const lit = [];
      for (let j = 0; j <= 8; j++) lit.push(P_(side, j / 8));
      ink.smooth(lit, false); ink.stroke(tone(0.28), max(0.2, wm * 0.2 * ink.unit() * ink.CM), 0.7);
    } else {
      ink.smooth(sp, false); ink.stroke(tone(0.12), max(0.3, wm * ink.CM * 0.8));
    }
  }
  function snow_on(sp, ws) {
    const pts = ink.catmull(sp, 6);
    const n = pts.length;
    const flush_ = (run) => {
      if (run.length < 5) return;
      const top = [], under = [];
      run.forEach((q, i) => {
        const f = Math.pow(max(0, sin(pi * i / (run.length - 1))), 0.7);
        top.push([q.x + q.nx * (q.w * 0.5 + q.t * f), q.y + q.ny * (q.w * 0.5 + q.t * f)]);
        under.push([q.x + q.nx * (q.w * 0.5 - 0.015), q.y + q.ny * (q.w * 0.5 - 0.015)]);
      });
      const out = top.slice();
      for (let i = under.length - 1; i >= 0; i--) out.push(under[i]);
      ink.poly(out, true); ink.fill(white);
      if (run[0].w > 0.2) { ink.smooth(top, false); ink.stroke(tone(0.78), 0.2); }
    };
    let run = [];
    for (let i = 1; i <= n; i++) {
      const p_ = pts[max(1, i - 1) - 1], q_ = pts[min(n, i + 1) - 1];
      const tx = q_[0] - p_[0], ty = q_[1] - p_[1];
      const L = sqrt(tx * tx + ty * ty) + 1e-9;
      let nx = -ty / L, ny = tx / L;
      if (ny < 0) { nx = -nx; ny = -ny; }
      const fr = (i - 1) / max(1, n - 1) * (sp.length - 1) + 1;
      const k = min(ws.length - 1, floor(fr));
      const w = lerp(ws[k - 1], ws[k], fr - k);
      const slope = abs(ty) / (abs(tx) + 1e-6);
      if (w > 0.1 && slope < 0.9) {
        run.push({ x: pts[i - 1][0], y: pts[i - 1][1], nx, ny, w, t: min(0.26, 0.04 + w * 0.34) * (1.15 - slope * 0.75) });
      } else { flush_(run); run = []; }
    }
    flush_(run);
  }
  // children first: a limb comes out from behind its parent
  for (let ci = chs.length - 1; ci >= 0; ci--) {
    const ch = chs[ci];
    const list = ch.list;
    let sp = [], ws = [];
    cur_chain = ch;
    if (ch.parent_prev) {
      const pp = ch.parent_prev;
      const back = pp.parent || pp;
      const wp = W_of(pp);
      const w1 = W_of(list[0]);
      sp.push([lerp(pp.x, back.x, 0.45), lerp(pp.y, back.y, 0.45)]); ws.push(min(wp * 0.8, w1 * 2.1));
      sp.push([pp.x, pp.y]); ws.push(min(wp * 0.82, w1 * 1.55));
      if (w1 < 0.3) { ws[0] = w1 * 0.4; ws[1] = w1 * 1.2; }
      if (w1 > 0.45) forks.push({ x: pp.x, y: pp.y, w: w1, dx: list[0].x - pp.x, dy: list[0].y - pp.y });
    }
    for (let i = 1; i <= list.length; i++) {
      if (i % 2 === 1 || i === list.length) {
        const n = list[i - 1];
        sp.push([n.x, n.y]);
        ws.push(W_of(n));
      }
    }
    for (let it = 1; it <= 4; it++) {
      const s2 = [];
      for (let i = 1; i < sp.length - 1; i++) {
        const mx_ = (sp[i - 1][0] + sp[i + 1][0]) / 2, my_ = (sp[i - 1][1] + sp[i + 1][1]) / 2;
        const dev = sqrt(sq(sp[i][0] - mx_) + sq(sp[i][1] - my_));
        const chord = sqrt(sq(sp[i + 1][0] - sp[i - 1][0]) + sq(sp[i + 1][1] - sp[i - 1][1])) * 0.5 + 1e-6;
        const radius = (chord * chord + dev * dev) / (2 * dev + 1e-6);
        if (radius < ws[i] * 1.1) s2[i] = [lerp(sp[i][0], mx_, 0.6), lerp(sp[i][1], my_, 0.6)];
      }
      for (let i = 1; i < sp.length - 1; i++) if (s2[i]) sp[i] = s2[i];
    }
    for (let it = 1; it <= 3; it++) {
      const w2 = [];
      for (let i = 1; i < ws.length - 1; i++) w2[i] = (ws[i - 1] + 2 * ws[i] + ws[i + 1]) / 4;
      for (let i = 1; i < ws.length - 1; i++) ws[i] = w2[i];
    }
    if (ci === 0 && sp.length >= 2) {
      sp.unshift([sp[0][0] - (sp[1][0] - sp[0][0]) * 0.5, sp[0][1] - 1.5]);
      ws.unshift(ws[0]);
    }
    if (sp.length >= 3) {
      // Lua indices a, b (1-based) kept as such
      let a = 1, first = true;
      const N = sp.length;
      while (a < N) {
        let b = a + 2;
        while (b < N && ws[b - 1] > ws[a - 1] * 0.62) b++;
        b = min(b, N);
        if (N - b < 2) b = N;
        const b2 = min(N, b + 2);
        const ss = sp.slice(a - 1, b2), ww = ws.slice(a - 1, b2);
        if (ss.length >= 3) stretch(ss, ww, ci === 0 && first);
        else if (ss.length === 2) { ink.smooth(ss, false); ink.stroke(tone(0.12), max(0.3, ww[0] * ink.CM * 0.8)); }
        first = false;
        a = b;
      }
      if (S.snow) snow_on(sp, ws);
    }
  }
  // the ends of the cut limbs
  for (const n of stumps) {
    const up = n.parent.parent || n.parent;
    const ang = Math.atan2(n.y - up.y, n.x - up.x) / rad - 90;
    const w = S.snap ? n.stump_w : W_of(n);
    for (const sprout of n.shoots || []) {
      stretch(sprout.map((q) => [q.x, q.y]), sprout.map((q) => W_of(q)), false);
    }
    M.stump_end(rng.fork(), n.x, n.y, ang, w, S.snap);
  }
  if (S.twigs) {
    const twig = (rg, x, y, a, L, w, depth) => {
      const x1 = x + L * cos(a), y1 = y + L * sin(a);
      const bend = rg.sym(L * 0.18);
      streak3(x, y, x + L * 0.33 * cos(a) - bend * sin(a), y + L * 0.33 * sin(a) + bend * cos(a), x + L * 0.66 * cos(a) + bend * sin(a), y + L * 0.66 * sin(a) - bend * cos(a), x1, y1, w, w * 0.45, tone(0.14));
      if (depth > 0) {
        twig(rg, x1, y1, a + rg.range(0.25, 0.6), L * rg.range(0.55, 0.8), w * 0.6, depth - 1);
        if (rg.chance(S.twigs)) twig(rg, x1, y1, a - rg.range(0.25, 0.6), L * rg.range(0.55, 0.8), w * 0.6, depth - 1);
      }
    };
    const rg = rng.fork();
    for (const n of nodes) {
      if (n.parent && !n.stump && !n.sprout) {
        const w = W_of(n);
        const tip = n.kids.length === 0;
        if (tip || (w < trunkw * 0.08 && rg.chance(0.5 * S.twigs))) {
          const a = Math.atan2(n.y - n.parent.y, n.x - n.parent.x) + (tip ? rg.sym(0.2) : (rg.chance(0.5) ? 0.7 : -0.7));
          twig(rg, n.x, n.y, a, rg.range(0.35, 0.8), max(0.025, min(0.05, w * 0.6)), tip ? 3 : 2);
          if (tip) twig(rg, n.x, n.y, a + rg.sym(0.9), rg.range(0.3, 0.6), 0.03, 2);
        }
      }
    }
  }
  // what lives in it
  ink.layer(4);
  const windows = [];
  const life = rng.fork();
  const window = (x, y, r) => windows.push([x, y, r]);
  const far_from = (x, y, d, list) => { for (const q of list) if (sq(q.x - x) + sq(q.y - y) < d * d) return false; return true; };
  const taken = [];
  for (const n of stumps) {
    if (n.shoots) { window(n.x, n.y + 1.5, 2.2); window(n.x, n.y, n.stump_w + 1); }
    else window(n.x, n.y, n.stump_w + 0.5);
  }
  let swing = null;
  if (o.swing !== false) {
    const seat_y = groundy + 1.5;
    let best = null;
    for (const p_ of perches) {
      const dx = abs(p_.x - nodes[0].x);
      const h = p_.y - seat_y;
      if (dx > trunkw * 0.5 + 1.8 && p_.x > 2 && p_.x < W - 2 && h > 4 && abs(p_.a) < 16) {
        let clear = true;
        for (const q of o.keepouts || []) {
          if (p_.x + 1.5 > q[0] && p_.x - 1.5 < q[2] && p_.y + 0.5 > q[1] && seat_y - 0.8 < q[3]) clear = false;
        }
        if (clear) {
          for (const n of nodes) {
            if (abs(n.x - p_.x) < 1.3 && n.y < p_.y - p_.w * 0.5 - 0.1 && n.y > seat_y - 0.5 && W_of(n) > 0.04) { clear = false; break; }
          }
        }
        if (clear && (!best || h < best.y - seat_y)) best = p_;
      }
    }
    if (best) {
      swing = best;
      window(best.x, best.y, 1.5);
      taken.push(best);
      perches = perches.filter((p) => sq(p.x - best.x) + sq(p.y - best.y) >= 9);
      stats.swing = true;
      const a_ = best.a * rad;
      const old = ink.layer(4);
      const away = best.x > nodes[0].x ? 1 : -1;
      M.swing(life.fork(), best.x, best.y, best.w, seat_y, a_, (S.sway || 0) * away, S.snow);
      ink.layer(old);
    }
  }
  const crown_y = (o.groundy !== undefined ? o.groundy : groundy) + H * 0.28;
  for (let i = perches.length; i >= 2; i--) { const j = layout.int(1, i); const t = perches[i - 1]; perches[i - 1] = perches[j - 1]; perches[j - 1] = t; }
  // (no cats here: they come from a theme of their own)
  let nnest = o.nests !== undefined ? o.nests : 2;
  for (let i = forks.length; i >= 2; i--) { const j = layout.int(1, i); const t = forks[i - 1]; forks[i - 1] = forks[j - 1]; forks[j - 1] = t; }
  for (const fk of forks) {
    if (nnest <= 0) break;
    let inbox = false;
    for (const q of o.keepouts || []) {
      if (fk.x + 1 > q[0] && fk.x - 1 < q[2] && fk.y + 1.6 > q[1] && fk.y - 0.5 < q[3]) inbox = true;
    }
    if (!inbox && fk.y > crown_y && fk.x > 1.5 && fk.x < W - 1.5 && fk.y < H - 2.5 && far_from(fk.x, fk.y, 4.5, taken)) {
      taken.push(fk);
      nnest--;
      const ns = life.range(1.25, 1.6);
      ink.push(); ink.translate(fk.x, fk.y + fk.w * 0.25); M.nest(life.fork(), ns, { chick: nnest % 2 === 0 }); ink.pop();
      window(fk.x, fk.y + 0.7, 1.25);
    }
  }
  stats.life = taken.length;
  // the foliage: masses around the tips, gathered on a coarse grid, by depth
  const tips = [];
  const cell = o.cell || 2;
  const seen = new Map();
  const open = o.crown === "open";
  for (const n of nodes) {
    if (!n.stump && !n.sprout && (n.kids.length === 0 || W_of(n) < trunkw * (open ? 0.05 : 0.11))) {
      const k = floor(n.x / cell) * 1000 + floor(n.y / cell);
      let b = seen.get(k);
      if (!b) { b = { x: 0, y: 0, z: 0, n: 0 }; seen.set(k, b); tips.push(b); }
      b.x += n.x; b.y += n.y; b.z += n.z; b.n += 1;
    }
  }
  for (const b of tips) { b.x /= b.n; b.y /= b.n; b.z /= b.n; }
  tips.sort((a, b) => (a.y !== b.y ? b.y - a.y : a.x - b.x));
  const placed = { back: 0, mid: 0, front: 0 };
  function blocked(x, y, R, depth) {
    for (const q of o.keepouts || []) {
      if (x + R > q[0] && x - R < q[2] && y + R > q[1] && y - R < q[3]) return true;
    }
    if (depth !== "back") {
      for (const q of windows) if (sq(q[0] - x) + sq(q[1] - y) < sq(q[2] + R * 0.45)) return true;
    }
    return false;
  }
  let forky = nodes[0].y;
  {
    let n = nodes[0];
    while (n && n.kids.length === 1) n = n.kids[0];
    if (n) forky = n.y;
  }
  const tx0 = nodes[0].x;
  function clear_of(cx, cy) {
    if (!o.keepouts || o.keepouts.length === 0) return undefined;
    return (lx, ly) => {
      const px = cx + lx, py = cy + ly;
      let best = 99;
      for (const q of o.keepouts) {
        const dx = max(q[0] - px, 0, px - q[2]), dy = max(q[1] - py, 0, py - q[3]);
        best = min(best, sqrt(dx * dx + dy * dy));
      }
      return best;
    };
  }
  const bough = [];
  if (open) for (const n of nodes) if (W_of(n) > trunkw * 0.15) bough.push([n.x, n.y, W_of(n)]);
  const on_bough = (x, y, R) => { for (const q of bough) if (sq(q[0] - x) + sq(q[1] - y) < sq(q[2] + R * 0.6)) return true; return false; };
  const leafL = (o.leaf || 0.42) * or1(S.leaf);
  function clump_at(layer, depth, x, y, R, n) {
    if (leafless) return undefined;
    R = R * or1(S.size); n = n * or1(S.fill);
    if (open && depth !== "back" && on_bough(x, y, R)) return undefined;
    if (depth !== "back" && y - R * 0.7 < forky && abs(x - tx0) < trunkw * 0.7 + R) return undefined;
    if (blocked(x, y, R * 1.1, depth)) {
      R = R * 0.62;
      if (blocked(x, y, R * 1.1, depth)) return undefined;
    }
    const old = ink.layer(layer);
    if (hues.length > 0) ink.use_ramp(pick_hue(layout));
    ink.push(); ink.translate(x, y); M.clump(rng.fork(), R, depth, { n, leaf: leafL, clear: clear_of(x, y) }); ink.pop();
    ink.use_ramp(bark_ramp);
    ink.layer(old);
    placed[depth]++;
    return true;
  }
  for (const b of tips) {
    clump_at(1, "back", b.x + layout.sym(1.2), b.y + layout.range(0.3, 1.6), layout.range(1.5, 2.2), 0.3);
    b.shown = clump_at(3, "mid", b.x + layout.sym(0.7), b.y + layout.sym(0.5), layout.range(1.2, 1.75), 0.42);
    if (layout.chance(open ? 0.55 : 0.78)) {
      b.shown = clump_at(5, "front", b.x + layout.sym(0.6), b.y + layout.range(0, 0.7), layout.range(1, 1.5), 0.8) || b.shown;
    }
  }
  {
    const done_ = [];
    for (const n of nodes) {
      if (n.kids.length === 0 && n.y > forky) {
        let near = false;
        for (const b of tips) if (sq(b.x - n.x) + sq(b.y - n.y) < 0.6 && (b.shown || !open)) { near = true; break; }
        for (const q of done_) if (sq(q[0] - n.x) + sq(q[1] - n.y) < 0.8) { near = true; break; }
        let clear = !blocked(n.x, n.y, open ? 0.72 : 0.45);
        for (const q of windows) if (sq(q[0] - n.x) + sq(q[1] - n.y) < sq(q[2] * 0.75)) clear = false;
        if (clear && !near && !leafless && !n.stump) {
          done_.push([n.x, n.y]);
          const old = ink.layer(5);
          if (hues.length > 0) ink.use_ramp(pick_hue(layout));
          ink.push(); ink.translate(n.x, n.y); M.clump(rng.fork(), open ? 0.8 : 0.5, "front", { n: 0.8, leaf: leafL, clear: clear_of(n.x, n.y) }); ink.pop();
          ink.use_ramp(bark_ramp);
          ink.layer(old);
        }
      }
    }
    stats.endtufts = done_.length;
  }
  stats.clumps = placed;
  if (!leafless) {
    for (const n of stumps) {
      for (const sprout of n.shoots || []) {
        const start = max(2, floor(sprout.length * 0.45));
        for (let i = start; i <= sprout.length; i += 2) {
          const q = sprout[i - 1];
          if (!blocked(q.x, q.y, 0.5, "back")) {
            const old = ink.layer(5);
            if (hues.length > 0) ink.use_ramp(pick_hue(layout));
            ink.push(); ink.translate(q.x, q.y); M.clump(rng.fork(), 0.3, "front", { n: 0.45, leaf: (o.leaf || 0.42) * 0.8 * or1(S.leaf), clear: clear_of(q.x, q.y) }); ink.pop();
            ink.use_ramp(bark_ramp);
            ink.layer(old);
          }
        }
      }
    }
  }
  if (o.heart !== false) {
    const hy = layout.range(groundy + 3.2, groundy + 3.2 + max(0.1, trunkw * 0.9));
    let hx;
    for (const n of nodes) if (n.y >= hy) { hx = n.x; break; }
    if (hx !== undefined) {
      hx = hx + layout.range(-0.12, 0.12) * trunkw;
      if (!blocked(hx, hy, 1.4)) {
        const old = ink.layer(2);
        ink.push(); ink.translate(hx, hy); ink.rotate(layout.sym(11)); M.heart(layout.fork(), layout.range(0.72, 0.9) * trunkw / 4.3); ink.pop();
        ink.layer(old);
        stats.heart = true;
      }
    }
  }
  if (o.spanishmoss) {
    const gm = ramp_of(blue ? [0x24, 0x56, 0xC4] : [0x6F, 0x7E, 0x70]);
    const rg = rng.fork();
    const old = ink.layer(5);
    ink.use_ramp(gm);
    let beards = 0;
    for (const n of nodes) {
      const w = W_of(n);
      if (n.parent && w > 0.05 && w < 1.4 && n.y > groundy + 5 && rg.chance(leafless ? 0.4 : 0.15)) {
        const x_ = n.x, y_ = n.y - w * 0.3;
        const L = rg.range(0.9, 2.8);
        if (!blocked(x_, y_ - L * 0.5, L * 0.55)) {
          beards++;
          M.beard(rg, x_, y_, L, max(0.25, min(0.75, w * 0.8)));
        }
      }
    }
    ink.use_ramp(bark_ramp);
    ink.layer(old);
    stats.beards = beards;
  }
  const trunk_list = chs[0].list;
  function trunk_at(y_) {
    for (const n of trunk_list) {
      if (n.y >= y_) {
        const flare = y_ < groundy + 3 ? (groundy + 3 - y_) * 0.8 : 0;
        return [n.x, W_of(n) * 0.5 + 0.35 + flare];
      }
    }
    const n = trunk_list[trunk_list.length - 1];
    return [n.x, W_of(n) * 0.5 + 0.35];
  }
  const on_trunk = (x_, y_) => { const [c_, h_] = trunk_at(y_); return abs(x_ - c_) < h_; };
  if (S.fall) {
    const rg = rng.fork();
    const old = ink.layer(5);
    for (let k = floor(W * S.fall); k >= 1; k--) {
      const x_ = rg.range(0.5, W - 0.5), y_ = rg.range(groundy + 0.6, H * 0.55);
      if (!blocked(x_, y_, 0.4) && !on_trunk(x_, y_)) {
        ink.use_ramp(pick_hue(rg));
        ink.push(); ink.translate(x_, y_); ink.rotate(rg.range(0, 360)); M.leaf(rg, 0.34, { tone: rg.range(0.3, 0.6) }); ink.pop();
        ink.use_ramp(bark_ramp);
      }
    }
    ink.layer(old);
  }
  const extras = o.extras !== false;
  const xr = rng.fork();
  function open_air(x_, y_, r) {
    if (blocked(x_, y_, r, "back")) return false;
    if (swing && abs(x_ - swing.x - (S.sway || 0) * 0.5 * (swing.x > nodes[0].x ? 1 : -1)) < 1.3 + (S.sway || 0) * 0.5 + r) return false;
    for (const n of nodes) {
      const d = W_of(n) * 0.5 + r;
      if (sq(n.x - x_) + sq(n.y - y_) < d * d) return false;
    }
    if (!leafless) for (const b of tips) if (sq(b.x - x_) + sq(b.y - y_) < sq(2.4 + r)) return false;
    return true;
  }
  if (extras && S.wind) {
    const dir = xr.chance(0.5) ? 1 : -1;
    const old = ink.layer(5);
    for (let g_ = 1; g_ <= 3; g_++) {
      const gy = groundy + xr.range(1.5, H * 0.32);
      let L = xr.range(5, 9);
      let gx = dir > 0 ? xr.range(0.5, W * 0.4) : xr.range(W * 0.6, W - 0.5);
      const [tc, th] = trunk_at(gy);
      let x0_, x1_;
      if (tc > W / 2) { x0_ = 0.4; x1_ = tc - th - 0.6; } else { x0_ = tc + th + 0.6; x1_ = W - 0.4; }
      L = min(L, (x1_ - x0_) / 1.12);
      gx = dir > 0 ? x0_ : x1_;
      if (L > 3 && !blocked(gx + dir * L * 0.5, gy, L * 0.55)) {
        M.gust(gx, gy, L, dir);
        for (let k = xr.int(6, 11); k >= 1; k--) {
          const t = xr.u();
          const lx = gx + dir * L * t, ly = gy + 0.25 * sin(t * pi * 1.3) + xr.sym(0.35);
          if (!on_trunk(lx, ly)) {
            ink.use_ramp(pick_hue(xr));
            ink.push(); ink.translate(lx, ly); ink.rotate(-90 * dir + xr.sym(45)); M.leaf(xr, 0.32, { tone: xr.range(0.3, 0.6) }); ink.pop();
            ink.use_ramp(bark_ramp);
          }
        }
      }
    }
    ink.layer(old);
  }
  if (extras && S.bats) {
    const old = ink.layer(5);
    const cx = xr.range(W * 0.2, W * 0.8), cy = xr.range(H * 0.3, H * 0.6);
    const flock = [];
    for (let b = 1; b <= S.bats; b++) {
      for (let t = 1; t <= 40; t++) {
        const x_ = cx + xr.sym(W * 0.5), y_ = cy + xr.sym(H * 0.32);
        let ok = x_ > 0.6 && x_ < W - 0.6 && y_ < H - 0.6 && y_ > groundy + 3 && open_air(x_, y_, 0.55);
        for (const q of flock) if (sq(q[0] - x_) + sq(q[1] - y_) < 1.2) ok = false;
        if (ok) {
          flock.push([x_, y_]);
          ink.push(); ink.translate(x_, y_); ink.rotate(xr.sym(22)); M.bat(xr, xr.range(0.75, 1.15), xr.sym(1)); ink.pop();
          break;
        }
      }
    }
    ink.layer(old);
  }
  if (extras && S.birds) {
    const spots = [];
    for (const n of nodes) {
      const w = W_of(n);
      if (n.parent && !n.stump && !n.sprout && w > 0.14 && w < 1 && n.y > groundy + 5 && n.x > 1 && n.x < W - 1) {
        const slope = abs(n.y - n.parent.y) / (abs(n.x - n.parent.x) + 1e-6);
        if (slope < 0.45 && !blocked(n.x, n.y + 0.5, 0.6, "back")) spots.push([n.x, n.y + w * 0.48]);
      }
    }
    for (let i = spots.length; i >= 2; i--) { const j = xr.int(1, i); const t = spots[i - 1]; spots[i - 1] = spots[j - 1]; spots[j - 1] = t; }
    const got = [];
    const old = ink.layer(4);
    for (const q of spots) {
      if (got.length >= S.nbirds) break;
      let ok = true;
      for (const g_ of got) if (sq(g_[0] - q[0]) + sq(g_[1] - q[1]) < 16) ok = false;
      if (ok) {
        got.push(q);
        ink.push(); ink.translate(q[0], q[1]); M.perched(xr, S.birds === "crow" ? xr.range(1, 1.25) : xr.range(0.9, 1.1), xr.chance(0.5) ? 1 : -1, S.birds); ink.pop();
      }
    }
    ink.layer(old);
    stats.birds = got.length;
  }
  if (extras && S.icicles) {
    const old = ink.layer(4);
    for (const n of nodes) {
      const w = W_of(n);
      if (n.parent && !n.sprout && w > 0.16 && n.y > groundy + 3 && xr.chance(0.32)) {
        const slope = abs(n.y - n.parent.y) / (abs(n.x - n.parent.x) + 1e-6);
        if (slope < 0.5) {
          const yy = n.y - w * 0.47;
          let air_below = !blocked(n.x, yy - 0.3, 0.45, "back");
          for (const m of nodes) {
            if (m !== n && abs(m.x - n.x) < 0.5 + W_of(m) * 0.5 && m.y < yy + W_of(m) * 0.5 && m.y > yy - 1) { air_below = false; break; }
          }
          if (air_below) M.icicles(xr, n.x - 0.25, n.x + 0.25, yy, min(0.42, 0.18 + w * 0.25));
        }
      }
    }
    ink.layer(old);
  }
  if (extras && (S.butterflies || S.bees)) {
    const old = ink.layer(5);
    const air = () => {
      for (let k = 1; k <= 12; k++) {
        const x_ = xr.range(1, W - 1), y_ = xr.range(groundy + 0.8, groundy + 7);
        if (abs(x_ - nodes[0].x) > trunkw * 0.8 + 0.5 && open_air(x_, y_, 0.5)) return [x_, y_];
      }
      return null;
    };
    for (let k = 1; k <= (S.butterflies || 0); k++) {
      const p = air();
      if (p) {
        const f = xr.fork();
        ink.push(); ink.translate(p[0], p[1]); ink.rotate(xr.sym(35));
        const s = xr.range(0.42, 0.6);
        ink.in_accent(() => flora.butterfly(f, s));
        ink.pop();
      }
    }
    for (let k = 1; k <= (S.bees || 0); k++) {
      const p = air();
      if (p) { ink.push(); ink.translate(p[0], p[1]); ink.rotate(xr.sym(35)); const f = xr.fork(); flora.bee(f, xr.range(0.3, 0.42)); ink.pop(); }
    }
    ink.layer(old);
  }
  if (season === "dead") {
    const rg = rng.fork();
    const old = ink.layer(2);
    for (let k = 1; k <= 5; k++) {
      const fy = rg.range(groundy + 1.5, groundy + 7);
      const sd = rg.chance(0.5) ? 1 : -1;
      let fx;
      for (const n of nodes) if (n.y >= fy) { fx = n.x; break; }
      if (fx !== undefined) {
        const r_ = rg.range(0.28, 0.6);
        const px = fx + sd * trunkw * 0.42, py = fy;
        ink.smooth([[px - r_ * 0.1 * sd, py + r_ * 0.3], [px + sd * r_ * 0.7, py + r_ * 0.26], [px + sd * r_, py], [px + sd * r_ * 0.5, py - r_ * 0.1], [px - r_ * 0.1 * sd, py - r_ * 0.08]], true);
        ink.fill(ink.accent(0.1));
        ink.smooth([[px, py + r_ * 0.08], [px + sd * r_ * 0.6, py + r_ * 0.08], [px + sd * r_ * 0.9, py - r_ * 0.02]], false);
        ink.stroke(ink.accent(-0.3), 0.4, 0.7);
      }
    }
    ink.layer(old);
  }
  // (no eyes in the crown: they come with the cats)
  ink.layer(5);
  const under = tips.slice();
  under.sort((a, b) => (a.y !== b.y ? a.y - b.y : a.x - b.x));
  const nspr = min(o.sprigs !== undefined ? o.sprigs : (leafless ? 0 : 7), under.length);
  for (let i = 1; i <= nspr; i++) {
    const b = under[i * 2 - 2] || under[i - 1];
    if (b && !blocked(b.x, b.y - 1.1, 0.7)) {
      ink.push(); ink.translate(b.x + life.sym(0.4), b.y - 0.35); ink.rotate(life.sym(18)); M.sprig(life.fork(), life.range(0.42, 0.58)); ink.pop();
    }
  }
  // the ground: roots, grass, fallen acorns, mushrooms
  ink.layer(2);
  const bx = nodes[0].x;
  for (const sd of [-1, 1, -1, 1]) {
    const L_ = layout.range(2.4, 4.6), w_ = layout.range(0.5, 0.95);
    const off = layout.range(0.5, trunkw * 0.5);
    O_root(rng.fork(), bx + sd * off, groundy + layout.range(0.05, 0.5), sd, L_, w_, groundy, S.peel);
  }
  for (const ly of [1, 2, 3, 4, 5]) { ink.layer(ly); ink.unclip(); }
  ink.layer(6);
  const ground = rng.fork();
  for (let k = 1; k <= 3; k++) {
    const pool = [];
    for (let a_ = 0; a_ <= 15; a_++) {
      const an = 2 * pi * a_ / 16;
      pool.push([bx + W * (0.2 + 0.09 * k) * cos(an) * (1 + ground.sym(0.05)), groundy - 0.08 + (0.32 - 0.06 * k) * sin(an)]);
    }
    ink.smooth(pool, true); ink.fill(tone(0.62), 0.22, true);
  }
  for (let k = floor(W * 3.4 * or1(S.grass)); k >= 1; k--) {
    let x = ground.range(0, W);
    if (!blocked(x, groundy, 0.5)) {
      for (let j = 1; j <= 3; j++) {
        const h = ground.range(0.14, 0.42), lean = ground.sym(0.16);
        streak3(x, groundy - 0.12, x + lean * 0.2, groundy + h * 0.4, x + lean * 0.6, groundy + h * 0.75, x + lean, groundy + h, 0.05, 0.006, tone(ground.range(0.2, 0.62)));
        x = x + ground.sym(0.13);
      }
    }
  }
  if (S.litter) {
    for (let k = floor(W * S.litter); k >= 1; k--) {
      const x = ground.range(0, W);
      if (!blocked(x, groundy, 0.4)) {
        ink.use_ramp(pick_hue(ground));
        ink.push(); ink.translate(x, groundy - 0.08 + ground.sym(0.1)); ink.rotate(ground.range(60, 120) * (ground.chance(0.5) ? 1 : -1)); M.leaf(ground, 0.3, { tone: ground.range(0.3, 0.62) }); ink.pop();
        ink.use_ramp(bark_ramp);
      }
    }
  }
  if (S.snow) {
    const top = [];
    const nw = 40;
    for (let i = 0; i <= nw; i++) {
      const x = W * i / nw;
      const hump = 0.28 * exp(-sq((x - bx) / (trunkw * 1.3)));
      top.push([x, groundy + 0.12 + hump + ground.sym(0.035) + 0.05 * sin(i * 0.7)]);
    }
    const out = [[-1, groundy - 0.5]].concat(top, [[W + 1, groundy - 0.5]]);
    ink.smooth(out, true); ink.fill(white);
    ink.smooth(top, false); ink.stroke(tone(0.72), 0.45);
    for (let k = floor(W * H * 0.14); k >= 1; k--) {
      const x = ground.range(0, W), y = ground.range(groundy + 0.5, H);
      if (!blocked(x, y, 0.15)) { ink.circle(x, y, ground.range(0.018, 0.034)); ink.fill(tone(0.86)); }
    }
  }
  const props_x = [];
  for (let k = floor(W / 3 * or1(S.props)); k >= 1; k--) {
    const x = ground.range(0.6, W - 0.6);
    if (abs(x - bx) > trunkw * 0.7 && !blocked(x, groundy, 0.5)) {
      props_x.push(x);
      if (ground.chance(0.5)) {
        ink.push(); ink.translate(x, groundy + 0.08); ink.rotate(ground.range(70, 110)); M.acorn(ground, 0.36); ink.pop();
      } else {
        const h = ground.range(0.32, 0.5), r_ = ground.range(0.16, 0.26);
        ink.smooth([[x - r_ * 0.26, groundy], [x - r_ * 0.2, groundy + h], [x + r_ * 0.2, groundy + h], [x + r_ * 0.26, groundy]], true); ink.fill(tone(0.88));
        ink.smooth([[x - r_, groundy + h], [x - r_ * 0.7, groundy + h + r_ * 0.65], [x, groundy + h + r_ * 0.9], [x + r_ * 0.7, groundy + h + r_ * 0.65], [x + r_, groundy + h], [x, groundy + h - r_ * 0.1]], true);
        ink.fill(ink.accent(0.05));
        ink.circle(x - r_ * 0.25, groundy + h + r_ * 0.45, r_ * 0.1); ink.fill(white, 0.9);
        ink.circle(x + r_ * 0.3, groundy + h + r_ * 0.3, r_ * 0.08); ink.fill(white, 0.9);
      }
    }
  }
  if (extras) {
    const held = props_x.map((x) => [x, 0.35]);
    const spot = (r, h) => {
      for (let t = 1; t <= 30; t++) {
        const x = ground.range(r + 0.3, W - r - 0.3);
        let ok = abs(x - bx) > trunkw * 0.75 + r + 0.3 && !blocked(x, groundy + h / 2, max(r, h / 2) + 0.2, "back");
        if (swing && abs(x - swing.x - (S.sway || 0) * (swing.x > bx ? 1 : -1)) < r + 1.8) ok = false;
        for (const q of held) if (abs(q[0] - x) < q[1] + r + 0.25) ok = false;
        if (ok) { held.push([x, r]); return x; }
      }
      return undefined;
    };
    if (S.pumpkins) {
      const orange = ramp_of([0xCC, 0x6E, 0x1C]);
      for (let i = 1, n = ground.int(3, 5); i <= n; i++) {
        const r = ground.range(0.55, 1.05);
        const x = spot(r, r * 2);
        if (x !== undefined) {
          ink.use_ramp(orange);
          ink.push(); ink.translate(x, groundy - 0.1); M.pumpkin(ground, r, i === 1); ink.pop();
          ink.use_ramp(bark_ramp);
        }
      }
    }
    if (S.flowers) {
      for (let k = floor(W * 2.2); k >= 1; k--) {
        const x = ground.range(0, W);
        if (!blocked(x, groundy, 0.5) && abs(x - bx) > trunkw * 0.6) {
          const h = ground.range(0.3, 0.7);
          streak3(x, groundy - 0.1, x, groundy + h * 0.4, x, groundy + h * 0.7, x + ground.sym(0.05), groundy + h, 0.03, 0.012, tone(0.3));
          const c = ground.chance(0.3) ? ink.accent(0.1) : (ground.chance(0.5) ? white : [0.86, 0.72, 0.26]);
          for (let j = 1; j <= 5; j++) {
            const a = 2 * pi * j / 5;
            ink.circle(x + 0.075 * cos(a), groundy + h + 0.075 * sin(a), 0.06); ink.fill(c);
            ink.circle(x + 0.075 * cos(a), groundy + h + 0.075 * sin(a), 0.06); ink.stroke(tone(0.4), 0.15);
          }
          ink.circle(x, groundy + h, 0.04); ink.fill([0.86, 0.6, 0.15]);
        }
      }
    }
    if (S.snow) {
      const pile = (cx, r, h) => {
        const top = [];
        for (let k = 0; k <= 10; k++) {
          const t = k / 10;
          top.push([cx - r + 2 * r * t, groundy + 0.08 + h * Math.pow(max(0, sin(t * pi)), 1.3) * (1 + ground.sym(0.06))]);
        }
        const out = [[cx - r, groundy - 0.1]].concat(top, [[cx + r, groundy - 0.1]]);
        ink.smooth(out, true); ink.fill(white);
        ink.smooth(top, false); ink.stroke(tone(0.68), 0.4);
        ink.smooth([top[3], top[5], top[7]], false); ink.stroke(tone(0.86), 0.9, 0.7);
      };
      pile(bx - trunkw * 0.52, trunkw * 0.42, 0.55);
      pile(bx + trunkw * 0.6, trunkw * 0.5, 0.75);
      for (let k = ground.int(3, 5); k >= 1; k--) {
        const r = ground.range(1, 2.4);
        const x = ground.range(0, W);
        if (!blocked(x, groundy + 0.3, r)) pile(x, r, ground.range(0.25, 0.6));
      }
    }
    if (S.snowman) {
      const h = ground.range(2.8, 3.6);
      const x = spot(h * 0.5, h);
      if (x !== undefined) {
        const berry = blue ? ink.accent(0) : [0.73, 0.1, 0.12];
        ink.push(); ink.translate(x, groundy - 0.02); M.snowman(ground, h, berry); ink.pop();
        stats.snowman = true;
      }
    }
    if (S.holly) {
      const leafy = blue ? bark_ramp : ramp_of([0x1F, 0x5C, 0x3A]);
      const berry = blue ? ink.accent(0) : [0.73, 0.1, 0.12];
      for (let k = ground.int(2, 3); k >= 1; k--) {
        const r = ground.range(0.8, 1.35);
        const x = spot(r, r * 1.2);
        if (x !== undefined) {
          ink.use_ramp(leafy);
          ink.push(); ink.translate(x, groundy); M.holly(ground, r, berry); ink.pop();
          ink.use_ramp(bark_ramp);
          for (let j = 1; j <= 4; j++) {
            const a_ = ground.range(0.5, pi - 0.5);
            const px = x + r * 0.8 * cos(a_), py = groundy + r * 0.84 * sin(a_) + 0.08;
            ink.smooth(ellipse_(px, py, r * ground.range(0.14, 0.24), r * 0.07), true); ink.fill(white);
          }
        }
      }
    }
  }
  if (o.xlim) { ink.layer(6); ink.unclip(); }
  stats.forks = forks.length;
  return { stats, forks, nodes, W_of };
};

// ---------------------------------------------------------------- a forest of them
// Rows of oaks, painted from the back; each tree paints into layers of its own (100 i + n).
// o: w, h (cm); rows; trees; season, ink, crown, spanishmoss; haze; density; keepouts; clip
// [xlo, xhi]; x0; before(i, tree), after(i). The caller flushes (or records) once.
M.forest = function (rng, o) {
  const W = o.w, H = o.h;
  const layout = rng.fork();
  const R = max(1, o.rows || 3);
  const D = max(0.05, min(1, o.density !== undefined && o.density !== null ? o.density : 1));
  const haze = o.haze !== undefined && o.haze !== null ? o.haze : 0.62;
  const front_n = max(1, floor((o.trees || 2) * D + 0.5));
  const x0 = o.x0 || 0;
  const old_pale = ink.get_pale();
  const placed = [];
  let count = 0;
  const layer_ = ink.layer;
  let base_ = 0;
  ink.layer = (n) => layer_(n + base_) - base_;
  const emit = (i) => { if (o.after) o.after(i); };
  try {
    for (let r = 1; r <= R; r++) {
      const d = R === 1 ? 0 : (R - r) / (R - 1);
      const k = lerp(1, 0.34, d);
      const kf = lerp(1, 0.6, d);
      const ground = lerp(0.2, H * 0.3, d);
      const n = max(1, floor(front_n * lerp(1, 2.6, d) + 0.5));
      const slot = W / n;
      ink.set_pale(1 - (1 - old_pale) * (1 - haze * d));
      {
        const g = rng.fork();
        const pts = [[-0.5, ground - 0.15]];
        for (let i = 0; i <= 24; i++) pts.push([W * i / 24, ground + 0.05 + g.sym(0.08)]);
        const right = o.clip ? min(W + 0.5, o.clip[1] - x0) : W + 0.5;
        pts[pts.length - 1][0] = min(pts[pts.length - 1][0], right);
        pts.push([right, ground - 0.15]);
        pts.push([right, -0.5]); pts.push([-0.5, -0.5]);
        for (const q of pts) q[0] = q[0] + x0;
        base_ = (count + 1) * 100 - 50;
        if (o.before) o.before(0);
        ink.layer(1); ink.poly(pts, true); ink.fill(tone(0.94), 0.42); emit(0);
      }
      const xs = [];
      for (let i = 1; i <= n; i++) xs.push(slot * (i - 0.5) + layout.sym(slot * 0.3));
      for (let i = n; i >= 2; i--) { const j = layout.int(1, i); const t = xs[i - 1]; xs[i - 1] = xs[j - 1]; xs[j - 1] = t; }
      for (const cx of xs) {
        const tw = slot * lerp(1.25, 1.45, d) * layout.range(0.85, 1.15);
        const th = (H - ground) * layout.range(0.7, 0.98) * lerp(1, 0.85, d);
        const trng = rng.fork();
        const m = kf / k;
        const lw = tw * m, lh = th * m + 1;
        const keep = (o.keepouts || []).map((q) => [(q[0] - x0 - cx) * m + lw / 2, (q[1] - ground) * m + 1, (q[2] - x0 - cx) * m + lw / 2, (q[3] - ground) * m + 1]);
        ink.set_pale(1 - (1 - old_pale) * (1 - haze * d));
        base_ = (count + 1) * 100;
        const front = d === 0;
        if (o.before) o.before(count + 1, { x: x0 + cx, ground, w: tw, h: th, front });
        ink.push();
        ink.translate(x0 + cx - tw / 2, ground);
        ink.scale(1 / m);
        ink.translate(0, -1);
        const trunkw = lw * layout.range(0.12, 0.17);
        const swing = (front && count === 0 && layout.chance(0.5)) ? undefined : false;
        const heart = (front && layout.chance(0.35)) ? undefined : false;
        M.tree(trng, {
          w: lw, h: lh, ground: 1, keepouts: keep.length > 0 ? keep : undefined, side: lw * 0.6,
          xlim: o.clip ? [(o.clip[0] - x0 - cx) * m + lw / 2, (o.clip[1] - x0 - cx) * m + lw / 2] : undefined,
          season: o.season, ink: o.ink, crown: o.crown, spanishmoss: o.spanishmoss && front,
          trunkw,
          N: floor(lerp(1000, 500, d)),
          cats: 0, eyes: 0,
          swing, heart,
          nests: !front ? 0 : undefined, sprigs: !front ? 0 : undefined,
          stumps: !front ? 0 : undefined, extras: front && o.extras !== false,
        });
        ink.pop();
        count++;
        placed.push({ x: x0 + cx, ground, k: 1 / m, w: tw, h: th });
        emit(count);
      }
    }
  } finally {
    ink.layer = layer_;
  }
  ink.layer(5);
  ink.set_pale(old_pale);
  return { trees: count, placed };
};

module.exports = M;
