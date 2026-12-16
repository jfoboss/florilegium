/*! florilegium-garden: the florilegium garden in JS for ePub (a port of the Lua).
 * Original engine: https://github.com/kevinraymond/florilegium. JavaScript port (c) 2026 jfoboss.
 * MIT License
 *
 * Copyright (c) 2026 Kevin Raymond
 *
 * Permission is hereby granted, free of charge, to any person obtaining a copy
 * of this software and associated documentation files (the "Software"), to deal
 * in the Software without restriction, including without limitation the rights
 * to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
 * copies of the Software, and to permit persons to whom the Software is
 * furnished to do so, subject to the following conditions:
 *
 * The above copyright notice and this permission notice shall be included in all
 * copies or substantial portions of the Software.
 *
 * THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
 * IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
 * FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
 * AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
 * LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
 * OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
 * SOFTWARE.
 */
(function (root) {
var defs = {}, cache = {};
function req(n) { n = n.replace(/^\.\//, ""); if (cache[n]) return cache[n].exports;
  var m = { exports: {} }; cache[n] = m; defs[n](m, m.exports, req); return m.exports; }
defs["ink.js"] = function (module, exports, require) {
// ink.js — a port of florilegium-ink.lua (florilegium, Kevin Raymond, MIT): the drawing core.
// Copyright (c) 2026 Kevin Raymond; JavaScript port (c) 2026 jfoboss. MIT License: see LICENSE.
// Geometry is computed here; the output is SVG elements as strings, as Lua's SVG backend
// writes them (test/ink_cross.js compares them; the built-in math may differ from Lua's in the last bit).
// Points are [x, y] arrays; point lists are plain 0-indexed arrays.
"use strict";
const { sin, cos, pow } = Math;
const sqrt = Math.sqrt, floor = Math.floor, abs = Math.abs;
const pi = Math.PI;
const rad = pi / 180;
const CM = 72 / 2.54;
const M = {};
M.CM = CM;
// "%.Nf" as Lua prints it, "-0.0" for minus zero included (exact ties may round the other way)
const fixed = (x, n) => (x === 0 && 1 / x < 0 ? "-" : "") + x.toFixed(n);
M.fixed = fixed;

// ---------------------------------------------------------------- random
// mulberry32: the step runs in JS 32-bit arithmetic (Math.imul, >>> 0),
// the same as Lua's 64-bit integers masked with 0xffffffff.
function rng(seed) {
  let s = floor(seed) >>> 0;
  const r = {};
  r.u = function () {
    s = (s + 0x6D2B79F5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1) >>> 0;
    t = (t ^ ((t + (Math.imul(t ^ (t >>> 7), t | 61) >>> 0)) >>> 0)) >>> 0;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  r.range = (a, b) => a + (b - a) * r.u();
  r.sym = (a) => a * (2 * r.u() - 1);
  r.int = (a, b) => a + floor((b - a + 1) * r.u());
  r.chance = (p) => r.u() < p;
  r.pick = (t) => t[floor(t.length * r.u())];          // Lua: t[1 + floor(#t * u)]
  r.normal = () => { const u1 = Math.max(r.u(), 1e-12); return sqrt(-2 * Math.log(u1)) * cos(2 * pi * r.u()); };
  r.fork = () => rng(floor(r.u() * 4294967295));
  r.save = () => s;
  r.load = (v) => { s = v; };
  return r;
}
M.rng = rng;

// ---------------------------------------------------------------- noise
M.noise1 = function (rg) {
  const g = new Array(256);
  for (let i = 0; i <= 255; i++) g[i] = rg.sym(1);
  return function (x) {
    const i = floor(x); const f = x - i;
    const a = g[i & 255] * f, b = g[(i + 1) & 255] * (f - 1);
    const u = f * f * (3 - 2 * f);
    return 2 * (a + (b - a) * u);
  };
};
M.fbm1 = function (rg, oct) {
  const ns = [];
  for (let k = 1; k <= oct; k++) ns[k] = M.noise1(rg);
  return function (x) {
    let v = 0, a = 1, f = 1;
    for (let k = 1; k <= oct; k++) { v = v + a * ns[k](x * f + 17 * k); a = a * 0.5; f = f * 2; }
    return v;
  };
};

// ---------------------------------------------------------------- color
const srgb_dec = (c) => c <= 0.04045 ? c / 12.92 : pow((c + 0.055) / 1.055, 2.4);
const srgb_enc = (c) => c <= 0.0031308 ? 12.92 * c : 1.055 * pow(c, 1 / 2.4) - 0.055;
const cbrt = (x) => x < 0 ? -(pow(-x, 1 / 3)) : pow(x, 1 / 3);

function rgb_to_oklch(r, g, b) {
  r = srgb_dec(r); g = srgb_dec(g); b = srgb_dec(b);
  const l = cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const L = 0.2104542553 * l + 0.7936177850 * m - 0.0040720468 * s;
  const A = 1.9779984951 * l - 2.4285922050 * m + 0.4505937099 * s;
  const B = 0.0259040371 * l + 0.7827717662 * m - 0.8086757660 * s;
  return [L, sqrt(A * A + B * B), Math.atan2(B, A) / rad];
}
function oklch_to_rgb(L, C, h) {
  const A = C * cos(h * rad), B = C * sin(h * rad);
  const l = pow(L + 0.3963377774 * A + 0.2158037573 * B, 3);
  const m = pow(L - 0.1055613458 * A - 0.0638541728 * B, 3);
  const s = pow(L - 0.0894841775 * A - 1.2914855480 * B, 3);
  const r = 4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s;
  const g = -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s;
  const b = -0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s;
  if (r < -1e-4 || g < -1e-4 || b < -1e-4 || r > 1.0001 || g > 1.0001 || b > 1.0001) return null;
  const c = (x) => srgb_enc(Math.min(1, Math.max(0, x)));
  return [c(r), c(g), c(b)];
}
function oklch_clamped(L, C, h) {
  const v = oklch_to_rgb(L, C, h);
  if (v) return v;
  let lo = 0, hi = C;
  for (let k = 1; k <= 18; k++) { const mid = (lo + hi) / 2; if (oklch_to_rgb(L, mid, h)) lo = mid; else hi = mid; }
  return oklch_to_rgb(L, lo, h);
}

const STOPS = [
  [0.00, 0.25, 0.105, 6],
  [0.18, 0.35, 0.150, 3],
  [0.38, 0.47, 0.175, 0],
  [0.58, 0.60, 0.145, -3],
  [0.80, 0.77, 0.080, -6],
  [1.00, 0.92, 0.030, -8],
];
const REF_C = 0.175;
let ramp = [];
let hue = 263, chroma_k = 1;
let lift = 0, pale = 0;

function build_ramp() {
  for (let i = 0; i <= 100; i++) {
    const t = i / 100;
    let k = 0;
    while (STOPS[k + 1][0] < t) k++;
    const a = STOPS[k], b = STOPS[k + 1];
    const u = (t - a[0]) / (b[0] - a[0]);
    const L = a[1] + (b[1] - a[1]) * u;
    const C = (a[2] + (b[2] - a[2]) * u) * chroma_k;
    const h = hue + a[3] + (b[3] - a[3]) * u;
    ramp[i] = oklch_clamped(L, C, h);
  }
}
M.set_ink = function (r, g, b) {
  const [, C, h] = rgb_to_oklch(r, g, b);
  hue = h; chroma_k = Math.max(0.15, Math.min(1.3, C / REF_C));
  build_ramp();
};
M.set_ink(0x24 / 255, 0x56 / 255, 0xC4 / 255);

let accent = [0.71, 0.40, 0.18];
M.set_accent = (r, g, b) => { accent = [r, g, b]; };

M.tone = function (t) {
  t = t + (1 - t) * lift;
  if (pale > 0) t = t + (1 - t) * pale;
  const i = Math.max(0, Math.min(100, floor(t * 100 + 0.5)));
  return ramp[i];
};
const toward_white = (c, v) => [c[0] + (1 - c[0]) * v, c[1] + (1 - c[1]) * v, c[2] + (1 - c[2]) * v];
M.accent = function (k) {
  if (k === undefined || k === null) k = 0;
  let c;
  if (k >= 0) c = toward_white(accent, k);
  else c = [accent[0] * (1 + k), accent[1] * (1 + k), accent[2] * (1 + k)];
  if (pale > 0) c = toward_white(c, pale);
  return c;
};
let accent_ramp = null, accent_key = null;
M.in_accent = function (fn) {
  const key = `${fixed(accent[0], 3)} ${fixed(accent[1], 3)} ${fixed(accent[2], 3)}`;
  const main = ramp;
  if (accent_key !== key) {
    const h0 = hue, c0 = chroma_k;
    const [, C, h] = rgb_to_oklch(accent[0], accent[1], accent[2]);
    ramp = []; hue = h; chroma_k = Math.max(0.15, Math.min(1.3, C / REF_C));
    build_ramp();
    accent_ramp = ramp; accent_key = key; hue = h0; chroma_k = c0;
  }
  ramp = accent_ramp;
  fn();
  ramp = main;
};
M.white = [1, 1, 1];
M.paper = [0.995, 0.993, 0.985];
M.set_lift = (v) => { const old = lift; lift = v; return old; };
M.get_lift = () => lift;
M.set_pale = (v) => { const old = pale; pale = v; return old; };
M.get_pale = () => pale;
// the current ramp, to come back to after painting in another hue (oak: bark, then leaves)
M.get_ramp = () => ramp.slice();
M.use_ramp = (r) => { ramp = r; };

// ---------------------------------------------------------------- transforms
let T = [CM, 0, 0, CM, 0, 0];
let stack = [];
M.set_transform = (t) => { T = t; };
M.page_transform = (mirror) => (mirror !== undefined && mirror !== null && mirror !== false)
  ? [-CM, 0, 0, CM, mirror * CM, 0] : [CM, 0, 0, CM, 0, 0];
M.get_transform = () => T;
M.push = () => { stack.push(T); };
M.pop = () => { T = stack.pop(); };
M.translate = (x, y) => { T = [T[0], T[1], T[2], T[3], T[0] * x + T[2] * y + T[4], T[1] * x + T[3] * y + T[5]]; };
M.rotate = function (deg) {
  const c = cos(deg * rad), s = sin(deg * rad);
  T = [T[0] * c + T[2] * s, T[1] * c + T[3] * s, -T[0] * s + T[2] * c, -T[1] * s + T[3] * c, T[4], T[5]];
};
M.scale = (sx, sy) => { if (sy === undefined || sy === null) sy = sx; T = [T[0] * sx, T[1] * sx, T[2] * sy, T[3] * sy, T[4], T[5]]; };
M.unit = () => sqrt(abs(T[0] * T[3] - T[1] * T[2])) / CM;
M.to_page = (x, y) => [(T[0] * x + T[2] * y + T[4]) / CM, (T[1] * x + T[3] * y + T[5]) / CM];

// ---------------------------------------------------------------- output
let layers = new Map(), cur = 5;
let tags = new Map(), tag = null, recording = false;
function put(s) {
  let b = layers.get(cur);
  if (!b) { b = []; layers.set(cur, b); tags.set(cur, []); }
  b.push(s);
  if (recording) tags.get(cur)[b.length - 1] = tag;
}
M.layer = (n) => { const old = cur; cur = n; return old; };
M.tag = (t) => { const old = tag; tag = t; return old; };
M.record = (on) => { recording = on; tag = null; };

// ---------------------------------------------------------------- SVG output
// As florilegium-ink.lua's SVG backend writes it (florilegium-svg.lua): coordinates in page bp,
// y up, but in tenths of a bp, as integers (the SVG's root group scales by 0.1 and flips), and a
// path in relative commands (m l c s z, a repeated command left implicit): each point is rounded
// on its own and the next is written as the difference of the rounded integers, so no error adds
// up. Each fill or stroke is a <path> whose paint is a class (svg_style() writes the classes), a
// clip a <clipPath> and a group that unclip() closes (or else the end of the literal); clip ids
// count literals and clips from svg_begin(prefix).
let path = [];
let px = 0, py = 0, sx = 0, sy = 0, cmd = null;   // the current point and subpath start (tenths), last command
function reset() { path = []; px = 0; py = 0; sx = 0; sy = 0; cmd = null; }
// two numbers; a minus sign separates them by itself, and none is needed right after a letter
function d2(dx, dy, first) {
  if (first || dx < 0) return dy < 0 ? dx + "" + dy : dx + " " + dy;
  return dy < 0 ? " " + dx + dy : " " + dx + " " + dy;
}
const hexCache = new WeakMap();
function hex3(c) {
  let s = hexCache.get(c);
  if (s) return s;
  const h = (v) => Math.max(0, Math.min(255, floor(Number(fixed(v, 3)) * 255 + 0.5)));
  const r = h(c[0]), g = h(c[1]), b = h(c[2]);
  if (r % 17 === 0 && g % 17 === 0 && b % 17 === 0) s = "#" + (r / 17).toString(16) + (g / 17).toString(16) + (b / 17).toString(16);
  else s = "#" + [r, g, b].map((v) => (v < 16 ? "0" : "") + v.toString(16)).join("");
  hexCache.set(c, s);
  return s;
}
// the opacity in percent as the PDF graphics state rounds it: undefined for opaque
const opac = (op) => { op = floor((op === undefined || op === null ? 1 : op) * 100 + 0.5); return op >= 100 ? undefined : op; };
// "%.2f" without trailing zeros or a leading zero: 0.5 -> ".5", 3 -> "3"
const short = (v) => v.toFixed(2).replace(/0+$/, "").replace(/\.$/, "").replace(/^0\./, ".");
// paint as classes: one per distinct fill or stroke (color, opacity, width, dash, multiply), named
// a..z, aa.. in order of first use
let classes = new Map(), classNames = [], classRules = [];
function classOf(key, rule) {
  let n = classRules.length, name = "";
  do { name = String.fromCharCode(97 + n % 26) + name; n = floor(n / 26) - 1; } while (n >= 0);
  classes.set(key, name);
  classNames.push(name); classRules.push(rule);
  return name;
}
// clips: ids are `prefix`, the number of the literal and "c" and the number of the clip in it
let svgId = "", svgLit = 0, svgNclip = 0, svgOpen = 0;
// start a document: forget the classes, count literals and clips from 1 again
M.svg_begin = (prefix) => {
  classes = new Map(); classNames = []; classRules = [];
  svgId = prefix || ""; svgLit = 0; svgNclip = 0; svgOpen = 0;
};
// the classes used since svg_begin as CSS, each selector under `scope` (the root group's id)
M.svg_style = (scope) => classNames.map((n, i) => scope + " ." + n + "{" + classRules[i] + "}").join("");

// a point -> integer tenths of a bp on the page
const RX = (x, y) => floor((T[0] * x + T[2] * y + T[4]) * 10 + 0.5);
const RY = (x, y) => floor((T[1] * x + T[3] * y + T[5]) * 10 + 0.5);
M.moveto = (x, y) => {
  const X = RX(x, y), Y = RY(x, y);
  path.push("m" + d2(X - px, Y - py, true));
  px = X; py = Y; sx = X; sy = Y; cmd = "l";                  // numbers after a moveto are lineto
};
M.lineto = (x, y) => {
  const X = RX(x, y), Y = RY(x, y);
  if (cmd === "l") path.push(d2(X - px, Y - py));
  else { path.push("l" + d2(X - px, Y - py, true)); cmd = "l"; }
  px = X; py = Y;
};
M.curveto = (x1, y1, x2, y2, x3, y3) => {
  const X1 = RX(x1, y1), Y1 = RY(x1, y1), X2 = RX(x2, y2), Y2 = RY(x2, y2), X3 = RX(x3, y3), Y3 = RY(x3, y3);
  let s;
  if (cmd === "c") s = d2(X1 - px, Y1 - py); else { s = "c" + d2(X1 - px, Y1 - py, true); cmd = "c"; }
  path.push(s + d2(X2 - px, Y2 - py) + d2(X3 - px, Y3 - py));
  px = X3; py = Y3;
};
M.close = () => { path.push("z"); px = sx; py = sy; cmd = null; };
M.poly = function (pts, closed) {
  M.moveto(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) M.lineto(pts[i][0], pts[i][1]);
  if (closed) M.close();
};
// where the first control point is the reflection of the last one through the joint, "s" leaves
// it out, if the reflected rounded points land within 0.1 bp of it
M.smooth = function (pts, closed, tension) {
  const n = pts.length;
  if (n < 3) return M.poly(pts, closed);
  const k = (tension === undefined || tension === null ? 1 : tension) / 6;
  const at = (i) => closed ? pts[(((i - 1) % n) + n) % n] : pts[Math.max(1, Math.min(n, i)) - 1];   // i is a Lua index
  M.moveto(pts[0][0], pts[0][1]);
  const last = closed ? n : n - 1;
  const a = T[0] * 10, b = T[1] * 10, c = T[2] * 10, d = T[3] * 10, e = T[4] * 10 + 0.5, f = T[5] * 10 + 0.5;
  let qx = null, qy = null;                                   // the last second control point (tenths)
  for (let i = 1; i <= last; i++) {
    const p0 = at(i - 1), p1 = at(i), p2 = at(i + 1), p3 = at(i + 2);
    const x1 = p1[0] + (p2[0] - p0[0]) * k, y1 = p1[1] + (p2[1] - p0[1]) * k;
    const x2 = p2[0] - (p3[0] - p1[0]) * k, y2 = p2[1] - (p3[1] - p1[1]) * k;
    const X2 = floor(a * x2 + c * y2 + e), Y2 = floor(b * x2 + d * y2 + f);
    const X3 = floor(a * p2[0] + c * p2[1] + e), Y3 = floor(b * p2[0] + d * p2[1] + f);
    let s;
    if (qx !== null && abs(2 * px - qx - (a * x1 + c * y1 + e - 0.5)) <= 1 && abs(2 * py - qy - (b * x1 + d * y1 + f - 0.5)) <= 1) {
      if (cmd === "s") s = d2(X2 - px, Y2 - py); else { s = "s" + d2(X2 - px, Y2 - py, true); cmd = "s"; }
    } else {
      const X1 = floor(a * x1 + c * y1 + e), Y1 = floor(b * x1 + d * y1 + f);
      if (cmd === "c") s = d2(X1 - px, Y1 - py); else { s = "c" + d2(X1 - px, Y1 - py, true); cmd = "c"; }
      s += d2(X2 - px, Y2 - py);
    }
    path.push(s + d2(X3 - px, Y3 - py));
    px = X3; py = Y3; qx = X2; qy = Y2;
  }
  if (closed) M.close();
};
M.circle = function (x, y, r) {
  const k = 0.5523 * r;
  M.moveto(x + r, y);
  M.curveto(x + r, y + k, x + k, y + r, x, y + r);
  M.curveto(x - k, y + r, x - r, y + k, x - r, y);
  M.curveto(x - r, y - k, x - k, y - r, x, y - r);
  M.curveto(x + k, y - r, x + r, y - k, x + r, y);
  M.close();
};
function take() { const s = path.join(""); reset(); return s; }

M.fill = function (c, op, mult) {
  const o = opac(op), col = hex3(c);
  const key = col + "/" + (o === undefined ? "" : o) + (mult ? "m" : "");
  const cl = classes.get(key) || classOf(key, "fill:" + col + (o !== undefined ? ";fill-opacity:" + short(o / 100) : "") +
    (mult ? ";mix-blend-mode:multiply" : ""));
  put('<path class="' + cl + '" d="' + take() + '"/>');
};
M.stroke = function (c, w, op, mult, dash) {
  const o = opac(op);
  let da;
  if (dash) {                                  // "[2 2] 0" -> "20 20" (tenths)
    const a = /\[(.*?)\]/.exec(dash)[1].split(/\s+/).filter((v) => v !== "").map((v) => short(Number(v) * 10));
    if (a.length > 0) da = a.join(" ");
  }
  const col = hex3(c), ws = short(floor(w * 100 + 0.5) / 10);
  const key = col + "/" + ws + "/" + (da || "") + "/" + (o === undefined ? "" : o) + (mult ? "m" : "");
  const cl = classes.get(key) || classOf(key, "fill:none;stroke:" + col + ";stroke-width:" + ws +
    (da ? ";stroke-dasharray:" + da : "") + (o !== undefined ? ";stroke-opacity:" + short(o / 100) : "") +
    (mult ? ";mix-blend-mode:multiply" : ""));
  put('<path class="' + cl + '" d="' + take() + '"/>');
};
M.clip = () => {
  svgNclip++; svgOpen++;
  const id = svgId + (svgLit + 1) + "c" + svgNclip;
  put('<clipPath id="' + id + '"><path d="' + take() + '"/></clipPath><g clip-path="url(#' + id + ')">');
};
M.unclip = () => { svgOpen--; put("</g>"); };
M.discard = () => { reset(); };
M.flood = function (c, x0, y0, x1, y1) {
  M.poly([[x0, y0], [x1, y0], [x1, y1], [x0, y1]], true);
  M.fill(c);
};

// Output: Lua writes a literal into a TeX node; here it goes to the sink(s)
let sink = null;
M.set_sink = (fn) => { sink = fn; };
function literal(parts) {
  if (parts.length === 0) return 0;
  const s = parts.join("\n") + "\n</g>".repeat(svgOpen);      // a literal closes the clip groups left open in it
  svgLit++; svgNclip = 0; svgOpen = 0;
  if (sink) sink(s);
  return s.length;
}
const sorted_keys = () => Array.from(layers.keys()).sort((a, b) => a - b);
M.flush = function () {
  const parts = [];
  for (const k of sorted_keys()) parts.push(layers.get(k).join("\n"));
  layers = new Map(); tags = new Map();
  return literal(parts);
};
M.take_recording = function () {
  const rec = { keys: sorted_keys(), layers, tags };
  layers = new Map(); tags = new Map(); recording = false; tag = null;
  return rec;
};
M.emit = function (rec, keep) {
  const parts = [];
  for (const k of rec.keys) {
    const L = rec.layers.get(k), Tg = rec.tags.get(k), out = [];
    for (let i = 0; i < L.length; i++) {
      const t = Tg[i];
      if (t === undefined || t === null || keep(t)) out.push(L[i]);
    }
    if (out.length > 0) parts.push(out.join("\n"));
  }
  return literal(parts);
};

// ---------------------------------------------------------------- geometry
function normals(pts) {
  const n = pts.length, out = new Array(n);
  for (let i = 0; i < n; i++) {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)];
    const dx = b[0] - a[0], dy = b[1] - a[1];
    let L = sqrt(dx * dx + dy * dy);
    if (L < 1e-9) L = 1;
    out[i] = [-dy / L, dx / L];
  }
  return out;
}
M.normals = normals;

// Lua: local s, L = ink.arclen(pts). Here: s (s[i] is the length up to point i, s[0] = 0),
// the total length is s.total, so a call inside an argument list, where Lua keeps
// only the first value, works too.
M.arclen = function (pts) {
  const s = [0];
  let acc = 0;
  for (let i = 1; i < pts.length; i++) {
    acc = acc + sqrt(pow(pts[i][0] - pts[i - 1][0], 2) + pow(pts[i][1] - pts[i - 1][1], 2));
    s[i] = acc;
  }
  s.total = acc;
  return s;
};

M.ribbon = function (pts, width) {
  const nrm = normals(pts);
  const s = M.arclen(pts), L = s.total;
  const left = [], right = [];
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i];
    const w = width(L > 0 ? s[i] / L : 0) / 2;
    left.push([p[0] + nrm[i][0] * w, p[1] + nrm[i][1] * w]);
    right.push([p[0] - nrm[i][0] * w, p[1] - nrm[i][1] * w]);
  }
  const out = left;
  for (let i = right.length - 1; i >= 0; i--) out.push(right[i]);
  return out;
};

M.taper = function (x0, y0, x1, y1, x2, y2, x3, y3, w0, w1) {
  const nrm = (dx, dy) => { const L = sqrt(dx * dx + dy * dy); if (L < 1e-9) return [0, 0]; return [-dy / L, dx / L]; };
  const [n0x, n0y] = nrm(x1 - x0, y1 - y0);
  const [n1x, n1y] = nrm(x2 - x0, y2 - y0);
  const [n2x, n2y] = nrm(x3 - x1, y3 - y1);
  const [n3x, n3y] = nrm(x3 - x2, y3 - y2);
  const h0 = w0 / 2, h1 = (2 * w0 + w1) / 6, h2 = (w0 + 2 * w1) / 6, h3 = w1 / 2;
  M.moveto(x0 + n0x * h0, y0 + n0y * h0);
  M.curveto(x1 + n1x * h1, y1 + n1y * h1, x2 + n2x * h2, y2 + n2y * h2, x3 + n3x * h3, y3 + n3y * h3);
  M.lineto(x3 - n3x * h3, y3 - n3y * h3);
  M.curveto(x2 - n2x * h2, y2 - n2y * h2, x1 - n1x * h1, y1 - n1y * h1, x0 - n0x * h0, y0 - n0y * h0);
  M.close();
};

M.catmull = function (pts, per) {
  const out = [], n = pts.length;
  for (let i = 1; i <= n - 1; i++) {                      // i is a Lua index
    const p0 = pts[Math.max(i - 1, 1) - 1], p1 = pts[i - 1], p2 = pts[i], p3 = pts[Math.min(i + 2, n) - 1];
    for (let k = 0; k <= per - 1; k++) {
      const t = k / per; const t2 = t * t, t3 = t * t * t;
      const c = (j) => 0.5 * (2 * p1[j] + (-p0[j] + p2[j]) * t + (2 * p0[j] - 5 * p1[j] + 4 * p2[j] - p3[j]) * t2 + (-p0[j] + 3 * p1[j] - 3 * p2[j] + p3[j]) * t3);
      out.push([c(0), c(1)]);
    }
  }
  out.push([pts[n - 1][0], pts[n - 1][1]]);
  return out;
};

M.sample = function (f, n, v0, v1) {
  if (v0 === undefined || v0 === null) v0 = 0;
  if (v1 === undefined || v1 === null) v1 = 1;
  const out = [];
  for (let i = 0; i <= n; i++) { const p = f(v0 + (v1 - v0) * i / n); out.push([p[0], p[1]]); }   // like { x, y } in Lua: a new point
  return out;
};

M.bezier3 = function (x0, y0, x1, y1, x2, y2, x3, y3) {
  return function (v) {
    const u = 1 - v;
    const a = u * u * u, b = 3 * u * u * v, c = 3 * u * v * v, d = v * v * v;
    return [a * x0 + b * x1 + c * x2 + d * x3, a * y0 + b * y1 + c * y2 + d * y3];
  };
};

// Lua: local out, c, nrm = ink.blade(...). Here: out, with c and nrm as properties out.c, out.nrm
M.blade = function (spine, n, wl, wr, edge) {
  const c = M.sample(spine, n);
  const nrm = normals(c);
  const left = [], right = [];
  for (let i = 0; i <= n; i++) {
    const v = i / n;
    let el = 0, er = 0;
    if (edge) { el = edge(v, 1); er = edge(v, -1); }
    let a = wl(v) + el, b = wr(v) + er;
    if (a < 0) a = 0;
    if (b < 0) b = 0;
    left[i] = [c[i][0] + nrm[i][0] * a, c[i][1] + nrm[i][1] * a];
    right[i] = [c[i][0] - nrm[i][0] * b, c[i][1] - nrm[i][1] * b];
  }
  const out = [];
  for (let i = 0; i <= n; i++) out.push(left[i]);
  for (let i = n - 1; i >= 1; i--) out.push(right[i]);
  out.c = c; out.nrm = nrm;
  return out;
};

M.blob = function (rg, x, y, rx, ry, rough, n) {
  if (n === undefined || n === null) n = 9;
  const ph = rg.range(0, 2 * pi), ph2 = rg.range(0, 2 * pi), rot = rg.range(0, 2 * pi);
  const out = [];
  for (let i = 0; i <= n - 1; i++) {
    const a = 2 * pi * i / n;
    const k = 1 + rough * (0.6 * sin(2 * a + ph) + 0.4 * sin(3 * a + ph2)) + rough * 0.5 * rg.sym(1);
    const px = rx * k * cos(a), py = ry * k * sin(a);
    out.push([x + px * cos(rot) - py * sin(rot), y + px * sin(rot) + py * cos(rot)]);
  }
  return out;
};

module.exports = M;

};
defs["flora.js"] = function (module, exports, require) {
// flora.js — a port of florilegium-flora.lua (florilegium, Kevin Raymond, MIT): the garden primitives.
// Copyright (c) 2026 Kevin Raymond; JavaScript port (c) 2026 jfoboss. MIT License: see LICENSE.
// Each primitive draws in its own local frame (cm) under the current ink
// transform and takes an rng. Translated line by line: the same order of
// generator calls, the same expressions in the same order.
"use strict";
const ink = require("./ink.js");

const { sin, cos, pow } = Math;
const sqrt = Math.sqrt, abs = Math.abs, floor = Math.floor, max = Math.max, min = Math.min;
const pi = Math.PI;
const tone = ink.tone, white = ink.white;
const rad = pi / 180;
const M = {};

const lerp = (a, b, t) => a + (b - a) * t;
const lod = () => ink.unit();
const ghost = () => ink.get_lift() > 0.3;
// modulo as in Lua 5.3 (luai_nummod): fmod, then shift toward the divisor's sign
function lmod(a, b) {
  let m = a % b;
  if (m > 0 ? b < 0 : (m < 0 && b !== m)) m += b;
  return m;
}
M.lmod = lmod;
const nz = (v) => v !== undefined && v !== null;   // Lua: v ~= nil
const or = (v, d) => (v === undefined || v === null || v === false) ? d() : v;   // Lua: v or d

// ---------------------------------------------------------------- washes
function speck(x, y, r, a) {
  const c = cos(a), s = sin(a);
  ink.poly([[x + r * c, y + r * s], [x - 0.6 * r * s, y + 0.6 * r * c], [x - r * c, y - r * s], [x + 0.6 * r * s, y - 0.6 * r * c]], true);
}
function mottle(rng, x0, y0, x1, y1, n, size, dark, light, specks) {
  for (let i = 1; i <= n; i++) {
    const x = rng.range(x0, x1), y = rng.range(y0, y1);
    const r = size * rng.range(0.5, 1.4);
    ink.smooth(ink.blob(rng, x, y, r, r * rng.range(0.5, 1), 0.35, 7), true);
    if (rng.chance(0.6)) ink.fill(tone(dark + rng.sym(0.06)), rng.range(0.10, 0.22), true);
    else ink.fill(tone(light + rng.sym(0.06)), rng.range(0.12, 0.26));
  }
  if (specks && specks > 0 && !ghost()) {
    for (let i = 1; i <= specks; i++) speck(rng.range(x0, x1), rng.range(y0, y1), size * rng.range(0.03, 0.08), rng.range(0, pi));
    ink.fill(tone(dark - 0.08), rng.range(0.3, 0.5), true);
  }
}
M.mottle = mottle;

function streak(f, n, w0, w1, c, op, mult) {
  const pts = ink.sample(f, n);
  ink.smooth(ink.ribbon(pts, (u) => lerp(w0, w1, u) * (u < 0.12 ? (0.4 + 5 * u) : 1)), true);
  ink.fill(c, op, mult);
}
M.streak = streak;

function streak3(x0, y0, x1, y1, x2, y2, x3, y3, w0, w1, c, op, mult) {
  ink.taper(x0, y0, x1, y1, x2, y2, x3, y3, w0, w1);
  ink.fill(c, op, mult);
}
M.streak3 = streak3;

// ---------------------------------------------------------------- petal
function round_half(W) {
  return function (v) {
    const m = 0.62;
    if (v < m) return W * (0.16 + 0.84 * pow(sin(pi / 2 * v / m), 1.3));
    const q = (v - m) / (1 - m);
    return W * sqrt(max(0, 1 - q * q));
  };
}

M.petal = function (rng, o) {
  o = o || {};
  const pointed = o.shape === "pointed";
  const W = or(o.w, () => pointed ? rng.range(0.15, 0.2) : rng.range(0.40, 0.48));
  const bend = or(o.bend, () => rng.sym(0.08));
  const t0 = or(o.tone, () => rng.range(0.34, 0.42));
  const u = lod();
  const fine = u > 0.45 && !ghost();
  const wave = ink.fbm1(rng, 3);
  const notch = (!pointed && rng.chance(0.4)) ? rng.range(0.03, 0.06) : 0;
  const spine = (v) => [bend * v * v, v];
  let half;
  if (pointed) half = (v) => W * 2 * pow(sin(pi * pow(v, 0.8)), 0.85) * (1 - 0.3 * v);
  else half = round_half(W);
  const edge = function (v, side) {
    let e = (pointed ? 0.012 : 0.03) * wave(v * 6 + (side > 0 ? 0 : 40)) * v;
    if (notch > 0 && v > 0.9) e = e - notch * (v - 0.9) * 10 * (1 - (v - 0.9) * 10);
    return e;
  };
  const outline = ink.blade(spine, u > 0.5 ? 28 : 18, half, half, edge);
  ink.smooth(outline, true);
  ink.clip();
  ink.flood(tone(t0), -1, -0.1, 1, 1.2);
  if (o.heart !== false) {
    for (let k = 1; k <= 8; k++) {
      ink.smooth(ink.blob(rng, 0, 0, W * (0.25 + 0.1 * k), 0.06 + 0.065 * k, 0.28, 9), true);
      ink.fill(white, 0.1);
    }
  }
  mottle(rng, -W * 1.2, 0.12, W * 1.2, 1.05, fine ? 15 : 6, pointed ? 0.06 : 0.12, t0 - 0.2, t0 + 0.2, fine ? 12 : 0);
  if (fine) {
    const n = rng.int(5, 8);
    for (let i = 1; i <= n; i++) {
      const f = rng.sym(0.95);
      const v0 = rng.range(0.15, 0.4), v1 = rng.range(0.7, 1.0);
      const x0 = f * half(v0) * 0.8 + bend * v0 * v0, x1 = f * half(v1) * 0.9 + bend * v1 * v1;
      streak3(x0, v0, x0 + (x1 - x0) * 0.3, lerp(v0, v1, 0.35), x1 * 0.95, lerp(v0, v1, 0.7), x1, v1,
        rng.range(0.03, 0.07), 0.005, tone(t0 - 0.25), rng.range(0.12, 0.25), true);
    }
  }
  ink.smooth(outline, true);
  ink.stroke(tone(0.08), 1.6 * u, ghost() ? 0.15 : 0.3, true);
  const ns = or(o.streaks, () => pointed ? rng.int(3, 5) : rng.int(9, 13));
  for (let k = 1; k <= ns; k++) {
    let f = (k - 0.5) / ns * 2 - 1 + rng.sym(0.05);
    let len = (pointed ? rng.range(0.4, 0.85) : rng.range(0.35, 0.8)) * (1 - 0.35 * f * f);
    if (pointed && k === floor((ns + 1) / 2)) { f = 0; len = rng.range(0.8, 0.92); }
    const x1 = f * half(len) * 0.85 + bend * len * len;
    const mx = f * half(len * 0.5) * 0.6 + rng.sym(0.02) + bend * len * len * 0.3;
    streak3(f * 0.03, 0.0, mx * 0.5, len * 0.3, mx, len * 0.6, x1, len,
      (pointed ? 0.6 : 1) * rng.range(0.022, 0.045), 0.002, white, rng.range(0.55, 0.9));
  }
  if (fine) {
    const n = rng.int(4, 7);
    for (let i = 1; i <= n; i++) {
      const f = rng.sym(0.85);
      const v0 = rng.range(0.2, 0.35), v1 = rng.range(0.75, 0.95);
      const x0 = f * half(v0) * 0.7 + bend * v0 * v0, x1 = f * half(v1) * 0.9 + bend * v1 * v1;
      ink.smooth(ink.sample(ink.bezier3(x0, v0, x0 + (x1 - x0) * 0.2, lerp(v0, v1, 0.4), x1 * 0.97, lerp(v0, v1, 0.75), x1, v1), 5), false);
      ink.stroke(tone(0.1), 0.15, rng.range(0.18, 0.32), true);
    }
  }
  ink.unclip();
  return outline;
};

// ---------------------------------------------------------------- flowers
function heart(rng, np, r) {
  for (let k = 1; k <= 2 * np; k++) {
    const a = (k - 0.5) * 360 / (2 * np) + rng.sym(8);
    ink.push(); ink.rotate(a);
    streak3(0, 0, 0.01, 0.1 * r, -0.01, 0.2 * r, 0, rng.range(0.24, 0.36) * r, 0.06 * r, 0.004 * r, white, 0.85);
    ink.pop();
  }
  ink.circle(0, 0, 0.13 * r); ink.fill(white, 0.9);
  if (!ghost()) {
    for (let i = 1; i <= 14; i++) {
      const a = rng.range(0, 2 * pi), d = rng.range(0.05, 0.12) * r;
      ink.moveto(0, 0); ink.lineto(d * cos(a), d * sin(a));
      ink.stroke(tone(0.1), 0.2, 0.7);
      ink.circle(d * cos(a), d * sin(a), 0.008 * r); ink.fill(tone(0.05), 0.9);
    }
  }
  ink.circle(0, 0, 0.042 * r); ink.fill(ink.accent(-0.15));
  ink.circle(0, 0, 0.022 * r); ink.fill(ink.accent(0.3));
}

M.flower = function (rng, s, o) {
  o = o || {};
  ink.push();
  ink.scale(s);
  ink.rotate(rng.range(0, 72));
  const np = or(o.petals, () => 5);
  const t0 = or(o.tone, () => rng.chance(0.25) ? rng.range(0.2, 0.28) : rng.range(0.3, 0.46));
  for (let k = 0; k <= np - 1; k++) {
    ink.push();
    ink.rotate(k * 360 / np + rng.sym(6));
    ink.scale(rng.range(0.9, 1.06));
    ink.translate(0, 0.04);
    M.petal(rng, { tone: t0 + rng.sym(0.04) });
    ink.pop();
  }
  heart(rng, np, 1);
  ink.pop();
};

// With distinct keys Lua's table.sort gives the same order as any correct
// sort: the keys here are sines of random angles, with no ties.
M.lily = function (rng, s, o) {
  o = o || {};
  ink.push();
  ink.scale(s);
  const tilt = or(o.tilt, () => rng.range(0.45, 0.62));
  const spin = rng.range(0, 60);
  const t0 = or(o.tone, () => rng.range(0.30, 0.38));
  const order = [];
  for (let k = 0; k <= 5; k++) order.push(spin + k * 60 + rng.sym(8));
  order.sort((a, b) => { const sa = sin(a * rad), sb = sin(b * rad); return sa > sb ? -1 : (sb > sa ? 1 : 0); });
  for (const a of order) {
    const back = sin(a * rad);
    ink.push();
    ink.scale(1, tilt);
    ink.rotate(a - 90);
    ink.scale(rng.range(0.88, 1.05));
    // Lua evaluates table fields in the order written
    const w = rng.range(0.11, 0.14);
    const tn = t0 + 0.1 * back * -0.8 + rng.sym(0.03);
    const bend = (rng.chance(0.5) ? 1 : -1) * rng.range(0.04, 0.14);
    const streaks = rng.int(3, 4);
    M.petal(rng, { shape: "pointed", w, tone: tn, bend, heart: false, streaks });
    ink.pop();
  }
  for (let k = 1; k <= 4; k++) {
    ink.smooth(ink.blob(rng, 0, 0, 0.05 + 0.05 * k, (0.05 + 0.05 * k) * tilt, 0.2, 9), true);
    ink.fill(white, 0.22);
  }
  if (!ghost()) {
    for (let k = 1; k <= 6; k++) {
      const a = (k - 3.5) * 16 + rng.sym(6);
      const L = rng.range(0.3, 0.48);
      const ex = L * sin(a * rad), ey = L * cos(a * rad);
      ink.smooth(ink.sample(ink.bezier3(0, 0, ex * 0.2, ey * 0.5, ex * 0.8, ey * 0.85, ex, ey), 6), false);
      ink.stroke(tone(0.12), 0.25, 0.85);
      ink.push(); ink.translate(ex, ey); ink.rotate(-a + rng.sym(30));
      ink.smooth(ink.blob(rng, 0, 0, 0.022, 0.04, 0.1, 6), true); ink.fill(tone(0.05));
      ink.pop();
      if (rng.chance(0.5)) { ink.circle(ex + rng.sym(0.03), ey + rng.range(0.02, 0.05), 0.008); ink.fill(ink.accent(0)); }
    }
  }
  ink.circle(0, 0, 0.035); ink.fill(ink.accent(-0.2));
  ink.pop();
};

M.blossom = function (rng, r, o) {
  o = o || {};
  ink.push();
  ink.scale(r);
  ink.rotate(rng.range(0, 72));
  const t0 = or(o.tone, () => rng.range(0.30, 0.45));
  for (let k = 0; k <= 4; k++) {
    ink.push();
    ink.rotate(k * 72 + rng.sym(8));
    ink.scale(rng.range(0.9, 1.08));
    const hw = round_half(rng.range(0.36, 0.44));
    const outline = ink.blade((v) => [0, v], 18, hw, hw);
    ink.smooth(outline, true); ink.fill(tone(t0 + rng.sym(0.05)));
    ink.smooth(outline, true); ink.clip();
    ink.smooth(ink.blob(rng, rng.sym(0.2), rng.range(0.5, 0.9), 0.35, 0.3, 0.3, 8), true);
    ink.fill(tone(t0 - 0.2), 0.3, true);
    streak3(0, 0, 0.02, 0.2, -0.02, 0.4, rng.sym(0.05), 0.55, 0.12, 0.01, white, 0.7);
    ink.smooth(outline, true); ink.stroke(tone(0.08), 1.2 * lod(), 0.25, true);
    ink.unclip();
    ink.pop();
  }
  ink.circle(0, 0, 0.22); ink.fill(white, 0.85);
  ink.circle(0, 0, 0.09); ink.fill(or(o.eye, () => tone(0.08)));
  ink.pop();
};

M.floret = function (rng, r, o) {
  o = o || {};
  let star = o.star;
  if (star === undefined || star === null) star = rng.chance(0.5);
  if (r * lod() < 0.07) {
    const ph = rng.range(0, 2 * pi), pts = [];
    for (let k = 0; k <= 9; k++) {
      const a = ph + k * pi / 5;
      const d = (k % 2 === 0) ? r : r * (star ? 0.32 : 0.62);
      pts.push([d * cos(a), d * sin(a)]);
    }
    ink.poly(pts, true); ink.fill(tone(or(o.tone, () => rng.range(0.22, 0.42))));
    const e = 0.2 * r;
    ink.poly([[e, 0], [0, e], [-e, 0], [0, -e]], true); ink.fill(or(o.eye, () => tone(0.05)));
    return;
  }
  const ph = rng.range(0, 2 * pi);
  for (let k = 0; k <= 4; k++) {
    const a = ph + k * 2 * pi / 5 + rng.sym(0.15);
    const c = cos(a), s = sin(a);
    const L = r * rng.range(0.85, 1.1);
    const w = star ? 0.26 : 0.42;
    let pts;
    if (star) pts = [[0, 0], [0.45 * L, w * L * 0.6], [L, 0], [0.45 * L, -w * L * 0.6]];
    else pts = [[0, 0], [0.3 * L, w * L], [0.85 * L, w * L * 0.8], [L, 0], [0.85 * L, -w * L * 0.8], [0.3 * L, -w * L]];
    for (let i = 0; i < pts.length; i++) { const p = pts[i]; pts[i] = [p[0] * c - p[1] * s, p[0] * s + p[1] * c]; }
    ink.smooth(pts, true, star ? 0.5 : 1);
  }
  const t0 = or(o.tone, () => rng.range(0.22, 0.42));
  ink.fill(tone(t0));
  if (r > 0.05 && !ghost()) { ink.circle(0, 0, 0.35 * r); ink.fill(white, 0.75); }
  ink.circle(0, 0, 0.16 * r); ink.fill(or(o.eye, () => tone(0.05)));
};

M.bud = function (rng, s, o) {
  o = o || {};
  ink.push(); ink.scale(s);
  const bend = rng.sym(0.1);
  const outline = ink.blade((v) => [bend * v * v, v], 18,
    (v) => 0.3 * pow(sin(pi * pow(v, 0.6)), 0.8), (v) => 0.3 * pow(sin(pi * pow(v, 0.6)), 0.8));
  const t0 = or(o.tone, () => rng.range(0.3, 0.42));
  ink.smooth(outline, true); ink.fill(tone(t0));
  ink.smooth(outline, true); ink.clip();
  mottle(rng, -0.3, 0, 0.3, 1, 5, 0.1, t0 - 0.2, t0 + 0.2, 0);
  streak3(-0.08, 0.05, -0.1, 0.35, -0.05, 0.65, bend * 0.8, 0.95, 0.06, 0.005, white, 0.7);
  ink.smooth(outline, true); ink.stroke(tone(0.06), 1.4 * lod(), 0.3, true);
  ink.unclip();
  for (let k = -1; k <= 1; k++) {
    const a = k * 24 + rng.sym(6);
    ink.push(); ink.translate(k * 0.05, -0.02); ink.rotate(a); ink.scale(0.06, k === 0 ? 0.22 : 0.32);
    ink.smooth(ink.blade((v) => [-k * 0.4 * v * v, v], 8, (v) => sin(pi * pow(v, 0.6)), (v) => sin(pi * pow(v, 0.6))), true);
    ink.pop();
  }
  ink.fill(tone(0.14), 0.9);
  ink.pop();
};

M.bell = function (rng, s, o) {
  o = o || {};
  ink.push(); ink.scale(s); ink.rotate(rng.sym(8));
  const t0 = or(o.tone, () => rng.range(0.3, 0.4));
  let pts;
  const side = function (sg) {
    const out = [];
    for (let i = 0; i <= 10; i++) {
      const v = i / 10;
      out.push([sg * (0.12 + 0.22 * pow(v, 1.4) + 0.08 * pow(v, 6)), -0.02 - 0.82 * v]);
    }
    return out;
  };
  const R = side(1), Lft = side(-1);
  pts = [];
  for (const p of R) pts.push(p);
  const tips = [[0.44, -0.98], [0.12, -1.0], [-0.16, -1.0], [-0.44, -0.98]];
  const sinus = [[0.27, -0.86], [-0.02, -0.9], [-0.29, -0.86]];
  { const x = tips[0][0] + rng.sym(0.03); pts.push([x, tips[0][1] + rng.sym(0.03)]); }
  for (let i = 1; i <= 3; i++) {
    pts.push([sinus[i - 1][0], sinus[i - 1][1] + rng.sym(0.02)]);
    const x = tips[i][0] + rng.sym(0.03);
    pts.push([x, tips[i][1] + rng.sym(0.03)]);
  }
  for (let i = Lft.length - 1; i >= 0; i--) pts.push(Lft[i]);
  ink.smooth(pts, true, 0.7); ink.fill(tone(t0));
  ink.smooth(pts, true, 0.7); ink.clip();
  mottle(rng, -0.5, -1.0, 0.5, 0, 10, 0.12, t0 - 0.2, t0 + 0.2, 10);
  for (let k = -2; k <= 2; k++) {
    const x = k * 0.1;
    const even = lmod(k, 2) === 0;
    streak3(x * 0.3, -0.05, x * 0.8, -0.35, x * 1.3, -0.65, x * 1.9 + rng.sym(0.03), -0.92, 0.02, 0.012,
      even ? white : tone(0.08), even ? 0.55 : 0.3, !even);
  }
  ink.smooth(pts, true, 0.7); ink.stroke(tone(0.06), 1.5 * lod(), 0.3, true);
  ink.unclip();
  ink.smooth(pts, true, 0.7); ink.stroke(tone(0.08), 0.18, 0.35);
  for (let k = -1; k <= 1; k++) {
    ink.push(); ink.translate(0, 0.02); ink.rotate(180 + k * 40 + rng.sym(8)); ink.scale(0.08, 0.26);
    ink.smooth(ink.blade((v) => [0, v], 8, (v) => sin(pi * pow(v, 0.7)), (v) => sin(pi * pow(v, 0.7))), true);
    ink.pop();
  }
  ink.fill(tone(0.1));
  ink.circle(0, 0.02, 0.06); ink.fill(tone(0.08));
  ink.pop();
};

// ---------------------------------------------------------------- foliage
M.leaf = function (rng, o) {
  o = o || {};
  const W = or(o.w, () => rng.range(0.20, 0.27));
  const bend = or(o.bend, () => rng.sym(0.25));
  const lobes = or(o.lobes, () => rng.int(3, 5));
  const depth = or(o.depth, () => rng.range(0.3, 0.7));
  const t0 = or(o.tone, () => rng.range(0.26, 0.38));
  const u = lod();
  const fine = u > 0.6 && !ghost();
  const spine = (v) => [bend * v * v - 0.3 * bend * v, v];
  const tangent = function (v) {
    const [x0, y0] = spine(max(0, v - 0.01)); const [x1, y1] = spine(min(1, v + 0.01));
    const dx = x1 - x0, dy = y1 - y0; const L = sqrt(dx * dx + dy * dy);
    return [dx / L, dy / L];
  };
  const envelope = (v) => W * 2.3 * pow(v, 0.55) * pow(1 - v, 0.95);
  const teeth = (v) => 0.006 * (1 - abs(2 * lmod(v * 9, 1) - 1));
  const veins = [];
  const bodyw = depth > 0 ? (1 - 0.75 * depth) : 1;
  const hb = (v) => envelope(v) * bodyw;
  const outline = ink.blade(spine, u > 0.6 ? 36 : 24, hb, hb, (v) => (depth > 0 ? 0 : 1) * teeth(v * 3));
  const shapes = [outline];
  if (depth > 0) {
    for (let side = -1; side <= 1; side += 2) {
      for (let k = 1; k <= lobes; k++) {
        const v = 0.1 + 0.72 * (k - (side > 0 ? 0.25 : 0.75)) / lobes;
        const [x0, y0] = spine(v);
        const [tx, ty] = tangent(v);
        const reach = envelope(min(0.95, v + 0.08)) * rng.range(0.95, 1.15);
        const ang = rng.range(38, 58) * rad;
        const c = cos(ang), sn = sin(ang) * side;
        const dx = tx * c - ty * sn, dy = tx * sn + ty * c;
        const L = reach / sin(ang) * 0.95;
        const lb = rng.sym(0.25) - side * 0.15;
        const ls = (t) => [x0 + dx * L * t - dy * lb * L * t * t, y0 + dy * L * t + dx * lb * L * t * t];
        const lw = (t) => L * rng.range(0.26, 0.3) * pow(sin(pi * pow(t, 0.62)), 0.75);
        const lobe = ink.blade(ls, 11, lw, lw, (t, sd) => t > 0.2 ? teeth(t * 1.4 + k) * L * 4 : 0);
        shapes.push(lobe);
        const [mx, my] = ls(0.45);
        const [ex, ey] = ls(0.92);
        veins.push([x0, y0, mx, my, ex, ey]);
      }
    }
  }
  const trace = () => { for (const sh of shapes) ink.smooth(sh, true, 0.8); };
  trace(); ink.fill(tone(t0));
  trace(); ink.clip();
  const sd = rng.chance(0.5) ? 1 : -1;
  const hp = [];
  for (let i = 0; i <= 30; i++) { const [x, y] = spine(i / 30); hp.push([x, y]); }
  hp.push([sd * 2, 1]); hp.push([sd * 2, 0]);
  ink.poly(hp, true);
  ink.fill(tone(0.12), 0.28, true);
  mottle(rng, -W * 2.5, 0, W * 2.5, 1, fine ? 13 : 6, 0.11, t0 - 0.2, t0 + 0.22, fine ? 12 : 0);
  trace();
  ink.stroke(tone(0.06), 1.3 * u, 0.22, true);
  streak(spine, 10, 0.03, 0.003, white, 0.78);
  for (const vn of veins) {
    const [x0, y0, mx, my, ex, ey] = vn;
    streak3(x0, y0, mx, my, mx + (ex - mx) * 0.5, my + (ey - my) * 0.5, ex, ey, 0.017, 0.002, white, rng.range(0.5, 0.75));
  }
  if (depth === 0 || veins.length === 0) {
    for (let k = 1; k <= 9; k++) {
      const v = (k - 0.3) / 10 * 0.9;
      const sg = (k % 2 === 0) ? 1 : -1;
      const [x0, y0] = spine(v);
      const [tx, ty] = tangent(v);
      const nx = -ty * sg, ny = tx * sg;
      const L = hb(v) * rng.range(0.75, 0.95);
      streak3(x0, y0, x0 + nx * L * 0.4, y0 + ny * L * 0.4, x0 + nx * L * 0.75 + tx * L * 0.3, y0 + ny * L * 0.75 + ty * L * 0.3,
        x0 + nx * L * 0.95 + tx * L * 0.6, y0 + ny * L * 0.95 + ty * L * 0.6, 0.014, 0.002, white, rng.range(0.45, 0.7));
    }
  }
  ink.unclip();
  if (depth === 0) {
    ink.smooth(outline, true, 0.8);
    ink.stroke(tone(0.05), 0.18, ghost() ? 0.15 : 0.4);
  }
};

M.leaflet = function (rng, o) {
  o = o || {};
  const W = or(o.w, () => rng.range(0.16, 0.24));
  const bend = or(o.bend, () => rng.sym(0.2));
  const t0 = or(o.tone, () => rng.range(0.2, 0.34));
  const spine = (v) => [bend * v * v, v];
  const half = (v) => W * 2.2 * pow(v, 0.5) * pow(1 - v, 0.9);
  const outline = ink.blade(spine, 18, half, half);
  const c = outline.c, nrm = outline.nrm;
  ink.smooth(outline, true); ink.fill(tone(t0));
  if (lod() > 0.25 && !ghost()) {
    ink.smooth(outline, true); ink.clip();
    const sd = rng.chance(0.5) ? 1 : -1;
    const hp = [];
    for (let i = 0; i < c.length; i++) hp.push(c[i]);
    for (let i = c.length - 1; i >= 0; i--) hp.push([c[i][0] + sd * nrm[i][0], c[i][1] + sd * nrm[i][1]]);
    ink.poly(hp, true); ink.fill(tone(0.08), 0.3, true);
    streak(spine, 10, 0.03, 0.003, white, 0.65);
    ink.unclip();
  }
};

// ---------------------------------------------------------------- stems and sprays
M.stem = function (pts, w0, w1, c, op, tip) {
  const wbp = (w0 + w1) / 2 * ink.unit() * ink.CM;
  if (wbp < 0.7) {
    ink.smooth(pts, false);
    ink.stroke(or(c, () => tone(0.07)), wbp, op);
    return;
  }
  let width = (t) => lerp(w0, w1, t);
  if (nz(tip) && tip !== false) {
    const L = ink.arclen(pts).total;
    const f = min(1, tip / max(L, 1e-9));
    width = (t) => lerp(w0, w1, t) * (t > 1 - f ? lerp(1, 0.15, (t - 1 + f) / f) : 1);
  }
  ink.smooth(ink.ribbon(pts, width), true);
  ink.fill(or(c, () => tone(0.07)), op);
};

M.branch_path = function (rng, sx, sy, tx, ty, bx, by, ax, ay) {
  const dx = bx - sx, dy = by - sy;
  const d = sqrt(dx * dx + dy * dy);
  if (tx * dx + ty * dy < -0.3 * d) { tx = -tx; ty = -ty; }
  const turn = (tx * dy - ty * dx > 0 ? 1 : -1) * rng.range(28, 48) * rad;
  const ox = tx * cos(turn) - ty * sin(turn), oy = tx * sin(turn) + ty * cos(turn);
  return ink.sample(ink.bezier3(sx, sy, sx + ox * d * 0.45, sy + oy * d * 0.45, bx - ax * d * 0.4, by - ay * d * 0.4, bx, by),
    max(6, floor(d / 0.15)));
};

function walk(x, y, h, L, n) {
  const pts = [[x, y]], ds = L / n;
  for (let i = 1; i <= n; i++) {
    const a = h((i - 0.5) * ds) * rad;
    x = x + ds * cos(a); y = y + ds * sin(a);
    pts.push([x, y]);
  }
  return pts;
}
M.walk = walk;

function curl(rng, x, y, h0, L, side, t0, wbase) {
  const turn = rng.range(170, 270);
  const N = 36;
  const pts = walk(x, y, (s) => h0 + side * turn * pow(s / L, 2.3), L, N);
  M.stem(pts, wbase, 0.006, tone(0.1));
  const nrm = ink.normals(pts);
  const n = rng.int(11, 17);
  for (let k = 1; k <= n; k++) {
    const f = 0.18 + 0.82 * pow(k / n, 0.75);
    const i = max(2, min(pts.length, floor(f * N + 1.5)));          // Lua index
    const sg = (k % 2 === 0) ? 1 : -1;
    const px = pts[i - 1][0], py = pts[i - 1][1];
    const stalk = lerp(0.1, 0.02, f) * rng.range(0.7, 1.2);
    const qx = px + nrm[i - 1][0] * sg * stalk, qy = py + nrm[i - 1][1] * sg * stalk;
    if (stalk > 0.03) { ink.moveto(px, py); ink.lineto(qx, qy); ink.stroke(tone(0.12), 0.25, 0.9); }
    const r = lerp(0.115, 0.03, f) * rng.range(0.85, 1.15);
    ink.push(); ink.translate(qx, qy);
    if (f > 0.8) { ink.circle(0, 0, r * 0.6); ink.fill(tone(t0 - 0.06)); }
    else M.floret(rng, r, { star: false, tone: t0 + rng.sym(0.08) });
    ink.pop();
  }
  return pts;
}

M.cyme = function (rng, L, o) {
  o = o || {};
  const side = or(o.side, () => rng.chance(0.5) ? 1 : -1);
  const t0 = rng.range(0.22, 0.36);
  const pts = curl(rng, 0, 0, 90 + rng.sym(10), L, side, t0, 0.026);
  if ((o.fork !== false) && rng.chance(o.fork ? 1 : 0.6)) {
    const i = floor(pts.length * rng.range(0.25, 0.4));            // Lua index
    const a = pts[i], b = pts[i - 1];                               // Lua: pts[i + 1], pts[i]
    const h = Math.atan2(a[1] - b[1], a[0] - b[0]) / rad;
    const h2 = h - side * rng.range(30, 50);
    curl(rng, b[0], b[1], h2, L * rng.range(0.45, 0.65), -side, t0 + 0.04, 0.018);
  }
};

M.sprig = function (rng, L, o) {
  o = o || {};
  const depth = or(o.depth, () => 4);
  const t0 = rng.range(0.22, 0.4);
  const branch = function (x, y, a, len, d, w) {
    const bend = rng.sym(20);
    const pts = walk(x, y, (s) => a + bend * s / len, len, 6);
    M.stem(pts, w, w * 0.7, tone(0.1));
    const ex = pts[pts.length - 1][0], ey = pts[pts.length - 1][1];
    const ea = a + bend;
    if (d === 0) {
      ink.push(); ink.translate(ex, ey);
      if (rng.chance(0.7)) M.floret(rng, rng.range(0.045, 0.075), { tone: t0 + rng.sym(0.08) });
      else { ink.circle(0, 0, rng.range(0.018, 0.028)); ink.fill(tone(t0 - 0.05)); }
      ink.pop();
      return;
    }
    if (d >= depth - 1 && rng.chance(0.7)) {
      const sg = rng.chance(0.5) ? 1 : -1;
      ink.push(); ink.translate(ex, ey); ink.rotate(ea - 90 + sg * rng.range(40, 70)); ink.scale(len * rng.range(0.5, 0.8));
      M.leaflet(rng, { w: 0.14 });
      ink.pop();
    }
    const kids = rng.chance(0.25) ? 3 : 2;
    for (let k = 1; k <= kids; k++) {
      const da = (kids === 2) ? (k === 1 ? -1 : 1) * rng.range(16, 34) : (k - 2) * rng.range(22, 36);
      branch(ex, ey, ea + da, len * rng.range(0.58, 0.74), d - 1, w * 0.72);
    }
  };
  branch(0, 0, 90 + rng.sym(8), L * 0.36, depth, 0.024);
};

M.umbel = function (rng, R, o) {
  const nr = rng.int(9, 13);
  for (let k = 1; k <= nr; k++) {
    const a = 90 + (k - (nr + 1) / 2) * (110 / nr) + rng.sym(4);
    const L = R * rng.range(0.78, 1.0) * (1 - 0.15 * abs(a - 90) / 55);
    const ex = L * cos(a * rad), ey = L * sin(a * rad);
    ink.smooth(ink.sample(ink.bezier3(0, 0, ex * 0.15, ey * 0.5, ex * 0.6, ey * 0.95, ex, ey), 6), false);
    ink.stroke(tone(0.12), 0.25, 0.9);
    const ns = rng.int(5, 8);
    for (let j = 1; j <= ns; j++) {
      const b = a + (j - (ns + 1) / 2) * 16 + rng.sym(5);
      const l = R * rng.range(0.12, 0.2);
      const fx = ex + l * cos(b * rad), fy = ey + l * sin(b * rad);
      ink.moveto(ex, ey); ink.lineto(fx, fy); ink.stroke(tone(0.14), 0.18, 0.85);
      ink.push(); ink.translate(fx, fy);
      const fr = R * rng.range(0.035, 0.05);
      M.floret(rng, fr, { star: true, tone: rng.range(0.25, 0.42) });
      ink.pop();
    }
  }
  for (let k = -1; k <= 1; k++) {
    ink.push(); ink.rotate(k * 40 + rng.sym(10) + 180); ink.scale(R * rng.range(0.15, 0.22));
    M.leaflet(rng, { w: 0.06, bend: k * 0.2 });
    ink.pop();
  }
};

function tuft(x, y, a, l) {
  for (let j = -2; j <= 2; j++) {
    const b = a + j * 0.32;
    ink.moveto(x, y); ink.lineto(x + l * cos(b), y + l * sin(b));
  }
}
M.seedhead = function (rng, r, o) {
  o = o || {};
  const fine = lod() * r > 0.2 && !ghost();
  const n = fine ? rng.int(26, 34) : 16;
  const gone = rng.range(0, 2 * pi);
  for (let k = 1; k <= n; k++) {
    const a = 2 * pi * (k + rng.sym(0.3)) / n;
    if (!(abs(lmod(a - gone + pi, 2 * pi) - pi) < 0.5 && rng.chance(0.7))) {
      const L = r * rng.range(0.72, 0.86);
      const c = cos(a), s = sin(a);
      ink.moveto(0.1 * r * c, 0.1 * r * s); ink.lineto(L * c, L * s);
      if (fine) tuft(L * c, L * s, a, r * rng.range(0.14, 0.2));
    }
  }
  ink.stroke(tone(0.16), 0.22, 0.85);
  ink.circle(0, 0, 0.13 * r); ink.fill(tone(0.12));
  if (fine) {
    for (let i = 1; i <= 10; i++) {
      const x = rng.sym(0.08 * r), y = rng.sym(0.08 * r);
      speck(x, y, 0.03 * r, rng.range(0, pi));
    }
    ink.fill(tone(0.04), 0.8);
  }
  const side = or(o.side, () => rng.chance(0.5) ? 1 : -1);
  const ndrift = or(o.drift, () => rng.int(2, 4));
  for (let i = 1; i <= ndrift; i++) {
    const d = r * rng.range(1.3, 2.4);
    const a = (90 - side * rng.range(15, 60)) * rad;
    const x = d * cos(a), y = d * sin(a);
    const tilt = (90 + rng.sym(35)) * rad;
    const l = r * 0.32;
    const tx = x + l * cos(tilt), ty = y + l * sin(tilt);
    ink.moveto(x, y); ink.lineto(tx, ty);
    tuft(tx, ty, tilt, r * 0.17);
    ink.stroke(tone(0.18), 0.2, 0.8);
    ink.push(); ink.translate(x, y); ink.rotate(tilt / rad - 90);
    ink.smooth(ink.blade((v) => [0, -0.12 * r * v], 6, (v) => 0.025 * r * sin(pi * v), (v) => 0.025 * r * sin(pi * v)), true);
    ink.fill(tone(0.1));
    ink.pop();
  }
};

M.tendril = function (rng, s) {
  const pts = [];
  const turns = rng.range(1.6, 2.3);
  for (let i = 0; i <= 50; i++) {
    const t = i / 50;
    const a = t * turns * 2 * pi;
    const r = s * pow(1 - 0.92 * t, 1.6);
    pts.push([r * cos(a) - s, r * sin(a)]);
  }
  M.stem(pts, 0.022, 0.004, tone(0.12));
};

// ---------------------------------------------------------------- accents
M.sparkle = function (rng, r, o) {
  o = o || {};
  const c = or(o.color, () => ink.accent(0));
  const k = 0.12;
  ink.poly([[0, r], [k * r, k * r], [r * 0.75, 0], [k * r, -k * r], [0, -r], [-k * r, -k * r], [-r * 0.75, 0], [-k * r, k * r]], true);
  ink.fill(c);
  if (o.rays !== false) {
    ink.moveto(0, r * 1.15); ink.lineto(0, r * 1.7); ink.moveto(0, -r * 1.15); ink.lineto(0, -r * 1.7);
    ink.stroke(c, 0.2, 0.8);
    ink.circle(0, r * 1.9, r * 0.07); ink.circle(0, -r * 1.9, r * 0.07); ink.fill(c, 0.8);
  }
};

M.rosette = function (rng, r, o) {
  const c = or(o && o.color, () => ink.accent(0));
  for (let k = 0; k <= 3; k++) {
    const a = k * pi / 2 + pi / 4;
    ink.circle(r * 0.5 * cos(a), r * 0.5 * sin(a), r * 0.42);
  }
  ink.stroke(c, 0.22, 0.85);
  ink.circle(0, 0, r * 0.14); ink.fill(c);
  ink.moveto(0, r * 1.05); ink.lineto(0, r * 1.5); ink.moveto(0, -r * 1.05); ink.lineto(0, -r * 1.5);
  ink.stroke(c, 0.2, 0.7);
};

M.hedera = function (rng, s, o) {
  const c = or(o && o.color, () => ink.accent(0));
  ink.push(); ink.scale(s);
  const pts = [];
  for (let i = 0; i <= 47; i++) {
    const t = i / 48 * 2 * pi;
    const x = 16 * pow(sin(t), 3);
    const y = 13 * cos(t) - 5 * cos(2 * t) - 2 * cos(3 * t) - cos(4 * t);
    pts.push([x / 17, (y - 5) / 17]);
  }
  ink.push(); ink.rotate(-38);
  ink.smooth(pts, true); ink.fill(c);
  ink.moveto(0, -0.05); ink.curveto(0.02, -0.4, -0.02, -0.8, 0, -1.12);
  ink.moveto(0, -0.35); ink.curveto(0.15, -0.38, 0.3, -0.32, 0.42, -0.22);
  ink.moveto(0, -0.35); ink.curveto(-0.15, -0.38, -0.3, -0.32, -0.42, -0.22);
  ink.stroke(ink.paper, 0.35);
  ink.pop();
  const stem = [[0, 0], [0.12, 0.28], [0.38, 0.42], [0.6, 0.3], [0.52, 0.1], [0.36, 0.2], [0.48, 0.36], [0.85, 0.36], [1.4, 0.3], [2.0, 0.28]];
  M.stem(stem, 0.05, 0.012, c);
  ink.circle(-0.25, 0.42, 0.04); ink.circle(0.95, 0.6, 0.035); ink.circle(0.7, -0.05, 0.03); ink.fill(c, 0.85);
  const r = ink.to_page(2.0, 0.28);
  ink.pop();
  return r;                                   // Lua: return rx, ry
};

// ---------------------------------------------------------------- visitors
function ellipse(cx, cy, rx, ry, n) {
  const pts = [];
  for (let i = 0; i <= n - 1; i++) { const a = 2 * pi * i / n; pts.push([cx + rx * cos(a), cy + ry * sin(a)]); }
  return pts;
}

function wing(rng, pts, t0, rx, ry, spots, fine) {
  ink.smooth(pts, true); ink.fill(tone(t0));
  ink.smooth(pts, true); ink.clip();
  mottle(rng, -1.2, -1.2, 1.2, 1.2, fine ? 9 : 4, 0.14, t0 - 0.2, t0 + 0.2, fine ? 8 : 0);
  ink.smooth(pts, true); ink.stroke(tone(0.05), 0.26 * lod() * ink.CM, ghost() ? 0.25 : 0.55, true);
  for (let i = 1; i <= pts.length; i++) {                 // Lua index
    const p = pts[i - 1];
    const f = rng.range(0.7, 0.88);
    const ex = rx + (p[0] - rx) * f, ey = ry + (p[1] - ry) * f;
    streak3(rx, ry, lerp(rx, ex, 0.3), lerp(ry, ey, 0.4), lerp(rx, ex, 0.7), lerp(ry, ey, 0.75), ex, ey,
      0.035, 0.004, white, rng.range(0.35, 0.6));
    if (spots && fine && i > 1 && i < pts.length) {
      const cx = rx + (p[0] - rx) * 0.9, cy = ry + (p[1] - ry) * 0.9;
      ink.circle(cx, cy, rng.range(0.025, 0.04)); ink.fill(white, 0.8);
    }
  }
  ink.unclip();
}

M.butterfly = function (rng, s, o) {
  o = o || {};
  const open = or(o.open, () => 1);
  ink.push(); ink.scale(s / 2);
  const fine = lod() > 0.3 && !ghost();
  const t0 = or(o.tone, () => rng.range(0.28, 0.4));
  const FW = [[0.05, 0.1], [0.3, 0.45], [0.65, 0.68], [0.92, 0.66], [1.0, 0.5], [0.88, 0.25], [0.55, 0.05], [0.15, -0.02]];
  const HW = [[0.06, -0.02], [0.45, -0.02], [0.72, -0.22], [0.7, -0.5], [0.5, -0.72], [0.25, -0.7], [0.08, -0.35]];
  for (const w of [FW, HW]) for (const p of w) { const a = p[0] + rng.sym(0.03); const b = p[1] + rng.sym(0.03); p[0] = a; p[1] = b; }
  const eye = rng.chance(0.7);
  for (const sx of [-1, 1]) {
    const side = (w) => w.map((p) => [sx * p[0] * open, p[1]]);
    wing(rng, side(HW), t0 + 0.06, sx * 0.04 * open, -0.04, true, fine);
    if (eye && fine) {
      const ex = sx * 0.43 * open, ey = -0.42;
      ink.smooth(ellipse(ex, ey, 0.11 * open, 0.11, 10), true); ink.fill(tone(0.08), 0.85);
      ink.smooth(ellipse(ex, ey, 0.07 * open, 0.07, 10), true); ink.fill(white, 0.85);
      ink.smooth(ellipse(ex, ey, 0.035 * open, 0.035, 8), true); ink.fill(ink.accent(0));
    }
  }
  for (const sx of [-1, 1]) {
    const w = FW.map((p) => [sx * p[0] * open, p[1]]);
    wing(rng, w, t0, sx * 0.04 * open, 0.04, true, fine);
  }
  const hb = (v) => 0.05 * sin(pi * pow(v, 0.7));
  ink.smooth(ink.blade((v) => [0, -0.62 + 0.62 * v], 10, hb, hb), true); ink.fill(tone(0.06));
  ink.smooth(ellipse(0, 0.08, 0.075, 0.13, 10), true); ink.fill(tone(0.04));
  ink.circle(0, 0.27, 0.06); ink.fill(tone(0.04));
  if (fine) {
    for (const sx of [-1, 1]) {
      const ex = sx * rng.range(0.22, 0.3), ey = rng.range(0.78, 0.9);
      ink.moveto(sx * 0.02, 0.31); ink.curveto(sx * 0.05, 0.5, ex * 0.6, ey * 0.9, ex, ey);
      ink.stroke(tone(0.08), 0.35);
      ink.circle(ex, ey, 0.025); ink.fill(tone(0.06));
    }
    streak3(-0.015, -0.55, -0.02, -0.35, -0.02, -0.1, -0.01, 0.0, 0.015, 0.004, white, 0.45);
  }
  ink.pop();
};

M.bee = function (rng, s, o) {
  o = o || {};
  ink.push(); ink.scale(s);
  const fine = lod() > 0.25 && !ghost();
  if (o.trail !== false && !ghost()) {
    const R = 0.32, c = rng.range(0.16, 0.22), turns = rng.range(1.2, 1.6);
    const side = rng.chance(0.5) ? 1 : -1;
    const pts = [];
    for (let i = 0; i <= 60; i++) {
      const th = i / 60 * turns * 2 * pi;
      pts.push([side * R * sin(th), -0.62 - c * th + R * (cos(th) - 1) * 0.6]);
    }
    ink.smooth(pts, false);
    ink.stroke(tone(0.18), 0.9, 0.7, false, "[0 2.6] 0");
  }
  const ab = ellipse(0, -0.2, 0.19, 0.3, 16);
  ink.smooth(ab, true); ink.fill(tone(0.38));
  ink.smooth(ab, true); ink.clip();
  for (let k = 0; k <= 2; k++) {
    const y = -0.06 - 0.14 * k;
    ink.poly([[-0.3, y + 0.035], [0, y + 0.06], [0.3, y + 0.035], [0.3, y - 0.035], [0, y - 0.01], [-0.3, y - 0.035]], true);
  }
  ink.fill(tone(0.05), 0.9);
  if (fine) mottle(rng, -0.2, -0.5, 0.2, 0.1, 4, 0.06, 0.2, 0.55, 4);
  ink.smooth(ab, true); ink.stroke(tone(0.05), 0.12 * lod() * ink.CM, 0.4, true);
  streak3(-0.1, -0.38, -0.13, -0.25, -0.12, -0.12, -0.08, 0.0, 0.04, 0.008, white, 0.55);
  ink.unclip();
  ink.poly([[-0.025, -0.48], [0, -0.58], [0.025, -0.48]], true); ink.fill(tone(0.05));
  if (fine) {
    for (const sx of [-1, 1]) {
      for (let k = 0; k <= 2; k++) {
        const y0 = 0.17 - 0.06 * k;
        const ex = sx * rng.range(0.26, 0.32), ey = y0 - 0.12 + 0.08 * (1 - k) + rng.sym(0.03);
        ink.moveto(sx * 0.08, y0); ink.curveto(sx * 0.18, y0 + 0.04, ex * 0.9, ey + 0.05, ex, ey);
      }
    }
    ink.stroke(tone(0.08), 0.35);
  }
  ink.smooth(ink.blob(rng, 0, 0.15, 0.14, 0.13, 0.18, 12), true); ink.fill(tone(0.06));
  if (fine) mottle(rng, -0.14, 0.03, 0.14, 0.28, 3, 0.05, 0.02, 0.3, 6);
  ink.smooth(ellipse(0, 0.33, 0.09, 0.075, 10), true); ink.fill(tone(0.04));
  for (const sx of [-1, 1]) { ink.moveto(sx * 0.03, 0.38); ink.lineto(sx * 0.07, 0.48); ink.lineto(sx * 0.14, 0.53); }
  ink.stroke(tone(0.06), 0.3);
  for (const sx of [-1, 1]) {
    const wls = [[0.5, 0.16, 32], [0.36, 0.12, 52]];
    for (let k = 1; k <= 2; k++) {
      const wl = wls[k - 1];
      ink.push(); ink.translate(sx * 0.07, 0.17 - 0.04 * k); ink.rotate(sx > 0 ? -wl[2] : 180 + wl[2]);
      const w = ellipse(wl[0] / 2, 0, wl[0] / 2, wl[1] / 2, 14);
      ink.smooth(w, true); ink.fill(tone(0.85), 0.55);
      ink.smooth(w, true); ink.stroke(tone(0.15), 0.3, 0.75);
      if (fine) {
        ink.moveto(0.02, 0); ink.curveto(wl[0] * 0.3, 0.02, wl[0] * 0.6, 0.01, wl[0] * 0.85, 0);
        ink.moveto(wl[0] * 0.3, 0.01); ink.lineto(wl[0] * 0.55, wl[1] * 0.4);
        ink.stroke(tone(0.2), 0.2, 0.6);
      }
      ink.pop();
    }
  }
  ink.pop();
};

M.snail = function (rng, s, o) {
  o = o || {};
  ink.push(); ink.scale(s);
  const fine = lod() > 0.25 && !ghost();
  const body = [[0.0, -0.78], [-0.01, -0.3], [0.0, 0.3], [0.04, 0.58], [0.12, 0.7], [0.22, 0.66],
    [0.24, 0.5], [0.2, 0.32], [0.17, 0.0], [0.12, -0.45], [0.05, -0.7]];
  for (const p of body) p[0] = p[0] * (1 + rng.sym(0.08));
  const tb = or(o.tone, () => rng.range(0.5, 0.6));
  ink.smooth(body, true); ink.fill(tone(tb));
  ink.smooth(body, true); ink.clip();
  if (fine) mottle(rng, -0.1, -0.8, 0.3, 0.8, 5, 0.1, tb - 0.25, tb + 0.15, 10);
  ink.moveto(-0.05, -0.8); ink.lineto(-0.05, 0.7); ink.lineto(0.04, 0.7); ink.lineto(0.04, -0.8); ink.close();
  ink.fill(tone(0.15), 0.35, true);
  ink.smooth(body, true); ink.stroke(tone(0.08), 0.1 * lod() * ink.CM, 0.4, true);
  ink.unclip();
  const feel = [[0.17, 0.66, 0.36, 1.02], [0.1, 0.7, 0.18, 1.04], [0.05, 0.68, 0.0, 0.84]];
  for (let k = 1; k <= 3; k++) {
    const f = feel[k - 1];
    ink.moveto(f[0], f[1]); ink.curveto(f[0] + 0.02, f[1] + 0.12, f[2] - 0.04, f[3] - 0.1, f[2], f[3]);
    ink.stroke(tone(0.12), k < 3 ? 0.45 : 0.35);
    if (k < 3) { ink.circle(f[2], f[3], 0.028); ink.fill(tone(0.05)); }
  }
  const cx = 0.36, cy = 0.0, R = 0.42;
  const t0 = rng.range(0.22, 0.32);
  const disc = ink.blob(rng, cx, cy, R, R * 0.96, 0.03, 16);
  ink.smooth(disc, true); ink.fill(tone(t0));
  ink.smooth(disc, true); ink.clip();
  mottle(rng, cx - R, cy - R, cx + R, cy + R, fine ? 7 : 3, 0.1, t0 - 0.18, t0 + 0.22, fine ? 10 : 0);
  const turns = rng.range(2.3, 2.7), ph = rng.range(0, 2 * pi);
  const sp = [], dk = [];
  for (let i = 0; i <= 50; i++) {
    const t = i / 50;
    const a = ph + t * turns * 2 * pi;
    const r = R * 0.95 * pow(t, 1.15);
    sp.push([cx + r * cos(a), cy + r * sin(a)]);
    const r2 = R * 0.95 * pow(max(0, t - 0.12), 1.15);
    dk.push([cx + r2 * cos(a), cy + r2 * sin(a)]);
  }
  ink.smooth(dk, false); ink.stroke(tone(0.05), 0.07 * lod() * ink.CM, 0.6, true);
  ink.smooth(sp, false); ink.stroke(white, 0.05 * lod() * ink.CM, 0.75);
  ink.smooth(disc, true); ink.stroke(tone(0.05), 0.12 * lod() * ink.CM, 0.5, true);
  ink.unclip();
  ink.pop();
};

M.bird = function (rng, s, o) {
  o = o || {};
  ink.push(); ink.scale(or(o.facing, () => 1) * s, s);
  const fine = lod() > 0.3 && !ghost();
  const t0 = or(o.tone, () => rng.range(0.3, 0.38));
  const hw = (v) => 0.055 * pow(sin(pi * pow(v, 0.4)), 0.6);
  for (let k = 1; k <= 4; k++) {
    const L = rng.range(0.42, 0.5);
    ink.push(); ink.translate(-0.26, 0.28); ink.rotate(rng.range(-150, -140) + 7 * k - 90);
    const f = ink.blade((v) => [0, v * L], 10, hw, hw);
    ink.smooth(f, true); ink.fill(tone(0.12 + 0.05 * k));
    ink.smooth(f, true); ink.stroke(tone(0.05), 0.3, 0.5);
    ink.pop();
  }
  const body = [[0.37, 0.56], [0.3, 0.665], [0.15, 0.64], [-0.03, 0.54], [-0.22, 0.4], [-0.31, 0.3],
    [-0.27, 0.22], [-0.08, 0.12], [0.12, 0.12], [0.27, 0.27], [0.35, 0.42]];
  for (const p of body) { const a = p[0] + rng.sym(0.012); const b = p[1] + rng.sym(0.012); p[0] = a; p[1] = b; }
  ink.smooth(body, true); ink.fill(tone(t0));
  ink.smooth(body, true); ink.clip();
  for (let k = 1; k <= 4; k++) {
    ink.smooth(ink.blob(rng, 0.17, 0.27, 0.08 + 0.04 * k, 0.06 + 0.03 * k, 0.2, 9), true);
    ink.fill(white, 0.2);
  }
  mottle(rng, -0.35, 0.1, 0.4, 0.7, fine ? 10 : 4, 0.07, t0 - 0.2, t0 + 0.2, fine ? 10 : 0);
  if (fine) {
    for (let i = 1; i <= 14; i++) {
      const x = rng.range(0.08, 0.3), y = rng.range(0.16, 0.42);
      ink.push(); ink.translate(x, y); ink.rotate(rng.range(-20, 20));
      ink.smooth(ellipse(0, 0, 0.012, 0.022, 6), true);
      ink.pop();
    }
    ink.fill(tone(0.1), 0.7);
  }
  ink.smooth(ink.blob(rng, 0.24, 0.66, 0.15, 0.08, 0.1, 9), true); ink.fill(tone(0.08), 0.6, true);
  ink.smooth(body, true); ink.stroke(tone(0.05), 0.07 * lod() * ink.CM, 0.5, true);
  ink.unclip();
  const wingpts = [[0.17, 0.47], [0.04, 0.52], [-0.12, 0.45], [-0.28, 0.33], [-0.44, 0.22], [-0.35, 0.23],
    [-0.38, 0.19], [-0.26, 0.21], [-0.28, 0.17], [-0.12, 0.23], [0.05, 0.31], [0.15, 0.4]];
  const tw = t0 - 0.1;
  ink.smooth(wingpts, true, 0.8); ink.fill(tone(tw));
  ink.smooth(wingpts, true, 0.8); ink.clip();
  mottle(rng, -0.45, 0.15, 0.2, 0.6, fine ? 6 : 3, 0.07, tw - 0.15, tw + 0.2, 0);
  for (let k = 1; k <= 5; k++) {
    const y = 0.28 + 0.04 * k;
    streak3(0.12, y + 0.05, 0.0, y + 0.03, -0.15, y - 0.03, -0.3 - 0.02 * k, y - 0.1 - 0.01 * k, 0.025, 0.003, white, rng.range(0.45, 0.7));
  }
  ink.smooth(wingpts, true, 0.8); ink.stroke(tone(0.04), 0.06 * lod() * ink.CM, 0.5, true);
  ink.unclip();
  ink.poly([[0.355, 0.585], [0.47, 0.545], [0.36, 0.51]], true); ink.fill(tone(0.05));
  ink.moveto(0.36, 0.548); ink.lineto(0.45, 0.546); ink.stroke(white, 0.2, 0.6);
  ink.circle(0.285, 0.585, 0.03); ink.fill(white, 0.95);
  ink.circle(0.29, 0.585, 0.018); ink.fill(tone(0.03));
  ink.circle(0.284, 0.592, 0.006); ink.fill(white);
  for (const lx of [0.0, 0.08]) {
    ink.moveto(lx + 0.02, 0.14); ink.lineto(lx, 0.0);
    ink.moveto(lx - 0.05, 0.0); ink.lineto(lx + 0.05, 0.005);
  }
  ink.stroke(tone(0.06), 0.45);
  ink.pop();
};

M.ghost = function (level, fn) {
  const old = ink.set_lift(or(level, () => 0.62));
  fn();
  ink.set_lift(old);
};

module.exports = M;

};
defs["grow.js"] = function (module, exports, require) {
// grow.js — a port of florilegium-grow.lua (florilegium, Kevin Raymond, MIT): the grown composition.
// Copyright (c) 2026 Kevin Raymond; JavaScript port (c) 2026 jfoboss. MIT License: see LICENSE.
//
// No growth animation (events, schedule, frames): a book page does not need it.
// All generator calls are still in place, including those that in Lua sit in the
// arguments of animation calls and always run (arrive(...) for butterflies and
// bees): otherwise the whole garden would diverge after the first butterfly.
// Themes (geometric, math) and marks from the text (\florilegiumbloom) are not ported.
"use strict";
const ink = require("./ink.js");
const flora = require("./flora.js");

const F = flora;
const { sin, cos, pow } = Math;
const sqrt = Math.sqrt, floor = Math.floor, max = Math.max, min = Math.min, abs = Math.abs;
const pi = Math.PI;
const rad = pi / 180;
const HUGE = Infinity;
const tone = ink.tone;
const dist = (ax, ay, bx, by) => { const dx = ax - bx, dy = ay - by; return sqrt(dx * dx + dy * dy); };
const lerp = (a, b, t) => a + (b - a) * t;
const smoothstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const norm = (x, y) => { const L = sqrt(x * x + y * y); if (L < 1e-9) return [0, 1]; return [x / L, y / L]; };
const deg = (x, y) => Math.atan2(y, x) / rad;

const L_GHOST = 1, L_STEM = 2, L_LEAF = 3, L_AIRY = 4, L_BLOOM = 5, L_ACCENT = 6;
const GRID = 0.2, REACH = 3.0, SMALLEST = 0.36, FILLMIN = 0.17;

// ---------------------------------------------------------------- motifs
// (?? instead of or: summer = 0 for budding in Lua is 0, not "no value")
const motifs = [
  { name: "flower", w: 3, smin: 0.75, smax: 1.3, max: 3, hard: true, layer: L_BLOOM, spring: 0.12, autumn: 0.45,
    r: (s) => 1.0 * s, off: (s) => 0, draw: (rng, s) => F.flower(rng, s) },
  { name: "lily", w: 2, smin: 0.8, smax: 1.25, max: 2, hard: true, layer: L_BLOOM, upright: 0.4, spring: 0.1, autumn: 0.4,
    r: (s) => 0.9 * s, off: (s) => 0.15 * s, draw: (rng, s) => F.lily(rng, s) },
  { name: "blossoms", w: 3, smin: 0.55, smax: 0.85, max: 5, layer: L_BLOOM, upright: 0.5, spring: 0.5, autumn: 0.5,
    r: (s) => s, off: (s) => 0.6 * s,
    draw: (rng, s) => {
      const n = rng.int(2, 4);
      for (let k = 1; k <= n; k++) {
        const a = (k - (n + 1) / 2) * 38 + rng.sym(10);
        const d = s * rng.range(0.45, 0.8) * (k === 1 ? 1 : rng.range(0.85, 1.1));
        const x = d * sin(a * rad), y = d * cos(a * rad);
        ink.moveto(0, 0); ink.curveto(0, d * 0.4, x * 0.6, y * 0.7, x, y); ink.stroke(tone(0.1), 0.35);
        ink.push(); ink.translate(x, y); F.blossom(rng, s * rng.range(0.38, 0.5)); ink.pop();
      }
      if (rng.chance(0.6)) { ink.push(); ink.rotate(rng.sym(50)); ink.scale(0.5 * s); F.bud(rng, 1); ink.pop(); }
    } },
  { name: "cyme", w: 3, smin: 1.0, smax: 2.4, max: 6, layer: L_AIRY, upright: 0.6, spring: 1.3, autumn: 0.7,
    r: (s) => 0.45 * s, off: (s) => 0.5 * s, draw: (rng, s) => F.cyme(rng, s) },
  { name: "sprig", w: 2, smin: 1.2, smax: 2.8, max: 4, layer: L_AIRY, upright: 0.8, spring: 1.2,
    r: (s) => 0.42 * s, off: (s) => 0.5 * s, draw: (rng, s) => F.sprig(rng, s) },
  { name: "umbel", w: 1.5, smin: 0.8, smax: 1.5, max: 3, hard: true, layer: L_AIRY, upright: 1.0, spring: 0.8, autumn: 0.8,
    r: (s) => 0.75 * s, off: (s) => 0.6 * s, draw: (rng, s) => F.umbel(rng, s) },
  { name: "leaf", w: 2, smin: 0.9, smax: 2.0, max: 8, layer: L_LEAF, upright: 0.2, spring: 1.3, autumn: 1.2,
    r: (s) => 0.32 * s, off: (s) => 0.5 * s,
    draw: (rng, s) => { ink.scale(s); const w = rng.range(0.22, 0.3); const depth = rng.chance(0.6) ? rng.range(0.4, 0.8) : 0; F.leaf(rng, { w, depth }); } },
  { name: "bud", w: 1, smin: 0.45, smax: 0.75, max: 5, layer: L_BLOOM, upright: 0.5, spring: 3.5, autumn: 0.3,
    r: (s) => 0.45 * s, off: (s) => 0.5 * s, draw: (rng, s) => F.bud(rng, s) },
  { name: "bells", w: 0.7, smin: 0.6, smax: 0.95, max: 1, hard: true, layer: L_BLOOM, hang: true, spring: 0.5, autumn: 0.6,
    r: (s) => 0.62 * s, off: (s) => 0,
    draw: (rng, s) => {
      F.bell(rng, s);
      ink.moveto(0, 0); ink.curveto(0.15 * s, 0.25 * s, 0.4 * s, 0.25 * s, 0.5 * s, 0.1 * s); ink.stroke(tone(0.1), 0.35);
      ink.push(); ink.translate(0.5 * s, 0.1 * s); F.bell(rng, 0.75 * s); ink.pop();
    } },
  { name: "tendril", w: 0.6, smin: 0.3, smax: 0.5, max: 4, layer: L_AIRY, spring: 2, autumn: 1.3,
    r: (s) => 1.0 * s, off: (s) => 1.0 * s, draw: (rng, s) => { ink.rotate(90); F.tendril(rng, s); } },
  { name: "budding", w: 3, smin: 0.55, smax: 0.9, max: 6, layer: L_BLOOM, upright: 0.6, spring: 1, summer: 0, autumn: 0,
    r: (s) => 0.9 * s, off: (s) => 0.6 * s,
    draw: (rng, s) => {
      const n = rng.int(2, 4);
      for (let k = 1; k <= n; k++) {
        const a = (k - (n + 1) / 2) * 34 + rng.sym(10);
        const d = s * rng.range(0.5, 0.85);
        const x = d * sin(a * rad), y = d * cos(a * rad);
        ink.moveto(0, 0); ink.curveto(0, d * 0.4, x * 0.6, y * 0.7, x, y); ink.stroke(tone(0.1), 0.35);
        ink.push(); ink.translate(x, y); ink.rotate(-a * 0.6); F.bud(rng, s * rng.range(0.45, 0.6)); ink.pop();
      }
    } },
  { name: "seedhead", w: 2, smin: 0.45, smax: 0.75, max: 3, hard: true, layer: L_AIRY, upright: 0.6, spring: 0, summer: 0, autumn: 1,
    r: (s) => 1.05 * s, off: (s) => 0, draw: (rng, s) => F.seedhead(rng, s) },
  { name: "butterfly", w: 0.8, smin: 1.1, smax: 1.5, max: 2, hard: true, layer: L_ACCENT, fly: true,
    r: (s) => 0.5 * s, off: (s) => 0,
    // on the page p = nil -> o = nil (no wingbeat)
    draw: (rng, s, p) => F.butterfly(rng, s, (p === undefined || p === null) ? undefined : { open: 0.3 + 0.7 * abs(cos(p * 5 * pi)) }) },
  { name: "bee", w: 0.8, smin: 0.7, smax: 0.85, max: 2, hard: true, layer: L_ACCENT, fly: true,
    r: (s) => 0.6 * s, off: (s) => 0, draw: (rng, s, p) => F.bee(rng, s, { trail: p === undefined || p === null }) },
];

// ---------------------------------------------------------------- region
const inside = (r, x, y) => x > r[0] && x < r[2] && y > r[1] && y < r[3];
function border(rects, x, y) {
  let best = -1;
  for (const r of rects) {
    if (inside(r, x, y)) {
      let d = HUGE;
      const edges = [[x - r[0], r[0] - 0.05, y], [r[2] - x, r[2] + 0.05, y], [y - r[1], x, r[1] - 0.05], [r[3] - y, x, r[3] + 0.05]];
      for (const e of edges) {
        let open = false;
        for (const o of rects) if (o !== r && inside(o, e[1], e[2])) open = true;
        if (!open && e[0] < d) d = e[0];
      }
      if (d > best) best = d;
    }
  }
  return best;
}

function regions(g, layout) {
  const col = [0.3, 0.45, g.colright, g.ph - 0.5];
  const fx1 = g.textleft + (g.textright - g.textleft) * layout.range(0.42, 0.52);
  const foot = [g.colright - 0.01, 0.4, fx1, min(1.75, g.footy - 0.45)];
  const rects = [col, foot];
  let spill = null;
  if (g.spill === 1 && (g.spilly - 0.8) - (g.ybot + 0.6) > 2.5) {
    spill = [g.colright - 0.01, g.ybot + 0.6, g.textright - 0.2, g.spilly - 0.8];
    rects.push(spill);
  }
  return { rects, col, foot, spill, fx1 };
}

function field(rects) {
  const gx = [], gy = [], free = [], lat = new Map();
  const key = (ix, iy) => ix * 100000 + iy;
  for (const r of rects) {
    for (let ix = floor(r[0] / GRID); ix <= floor(r[2] / GRID); ix++) {
      for (let iy = floor(r[1] / GRID); iy <= floor(r[3] / GRID); iy++) {
        const x = (ix + 0.5) * GRID, y = (iy + 0.5) * GRID;
        const k = key(ix, iy);
        if (!lat.has(k)) {
          const b = border(rects, x, y);
          if (b > 0) { const i = gx.length; gx.push(x); gy.push(y); free.push(b); lat.set(k, i); }
        }
      }
    }
  }
  let maxfree = 0;
  for (let i = 0; i < free.length; i++) if (free[i] > maxfree) maxfree = free[i];
  // the lattice by column, for the loops below: rows[ix - ix0][iy - iy0] = i, or -1
  let ix0 = Infinity, ix1 = -Infinity, iy0 = Infinity, iy1 = -Infinity;
  for (let i = 0; i < gx.length; i++) {
    const ix = floor(gx[i] / GRID), iy = floor(gy[i] / GRID);
    if (ix < ix0) ix0 = ix; if (ix > ix1) ix1 = ix; if (iy < iy0) iy0 = iy; if (iy > iy1) iy1 = iy;
  }
  const nx = gx.length ? ix1 - ix0 + 1 : 0, ny = gx.length ? iy1 - iy0 + 1 : 0;
  const rows = [];
  for (let c = 0; c < nx; c++) rows.push(new Int32Array(ny).fill(-1));
  for (let i = 0; i < gx.length; i++) rows[floor(gx[i] / GRID) - ix0][floor(gy[i] / GRID) - iy0] = i;
  const f = { x: gx, y: gy, free };
  f.each_near = function (x, y, R, fn) {
    const a0 = max(0, floor((x - R) / GRID) - ix0), a1 = min(nx - 1, floor((x + R) / GRID) - ix0);
    const b0 = max(0, floor((y - R) / GRID) - iy0), b1 = min(ny - 1, floor((y + R) / GRID) - iy0);
    for (let a = a0; a <= a1; a++) {
      const col = rows[a];
      for (let b = b0; b <= b1; b++) { const i = col[b]; if (i >= 0) fn(i); }
    }
  };
  // a proxy disc: cells count it at k of its radius (k < 1 lets things overlap). Free only
  // shrinks, so the largest free radius left bounds how far a disc can matter; it is
  // measured again every 64 discs. A cell changes only if it is nearer than its free radius
  // plus k r, which is tested squared before the root is taken (as florilegium-grow.lua does).
  let ndisc = 0;
  f.disc = function (x, y, r, k) {
    if (k === undefined || k === null) k = 0.85;
    ndisc++;
    if (ndisc % 64 === 0) {
      maxfree = 0;
      for (let i = 0; i < free.length; i++) if (free[i] > maxfree) maxfree = free[i];
    }
    const kr = k * r, R = kr + maxfree + 1e-6;
    const a0 = max(0, floor((x - R) / GRID) - ix0), a1 = min(nx - 1, floor((x + R) / GRID) - ix0);
    const b0 = max(0, floor((y - R) / GRID) - iy0), b1 = min(ny - 1, floor((y + R) / GRID) - iy0);
    for (let a = a0; a <= a1; a++) {
      const col = rows[a];
      for (let b = b0; b <= b1; b++) {
        const i = col[b];
        if (i < 0) continue;
        const fi = free[i], dx = gx[i] - x, dy = gy[i] - y;
        const lim = fi + kr;                       // (<= 0: nothing can get under fi)
        if (lim > 0 && dx * dx + dy * dy < lim * lim * (1 + 1e-9)) {
          const d = sqrt(dx * dx + dy * dy) - kr;
          if (d < fi) free[i] = d;
        }
      }
    }
  };
  f.free_at = function (x, y) {
    const i = lat.get(key(floor(x / GRID), floor(y / GRID)));
    return i !== undefined ? free[i] : -1;
  };
  return f;
}

// ---------------------------------------------------------------- page
function page(g) {
  const D = g.density ?? 1;
  const NSTEM = D >= 0.6 ? 3 : D >= 0.25 ? 2 : 1;
  const FOOTER = D >= 0.2;
  const rng = ink.rng(g.seed * 7919 + 13);
  const layout = rng.fork();
  ink.set_transform(ink.page_transform(g.mirror ? g.pw : null));

  const vis = ink.rng(g.seed * 7919 + 101);
  let visiting;
  if (g.visitors === false) visiting = {};
  else {
    const butterfly = vis.chance(0.75), bee = vis.chance(0.6), snail = vis.chance(0.4), bird = vis.chance(0.22);
    visiting = { butterfly, bee, snail, bird };
  }
  if (D < 0.3) { visiting.snail = false; visiting.bird = false; }
  const age = g.age;
  const season = (sp, su, au) => {
    if (age === undefined || age === null) return su;
    if (age < 0.5) return lerp(sp, su, smoothstep(0.1, 0.5, age));
    return lerp(su, au, smoothstep(0.5, 0.9, age));
  };
  const spring = season(1, 0, 0), autumn = season(0, 0, 1);
  const sea = ink.rng(g.seed * 7919 + 211);
  const blooms = [];

  const { rects, col, foot, spill, fx1 } = regions(g, layout);
  const fld = field(rects);
  const gx = fld.x, gy = fld.y, free = fld.free, each_near = fld.each_near, disc = fld.disc, free_at = fld.free_at;
  const sdist = new Array(gx.length).fill(HUGE);

  const spts = [];
  const add_stem_points = function (pts, w0, w1, every) {
    if (every === undefined || every === null) every = 1;
    const n = pts.length;
    for (let i = 1; i <= n; i += every) {                  // Lua index
      const a = pts[max(1, i - 1) - 1], b = pts[min(n, i + 1) - 1];
      const [tx, ty] = norm(b[0] - a[0], b[1] - a[1]);
      const p = pts[i - 1];
      spts.push([p[0], p[1], tx, ty, lerp(w0, w1, (i - 1) / max(1, n - 1))]);
      const px = p[0], py = p[1];
      each_near(px, py, REACH, (j) => {
        const dx = gx[j] - px, dy = gy[j] - py, sj = sdist[j];
        if (sj === HUGE || dx * dx + dy * dy < sj * sj * (1 + 1e-9)) {
          const d = sqrt(dx * dx + dy * dy);
          if (d < sj) sdist[j] = d;
        }
      });
    }
  };
  const nearest_stem = function (x, y) {
    let best = HUGE, bp = null;
    for (const p of spts) {
      const d = dist(x, y, p[0], p[1]);
      if (d < best) { best = d; bp = p; }
    }
    return [bp, best];
  };
  const stem = function (pts, w0, w1, proxy) {
    ink.layer(L_STEM);
    F.stem(pts, w0, w1);
    for (let i = 0; i < pts.length; i += 2) disc(pts[i][0], pts[i][1], proxy ?? 0.1, 1);
  };
  const place = function (layer, x, y, a, fn) {
    ink.layer(layer);
    ink.push(); ink.translate(x, y); ink.rotate(a - 90); fn(); ink.pop();
  };

  // ---------------------------------------------------------- 1. stems
  const root = [layout.range(1.0, 1.6), 0.75];
  const cx = g.colright * 0.47;
  const amp = g.colright * 0.2;
  const mains = [];
  const tops = [g.ph - 2.6];
  tops.push(g.ph * layout.range(0.6, 0.72));
  tops.push(g.ph * layout.range(0.36, 0.48));
  for (let k = 1; k <= NSTEM; k++) {
    const f = ink.fbm1(layout, 2);
    const ph = layout.range(0, 10), lam = layout.range(6, 9);
    const x0 = root[0] + (k - 2) * 0.25;
    const pts = [];
    let y = root[1];
    while (y <= tops[k - 1]) {
      let x = cx + amp * f(y / lam + ph) + (k - 2) * 0.35;
      x = lerp(x0, x, smoothstep(0, 4, y - root[1]));
      x = max(0.9, min(g.colright - 0.9, x));
      pts.push([x, y]);
      y = y + 0.25;
    }
    mains[k] = pts;                                         // mains[1..NSTEM], as in Lua
    const w0 = k === 1 ? 0.085 : 0.065;
    stem(pts, w0, 0.028);
    add_stem_points(pts, w0, 0.028);
  }
  {
    const pts = [];
    const turns = layout.range(1.2, 1.6);
    for (let i = 0; i <= 40; i++) {
      const t = i / 40;
      const a = pi * 0.5 + t * turns * 2 * pi;
      const r = 0.55 * pow(1 - 0.85 * t, 1.3);
      pts.push([root[0] - 0.55 + r * cos(a) * -1, root[1] + 0.05 + r * sin(a)]);
    }
    stem(pts, 0.06, 0.012);
  }
  const footpts = [];
  if (FOOTER) {
    const f = ink.fbm1(layout, 2);
    const ybase = (foot[1] + foot[3]) / 2 - 0.05;
    let x = root[0];
    while (x <= fx1 - 0.3) {
      const u = smoothstep(root[0], root[0] + 1.5, x);
      const y = lerp(root[1] + 0.1, ybase + 0.22 * f(x / 3.5), u);
      footpts.push([x, y]);
      x = x + 0.2;
    }
    stem(footpts, 0.065, 0.01, 0.06);
    add_stem_points(footpts, 0.065, 0.012);
  }
  const leafy = [];
  for (let k = 1; k <= NSTEM; k++) leafy.push({ pts: mains[k], big: true });
  const arcs = [];
  if (spill) {
    const sh = spill[3] - spill[1];
    let nb = max(1, floor(sh / 7));
    if (D < 1) nb = floor(nb * D + 0.5);
    for (let b = 1; b <= nb; b++) {
      const y0 = spill[1] + sh * (b - 0.75) / nb;
      const si = layout.int(1, NSTEM);
      const src = mains[si];
      let best = HUGE, bi = 1;
      for (let i = 1; i <= src.length; i++) { const d = abs(src[i - 1][1] - y0); if (d < best) { best = d; bi = i; } }
      const s0 = src[bi - 1];
      const w = spill[2] - s0[0];
      const x3 = s0[0] + w * layout.range(0.7, 0.88);
      const y3 = min(spill[3] - 1.4, y0 + sh / nb * layout.range(0.35, 0.6));
      const c1y = s0[1] + layout.range(-0.4, 0.8);
      const c2y = y3 + layout.range(-1.2, -0.3);
      const pts = ink.sample(ink.bezier3(s0[0], s0[1], s0[0] + w * 0.25, c1y, x3 - w * 0.3, c2y, x3, y3), floor(w / 0.2));
      const f = ink.fbm1(layout, 2);
      for (let i = 1; i <= pts.length; i++) { const p = pts[i - 1]; const u = (i - 1) / (pts.length - 1); p[1] = p[1] + 0.35 * f(p[0] / 3) * sin(pi * u); }
      stem(pts, 0.06, 0.025);
      add_stem_points(pts, 0.06, 0.025);
      leafy.push({ pts, big: true });
      arcs.push(pts);
    }
  }

  disc(g.colright - 0.5, g.headrule + 0.1, 0.7, 1);

  // ---------------------------------------------------------- 2. terminal flowers and ghosts
  const counts = {};
  for (const m of motifs) counts[m.name] = 0;
  {
    const m1 = mains[1];
    const p = m1[m1.length - 1], q = m1[m1.length - 3];
    const [hx, hy] = norm(p[0] - q[0], p[1] - q[1]);
    const s = min(1.75, g.colright * 0.27);
    const fx = p[0] + hx * 0.2, fy = p[1] + hy * 0.2;
    place(L_BLOOM, fx, fy, 90, () => F.flower(rng.fork(), s));
    disc(fx, fy, 1.05 * s, 0.85);
    blooms.push([fx, fy, s]);
    for (let k = 2; k <= NSTEM; k++) {
      const pts = mains[k];
      const p2 = pts[pts.length - 1], q2 = pts[pts.length - 3];
      const [ax, ay] = norm(p2[0] - q2[0], p2[1] - q2[1]);
      const tip = spring > 0.5 ? "bud" : autumn > 0.5 ? "seedhead" : null;
      if (k === 2) {
        const s2 = layout.range(1.0, 1.2);
        if (tip === "bud") place(L_BLOOM, p2[0], p2[1], deg(ax, ay), () => F.bud(rng.fork(), 0.95 * s2));
        else if (tip === "seedhead") place(L_AIRY, p2[0] + ax * 0.15, p2[1] + ay * 0.15, 90, () => F.seedhead(rng.fork(), 0.75 * s2));
        else place(L_BLOOM, p2[0] + ax * 0.25 * s2, p2[1] + ay * 0.25 * s2, deg(ax, ay), () => F.lily(rng.fork(), s2));
        disc(p2[0] + ax * 0.3 * s2, p2[1] + ay * 0.3 * s2, 0.95 * s2, 0.85);
        counts.lily = counts.lily + 1;
      } else {
        const s3 = layout.range(0.85, 1.0);
        if (tip === "bud") place(L_BLOOM, p2[0], p2[1], deg(ax, ay), () => F.bud(rng.fork(), 0.9 * s3));
        else if (tip === "seedhead") place(L_AIRY, p2[0], p2[1], 90, () => F.seedhead(rng.fork(), 0.75 * s3));
        else { place(L_BLOOM, p2[0], p2[1], 90, () => F.flower(rng.fork(), s3)); blooms.push([p2[0], p2[1], s3]); }
        disc(p2[0], p2[1], s3, 0.85);
        counts.flower = counts.flower + 1;
      }
    }
  }
  for (const pts of arcs) {
    const p = pts[pts.length - 1];
    const s = layout.range(1.0, 1.25);
    place(L_BLOOM, p[0], p[1], 90, () => F.flower(rng.fork(), s));
    disc(p[0], p[1], s, 0.85);
    counts.flower = counts.flower + 1;
    blooms.push([p[0], p[1], s]);
  }
  {
    let ng = layout.int(1, 2);
    if (D < 0.4) ng = 0;
    for (let k = 1; k <= ng; k++) {
      const gxp = g.colright * layout.range(0.35, 0.65);
      const gyp = g.ph * (k === 1 ? layout.range(0.15, 0.3) : layout.range(0.45, 0.6));
      const s = layout.range(1.3, 1.6);
      place(L_GHOST, gxp, gyp, 90, () => F.ghost(0.62, () => F.flower(rng.fork(), s)));
      disc(gxp, gyp, 0.8 * s, 0.6);
    }
  }

  const branch_to = function (S, bx, by, ax, ay, w0) {
    const pts = F.branch_path(layout, S[0], S[1], S[2], S[3], bx, by, ax, ay);
    const d = dist(S[0], S[1], bx, by);
    const w = min(S[4] * 0.7, w0);
    stem(pts, w, max(0.012, w * 0.45), 0.07);
    add_stem_points(pts, w, max(0.012, w * 0.45), 2);
    if (d > 1.0) {
      const nl = d > 2 ? 2 : 1;
      for (let j = 1; j <= nl; j++) {
        const i = floor(pts.length * (0.25 + 0.3 * j / nl));    // Lua index
        const p = pts[i - 1], q = pts[i];
        const a = deg(q[0] - p[0], q[1] - p[1]) + (j % 2 === 0 ? 1 : -1) * layout.range(40, 60);
        const ls = layout.range(0.45, 0.75);
        place(L_LEAF, p[0], p[1], a, () => { ink.scale(ls); F.leaflet(rng.fork()); });
        disc(p[0] + cos(a * rad) * ls * 0.5, p[1] + sin(a * rad) * ls * 0.5, 0.25 * ls, 0.7);
      }
    }
    return pts;
  };

  // marks from the text (\florilegiumbloom, headings) exist only in TeX; none here

  // ---------------------------------------------------------- visitors
  const tangent = function (pts, i) {                      // i is a Lua index
    const a = pts[max(1, i - 1) - 1], b = pts[min(pts.length, i + 1) - 1];
    return norm(b[0] - a[0], b[1] - a[1]);
  };
  if (visiting.snail) {
    const s = vis.range(0.75, 0.9);
    let best = -1, c = null;
    for (let t = 1; t <= 12; t++) {
      const k = vis.int(1, NSTEM);
      const pts = mains[k];
      const i = vis.int(max(10, floor(pts.length * 0.15)), max(11, floor(pts.length * 0.45)));
      const side = vis.chance(0.5) ? 1 : -1;
      // beyond the reference: on a short stem (a low sheet: headpiece, chapter end)
      // Lua would fail on pts[i] = nil; here the snail simply skips this stem
      if (i > pts.length) continue;
      const [tx, ty] = tangent(pts, i);
      const nx = ty * side, ny = -tx * side;
      const f = free_at(pts[i - 1][0] + nx * 0.8 * s, pts[i - 1][1] + ny * 0.8 * s);
      if (f > best) { best = f; c = { k, i, side, nx, ny }; }
    }
    if (c && best > 0.25) {
      const pts = mains[c.k];
      const i0 = max(1, c.i - 8);
      const at = function (e) {
        const j = lerp(i0, c.i, e);
        const j0 = floor(j);
        const j1 = min(pts.length, j0 + 1);
        const p = pts[j0 - 1], q = pts[j1 - 1];
        const [tx, ty] = tangent(pts, j0);
        const u = j - j0;
        return [lerp(p[0], q[0], u) + c.nx * 0.03, lerp(p[1], q[1], u) + c.ny * 0.03, deg(tx, ty)];
      };
      const [x, y, a] = at(1);
      place(L_ACCENT, x, y, a, () => { ink.scale(c.side, 1); F.snail(rng.fork(), s); });
      disc(pts[c.i - 1][0] + c.nx * 0.36 * s, pts[c.i - 1][1] + c.ny * 0.36 * s, 0.5 * s, 1);
      counts.snail = 1;
    }
  }
  if (visiting.bird) {
    const s = vis.range(2.3, 2.7);
    let best = -1, c = null;
    for (let t = 1; t <= 24; t++) {
      const k = vis.int(1, NSTEM);
      const pts = mains[k];
      const i = vis.int(floor(pts.length * 0.25), floor(pts.length * 0.75));
      const p = pts[i - 1];
      if (!p) continue;                                    // beyond the reference, as with the snail
      const dir = vis.chance(0.5) ? 1 : -1;
      const L = vis.range(1.2, 1.7);
      const ex = p[0] + dir * L, ey = p[1] + vis.range(0.05, 0.4);
      const bx = ex - dir * 0.25, by = ey;
      const facing = vis.chance(0.65) ? dir : -dir;
      const cx2 = bx + facing * 0.03 * s, cy2 = by + 0.4 * s;
      const f = min(free_at(cx2, cy2) / (0.36 * s), free_at(bx - facing * 0.35 * s, by + 0.15 * s) / (0.2 * s));
      if (f > best) { best = f; c = { k, i, ex, ey, dir, facing, cx: cx2, cy: cy2 }; }
    }
    if (c && best > 1) {
      const pts = mains[c.k];
      const p = pts[c.i - 1];
      const [tx, ty] = tangent(pts, c.i);
      const twig = F.branch_path(vis, p[0], p[1], tx, ty, c.ex, c.ey, c.dir, 0.1);
      stem(twig, 0.05, 0.02, 0.07);
      add_stem_points(twig, 0.05, 0.02, 2);
      const perch = twig[max(1, floor(twig.length * 0.85)) - 1];
      place(L_ACCENT, perch[0], perch[1], 90, () => F.bird(rng.fork(), s, { facing: c.facing }));
      disc(c.cx, c.cy, 0.36 * s, 0.9);
      disc(perch[0] - c.facing * 0.35 * s, perch[1] + 0.15 * s, 0.2 * s, 0.9);
      counts.bird = 1;
    }
  }

  // ---------------------------------------------------------- 3. leaves at the nodes
  if (FOOTER) leafy.push({ pts: footpts, big: false });
  for (const st of leafy) {
    const pts = st.pts;
    let s = 0;
    let acc = layout.range(0.6, 1.3);
    let side = layout.chance(0.5) ? 1 : -1;
    let total = 0;
    for (let i = 2; i <= pts.length; i++) total = total + dist(pts[i - 1][0], pts[i - 1][1], pts[i - 2][0], pts[i - 2][1]);
    for (let i = 2; i <= pts.length - 4; i++) {           // Lua index
      s = s + dist(pts[i - 1][0], pts[i - 1][1], pts[i - 2][0], pts[i - 2][1]);
      if (s >= acc) {
        const u = s / total;
        acc = acc + (st.big ? layout.range(1.4, 2.2) : lerp(0.55, 1.4, u) * layout.range(0.8, 1.2)) / pow(D, 0.6);
        side = -side;
        const [tx, ty] = norm(pts[i][0] - pts[i - 2][0], pts[i][1] - pts[i - 2][1]);
        const a = deg(tx, ty) + side * layout.range(35, 60);
        const ux = cos(a * rad), uy = sin(a * rad);
        let Lf = st.big ? lerp(2.4, 1.3, pts[i - 1][1] / g.ph) * layout.range(0.85, 1.1) : lerp(0.95, 0.45, u) * layout.range(0.85, 1.1);
        Lf = Lf * season(0.8, 1, 1);
        let ok = false;
        for (let t = 1; t <= 3; t++) {
          const mx = pts[i - 1][0] + ux * Lf * 0.55, my = pts[i - 1][1] + uy * Lf * 0.55;
          if (free_at(mx, my) >= 0.24 * Lf) { ok = true; break; }
          Lf = Lf * 0.75;
        }
        if (ok && Lf > (st.big ? 0.7 : 0.3)) {
          const Lfc = Lf;
          if (st.big) {
            const lobed = layout.chance(0.6);
            const bend = side * layout.range(0.05, 0.3);
            const copper = autumn > 0 && sea.chance(0.35 * autumn);
            place(L_LEAF, pts[i - 1][0], pts[i - 1][1], a, () => {
              const leaf = () => {
                ink.scale(Lfc);
                const r1 = rng.fork();
                const w = layout.range(0.22, 0.3);
                const depth = lobed ? layout.range(0.4, 0.8) : 0;
                F.leaf(r1, { w, depth, bend });
              };
              if (copper) ink.in_accent(leaf); else if (spring > 0) F.ghost(0.3 * spring, leaf); else leaf();
            });
          } else {
            const bend = -side * layout.range(0.1, 0.3);
            place(L_LEAF, pts[i - 1][0], pts[i - 1][1], a, () => { ink.scale(Lfc); F.leaflet(rng.fork(), { bend }); });
          }
          for (const f of [0.3, 0.55, 0.8]) disc(pts[i - 1][0] + ux * Lf * f, pts[i - 1][1] + uy * Lf * f, 0.24 * Lf, 0.85);
        }
      }
    }
  }

  // ---------------------------------------------------------- 4. branches to the largest holes
  let area = 0;
  for (const r of rects) area = area + (r[2] - r[0]) * (r[3] - r[1]);
  const af = max(1, area / 175);
  const caps = {};
  for (const m of motifs) caps[m.name] = m.fly ? floor(m.max * min(1, 2 * D) + 0.5) : floor(m.max * af * D + 0.5);
  let nbranch = 0;
  const NBMAX = D < 1 ? max(1, floor(40 * D)) : HUGE;

  for (let it = 1; it <= 400; it++) {
    let best = -1, bi = -1;
    for (let i = 0; i < gx.length; i++) {
      if (sdist[i] <= REACH) {
        const v = free[i] * layout.range(0.85, 1.15);
        if (v > best) { best = v; bi = i; }
      }
    }
    if (bi < 0 || free[bi] < SMALLEST / sqrt(D) || nbranch >= NBMAX) break;
    const f = free[bi], px = gx[bi], py = gy[bi];
    const elig = [], wts = [];
    let wsum = 0;
    for (const m of motifs) {
      const wt = m.w * season(m.spring ?? 1, m.summer ?? 1, m.autumn ?? 1) / (1 + counts[m.name] / max(1, caps[m.name]));
      const ok = wt > 0 && m.r(m.smin) <= f * 1.05 && (!m.hard || counts[m.name] < caps[m.name]) && (!m.fly || visiting[m.name]);
      if (ok) { elig.push(m); wts.push(wt); wsum = wsum + wt; }
    }
    if (elig.length === 0) { free[bi] = 0; continue; }
    let pick = elig[elig.length - 1], acc = layout.u() * wsum;
    for (let k = 0; k < elig.length; k++) { acc = acc - wts[k]; if (acc <= 0) { pick = elig[k]; break; } }
    let s = pick.smax;
    if (pick.r(s) > f * 0.95) {
      let lo = pick.smin, hi = s;
      for (let t = 1; t <= 20; t++) { const mid = (lo + hi) / 2; if (pick.r(mid) > f * 0.95) hi = mid; else lo = mid; }
      s = lo;
    }
    const [S] = nearest_stem(px, py);
    const [dx, dy] = norm(px - S[0], py - S[1]);
    const [ax, ay] = norm(dx, dy + (pick.upright ?? 0));
    let ox = px - ax * pick.off(s), oy = py - ay * pick.off(s);
    if (pick.hang) { ox = px - dx * 0.2 * s; oy = py + 0.45 * s; }
    nbranch = nbranch + 1;
    if (pick.fly) {
      const a = pick.name === "bee" ? layout.range(0, 360) : 90 + layout.sym(50);
      // the arguments of arrive(...) in Lua are evaluated even without animation: two layout numbers
      layout.range(0, 360); layout.sym(0.8);
      place(pick.layer, px, py, a, () => pick.draw(rng.fork(), s));
    } else {
      if (dist(ox, oy, S[0], S[1]) > 0.12) branch_to(S, ox, oy, pick.hang ? dx : ax, pick.hang ? -0.3 : ay, 0.04);
      const a = pick.hang ? 90 : deg(ax, ay);
      place(pick.layer, ox, oy, a, () => pick.draw(rng.fork(), s));
      if (pick.name === "flower") blooms.push([ox, oy, s]);
    }
    counts[pick.name] = counts[pick.name] + 1;
    disc(px, py, pick.r(s) * (2 - D), 0.85);
  }

  // ---------------------------------------------------------- autumn: falling petals
  if (autumn > 0) {
    for (const b of blooms) {
      const nf = sea.int(0, floor(3 * autumn + 0.5));
      for (let t = 1; t <= nf; t++) {
        let best = 0.16, bx = null, by = null;
        for (let u = 1; u <= 6; u++) {
          const x = b[0] + sea.sym(1.1), y = b[1] - b[2] - sea.range(0.1, 2.2);
          const f = free_at(x, y);
          if (f > best) { best = f; bx = x; by = y; }
        }
        if (bx !== null) {
          const ps = sea.range(0.4, 0.6), pa = sea.range(0, 360), pt = sea.range(0.36, 0.5);
          sea.sym(0.6); sea.sym(0.3);                       // sway, x0: animation only, but always drawn
          place(L_BLOOM, bx, by, pa, () => { ink.scale(ps); F.petal(rng.fork(), { tone: pt, heart: false }); });
          disc(bx, by, 0.22, 1);
        }
      }
    }
  }

  // ---------------------------------------------------------- 5. small holes
  let accents = 0, fills = 0;
  const maxfill = floor(28 * af * D);
  for (let it = 1; it <= 600; it++) {
    let best = -1, bi = -1;
    for (let i = 0; i < gx.length; i++) {
      const v = free[i] * layout.range(0.85, 1.15);
      if (v > best) { best = v; bi = i; }
    }
    if (bi < 0 || free[bi] < FILLMIN / D) break;
    const f = free[bi], px = gx[bi], py = gy[bi];
    const [S, sd] = nearest_stem(px, py);
    if (sd < 0.75 && fills < maxfill) {
      fills = fills + 1;
      const [dx, dy] = norm(px - S[0], py - S[1]);
      const [ax, ay] = norm(dx, dy + 0.4);
      const kind = layout.u();
      if (kind < 0.4) {
        const base = deg(ax, ay);
        const ls = min(0.75, f * 1.6);
        for (let k = -1; k <= 1; k += 2) {
          const a = base + k * layout.range(20, 35);
          place(L_LEAF, S[0], S[1], a, () => { ink.scale(ls * layout.range(0.8, 1)); F.leaflet(rng.fork(), { bend: -k * 0.15 }); });
        }
      } else if (kind < 0.65) {
        const ox = px - ax * f * 0.5, oy = py - ay * f * 0.5;
        ink.layer(L_STEM);
        ink.moveto(S[0], S[1]); ink.curveto(S[0] + S[2] * 0.15, S[1] + S[3] * 0.15, ox - ax * 0.1, oy - ay * 0.1, ox, oy);
        ink.stroke(tone(0.1), 0.4);
        place(L_BLOOM, ox, oy, deg(ax, ay), () => F.bud(rng.fork(), min(0.6, f * 1.7)));
      } else {
        const n = layout.int(2, 4);
        for (let k = 1; k <= n; k++) {
          const qx = px + layout.sym(f * 0.5), qy = py + layout.sym(f * 0.5);
          ink.layer(L_STEM);
          ink.moveto(S[0], S[1]); ink.curveto(S[0] + S[2] * 0.1, S[1] + S[3] * 0.1, (S[0] + qx) / 2, (S[1] + qy) / 2 + 0.05, qx, qy);
          ink.stroke(tone(0.12), 0.25, 0.9);
          place(L_BLOOM, qx, qy, 90, () => { const r1 = rng.fork(); F.floret(r1, min(0.11, f * 0.6) * layout.range(0.8, 1.1)); });
        }
      }
    } else if (sd >= 0.75 && accents < 6 * D && f > 0.22 && px < g.colright) {
      accents = accents + 1;
      if (layout.chance(0.6)) place(L_ACCENT, px, py, 90, () => F.sparkle(rng.fork(), 0.13));
      else place(L_ACCENT, px, py, 90, () => F.rosette(rng.fork(), 0.12));
    }
    disc(px, py, max(f, 0.3), 1);
  }

  // ---------------------------------------------------------- 6. the footer's tail
  if (FOOTER) {
    const e = footpts[footpts.length - 1];
    const x2 = e[0] + layout.range(1.6, 2.2);
    ink.layer(L_ACCENT);
    const c = [e[0], e[1], e[0] + 0.6, e[1] + 0.05, x2 - 0.6, e[1] - 0.05, x2, e[1]];
    ink.moveto(c[0], c[1]); ink.curveto(c[2], c[3], c[4], c[5], c[6], c[7]);
    ink.stroke(ink.accent(0), 0.3, 0.8);
    place(L_ACCENT, x2 + 0.18, e[1], 90, () => F.sparkle(rng.fork(), 0.12, { rays: false }));
    ink.circle(x2 + 0.45, e[1], 0.025); ink.fill(ink.accent(0));
  }

  // assemble: a safety clip a little outside the regions, then the layers. With g.bleed
  // (florilegium-svg.lua's bleed, #27) the sides that lie along the paper's edges move out
  // to the bleed, so nothing is cut by a straight line there; the sides facing the text stay.
  ink.tag(null);
  ink.layer(0);
  for (const r of rects) {
    let x1 = r[0] - 0.25, y1 = r[1] - 0.3, x2 = r[2] + (r === col ? 0.25 : 0.3), y2 = r[3] + 0.3;
    if (g.bleed !== undefined) {
      // a footer band squeezed by a small bottom margin can come out upside down
      // (top below bottom); order it first, or the bleed moves it off the paper
      if (y2 < y1) { const t = y1; y1 = y2; y2 = t; }
      if (r[0] < 1) x1 = -g.bleed;
      if (r[1] < 1) y1 = -g.bleed;
      if (r[2] > g.pw - 1) x2 = g.pw + g.bleed;
      if (r[3] > g.ph - 1) y2 = g.ph + g.bleed;
    }
    ink.poly([[x1, y1], [x2, y1], [x2, y2], [x1, y2]], true);
  }
  ink.clip();
  ink.layer(99);
  ink.unclip();
  let n = 0;
  for (const k of Object.keys(counts)) n = n + counts[k];
  ink.flush();
  return { stats: { motifs: n, counts, stems: spts.length, cells: gx.length } };
}

module.exports = { page, motifs, regions, field };

};
defs["oak.js"] = function (module, exports, require) {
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

};
defs["forest.js"] = function (module, exports, require) {
// forest.js — a port of florilegium-theme-forest.lua (florilegium, Kevin Raymond, Ilse Funkhouser, MIT):
// Copyright (c) 2026 Kevin Raymond, Ilse Funkhouser; JavaScript port (c) 2026 jfoboss. MIT License: see LICENSE.
// A forest in the margin: rows of old oaks (oak.js), the far ones small and pale; with g.bleed (an
// e-book part title) one forest from edge to edge. The trees are in the document's ink.
// The forest draws from ink.rng(seed * 7919 + 17) only. No animation.
"use strict";
const ink = require("./ink.js");
const oak = require("./oak.js");

const max = Math.max, floor = Math.floor;

function season_of(age) {
  if (age === undefined || age === null) return "summer";
  if (age < 0.3) return "spring";
  if (age >= 0.7) return "autumn";
  return "summer";
}

function page(g) {
  const rng = ink.rng(g.seed * 7919 + 17);
  rng.fork();                                     // layout, as in the Lua (unused there too)
  ink.set_transform(ink.page_transform(g.mirror ? g.pw : undefined));
  const D = g.density || 1;
  const ramp = ink.get_ramp();
  const season = season_of(g.age);
  const rows = D >= 0.6 ? 3 : D >= 0.3 ? 2 : 1;
  const keep = [
    [g.colright + 0.15, g.ybot - 0.25, g.pw + 5, g.ytop + 0.25],
    [g.colright + 0.15, g.ytop, g.pw + 5, g.headrule + 0.45],
  ];
  const spill = g.spill === 1 && (g.spilly - 0.8) - (g.ybot + 0.6) > 3;
  if (spill) keep[0][1] = g.spilly - 0.5;
  const stats = { trees: 0 };
  const forest = (x0, w, h, nrows, ntrees, ground_keep) => {
    const r = oak.forest(rng, {
      x0, w, h, rows: nrows, trees: ntrees, density: 1, season, ink: "blue", keepouts: ground_keep,
      extras: g.visitors !== false, haze: 0.6, clip: [-5, x0 + w],
    });
    stats.trees += r.trees;
  };
  const b = g.bleed;
  if (b !== undefined && b !== null) {
    const w = g.pw + 2 * b;
    forest(-b, w, g.ph - 0.4, rows, max(1, floor(w / 7 * D + 0.5)), keep);
  } else {
    forest(0, g.colright + 0.15, g.ph - 0.4, rows, 1, keep);
  }
  if (spill && D >= 0.3 && (b === undefined || b === null)) {
    const x0 = g.colright + 0.2;
    const w = g.textright - x0 + 0.4;
    const h = g.spilly - 0.5;
    const n = max(1, floor((w / 7) * D + 0.5));
    forest(x0, w, h, max(1, rows - 1), n, [keep[0], keep[1]]);
  }
  ink.use_ramp(ramp);
  ink.flush();
  return { stats };
}

module.exports = { page, season_of };

};
defs["kelp.js"] = function (module, exports, require) {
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

};
defs["page.js"] = function (module, exports, require) {
// page.js — a port of the needed parts of florilegium-svg.lua and florilegium.lua (florilegium, Kevin Raymond, MIT):
// Copyright (c) 2026 Kevin Raymond; JavaScript port (c) 2026 jfoboss. MIT License: see LICENSE.
// TeX-style lengths, colors as xcolor gives them, page layout, garden, SVG.
// The flora theme, the forest (forest.js) and the kelp forest (kelp.js), default summer, no header (head=false), no author page.
"use strict";
const ink = require("./ink.js");
const grow = require("./grow.js");
const forest = require("./forest.js");
const kelp = require("./kelp.js");
const fixed = ink.fixed;

const floor = Math.floor;
const idiv = (a, b) => floor(a / b);          // Lua integer // for non-negatives
const imod = (a, b) => a - floor(a / b) * b;

// ---------------------------------------------------------------- lengths (TeX scan_dimen)
const UNITS = { pt: [1, 1], mm: [7227, 2540], cm: [7227, 254], in: [7227, 100], bp: [7227, 7200] };
function sp(s) {
  s = String(s);
  const m = s.match(/^\s*([-+]?)(\d*)\.?(\d*)\s*([A-Za-z]*)\s*$/);
  if (!m || m[2] + m[3] === "") throw new Error("florilegium: not a length: '" + s + "'");
  const [, sign, int, frac, unit] = m;
  const u = UNITS[unit === "" ? "mm" : unit];
  if (!u) throw new Error("florilegium: unknown unit '" + unit + "' in '" + s + "'");
  let v = int !== "" ? parseInt(int, 10) : 0, f = 0;
  if (frac !== "") {
    let a = 0;
    for (let k = Math.min(frac.length, 17); k >= 1; k--) a = idiv(a + Number(frac[k - 1]) * 131072, 10);
    f = idiv(a + 1, 2);
  }
  if (u[0] !== 1) {
    const q = idiv(v * u[0], u[1]), r = imod(v * u[0], u[1]);
    f = idiv(u[0] * f + 65536 * r, u[1]);
    v = q + idiv(f, 65536);
    f = imod(f, 65536);
  }
  const n = v * 65536 + f;
  return sign === "-" ? -n : n;
}

// ---------------------------------------------------------------- colors as in xcolor
function print_scaled(s) {
  const out = [String(idiv(s, 65536)), "."];
  let delta = 10;
  s = 10 * imod(s, 65536) + 5;
  do {
    if (delta > 65536) s = s + 0x8000 - 50000;
    out.push(String(idiv(s, 65536)));
    s = 10 * imod(s, 65536); delta = delta * 10;
  } while (!(s <= delta));
  return out.join("");
}
function xcolor(n) {
  const q = idiv(n, 255); let r = imod(n, 255); const digits = [];
  for (let k = 1; k <= 6; k++) { r = r * 10; digits.push(idiv(r, 255)); r = imod(r, 255); }
  let s = sp(q + "." + digits.slice(0, 5).join("") + "pt");
  if (digits[5] > 4) s = s + 1;
  return Number(print_scaled(s).replace(/\.0$/, ""));
}
function html(h) {
  h = String(h).replace(/^#/, "");
  if (!/^[0-9a-fA-F]{6}$/.test(h)) throw new Error("florilegium: not a color (RRGGBB): '" + h + "'");
  return [xcolor(parseInt(h.slice(0, 2), 16)), xcolor(parseInt(h.slice(2, 4), 16)), xcolor(parseInt(h.slice(4, 6), 16))];
}

// ---------------------------------------------------------------- layout (florilegium.geometry)
const SP_CM = 2.54 / (72.27 * 65536);
function geometry(dimen) {
  const inch = 2.54;
  const cm = (name) => dimen[name] * SP_CM;
  const g = { pw: cm("paperwidth"), ph: cm("paperheight"), textleft: inch + 0 * SP_CM + cm("oddsidemargin") };
  g.textright = g.textleft + cm("textwidth");
  if (g.pw - g.textright > g.textleft + 0.05) {
    g.mirror = true;
    const tl = g.textleft; g.textleft = g.pw - g.textright; g.textright = g.pw - tl;
  }
  g.ytop = g.ph - inch - cm("topmargin") - cm("headheight") - cm("headsep");
  g.ybot = g.ytop - cm("textheight");
  g.colright = g.textleft - 0.4;
  g.headrule = g.ytop + cm("headsep") - 0.1;
  g.footy = g.ybot - cm("footskip");
  return g;
}

const DEFAULTS = { paper: [ "210mm", "297mm" ], left: "68mm", right: "22mm", top: "32mm", bottom: "30mm",
  headsep: "8mm", headheight: "12pt", footskip: "30pt" };

// o: seed (integer ≥ 1), paper [w, h] (lengths) or "WxH" in mm, left right top bottom headsep headheight
// footskip, textend, season, density, intensity, visitors, ink, accent, background, id.
// Returns { svg, g, stats }.
function page(o) {
  o = Object.assign({}, o || {});
  for (const k of Object.keys(DEFAULTS)) if (o[k] === undefined || o[k] === null) o[k] = DEFAULTS[k];
  let paper = o.paper;
  if (typeof paper === "string") {
    const m = /^(\d+\.?\d*)x(\d+\.?\d*)$/.exec(paper);
    if (!m) throw new Error("florilegium: unknown paper '" + paper + "'");
    paper = [m[1] + "mm", m[2] + "mm"];
  }
  const pg = 1;
  const pw = sp(paper[0]), ph = sp(paper[1]);
  const L = sp(o.left), R = sp(o.right), T = sp(o.top), B = sp(o.bottom);
  const hh = sp(o.headheight), hs = sp(o.headsep), inch = sp("1in");
  const tw = pw - L - R, th = ph - T - B;
  if (tw <= 0 || th <= 0) throw new Error("florilegium: the margins leave no room for the text");
  const dimen = { paperwidth: pw, paperheight: ph, textwidth: tw, textheight: th,
    oddsidemargin: L - inch, topmargin: T - inch - hh - hs, headheight: hh, headsep: hs, footskip: sp(o.footskip) };

  const streams = [];
  ink.set_sink((s) => streams.push(s));
  const id = o.id || ("flo" + floor(Number(o.seed) || 0) + "-");
  ink.svg_begin(id);
  const [ir, ig, ib] = html(o.ink || "2456C4");
  const [ar, ag, ab] = html(o.accent || "B4662F");
  ink.set_ink(ir, ig, ib); ink.set_accent(ar, ag, ab);
  const fx = Number(o.seed);
  if (!(fx >= 1)) throw new Error("florilegium: a seed is a positive integer");
  const seed = floor(fx) * 7919 + pg * 131;
  let age = o.season;
  if (age === undefined || age === null || age === "summer") age = undefined;
  else if (age === "spring") age = 0;
  else if (age === "autumn") age = 1;
  else { age = Number(age); if (Number.isNaN(age)) throw new Error("florilegium: a season is spring, summer, autumn or 0..1"); }
  const density = o.density !== undefined && o.density !== null && !Number.isNaN(Number(o.density)) ? Number(o.density) : 1;
  const intensity = o.intensity !== undefined && o.intensity !== null && !Number.isNaN(Number(o.intensity)) ? Number(o.intensity) : 1;
  const visitors = o.visitors !== false;

  const g = geometry(dimen);
  let spill = 0, spilly = 0;
  if (o.textend !== undefined && o.textend !== null) { spill = 1; spilly = g.ytop - sp(o.textend) * 2.54 / (72.27 * 65536); }
  g.marks = [];
  g.seed = seed; g.spill = spill; g.spilly = spilly; g.visitors = visitors; g.age = age; g.theme = undefined;
  const theme = o.theme === undefined || o.theme === null || o.theme === "" || o.theme === "flora" ? "flora" : String(o.theme);
  if (theme !== "flora" && theme !== "forest" && theme !== "kelp") throw new Error("florilegium: unknown theme '" + theme + "' (flora, forest or kelp)");
  if (density < 1) g.density = Math.max(0.03, density);
  // bleed (a length, florilegium-svg.lua's --bleed): the garden runs that far past the
  // paper's edges, uncut, and the SVG grows by as much on every side
  const bleed = o.bleed !== undefined && o.bleed !== null ? sp(o.bleed) * 2.54 / (72.27 * 65536) : undefined;
  if (bleed !== undefined) g.bleed = bleed;
  const old = ink.set_pale(0.85 * (1 - Math.max(0, Math.min(1, intensity))));
  let stats;
  try {
    stats = (theme === "forest" ? forest.page(g) : theme === "kelp" ? kelp.page(g) : grow.page(g)).stats;
  } catch (e) {
    ink.take_recording(); ink.discard(); ink.set_lift(0); ink.set_pale(0);
    throw e;
  } finally {
    ink.set_pale(old);
    ink.set_sink(null);
  }
  ink.set_pale(0);

  const CM = 72 / 2.54;
  const W = g.pw * CM, H = g.ph * CM;
  const out = [bleed === undefined
    ? '<svg xmlns="http://www.w3.org/2000/svg" width="' + fixed(g.pw * 10, 2) + 'mm" height="' + fixed(g.ph * 10, 2) +
      'mm" viewBox="0 0 ' + fixed(W, 2) + " " + fixed(H, 2) + '">'
    : '<svg xmlns="http://www.w3.org/2000/svg" width="' + fixed((g.pw + 2 * bleed) * 10, 2) + 'mm" height="' +
      fixed((g.ph + 2 * bleed) * 10, 2) + 'mm" viewBox="' + fixed(-bleed * CM, 2) + " " + fixed(-bleed * CM, 2) + " " +
      fixed(W + 2 * bleed * CM, 2) + " " + fixed(H + 2 * bleed * CM, 2) + '">'];
  if (o.background) {
    const h = String(o.background).replace(/^#/, "");
    if (!/^[0-9a-fA-F]{6}$/.test(h)) throw new Error("florilegium: not a color (RRGGBB): '" + h + "'");
    out.push('<rect width="' + fixed(W, 2) + '" height="' + fixed(H, 2) + '" fill="#' + h.toLowerCase() + '"/>');
  }
  root(out, id, H, streams);
  return { svg: out.join("\n"), g, stats };
}

// ink's elements under the root group: paths in tenths of a bp (scaled by 0.1, y flipped), paint
// in classes, whose rules go into a <style> scoped to the group's id, so that several gardens
// can share one HTML page
function root(out, id, H, streams) {
  out.push("<style>" + ink.svg_style("#" + id + "g") + "</style>");
  out.push('<g id="' + id + 'g" transform="matrix(.1 0 0 -.1 0 ' + fixed(H, 2) + ')" stroke-linecap="round" stroke-linejoin="round">');
  for (const s of streams) if (s !== "") out.push(s);
  out.push("</g></svg>\n");
}

module.exports = { page, sp, xcolor, html, root, geometry };

};
defs["ornaments.js"] = function (module, exports, require) {
// ornaments.js — chapter ornaments on the florilegium engine.
// Copyright (c) 2026 Kevin Raymond; JavaScript port (c) 2026 jfoboss. MIT License: see LICENSE.
//
// The headpiece (a garden band above the title), the tailpiece vignette, the initial
// tile (no letter: the letter is live text).
// The headpiece is the same grown garden (grow.lua through page.js) on a low, wide sheet;
// the vignette and the tile are compositions of their own from the flora primitives.
"use strict";
const ink = require("./ink.js");
const F = require("./flora.js");
const page = require("./page.js");
const oak = require("./oak.js");
const forest = require("./forest.js");
const kelp = require("./kelp.js");
const fixed = ink.fixed;

const { sin, cos, pow } = Math;
const pi = Math.PI, rad = pi / 180;
const lerp = (a, b, t) => a + (b - a) * t;
const tone = ink.tone;
const PT_MM = 25.4 / 72;

// ---------------------------------------------------------------- drawing to SVG
// fn draws in centimeters on a w×h sheet (origin at the lower left corner, y up)
function sheet(w, h, id, fn, o) {
  o = o || {};
  const streams = [];
  ink.set_sink((s) => streams.push(s));
  ink.svg_begin(id);
  const [ir, ig, ib] = page.html(o.ink || "2456C4");
  const [ar, ag, ab] = page.html(o.accent || "B4662F");
  ink.set_ink(ir, ig, ib); ink.set_accent(ar, ag, ab);
  // paleness, like florilegium's intensity: 1 is full color, less is closer to the paper
  const intensity = o.intensity === undefined ? 1 : o.intensity;
  const old = ink.set_pale(0.85 * (1 - Math.max(0, Math.min(1, intensity))));
  try {
    ink.set_transform(ink.page_transform());
    fn();
    ink.flush();
  } finally { ink.set_sink(null); ink.set_pale(old); }
  const CM = 72 / 2.54, W = w * CM, H = h * CM;
  const out = ['<svg xmlns="http://www.w3.org/2000/svg" width="' + fixed(w * 10, 2) + 'mm" height="' + fixed(h * 10, 2) +
    'mm" viewBox="0 0 ' + fixed(W, 2) + " " + fixed(H, 2) + '">'];
  page.root(out, id, H, streams);
  return out.join("\n");
}

// ---------------------------------------------------------------- headpiece
// A W×H mm band: a narrow column on the left (roots and main stems), the rest a "last
// page" with no text: the garden's branches run right across the whole band. The mask is
// lifted on all sides but the bottom, so the band's edges don't cut leaves in a straight line.
function band(o) {
  const W = o.width, H = o.height || 80;
  const left = Math.max(22, Math.round(W * 0.2)), right = 4, top = 4, bottom = 6;
  const r = page.page({ seed: o.seed, paper: W + "x" + H, left: left + "mm", right: right + "mm", top: top + "mm",
    bottom: bottom + "mm", headsep: "0mm", headheight: "0pt", footskip: "0pt", textend: "0mm",
    ink: o.ink, accent: o.accent, season: o.season, visitors: o.visitors, id: o.id || ("flo" + o.seed + "b" + W + "-") });
  return unclip(r.svg, W, H, 60);
}
// the page's safety clip (its first clipPath: rectangles, as ink writes them, in relative
// tenths of a bp) is pushed `far` bp out along the sheet's edges
function unclip(svg, Wmm, Hmm, far) {
  const re = /(<clipPath id="[^"]+"><path d=")([^"]+)("\/><\/clipPath>)/;
  const m = re.exec(svg);
  if (!m) return svg;
  const Wt = 10 * Wmm / PT_MM, Ht = 10 * Hmm / PT_MM, F = 10 * far;
  // the subpaths as absolute points (m starts one, the pairs after it are lines, z closes)
  const subs = [];
  let x = 0, y = 0, x0 = 0, y0 = 0, cur = null, t;
  const tok = /[mlz]|-?\d+/g, nums = [];
  while ((t = tok.exec(m[2]))) {
    if (t[0] === "z") { x = x0; y = y0; cur = null; }
    else if (t[0] === "m") cur = "m";
    else if (t[0] === "l") cur = "l";
    else {
      nums.push(+t[0]);
      if (nums.length === 2) {
        x += nums[0]; y += nums[1]; nums.length = 0;
        if (cur === "m") { x0 = x; y0 = y; subs.push([[x, y]]); cur = "l"; }
        else subs[subs.length - 1].push([x, y]);
      }
    }
  }
  const rects = [];
  for (const p of subs) {
    if (p.length !== 4) return svg;
    let x1 = Math.min(p[0][0], p[1][0]), x2 = Math.max(p[0][0], p[1][0]);
    let y1 = Math.min(p[0][1], p[2][1]), y2 = Math.max(p[0][1], p[2][1]);
    if (x1 < 80) x1 -= F;
    if (y1 < 80) y1 -= F;
    if (y2 > Ht - 300) y2 += F;
    if (x2 > Wt - 300) x2 += F;
    rects.push("M" + x1 + " " + y1 + "H" + x2 + "V" + y2 + "H" + x1 + "Z");
  }
  return svg.replace(m[0], m[1] + rects.join("") + m[3]);
}

// ---------------------------------------------------------------- chapter-end garden
// A W×H mm band under the last paragraph: the same garden, but with the column on the
// right (mirroring the headpiece), branches running left.
// By default a quiet band (the author's choice, option D): sparser and paler than the
// headpiece, in the same blue range. density and intensity as in florilegium.
function tailgarden(o) {
  const W = o.width, H = o.height;
  const density = o.density === undefined ? 0.6 : o.density;
  const intensity = o.intensity === undefined ? 0.35 : o.intensity;
  const right = Math.max(22, Math.round(W * 0.2)), left = 4, top = 4, bottom = 6;
  const r = page.page({ seed: o.seed, paper: W + "x" + H, left: left + "mm", right: right + "mm", top: top + "mm",
    bottom: bottom + "mm", headsep: "0mm", headheight: "0pt", footskip: "0pt", textend: "0mm",
    ink: o.ink, accent: o.accent, season: o.season, visitors: o.visitors, density, intensity,
    id: o.id || ("flo" + o.seed + "t" + W + "x" + H + "-") });
  return unclip(r.svg, W, H, 60);
}

// ---------------------------------------------------------------- vignette
// A flower in the center, curved stems with leaflets running from it both ways,
// a bud or floret at the ends, a copper sparkle above the flower.
// Pale, like the chapter-end band (the author's choice): intensity 0.35 by default.
function vignette(o) {
  o = Object.assign({ intensity: 0.35 }, o);
  const W = 7, H = 2.6, cx = W / 2, cy = 1.15;
  return sheet(W, H, o.id || ("flo" + o.seed + "v-"), () => {
    const rng = ink.rng(o.seed * 7919 + 307);
    const lift = rng.range(8, 16), droop = rng.range(26, 40), L0 = rng.range(2.3, 2.7);
    for (const side of [-1, 1]) {
      const r = rng.fork();
      const L = L0 * r.range(0.95, 1.05);
      const base = side > 0 ? 0 : 180;
      const h = (s) => base + side * (lift - (lift + droop) * pow(s / L, 1.6) + 70 * pow(Math.max(0, s / L - 0.8) / 0.2, 2));
      const pts = F.walk(cx + side * 0.25, cy - 0.05, h, L, 40);
      ink.layer(2);
      F.stem(pts, 0.045, 0.01, null, null, 0.3);
      // leaflets along the stem, alternating above and below
      ink.layer(3);
      const nl = r.int(3, 4);
      for (let k = 1; k <= nl; k++) {
        const f = 0.18 + 0.62 * (k - 1) / Math.max(1, nl - 1);
        const i = Math.floor(f * 40);
        const p = pts[i], q = pts[i + 1];
        const up = (k % 2 === 1) ? 1 : -1;
        const a = Math.atan2(q[1] - p[1], q[0] - p[0]) / rad + side * up * r.range(35, 55);
        const ls = lerp(0.55, 0.32, f) * r.range(0.9, 1.1);
        ink.push(); ink.translate(p[0], p[1]); ink.rotate(a - 90); ink.scale(ls);
        F.leaflet(r.fork(), { bend: -side * up * 0.2 });
        ink.pop();
      }
      // florets on hairlines near the middle
      ink.layer(5);
      const mid = pts[Math.floor(40 * r.range(0.45, 0.6))];
      for (let k = 1; k <= 2; k++) {
        const qx = mid[0] + side * r.range(0.05, 0.3), qy = mid[1] + r.range(0.25, 0.45) * (k === 1 ? 1 : -0.8);
        ink.layer(2);
        ink.moveto(mid[0], mid[1]); ink.curveto(mid[0], (mid[1] + qy) / 2, (mid[0] + qx) / 2, qy, qx, qy);
        ink.stroke(tone(0.12), 0.25, 0.9);
        ink.layer(5);
        ink.push(); ink.translate(qx, qy); F.floret(r.fork(), 0.07 * r.range(0.85, 1.15)); ink.pop();
      }
      // a bud at the end
      const e = pts[pts.length - 1], d = pts[pts.length - 3];
      const ae = Math.atan2(e[1] - d[1], e[0] - d[0]) / rad;
      ink.push(); ink.translate(e[0], e[1]); ink.rotate(ae - 90); F.bud(r.fork(), 0.42); ink.pop();
    }
    ink.layer(5);
    ink.push(); ink.translate(cx, cy); F.flower(rng.fork(), 0.62); ink.pop();
    ink.layer(6);
    ink.push(); ink.translate(cx, cy + 0.95); F.sparkle(rng.fork(), 0.09); ink.pop();
  }, o);
}

// ---------------------------------------------------------------- initial tile
// An S cm square: a double frame, a pale mottled wash, a vine from the lower left corner
// up the left edge and along the top to the upper right, leaflets, flowers in the corners,
// a copper sparkle at the lower right. The middle is left free for the letter.
function tile(o) {
  const S = 2;
  return sheet(S, S, o.id || ("flo" + o.seed + "i-"), () => {
    const rng = ink.rng(o.seed * 7919 + 409);
    const m = 0.05 * S;
    // wash
    ink.layer(1);
    ink.poly([[m, m], [S - m, m], [S - m, S - m], [m, S - m]], true);
    ink.fill(tone(0.9), o.wash === undefined ? 0.3 : o.wash);
    ink.poly([[m, m], [S - m, m], [S - m, S - m], [m, S - m]], true);
    ink.clip();
    F.mottle(rng.fork(), m, m, S - m, S - m, 6, S * 0.12, 0.85, 0.95, 0);
    ink.unclip();
    // frame
    ink.layer(7);
    ink.poly([[m, m], [S - m, m], [S - m, S - m], [m, S - m]], true);
    ink.stroke(tone(0.05), 1.1);
    const n = m + 0.03 * S;
    ink.poly([[n, n], [S - n, n], [S - n, S - n], [n, S - n]], true);
    ink.stroke(tone(0.05), 0.35, 0.8);
    // vine
    const j = () => rng.sym(0.025 * S);
    const ctrl = [[0.14 * S + j(), 0.1 * S], [0.13 * S + j(), 0.36 * S + j()], [0.15 * S + j(), 0.64 * S + j()],
      [0.3 * S + j(), 0.84 * S + j()], [0.62 * S + j(), 0.85 * S + j()], [0.8 * S, 0.86 * S]];
    const pts = ink.catmull(ctrl, 8);
    ink.layer(2);
    F.stem(pts, 0.022 * S, 0.006 * S, tone(0.08));
    // leaflets along the vine, inward only (to the right of its course), so they stay inside the frame
    ink.layer(3);
    const nl = rng.int(4, 5);
    for (let k = 1; k <= nl; k++) {
      const f = 0.1 + 0.72 * (k - 1) / (nl - 1) + rng.sym(0.03);
      const i = Math.min(pts.length - 2, Math.floor(f * (pts.length - 1)));
      const p = pts[i], q = pts[i + 1];
      const side = -1;
      const a = Math.atan2(q[1] - p[1], q[0] - p[0]) / rad + side * rng.range(35, 55);
      const L = S * rng.range(0.1, 0.13) * (k % 2 === 0 ? 0.8 : 1);
      ink.push(); ink.translate(p[0], p[1]); ink.rotate(a - 90); ink.scale(L); F.leaflet(rng.fork(), { bend: -side * 0.2 }); ink.pop();
    }
    // a leaf at the vine's end, in the upper right corner
    const e = pts[pts.length - 1], d = pts[pts.length - 3];
    ink.push(); ink.translate(e[0], e[1]); ink.rotate(Math.atan2(e[1] - d[1], e[0] - d[0]) / rad - 90 + 25);
    ink.scale(0.15 * S); F.leaf(rng.fork(), { w: 0.28, depth: 0 }); ink.pop();
    // flowers: in the upper left corner and at the lower left; florets on hairlines
    ink.layer(5);
    ink.push(); ink.translate(0.2 * S, 0.8 * S); F.blossom(rng.fork(), 0.085 * S); ink.pop();
    ink.push(); ink.translate(0.24 * S, 0.17 * S); F.floret(rng.fork(), 0.05 * S, { star: rng.chance(0.5) }); ink.pop();
    ink.push(); ink.translate(0.5 * S, 0.9 * S); F.floret(rng.fork(), 0.04 * S); ink.pop();
    // copper sparkle
    ink.layer(6);
    ink.push(); ink.translate(S - 0.15 * S, 0.17 * S); F.sparkle(rng.fork(), 0.045 * S); ink.pop();
  }, o);
}


// ---------------------------------------------------------------- the forest's ornaments
// theme forest (forest.js, oak.js): a strip of oaks for the headpiece and a few oaks on a
// meadow at the chapter's end, as ebook-build's forest_render.lua draws the static pictures.
// The trees are grown k times larger and scaled down: an oak's bark plates and leaves have a
// size of their own, and a small frame would look coarse. Width in mm; trees by width.
function oaks(o, w, h, rows, trees, k, clip, id) {
  let age = o.season;
  const season = typeof age === "string" && isNaN(Number(age)) ? age : forest.season_of(age === undefined ? undefined : Number(age));
  return sheet(w, h, id, () => {
    ink.scale(1 / k);
    oak.forest(ink.rng(Math.floor(Number(o.seed)) * 7919 + 17), {
      w: w * k, h: h * k, rows, trees, season, ink: "blue", extras: o.visitors !== false, haze: 0.6,
      clip: clip ? [0, w * k] : undefined,
    });
  }, o);
}
function forestband(o) {
  const W = o.width, H = o.height || 80;
  return oaks(o, W / 10, H / 10, 2, Math.max(1, Math.round(W / 64)), 2, true, o.id || ("flo" + o.seed + "fb" + W + "-"));
}
function foresttail(o) {
  const W = o.width, H = o.height || 26;
  const intensity = o.intensity === undefined ? 1 : o.intensity;
  return oaks(Object.assign({}, o, { intensity }), W / 10, H / 10, 1, Math.max(1, Math.round(W / 23)), 3, false,
    o.id || ("flo" + o.seed + "ft" + W + "x" + H + "-"));
}

// ---------------------------------------------------------------- the kelp forest's ornaments
// theme kelp (kelp.js): a strip from the sea floor to the surface for the headpiece (otters with
// visitors), a stretch of floor with its understory at the chapter's end, as forest_render.lua
// draws them for a kelp book: planned k times larger and scaled down, cut at the frame.
function kelpsheet(o, w, h, k, otters, id) {
  return sheet(w, h, id, () => {
    ink.layer(0); ink.poly([[0, -1], [w, -1], [w, h + 1], [0, h + 1]], true); ink.clip();
    ink.scale(1 / k);
    kelp.forest(ink.rng(Math.floor(Number(o.seed)) * 7919 + 29), { w: w * k, h: h * k, otters: otters ? 1 : 0 });
    ink.layer(99); ink.unclip();
  }, o);
}
function kelpband(o) {
  const W = o.width, H = o.height || 80;
  return kelpsheet(o, W / 10, H / 10, 2, o.visitors !== false, o.id || ("flo" + o.seed + "kb" + W + "-"));
}
function kelptail(o) {
  const W = o.width, H = o.height || 26;
  return kelpsheet(o, W / 10, H / 10, 2.6, false, o.id || ("flo" + o.seed + "kt" + W + "x" + H + "-"));
}

module.exports = { band, tailgarden, vignette, tile, sheet, unclip, forestband, foresttail, kelpband, kelptail };

};
var O = req("ornaments.js");
root.FlorilegiumGarden = { page: req("page.js").page, band: O.band, tailgarden: O.tailgarden, vignette: O.vignette, tile: O.tile, forestband: O.forestband, foresttail: O.foresttail, kelpband: O.kelpband, kelptail: O.kelptail, version: 4 };
})(typeof window !== "undefined" ? window : this);
// shmuc.js — the live part-title page: the act's garden regrows to fit the e-reader page.
// Copyright (c) 2026 Kevin Raymond; JavaScript port (c) 2026 jfoboss. MIT License: see LICENSE.
//
// The ePub page carries a static garden (an image in an SVG wrapper) and the act title.
// The script measures the page, grows a garden with the same seed on a sheet of its
// proportions and puts it in place of the image. If scripts are off or something
// breaks, the image stays: the page works fully without the script.
//
// Sheet: height is always 200 mm, width follows the page proportions. At 120:200
// this is exactly the sheet the static image was taken from, and the garden is the same.
// Margins are fractions of the width, as on the static sheet (36/120 left, 12/120 right).
(function () {
  "use strict";
  var F = window.FlorilegiumGarden;
  if (!F || !window.DOMParser || !document.querySelector) return;
  var NS = "http://www.w3.org/2000/svg";
  var PT_MM = 25.4 / 72;
  var H = 200, TOP = 36, BOTTOM = 12, TEXTEND = 50;
  var LABEL_Y = TOP + 22, RULE_Y = TOP + 27.5, NAME_Y = TOP + 36;   // as on the static sheet

  function sheet(w, h) {
    var a = Math.max(0.4, Math.min(1.6, w / h));
    var W = Math.round(H * a);
    var left = Math.round(W * 0.3), right = Math.round(W * 0.1);
    return { W: W, left: left, right: right, textleft: left, textright: W - right };
  }

  // the garden is not cut along the sheet's edges: bleed (florilegium-svg.lua's --bleed, #27),
  // the same 40 bp that make_gardens.py gives the static picture, so both are clipped alike
  var BLEED = "40bp";

  function grow(el, s, i) {
    var d = el.getAttribute("data-florilegium").split(" ");   // seed ink accent [season] [novisitors] [forest|kelp]
    var o = { seed: +d[0], ink: d[1], accent: d[2], paper: s.W + "x" + H,
      left: s.left + "mm", right: s.right + "mm", top: TOP + "mm", bottom: BOTTOM + "mm",
      headsep: "0mm", headheight: "0pt", textend: TEXTEND + "mm", bleed: BLEED, id: "flo" + d[0] + "p" + i + "w" + s.W + "-" };   // ids unique on the page: they scope the paint classes
    if (d[3] && d[3] !== "summer") o.season = d[3];
    for (var k = 4; k < d.length; k++) {                   // then words: novisitors, forest, kelp
      if (d[k] === "novisitors") o.visitors = false;
      else if (d[k] === "forest") o.theme = "forest";
      else if (d[k] === "kelp") o.theme = "kelp";
    }
    var svg = F.page(o).svg;
    var inner = svg.slice(svg.indexOf("<style"), svg.lastIndexOf("</svg>"));   // the scoped paint classes and the root group
    var doc = new DOMParser().parseFromString('<svg xmlns="' + NS + '"><g class="flo-garden" transform="scale(' + PT_MM + ')">' +
      inner + "</g></svg>", "image/svg+xml");
    var g = doc.documentElement.firstChild;
    if (!g || g.nodeName !== "g") throw new Error("garden: parse");
    return document.importNode(g, true);
  }

  function place(el, s) {
    var tw = s.textright - s.textleft;
    var x = s.textleft + tw * 0.403;
    var half = Math.min(x - s.textleft, s.textright - x) - 1;
    var label = el.querySelector(".flo-label"), rule = el.querySelector(".flo-rule"), name = el.querySelector(".flo-name");
    var fit = function (t, size) {
      if (!t) return;
      t.setAttribute("x", x);
      t.setAttribute("font-size", size);
      try {
        var len = t.getComputedTextLength();
        if (len > 2 * half) t.setAttribute("font-size", (size * 2 * half / len).toFixed(2));
      } catch (e) { /* cannot measure: leave as is */ }
    };
    if (label) { label.setAttribute("y", LABEL_Y); fit(label, 4.8); }
    if (rule) { rule.setAttribute("x1", x - 6); rule.setAttribute("x2", x + 6); rule.setAttribute("y1", RULE_Y); rule.setAttribute("y2", RULE_Y); }
    if (name) { name.setAttribute("y", NAME_Y); fit(name, 4.0); }
  }

  function frame(el, s) {
    var b = null;
    try { b = el.getBBox(); } catch (e) { b = null; }
    var x0 = -15, y0 = -15, x1 = s.W + 15, y1 = H + 15;      // at most 15 mm past the sheet
    if (b && b.width > 0) {
      x0 = Math.max(x0, b.x); y0 = Math.max(y0, b.y);
      x1 = Math.min(x1, b.x + b.width); y1 = Math.min(y1, b.y + b.height);
    }
    var p = 1.5;
    el.setAttribute("viewBox", [x0 - p, y0 - p, x1 - x0 + 2 * p, y1 - y0 + 2 * p].map(function (v) { return v.toFixed(2); }).join(" "));
  }

  // E-reader page: width is the column holding the garden (in a spread that is
  // one page, not the whole window), height is the window minus top and bottom margins.
  function measure(el) {
    var box = el.parentNode && el.parentNode.getBoundingClientRect ? el.parentNode.getBoundingClientRect() : null;
    var w = box && box.width > 80 ? box.width : document.documentElement.clientWidth || window.innerWidth;
    var vh = window.innerHeight || document.documentElement.clientHeight;
    var top = box ? Math.max(0, Math.min(box.top + (window.pageYOffset || 0), vh / 4)) : 0;
    var h = vh - 2 * top;
    return { w: w, h: h };
  }

  // the forest (and the kelp) grows past the sheet: as on the static picture (make_gardens.py's edge_fade), it
  // fades out toward the left, right and bottom over FADE mm, so no straight edge shows
  var FADE = 12;
  function fade(el, garden, i, W) {
    var vb = el.getAttribute("viewBox").split(" ").map(Number);
    var x = vb[0], y = vb[1], w = vb[2], h = vb[3], id = "flo-fade" + i + "w" + W;
    var f = Math.min(0.45, FADE / w), fv = Math.min(0.45, FADE / h);
    var ease = [[0, 0], [0.25, 0.156], [0.5, 0.5], [0.75, 0.844], [1, 1]];   // smoothstep
    var stops = function (a, b, flip) {
      return ease.map(function (e) {
        var o = flip ? 1 - e[0] : e[0];
        return '<stop offset="' + (a + (b - a) * o).toFixed(4) + '" stop-color="#fff" stop-opacity="' + e[1] + '"/>';
      });
    };
    var hs = stops(0, f, false).concat(stops(1 - f, 1, true).reverse());
    var vs = ['<stop offset="0" stop-color="#fff"/>'].concat(stops(1 - fv, 1, true).reverse());
    var src = '<svg xmlns="' + NS + '"><defs class="flo-fade">' +
      '<linearGradient id="' + id + 'gh" gradientUnits="userSpaceOnUse" x1="' + x + '" y1="0" x2="' + (x + w) + '" y2="0">' + hs.join("") + "</linearGradient>" +
      '<linearGradient id="' + id + 'gv" gradientUnits="userSpaceOnUse" x1="0" y1="' + y + '" x2="0" y2="' + (y + h) + '">' + vs.join("") + "</linearGradient>" +
      '<mask id="' + id + 'h" maskUnits="userSpaceOnUse" x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '">' +
      '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" fill="url(#' + id + 'gh)"/></mask>' +
      '<mask id="' + id + 'v" maskUnits="userSpaceOnUse" x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '">' +
      '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" fill="url(#' + id + 'gv)"/></mask>' +
      '</defs><g class="flo-fadewrap" mask="url(#' + id + 'v)"><g mask="url(#' + id + 'h)"/></g></svg>';
    var doc = new DOMParser().parseFromString(src, "image/svg+xml");
    var defs = document.importNode(doc.documentElement.firstChild, true);
    var wrap = document.importNode(doc.documentElement.lastChild, true);
    el.insertBefore(defs, garden);
    el.insertBefore(wrap, garden);
    wrap.firstChild.appendChild(garden);
  }

  var done = {};
  function render(el, i) {
    var m = measure(el);
    if (!(m.w > 80 && m.h > 80)) return false;
    var s = sheet(m.w, m.h);
    if (done[i] !== s.W) {
      var g = grow(el, s, i);
      var old = el.querySelector(".flo-fadewrap") || el.querySelector(".flo-garden"), img = el.querySelector("image");
      var oldDefs = el.querySelector(".flo-fade");
      el.insertBefore(g, el.firstChild);
      if (old) old.parentNode.removeChild(old);
      if (oldDefs) oldDefs.parentNode.removeChild(oldDefs);
      if (img) img.parentNode.removeChild(img);
      place(el, s);
      frame(el, s);
      if (/\b(forest|kelp)\b/.test(el.getAttribute("data-florilegium"))) fade(el, g, i, s.W);
      el.setAttribute("data-florilegium-sheet", s.W + "x" + H);
      done[i] = s.W;
    }
    // the sheet fits the page whole (meet) rather than stretching to the width
    el.style.width = "100%";
    el.style.height = Math.floor(m.h) + "px";
    return true;
  }

  function all() {
    var els = document.querySelectorAll("svg[data-florilegium]");
    for (var i = 0; i < els.length; i++) {
      try { render(els[i], i); }
      catch (e) { if (window.console) console.log("florilegium: " + (e && e.message)); }
    }
  }

  var tries = 0, timer = null;
  function start() {
    // the e-reader may show the page before it has a size
    var el = document.querySelector("svg[data-florilegium]");
    if (!el) return;
    var m = measure(el);
    if (!(m.w > 80 && m.h > 80) && tries++ < 20) {
      setTimeout(start, 150);
      return;
    }
    all();
  }
  window.addEventListener("resize", function () {
    clearTimeout(timer);
    timer = setTimeout(all, 350);
  });
  if (document.readyState === "complete") setTimeout(start, 30);
  else window.addEventListener("load", function () { setTimeout(start, 30); });
})();

// chapter.js — live chapter ornaments: the headpiece regrows to the column width.
// Copyright (c) 2026 Kevin Raymond; JavaScript port (c) 2026 jfoboss. MIT License: see LICENSE.
//
// In paginated mode, a quiet garden band (60 mm, sparser and paler than the headpiece)
// goes under the last paragraph if it fits on the page; otherwise the vignette stays.
//
// Markup (written by the book builder):
//   <div class="ch-head"><svg data-florilegium-band="seed ink accent season [novisitors] [forest|kelp]" ...><image .../></svg></div>
//   <div class="ch-tail"><svg data-florilegium-tail="seed ink accent season [novisitors] [forest|kelp]" ...><image .../></svg></div>
// "forest" (theme forest): a strip of oaks for the headpiece, a few oaks on a meadow at the end;
// "kelp" (theme kelp): a strip of kelp forest, floor to surface, and a stretch of sea floor at the end.
// The images inside are the fallback: without the script, or on an error, they stay.
//
// One scale for the whole book: the headpiece is an 80 mm high band that takes about a
// third of the screen page; the chapter-end garden is measured with the same millimeters
// per pixel, so the flowers are the same size at the top and at the bottom.
(function () {
  "use strict";
  var F = window.FlorilegiumGarden;
  if (!F || !F.band || !window.DOMParser || !document.querySelector) return;
  var NS = "http://www.w3.org/2000/svg";
  var PT_MM = 25.4 / 72;
  var BAND_H = 80, BAND_SHARE = 0.3;     // mm; share of the page height
  var TAIL_H = 60;                       // mm: the quiet chapter-end band; if it doesn't fit, the vignette
  var FOREST_TAIL_H = 26;                // mm: the forest's (a few oaks on a meadow) and the kelp's

  function data(el, attr) {
    var d = el.getAttribute(attr).split(" ");
    var o = { seed: +d[0], ink: d[1], accent: d[2] };
    if (d[3] && d[3] !== "summer") o.season = d[3];
    for (var k = 4; k < d.length; k++) {                   // then words: novisitors, forest, kelp
      if (d[k] === "novisitors") o.visitors = false;
      else if (d[k] === "forest") o.forest = true;
      else if (d[k] === "kelp") o.kelp = true;
    }
    return o;
  }

  function inset() {
    // the e-reader's top margin: where the page's first block starts
    var first = document.body && document.body.firstElementChild;
    var t = first ? first.getBoundingClientRect().top : 0;
    var vh = window.innerHeight || document.documentElement.clientHeight;
    return Math.max(0, Math.min(t + (window.pageYOffset || 0), vh / 4));
  }
  function pageHeight() {
    var vh = window.innerHeight || document.documentElement.clientHeight;
    return vh - 2 * inset();
  }
  function paginated() {
    var de = document.documentElement, b = document.body;
    var cols = function (el) {
      if (!el) return false;
      var cs = window.getComputedStyle(el);
      var w = cs.columnWidth || cs.webkitColumnWidth, c = cs.columnCount || cs.webkitColumnCount;
      return (w && w !== "auto") || (c && c !== "auto" && c !== "1");
    };
    return cols(de) || cols(b) || de.scrollWidth > window.innerWidth + 20;
  }

  function parse(svg, cls) {
    var inner = svg.slice(svg.indexOf("<style"), svg.lastIndexOf("</svg>"));   // the scoped paint classes and the root group
    var doc = new DOMParser().parseFromString('<svg xmlns="' + NS + '"><g class="' + cls + '" transform="scale(' + PT_MM + ')">' +
      inner + "</g></svg>", "image/svg+xml");
    var g = doc.documentElement.firstChild;
    if (!g || g.nodeName !== "g") throw new Error("garden: parse");
    return document.importNode(g, true);
  }
  function swap(el, g, cls) {
    var old = el.querySelector("." + cls), img = el.querySelector("image");
    el.insertBefore(g, el.firstChild);
    if (old) el.removeChild(old);
    if (img) img.style.display = "none";
  }
  function restore(el, cls) {
    var old = el.querySelector("." + cls), img = el.querySelector("image");
    if (old) el.removeChild(old);
    if (img) img.style.display = "";
  }
  function bboxView(el, W, H, pad) {
    var b = null;
    try { b = el.getBBox(); } catch (e) { b = null; }
    var x0 = -10, y0 = -10, x1 = W + 10, y1 = H + 10;
    if (b && b.width > 0) {
      x0 = Math.max(x0, b.x); y0 = Math.max(y0, b.y);
      x1 = Math.min(x1, b.x + b.width); y1 = Math.min(y1, b.y + b.height);
    }
    return [x0 - pad, y0 - pad, x1 - x0 + 2 * pad, y1 - y0 + 2 * pad];
  }

  // ---------------------------------------------------------- headpiece
  var heads = {};
  function head(el, i) {
    var box = el.parentNode.getBoundingClientRect();
    var w = box.width, ph = pageHeight();
    if (!(w > 80 && ph > 80)) return;
    var a = Math.max(1.1, Math.min(3.2, w / (BAND_SHARE * ph)));
    var W = Math.round(BAND_H * a);
    if (heads[i] === W) return;
    var o = Object.assign(data(el, "data-florilegium-band"), { width: W, height: BAND_H, id: "flo-h" + i + "w" + W + "-" });
    var g = parse(o.kelp && F.kelpband ? F.kelpband(o) : o.forest ? F.forestband(o) : F.band(o), "flo-band");
    swap(el, g, "flo-band");
    var vb = bboxView(el, W, BAND_H, 1);
    el.setAttribute("viewBox", vb.map(function (v) { return v.toFixed(2); }).join(" "));
    el.style.width = "100%";
    el.style.height = Math.round(w * vb[3] / vb[2]) + "px";
    el.setAttribute("data-florilegium-sheet", W + "x" + BAND_H);
    heads[i] = W;
  }

  // ---------------------------------------------------------- chapter end
  var tails = {};
  function tail(el, i) {
    var box = el.parentNode;
    var vh = window.innerHeight || document.documentElement.clientHeight;
    var ph = pageHeight(), top = inset();
    // first the vignette, as without the script: the space left is measured from its place
    if (tails[i]) {
      restore(el, "flo-tail");
      el.setAttribute("viewBox", tails[i].vb);
      el.style.height = ""; el.style.width = "";
      box.classList.remove("ch-tail-garden");
      tails[i] = null;
    }
    if (!paginated()) return;
    var r = box.getBoundingClientRect();
    var rest = vh - top - r.top - 6;
    var k = BAND_H / (BAND_SHARE * ph);              // mm per pixel, as for the headpiece
    if (rest * k < (/ (forest|kelp)\b/.test(el.getAttribute("data-florilegium-tail")) ? FOREST_TAIL_H : TAIL_H) + 4) return;
    // column width: from the tailpiece block stretched to the full column (in paginated
    // mode the body's rectangle spans all the columns at once)
    box.classList.add("ch-tail-garden");
    var colW = box.getBoundingClientRect().width;
    rest = vh - top - box.getBoundingClientRect().top - 6;
    var o = data(el, "data-florilegium-tail");
    var W = Math.round(colW * k), H = o.forest || o.kelp ? FOREST_TAIL_H : TAIL_H;
    if (rest * k < H + 4 || W < 40) { box.classList.remove("ch-tail-garden"); return; }
    var vbOld = el.getAttribute("viewBox");
    Object.assign(o, { width: W, height: H, id: "flo-t" + i + "s" + W + "x" + H + "-" });
    var g = parse(o.kelp && F.kelptail ? F.kelptail(o) : o.forest ? F.foresttail(o) : F.tailgarden(o), "flo-tail");
    swap(el, g, "flo-tail");
    // fit to the drawing: the lifted mask lets leaves run past the sheet's edge
    var vb = bboxView(el, W, H, 1);
    el.setAttribute("viewBox", vb.map(function (v) { return v.toFixed(2); }).join(" "));
    el.setAttribute("preserveAspectRatio", "xMidYMin meet");
    el.style.width = "100%";
    el.style.height = Math.floor(Math.min(rest, colW * vb[3] / vb[2])) + "px";
    el.setAttribute("data-florilegium-sheet", W + "x" + H);
    tails[i] = { vb: vbOld };
  }

  function all() {
    var hs = document.querySelectorAll("svg[data-florilegium-band]");
    for (var i = 0; i < hs.length; i++) {
      try { head(hs[i], i); } catch (e) { if (window.console) console.log("florilegium: " + (e && e.message)); }
    }
    var ts = document.querySelectorAll("svg[data-florilegium-tail]");
    for (var j = 0; j < ts.length; j++) {
      try { tail(ts[j], j); } catch (e) { if (window.console) console.log("florilegium: " + (e && e.message)); }
    }
  }

  var tries = 0, timer = null;
  function start() {
    if (!document.querySelector("svg[data-florilegium-band], svg[data-florilegium-tail]")) return;
    if (!(pageHeight() > 80) && tries++ < 20) { setTimeout(start, 150); return; }
    all();
  }
  window.addEventListener("resize", function () { clearTimeout(timer); timer = setTimeout(all, 350); });
  if (document.readyState === "complete") setTimeout(start, 30);
  else window.addEventListener("load", function () { setTimeout(start, 30); });
})();
