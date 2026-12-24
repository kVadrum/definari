# both layers at once, then the served files
cd "$(dirname "$0")"
timeout 100 blender -b --factory-startup -P scene.py -- pass=shade spp=24 w=1862 h=438 thr=5 > shade.log 2>&1 &
timeout 100 blender -b --factory-startup -P scene.py -- pass=lines spp=48 thr=9 > lines.log 2>&1 &
wait; grep -hE '^RENDERED|Error:' shade.log lines.log | grep -v CUEW; python3 compose.py "$1"
