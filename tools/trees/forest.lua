-- a forest of oaks, without TeX.
--   lua5.4 tools/trees/forest.lua NAME W H SEED [green|blue]   -> build/trees/NAME.svg (W, H in cm)
-- env: ROWS, TREES, SEASON, CROWN, DENSITY, HAZE
local root = arg[0]:match("^(.*)/tools/") or "."
package.path = root .. "/?.lua;" .. package.path
local streams = {}
tex = { sprint = function() end } luatexbase = { registernumber = function() return 0 end }
node = { new = function() return {} end, write = function(n) streams[#streams + 1] = n.data end }
local ink, svg, O = require("florilegium-ink"), require("florilegium-svg"), require("florilegium-theme-oak")
local name, W, H, seed, col = arg[1], tonumber(arg[2]), tonumber(arg[3]), tonumber(arg[4]), arg[5] or "green"
local INK = { green = { 0x2F, 0x6B, 0x4F }, blue = { 0x24, 0x56, 0xC4 } }
ink.set_ink(INK[col][1] / 255, INK[col][2] / 255, INK[col][3] / 255)
ink.set_transform(ink.page_transform())
local t0 = os.clock()
local env = os.getenv
local stats = O.forest(ink.rng(seed * 7919 + 17), {
  w = W, h = H, ink = col, rows = tonumber(env("ROWS") or ""), trees = tonumber(env("TREES") or ""),
  season = env("SEASON"), crown = env("CROWN"), density = tonumber(env("DENSITY") or ""), haze = tonumber(env("HAZE") or ""),
})
local CM = 72 / 2.54
local o = { string.format('<svg xmlns="http://www.w3.org/2000/svg" width="%.2fcm" height="%.2fcm" viewBox="0 0 %.2f %.2f"><rect width="100%%" height="100%%" fill="#fefdfb"/>', W, H, W * CM, H * CM) }
o[#o + 1] = string.format('<g transform="matrix(1 0 0 -1 0 %.2f)" stroke-linecap="round" stroke-linejoin="round">', H * CM)
local bytes = 0
ink.flush()
for i, s in ipairs(streams) do bytes = bytes + #s svg.translate(s, o, name .. i) end
o[#o + 1] = "</g></svg>"
local f = assert(io.open(root .. "/build/trees/" .. name .. ".svg", "w")) f:write(table.concat(o, "\n")) f:close()
print(string.format("%s: %d trees, %d KB of PDF operators, %.1f s", name, stats.trees, bytes // 1024, os.clock() - t0))
