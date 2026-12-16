-- florilegium-titles.lua -- title pages: the grown garden laid round a title, after tikz-flora's
-- title layouts (wn-mitch/tikz-flora, lua/flora/frames.lua, oval.lua, orn_ribbon.lua,
-- orn_scrollwork.lua; MIT).
-- Copyright (c) 2026 Kevin Raymond. MIT License: see LICENSE or florilegium.sty.
--
-- Four themes, each a composition (page(g, grow, layout)): `wreath`, `flank`, `bouquet` and
-- `scrollwork`. The title is the text block (on the last page, the text above the spill): the
-- garden frames it and never grows into it. Each layout grows one or two of florilegium's own
-- margin gardens (grow.page, the flora theme) on a page of their own, a frame, and maps that
-- frame onto the paper, as tikz-flora does:
--   flank       a plant up each side of the title, mirrored, rooted along the foot so the two
--               roots meet under the middle of the page, where a copper medallion sits
--   wreath      an open oval garland: the frame bent along an oval round the title (ink.set_warp:
--               a frame point (x, y) lies at arclength s0 + y along the oval, x - xc along its
--               inward normal), two plants up its sides from the foot, their heroes meeting at its top
--   bouquet     one upright bouquet behind the title, two mirrored plants that hug its center line,
--               tied with a ribbon bow, each line of the title on a ribbon (the ribbons are the
--               document's to letter: this file paints them under the text block's lines)
--   scrollwork  a copper scroll frame on an oval round the title, a cartouche at its head and a
--               shell at its foot, with lighter plants twined over it
-- The frame's seed is the page's, g.seed * 31 + k * 7907 for the second plant (tikz-flora's).
-- Animation: the plants' own events, both at once; the ornaments appear with the last of them.

local ink = require("florilegium-ink")
local M = {}
M.version = "1.3"                 -- the release; florilegium.lua checks that every file has the same

local sin, cos, pi, sqrt, abs, max, min, floor, ceil = math.sin, math.cos, math.pi, math.sqrt, math.abs, math.max, math.min, math.floor, math.ceil
local CM = ink.CM
local function clamp(v, a, b) return max(a, min(b, v)) end
local function lerp(a, b, t) return a + (b - a) * t end
local function smoothstep(a, b, x) local t = clamp((x - a) / (b - a), 0, 1) return t * t * (3 - 2 * t) end

M.layouts = { wreath = true, flank = true, bouquet = true, scrollwork = true }

-- ---------------------------------------------------------------- the oval (tikz-flora's oval.lua)
-- walked clockwise from its foot: arclength 0 is the bottom center, a quarter of the way round the
-- leftmost point; positions and normals from the ellipse itself, the arclength table sampled
local N = 720
local Oval = {}
Oval.__index = Oval
function M.oval(cx, cy, a, b)
  local o = setmetatable({ cx = cx, cy = cy, a = a, b = b, th = {}, s = { 0 } }, Oval)
  local px, py
  for i = 0, N do
    local th = -pi / 2 - 2 * pi * i / N
    local x, y = cx + a * cos(th), cy + b * sin(th)
    o.th[i + 1] = th
    if i > 0 then o.s[i + 1] = o.s[i] + sqrt((x - px) ^ 2 + (y - py) ^ 2) end
    px, py = x, y
  end
  o.len = o.s[N + 1]
  return o
end
function Oval:theta(s)
  s = s % self.len
  local S = self.s
  local lo, hi = 1, N + 1
  while hi - lo > 1 do
    local mid = (lo + hi) // 2
    if S[mid] <= s then lo = mid else hi = mid end
  end
  local u = (s - S[lo]) / (S[hi] - S[lo])
  return self.th[lo] + (self.th[hi] - self.th[lo]) * u
end
-- the point and the inward unit normal at angle th
function Oval:point(th)
  local x, y = self.cx + self.a * cos(th), self.cy + self.b * sin(th)
  local tx, ty = self.a * sin(th), -self.b * cos(th)
  local l = sqrt(tx * tx + ty * ty)
  return x, y, ty / l, -tx / l
end
-- frame -> paper: the frame's y = 0 at arclength s0, its x = xc on the curve; `mirror` reflects
-- about the oval's vertical axis (the right-hand plant)
function Oval:map(s0, xc, mirror)
  local cx = self.cx
  return function(x, y)
    local px, py, nx, ny = self:point(self:theta(s0 + y))
    local d = x - xc
    px, py = px + nx * d, py + ny * d
    if mirror then px = 2 * cx - px end
    return px, py
  end
end
function Oval:at(s, d)                     -- the point at arclength s, d inward of the curve
  local x, y, nx, ny = self:point(self:theta(s))
  return x + nx * (d or 0), y + ny * (d or 0), nx, ny
end

-- ---------------------------------------------------------------- frames
-- a page for one plant: its margin column [0.3, cr], its text (where nothing grows) from cr + 0.3
-- to the frame's right edge, no footer band, no header, no spill
local function subpage(g, w, h, cr, k, dens)
  return {
    pw = w, ph = h, colright = cr, textleft = cr + 0.3, textright = w, ytop = h - 0.3, ybot = 0.3,
    footy = 0.85, headrule = h + 5, spill = 0, spilly = 0,
    seed = k == 1 and g.seed or g.seed * 31 + k * 7907,
    density = (g.density or 1) * (dens or 1), age = g.age, visitors = g.visitors, anim = g.anim,
    nofoot = true,
  }
end

-- the recordings of the plants, as one (animation): the layers of the second after the first's
local function merge(a, b)
  if not a then return b end
  local keys, seen = {}, {}
  for _, r in ipairs({ a, b }) do
    for _, k in ipairs(r.keys) do if not seen[k] then seen[k] = true keys[#keys + 1] = k end end
  end
  table.sort(keys)
  local layers, tags = {}, {}
  for _, k in ipairs(keys) do
    local L, T = {}, {}
    for _, r in ipairs({ a, b }) do
      local rl, rt = r.layers[k] or {}, r.tags[k] or {}
      for i = 1, #rl do L[#L + 1] = rl[i] T[#L] = rt[i] end
    end
    layers[k], tags[k] = L, T
  end
  return { keys = keys, layers = layers, tags = tags }
end

-- grow one plant on page `sg`, every point through fn (frame cm -> layout cm), then mirrored with
-- the page; returns grow.page's answer
local function grow_in(g, grow, sg, fn)
  local mirror = g.mirror and g.pw
  ink.set_warp(function(X, Y)
    local x, y = fn(X / CM, Y / CM)
    if mirror then x = mirror - x end
    return x * CM, y * CM
  end)
  local ok, r = pcall(grow.page, sg)
  ink.set_warp(nil)
  if not ok then error(r, 0) end
  return r
end

-- the title: the text block, or on the last page the text above the spill
local function title_box(g)
  local y0 = g.ybot
  if g.spill == 1 and g.spilly then y0 = max(g.ybot, g.spilly) end
  return { x0 = g.textleft, y0 = y0, x1 = g.textright, y1 = g.ytop }
end

-- the oval round title B (tikz-flora's M.oval): as wide as the page allows, centered on the title,
-- tall enough that the band's inner side clears its corners, and then up to 1.3 times as tall as
-- wide, into the room above and below it, less `inset` at each end
local function oval_round(g, B, inset)
  local W, H = g.pw, g.ph
  local mw = clamp(W * 0.15, 2.0, 3.4)
  local xc = 0.3 + mw * 0.4
  local d = mw + 0.3 + 0.3 - xc             -- from the curve in to where the frame's text begins
  local a = W / 2 - xc - 0.15
  local ring = mw * 0.4 + 1.1 + (inset or 0)   -- the band's outer side and the blooms over it
  local hx = max(W / 2 - B.x0, B.x1 - W / 2) + 0.3
  local hy = (B.y1 - B.y0) / 2 + 0.3
  local u = min(0.95, hx / (a - d))
  local cy = (B.y0 + B.y1) / 2
  local room = min(cy, H - cy) - ring
  local b = max(d + hy / sqrt(1 - u * u), min(a * 1.3, room))
  -- a title too wide for the page's oval: the oval stays on the paper, its band over the corners
  b = max(min(b, room), hy + 0.2)
  return M.oval(W / 2, cy, a, b), mw, xc
end

-- two plants laid along oval ov, each up one side from arclength s0 to s1
local function along(g, grow, ov, mw, xc, s0, s1, dens)
  local cr = 0.3 + mw
  local w, h = cr + 1.5, s1 - s0
  local out = {}
  for k, mirror in ipairs({ false, true }) do
    out[k] = grow_in(g, grow, subpage(g, w, h, cr, k, dens), ov:map(s0, xc, mirror))
  end
  return out
end

-- ---------------------------------------------------------------- copper pieces
-- (ink.in_accent: the document's accent, with a highlight and a shadow of its own)
local function acc(k) return ink.accent(k) end

-- a medallion: a ring of beads round a rosette
local function medallion(rng, x, y, r)
  ink.circle(x, y, r) ink.fill(acc(0.75))
  ink.circle(x, y, r) ink.stroke(acc(0), 0.9)
  ink.circle(x, y, r * 0.82) ink.stroke(acc(0.2), 0.5)
  local n = 24
  for i = 0, n - 1 do
    local a = 2 * pi * i / n
    ink.circle(x + r * 0.91 * cos(a), y + r * 0.91 * sin(a), r * 0.045) ink.fill(acc(-0.1))
  end
  local np = 8 + 2 * rng.int(0, 2)
  for i = 0, np - 1 do
    local a = 2 * pi * (i + 0.5) / np
    local c, s = cos(a), sin(a)
    local L, w = r * 0.62, r * 0.17
    ink.smooth({ { x, y }, { x + c * L * 0.5 - s * w, y + s * L * 0.5 + c * w }, { x + c * L, y + s * L }, { x + c * L * 0.5 + s * w, y + s * L * 0.5 - c * w } }, true)
    ink.fill(i % 2 == 0 and acc(0.05) or acc(0.35))
  end
  ink.circle(x, y, r * 0.13) ink.fill(acc(-0.25))
  ink.circle(x - r * 0.04, y + r * 0.04, r * 0.05) ink.fill(ink.white, 0.7)
end

-- a C-scroll: a band that curls into a volute at each end, along a spine function
local function cscroll(spine, n, w, col, edge)
  local pts = ink.sample(spine, n)
  ink.smooth(ink.ribbon(pts, function(t) return w * (0.55 + 0.45 * sin(pi * t)) end), true) ink.fill(col)
  ink.smooth(pts, false) ink.stroke(edge, 0.5, 0.8)
end
local function volute(x, y, r, turn, col, edge)
  local pts = {}
  for i = 0, 28 do
    local t = i / 28
    local a = turn * (t * 2.2 * pi)
    local rr = r * (1 - 0.8 * t)
    pts[#pts + 1] = { x + rr * cos(a), y + rr * sin(a) }
  end
  ink.smooth(ink.ribbon(pts, function(t) return r * 0.42 * (1 - 0.7 * t) end), true) ink.fill(col)
  ink.smooth(pts, false) ink.stroke(edge, 0.45, 0.8)
  local e = pts[#pts]
  ink.circle(e[1], e[2], r * 0.16) ink.fill(edge)
end

-- the scroll frame on oval ov (after tikz-flora's orn_scrollwork.lua): a double band round the oval,
-- C-scrolls along it, a cartouche (a medallion in a crest of acanthus scrolls) at its head and a
-- shell at its foot; `under` the band and the scrolls, `over` the head and the foot, after the plants
local function scroll_under(rng, ov, xc)
  local L = ov.len
  local band = {}
  for i = 0, 240 do band[#band + 1] = { ov:at(L * i / 240, 0) } end
  ink.smooth(ink.ribbon(band, function() return 0.32 end), true) ink.fill(acc(0.55))
  local inner, outer = {}, {}
  for i = 0, 240 do
    inner[#inner + 1] = { ov:at(L * i / 240, 0.16) }
    outer[#outer + 1] = { ov:at(L * i / 240, -0.16) }
  end
  ink.smooth(inner, true) ink.stroke(acc(-0.1), 1.1)
  ink.smooth(outer, true) ink.stroke(acc(-0.1), 1.1)
  local mid = {}
  for i = 0, 240 do mid[#mid + 1] = { ov:at(L * i / 240, 0) } end
  ink.smooth(mid, true) ink.stroke(acc(0.85), 0.6)
  -- C-scrolls out from the band, in pairs, at the quarters and eighths, kept clear of head and foot
  for _, f in ipairs({ 0.14, 0.25, 0.36, 0.64, 0.75, 0.86 }) do
    local s = L * f
    for _, side in ipairs({ -1, 1 }) do
      local s1 = s + side * 0.9
      local spine = function(t)
        local x, y = ov:at(lerp(s, s1, t), -0.16 - 0.55 * sin(pi * t))
        return x, y
      end
      cscroll(spine, 14, 0.2, acc(0.3), acc(-0.2))
      local ex, ey, nx, ny = ov:at(s1, -0.16)
      volute(ex - nx * 0.18, ey - ny * 0.18, 0.2, side, acc(0.3), acc(-0.2))
    end
  end
end

local function acanthus(x, y, ang, L, side)
  -- a curling acanthus leaf: lobes along a spine that rolls over at its tip
  local c, s = cos(ang), sin(ang)
  local spine = function(t)
    local a = side * t * t * 2.1
    local lx, ly = L * 0.35 * (1 - cos(a)) * side, L * t
    return x + lx * c - ly * s, y + lx * s + ly * c
  end
  local out = ink.blade(spine, 24, function(v) return L * 0.2 * sin(pi * v ^ 0.8) * (1 + 0.35 * sin(v * 5 * pi)) end,
    function(v) return L * 0.12 * sin(pi * v ^ 0.8) end)
  ink.smooth(out, true) ink.fill(acc(0.25))
  ink.smooth(ink.sample(spine, 12, 0.05, 0.9), false) ink.stroke(acc(-0.2), 0.5)
end

local function scroll_over(rng, ov)
  -- the cartouche at the head
  local hx, hy = ov.cx, ov.cy + ov.b
  for _, side in ipairs({ -1, 1 }) do
    acanthus(hx + side * 0.35, hy - 0.1, side * (pi / 2 - 0.25), 1.5, -side)
    acanthus(hx + side * 0.2, hy + 0.35, side * 0.45, 0.9, side)
  end
  medallion(rng, hx, hy + 0.15, 0.75)
  -- the shell at the foot, a fan of ribs, with a heart hanging below
  local fx, fy = ov.cx, ov.cy - ov.b
  local nr = 11
  for i = 0, nr - 1 do
    local a = pi * (0.12 + 0.76 * i / (nr - 1))
    local c, s = cos(a), sin(a)
    ink.smooth({ { fx, fy - 0.25 }, { fx + c * 0.45 - s * 0.09, fy - 0.25 + s * 0.45 + c * 0.09 }, { fx + c * 0.95, fy - 0.25 + s * 0.95 }, { fx + c * 0.45 + s * 0.09, fy - 0.25 + s * 0.45 - c * 0.09 } }, true)
    ink.fill(i % 2 == 0 and acc(0.2) or acc(0.45))
  end
  ink.circle(fx, fy - 0.25, 0.14) ink.fill(acc(-0.2))
  local hy2 = fy - 0.75
  ink.smooth({ { fx, hy2 - 0.32 }, { fx + 0.3, hy2 + 0.02 }, { fx + 0.17, hy2 + 0.2 }, { fx, hy2 + 0.08 }, { fx - 0.17, hy2 + 0.2 }, { fx - 0.3, hy2 + 0.02 } }, true)
  ink.fill(acc(0.1))
  ink.moveto(fx, fy - 0.38) ink.lineto(fx, hy2 + 0.08) ink.stroke(acc(-0.2), 0.6)
end

-- ---------------------------------------------------------------- ribbons (orn_ribbon.lua)
-- a ribbon across a line of the title, its ends folded back and cut in a swallowtail
local function ribbon(x0, x1, y, h, wave)
  local function edge(yo, s)
    local pts = {}
    for i = 0, 16 do
      local t = i / 16
      pts[#pts + 1] = { lerp(x0, x1, t), y + yo + wave * sin(pi * t * 2) * 0.5 }
    end
    return pts
  end
  local top, bot = edge(h / 2), edge(-h / 2)
  for _, side in ipairs({ -1, 1 }) do
    local x = side < 0 and x0 or x1
    local yy = y + wave * 0.0
    local tail = { { x, yy + h * 0.38 }, { x + side * h * 1.6, yy + h * 0.2 }, { x + side * h * 1.1, yy - h * 0.25 },
      { x + side * h * 1.7, yy - h * 0.7 }, { x, yy - h * 0.6 } }
    ink.poly(tail, true) ink.fill(acc(0.35))
    ink.poly(tail, true) ink.stroke(acc(-0.2), 0.5)
    ink.poly({ { x, yy - h * 0.6 }, { x + side * h * 0.3, yy - h * 0.62 }, { x, yy - h * 0.5 } }, true) ink.fill(acc(-0.25))
  end
  local shape = {}
  for i = 1, #top do shape[#shape + 1] = top[i] end
  for i = #bot, 1, -1 do shape[#shape + 1] = bot[i] end
  ink.smooth(shape, true) ink.fill(acc(0.82))
  ink.smooth(top, false) ink.stroke(acc(-0.15), 0.6)
  ink.smooth(bot, false) ink.stroke(acc(-0.15), 0.6)
  ink.smooth(edge(h / 2 - 0.07), false) ink.stroke(acc(0.3), 0.35)
  ink.smooth(edge(-h / 2 + 0.07), false) ink.stroke(acc(0.3), 0.35)
end

-- a bow: two loops and two tails from a knot
local function bow(x, y, s)
  for _, side in ipairs({ -1, 1 }) do
    local loop = { { x, y }, { x + side * s * 0.5, y + s * 0.42 }, { x + side * s * 0.95, y + s * 0.3 }, { x + side * s * 0.85, y - s * 0.05 }, { x + side * s * 0.4, y - s * 0.02 } }
    ink.smooth(loop, true) ink.fill(acc(0.45))
    ink.smooth(loop, true) ink.stroke(acc(-0.2), 0.55)
    local tail = { { x - side * 0.04, y - 0.05 }, { x + side * s * 0.25, y - s * 0.5 }, { x + side * s * 0.45, y - s * 1.05 },
      { x + side * s * 0.3, y - s * 0.95 }, { x + side * s * 0.22, y - s * 1.12 }, { x + side * s * 0.08, y - s * 0.55 }, { x + side * 0.04, y - 0.08 } }
    ink.smooth(tail, true) ink.fill(acc(0.3))
    ink.smooth(tail, true) ink.stroke(acc(-0.2), 0.5)
  end
  ink.circle(x, y, s * 0.13) ink.fill(acc(0.1))
  ink.circle(x, y, s * 0.13) ink.stroke(acc(-0.25), 0.55)
end

-- ---------------------------------------------------------------- the layouts
local L = {}

function L.wreath(g, grow, B, rng)
  local ov, mw, xc = oval_round(g, B)
  return along(g, grow, ov, mw, xc, -0.9, ov.len / 2 - 0.55, 0.9)
end

function L.scrollwork(g, grow, B, rng)
  local ov, mw, xc = oval_round(g, B, 1.2)
  ink.layer(1) scroll_under(rng.fork(), ov, xc)
  local r = along(g, grow, ov, mw, xc, 1.1, ov.len / 2 - 1.5, 0.55)
  ink.layer(7) scroll_over(rng.fork(), ov)
  return r
end

-- flank: each plant in the side margin the title leaves, rooted along the foot; the frame is the
-- left half of the page (the right plant's mirrored), its text block the title's half
function L.flank(g, grow, B, rng)
  local W = g.pw
  local half = clamp(max(W / 2 - B.x0, B.x1 - W / 2) + 0.4, W / 2 - 0.6 - W * 0.34, W / 2 - 0.6 - 1.6)
  local cr = W / 2 - half - 0.3
  local out = {}
  for k, mirror in ipairs({ false, true }) do
    local sg = subpage(g, W / 2, g.ph, cr, k, 1)
    sg.nofoot, sg.footy = nil, max(1.2, B.y0 - 0.2)  -- the foot band runs in under the title to the middle
    sg.textleft, sg.textright = cr + 0.3, W / 2 + 0.6
    out[k] = grow_in(g, grow, sg, function(x, y) return mirror and W - x or x, y end)
  end
  -- the medallion under the middle, where the roots meet
  ink.layer(7)
  local r = clamp(B.y0 * 0.3, 0.45, 0.95)
  medallion(rng.fork(), W / 2, max(r + 0.35, min(B.y0 - r - 0.4, 0.4 + r * 1.6)), r)
  return out
end

-- bouquet: the two halves of one bouquet, each a plant whose outer edge is its center line; the
-- frames are turned so that a plant's margin column is the bouquet's half, its stems rise from the
-- center line, and its outline (a quarter of its width at the tie, full from halfway, rounded at
-- the top) is the column's edge
function L.bouquet(g, grow, B, rng)
  local W, H = g.pw, g.ph
  local cx = W / 2
  local mw = clamp((B.x1 - B.x0) * 0.6, 2.8, W * 0.34)
  local base = max(0.6, B.y0 - 6)
  local top = min(H - 0.4, B.y1 + 4.5)
  local out = {}
  for k, side in ipairs({ -1, 1 }) do
    local h = (top - base) * (k == 1 and 1 or 0.86)
    -- the frame: x from the center line outward (its column), y up from the tie; the plant's
    -- column [0.3, mw] widens with y along the bouquet's outline
    local function shape(y)
      local u = y / h
      return 0.25 + 0.75 * smoothstep(0, 0.55, u) - 0.2 * smoothstep(0.82, 1, u)
    end
    local sg = subpage(g, mw + 2, h, mw, k, 0.8)
    out[k] = grow_in(g, grow, sg, function(x, y)
      local f = shape(clamp(y, 0, h))
      return cx + side * (0.05 + (x - 0.3) * f), base + y
    end)
  end
  -- the ribbons over the bouquet, one across each line of the title (ruled by o.lines, or the
  -- title split into lines of 1.4 cm), and the bow at the tie
  ink.layer(7)
  local lines = g.title_lines
  if not lines then
    lines = {}
    local n = max(1, floor((B.y1 - B.y0) / 1.4 + 0.5))
    for i = 1, n do lines[i] = { B.x0 + 0.4, B.y1 - (i - 0.5) * (B.y1 - B.y0) / n, B.x1 - 0.4, min(1.0, (B.y1 - B.y0) / n * 0.62) } end
  end
  for i, l in ipairs(lines) do ribbon(l[1], l[3], l[2], l[4], (i % 2 == 0 and 1 or -1) * 0.12) end
  local s = clamp(mw * 0.4, 0.9, 1.6)
  bow(cx, base + max((top - base) * 0.11, s), s)
  return out
end

-- ---------------------------------------------------------------- the composition
-- recordings in order, each in layers of its own (a plant's safety clip opens in its layer 0 and
-- closes in its layer 99, so two plants must not share layers): the first's layers, then the next's
local function chain(recs)
  local keys, layers, tags = {}, {}, {}
  for i, r in ipairs(recs) do
    for _, k in ipairs(r.keys) do
      local K = i * 1000 + k
      keys[#keys + 1] = K
      layers[K], tags[K] = r.layers[k], r.tags[k] or {}
    end
  end
  return { keys = keys, layers = layers, tags = tags }
end

function M.page(g, grow, layout)
  layout = layout or "wreath"
  local fn = assert(L[layout], "florilegium: no title layout '" .. tostring(layout) .. "'")
  local rng = ink.rng(g.seed * 7919 + 61)
  local B = title_box(g)
  local anim = g.anim
  local mine = ink.page_transform(g.mirror and g.pw)
  ink.set_transform(mine)
  ink.record(true)
  -- everything is taken as a recording, the plants too, and written once at the end: what was
  -- painted before a plant, the plant, what was painted after it
  local recs, total = {}, 0.5
  local flush = ink.flush
  local function take()
    local r = ink.take_recording()
    if #r.keys > 0 then recs[#recs + 1] = r end
  end
  local proxy = setmetatable({ page = function(sg)
    take()
    ink.flush = function() take() return 0 end   -- a plant that is not animated flushes: keep it
    local ok, r = pcall(grow.page, sg)
    ink.flush = flush
    if not ok then error(r, 0) end
    if r.rec then recs[#recs + 1] = r.rec total = max(total, r.total or 0) end
    ink.set_transform(mine)
    ink.record(true)
    return r
  end }, { __index = grow })
  local ok, err = pcall(fn, g, proxy, B, rng)
  ink.flush = flush
  if not ok then ink.take_recording() error(err, 0) end
  take()
  local rec = chain(recs)
  if anim then return { rec = rec, total = total } end
  ink.emit(rec, function() return true end)
  return {}
end

return M
