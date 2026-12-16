#!/bin/sh
# README's pictures of the forest, kelp and title themes, on the text of the example story
# (examples/war-in-heaven): LuaLaTeX pages in build/story, set side by side in gallery/.
#   make story [RUN=tools/in-docker]          (~1 min; needs the CMU Serif font: fonts-cmu)
# Each page is a real page of a chapter; florilegium-svg.lua grows the same garden with the
# command next to its picture in README (the seed, --page, and --textend from the log below).
set -e
D=examples/war-in-heaven/latex
B=build/story
mkdir -p "$B"
TEX="$RUN env TEXINPUTS=$D: LUAINPUTS=$D: lualatex -interaction=nonstopmode -halt-on-error -output-directory=$B"

# page JOB SEED OPTIONS SETUP CHAPTER
page() {
  $TEX -jobname="$1" "\\def\\florilegiumseed{$2}\\def\\storyoptions{$3}\\def\\storysetup{$4}\\def\\storybody{\\storychapter{$5.md}}\\input{story-page}" \
    > "$B/$1.out" 2>&1 || { tail -20 "$B/$1.out"; exit 1; }
  echo "$1: $(grep -o 'textend: .*' "$B/$1.log")"
}

F=grown,theme=forest
page forest         5  $F                ''                                              02_glava02 &
page spring         4  $F                '\florilegiumage{0}'                            01_glava01 &
page summer         4  $F                ''                                              00_prolog &
page autumn         4  $F                '\florilegiumage{1}'                            03_glava03 &
wait
page density-05     9  $F,density=0.5    ''                                              06_glava06 &
page density-02     9  $F,density=0.2    ''                                              99_posleslovie &
page sepia          9  $F                '\florilegiumage{1}\definecolor{ink}{HTML}{5B2A1F}' 03_glava03 &
page green          11 $F                '\definecolor{ink}{HTML}{2F6B4F}'               04_glava04 &
wait
page kelp           3  grown,theme=kelp  ''                                              05_glava05 &
page kelp-last      3  grown,theme=kelp,novisitors ''                                    05_glava05 &
$TEX -jobname=titles story-titles > "$B/titles.out" 2>&1 || { tail -20 "$B/titles.out"; exit 1; } &
wait

# sheet NAME WIDTH DPI file/page/caption,...
sheet() {
  $TEX -jobname="sheet-$1" "\\def\\sheetwidth{$2}\\def\\sheetpages{$4}\\input{story-sheet}" \
    > "$B/sheet-$1.out" 2>&1 || { tail -20 "$B/sheet-$1.out"; exit 1; }
  $RUN pdftoppm -png -r "$3" -singlefile "$B/sheet-$1.pdf" "gallery/$1"
}
sheet forest         80mm 220 "forest/1/,forest/4/"
sheet forest-seasons 70mm 170 "spring/1/spring,summer/1/summer,autumn/1/autumn"
sheet forest-dials   60mm 150 "density-05/1/density 0.5,density-02/1/density 0.2,sepia/2/sepia{,} autumn,green/4/green{,} last page"
sheet kelp           80mm 220 "kelp/1/,kelp-last/4/"
sheet titles         60mm 150 "titles/1/,titles/2/,titles/3/,titles/4/"
