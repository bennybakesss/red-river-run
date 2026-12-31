#!/bin/bash
# Rebuild the tree atlas and src/grove.js with Blender 4+ and sharp. Usage: bash tools/trees/all.sh
set -e
cd "$(dirname "$0")/../.."
B=${BLENDER:-/Applications/Blender.app/Contents/MacOS/Blender}
W=$(pwd)/work/tree-bake
mkdir -p "$W/raw" "$W/assets" "$W/src"
ln -sfn "$(pwd)/tools/trees" "$W/tools"
cd "$W"
"$B" -b --factory-startup -P tools/gen.py -- raw
"$B" -b --factory-startup -P tools/pack.py
node tools/encode.cjs
python3 tools/grove.py
echo "Review $W, then copy assets/ and src/grove.js into the project."
