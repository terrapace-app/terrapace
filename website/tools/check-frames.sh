#!/bin/bash
# Brightness check for a rendered frame folder: mean luma of every frame must be within [MIN, MAX] (0–255).
# Usage: tools/check-frames.sh build/hero/wide [min=38] [max=108]
D=$1; MIN=${2:-38}; MAX=${3:-108}
FILES=($(ls "$D"/f*.png | sort)); NAMES=$(for f in "${FILES[@]}"; do basename "$f" .png; done | tr '\n' ' ')
ffmpeg -loglevel error -framerate 1 -pattern_type glob -i "$D/f*.png" -vf "scale=160:90,signalstats,metadata=print:key=lavfi.signalstats.YAVG:file=-" -f null - 2>/dev/null \
 | awk -v min=$MIN -v max=$MAX -v names="$NAMES" 'BEGIN{split(names,nm," ")} /frame:/{split($2,a,":"); f=nm[a[2]+1]} /YAVG/{split($0,b,"="); y=b[2]+0; n++; s+=y; if(y<lo||n==1)lo=y; if(y>hi)hi=y; if(y<min||y>max){bad=bad" "f":"int(y)}} END{printf "BRIGHTNESS frames %d, mean %.0f, range %.0f-%.0f, outside [%d,%d]:%s\n", n, s/n, lo, hi, min, max, (bad==""?" none":bad)}'
