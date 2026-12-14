// The forest (forest.js, oak.js) against the repo's Lua (florilegium-svg.lua --theme forest):
// e-book part-title pages (with bleed) and margin pages, in several seasons. The JS uses the
// built-in Math, so a tree may differ from the Lua's in a few last digits and then in a branch;
// the test asks that the SVGs are mostly the same elements (at least 90% of lines identical)
// and that the JS is deterministic.   LUA=lua5.4 node test/forest_cross.js
"use strict";
const { execFileSync } = require("child_process");
const path = require("path");
const page = require("../src/page.js");
const LUA = process.env.LUA || "lua5.4";
const root = path.resolve(__dirname, "../..");
const EBOOK = { paper: "120x200", left: "36mm", right: "12mm", top: "36mm", bottom: "12mm",
  headsep: "0mm", headheight: "0pt", textend: "50mm", bleed: "40bp" };
const cases = [
  Object.assign({ seed: 3 }, EBOOK), Object.assign({ seed: 7, season: "spring" }, EBOOK),
  Object.assign({ seed: 12, season: "autumn" }, EBOOK), Object.assign({ seed: 5, visitors: false, density: 0.5 }, EBOOK),
  { seed: 4 }, { seed: 11, textend: "120mm", season: "autumn" },
];
const args = (o) => {
  const a = ["florilegium-svg.lua", "--theme", "forest", "--nohead", "--seed", String(o.seed)];
  for (const k of ["paper", "left", "right", "top", "bottom", "headsep", "headheight", "textend", "bleed", "season", "density"])
    if (o[k] !== undefined) a.push("--" + k, String(o[k]));
  if (o.visitors === false) a.push("--novisitors");
  return a;
};
let bad = 0;
for (const o of cases) {
  const js = page.page(Object.assign({ theme: "forest", head: false }, o)).svg;
  if (page.page(Object.assign({ theme: "forest", head: false }, o)).svg !== js) { bad++; console.log("NOT DETERMINISTIC", JSON.stringify(o)); }
  const lua = execFileSync(LUA, args(o), { cwd: root, maxBuffer: 1 << 28, stdio: ["ignore", "pipe", "ignore"] }).toString();
  const a = lua.split("<"), b = new Set(js.split("<"));
  const same = a.filter((x) => b.has(x)).length / a.length;
  const ok = same >= 0.9 && Math.abs(a.length - b.size) / a.length < 0.1;
  if (!ok) bad++;
  console.log((ok ? "ok  " : "FAIL") + " " + JSON.stringify(o) + "  elements " + a.length + "/" + js.split("<").length + ", same " + (100 * same).toFixed(1) + "%");
}
console.log("forest pages " + cases.length + ", failures " + bad);
process.exit(bad ? 1 : 0);
