-- The two ways to an SVG give the same bytes: ink writing SVG itself (the default in
-- florilegium-svg.lua) and ink writing PDF operators that florilegium-svg.lua translates (o.pdf,
-- the operators LuaLaTeX gets). Ten varied pages.  lua5.4 tools/bench/backends.lua
-- Copyright (c) 2026 Kevin Raymond. MIT License: see LICENSE or florilegium.sty.
package.path = "./?.lua;" .. package.path
local svg = require("florilegium-svg")
local bad = 0
local cases = {
  { seed = 1 }, { seed = 2, textend = "120mm" }, { seed = 3, season = "autumn", twoside = true, page = 2 },
  { seed = 4, density = 0.4 }, { seed = 5, theme = "geometric" }, { seed = 6, theme = "math" },
  { seed = 7, theme = "forest" }, { seed = 9, season = "spring", bleed = "5mm", background = "fefdfb" },
  { seed = 10, authored = true }, { seed = 11, intensity = 0.4, novisitors = true, head = false },
}
for i, c in ipairs(cases) do
  local cc = {} for k, v in pairs(c) do cc[k] = v end
  local pc = {} for k, v in pairs(c) do pc[k] = v end pc.pdf = true
  a = svg.page(pc)
  local b = svg.page(cc)
  print(i, a == b and "same" or "DIFFERENT", #a, #b)
  if a ~= b then bad = bad + 1
    for k = 1, #a do if a:byte(k) ~= b:byte(k) then print(a:sub(k - 80, k + 80)) print("----") print(b:sub(k - 80, k + 80)) break end end
  end
end
os.exit(bad == 0 and 0 or 1)
