#!/bin/bash
cd "$(dirname "$0")"
/Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup -P build.py -- ${1:-1024} > build.log 2>&1
grep -v "^$" build.log | grep -v "^Info\|^Saved" | tail -${2:-70}
