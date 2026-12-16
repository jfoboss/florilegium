-- story.lua -- reads the chapters of the story (../главы/*.md) into LaTeX, for the pages in
-- this folder: \storychapter{file} (the heading and the whole chapter), \storytext{file}{a}{b}
-- (paragraphs a..b, negative from the end), \storytitle{file}. The Markdown is the book's own:
-- one paragraph per line, *italics*, "> " for the epigraph, "## " for a subheading.
local story = {}

local here = (kpse.find_file("story.lua", "lua") or "story.lua"):gsub("[^/]*$", "")
local dir = here .. "../главы/"

local function esc(s)
  s = s:gsub("[\\{}$&#^_%%~]", function(c) return "\\char" .. string.byte(c) .. " " end)
  s = s:gsub("%*([^*]+)%*", "\\emph{%1}")
  s = s:gsub(" — ", "~— ")          -- a dash never starts a line
  s = s:gsub("^— ", "—\\nobreak\\ ")
  return s
end

local cache = {}
local function read(file)
  if cache[file] then return cache[file] end
  local f = assert(io.open(dir .. file, "r"), "story.lua: no chapter " .. dir .. file)
  local c = { paras = {} }
  local quote
  for line in f:lines() do
    line = line:gsub("%s+$", "")
    if line:match("^# ") then c.title = line:sub(3)
    elseif line:match("^> ") then
      quote = (quote and quote .. "\\\\ " or "") .. esc(line:sub(3))
    else
      if quote then c.paras[#c.paras + 1] = "\\storyquote{" .. quote .. "}"; quote = nil end
      if line:match("^## ") then c.paras[#c.paras + 1] = "\\storysub{" .. esc(line:sub(4)) .. "}"
      elseif line:match("^%-%-%-") then c.paras[#c.paras + 1] = "\\storybreak"
      elseif line ~= "" then c.paras[#c.paras + 1] = esc(line) end
    end
  end
  f:close()
  cache[file] = c
  return c
end

local function title(c)
  -- "Глава 1. Утро на чердаке": the number over the name
  local head, name = c.title:match("^(.-)%. (.*)$")
  return head or c.title, name or ""
end

function story.title(file)
  local head, name = title(read(file))
  tex.print("\\storyhead{" .. esc(head) .. "}{" .. esc(name) .. "}")
end

function story.name(file)
  local head, name = title(read(file))
  tex.print(esc(name ~= "" and name or head))
end

function story.text(file, a, b)
  local p = read(file).paras
  a = a < 0 and #p + 1 + a or a
  b = b < 0 and #p + 1 + b or b
  for i = math.max(1, a), math.min(#p, b) do
    tex.print(p[i])
    tex.print("")
  end
end

return story
