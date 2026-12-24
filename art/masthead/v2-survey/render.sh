# render.sh <site dir> : both layers at once, then the served files.
# It stops unless both renders finished, so a failed one can never be composed
# with a layer left over from an earlier run.
set -euo pipefail
site=$(cd "$1" && pwd)
cd "$(dirname "$0")"
rm -f shade.png lines.png
layer() {
  timeout 300 blender -b --factory-startup --python-exit-code 1 -P scene.py -- "$@" > "${1#pass=}.log" 2>&1
}
layer pass=shade spp=24 w=1862 h=438 thr=5 & shade=$!
layer pass=lines spp=48 thr=9 & lines=$!
failed=0
wait "$shade" || failed=1
wait "$lines" || failed=1
if [ "$failed" = 1 ] || [ ! -s shade.png ] || [ ! -s lines.png ]; then
  echo "render failed, nothing composed: see shade.log and lines.log in $PWD" >&2
  exit 1
fi
python3 compose.py "$site"
