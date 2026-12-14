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
