#!/bin/bash
# Draft pass (rule: before any full render): ALL frames at quarter resolution, 8 samples, both aspects;
# every automatic check (scene checks + brightness) and contact sheets of every frame.
# Usage: tools/blender/draft.sh   → build/hero/draft-{wide,phone}/ + sheets; prints PASS/FAIL per set.
cd /Users/crankier/Desktop/paceiq/website
B=/Applications/Blender.app/Contents/MacOS/Blender
if pgrep -fl -i blender >/dev/null; then echo "BLOCKED: another Blender is running"; exit 1; fi
for set in wide phone; do
  out=build/hero/draft-$set; rm -rf $out
  if [ $set = wide ]; then args="--size 1600x900"; else args="--size 720x1280 --aspect phone"; fi
  $B -b --factory-startup -P tools/blender/hero_scene.py -- --out $out $args --draft 1 --frames all 2>&1 | grep -E "^CHECK|Traceback|Error"
  tools/check-frames.sh $out
  # contact sheets: 30 frames per sheet
  for s in 0 1 2 3 4; do
    if [ $set = wide ]; then cw=320; ch=180; cols=6; else cw=144; ch=256; cols=10; fi
    ffmpeg -loglevel error -y -start_number $((s*30)) -i $out/f%03d.png -vf "scale=${cw}:${ch},tile=${cols}x$((30/cols)):padding=2,format=rgb24" -frames:v 1 -pix_fmt rgb24 $out/sheet$s.png
  done
  echo "SHEETS $out/sheet0-4.png"
done
