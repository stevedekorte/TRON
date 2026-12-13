#!/bin/sh
# Extracts reference frames from the 1982 film, tone-mapped from HDR to SDR,
# 1920 px wide, named by time in the film (e.g. 01h20m45.0s.jpg), into
#   $TRON_FRAMES/<scene>/   (default ~/Movies/TRON movie/frames/<scene>/).
# The film and its frames stay outside the repository.
#
#   tools/assets/film-frames.sh SCENE SECONDS...        e.g. mcp-tower 4875 5135.5
#   TRON_FILM=/path/to/film.m4v tools/assets/film-frames.sh ...
set -e
SCENE=$1; shift
FILM=${TRON_FILM:-$(ls "$HOME/Movies/TRON movie/"*.m4v | head -1)}
OUT="${TRON_FRAMES:-$HOME/Movies/TRON movie/frames}/$SCENE"
mkdir -p "$OUT"
TONEMAP="zscale=t=linear:npl=100,format=gbrpf32le,zscale=p=bt709,tonemap=hable:desat=0,zscale=t=bt709:m=bt709:r=tv,format=yuv420p,scale=1920:-2"
for t in "$@"; do
  name=$(awk -v t="$t" 'BEGIN{h=int(t/3600);m=int((t-h*3600)/60);s=t-h*3600-m*60;printf "%02dh%02dm%04.1fs",h,m,s}')
  ffmpeg -v error -ss "$t" -i "$FILM" -frames:v 1 -vf "$TONEMAP" -q:v 2 -y "$OUT/$name.jpg" </dev/null
  echo "$OUT/$name.jpg"
done
