-- forest_render.lua -- the chapter ornaments of a forest book (garden_generator.theme = "forest"),
-- drawn by florilegium's oaks (florilegium-theme-oak.lua), or of a kelp book (theme "kelp", the kelp
-- forest of florilegium-theme-kelp.lua), without TeX. make_gardens.py calls it.
--   lua5.4 forest_render.lua ROOT KIND SEED INK ACCENT SEASON VISITORS OUT.svg [THEME]
-- ROOT: the folder with florilegium-svg.lua; KIND: head (a forest strip, 128 x 80 mm) or tail
-- (a few oaks on a meadow, 70 x 26 mm); INK, ACCENT: RRGGBB; SEASON: spring, summer, autumn or
-- 0..1 (below 0.3 spring, from 0.7 autumn, as the forest theme reads the age; kelp has none);
-- VISITORS: 1 or 0 (kelp: the otters); THEME: forest (default) or kelp.
-- The SVG has no background, its size in mm and its viewBox from 0 0, as pad_svg() expects.
local root, kind, seed, inkhex, acchex, season, visitors, out, theme = table.unpack(arg)
package.path = root .. "/?.lua;" .. package.path
local streams = {}
tex = { sprint = function() end } luatexbase = { registernumber = function() return 0 end }
node = { new = function() return {} end, write = function(n) streams[#streams + 1] = n.data end }
local ink, svg, oak = require("florilegium-ink"), require("florilegium-svg"), require("florilegium-theme-oak")

local function rgb(h) return tonumber(h:sub(1, 2), 16) / 255, tonumber(h:sub(3, 4), 16) / 255, tonumber(h:sub(5, 6), 16) / 255 end
ink.set_ink(rgb(inkhex))
ink.set_accent(rgb(acchex))
local age = tonumber(season)
if age then season = age < 0.3 and "spring" or age >= 0.7 and "autumn" or "summer" end

-- frame in cm, rows, trees in the front row; k: the trees are grown k times larger and scaled
-- down, since an oak's plates and leaves have a size of their own and a small frame looks coarse
local SIZES = {
  head = { w = 12.8, h = 8.0, rows = 2, trees = 2, k = 2, clip = true },   -- straight sides: a panel
  tail = { w = 7.0, h = 2.6, rows = 1, trees = 3, k = 3 },
}
local s = assert(SIZES[kind], "forest_render: KIND is head or tail")
ink.set_transform(ink.page_transform())
if theme == "kelp" then
  -- the kelp forest: a strip of sea floor to surface for the head, a stretch of floor with its
  -- understory for the tail (the stipes there lie over at once), each planned k times larger
  local K = require("florilegium-theme-kelp")
  local k = kind == "head" and 2 or 2.6
  ink.layer(0) ink.poly({ { 0, -1 }, { s.w, -1 }, { s.w, s.h + 1 }, { 0, s.h + 1 } }, true) ink.clip()
  ink.scale(1 / k)
  K.forest(ink.rng(tonumber(seed) * 7919 + 29), { w = s.w * k, h = s.h * k, otters = (visitors == "1" and kind == "head") and 1 or 0 })
  ink.layer(99) ink.unclip()
else
ink.scale(1 / s.k)
oak.forest(ink.rng(tonumber(seed) * 7919 + 17), {
  w = s.w * s.k, h = s.h * s.k, rows = s.rows, trees = s.trees, season = season, ink = "blue",
  extras = visitors == "1", haze = 0.6, clip = s.clip and { 0, s.w * s.k } or nil,
})
end
ink.flush()
local CM = 72 / 2.54
local W, H = s.w * CM, s.h * CM
local o = { string.format('<svg xmlns="http://www.w3.org/2000/svg" width="%.2fmm" height="%.2fmm" viewBox="0 0 %.2f %.2f">', s.w * 10, s.h * 10, W, H) }
o[#o + 1] = string.format('<g transform="matrix(1 0 0 -1 0 %.2f)" stroke-linecap="round" stroke-linejoin="round">', H)
for i, st in ipairs(streams) do svg.translate(st, o, "f" .. i) end
o[#o + 1] = "</g></svg>"
local f = assert(io.open(out, "w")) f:write(table.concat(o, "\n")) f:close()
