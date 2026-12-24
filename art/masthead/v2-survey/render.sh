# render.sh <site dir> : both layers at once, then the served files.
# The layers are replaced only when both renders finished, so a failed one never
# costs the last good pair, nor is composed with half of it.
set -euo pipefail
unset CDPATH # or cd could go elsewhere, and print where into $site
site=$(cd "$1" && pwd)
cd "$(dirname "$0")"
rm -f new-shade.png new-lines.png
layer() {
  timeout 300 blender -b --factory-startup --python-exit-code 1 -P scene.py -- "$@" > "${1#pass=}.log" 2>&1
}
layer pass=shade out=new-shade.png spp=24 w=1862 h=438 thr=5 & shade=$!
layer pass=lines out=new-lines.png spp=48 thr=9 & lines=$!
failed=0
wait "$shade" || failed=1
wait "$lines" || failed=1
if [ "$failed" = 1 ] || [ ! -s new-shade.png ] || [ ! -s new-lines.png ]; then
  echo "render failed, nothing composed: see shade.log and lines.log in $PWD" >&2
  exit 1
fi
# -f: never a question whose "no" would leave half of the old pair. A failure stops here.
mv -f new-shade.png shade.png
mv -f new-lines.png lines.png
python3 compose.py "$site"
