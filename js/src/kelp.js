// kelp.js — a port of florilegium-theme-kelp.lua (florilegium; the kelp forest by Ilse Funkhouser, MIT,
// from Felilegium's "Kelp forest", funkhouserw/florilegium):
// a kelp forest on a whole page: far bunches, the floor and its rocks, near bunches steering round the
// text, the understory, fish, otters, jellyfish, crabs, sea stars, urchins, anemones, bubbles.
// Copyright (c) 2026 Ilse Funkhouser; JavaScript port (c) 2026 jfoboss. MIT License: see LICENSE.
// Points are [x, y] arrays, point lists 0-indexed; a Lua function that returns x, y returns [x, y].
// Not byte-identical to the Lua (built-in math); the same picture.
"use strict";
const ink = require("./ink.js");

const { sin, cos, abs, max, min, floor, sqrt } = Math;
const pi = Math.PI;
const rad = pi / 180;
const CM = 72 / 2.54;
const tone = (t) => ink.tone(t);
const white = ink.white;
const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (v, a, b) => max(a, min(b, v));
const fine = () => ink.get_lift() < 0.3;
const nil = (v) => v === undefined || v === null;
function ellipse(cx, cy, rx, ry, n, a0) {
  const out = [];
  if (nil(n)) n = 16;
  for (let k = 0; k <= n - 1; k++) { const a = (a0 || 0) + 2 * pi * k / n; out.push([cx + rx * cos(a), cy + ry * sin(a)]); }
  return out;
}
const fill = (pts, c, op) => { ink.smooth(pts, true); ink.fill(c, op); };
const M = {};

// ---------------------------------------------------------------- kelp
function blade(rng, x, y, ang, L, W, cur, t0) {
  const a = ang * rad;
  const trail = (0.3 + rng.range(0, 0.45)) * cur;
  const ph = rng.range(0, 2 * pi);
  const spine = (v) => {
    const s = v * L;
    const bend = trail * v * v * L;
    const wob = 0.05 * L * sin(v * 6 + ph) * v;
    const lx = bend + wob, ly = s;
    return [x + lx * cos(a) + ly * sin(a), y - lx * sin(a) + ly * cos(a)];
  };
  const hw = (v) => W * Math.pow(sin(pi * Math.pow(min(1, v * 1.04), 0.55)), 0.85) * (1 - 0.3 * v);
  const ruff = (v, side) => W * 0.13 * sin(v * L * 26 + side * 1.9 + ph) * sin(pi * v);
  const out = ink.blade(spine, max(10, floor(L * 12)), hw, hw, fine() ? ruff : undefined);
  ink.smooth(out, true); ink.fill(tone(t0));
  if (fine() && L > 0.35) {
    const sh = rng.chance(0.5) ? 1 : -1;
    const zero = () => 0;
    const half = (v) => hw(v) * 1.3;
    ink.smooth(out, true); ink.clip();
    ink.smooth(ink.blade(spine, 8, sh > 0 ? zero : half, sh > 0 ? half : zero), true); ink.fill(tone(t0 - 0.14), 0.45);
    const lit = (v) => hw(v) * 0.45;
    const off = (v) => hw(v) * 0.08;
    ink.smooth(ink.blade(spine, 8, sh > 0 ? lit : off, sh > 0 ? off : lit), true); ink.fill(white, 0.28);
    const nr = L > 0.7 ? floor(L * 3) : 0;
    for (let k = 1; k <= nr; k++) {
      const v = (k - 0.3 + rng.sym(0.2)) / (nr + 0.5);
      const [cx, cy] = spine(v);
      const [dx, dy] = spine(min(1, v + 0.02));
      let tx = dx - cx, ty = dy - cy;
      const tl = sqrt(tx * tx + ty * ty) + 1e-9;
      tx = tx / tl; ty = ty / tl;
      const w = hw(v);
      ink.smooth([[cx - ty * w + tx * w * 0.5, cy + tx * w + ty * w * 0.5], [cx, cy], [cx + ty * w + tx * w * 0.5, cy - tx * w + ty * w * 0.5]], false);
      ink.stroke(tone(t0 - 0.12), 0.4, 0.4);
    }
    ink.unclip();
  }
  if (fine()) {
    const mid = [];
    for (let k = 1; k <= 5; k++) mid.push(spine(0.1 + 0.18 * (k - 1)));
    ink.smooth(mid, false); ink.stroke(tone(t0 - 0.12), 0.35, 0.5);
  }
  const da = sin(a), db = cos(a);
  const pear = [];
  for (let k = 0; k <= 13; k++) {
    const th = 2 * pi * k / 14;
    const u = (1 - cos(th)) / 2;
    const sw = sin(th) * W * 0.62 * Math.pow(u, 0.7);
    const l = u * W * 1.5;
    pear.push([x + l * da + sw * db, y + l * db - sw * da]);
  }
  fill(pear, tone(t0 - 0.12));
  if (fine()) { ink.circle(x + W * 1.05 * da - W * 0.18 * db, y + W * 1.05 * db + W * 0.18 * da, W * 0.17); ink.fill(white, 0.45); }
}
M.blade = blade;

function holdfast(rng, x, y, w, t0) {
  const apex = y + w * 0.45;
  const n = max(14, floor(w * 22));
  for (let k = 1; k <= n; k++) {
    const u = (k - 0.5) / n;
    const ex = x + (u - 0.5) * w * rng.range(1.0, 1.25);
    const ey = y + rng.range(-0.04, 0.06) - abs(u - 0.5) * w * 0.15;
    const sx = x + (u - 0.5) * w * 0.18;
    const c1x = lerp(sx, ex, 0.25), c1y = lerp(apex, ey, 0.6);
    const pts = [];
    for (let j = 0; j <= 6; j++) {
      const t = j / 6;
      const a = 1 - t, b = t;
      pts.push([a * a * sx + 2 * a * b * c1x + b * b * ex, a * a * apex + 2 * a * b * c1y + b * b * ey]);
    }
    ink.smooth(ink.ribbon(pts, (t) => lerp(0.05, 0.018, t)), true);
    ink.fill(tone(t0 + rng.range(-0.06, 0.06)));
    if (rng.chance(0.55)) {
      const m = pts[4];
      ink.moveto(m[0], m[1]); ink.lineto(m[0] + (u - 0.5) * w * 0.3 + rng.sym(0.06), ey - rng.range(0.0, 0.06));
      ink.stroke(tone(t0), 0.45);
    }
  }
}

// ---------------------------------------------------------------- the floor
function stone(rng, cx, y, w, h, sharp) {
  const n = rng.int(7, 10);
  const pts = [];
  for (let i = 0; i <= n - 1; i++) {
    const a = pi * i / (n - 1);
    const k = 1 + rng.sym(sharp);
    pts.push([cx - w / 2 * cos(a) * k, y + h * Math.pow(sin(a), 0.7) * k]);
  }
  pts.push([cx + w / 2 + w * 0.04, y - h * 0.08]);
  pts.push([cx - w / 2 - w * 0.04, y - h * 0.08]);
  return pts;
}
function rock(rng, x, y, w, kind, t0) {
  const parts = [];
  if (kind === "slab") parts[0] = [x, w, w * rng.range(0.2, 0.28), 0.1];
  else if (kind === "cobbles") {
    const n = rng.int(3, 5);
    for (let i = 1; i <= n; i++) { const s_ = w * rng.range(0.25, 0.42); parts.push([x + rng.sym(w * 0.32), s_, s_ * rng.range(0.55, 0.8), 0.12]); }
  } else if (kind === "ledge") {
    parts[0] = [x, w, w * rng.range(0.32, 0.42), 0.14];
    parts[1] = [x + w * rng.sym(0.18), w * 0.55, w * 0.25, 0.16];
  } else parts[0] = [x, w, w * rng.range(0.45, 0.6), 0.12];
  fill(ellipse(x + w * 0.08, y + 0.02, w * 0.6, w * 0.07, 16), tone(0.62), 0.7);
  let top = y;
  const base = y;
  parts.forEach((p, i0) => {
    const pi_ = i0 + 1;
    const cx = p[0], sw = p[1], sh = p[2];
    const by = base + (pi_ > 1 ? parts[0][2] * 0.55 : 0);
    const out = stone(rng, cx, by, sw, sh, p[3]);
    ink.poly(out, true); ink.fill(tone(t0));
    top = max(top, by + sh);
    if (fine()) {
      const ridge = [cx + sw * rng.range(0.05, 0.25), by + sh * rng.range(0.35, 0.55)];
      const lit = [];
      for (let i = 1; i <= floor(out.length * 0.55); i++) lit.push(out[i - 1]);
      lit.push(ridge);
      lit.push([cx - sw * 0.35, by + sh * 0.2]);
      ink.poly(lit, true); ink.fill(tone(t0 + 0.16), 0.85);
      ink.poly([ridge, out[out.length - 3], [cx + sw * 0.5, by], [cx + sw * 0.1, by]], true); ink.fill(tone(t0 - 0.08), 0.7);
      const nc = rng.int(1, 2);
      for (let i = 1; i <= nc; i++) {
        const ax = ridge[0] + rng.sym(sw * 0.15), ay = ridge[1] + rng.sym(sh * 0.1);
        ink.moveto(ax, ay);
        const l1x = ax + rng.sym(sw * 0.12), l1y = ay - sh * rng.range(0.2, 0.4);
        ink.lineto(l1x, l1y);
        const l2x = ax + rng.sym(sw * 0.2), l2y = ay - sh * rng.range(0.4, 0.6);
        ink.lineto(l2x, l2y);
        ink.stroke(tone(t0 - 0.12), 0.45, 0.8);
      }
      const ncr = rng.int(1, 3);
      for (let i = 1; i <= ncr; i++) {
        const ex = cx + rng.sym(sw * 0.3), ey = by + sh * rng.range(0.55, 0.85), erx = sw * rng.range(0.06, 0.12), ery = sh * rng.range(0.04, 0.08);
        fill(ellipse(ex, ey, erx, ery, 9, rng.sym(0.4)), tone(0.7), 0.8);
      }
      for (let i = 1; i <= floor(sw * 6); i++) {
        const bx = cx + rng.sym(sw * 0.4), by2 = by + rng.range(sh * 0.1, sh * 0.8);
        ink.circle(bx, by2, rng.range(0.012, 0.03));
      }
      ink.fill(tone(t0 + 0.25), 0.8);
    }
  });
  fill([[x - w * 0.62, y - 0.06], [x - w * 0.3, y + 0.07], [x, y + 0.04], [x + w * 0.35, y + 0.08], [x + w * 0.62, y - 0.06]], tone(0.86));
  return top;
}

function sand(rng, W, top) {
  const edge = [[-0.2, -0.2]];
  for (let k = 0; k <= 40; k++) { const x = W * k / 40; edge.push([x, top + 0.12 * sin(x * 1.3 + 1) + 0.06 * sin(x * 3.7)]); }
  edge.push([W + 0.2, -0.2]);
  ink.smooth(edge, true); ink.fill(tone(0.88));
  if (!fine()) return;
  for (let i = 1; i <= floor(W * 1.6); i++) {
    const x = rng.range(0, W), y = rng.range(0.1, top - 0.1);
    const L = rng.range(0.4, 1.1);
    ink.moveto(x, y); ink.curveto(x + L * 0.3, y + 0.06, x + L * 0.7, y + 0.06, x + L, y); ink.stroke(tone(0.7), 0.4, 0.8);
  }
  for (let i = 1; i <= floor(W * 3); i++) {
    const x = rng.range(0, W), y = rng.range(0.05, top - 0.05);
    const rx = rng.range(0.03, 0.08), ry = rng.range(0.02, 0.05), a0 = rng.range(0, pi);
    fill(ellipse(x, y, rx, ry, 8, a0), tone(rng.range(0.5, 0.75)));
  }
}

// ---------------------------------------------------------------- the sea otter (OT)
// a rig of a spine with radius profiles, a head frame, flippers and paws that each pose fills in
// (by marginalia-partner): o.pose "clam", "asleep", "pup", "groom" or "dive", o.age 0..1, o.water
// (a waterline at y = 0). Drawn at the origin, head toward +x, L = nose to tail tip, in cm.
const OT = (function () {
  const O = {};
  function area(p) {
    let s = 0;
    for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length]; s = s + a[0] * b[1] - b[0] * a[1]; }
    return s;
  }
  function ccw(p) {
    if (area(p) >= 0) return p;
    const r = [];
    for (let i = p.length - 1; i >= 0; i--) r.push(p[i]);
    return r;
  }
  function oellipse(cx, cy, rx, ry, n, a0) {
    const out = [];
    if (nil(n)) n = 16;
    const ca = cos(a0 || 0), sa = sin(a0 || 0);
    for (let k = 0; k <= n - 1; k++) {
      const a = 2 * pi * k / n;
      const x = rx * cos(a), y = ry * sin(a);
      out.push([cx + x * ca - y * sa, cy + x * sa + y * ca]);
    }
    return out;
  }
  // a smooth curve through pts, as f(v) -> [x, y] by arclength (its length as f.total)
  function curve(pts) {
    const c = ink.catmull(pts, 10);
    const s = [0];
    for (let i = 1; i < c.length; i++) s[i] = s[i - 1] + sqrt(Math.pow(c[i][0] - c[i - 1][0], 2) + Math.pow(c[i][1] - c[i - 1][1], 2));
    const T = s[c.length - 1];
    const f = function (v) {
      const t = clamp(v, 0, 1) * T;
      let lo = 0, hi = c.length - 1;
      while (hi - lo > 1) { const m = floor((lo + hi) / 2); if (s[m] <= t) lo = m; else hi = m; }
      const q = (t - s[lo]) / max(1e-9, s[hi] - s[lo]);
      return [lerp(c[lo][0], c[hi][0], q), lerp(c[lo][1], c[hi][1], q)];
    };
    f.total = T;
    return f;
  }
  function profile(t) {
    return function (v) {
      for (let i = 1; i < t.length; i++) {
        if (v <= t[i][0]) {
          let f = (v - t[i - 1][0]) / (t[i][0] - t[i - 1][0]);
          f = f * f * (3 - 2 * f);
          return lerp(t[i - 1][1], t[i][1], f);
        }
      }
      return t[t.length - 1][1];
    };
  }
  function frame(x, y, a, s, m) {
    const c = cos(a * rad), sn = sin(a * rad);
    if (nil(m)) m = 1;
    return function (u, w) { u = u * m; return [x + s * (u * c - w * sn), y + s * (u * sn + w * c)]; };
  }
  const mapped = (F, pts) => pts.map((p) => F(p[0], p[1]));

  const POSES = {};
  function floatrig(rng) {
    const lft = rng.range(6, 28);
    const girth = rng.range(0.9, 1.12);
    const ch = rng.range(-0.012, 0.016);
    const r = {
      up: true, water: 0,
      tail: [[-0.5, 0.022 + rng.sym(0.01)], [-0.38, 0.012], [-0.21, 0.004]],
      tailw: 0.034,
      spine: [[-0.29, -0.004], [-0.16, 0.002], [-0.02, 0.024 + ch * 0.4], [0.1, 0.052 + ch * 0.8], [0.2, 0.083 + ch], [0.27, 0.118 + ch], [0.33, 0.15 + ch]],
      top: profile([[0, 0.0], [0.05, 0.036], [0.2, 0.064], [0.5, 0.094], [0.66, 0.1], [0.82, 0.088], [1, 0.04]]),
      bot: profile([[0, 0.0], [0.05, 0.032], [0.25, 0.058], [0.55, 0.074], [0.78, 0.07], [1, 0.04]]),
      head: [0.352, 0.155 + ch, lft, 0.09],
    };
    const f1a = 104 + rng.sym(14), f1b = 0.105 * rng.range(0.9, 1.1), f1c = rng.range(0.78, 1.15);
    const f2a = 88 + rng.sym(14), f2b = 0.11 * rng.range(0.9, 1.1), f2c = rng.range(0.78, 1.15);
    r.feet = [
      [-0.17, 0.045, -0.2, 0.1, f1a, f1b, true, f1c],
      [-0.13, 0.05, -0.155, 0.105, f2a, f2b, false, f2c],
    ];
    const t = r.top, b = r.bot;
    r.top = (v) => t(v) * girth;
    r.bot = (v) => b(v) * girth;
    if (rng.chance(0.25)) r.feet.shift();
    r.ch = ch;
    return r;
  }
  function lift(r, dy, rng) {
    for (const a of (r.arms || [])) {
      a[1] = a[1] + dy; a[3] = a[3] + dy;
      if (rng) { a[2] = a[2] + rng.sym(0.012); a[3] = a[3] + rng.sym(0.008); }
    }
  }
  POSES.clam = function (rng) {
    const r = floatrig(rng);
    r.arms = [[0.21, 0.12, 0.105, 0.172, true], [0.2, 0.115, 0.2, 0.19, false]];
    r.prop = "clam";
    r.clam = [0.15, 0.192 + r.ch];
    lift(r, r.ch, rng);
    return r;
  };
  const onhead = (r, u, w) => { const h = r.head; return frame(h[0], h[1], h[2], h[3])(u, w); };
  POSES.asleep = function (rng, o) {
    const r = floatrig(rng);
    r.head[2] = rng.range(0, 6);
    r.face = "asleep";
    r.prop = "kelp";
    let cover = o.cover;
    if (nil(cover)) cover = rng.chance(0.4);
    if (cover) {
      const [nx, ny] = onhead(r, 0.5, 0.3);
      const [fx, fy] = onhead(r, 0.22, 0.5);
      r.arms = [[0.26, 0.15 + r.ch, fx, fy, true, 0.035], [0.25, 0.145 + r.ch, nx, ny, false, 0.035]];
      r.late = true;
    } else {
      r.arms = [[0.21, 0.12, 0.14, 0.168, true], [0.2, 0.115, 0.205, 0.178, false]];
      lift(r, r.ch, rng);
    }
    return r;
  };
  POSES.groom = function (rng) {
    const r = floatrig(rng);
    r.head[2] = rng.range(24, 36);
    if (rng.chance(0.5)) r.face = "asleep";
    const a1 = rng.range(0.6, 0.85), a2 = rng.range(-0.55, -0.35);
    const [nx, ny] = onhead(r, a1, a2);
    const b1 = rng.range(0.15, 0.4), b2 = rng.range(-0.75, -0.5);
    const [fx, fy] = onhead(r, b1, b2);
    r.arms = [[0.26, 0.15 + r.ch, fx, fy, true, 0.035], [0.25, 0.145 + r.ch, nx, ny, false, 0.035]];
    r.late = true;
    return r;
  };
  POSES.pup = function (rng) {
    const r = floatrig(rng);
    r.arms = [[0.21, 0.12, 0.04, 0.2, true], [0.2, 0.115, 0.1, 0.215, false]];
    r.prop = "pup";
    lift(r, r.ch, rng);
    return r;
  };
  POSES.dive = function (rng) {
    const b = rng.range(0.9, 1.15);
    const t1 = 0.16 * b + rng.sym(0.02);
    const fa = 190 + rng.sym(14), fb = rng.range(0.85, 1.2), fc = 202 + rng.sym(14), fd = rng.range(0.85, 1.2);
    return {
      up: false, water: null, taper: 0.5,
      tail: [[-0.47, t1], [-0.36, 0.1 * b], [-0.23, 0.058 * b]],
      tailw: 0.038,
      spine: [[-0.25, 0.064 * b], [-0.14, 0.036 * b], [-0.02, 0.0], [0.1, -0.048 * b], [0.19, -0.1 * b], [0.27, -0.17 * b]],
      top: profile([[0, 0.0], [0.06, 0.034], [0.15, 0.05], [0.45, 0.065], [0.75, 0.062], [1, 0.04]]),
      bot: profile([[0, 0.0], [0.06, 0.035], [0.2, 0.055], [0.5, 0.07], [0.8, 0.062], [1, 0.04]]),
      head: [0.315, -0.205 * b, -38 * b, 0.082],
      feet: [
        [-0.18, 0.03 * b, -0.25, 0.0 * b, fa, 0.12, true, fb],
        [-0.14, 0.02 * b, -0.22, -0.03 * b, fc, 0.125, false, fd],
      ],
      arms: [[0.15, -0.1 * b, 0.2, -0.17 * b, true], [0.14, -0.11 * b, 0.19, -0.18 * b, false]],
    };
  };

  O.otter = function (rng, L, o) {
    o = o || {};
    const pose = POSES[o.pose] ? o.pose : "clam";
    const R = POSES[pose](rng, o);
    const age = nil(o.age) ? rng.range(0, 1) : o.age;
    const t0 = (nil(o.tone) ? 0.24 : o.tone) + rng.sym(0.03);
    ink.push();
    ink.scale(L);
    const D = ink.unit();
    const fine = D > 3.2 && ink.get_lift() < 0.3;
    const bp = (f) => f * D * CM;
    let water = R.water;
    if (o.water === false) water = null;

    const sp = curve(R.spine);
    const ph = rng.range(0, 2 * pi);
    const tuft = fine ? (v, side) => { const q = (((v * 46 + ph + side * 0.5) % 1) + 1) % 1; return 0.004 * Math.pow(q < 0.25 ? q / 0.25 : 1 - (q - 0.25) / 0.75, 2) * sin(pi * v); } : undefined;
    const body = ccw(ink.blade(sp, 40, R.top, R.bot, tuft).slice());
    const tl = curve(R.tail);
    const tw = R.tailw;
    const tp = R.taper || 0;
    const tws = (v) => tw * (0.6 + 0.4 * Math.pow(sin(pi * min(1, v * 1.08)), 0.35)) * (1 - tp * (1 - v));
    const tail = ccw(ink.blade(tl, 20, (v) => tws(v) * (1.05 - 0.25 * abs(v - 0.55)), (v) => tws(v) * 0.8).slice());

    const h = R.head;
    const hr = h[3] * rng.range(0.96, 1.06);
    const H = frame(h[0], h[1], h[2], hr);
    const skull = ccw(mapped(H, oellipse(0, 0, 1, 0.9, 18)));
    const pads = ccw(mapped(H, oellipse(0.72, -0.28, 0.56, 0.46, 14)));
    const jowl = ccw(mapped(H, oellipse(0.25, -0.5, 0.65, 0.42, 14)));
    const ear = ccw(mapped(H, oellipse(-0.42, 0.8, 0.2, 0.13, 10, 0.5)));

    function silhouette() {
      ink.smooth(tail, true);
      ink.smooth(body, true);
      ink.smooth(skull, true); ink.smooth(pads, true); ink.smooth(jowl, true); ink.smooth(ear, true, 0.5);
    }

    function flipper(hip_x, hip_y, hx, hy, a, f, far, spread) {
      if (nil(spread)) spread = 1;
      const c = tone(t0 - (far ? 0.08 : 0.0));
      ink.smooth(ink.ribbon([[hip_x, hip_y], [lerp(hip_x, hx, 0.5), lerp(hip_y, hy, 0.5) + 0.005], [hx, hy]], (u) => lerp(0.06, 0.04, u)), true);
      ink.fill(c);
      const F = frame(hx, hy, a - 90, f, R.up ? 1 : -1);
      const pts = [[0.16, 0.02], [0.3, 0.45]];
      const toes = [0.86, 0.93, 0.97, 1.0, 1.05];
      for (let k = 1; k <= 5; k++) {
        const u = lerp(0.34, -0.4, (k - 1) / 4) * spread;
        const tip = toes[k - 1];
        pts.push([u + 0.06, tip - 0.035]);
        pts.push([u, tip]);
        pts.push([u - 0.06, tip - 0.035]);
        if (k < 5) pts.push([u - 0.092, tip - 0.06]);
      }
      pts.push([-0.42 * spread, 0.45]);
      pts.push([-0.14, 0.02]);
      const P = mapped(F, pts);
      ink.smooth(P, true, 0.8); ink.fill(c);
      if (fine) {
        for (let k = 1; k <= 5; k++) {
          const u = lerp(0.34, -0.4, (k - 1) / 4) * spread;
          const [a1, b1] = F(u * 0.4, 0.35);
          const [a2, b2] = F(u, toes[k - 1] - 0.12);
          ink.moveto(a1, b1); ink.lineto(a2, b2);
        }
        ink.stroke(tone(t0 + 0.14), bp(0.0035), 0.6);
        const e = [[-0.14, 0.05], [-0.36, 0.45], [-0.36, 0.95]].map((q) => F(q[0], q[1]));
        ink.smooth(e, false); ink.stroke(white, bp(0.004), 0.25);
      }
    }

    function arm(sx, sy, px, py, far, elbow) {
      const c = tone(t0 - (far ? 0.09 : 0.02));
      const mx = lerp(sx, px, 0.5), my = lerp(sy, py, 0.5) + (nil(elbow) ? 0.012 : elbow);
      const w0 = !nil(elbow) ? 0.042 : 0.05;
      ink.smooth(ink.ribbon([[sx, sy], [mx, my], [px, py]], (u) => lerp(w0, 0.032, u)), true);
      ink.fill(c);
      ink.smooth(oellipse(px, py, 0.026, 0.021, 12, 0.3), true); ink.fill(tone(t0 - (far ? 0.13 : 0.08)));
      if (fine && !far) {
        ink.moveto(mx - 0.01, my + 0.016); ink.lineto(px - 0.006, py + 0.02);
        ink.stroke(white, bp(0.004), 0.22);
      }
    }

    for (const f of R.feet) if (f[6]) flipper(f[0], f[1], f[2], f[3], f[4], f[5], true, f[7]);
    if (R.arms) for (const a of R.arms) if (a[4] && pose === "dive") arm(a[0], a[1], a[2], a[3], true);

    silhouette(); ink.stroke(tone(t0 - 0.14), bp(0.007));
    silhouette(); ink.fill(tone(t0));
    silhouette(); ink.clip();
    const under = ink.blade(sp, 30, () => 0, (v) => R.bot(v) * 1.2);
    ink.smooth(under, true); ink.fill(tone(t0 - 0.1), 0.6);
    ink.smooth(ink.blade(tl, 16, () => 0, () => tw * 1.2), true); ink.fill(tone(t0 - 0.1), 0.5);
    for (let b = 1; b <= 3; b++) {
      const k = [0.0, 0.35, 0.62][b - 1];
      ink.smooth(ink.blade(sp, 30, (v) => R.top(v) * 1.1, (v) => -R.top(v) * k), true);
      ink.fill(tone(t0 + (R.up ? 0.1 : 0.06)), 0.32);
    }
    const n = fine ? floor(12 + 8 * D) : 0;
    for (let pass = 1; pass <= 2; pass++) {
      for (let i = 1; i <= n; i++) {
        const v = rng.range(0.02, 0.98);
        const [x, y] = sp(v);
        const [x2, y2] = sp(v + 0.02);
        let dx = x2 - x, dy = y2 - y;
        const l = sqrt(dx * dx + dy * dy) + 1e-9;
        dx = dx / l; dy = dy / l;
        const off = (rng.chance(0.5) ? R.top(v) : -R.bot(v)) * rng.range(0.55, 0.92);
        const px = x - dy * off, py = y + dx * off;
        const k = 0.014 * rng.range(0.6, 1.2);
        ink.moveto(px, py); ink.curveto(px - dx * k * 0.4, py - dy * k * 0.4 + 0.003, px - dx * k * 0.8, py - dy * k * 0.8 + 0.003, px - dx * k, py - dy * k);
      }
      if (pass === 1) ink.stroke(tone(t0 - 0.12), bp(0.0028), 0.4); else ink.stroke(tone(t0 + 0.24), bp(0.0024), 0.35);
    }
    const streak = [];
    for (let k = 0; k <= 8; k++) {
      const v = 0.08 + 0.8 * k / 8;
      const [x, y] = sp(v);
      streak.push([x, y + R.top(v) * 0.72]);
    }
    ink.smooth(streak, false); ink.stroke(white, bp(R.up ? 0.012 : 0.008), R.up ? 0.22 : 0.16);
    const pale = tone(lerp(0.55, 0.88, age));
    for (let b = 1; b <= 6; b++) {
      const g = 1.02 - 0.08 * b;
      ink.smooth(mapped(H, oellipse(0.66 - 0.12 * g, -0.12 + 0.05 * g, 0.86 * g, 0.8 * g, 18, -0.2)), true);
      ink.fill(pale, lerp(0.1, 0.24, age));
    }
    if (age > 0.4) {
      const [cx, cy] = H(0.05, -0.8);
      ink.smooth(oellipse(cx, cy, 0.07, 0.04, 12, h[2] * rad), true); ink.fill(tone(0.75), (age - 0.4) * 0.45);
    }
    if (fine && age > 0.1) {
      const spots = [[0.35, 0.45, 0.28], [0.75, -0.15, 0.22], [0.2, -0.35, 0.3], [-0.15, 0.2, 0.3]];
      for (const c of spots) {
        const ns = floor(4 + 16 * age * c[2] / 0.3);
        for (let i = 1; i <= ns; i++) {
          const a = rng.range(0, 2 * pi), d = c[2] * Math.pow(rng.range(0, 1), 1.6);
          const [x, y] = H(c[0] + d * cos(a), c[1] + d * sin(a) * 0.8);
          ink.circle(x, y, hr * rng.range(0.012, 0.022) * (0.7 + 0.5 * age));
        }
      }
      ink.fill(white, 0.35 + 0.4 * age);
    }
    ink.unclip();

    for (const f of R.feet) if (!f[6]) flipper(f[0], f[1], f[2], f[3], f[4], f[5], false, f[7]);

    if (R.prop === "kelp") {
      const sx = rng.range(-0.04, 0.04);
      const strap = [[sx - 0.11, -0.05], [sx - 0.07, 0.04], [sx - 0.03, 0.115], [sx + 0.03, 0.15], [sx + 0.09, 0.14], [sx + 0.12, 0.08], [sx + 0.14, -0.02]];
      const kc = curve(strap);
      const wob = (v, s_) => fine ? 0.0025 * sin(v * 80 + s_) : 0;
      const k = ink.blade(kc, 36, (v) => 0.014 + 0.003 * sin(v * 19), (v) => 0.014 + 0.003 * sin(v * 15 + 1), wob);
      ink.smooth(k, true); ink.fill(tone(0.5));
      const mid = [];
      for (let q = 1; q <= 9; q++) mid.push(kc(q / 10));
      ink.smooth(mid, false); ink.stroke(tone(0.34), bp(0.003), 0.7);
      const bl = curve([[sx - 0.1, 0.0], [sx - 0.2, 0.012], [sx - 0.3, 0.004], [sx - 0.38, 0.016]]);
      ink.smooth(ink.blade(bl, 24, (v) => 0.012 * Math.pow(sin(pi * v), 0.6), (v) => 0.006 * Math.pow(sin(pi * v), 0.6), wob), true);
      ink.fill(tone(0.4));
      ink.circle(sx - 0.1, 0.004, 0.012); ink.fill(tone(0.34));
      if (fine) { ink.circle(sx - 0.104, 0.009, 0.004); ink.fill(white, 0.5); }
    }
    if (R.prop === "pup") {
      const px = 0.06, py = 0.19 + R.ch;
      const pt = min(0.62, t0 + 0.3);
      const fluff = (cx, cy, rx, ry, nn) => {
        const out = [];
        for (let q = 0; q <= nn - 1; q++) {
          const a = 2 * pi * q / nn;
          const rr = 1 + 0.035 * (q % 2 === 0 ? 1 : -1);
          out.push([cx + rx * rr * cos(a), cy + ry * rr * sin(a)]);
        }
        return ccw(out);
      };
      const pb = fluff(px, py, 0.1, 0.048, 40);
      const phd = fluff(px + 0.115, py + 0.03, 0.058, 0.054, 30);
      ink.smooth(pb, true); ink.smooth(phd, true); ink.stroke(tone(pt - 0.2), bp(0.006));
      ink.smooth(pb, true); ink.smooth(phd, true); ink.fill(tone(pt));
      ink.smooth(oellipse(px - 0.01, py + 0.02, 0.07, 0.018, 12), true); ink.fill(white, 0.3);
      ink.smooth(oellipse(px + 0.135, py + 0.025, 0.04, 0.036, 14), true); ink.fill(tone(min(0.9, pt + 0.18)), 0.8);
      ink.circle(px + 0.135, py + 0.045, 0.0075); ink.fill(tone(0.06));
      ink.smooth(oellipse(px + 0.168, py + 0.026, 0.011, 0.008, 8), true); ink.fill(tone(0.08));
      if (fine) { ink.circle(px + 0.133, py + 0.047, 0.0024); ink.fill(white, 0.9); }
      ink.smooth(oellipse(px - 0.085, py + 0.045, 0.011, 0.022, 10, 0.4), true); ink.fill(tone(pt - 0.15));
    }

    const forepaws = () => { if (R.arms) for (const a of R.arms) if (!(a[4] && pose === "dive")) arm(a[0], a[1], a[2], a[3], a[4], a[5]); };
    if (!R.late) forepaws();
    if (R.prop === "clam") {
      const cx = R.clam[0], cy = R.clam[1];
      ink.in_accent(() => {
        const sh = [];
        for (let k = 0; k <= 14; k++) { const a = pi * (0.05 + 0.9 * k / 14); sh.push([cx + 0.04 * cos(a), cy - 0.012 + 0.034 * sin(a)]); }
        sh.push([cx + 0.012, cy - 0.022]); sh.push([cx - 0.012, cy - 0.022]);
        ink.smooth(sh, true, 0.8); ink.fill(tone(0.42));
        if (D > 2.5) {
          for (let k = 1; k <= 6; k++) { const a = pi * (0.12 + 0.76 * k / 7); ink.moveto(cx, cy - 0.016); ink.lineto(cx + 0.037 * cos(a), cy - 0.014 + 0.031 * sin(a)); }
          ink.stroke(tone(0.22), bp(0.003), 0.8);
          ink.moveto(cx - 0.03, cy + 0.01); ink.curveto(cx - 0.01, cy + 0.024, cx + 0.01, cy + 0.024, cx + 0.03, cy + 0.01);
          ink.stroke(white, bp(0.004), 0.4);
        }
      });
      const a = R.arms[1];
      ink.smooth(oellipse(a[2] - 0.012, a[3] - 0.004, 0.022, 0.018, 12, 0.3), true); ink.fill(tone(t0 - 0.06));
    }

    {
      const nose = mapped(H, [[1.12, 0.06], [1.38, 0.0], [1.36, -0.2], [1.2, -0.3], [1.06, -0.16]]);
      ink.smooth(nose, true, 0.8); ink.fill(tone(0.05));
      if (D > 2.5) {
        const [x, y] = H(1.22, -0.02);
        ink.circle(x, y, hr * 0.05); ink.fill(white, 0.45);
      }
      const m = mapped(H, [[1.18, -0.32], [1.1, -0.56], [0.9, -0.66], [0.68, -0.6]]);
      ink.smooth(m, false); ink.stroke(tone(t0 - 0.1), bp(0.004), 0.8);
      const [ex, ey] = H(0.52, 0.28);
      if (R.face === "asleep") {
        const [a1, b1] = H(0.38, 0.32), [a2, b2] = H(0.52, 0.22), [a3, b3] = H(0.66, 0.3);
        ink.moveto(a1, b1); ink.curveto(a2, b2, a2, b2, a3, b3); ink.stroke(tone(0.05), bp(0.005));
      } else {
        ink.circle(ex, ey, hr * 0.13); ink.fill(tone(0.03));
        ink.circle(ex - hr * 0.035, ey + hr * 0.045, hr * 0.045); ink.fill(white, 0.9);
      }
      const [ax, ay] = H(-0.4, 0.78);
      ink.circle(ax, ay, hr * 0.07); ink.fill(tone(0.06), 0.8);
      if (fine) {
        for (let q = 1; q <= 9; q++) { const [x, y] = H(0.62 + 0.09 * (q % 3), -0.12 - 0.11 * floor(q / 3)); ink.circle(x, y, hr * 0.02); }
        ink.fill(tone(t0 - 0.05), 0.8);
        for (let q = 0; q <= 3; q++) {
          const [x0, y0] = H(0.84 - q * 0.04, -0.34 - q * 0.08);
          const [x1, y1] = H(1.2 - q * 0.04, -0.52 - q * 0.14);
          const [x2, y2] = H(1.5 - q * 0.1, -0.78 - q * 0.24);
          ink.moveto(x0, y0); ink.curveto(x1, y1, x1, y1, x2, y2);
        }
        ink.stroke(white, bp(0.002), 0.8);
        for (let q = 0; q <= 1; q++) {
          const [x0, y0] = H(0.66, -0.4 - q * 0.08);
          const [x1, y1] = H(0.35, -0.62 - q * 0.12);
          const [x2, y2] = H(0.08, -0.72 - q * 0.2);
          ink.moveto(x0, y0); ink.curveto(x1, y1, x1, y1, x2, y2);
        }
        ink.stroke(white, bp(0.0017), 0.55);
        const [b0x, b0y] = H(0.5, 0.42), [b1x, b1y] = H(0.7, 0.8);
        ink.moveto(b0x, b0y); ink.lineto(b1x, b1y); ink.stroke(white, bp(0.002), 0.7);
      }
    }
    if (R.late) forepaws();

    if (!nil(water)) {
      silhouette(); ink.clip();
      ink.poly([[-0.6, water - 0.3], [0.6, water - 0.3], [0.6, water], [-0.6, water]], true); ink.fill(tone(0.88), 0.55);
      ink.unclip();
      const w0 = water;
      for (let k = 0; k <= 9; k++) {
        const x = lerp(-0.58, 0.55, k / 9) + rng.sym(0.02);
        const l = rng.range(0.05, 0.1);
        ink.moveto(x, w0 + rng.sym(0.004)); ink.curveto(x + l * 0.3, w0 + 0.008, x + l * 0.7, w0 + 0.008, x + l, w0);
      }
      ink.stroke(tone(0.55), bp(0.004), 0.8);
    }
    ink.pop();
  };
  O.POSES = ["clam", "asleep", "pup", "groom", "dive"];
  return O;
})();
M.otter = (rng, L, o) => OT.otter(rng, L, o);
M.OTTER_POSES = OT.POSES;

// ---------------------------------------------------------------- the understory
M.seapalm = function (rng, h, cur) {
  const tx = h * 0.08 * cur, ty = h * 0.7;
  ink.smooth(ink.ribbon([[0, 0], [h * 0.03 * cur, h * 0.35], [tx, ty]], (t) => h * lerp(0.07, 0.045, t)), true); ink.fill(tone(0.22));
  for (let k = 1; k <= 11; k++) {
    const u = (k - 0.5) / 11;
    const a = lerp(-80, 80, u) - cur * 10;
    const L = h * rng.range(0.32, 0.45);
    blade(rng, tx, ty, a, L, h * 0.035, (a > 0 ? 1 : -1) * 1.4, rng.range(0.32, 0.45));
  }
};

M.redweed = function (rng, h, t0) {
  function frond(x, y, a, len, w, depth) {
    const ex = x + len * sin(a), ey = y + len * cos(a);
    ink.smooth(ink.ribbon([[x, y], [lerp(x, ex, 0.5) + rng.sym(0.02), lerp(y, ey, 0.5)], [ex, ey]], (t) => w * lerp(1, 0.8, t)), true);
    ink.fill(tone(t0));
    if (depth === 0 || len < 0.1) { ink.circle(ex, ey, w * 0.55); ink.fill(tone(t0 + 0.05)); return; }
    const sp = rng.range(0.3, 0.55);
    frond(ex, ey, a - sp, len * rng.range(0.65, 0.82), w * 0.82, depth - 1);
    frond(ex, ey, a + sp, len * rng.range(0.65, 0.82), w * 0.82, depth - 1);
  }
  frond(0, 0, rng.sym(0.15), h * 0.3, h * 0.05, rng.int(3, 4));
};

M.eelgrass = function (rng, h, cur) {
  const n = rng.int(5, 9);
  for (let i = 1; i <= n; i++) {
    const x0 = rng.sym(h * 0.08);
    const L = h * rng.range(0.6, 1);
    const pts = [];
    for (let k = 0; k <= 10; k++) { const t = k / 10; pts.push([x0 + cur * L * 0.35 * t * t + h * 0.04 * sin(t * 5 + x0 * 9), L * t]); }
    ink.smooth(ink.ribbon(pts, (t) => h * lerp(0.035, 0.02, t)), true); ink.fill(tone(rng.range(0.3, 0.42)));
  }
};

function leaflet(x, y, a, l, w, c) {
  const ca = cos(a), sa = sin(a);
  const pts = [];
  for (let k = 0; k <= 9; k++) {
    const th = 2 * pi * k / 10;
    const u = (1 - cos(th)) / 2;
    const s = sin(th) * w * (1 - u * 0.3);
    pts.push([x + u * l * sa + s * ca, y + u * l * ca - s * sa]);
  }
  fill(pts, c);
}

M.oarweed = function (rng, h, cur) {
  const sx = h * 0.05 * cur, sy = h * 0.36;
  ink.smooth(ink.ribbon([[0, 0], [sx * 0.4, sy * 0.5], [sx, sy]], (t) => h * lerp(0.045, 0.03, t)), true); ink.fill(tone(0.2));
  fill(ellipse(sx, sy + h * 0.05, h * 0.08, h * 0.07, 14), tone(0.28));
  const n = rng.int(5, 8);
  for (let k = 1; k <= n; k++) {
    const u = (k - 0.5) / n;
    const a = (lerp(-30, 30, u) + cur * 14) * rad;
    const L = h * rng.range(0.42, 0.62);
    const tr = cur * rng.range(0.15, 0.4);
    const ph = rng.range(0, 6);
    const x0 = sx + lerp(-h * 0.06, h * 0.06, u), y0 = sy + h * 0.05;
    const spine = (v) => {
      const sv = v * L, lx = tr * v * v * L + 0.03 * L * sin(v * 5 + ph) * v;
      return [x0 + lx * cos(a) + sv * sin(a), y0 - lx * sin(a) + sv * cos(a)];
    };
    const hw = (v) => h * 0.022 * (1 - 0.5 * v) * min(1, (1 - v) * 7 + 0.05);
    ink.smooth(ink.blade(spine, 14, hw, hw), true); ink.fill(tone(0.24 + 0.12 * rng.range(0, 1)));
  }
};

M.boa = function (rng, h, cur) {
  const ph = rng.range(0, 6);
  const spine = (t) => [cur * h * 0.32 * t * t + h * 0.05 * sin(t * 4 + ph), h * t];
  const pts = [];
  for (let k = 0; k <= 16; k++) pts.push(spine(k / 16));
  ink.smooth(ink.ribbon(pts, (t) => min(0.06, h * 0.018) * lerp(1, 0.55, t)), true); ink.fill(tone(0.2));
  const n = floor(h * 9);
  for (let k = 2; k <= n; k++) {
    const t = k / (n + 1);
    const [x, y] = spine(t);
    for (let side = -1; side <= 1; side += 2) {
      if (rng.chance(0.7)) {
        if (rng.chance(0.12)) {
          ink.circle(x + side * 0.05, y, 0.03); ink.fill(tone(0.18));
        } else {
          const a = (side * rng.range(40, 75) + cur * 25) * rad;
          const l = min(0.4, h * 0.07) * rng.range(0.65, 1.1) * (1 - 0.4 * t);
          leaflet(x, y, a, l, min(0.05, h * 0.011), tone(0.32 + rng.range(0, 0.12)));
        }
      }
    }
  }
};

M.sargassum = function (rng, h, cur) {
  function branch(x, y, a, len, depth) {
    const n = 8;
    const pts = [[x, y]];
    let cx = x, cy = y, ca = a;
    for (let i = 1; i <= n; i++) {
      ca = ca + (cur * 4 + rng.sym(7)) * rad;
      cx = cx + len / n * sin(ca); cy = cy + len / n * cos(ca);
      pts.push([cx, cy]);
    }
    ink.smooth(ink.ribbon(pts, (t) => h * lerp(0.011, 0.006, t) * (depth === 0 ? 1.4 : 1)), true); ink.fill(tone(0.2));
    for (let k = 2; k <= n + 1; k++) {
      const p = pts[k - 1], q = pts[k - 2];
      const side = (k % 2 === 0) ? 1 : -1;
      const la = Math.atan2(p[0] - q[0], p[1] - q[1]) + side * rng.range(35, 70) * rad;
      if (depth < 2 && k % 3 === 0 && len > h * 0.15) {
        const ba = a + (side * rng.range(30, 55) + cur * 10) * rad;
        branch(p[0], p[1], ba, len * rng.range(0.4, 0.6), depth + 1);
      } else if (rng.chance(0.3)) {
        const ex = p[0] + h * 0.025 * sin(la), ey = p[1] + h * 0.025 * cos(la);
        ink.circle(ex, ey, h * 0.013); ink.fill(tone(0.15));
        if (fine()) { ink.circle(ex - h * 0.004, ey + h * 0.004, h * 0.004); ink.fill(white, 0.5); }
      } else {
        const l = h * rng.range(0.05, 0.08);
        leaflet(p[0], p[1], la, l, h * 0.012, tone(0.3 + rng.range(0, 0.12)));
      }
    }
    leaflet(cx, cy, ca, h * 0.06, h * 0.012, tone(0.34));
  }
  branch(0, 0, rng.sym(8) * rad, h * 0.9, 0);
};

M.wrack = function (rng, h) {
  function frond(x, y, a, len, w, depth) {
    const ex = x + len * sin(a), ey = y + len * cos(a);
    const mx = lerp(x, ex, 0.5) + rng.sym(0.02), my = lerp(y, ey, 0.5);
    ink.smooth(ink.ribbon([[x, y], [mx, my], [ex, ey]], () => w), true); ink.fill(tone(0.24));
    if (fine()) { ink.smooth([[x, y], [mx, my], [ex, ey]], false); ink.stroke(tone(0.13), 0.4); }
    if (rng.chance(0.55) && len > w * 3) {
      const px = lerp(x, ex, 0.45), py = lerp(y, ey, 0.45);
      for (let sd = -1; sd <= 1; sd += 2) {
        const bx = px + sd * w * 0.9 * cos(a), by = py - sd * w * 0.9 * sin(a);
        fill(ellipse(bx, by, w * 0.75, w * 1.1, 10), tone(0.19));
        if (fine()) { ink.circle(bx - w * 0.2, by + w * 0.3, w * 0.25); ink.fill(white, 0.4); }
      }
    }
    if (depth === 0 || len < 0.08) {
      const tx = ex + w * 0.7 * sin(a), ty = ey + w * 0.7 * cos(a);
      leaflet(ex, ey, a, w * 3, w * 1.1, tone(0.3));
      if (fine()) for (let i = 1; i <= 4; i++) { const qx = tx + rng.sym(w * 0.5), qy = ty + rng.sym(w * 0.9); ink.circle(qx, qy, w * 0.13); ink.fill(tone(0.17)); }
      return;
    }
    const sp = rng.range(0.25, 0.45);
    frond(ex, ey, a - sp, len * rng.range(0.7, 0.85), w * 0.85, depth - 1);
    frond(ex, ey, a + sp, len * rng.range(0.7, 0.85), w * 0.85, depth - 1);
  }
  frond(0, 0, rng.sym(0.1), h * 0.25, h * 0.03, rng.int(3, 4));
};

M.beads = function (rng, h) {
  function chain(x, y, a, n, r, depth) {
    const bend = (a >= 0 ? 1 : -1) * rng.range(3, 7) * rad;
    for (let k = 1; k <= n; k++) {
      const rr = r * rng.range(0.85, 1.15);
      x = x + rr * 1.65 * sin(a); y = y + rr * 1.65 * cos(a);
      fill(ellipse(x, y, rr * 0.82, rr, 10), tone(0.24 + rng.range(0, 0.12)));
      if (fine()) { ink.circle(x - rr * 0.3, y + rr * 0.3, rr * 0.25); ink.fill(white, 0.45); }
      a = a + bend + rng.sym(8) * rad;
      if (depth < 2 && k >= 2 && rng.chance(0.18)) {
        const ca = a + rng.pick([-1, 1]) * rng.range(30, 50) * rad;
        chain(x, y, ca, floor(n * 0.6), r * 0.85, depth + 1);
      }
    }
  }
  const nc = rng.int(1, 3);
  for (let i = 1; i <= nc; i++) {
    const x = rng.sym(h * 0.05), a = rng.sym(35) * rad;
    chain(x, 0, a, rng.int(8, 13), h * 0.027, 0);
  }
};

M.padina = function (rng, h) {
  const nf = rng.int(2, 4);
  for (let i = 1; i <= nf; i++) {
    const a = rng.sym(40) * rad;
    const R = h * rng.range(0.32, 0.5);
    const bx = rng.sym(h * 0.08);
    const spread = rng.range(50, 80) * rad;
    const ph = rng.range(0, 6);
    const fx = bx + h * 0.12 * sin(a), fy = h * 0.12 * cos(a);
    ink.smooth(ink.ribbon([[bx, 0], [lerp(bx, fx, 0.5), fy * 0.5], [fx, fy]], () => h * 0.014), true); ink.fill(tone(0.22));
    const edge = (th, rr) => [fx + rr * sin(a + th), fy + rr * cos(a + th)];
    const pts = [[fx, fy]];
    for (let k = 0; k <= 24; k++) pts.push(edge(lerp(-spread, spread, k / 24), R * (1 + 0.08 * sin(k * 1.7 + ph))));
    fill(pts, tone(rng.range(0.36, 0.46)));
    if (fine()) {
      for (let b = 1; b <= 4; b++) {
        const arc = [];
        for (let k = 0; k <= 16; k++) arc.push(edge(lerp(-spread, spread, k / 16) * 0.96, R * b / 5 * (1 + 0.05 * sin(k * 1.7 + ph))));
        ink.smooth(arc, false); ink.stroke(tone(0.26), 0.45, 0.7);
      }
    }
  }
};

M.halimeda = function (rng, h) {
  function seg(x, y, a, r, depth) {
    if (r < h * 0.02 || depth > 9) return;
    const cx = x + r * 0.8 * sin(a), cy = y + r * 0.8 * cos(a);
    fill(ellipse(cx, cy, r, r * 0.78, 12), tone(0.3 + 0.025 * depth));
    const tx = x + r * 1.35 * sin(a), ty = y + r * 1.35 * cos(a);
    if (rng.chance(depth < 3 ? 0.3 : 0.06)) {
      const a1 = a - rng.range(20, 40) * rad;
      seg(tx, ty, a1, r * rng.range(0.82, 0.94), depth + 1);
      const a2 = a + rng.range(20, 40) * rad;
      seg(tx, ty, a2, r * rng.range(0.82, 0.94), depth + 1);
    } else {
      const a3 = a + rng.sym(15) * rad;
      seg(tx, ty, a3, r * rng.range(0.85, 0.96), depth + 1);
    }
  }
  const n = rng.int(2, 3);
  for (let i = 1; i <= n; i++) {
    const x = rng.sym(h * 0.03);
    const a = (lerp(-35, 35, rng.range(0, 1)) + rng.sym(8)) * rad;
    seg(x, 0, a, h * rng.range(0.045, 0.06), 0);
  }
};

M.grapes = function (rng, h) {
  const w = h * 0.7;
  const st = [];
  for (let k = 0; k <= 8; k++) st.push([lerp(-w / 2, w / 2, k / 8), h * 0.02 * sin(k * 1.3)]);
  ink.smooth(ink.ribbon(st, () => h * 0.012), true); ink.fill(tone(0.28));
  const n = rng.int(3, 5);
  for (let k = 1; k <= n; k++) {
    const x = lerp(-w / 2, w / 2, (k - 0.5) / 5) + rng.sym(h * 0.04);
    const ht = h * rng.range(0.3, 0.6);
    const tx = x + rng.sym(h * 0.04);
    ink.smooth(ink.ribbon([[x, 0], [lerp(x, tx, 0.5), ht * 0.5], [tx, ht]], () => h * 0.01), true); ink.fill(tone(0.28));
    let y = ht * 0.25, side = 1;
    while (y <= ht) {
      const gx = lerp(x, tx, y / ht) + side * h * 0.02;
      ink.circle(gx, y, h * 0.022); ink.fill(tone(0.34 + rng.range(0, 0.08)));
      if (fine()) { ink.circle(gx - h * 0.007, y + h * 0.007, h * 0.007); ink.fill(white, 0.5); }
      y = y + h * 0.03; side = -side;
    }
    ink.circle(tx, ht + h * 0.01, h * 0.024); ink.fill(tone(0.36));
  }
};

M.sugarkelp = function (rng, h, cur) {
  const ph = rng.range(0, 6);
  const sy = h * 0.12;
  ink.smooth(ink.ribbon([[0, 0], [0, sy]], () => h * 0.02), true); ink.fill(tone(0.2));
  const tr = cur * rng.range(0.25, 0.5);
  const spine = (v) => [tr * v * v * h + 0.04 * h * sin(v * 5 + ph) * v, sy + v * h * 0.88];
  const hw = (v) => h * 0.08 * sin(pi * Math.pow(min(1, v * 1.1), 0.4)) * (1 - 0.3 * v) + h * 0.004;
  const frill = fine() ? (v, side) => h * 0.008 * sin(v * 40 + side * 2 + ph) * min(1, v * 4) : undefined;
  ink.smooth(ink.blade(spine, max(16, floor(h * 14)), hw, hw, frill), true); ink.fill(tone(rng.range(0.38, 0.48)));
  if (fine()) {
    const band = (v) => hw(v) * 0.35;
    ink.smooth(ink.blade(spine, max(12, floor(h * 10)), band, band), true); ink.fill(tone(0.22), 0.6);
  }
};

M.thongweed = function (rng, h, cur) {
  function thong(x, y, a, len, w, depth) {
    const pts = [[x, y]];
    let cx = x, cy = y, ca = a;
    for (let i = 1; i <= 8; i++) {
      ca = ca + (cur * 3 + rng.sym(5)) * rad;
      cx = cx + len / 8 * sin(ca); cy = cy + len / 8 * cos(ca);
      pts.push([cx, cy]);
    }
    ink.smooth(ink.ribbon(pts, (t) => w * lerp(1, 0.75, t)), true); ink.fill(tone(0.22 + 0.04 * depth));
    if (depth < 2) {
      const a1 = ca - rng.range(6, 14) * rad;
      thong(cx, cy, a1, len * rng.range(0.6, 0.9), w * 0.85, depth + 1);
      const a2 = ca + rng.range(6, 14) * rad;
      thong(cx, cy, a2, len * rng.range(0.6, 0.9), w * 0.85, depth + 1);
    }
  }
  fill(ellipse(0, h * 0.04, h * 0.09, h * 0.05, 12), tone(0.24));
  const n = rng.int(1, 2);
  for (let i = 1; i <= n; i++) {
    const x = rng.sym(h * 0.03), a = rng.sym(8) * rad;
    thong(x, h * 0.05, a, h * rng.range(0.4, 0.5), h * 0.017, 0);
  }
};

M.dulse = function (rng, h) {
  function lobe(x, y, a, len, w, depth) {
    const ex = x + len * sin(a), ey = y + len * cos(a);
    const hw = (t) => w * (1 + 0.6 * t) * min(1, (1 - t) * 4 + 0.25);
    ink.smooth(ink.ribbon([[x, y], [lerp(x, ex, 0.5) + rng.sym(len * 0.08), lerp(y, ey, 0.5)], [ex, ey]], hw), true); ink.fill(tone(0.12 + 0.03 * depth));
    if (fine() && depth > 0) {
      const nl = rng.int(0, 2);
      for (let i = 1; i <= nl; i++) {
        const t = rng.range(0.3, 0.8);
        const sd = rng.pick([-1, 1]);
        const la = a + sd * rng.range(50, 80) * rad;
        leaflet(lerp(x, ex, t), lerp(y, ey, t), la, len * 0.35, w * 0.3, tone(0.16));
      }
    }
    if (depth >= 3 || len < 0.12) return;
    const n = rng.int(2, 3);
    for (let i = 1; i <= n; i++) {
      const la = a + rng.range(-40, 40) * rad;
      lobe(ex, ey, la, len * rng.range(0.6, 0.8), w * 0.85, depth + 1);
    }
  }
  lobe(0, 0, rng.sym(0.1), h * 0.38, h * 0.06, 0);
};

M.lettuce = function (rng, h) {
  const n = rng.int(2, 3);
  for (let k = 1; k <= n; k++) {
    const pts = [];
    const cx = rng.sym(h * 0.15), cy = h * rng.range(0.25, 0.4), R = h * rng.range(0.22, 0.32);
    const ph = rng.range(0, 6);
    for (let j = 0; j <= 27; j++) {
      const a = 2 * pi * j / 28;
      const r = R * (1 + 0.18 * sin(a * 3 + ph) + 0.08 * sin(a * 9 + ph * 2));
      pts.push([cx + r * cos(a) * 0.8, max(0, cy + r * sin(a) * 1.1)]);
    }
    fill(pts, tone(rng.range(0.46, 0.56)));
    if (fine()) {
      for (let i = 1; i <= 3; i++) {
        const a = rng.range(0, 2 * pi);
        ink.smooth([[cx + R * 0.2 * cos(a), cy + R * 0.2 * sin(a)], [cx + R * 0.55 * cos(a + 0.3), cy + R * 0.6 * sin(a + 0.3)], [cx + R * 0.8 * cos(a), cy + R * 0.9 * sin(a)]], false);
        ink.stroke(tone(0.38), 0.4, 0.6);
      }
    }
  }
};

function bubbles(rng, x, y, r, n) {
  for (let k = 1; k <= n; k++) {
    const rr = r * (1 - 0.06 * k) * rng.range(0.6, 1.1);
    const by = y + (k - 1) * r * 2.6 * rng.range(0.8, 1.2);
    const bx = x + rng.sym(r * 0.6) + 0.15 * sin(k * 1.3);
    ink.circle(bx, by, rr); ink.stroke(tone(0.45), max(0.3, rr * 6), 0.8);
    ink.circle(bx - rr * 0.35, by + rr * 0.35, rr * 0.25); ink.fill(white, 0.9);
  }
}

// ---------------------------------------------------------------- the open water's animals (SW)
// rigs (by marginalia-partner): each fish kind a build of its own on a swimming spine with fins as ray
// fans; moon jellies and sea nettles; the by-the-wind sailor; a jointed shrimp
const SW = (function () {
  const S_ = {};
  const lifted = () => ink.get_lift() < 0.3;
  const area = (p) => { let s = 0; for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length]; s = s + a[0] * b[1] - b[0] * a[1]; } return s; };
  const ccw = (p) => { if (area(p) >= 0) return p; const r = []; for (let i = p.length - 1; i >= 0; i--) r.push(p[i]); return r; };
  function sellipse(cx, cy, rx, ry, n, a0) {
    const out = [], ca = cos(a0 || 0), sa = sin(a0 || 0);
    const N = nil(n) ? 16 : n;
    for (let k = 0; k <= N - 1; k++) { const a = 2 * pi * k / N; const x = rx * cos(a), y = ry * sin(a); out.push([cx + x * ca - y * sa, cy + x * sa + y * ca]); }
    return out;
  }
  function profile(t) {
    return function (v) {
      for (let i = 1; i < t.length; i++) {
        if (v <= t[i][0]) { let f = (v - t[i - 1][0]) / (t[i][0] - t[i - 1][0]); f = f * f * (3 - 2 * f); return lerp(t[i - 1][1], t[i][1], f); }
      }
      return t[t.length - 1][1];
    };
  }
  S_._curve = function (pts) {
    const c = ink.catmull(pts, 10);
    const s = [0];
    for (let i = 1; i < c.length; i++) s[i] = s[i - 1] + sqrt(Math.pow(c[i][0] - c[i - 1][0], 2) + Math.pow(c[i][1] - c[i - 1][1], 2));
    const T = s[c.length - 1];
    return function (v) {
      const t = clamp(v, 0, 1) * T;
      let lo = 0, hi = c.length - 1;
      while (hi - lo > 1) { const m = floor((lo + hi) / 2); if (s[m] <= t) lo = m; else hi = m; }
      const f = (t - s[lo]) / max(1e-9, s[hi] - s[lo]);
      return [lerp(c[lo][0], c[hi][0], f), lerp(c[lo][1], c[hi][1], f)];
    };
  };
  const fillp = (pts, c, op) => { ink.smooth(pts, true); ink.fill(c, op); };

  const FISH = {
    senorita: { t0: 0.52, ped: -0.32,
      top: [[0, 0], [0.04, 0.028], [0.16, 0.058], [0.45, 0.068], [0.75, 0.054], [1, 0.03]],
      bot: [[0, 0.004], [0.05, 0.026], [0.2, 0.05], [0.5, 0.058], [0.8, 0.045], [1, 0.028]],
      dorsal: [[0.26, 0.88, 0.035, false]], anal: [0.56, 0.88, 0.03], tail: "truncate", th: 0.095, cl: 0.17,
      eye: [0.1, 0.022], mouth: 0.05, pect: 0.07 },
    garibaldi: { t0: 0.5, ped: -0.24,
      top: [[0, 0.0], [0.03, 0.07], [0.14, 0.17], [0.38, 0.225], [0.65, 0.19], [0.88, 0.1], [1, 0.06]],
      bot: [[0, 0.02], [0.05, 0.08], [0.22, 0.16], [0.48, 0.19], [0.75, 0.14], [1, 0.06]],
      dorsal: [[0.22, 0.56, 0.045, true], [0.56, 0.92, 0.13, false]], anal: [0.6, 0.92, 0.12], tail: "forked", th: 0.17, cl: 0.18,
      eye: [0.12, 0.034], mouth: 0.05, pect: 0.11 },
    rockfish: { t0: 0.3, ped: -0.3,
      top: [[0, 0.0], [0.05, 0.075], [0.2, 0.15], [0.42, 0.165], [0.72, 0.115], [1, 0.05]],
      bot: [[0, 0.012], [0.06, 0.07], [0.3, 0.13], [0.55, 0.12], [1, 0.05]],
      dorsal: [[0.24, 0.6, 0.12, true, true], [0.61, 0.86, 0.085, false]], anal: [0.6, 0.82, 0.09, 3], tail: "truncate", th: 0.15, cl: 0.18,
      eye: [0.13, 0.043], mouth: 0.14, pect: 0.13, mottle: true },
    bass: { t0: 0.36, ped: -0.31,
      top: [[0, 0], [0.06, 0.05], [0.25, 0.12], [0.45, 0.13], [0.75, 0.09], [1, 0.045]],
      bot: [[0, 0.014], [0.08, 0.05], [0.35, 0.105], [0.6, 0.098], [1, 0.045]],
      dorsal: [[0.26, 0.6, 0.11, true], [0.6, 0.86, 0.075, false]], anal: [0.6, 0.82, 0.075, 3], tail: "square", th: 0.14, cl: 0.17,
      eye: [0.12, 0.03], mouth: 0.16, pect: 0.11, blotch: true },
  };

  S_.fish = function (rng, kind, L) {
    const F = FISH[kind] || FISH.senorita;
    const top = profile(F.top), bot = profile(F.bot);
    const gt = rng.range(0.94, 1.08);
    const tp = (u) => top(u) * gt;
    const bt = (u) => bot(u) * gt;
    const bend = rng.sym(0.06);
    const t0 = F.t0 + rng.sym(0.03);
    ink.push(); ink.scale(L);
    const D = ink.unit();
    const fine = lifted() && D > 1.6, finer = lifted() && D > 3.5;
    const bp = (f) => f * D * CM;
    const S = (u) => { const x = lerp(0.5, F.ped, u); const q = max(0, u - 0.3); return [x, bend * q * q * 2]; };
    const T = (u) => { const [a, b] = S(clamp(u - 0.01, 0, 1)); const [c, d] = S(clamp(u + 0.01, 0, 1)); const dx = a - c, dy = b - d; const l = sqrt(dx * dx + dy * dy); return [dx / l, dy / l]; };
    const E = (u, side, k) => {
      const [x, y] = S(u); const [tx, ty] = T(u);
      const w = side > 0 ? tp(u) : bt(u);
      return [x - ty * w * k * side, y + tx * w * k * side];
    };
    const spine = (v) => S(1 - v);
    const body = ccw(ink.blade(spine, 36, (v) => tp(1 - v), (v) => bt(1 - v)).slice());
    const rays = [];
    function fin(u0, u1, h, side, spiny, notch, nspines) {
      const pts = [], n = spiny ? 10 : 8;
      for (let k = 0; k <= n; k++) {
        const t = k / n;
        const u = lerp(u0, u1, t);
        const [bx, by] = E(u, side, 0.86);
        const [tx, ty] = T(u);
        let hh = h * rng.range(0.93, 1.07);
        if (spiny) hh = hh * (notch ? (0.75 + 0.5 * sin(pi * min(1, t * 1.6))) * (1 - 0.45 * t) : (0.6 + 0.4 * sin(pi * min(1, t * 2.2 + 0.1))));
        else hh = hh * (0.35 + 0.65 * Math.pow(sin(pi * (0.15 + 0.85 * t)), 0.7));
        if (nspines && k > nspines && side < 0) hh = hh * 1.1;
        const nx = -ty * side, ny = tx * side;
        const px = bx + (nx * 0.92 - tx * 0.4) * hh, py = by + (ny * 0.92 - ty * 0.4) * hh;
        pts.push([px, py]);
        rays.push([bx, by, px, py]);
        if (spiny && k < n) {
          const u2 = lerp(u0, u1, t + 0.5 / n); const [mx, my] = E(u2, side, 0.86);
          pts.push([mx + (nx * 0.92 - tx * 0.4) * hh * 0.62, my + (ny * 0.92 - ty * 0.4) * hh * 0.62]);
        }
      }
      for (let k = 6; k >= 0; k--) pts.push(E(lerp(u0, u1, k / 6), side, 0.7));
      if (spiny) ink.smooth(pts, true, 0.35); else ink.smooth(pts, true, 0.9);
      ink.fill(tone(t0 - 0.06), 0.82);
    }
    function tailfin() {
      const [px, py] = S(1); const [tx, ty] = T(1);
      const nx = -ty, ny = tx;
      const cl = F.cl * rng.range(0.92, 1.06), th = F.th * rng.range(0.92, 1.08);
      const w = tp(1);
      const at = (a, b) => [px - tx * a + nx * b, py - ty * a + ny * b];
      let P;
      if (F.tail === "forked") P = [at(0, w), at(cl * 0.55, th * 0.75), at(cl * 1.02, th * 1.02), at(cl * 0.92, th * 0.55), at(cl * 0.55, 0), at(cl * 0.92, -th * 0.55), at(cl * 1.02, -th * 1.02), at(cl * 0.55, -th * 0.75), at(0, -w)];
      else if (F.tail === "square") P = [at(0, w), at(cl * 0.7, th * 0.85), at(cl, th), at(cl * 0.96, 0), at(cl, -th), at(cl * 0.7, -th * 0.85), at(0, -w)];
      else P = [at(0, w), at(cl * 0.7, th * 0.9), at(cl * 1.02, th * 0.75), at(cl * 1.05, 0), at(cl * 1.02, -th * 0.75), at(cl * 0.7, -th * 0.9), at(0, -w)];
      ink.smooth(P, true, F.tail === "forked" ? 0.7 : 0.55); ink.fill(tone(t0 - 0.06), 0.85);
      for (let k = 0; k <= 8; k++) { const b = lerp(-0.9, 0.9, k / 8); const q = at(cl * (F.tail === "forked" ? (0.6 + 0.4 * abs(b)) : 0.95), th * b); rays.push([px, py, q[0], q[1]]); }
      return P;
    }
    tailfin();
    for (const d of F.dorsal) fin(d[0], d[1], d[2], 1, d[3], d[4]);
    const a = F.anal;
    fin(a[0], a[1], a[2], -1, false, false, a[3]);
    const [pvx, pvy] = E(0.3, -1, 0.9);
    fillp([[pvx + 0.02, pvy], [pvx - 0.07, pvy - F.pect * 0.6], [pvx - 0.05, pvy + 0.01]], tone(t0 - 0.08), 0.85);
    if (fine) {
      for (const r of rays) { ink.moveto(r[0], r[1]); ink.lineto(r[2], r[3]); }
      ink.stroke(tone(t0 - 0.2), bp(0.0028), 0.55);
    }
    ink.smooth(body, true); ink.stroke(tone(t0 - 0.2), bp(0.008));
    ink.smooth(body, true); ink.fill(tone(t0));
    ink.smooth(body, true); ink.clip();
    ink.smooth(ink.blade(spine, 24, (v) => tp(1 - v) * 1.1, (v) => -tp(1 - v) * 0.25), true); ink.fill(tone(t0 - 0.12), 0.55);
    ink.smooth(ink.blade(spine, 24, (v) => -bt(1 - v) * 0.15, (v) => bt(1 - v) * 1.1), true); ink.fill(white, kind === "garibaldi" ? 0.12 : 0.42);
    if (F.mottle) {
      for (let i = 1; i <= 9; i++) { const u = rng.range(0.25, 0.95); const [x, y] = E(u, 1, rng.range(-0.3, 0.7)); ink.smooth(ink.blob(rng, x, y, tp(u) * 0.35, tp(u) * 0.25, 0.3, 8), true); ink.fill(tone(t0 - 0.14), 0.6); }
      for (let i = 1; i <= 5; i++) { const u = rng.range(0.3, 0.9); const [x, y] = E(u, -1, rng.range(0.1, 0.6)); ink.circle(x, y, bt(u) * 0.16); ink.fill(tone(t0 + 0.25), 0.4); }
    }
    if (F.blotch) {
      for (let row = 1; row <= 2; row++) {
        for (let k = 1; k <= 6; k++) {
          const u = 0.24 + 0.115 * k + (row === 2 ? 0.05 : 0) + rng.sym(0.015);
          const [x, y] = E(u, 1, row === 1 ? 0.5 : 0.05);
          const r = tp(u) * 0.2;
          ink.smooth([[x - r, y - r * 0.8], [x + r, y - r * 0.9], [x + r * 1.05, y + r * 0.8], [x - r * 0.9, y + r]], true, 0.6);
        }
      }
      ink.fill(tone(t0 + 0.32), 0.6);
    }
    if (kind === "senorita") {
      const [x, y] = S(0.95);
      ink.smooth(sellipse(x, y, 0.03, tp(0.95) * 0.95, 12), true); ink.fill(tone(0.04));
    }
    if (finer) {
      for (let row = -2; row <= 3; row++) {
        for (let k = 1; k <= 13; k++) {
          const u = 0.3 + 0.052 * k + (((row % 2) + 2) % 2) * 0.026;
          if (u < 0.98) {
            const [x, y] = E(u, row >= 0 ? 1 : -1, abs(row) / 3.6);
            const r = tp(u) * 0.14;
            ink.moveto(x, y + r); ink.curveto(x - r, y + r * 0.6, x - r, y - r * 0.6, x, y - r);
          }
        }
      }
      ink.stroke(tone(t0 - 0.14), bp(0.0024), 0.45);
    }
    if (fine) {
      const ll = [];
      for (let k = 0; k <= 8; k++) ll.push(E(lerp(0.27, 0.98, k / 8), 1, 0.48 - 0.3 * k / 8));
      ink.smooth(ll, false); ink.stroke(tone(t0 - 0.16), bp(0.003), 0.6);
    }
    const lt = [];
    for (let k = 0; k <= 8; k++) lt.push(E(lerp(0.12, 0.85, k / 8), 1, 0.68));
    ink.smooth(lt, false); ink.stroke(white, bp(0.012), kind === "garibaldi" ? 0.25 : 0.2);
    const uo = F.eye[0] + 0.13;
    const o1 = E(uo, 1, 0.65), o2 = E(uo + 0.04, 1, 0.0), o3 = E(uo - 0.02, -1, 0.75);
    ink.smooth([o1, o2, o3], false); ink.stroke(tone(t0 - 0.2), bp(kind === "senorita" ? 0.005 : 0.007), 0.8);
    if (kind === "rockfish" && fine) {
      for (let k = 1; k <= 3; k++) { const [x, y] = E(uo - 0.04 + 0.01 * k, 1, 0.5 - 0.25 * k); ink.moveto(x, y); ink.lineto(x - 0.035, y - 0.005); }
      ink.stroke(tone(t0 - 0.2), bp(0.004), 0.8);
    }
    ink.smooth(body, true); ink.stroke(tone(t0 - 0.2), bp(0.005), 0.5);
    ink.unclip();
    {
      const [nx_, ny_] = S(0);
      const [mx, my] = E(F.mouth, -1, 0.1);
      ink.moveto(nx_ - 0.004, ny_ - 0.004); ink.lineto(mx, my); ink.stroke(tone(t0 - 0.28), bp(kind === "senorita" ? 0.006 : 0.009));
      if (kind === "bass" || kind === "rockfish") {
        const [jx, jy] = E(0.02, -1, 0.6);
        fillp([[nx_ + 0.008, ny_ - 0.006], [jx, jy], [mx, my - 0.01], [mx + 0.02, my + 0.004]], tone(t0 - 0.04));
      }
    }
    {
      const [px, py] = E(F.eye[0] + 0.16, -1, 0.25);
      const [tx, ty] = T(F.eye[0] + 0.16);
      const l = F.pect * rng.range(0.9, 1.1);
      const a2 = rng.range(-0.5, -0.15);
      const P = [[px, py]];
      for (let k = 0; k <= 6; k++) {
        const an = a2 + (k - 3) * 0.12;
        const dx = -tx * cos(an) + ty * sin(an), dy = -ty * cos(an) - tx * sin(an);
        P.push([px + dx * l * (0.8 + 0.2 * sin(pi * k / 6)), py + dy * l * (0.8 + 0.2 * sin(pi * k / 6))]);
      }
      ink.smooth(P, true, 0.8); ink.fill(tone(t0 - 0.02), 0.8);
      if (fine) { for (let k = 1; k < P.length - 1; k++) { ink.moveto(px, py); ink.lineto(P[k][0], P[k][1]); } ink.stroke(tone(t0 - 0.18), bp(0.0024), 0.5); }
    }
    {
      const [ex, ey] = E(F.eye[0], 1, 0.32);
      const r = F.eye[1];
      if (D * r > 0.05) { ink.circle(ex, ey, r); ink.fill(tone(kind === "garibaldi" ? 0.3 : 0.82)); }
      ink.circle(ex + r * 0.08, ey, r * (D * r > 0.05 ? 0.62 : 0.8)); ink.fill(tone(0.03));
      ink.circle(ex - r * 0.18, ey + r * 0.22, r * 0.2); ink.fill(white, 0.9);
    }
    ink.pop();
  };

  S_.jelly = function (rng, s, cur) {
    const nettle = rng.chance(0.5);
    if (nil(cur)) cur = 1;
    ink.push(); ink.scale(s);
    const D = ink.unit();
    const fine = lifted() && D > 0.9;
    const bp = (f) => f * D * CM;
    const pulse = rng.range(0.85, 1.15);
    const W = 0.5 / Math.pow(pulse, 0.3), H = (nettle ? 0.4 : 0.28) * pulse;
    const lean = rng.sym(8) * pi / 180;
    function bellpts(k) {
      const out = [];
      for (let j = 0; j <= 20; j++) { const a = pi * j / 20; out.push([W * k * cos(a), H * k * Math.pow(sin(a), nettle ? 0.6 : 0.8)]); }
      const nl = nettle ? 16 : 24;
      for (let j = 1; j <= nl - 1; j++) { const t = j / nl; out.push([lerp(-W, W, t) * k, -0.025 * abs(sin(t * pi * nl / 2)) * k]); }
      return out;
    }
    const tent = tone(nettle ? 0.42 : 0.55);
    const nt = nettle ? 18 : 30;
    for (let k = 1; k <= nt; k++) {
      const x0 = lerp(-W * 0.95, W * 0.95, (k - 0.5) / nt);
      const Lt = nettle ? rng.range(0.55, 0.9) : rng.range(0.12, 0.28);
      const pts = [];
      for (let j = 0; j <= 6; j++) { const t = j / 6; pts.push([x0 - cur * Lt * 0.35 * t * t + 0.025 * sin(t * 7 + k), -0.02 - Lt * t]); }
      ink.smooth(pts, false);
    }
    ink.stroke(tent, bp(nettle ? 0.004 : 0.003), 0.75);
    const na = 4;
    for (let k = 1; k <= na; k++) {
      const x0 = lerp(-W * 0.22, W * 0.22, (k - 0.5) / na);
      const La = nettle ? rng.range(0.6, 0.95) : rng.range(0.22, 0.32);
      const ph = rng.range(0, 2 * pi);
      const spine = (v) => [x0 - cur * La * 0.3 * v * v + (nettle ? 0.05 : 0.02) * sin(v * 9 + ph) * v, -0.03 - La * v];
      const wf = (v) => (nettle ? 0.045 : 0.05) * (1 - 0.7 * v);
      const frill = fine ? (v, sd) => 0.008 * sin(v * 26 + sd * 2 + ph) : undefined;
      const P = ink.blade(spine, 28, wf, wf, frill);
      ink.smooth(P, true); ink.fill(tone(nettle ? 0.5 : 0.6), 0.75);
      if (fine) { const mid = []; for (let j = 0; j <= 8; j++) mid.push(spine(j / 8)); ink.smooth(mid, false); ink.stroke(tone(0.4), bp(0.003), 0.6); }
    }
    ink.push(); ink.rotate(lean * 180 / pi * -cur);
    ink.smooth(sellipse(0, -0.01, W * 0.8, 0.05, 16), true); ink.fill(tone(0.45), 0.5);
    const bell = ccw(bellpts(1));
    ink.smooth(bell, true); ink.stroke(tone(0.42), bp(0.006), 0.7);
    ink.smooth(bell, true); ink.fill(tone(nettle ? 0.62 : 0.74), 0.72);
    ink.smooth(bell, true); ink.clip();
    if (nettle) {
      for (let k = 1; k <= 15; k++) {
        const t = (k - 0.5) / 15;
        const x0 = lerp(-W, W, t);
        ink.moveto(x0, -0.02); ink.curveto(x0 * 0.9, H * 0.5, x0 * 0.5, H * 0.9, x0 * 0.2, H * 1.05);
      }
      ink.stroke(tone(0.38), bp(0.02), 0.45);
    } else {
      for (let k = 1; k <= 4; k++) {
        const cx = lerp(-W * 0.55, W * 0.55, (k - 0.5) / 4);
        ink.smooth(sellipse(cx, H * 0.38, W * 0.12, H * 0.2, 14), true); ink.stroke(tone(0.4), bp(0.012), 0.75);
      }
      if (fine) { for (let k = 1; k <= 12; k++) { const t = (k - 0.5) / 12; const x0 = lerp(-W, W, t); ink.moveto(x0, 0); ink.lineto(x0 * 0.35, H * 0.92); } ink.stroke(tone(0.55), bp(0.003), 0.5); }
    }
    ink.smooth(ink.blade((v) => { const a = pi * (0.85 - 0.5 * v); return [W * 0.82 * cos(a), H * 0.82 * Math.pow(sin(a), 0.7)]; }, 12, () => 0.03, () => 0.03), true);
    ink.fill(white, 0.45);
    ink.smooth(bell, true); ink.stroke(white, bp(0.01), 0.35);
    ink.unclip();
    ink.pop();
    ink.pop();
  };

  S_.sailor = function (rng, s) {
    ink.push(); ink.scale(s);
    const D = ink.unit();
    const fine = lifted() && D > 0.6;
    const bp = (f) => f * D * CM;
    const tilt = rng.sym(0.06);
    for (let k = 1; k <= 14; k++) {
      const x = lerp(-0.4, 0.4, (k - 0.5) / 14);
      ink.moveto(x, -0.04);
      const lx = x + rng.sym(0.03), ly = -rng.range(0.12, 0.2);
      ink.lineto(lx, ly);
    }
    ink.stroke(tone(0.25), bp(0.012), 0.85);
    const fl = sellipse(0, 0, 0.5, 0.13, 22, tilt);
    ink.smooth(fl, true); ink.stroke(tone(0.12), bp(0.012));
    ink.smooth(fl, true); ink.fill(tone(0.22));
    ink.smooth(fl, true); ink.clip();
    ink.smooth(sellipse(0, 0.02, 0.4, 0.085, 20, tilt), true); ink.fill(tone(0.4), 0.8);
    if (fine) { for (let k = 1; k <= 3; k++) ink.smooth(sellipse(0, 0.02, 0.4 - 0.1 * k, 0.085 - 0.02 * k, 18, tilt), true); ink.stroke(tone(0.62), bp(0.008), 0.8); }
    ink.smooth(sellipse(0, -0.11, 0.5, 0.05, 18), true); ink.fill(tone(0.12), 0.6);
    ink.unclip();
    const x0 = -0.22, x1 = 0.16;
    const h = rng.range(0.5, 0.62);
    const top = [[x0, 0.02], [x0 + 0.06, h * 0.35], [-0.06, h * 0.82], [0.0, h], [0.035, h * 0.8], [0.09, h * 0.35], [x1, 0.03]];
    const sail = top.slice();
    sail.push([0.0, 0.05]);
    ink.smooth(sail, true, 0.7); ink.fill(tone(0.84), 0.5);
    ink.smooth(top, false);
    ink.stroke(tone(0.35), bp(0.008), 0.9);
    if (fine) {
      for (let k = 1; k <= 3; k++) { const t = k / 4; ink.moveto(lerp(x0, x1, t), 0.03); ink.curveto(lerp(x0, x1, t) * 0.8, h * 0.4, lerp(-0.05, 0.03, t), h * 0.7, lerp(-0.04, 0.03, t), h * 0.85); }
      ink.stroke(tone(0.5), bp(0.004), 0.6);
    }
    ink.pop();
  };

  S_.shrimp = function (rng, s) {
    ink.push(); ink.scale(s);
    const D = ink.unit();
    const fine = lifted() && D > 0.6;
    const bp = (f) => f * D * CM;
    const t0 = rng.range(0.46, 0.56);
    const curl = rng.range(1.7, 2.3);
    const c = (curl - 1.7) / 0.6;
    const spine = S_._curve([[0.13, 0.15], [-0.04, 0.165], [-0.19, 0.155], [-0.31, 0.11], [-0.39 - 0.02 * c, 0.03 - 0.03 * c], [-0.39 + 0.02 * c, -0.05 - 0.03 * c]]);
    const hw = (v) => (0.045 + 0.045 * Math.pow(min(1, v * 5), 0.5)) * Math.pow(1 - v, 0.6) + 0.02;
    const at = (v, k) => { const [x, y] = spine(v); const [x2, y2] = spine(min(1, v + 0.01)); const dx = x2 - x, dy = y2 - y; const l = sqrt(dx * dx + dy * dy) + 1e-9; return [x + dy / l * hw(v) * k, y - dx / l * hw(v) * k, dx / l, dy / l]; };
    const legc = tone(t0 - 0.08);
    for (let k = 1; k <= 5; k++) {
      const [x0, y0] = at(0.04 + 0.05 * k, -0.85);
      const kx = x0 + 0.03 - 0.01 * k, ky = y0 - 0.06;
      ink.moveto(x0, y0); ink.lineto(kx, ky); ink.lineto(kx + 0.05 - 0.01 * k, ky - 0.065);
    }
    ink.stroke(legc, bp(0.008), 0.9);
    for (let k = 1; k <= 4; k++) { const [x0, y0, tx, ty] = at(0.36 + 0.1 * k, -0.9); ink.moveto(x0, y0); ink.lineto(x0 - ty * 0.05 - tx * 0.02, y0 + tx * 0.05 - ty * 0.02); }
    ink.stroke(legc, bp(0.01), 0.8);
    let [ex, ey] = at(1, 0);
    const [qx, qy] = at(0.96, 0);
    let tx = ex - qx, ty = ey - qy;
    const tl = sqrt(tx * tx + ty * ty) + 1e-9;
    tx = tx / tl; ty = ty / tl;
    ex = ex + tx * 0.008; ey = ey + ty * 0.008;
    for (const sd of [-1, 0, 1]) {
      const ax = tx * 0.2 + sd * -ty * 0.075, ay = ty * 0.2 + sd * tx * 0.075;
      fillp([[ex, ey], [ex + ax - ty * 0.035, ey + ay + tx * 0.035], [ex + ax * 1.08, ey + ay * 1.08], [ex + ax + ty * 0.035, ey + ay - tx * 0.035]], tone(t0 - 0.04), 0.9);
    }
    const body = ccw(ink.blade(spine, 30, hw, hw).slice());
    const ros = [[0.06, 0.22], [0.36, 0.215], [0.3, 0.2], [0.12, 0.15]];
    ink.smooth(body, true); ink.poly(ros, true); ink.stroke(tone(t0 - 0.2), bp(0.012));
    ink.smooth(body, true); ink.poly(ros, true); ink.fill(tone(t0));
    ink.smooth(body, true); ink.clip();
    ink.smooth(ink.blade(spine, 20, (v) => hw(v) * 1.1, (v) => -hw(v) * 0.3), true); ink.fill(tone(t0 - 0.1), 0.5);
    ink.smooth(ink.blade(spine, 20, (v) => -hw(v) * 0.2, (v) => hw(v) * 1.1), true); ink.fill(white, 0.3);
    for (let k = 1; k <= 6; k++) {
      const v = 0.36 + 0.095 * (k - 1);
      const [a1, b1] = at(v, 1.1), [a2, b2] = at(v + 0.02, 0), [a3, b3] = at(v, -1.1);
      ink.moveto(a1, b1); ink.curveto(a2, b2, a2, b2, a3, b3);
    }
    ink.stroke(tone(t0 - 0.2), bp(0.006), 0.8);
    if (fine) {
      for (const k of [0.55, 0.05, -0.45]) { const ln = []; for (let j = 0; j <= 10; j++) { const p = at(0.02 + 0.09 * j, k); ln.push([p[0], p[1]]); } ink.smooth(ln, false); }
      ink.stroke(tone(t0 - 0.22), bp(0.008), 0.55);
    }
    ink.smooth(sellipse(-0.02, 0.2, 0.12, 0.03, 12), true); ink.fill(white, 0.4);
    ink.unclip();
    ink.moveto(0.1, 0.18); ink.lineto(0.13, 0.215); ink.stroke(tone(t0 - 0.15), bp(0.012));
    ink.circle(0.135, 0.22, 0.026); ink.fill(tone(0.04));
    if (fine) { ink.circle(0.128, 0.227, 0.008); ink.fill(white, 0.9); }
    const w1 = rng.sym(0.08);
    ink.moveto(0.12, 0.16); ink.curveto(0.35, 0.36 + w1, 0.55, 0.34, 0.72, 0.1 + w1);
    ink.moveto(0.13, 0.18); ink.curveto(0.32, 0.45, 0.52, 0.5 - w1, 0.7, 0.42 - w1);
    ink.stroke(tone(t0 - 0.12), bp(0.005), 0.9);
    ink.moveto(0.15, 0.19); ink.curveto(0.25, 0.28, 0.32, 0.3, 0.4, 0.28);
    ink.moveto(0.15, 0.19); ink.curveto(0.24, 0.25, 0.32, 0.25, 0.38, 0.22);
    ink.stroke(tone(t0 - 0.12), bp(0.006), 0.9);
    ink.pop();
  };
  return S_;
})();
M.fish = SW.fish; M.jelly = SW.jelly; M.sailor = SW.sailor; M.shrimp = SW.shrimp;

// ---------------------------------------------------------------- the seafloor's animals (SF)
// a red rock crab head on, ochre and bat stars, giant green and strawberry anemones, a Kellet's whelk,
// a skate's egg case, a round spiny urchin (by marginalia-partner)
const SF = (function () {
  const S_ = {};
  const atan = Math.atan2;
  const area = (p) => { let s = 0; for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length]; s = s + a[0] * b[1] - b[0] * a[1]; } return s; };
  const ccw = (p) => { if (area(p) >= 0) return p; const r = []; for (let i = p.length - 1; i >= 0; i--) r.push(p[i]); return r; };
  function ellipse(cx, cy, rx, ry, n, a0) {
    const out = [], ca = cos(a0 || 0), sa = sin(a0 || 0);
    const N = nil(n) ? 16 : n;
    for (let k = 0; k <= N - 1; k++) { const a = 2 * pi * k / N; const x = rx * cos(a), y = ry * sin(a); out.push([cx + x * ca - y * sa, cy + x * sa + y * ca]); }
    return out;
  }
  // detail from the size on the page: [D cm, mid, fine, bp(f)]
  function sizing(s) {
    const D = ink.unit() * s;
    const lift = ink.get_lift();
    return [D, D > 0.55 && lift < 0.5, D > 1.8 && lift < 0.3, (f) => max(0.15, f * ink.unit() * CM)];
  }
  const limb = (pts, w0, w1) => ccw(ink.ribbon(pts.length > 2 ? ink.catmull(pts, 6) : pts, (u) => lerp(w0, w1, u)));
  function solid(shapes, c, edge, w) {
    for (const p of shapes) ink.smooth(p, true);
    ink.stroke(edge, w * 2);
    for (const p of shapes) ink.smooth(p, true);
    ink.fill(c);
  }
  function clipto(shapes) { for (const p of shapes) ink.smooth(p, true); ink.clip(); }

  // ---------------------------------------------------------------- crab
  S_.crab = function (rng, s) {
    const [, mid, fine, bp] = sizing(s);
    const W = s * 0.5, Hs = s * 0.3;
    const by = s * rng.range(0.28, 0.36);
    const t0 = rng.range(0.26, 0.34);
    const raised = rng.chance(0.55);
    const edge = tone(t0 - 0.16);
    for (let k = 4; k >= 1; k--) {
      const u = (k - 1) / 3;
      const legs = [];
      for (const sd of [-1, 1]) {
        const j = rng.sym(0.06);
        const c0 = [sd * W * lerp(0.5, 0.8, u), by + Hs * 0.15];
        const kn = [sd * W * (lerp(1.05, 1.55, u) + j), by + Hs * lerp(0.95, 0.5, u) + s * rng.sym(0.03)];
        const an = [sd * W * (lerp(1.45, 2.05, u) + j), by * lerp(0.6, 0.45, u)];
        const tp = [sd * W * (lerp(1.55, 2.2, u) + j * 1.3), 0];
        legs.push(limb([c0, [lerp(c0[0], kn[0], 0.5), lerp(c0[1], kn[1], 0.6)], kn], s * 0.09, s * 0.075));
        legs.push(limb([kn, [lerp(kn[0], an[0], 0.5) + sd * s * 0.02, lerp(kn[1], an[1], 0.5)], an], s * 0.07, s * 0.052));
        legs.push(limb([an, tp], s * 0.05, s * 0.006));
        legs.push(ellipse(kn[0], kn[1], s * 0.045, s * 0.04, 10));
      }
      solid(legs, tone(t0 - lerp(0.0, 0.08, u)), edge, bp(0.012));
      if (mid) {
        for (const sd of [-1, 1]) { ink.moveto(sd * W * lerp(0.65, 0.95, u), by + Hs * 0.35); ink.lineto(sd * W * lerp(1.0, 1.5, u), by + Hs * lerp(1.0, 0.56, u)); }
        ink.stroke(white, bp(0.018), 0.28);
      }
    }
    let shell = [];
    const nt = 5;
    for (let k = 0; k <= 40; k++) {
      const a = pi * k / 40;
      let x = W * cos(a), y = Hs * Math.pow(sin(a), 0.75);
      const side = abs(cos(a));
      if (side > 0.35 && mid) {
        const q = (side - 0.35) / 0.65 * nt;
        const f = q - floor(q);
        const bump = (f < 0.5 ? f / 0.5 : (1 - f) / 0.5) * 0.06;
        x = x * (1 + bump); y = y * (1 + bump * 0.6);
      }
      shell.push([x, by + y]);
    }
    shell.push([-W * 0.85, by - Hs * 0.12]);
    shell.push([0, by - Hs * 0.22]);
    shell.push([W * 0.85, by - Hs * 0.12]);
    shell = ccw(shell);
    const claws = [], tips = [];
    const big = rng.chance(0.5) ? 1 : -1;
    for (const sd of [-1, 1]) {
      const k = sd === big ? 1.12 : 0.95;
      const sh = [sd * W * 0.55, by + Hs * 0.05];
      let el, wr, ang;
      if (raised) {
        el = [sd * W * 1.05, by + Hs * 0.75];
        wr = [sd * W * 1.0, by + Hs * 1.55];
        ang = (90 + sd * 25) * pi / 180;
      } else {
        el = [sd * W * 0.95, by - Hs * 0.2];
        wr = [sd * W * 0.55, by - Hs * 0.35];
        ang = (sd > 0 ? 180 : 0) * pi / 180 + sd * 0.15;
      }
      const cx = cos(ang), cy = sin(ang);
      const pa = [wr[0] + cx * s * 0.2 * k, wr[1] + cy * s * 0.2 * k];
      claws.push(limb([sh, el], s * 0.12, s * 0.1));
      claws.push(limb([el, wr], s * 0.1, s * 0.11));
      claws.push(ellipse(el[0], el[1], s * 0.055, s * 0.05, 10));
      claws.push(ellipse((wr[0] + pa[0]) / 2, (wr[1] + pa[1]) / 2, s * 0.15 * k, s * 0.1 * k, 16, ang));
      const open = rng.range(0.25, 0.6);
      const nx = -cy * sd, ny = cx * sd;
      const f1 = [pa[0] + cx * s * 0.16 * k - nx * s * 0.02, pa[1] + cy * s * 0.16 * k - ny * s * 0.02];
      const f2 = [pa[0] + (cx * cos(open) + nx * sin(open)) * s * 0.17 * k, pa[1] + (cy * cos(open) + ny * sin(open)) * s * 0.17 * k];
      const b1 = [pa[0] - nx * s * 0.035, pa[1] - ny * s * 0.035];
      const b2 = [pa[0] + nx * s * 0.04, pa[1] + ny * s * 0.04];
      claws.push(limb([b1, [lerp(b1[0], f1[0], 0.55), lerp(b1[1], f1[1], 0.55)], f1], s * 0.075 * k, s * 0.012));
      claws.push(limb([b2, [lerp(b2[0], f2[0], 0.55), lerp(b2[1], f2[1], 0.55)], f2], s * 0.07 * k, s * 0.012));
      tips.push([f1, b1, cx, cy]); tips.push([f2, b2, cx, cy]);
    }
    solid([shell], tone(t0), edge, bp(0.012));
    clipto([shell]);
    for (let b = 1; b <= 3; b++) {
      const g = 1 - 0.22 * (b - 1);
      ink.smooth(ellipse(-W * 0.15, by + Hs * 0.95, W * 0.85 * g, Hs * 0.75 * g, 18), true); ink.fill(tone(t0 + 0.22), 0.28);
    }
    ink.poly([[-W * 1.2, by - Hs], [W * 1.2, by - Hs], [W * 1.2, by + Hs * 0.08], [-W * 1.2, by + Hs * 0.08]], true); ink.fill(tone(t0 - 0.12), 0.7);
    if (fine) {
      for (let i = 1; i <= 40; i++) { const a = rng.range(0.1, pi - 0.1), d = rng.range(0.25, 0.9); ink.circle(W * d * cos(a), by + Hs * d * Math.pow(sin(a), 0.75), s * 0.008); }
      ink.fill(tone(t0 + 0.3), 0.5);
    }
    ink.unclip();
    if (mid) {
      ink.moveto(-W * 0.7, by + Hs * 0.12); ink.curveto(-W * 0.3, by + Hs * 0.3, W * 0.3, by + Hs * 0.3, W * 0.7, by + Hs * 0.12);
      ink.stroke(tone(t0 - 0.14), bp(0.012), 0.8);
      ink.poly([[-W * 0.22, by + Hs * 0.08], [W * 0.22, by + Hs * 0.08], [W * 0.16, by - Hs * 0.15], [-W * 0.16, by - Hs * 0.15]], true);
      ink.fill(tone(t0 - 0.12), 0.9);
    }
    for (const sd of [-1, 1]) {
      const ex = sd * W * 0.2, ey = by + Hs * 0.62;
      ink.moveto(sd * W * 0.14, by + Hs * 0.22); ink.lineto(ex, ey); ink.stroke(tone(t0 - 0.06), max(0.35, bp(0.04)));
      ink.circle(ex, ey, s * 0.045); ink.fill(tone(0.04));
      if (mid) { ink.circle(ex - s * 0.013, ey + s * 0.014, s * 0.014); ink.fill(white, 0.9); }
    }
    if (mid) {
      for (const sd of [-1, 1]) { ink.moveto(sd * W * 0.05, by + Hs * 0.25); ink.lineto(sd * W * 0.08, by + Hs * 0.5); }
      ink.stroke(tone(t0 - 0.1), bp(0.012));
    }
    solid(claws, tone(t0 + 0.02), edge, bp(0.012));
    clipto(claws);
    for (const t of tips) {
      const f = t[0], b = t[1];
      ink.smooth(ellipse(lerp(b[0], f[0], 0.85), lerp(b[1], f[1], 0.85), s * 0.07, s * 0.05, 10, atan(f[1] - b[1], f[0] - b[0])), true);
    }
    ink.fill(tone(0.04));
    if (mid) {
      for (const t of tips) { ink.moveto(t[1][0] - t[2] * s * 0.12, t[1][1] - t[3] * s * 0.12 + s * 0.03); ink.lineto(t[1][0], t[1][1] + s * 0.03); }
      ink.stroke(white, bp(0.02), 0.3);
    }
    ink.unclip();
  };

  // ---------------------------------------------------------------- sea star
  S_.star = function (rng, r, t0) {
    const [, mid, fine, bp] = sizing(r);
    const bat = rng.chance(0.4);
    const n = (bat && rng.chance(0.2)) ? rng.pick([4, 6]) : 5;
    const a0 = rng.range(0, 2 * pi);
    const arms = [], shapes = [];
    for (let k = 0; k <= n - 1; k++) {
      const a = a0 + 2 * pi * k / n + rng.sym(0.12);
      const L = r * rng.range(0.85, 1.08);
      const curl = rng.sym(bat ? 0.15 : 0.4);
      const wb = r * (bat ? 0.36 : 0.18) * rng.range(0.9, 1.1);
      const spine = (u) => { const aa = a + curl * u * u; const d = L * u; return [d * cos(aa), d * sin(aa)]; };
      const hw = (u) => {
        let w = bat ? lerp(wb, r * 0.07, Math.pow(u, 0.8)) : lerp(wb, r * 0.045, Math.pow(u, 0.9));
        if (u > 0.86) w = w * sqrt(max(0, 1 - Math.pow((u - 0.86) / 0.14, 2)));
        return w;
      };
      shapes.push(ccw(ink.blade(spine, 24, hw, hw)));
      arms.push({ spine, hw, a, L });
    }
    const disc = ellipse(0, 0, r * (bat ? 0.48 : 0.24), r * (bat ? 0.48 : 0.24), 20);
    shapes.push(disc);
    solid(shapes, tone(t0), tone(t0 - 0.14), bp(0.01));
    clipto(shapes);
    for (const A of arms) {
      const ridge = ink.blade(A.spine, 16, (u) => A.hw(u) * 0.55, (u) => A.hw(u) * 0.05);
      ink.smooth(ridge, true); ink.fill(tone(t0 + 0.12), 0.55);
    }
    ink.smooth(ellipse(-r * 0.15, r * 0.15, r * 0.3, r * 0.3, 16), true); ink.fill(tone(t0 + 0.12), 0.5);
    if (bat) {
      for (const p of shapes) ink.smooth(p, true);
      ink.stroke(tone(t0 + 0.25), bp(0.025), 0.5);
    }
    if (mid && !bat) {
      const studs = [];
      for (const A of arms) {
        const rows = fine ? [-0.55, 0, 0.55] : [0];
        for (const v of rows) {
          const m = fine ? 9 : 5;
          for (let j = 1; j <= m; j++) {
            const u = (j - 0.3) / (m + 0.5);
            const [x, y] = A.spine(u);
            const [x2, y2] = A.spine(u + 0.01);
            const dx = x2 - x, dy = y2 - y, l = sqrt(dx * dx + dy * dy) + 1e-9;
            const w = A.hw(u) * v;
            studs.push([x - dy / l * w, y + dx / l * w, r * (fine ? 0.022 : 0.035) * (1 - 0.5 * u)]);
          }
        }
      }
      if (fine) {
        for (let i = 1; i < studs.length; i++) {
          const p = studs[i - 1], q = studs[i];
          if (Math.pow(p[0] - q[0], 2) + Math.pow(p[1] - q[1], 2) < Math.pow(r * 0.16, 2)) { ink.moveto(p[0], p[1]); ink.lineto(q[0], q[1]); }
        }
        ink.stroke(tone(t0 + 0.3), bp(0.008), 0.6);
      }
      for (const p of studs) ink.circle(p[0], p[1], p[2]);
      ink.fill(tone(min(0.95, t0 + 0.45)), 0.9);
      for (let k = 0; k <= 4; k++) { const a = a0 + 2 * pi * (k + 0.5) / 5; ink.circle(r * 0.13 * cos(a), r * 0.13 * sin(a), r * 0.03); }
      ink.fill(tone(min(0.95, t0 + 0.45)), 0.9);
    }
    if (mid && bat) {
      const m = fine ? 110 : 40;
      for (let i = 1; i <= m; i++) {
        const A = arms[rng.int(1, arms.length) - 1];
        const u = Math.pow(rng.range(0, 0.9), 0.8);
        const [x, y] = A.spine(u);
        const w = A.hw(u) * rng.sym(0.85);
        const [x2, y2] = A.spine(u + 0.01);
        const dx = x2 - x, dy = y2 - y, l = sqrt(dx * dx + dy * dy) + 1e-9;
        const px = x - dy / l * w, py = y + dx / l * w;
        const q = r * 0.025;
        ink.moveto(px - q, py); ink.curveto(px - q, py + q, px + q, py + q, px + q, py);
      }
      ink.stroke(tone(t0 - 0.12), bp(fine ? 0.008 : 0.014), 0.6);
    }
    ink.unclip();
    if (mid) {
      const a = a0 + pi / n;
      const x = r * (bat ? 0.2 : 0.12) * cos(a), y = r * (bat ? 0.2 : 0.12) * sin(a);
      if (bat) ink.in_accent(() => { ink.circle(x, y, r * 0.05); ink.fill(tone(0.45)); });
      else { ink.circle(x, y, r * 0.04); ink.fill(tone(min(0.95, t0 + 0.4))); }
    }
    if (fine) {
      for (const A of arms) {
        for (let q = -1; q <= 1; q++) {
          const [x, y] = A.spine(0.97);
          const a = A.a + q * 0.35;
          const l = r * rng.range(0.05, 0.09);
          ink.moveto(x, y); ink.lineto(x + l * cos(a), y + l * sin(a));
        }
      }
      ink.stroke(tone(t0 + 0.2), bp(0.012), 0.8);
    }
  };

  // ---------------------------------------------------------------- urchin
  S_.urchin = function (rng, r) {
    const [, mid, fine, bp] = sizing(r);
    const rt = r * 0.58;
    const lit = (dx, dy) => (dx * -0.55 + dy * 0.83 + 1) / 2;
    function ring(m, d0, tones, wb, k) {
      const bins = tones.map(() => []);
      for (let q = 1; q <= m; q++) {
        const a = 2 * pi * (q + k) / m + rng.sym(0.06);
        const dx = cos(a), dy = sin(a);
        const L = rt * rng.range(0.6, 0.8);
        const bx = rt * d0 * dx, by = rt * d0 * dy;
        const reach = rt * (1 - d0) + L * (d0 > 0.9 ? 1 : (0.35 + 0.65 * d0));
        const b = min(tones.length, 1 + floor(lit(dx, dy) * tones.length));
        bins[b - 1].push([bx + -dy * wb, by + dx * wb, bx + dx * reach, by + dy * reach, bx + dy * wb, by - dx * wb]);
      }
      bins.forEach((l, i) => {
        for (const t of l) ink.poly([[t[0], t[1]], [t[2], t[3]], [t[4], t[5]]], true);
        if (l.length > 0) ink.fill(tone(tones[i]));
      });
    }
    const m = mid ? (fine ? 80 : 54) : 34;
    ring(m, 0.95, [0.06, 0.1, 0.16], r * 0.03, 0.5);
    ink.circle(0, 0, rt); ink.fill(tone(0.1));
    ink.circle(0, 0, rt); ink.clip();
    for (let b = 1; b <= 3; b++) { ink.circle(-rt * 0.25, rt * 0.3, rt * (0.85 - 0.2 * b)); ink.fill(tone(0.32), 0.3); }
    ink.unclip();
    ring(floor(m * 0.75), 0.7, [0.12, 0.2, 0.32], r * 0.028, 0);
    ring(floor(m * 0.5), 0.4, [0.16, 0.26, 0.4], r * 0.026, 0.3);
    if (mid) {
      for (let i = 1; i <= (fine ? 24 : 12); i++) {
        const a = rng.range(0.35 * pi, 0.95 * pi);
        const d = rng.range(0.75, 1.25);
        ink.moveto(rt * d * cos(a), rt * d * sin(a)); ink.lineto(rt * (d + 0.25) * cos(a), rt * (d + 0.25) * sin(a));
      }
      ink.stroke(tone(0.55), bp(fine ? 0.01 : 0.018), 0.7);
    }
    if (fine) {
      const nf = rng.int(5, 9);
      for (let i = 1; i <= nf; i++) {
        const a = rng.range(-0.2, pi + 0.2);
        const L = r * rng.range(1.0, 1.15);
        const x1 = L * cos(a), y1 = L * sin(a);
        ink.moveto(rt * 0.9 * cos(a), rt * 0.9 * sin(a)); ink.curveto(L * 0.75 * cos(a + 0.1), L * 0.75 * sin(a + 0.1), L * 0.9 * cos(a - 0.06), L * 0.9 * sin(a - 0.06), x1, y1);
        ink.stroke(tone(0.62), bp(0.01), 0.75);
        ink.circle(x1, y1, r * 0.018); ink.fill(tone(0.72), 0.9);
      }
    }
    if (rng.chance(0.3)) {
      const x = rng.sym(rt * 0.3);
      const bl = ink.blade((u) => [x + lerp(-r * 0.3, r * 0.3, u), rt + r * 0.08 + r * 0.05 * sin(u * 5)], 14,
        (u) => r * 0.06 * sin(pi * u), (u) => r * 0.04 * sin(pi * u));
      ink.smooth(bl, true); ink.fill(tone(0.48));
    }
  };

  // ---------------------------------------------------------------- anemone
  function polyp(rng, x0, h, o, D, mid, fine, bp) {
    const yd = h * o.col;
    const rx = h * o.disc;
    const ry = rx * 0.3;
    const bw = rx * o.foot;
    const back = [], front = [];
    o.rings.forEach((R, i0) => {
      const ring = i0 + 1;
      const nn = fine ? R.n : max(4, floor(R.n * 0.5));
      for (let k = 1; k <= nn; k++) {
        const phi = 2 * pi * (k + ring * 0.37) / nn + rng.sym(0.08);
        const e = (R.e + rng.sym(10)) * pi / 180;
        const L = h * R.L * rng.range(0.8, 1.15);
        const bx = x0 + rx * R.at * cos(phi), by = yd + ry * R.at * sin(phi);
        const dx = cos(phi) * cos(e);
        const dy = sin(e) + sin(phi) * cos(e) * 0.3;
        const droop = o.droop * L;
        const tip = [bx + dx * L, by + dy * L - droop];
        const midp = [bx + dx * L * 0.55, by + dy * L * 0.6];
        const t = { pts: [[bx, by], midp, tip], w0: h * o.tw, w1: h * o.tw * o.taper, z: sin(phi), tip };
        if (sin(phi) > 0) back.push(t); else front.push(t);
      }
    });
    function draw(list, c, lit) {
      if (list.length === 0) return;
      const shapes = list.map((t) => limb(t.pts, t.w0, t.w1));
      solid(shapes, c, tone(o.t0 - 0.16), bp(0.008));
      if (o.knob) {
        for (const t of list) ink.circle(t.tip[0], t.tip[1], h * o.tw * 0.9);
        ink.fill(tone(lit ? 0.96 : 0.82));
      } else if (mid) {
        for (const t of list) {
          const p = t.pts;
          ink.moveto(lerp(p[0][0], p[2][0], 0.25), lerp(p[0][1], p[2][1], 0.25) + h * 0.008); ink.lineto(lerp(p[0][0], p[2][0], 0.85), lerp(p[0][1], p[2][1], 0.85) + h * 0.004);
        }
        ink.stroke(white, bp(o.tw * 0.35), lit ? 0.4 : 0.2);
      }
    }
    draw(back, tone(o.t0 + 0.04), false);
    let col = [];
    for (let k = 0; k <= 10; k++) { const u = k / 10; const w = lerp(bw, rx * 0.95, u) * (1 - 0.12 * sin(pi * u)); col.push([x0 - w, yd * u]); }
    for (let k = 10; k >= 0; k--) { const u = k / 10; const w = lerp(bw, rx * 0.95, u) * (1 - 0.12 * sin(pi * u)); col.push([x0 + w, yd * u]); }
    col = ccw(col);
    const disc = ellipse(x0, yd, rx, ry, 20);
    solid([col, disc], tone(o.t0), tone(o.t0 - 0.16), bp(0.008));
    clipto([col]);
    ink.poly([[x0 + rx * 0.15, -h], [x0 + rx * 2, -h], [x0 + rx * 2, yd + h], [x0 + rx * 0.15, yd + h]], true); ink.fill(tone(o.t0 - 0.1), 0.55);
    ink.poly([[x0 - rx * 2, -h], [x0 - rx * 0.55, -h], [x0 - rx * 0.55, yd + h], [x0 - rx * 2, yd + h]], true); ink.fill(tone(o.t0 + 0.12), 0.45);
    if (mid && o.warts) {
      for (let row = 1; row <= (fine ? 6 : 3); row++) {
        const y = yd * (row - 0.3) / (fine ? 6.4 : 3.4);
        for (let j = -3; j <= 3; j++) ink.circle(x0 + j * rx * 0.26 + (row % 2) * rx * 0.13, y, h * 0.012);
      }
      ink.fill(tone(o.t0 + 0.2), 0.7);
    }
    ink.unclip();
    ink.smooth(ellipse(x0, yd, rx * 0.92, ry * 0.85, 20), true); ink.fill(tone(o.disct));
    if (mid) {
      if (fine) {
        for (let k = 0; k <= 15; k++) { const a = 2 * pi * k / 16; ink.moveto(x0 + rx * 0.2 * cos(a), yd + ry * 0.2 * sin(a)); ink.lineto(x0 + rx * 0.85 * cos(a), yd + ry * 0.82 * sin(a)); }
        ink.stroke(tone(o.disct - 0.12), bp(0.005), 0.7);
      }
      ink.smooth(ellipse(x0, yd, rx * 0.2, ry * 0.25, 10), true); ink.fill(tone(o.t0 - 0.1));
    }
    draw(front, tone(o.t0 + 0.14), true);
  }
  S_.anemone = function (rng, h) {
    const [D, mid, fine, bp] = sizing(h);
    if (rng.chance(0.35)) {
      const n = rng.int(2, 4);
      const xs = [];
      for (let k = 1; k <= n; k++) xs.push(lerp(-h * 0.35, h * 0.35, (k - 0.5) / n) + rng.sym(h * 0.06));
      for (let k = 1; k <= n; k++) {
        const hk = h * rng.range(0.38, 0.55);
        polyp(rng, xs[k - 1], hk, { col: 0.5, disc: 0.38, foot: 0.85, droop: 0.05, tw: 0.035, taper: 0.6, knob: true, warts: false, t0: 0.42, disct: 0.7,
          rings: [{ n: 14, at: 1.0, e: 25, L: 0.42 }, { n: 10, at: 0.65, e: 55, L: 0.34 }] }, ink.unit() * hk, mid, fine, bp);
      }
    } else {
      polyp(rng, 0, h, { col: 0.5, disc: 0.33, foot: 1.05, droop: 0.03, tw: 0.07, taper: 0.32, knob: false, warts: true, t0: rng.range(0.3, 0.38), disct: 0.62,
        rings: [{ n: 16, at: 1.0, e: 22, L: 0.34 }, { n: 13, at: 0.8, e: 48, L: 0.3 }, { n: 10, at: 0.6, e: 72, L: 0.24 }] }, D, mid, fine, bp);
    }
  };

  // ---------------------------------------------------------------- whelk
  S_.whelk = function (rng, s) {
    const [, mid, fine, bp] = sizing(s);
    const tilt = rng.range(0.35, 0.6);
    const ax = cos(pi - tilt), ay = sin(pi - tilt);
    const nx = -ay, ny = ax;
    const P = (u, v) => [(u * ax + v * nx) * s, (u * ay + v * ny) * s];
    function curve3(u1, v1, u2, v2, u3, v3) { const a = P(u1, v1), b = P(u2, v2), c = P(u3, v3); ink.curveto(a[0], a[1], b[0], b[1], c[0], c[1]); }
    const up = ny > 0 ? 1 : -1;
    const t0 = rng.range(0.46, 0.56);
    const g = rng.range(0.74, 0.8);
    const wh = [{ lo: -0.3, hi: 0.06, w: 0.24 * rng.range(0.93, 1.07) }];
    let u = 0.06, h = 0.12, w = 0.17;
    while (u < 0.49) {
      const hi = min(0.5, u + h);
      wh.push({ lo: u, hi, w });
      u = hi; h = h * g; w = w * g;
    }
    function shape(i, t) {
      const q = wh[i];
      if (i === 0) {
        if (t < 0.72) return lerp(0.08, q.w, Math.pow(sin(pi / 2 * t / 0.72), 0.8));
        return q.w * (1 - (t - 0.72) / 0.28 * 0.3);
      }
      if (t < 0.7) return q.w * (0.78 + 0.22 * sin(pi / 2 * t / 0.7));
      return q.w * (1 - (t - 0.7) / 0.3 * 0.24);
    }
    function hw(uu) {
      if (uu < -0.3) return lerp(0.03, 0.08, Math.pow((uu + 0.5) / 0.2, 1.4));
      for (let i = 0; i < wh.length; i++) { const q = wh[i]; if (uu <= q.hi) return shape(i, (uu - q.lo) / (q.hi - q.lo)); }
      return 0.005;
    }
    const bend = rng.sym(0.04);
    let out = [];
    const N = 80;
    const knob = (uu) => {
      for (const q of wh) {
        const t = (uu - q.lo) / (q.hi - q.lo);
        if (t >= 0 && t <= 1) return (t > 0.6 && t < 0.84) ? q.w * 0.035 * sin(pi * (t - 0.6) / 0.24) : 0;
      }
      return 0;
    };
    for (let k = 0; k <= N; k++) {
      const uu = lerp(-0.5, 0.5, k / N);
      const off = uu < -0.3 ? bend * Math.pow((-0.3 - uu) / 0.2, 2) : 0;
      out.push(P(uu, off + hw(uu) + (mid ? knob(uu) : 0)));
    }
    for (let k = N - 1; k >= 1; k--) {
      const uu = lerp(-0.5, 0.5, k / N);
      const off = uu < -0.3 ? bend * Math.pow((-0.3 - uu) / 0.2, 2) : 0;
      out.push(P(uu, off - hw(uu) * 0.96 - (mid ? knob(uu) : 0)));
    }
    out = ccw(out);
    solid([out], tone(t0), tone(t0 - 0.3), bp(0.012));
    clipto([out]);
    ink.poly([P(-0.6, -up * 0.02), P(0.6, -up * 0.02), P(0.6, -up * 0.5), P(-0.6, -up * 0.5)], true); ink.fill(tone(t0 - 0.16), 0.6);
    for (let b = 1; b <= 2; b++) {
      ink.poly([P(-0.6, up * (0.06 + 0.06 * b)), P(0.6, up * (0.06 + 0.06 * b)), P(0.6, up * 0.5), P(-0.6, up * 0.5)], true); ink.fill(tone(t0 + 0.2), 0.35);
    }
    const sl = 0.035;
    for (const q of wh) {
      const w0 = hw(q.hi - 0.001) * 1.1;
      ink.moveto(...P(q.hi + sl, -w0)); curve3(q.hi + sl * 0.3, -w0 * 0.3, q.hi - sl * 0.3, w0 * 0.3, q.hi - sl, w0);
    }
    ink.stroke(tone(t0 - 0.3), bp(0.012), 0.9);
    if (mid) {
      const ph = rng.range(0, 2 * pi);
      wh.forEach((q, i0) => {
        const i = i0 + 1;
        const uu = lerp(q.lo, q.hi, 0.72);
        const m = 9;
        for (let j = 0; j <= m - 1; j++) {
          const a = ph + 2 * pi * j / m + i * 0.9;
          if (cos(a) > 0.15) {
            const v = sin(a) * hw(uu) * 0.95;
            const [ku, kv] = P(uu - v * 0.12, v);
            ink.smooth(ellipse(ku, kv, q.w * s * 0.1, q.w * s * 0.13, 10, tilt), true); ink.fill(tone(t0 + 0.28), 0.85);
            const [du, dv] = P(uu - v * 0.12 - q.w * 0.12, v);
            ink.circle(du, dv, q.w * s * 0.05); ink.fill(tone(t0 - 0.2), 0.6);
          }
        }
      });
      const nc = fine ? 9 : 4;
      for (let k = 1; k <= nc; k++) {
        const uu = lerp(-0.28, 0.02, k / (nc + 1));
        const w0 = hw(uu) * 1.1;
        ink.moveto(...P(uu + sl, -w0)); curve3(uu + sl * 0.3, -w0 * 0.3, uu - sl * 0.3, w0 * 0.3, uu - sl, w0);
      }
      ink.stroke(tone(t0 - 0.12), bp(0.008), 0.6);
    }
    if (rng.chance(0.35) && mid) {
      const cu = rng.range(-0.2, 0.05), cv = rng.sym(0.1);
      for (let i = 1; i <= 12; i++) { const [x, y] = P(cu + rng.sym(0.06), cv + rng.sym(0.06)); ink.circle(x, y, s * 0.008); }
      ink.fill(tone(0.85), 0.8);
    }
    ink.unclip();
    const ap = [];
    const lo = -up;
    for (let k = 0; k <= 16; k++) {
      const a = 2 * pi * k / 16;
      ap.push(P(-0.13 + 0.12 * cos(a), lo * (0.11 + 0.075 * sin(a))));
    }
    ink.smooth(ap, true); ink.fill(tone(0.1));
    ink.moveto(...P(-0.24, lo * 0.1)); ink.lineto(...P(-0.45, lo * 0.03)); ink.stroke(tone(0.12), bp(0.022));
    if (mid) {
      const lip = [];
      for (let k = 0; k <= 10; k++) { const a = pi * (0.05 + 0.9 * k / 10); lip.push(P(-0.13 + 0.13 * cos(a), lo * (0.11 + 0.085 * sin(a)))); }
      ink.smooth(lip, false); ink.stroke(tone(0.92), bp(0.028), 0.95);
      ink.moveto(...P(0.02, lo * 0.08)); curve3(-0.1, lo * 0.05, -0.25, lo * 0.08, -0.4, lo * 0.04); ink.stroke(tone(0.88), bp(0.016), 0.8);
    }
  };

  // ---------------------------------------------------------------- egg case
  S_.eggcase = function (rng, s) {
    const [, mid, fine, bp] = sizing(s);
    const a = s * 0.3, b = s * rng.range(0.15, 0.19);
    const t0 = rng.range(0.12, 0.2);
    let pouch = [];
    for (let k = 0; k <= 12; k++) { const u = k / 12; pouch.push([lerp(-a, a, u), -b * (1 + 0.08 * sin(pi * u))]); }
    for (let k = 0; k <= 8; k++) { const u = k / 8; pouch.push([a - s * 0.04 * sin(pi * u), lerp(-b, b, u)]); }
    for (let k = 12; k >= 0; k--) { const u = k / 12; pouch.push([lerp(-a, a, u), b * (1 + 0.08 * sin(pi * u))]); }
    for (let k = 8; k >= 0; k--) { const u = k / 8; pouch.push([-a + s * 0.05 * sin(pi * u), lerp(-b, b, u)]); }
    pouch = ccw(pouch);
    const keels = [];
    for (const sd of [-1, 1]) {
      const k = [];
      for (let j = 0; j <= 10; j++) { const u = j / 10; k.push([lerp(-a * 0.95, a * 0.95, u), sd * b * (1 + 0.08 * sin(pi * u))]); }
      keels.push(limb(k, s * 0.05, s * 0.05));
    }
    const horns = [];
    for (const cx of [-1, 1]) {
      for (const cy of [-1, 1]) {
        const back = cx < 0;
        const L = s * (back ? rng.range(0.34, 0.42) : rng.range(0.16, 0.22));
        const turn = (back ? rng.range(3.2, 4.2) : rng.range(1.0, 1.5)) * -cy * cx;
        let x = cx * a * 0.98, y = cy * b * 0.9;
        let ang = atan(cy * 0.45, cx);
        const pts = [[x, y]];
        const n = 14;
        for (let j = 1; j <= n; j++) {
          const u = j / n;
          ang = ang + turn / n * (0.3 + 1.4 * u);
          x = x + cos(ang) * L / n; y = y + sin(ang) * L / n;
          pts.push([x, y]);
        }
        horns.push(ccw(ink.ribbon(pts, (u) => s * lerp(0.07, 0.014, Math.pow(u, 0.8)))));
      }
    }
    const all = [pouch, ...keels, ...horns];
    solid(all, tone(t0), tone(max(0, t0 - 0.12)), bp(0.01));
    for (const k of keels) ink.smooth(k, true);
    ink.fill(tone(t0 + 0.12), 0.7);
    ink.smooth(pouch, true); ink.fill(tone(t0));
    clipto([pouch]);
    ink.smooth(ellipse(-a * 0.1, b * 0.25, a * 0.85, b * 0.55, 16), true); ink.fill(tone(t0 + 0.12), 0.6);
    ink.moveto(-a * 0.7, b * 0.45); ink.curveto(-a * 0.2, b * 0.62, a * 0.3, b * 0.62, a * 0.75, b * 0.42);
    ink.stroke(white, bp(fine ? 0.03 : 0.045), 0.35);
    if (mid) {
      const nr = fine ? 7 : 3;
      for (let k = 1; k <= nr; k++) {
        const y = lerp(-b * 0.8, b * 0.8, k / (nr + 1));
        ink.moveto(-a * 0.9, y); ink.curveto(-a * 0.3, y * 1.06, a * 0.3, y * 1.06, a * 0.9, y);
      }
      ink.stroke(tone(t0 + 0.16), bp(0.006), 0.6);
    }
    ink.unclip();
    if (mid && rng.chance(0.35)) {
      ink.moveto(a * 0.97, -b * 0.55); ink.lineto(a * 0.85, -b * 0.2); ink.lineto(a * 0.92, b * 0.1); ink.lineto(a * 0.84, b * 0.45);
      ink.stroke(tone(0.85), bp(0.02), 0.9);
    }
  };
  return S_;
})();
M.crab = SF.crab; M.star = SF.star; M.anemone = SF.anemone; M.whelk = SF.whelk; M.eggcase = SF.eggcase; M.urchin = SF.urchin;

// ---------------------------------------------------------------- the forest
const WEEDS = ["palm", "red", "eel", "red", "eel", "oar", "oar", "boa", "sarg", "sarg", "wrack", "wrack", "beads", "padina", "hali", "grapes", "sugar", "sugar", "thong", "dulse", "dulse", "lettuce"];
const TALL = { sugar: 2.2, thong: 2.6, dulse: 1.3, lettuce: 0.6, boa: 3.0, sarg: 2.2, oar: 1.6, wrack: 1.4, red: 1.2, beads: 0.7, grapes: 0.6, padina: 0.7, hali: 0.8 };
const atan2 = Math.atan2;

M.forest = function (rng, o) {
  const W = o.w, H = o.h;
  const cur = nil(o.current) ? 1 : o.current;
  const keeps = (o.keepouts || []).map((q) => [q[0] - 0.25, q[1] - 0.25, q[2] + 0.25, q[3] + 0.25]);
  const boxes = [];
  const reg = (a, b, c, d, tag) => { boxes.push([a, b, c, d, tag]); };
  const blocked = (x, y, m) => {
    m = m || 0;
    for (const q of keeps) if (x > q[0] - m && x < q[2] + m && y > q[1] - m && y < q[3] + m) return q;
    return null;
  };
  const free = (a, b, c, d) => {
    if (a < 0.1 || c > W - 0.1 || b < 0.05 || d > H - 0.05) return false;
    for (const q of keeps) if (a < q[2] && c > q[0] && b < q[3] && d > q[1]) return false;
    for (const q of boxes) if (a < q[2] && c > q[0] && b < q[3] && d > q[1]) return false;
    return true;
  };
  const L_FAR = 1, L_FLOOR = 2, L_KELP = 3, L_UNDER = 4, L_LIFE = 5, L_TOP = 6;
  const sandtop = rng.range(0.7, 1.1);

  const FL = {};
  FL.lean = cur * rng.range(0.05, 0.11);
  FL.amp = rng.range(0.35, 0.7); FL.lam = rng.range(2.6, 4.2); FL.across = rng.range(5, 9); FL.ph = rng.range(0, 2 * pi);
  FL.blade = cur * rng.range(48, 62);
  const n1 = ink.noise1(rng.fork()), n2 = ink.noise1(rng.fork());
  const turb = (x, y) => 0.6 * n1(x * 0.45 + y * 0.21) + 0.4 * n2(y * 0.38 - x * 0.17 + 40);
  const eddies = [];
  for (let i = 1, ne = rng.int(1, 2); i <= ne; i++) eddies.push([rng.range(W * 0.15, W * 0.85), rng.range(H * 0.2, H * 0.7), rng.range(1.2, 2.2), rng.chance(0.5) ? 1 : -1]);
  const eddy = (x, y) => {
    let a = 0;
    for (const e of eddies) {
      const d = sqrt(Math.pow(x - e[0], 2) + Math.pow(y - e[1], 2));
      if (d < e[2]) a = a + e[3] * 70 * Math.pow(1 - d / e[2], 1.5);
    }
    return a;
  };
  const wave = (x0, y) => FL.amp * sin(y / FL.lam - x0 / FL.across * cur + FL.ph);
  const crowd = new Map();
  const cell = (x, y) => floor(x / 0.5) * 1000 + floor(y / 0.5);
  const cget = (c) => crowd.get(c) || 0;

  const rocks = [];
  {
    let x = rng.range(-0.3, 0.6);
    while (x < W + 0.3) {
      const w = rng.range(1.4, 3.6);
      const kind = rng.pick(["boulder", "boulder", "slab", "cobbles", "ledge"]);
      const cx = x + w / 2;
      const q = blocked(cx, sandtop + 0.5) || blocked(cx, sandtop + 1.6) || blocked(cx, sandtop + 2.8);
      if (!q) rocks.push({ x: cx, w, kind });
      else if (q[1] < sandtop + 3 && q[3] < H * 0.6 && cx - w / 2 > q[0] && cx + w / 2 < q[2]) {
        rocks.push({ x: cx, w, kind: rng.chance(0.5) ? "ledge" : "slab", base: q[3] + 0.05 });
      }
      x = x + w + rng.range(0.3, 2.4);
    }
  }

  const surface = H - rng.range(0.3, 0.8);
  function stipe(x0, y0, srng, spread) {
    const pts = [[x0, y0]];
    let x = x0, y = y0;
    const lean = FL.lean + srng.sym(0.015) + (spread || 0);
    const w0 = wave(x0, y0);
    const reach = 0.22 + 0.78 * Math.pow(srng.range(0, 1), 0.55);
    const top_ = surface - srng.range(0.3, 1.2);
    let stop = y0 + (top_ - y0) * reach;
    let capped = reach > 0.94;
    const dy = 0.22;
    while (y < stop) {
      const ny = y + dy;
      let tx = x0 + lean * (ny - y0) + (wave(x0, ny) - w0) * min(1, (ny - y0) / 3) + 0.12 * turb(x0, ny);
      for (let la = 0.3; la <= 2.4; la += 0.7) {
        const q = blocked(tx, ny + la, 0.15);
        if (q) {
          const side = (x < (q[0] + q[2]) / 2) ? q[0] - 0.3 : q[2] + 0.3;
          if (side > 2.5 && side < W - 2.5 && abs(side - x) < la / dy * 0.15) tx = side;
          else {
            const under = q[1] - 0.4 - (q[1] - y0) * 0.8 * Math.pow(srng.range(0, 1), 0.9);
            if (under < stop) { stop = under; capped = true; }
          }
          break;
        }
      }
      const nx = x + clamp(tx - x, -0.16, 0.16);
      if (blocked(nx, ny, 0.05) || nx < -0.5 || nx > W + 0.5) break;
      x = nx; y = ny;
      pts.push([x, y]);
    }
    if (pts.length > 8 && capped) {
      const L = srng.range(1.0, 3.0);
      const droop = srng.range(0.02, 0.07);
      for (let k = 1; k <= floor(L / 0.2); k++) {
        const t = min(1, k / 6);
        const nx = x + cur * 0.2 * t, ny = y + 0.2 * (1 - t) + 0.04 * t - droop * t * Math.pow(k, 0.7);
        if (blocked(nx, ny, 0.1)) break;
        x = nx; y = ny;
        pts.push([x, y]);
      }
    }
    return pts;
  }
  function bunch(x, y, w, n, far, brng, layer) {
    const t0 = far ? 0.55 : brng.range(0.32, 0.42);
    const old = far ? ink.set_lift(0.55) : null;
    ink.layer(layer || (far ? L_FAR : L_KELP));
    let stipes = [];
    const hw = max(0.45, min(1.1, w * 0.45));
    for (let k = 1; k <= n; k++) {
      const u = n > 1 ? (k - 1) / (n - 1) - 0.5 : 0;
      const sx = x + u * min(0.3, w * 0.25) + brng.sym(0.05);
      const st = stipe(sx, y + hw * 0.42, brng.fork(), u * brng.range(0.08, 0.2));
      stipes.push(st);
      if (st.length > 12 && brng.chance(far ? 0.2 : 0.45)) {
        const j = brng.int(4, min(st.length - 4, 14));
        const b = stipe(st[j - 1][0], st[j - 1][1], brng.fork(), (u >= 0 ? -1 : 1) * brng.range(0.06, 0.14));
        if (b.length > 6) stipes.push(st.slice(0, j - 1).concat(b));
      }
    }
    const plan = [];
    stipes = stipes.map((pts) => {
      let side = brng.chance(0.5) ? 1 : -1;
      let i = brng.int(3, 5);
      let last = 1;
      while (i <= pts.length) {
        const p = pts[i - 1];
        const canopy = p[1] > surface - 2.6 || (i > 3 && abs(pts[i - 1][1] - pts[i - 2][1]) < 0.1);
        let ang = (canopy ? cur * 98 : FL.blade) + 16 * turb(p[0], p[1]) + eddy(p[0], p[1]) + brng.sym(7) + (((side > 0) === (cur > 0)) ? 0 : -cur * 18);
        const L = (canopy ? brng.range(2.0, 3.4) : brng.range(1.5, 3.0)) * (far ? 0.8 : 1);
        let ex, ey, mx, my;
        for (const swing of [0, -35, -65]) {
          const a2 = ang + cur * swing;
          ex = p[0] + L * sin(a2 * rad); ey = p[1] + L * cos(a2 * rad);
          mx = lerp(p[0], ex, 0.5); my = lerp(p[1], ey, 0.5);
          if (!blocked(ex, ey, 0.25) && !blocked(mx, my, 0.25)) { ang = a2; break; }
        }
        const c0 = cell(p[0], p[1]), c1 = cell(mx, my);
        const cap = canopy ? 2 : 1;
        if (!blocked(ex, ey, 0.25) && !blocked(mx, my, 0.25) && cget(c0) < cap && cget(c1) < cap) {
          const a0 = cget(c0) + 1, a1 = cget(c1) + 1;      // Lua: crowd[c0], crowd[c1] = old + 1, old + 1
          crowd.set(c0, a0); crowd.set(c1, a1);
          plan.push([brng.fork(), p[0], p[1], ang, L, brng.range(0.16, 0.26) * (far ? 0.8 : 1), t0 + brng.range(-0.06, 0.1)]);
          last = i;
        }
        side = -side;
        const v = (p[1] - pts[0][1]) / max(0.5, pts[pts.length - 1][1] - pts[0][1]);
        i = i + max(2, floor(lerp(8, 2, v) + brng.sym(1.2) + 0.5));
      }
      const tp = pts.slice(0, min(pts.length, last + 3));
      if (tp.length >= 4) {
        const e = tp[tp.length - 1], f = tp[tp.length - 3];
        const dir = atan2(e[0] - f[0], e[1] - f[1]) / rad;
        const ex = e[0] + 1.4 * sin(dir * rad), ey = e[1] + 1.4 * cos(dir * rad);
        if (!blocked(ex, ey, 0.05)) {
          plan.push([brng.fork(), e[0], e[1], dir + cur * 15, brng.range(1.0, 1.6), brng.range(0.2, 0.3) * (far ? 0.8 : 1), t0 + 0.04, 2.4]);
        }
      }
      return tp;
    });
    for (const pts of stipes) {
      if (pts.length >= 3) { ink.smooth(ink.ribbon(pts, (t) => lerp(0.08, 0.04, t)), true); ink.fill(tone(t0 - 0.16)); }
    }
    holdfast(brng, x, y, hw, t0 - 0.08);
    for (const b of plan) blade(b[0], b[1], b[2], b[3], b[4], b[5], cur * (nil(b[7]) ? 1 : b[7]), b[6]);
    if (far) ink.set_lift(old);
  }

  // 0. light shafts
  ink.layer(L_FAR);
  {
    const slant = rng.sym(0.25);
    for (let i = 1, ns = rng.int(3, 5); i <= ns; i++) {
      const x = rng.range(-0.1 * W, W * 1.0);
      const w0 = rng.range(0.4, 1.1), w1 = rng.range(1.2, 2.6);
      const yb = rng.range(H * 0.15, H * 0.45);
      const dx = slant * (H - yb);
      ink.poly([[x - w0 / 2, H], [x + w0 / 2, H], [x + dx + w1 / 2, yb], [x + dx - w1 / 2, yb]], true);
      ink.fill(tone(0.82), rng.range(0.1, 0.18));
    }
  }
  // 0b. far fish
  {
    const old = ink.set_lift(0.62);
    for (let i = 1, nf = rng.int(3, 6); i <= nf; i++) {
      const L = rng.range(0.5, 0.9);
      const x = rng.range(1, W - 1), y = rng.range(H * 0.3, H * 0.9);
      if (!blocked(x, y, 0.4)) {
        ink.push(); ink.translate(x, y); ink.scale(cur, 1); ink.rotate(rng.sym(8)); M.fish(rng.fork(), rng.pick(["senorita", "rockfish", "bass"]), L); ink.pop();
      }
    }
    ink.set_lift(old);
  }
  function column(x, y, w, brng, lift_) {
    const old = lift_ ? ink.set_lift(lift_) : null;
    ink.layer(lift_ ? L_FAR : L_KELP);
    const t0 = lift_ ? 0.5 : brng.range(0.3, 0.4);
    const slant = Math.tan(brng.range(6, 20) * rad) * cur;
    const n = brng.int(2, 4);
    const hw = max(0.4, min(0.9, w * 0.35));
    const stipes = [];
    for (let k = 1; k <= n; k++) {
      const u = n > 1 ? (k - 1) / (n - 1) - 0.5 : 0;
      stipes.push(stipe(x + u * 0.14, y + hw * 0.42, brng.fork(), slant - FL.lean + u * 0.015));
    }
    const plan = [];
    for (const pts of stipes) {
      let side = brng.chance(0.5) ? 1 : -1;
      let i = 3;
      while (i <= pts.length) {
        const p = pts[i - 1];
        const q = pts[min(pts.length, i + 1) - 1];
        const axis = atan2(q[0] - p[0], q[1] - p[1]) / rad;
        const ang = axis + side * brng.range(55, 105) + cur * brng.range(5, 25) + 10 * turb(p[0], p[1]);
        const v = (p[1] - pts[0][1]) / max(0.5, pts[pts.length - 1][1] - pts[0][1]);
        const L = brng.range(0.6, 1.4) * lerp(0.75, 1.35, v * v) * (lift_ ? 0.85 : 1);
        const Wb = brng.range(0.1, 0.16) * lerp(0.9, 1.3, v * v);
        const ex = p[0] + L * sin(ang * rad), ey = p[1] + L * cos(ang * rad);
        if (!blocked(ex, ey, 0.25) && !blocked(lerp(p[0], ex, 0.5), lerp(p[1], ey, 0.5), 0.25)) {
          plan.push([brng.fork(), p[0], p[1], ang, L, Wb, t0 + brng.range(-0.06, 0.1)]);
        }
        side = -side;
        i = i + max(1, floor(lerp(5, 1, v) + brng.sym(0.8) + 0.5));
      }
    }
    for (const pts of stipes) {
      if (pts.length >= 3) { ink.smooth(ink.ribbon(pts, (t) => lerp(0.07, 0.045, t)), true); ink.fill(tone(t0 - 0.16)); }
    }
    holdfast(brng, x, y, hw, t0 - 0.08);
    for (const b of plan) blade(b[0], b[1], b[2], b[3], b[4], b[5], cur * 0.6, b[6]);
    if (lift_) ink.set_lift(old);
  }

  // 1. far bunches
  for (let i = 1; i <= floor(W / 4.5) + 1; i++) {
    const x = rng.range(0, W);
    if (!blocked(x, sandtop + 1)) bunch(x, sandtop + 0.2, 0.6, rng.int(1, 3), true, rng.fork());
  }
  // 1b. the middle row
  for (let i = 1; i <= floor(W / 4.5) + 1; i++) {
    const x = rng.range(0.5, W - 0.5);
    if (!blocked(x, sandtop + 1.5)) {
      const old = ink.set_lift(0.28);
      if (rng.chance(0.5)) column(x, sandtop + 0.1, 1.0, rng.fork(), 0.3);
      else bunch(x, sandtop + 0.1, rng.range(0.7, 1.4), rng.int(1, 3), false, rng.fork(), L_FAR);
      ink.set_lift(old);
    }
  }
  // 2. the floor and the rocks
  ink.layer(L_FLOOR);
  sand(rng.fork(), W, sandtop);
  for (const r of rocks) {
    r.top = rock(rng.fork(), r.x, nil(r.base) ? sandtop - 0.12 : r.base, r.w, r.kind, rng.range(0.16, 0.24));
    reg(r.x - r.w / 2, r.base || 0, r.x + r.w / 2, r.top, "rock");
  }
  // 3. the near bunches
  for (const r of rocks) {
    if (r.w > 1.2 && rng.chance(0.85)) {
      const brng = rng.fork();
      let clear = true;
      for (let yy = r.top; yy <= H; yy += 0.5) if (blocked(r.x, yy, 0.8)) { clear = false; break; }
      if (clear && rng.chance(0.2)) {
        ink.layer(L_KELP);
        const pts = stipe(r.x, r.top - 0.05, brng.fork());
        if (pts.length > 10) {
          const fpt = pts[pts.length - 1];
          ink.smooth(ink.ribbon(pts, (t) => lerp(0.1, 0.065, t)), true); ink.fill(tone(0.2));
          for (let i = 1, nb = brng.int(6, 10); i <= nb; i++) blade(brng, fpt[0], fpt[1], cur * brng.range(40, 110), brng.range(1.6, 2.8), 0.09, cur * 1.3, brng.range(0.3, 0.42));
          ink.circle(fpt[0], fpt[1], 0.2); ink.fill(tone(0.16));
          if (fine()) { ink.circle(fpt[0] - 0.06, fpt[1] + 0.06, 0.06); ink.fill(white, 0.5); }
          holdfast(brng, r.x, r.top - 0.05, 0.4, 0.22);
        }
      } else {
        if (brng.chance(0.6)) column(r.x + brng.sym(r.w * 0.15), r.top - 0.08, r.w, brng);
        else bunch(r.x + brng.sym(r.w * 0.15), r.top - 0.08, r.w, clamp(floor(r.w * brng.range(1.0, 2.2)), 2, 6), false, brng);
      }
      r.kelp = true;
    }
  }
  // 4. the understory
  ink.layer(L_UNDER);
  function weed(kind, x, y, h) {
    ink.push(); ink.translate(x, y);
    const wr = rng.fork();
    if (kind === "palm") M.seapalm(wr, h, cur); else if (kind === "red") M.redweed(wr, h, rng.range(0.25, 0.4));
    else if (kind === "eel") M.eelgrass(wr, h, cur); else if (kind === "oar") M.oarweed(wr, h, cur);
    else if (kind === "boa") M.boa(wr, h, cur); else if (kind === "sarg") M.sargassum(wr, h, cur);
    else if (kind === "wrack") M.wrack(wr, h); else if (kind === "beads") M.beads(wr, h);
    else if (kind === "sugar") M.sugarkelp(wr, h, cur); else if (kind === "thong") M.thongweed(wr, h, cur);
    else if (kind === "dulse") M.dulse(wr, h); else if (kind === "lettuce") M.lettuce(wr, h);
    else if (kind === "padina") M.padina(wr, h); else if (kind === "hali") M.halimeda(wr, h); else M.grapes(wr, h);
    ink.pop();
  }
  for (let i = 1; i <= floor(W * 2.4); i++) {
    const x = rng.range(0.3, W - 0.3);
    const kind = rng.pick(WEEDS);
    const h = rng.range(1.3, 2.8) * min(1.2, TALL[kind] || 1);
    if (free(x - h * 0.3, sandtop - 0.2, x + h * 0.3, sandtop + h * 0.8)) {
      weed(kind, x, sandtop - 0.1, h);
      reg(x - h * 0.3, sandtop - 0.2, x + h * 0.3, sandtop + h * 0.6, "weed");
    }
  }
  ink.layer(L_KELP);
  const TALLW = ["boa", "sugar", "thong", "sarg", "sarg", "oar", "sugar", "boa", "wrack", "dulse", "red"];
  for (let i = 1, nt = floor(W * rng.range(0.4, 0.65)); i <= nt; i++) {
    const x = rng.range(0.6, W - 0.6);
    const kind = rng.pick(TALLW);
    const h = rng.range(2.2, 4.2) * (TALL[kind] || 1);
    if (!blocked(x, sandtop + h * 0.5, 0.4) && !blocked(x + cur * h * 0.3, sandtop + h, 0.4) && sandtop + h < H - 1) weed(kind, x, sandtop - 0.1, h);
  }
  ink.layer(L_UNDER);
  for (const r of rocks) {
    if (!nil(r.top)) {
      for (let i = 1, nw = rng.int(0, 2); i <= nw; i++) {
        const u = rng.sym(0.8);
        const x = r.x + u * r.w * 0.45;
        const y = r.top - 0.12 - (r.top - (nil(r.base) ? sandtop : r.base)) * 0.35 * u * u;
        const kind = rng.pick(WEEDS);
        const h = rng.range(1.0, 2.2) * (TALL[kind] || 1);
        if (!blocked(x, y + h * 0.5, 0.3) && !blocked(x, y + h, 0.3) && y + h < H - 0.5) weed(kind, x, y, h);
      }
    }
  }

  // 5. what lives there
  ink.layer(L_LIFE);
  function place(w, h, ylo, yhi, tries, fn) {
    for (let i = 1; i <= tries; i++) {
      const x = rng.range(w / 2 + 0.2, W - w / 2 - 0.2), y = rng.range(ylo, yhi);
      if (free(x - w / 2, y - h / 2, x + w / 2, y + h / 2)) {
        reg(x - w / 2, y - h / 2, x + w / 2, y + h / 2, "life");
        fn(x, y);
        return true;
      }
    }
    return false;
  }
  for (const r of rocks) {
    const x = r.x + rng.sym(r.w * 0.3), y = r.top - 0.05;
    const what = rng.pick(["star", "urchin", "anemone", "crab", "none", "star", "urchin"]);
    if (what !== "none" && !blocked(x, y + 0.6)) {
      ink.push(); ink.translate(x, y);
      if (what === "star") { ink.translate(0, -0.1); M.star(rng.fork(), rng.range(0.5, 0.75), rng.range(0.25, 0.45)); }
      else if (what === "urchin") M.urchin(rng.fork(), rng.range(0.4, 0.6));
      else if (what === "anemone") M.anemone(rng.fork(), rng.range(0.8, 1.2));
      else M.crab(rng.fork(), rng.range(0.7, 1.0));
      ink.pop();
    }
  }
  for (let i = 1; i <= 2; i++) {
    const what = rng.pick(["whelk", "star", "crab"]);
    place(1.3, 0.7, sandtop * 0.45, sandtop * 0.7, 20, (x, y) => {
      ink.push(); ink.translate(x, y);
      if (what === "whelk") { ink.scale(cur, 1); M.whelk(rng.fork(), rng.range(0.9, 1.2)); }
      else if (what === "star") M.star(rng.fork(), rng.range(0.45, 0.65), 0.35);
      else M.crab(rng.fork(), rng.range(0.7, 0.9));
      ink.pop();
    });
  }
  for (const r of rocks) {
    if (r.kelp && rng.chance(0.3)) {
      ink.push(); ink.translate(r.x + rng.sym(0.3), r.top + 0.1); ink.rotate(rng.sym(25)); M.eggcase(rng.fork(), rng.range(0.8, 1.0)); ink.pop();
      break;
    }
  }
  const mid_lo = sandtop + 2.0, mid_hi = surface - 2.0;
  if (mid_hi > mid_lo) {
    const sx = rng.range(W * 0.2, W * 0.8), sy = rng.range(mid_lo, mid_hi);
    for (let i = 1, ns = rng.int(7, 13); i <= ns; i++) {
      const L = rng.range(0.7, 0.95);
      const x = sx + rng.sym(2.2), y = sy + rng.sym(1.0);
      if (free(x - L / 2, y - 0.1, x + L / 2, y + 0.1)) {
        reg(x - L / 2, y - 0.12, x + L / 2, y + 0.12, "fish");
        ink.push(); ink.translate(x, y); ink.scale(cur, 1); ink.rotate(rng.sym(6)); M.fish(rng.fork(), "senorita", L); ink.pop();
      }
    }
    const kinds = ["garibaldi", "rockfish", "bass", rng.pick(["garibaldi", "rockfish", "bass"])];
    for (const kind of kinds) {
      const L = ({ garibaldi: 1.9, rockfish: 2.4, bass: 2.6 })[kind] * rng.range(0.85, 1.1);
      place(L * 1.2, L * 0.6, mid_lo, mid_hi, 30, (x, y) => {
        const face = rng.chance(0.7) ? cur : -cur;
        ink.push(); ink.translate(x, y); ink.scale(face, 1); ink.rotate(rng.sym(8));
        if (kind === "garibaldi") ink.in_accent(() => { M.fish(rng.fork(), kind, L); }); else M.fish(rng.fork(), kind, L);
        ink.pop();
      });
    }
    for (let i = 1, nj = rng.int(1, 3); i <= nj; i++) {
      const s = rng.range(1.0, 1.6);
      place(s * 1.1, s * 1.2, mid_lo + 1, mid_hi + 1, 25, (x, y) => { ink.push(); ink.translate(x, y + s * 0.2); M.jelly(rng.fork(), s, cur); ink.pop(); });
    }
    place(1.0, 0.5, sandtop + 0.6, mid_lo + 1.5, 25, (x, y) => { ink.push(); ink.translate(x, y); ink.scale(rng.chance(0.5) ? 1 : -1, 1); M.shrimp(rng.fork(), rng.range(0.8, 1.1)); ink.pop(); });
  }
  ink.layer(L_TOP);
  const notters = nil(o.otters) ? 1 : o.otters;
  for (let i = 1; i <= notters; i++) {
    const L = rng.range(4.0, 5.0);
    for (let t = 1; t <= 60; t++) {
      const x = rng.range(L * 0.55, W - L * 0.55), y = H - L * rng.range(0.3, 0.36);
      const a = x - L * 0.55, b = y - L * 0.1, c = x + L * 0.55, d = y + L * 0.3;
      let ok = true;
      for (const q of keeps) if (a < q[2] && c > q[0] && b < q[3] && d > q[1]) ok = false;
      for (const q of boxes) if (q[4] === "otter" && a < q[2] && c > q[0]) ok = false;
      if (ok) {
        reg(a, b, c, d, "otter");
        ink.push(); ink.translate(x, y); ink.scale(rng.chance(0.5) ? 1 : -1, 1);
        M.otter(rng.fork(), L, { pose: rng.pick(["clam", "clam", "asleep", "pup", "groom"]), age: rng.range(0, 0.8) });
        ink.pop();
        bubbles(rng, x + rng.sym(L * 0.3), y - L * 0.15, 0.05, 3);
        break;
      }
    }
  }
  for (let i = 1, nsl = rng.int(1, 3); i <= nsl; i++) {
    const sz = rng.range(0.7, 1.0);
    for (let t = 1; t <= 30; t++) {
      const x = rng.range(0.6, W - 0.6), y = H - sz * rng.range(0.7, 0.8);
      const a = x - sz * 0.55, b = y - sz * 0.35, c = x + sz * 0.55, d = y + sz * 0.65;
      let ok = true;
      for (const q of keeps) if (a < q[2] && c > q[0] && b < q[3] && d > q[1]) ok = false;
      for (const q of boxes) if ((q[4] === "otter" || q[4] === "sailor") && a < q[2] && c > q[0] && b < q[3] && d > q[1]) ok = false;
      if (ok) {
        reg(a, b, c, d, "sailor");
        ink.push(); ink.translate(x, y); ink.scale(rng.chance(0.5) ? 1 : -1, 1); M.sailor(rng.fork(), sz); ink.pop();
        break;
      }
    }
  }
  if (notters > 0 && rng.chance(0.4)) {
    const L = rng.range(3.4, 4.2);
    place(L * 0.95, L * 0.55, sandtop + 3, surface - 3, 40, (x, y) => {
      const face = rng.chance(0.5) ? 1 : -1;
      ink.push(); ink.translate(x - face * L * 0.1, y + L * 0.12); ink.scale(face, 1); M.otter(rng.fork(), L, { pose: "dive", water: false, age: rng.range(0, 0.6) }); ink.pop();
      bubbles(rng, x - face * L * 0.25, y + L * 0.3, 0.05, 5);
    });
  }
  for (let i = 1, nb = rng.int(2, 5); i <= nb; i++) {
    const r = rocks[rng.int(1, max(1, rocks.length)) - 1];
    if (r) {
      const x = r.x + rng.sym(r.w * 0.3), y = (nil(r.top) ? sandtop : r.top) + 0.3;
      const n = rng.int(4, 8);
      if (free(x - 0.2, y, x + 0.2, y + n * 0.25)) bubbles(rng, x, y, rng.range(0.04, 0.08), n);
    }
  }
};

// ---------------------------------------------------------------- the theme's page
// as M.page in the Lua (no animation): the forest in the margin column, a second one under the text on
// a spill page; with g.bleed one forest from edge to edge. Rng: ink.rng(seed * 7919 + 29).
function page(g) {
  const rng = ink.rng(g.seed * 7919 + 29);
  ink.set_transform(ink.page_transform(g.mirror ? g.pw : undefined));
  const D = g.density || 1;
  const otters = (g.visitors === false || D < 0.5) ? 0 : 1;
  const keep = [
    [g.colright + 0.15, g.ybot - 0.25, g.pw + 5, g.ytop + 0.25],
    [g.colright + 0.15, g.ytop, g.pw + 5, g.headrule + 0.45],
  ];
  const spill = g.spill === 1 && (g.spilly - 0.8) - (g.ybot + 0.6) > 3;
  if (spill) keep[0][1] = g.spilly - 0.5;
  const b = g.bleed;
  const hasb = !nil(b);
  const stats = { forests: 0 };
  const forest = (x0, w, h) => {
    const K = (hasb ? 1 : 1.25) * max(1, 29.7 / g.ph);
    const k = keep.map((q) => [(q[0] - x0) * K, q[1] * K, (q[2] - x0) * K, q[3] * K]);
    ink.push(); ink.translate(x0, 0); ink.scale(1 / K);
    M.forest(rng, { w: w * K, h: h * K, keepouts: k, otters });
    ink.pop();
    stats.forests++;
  };
  if (hasb) forest(-b, g.pw + 2 * b, g.ph);
  else {
    forest(0, g.colright + 0.15, g.ph);
    if (spill && D >= 0.3) {
      const x0 = g.colright + 0.2;
      forest(x0, g.textright - x0 + 0.4, g.spilly - 0.5);
    }
  }
  ink.flush();
  return { stats };
}
M.page = page;

module.exports = M;
