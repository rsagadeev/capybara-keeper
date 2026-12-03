#!/bin/sh
# Собирает короткие GIF из кадров tests/e2e-alive.js (screenshots-review/v09/frames/*.png) → screenshots-review/v09/*.gif
set -e
D=/workspace/capybara-pet/screenshots-review/v09
for n in sleep idle purr tickle; do
  for L in ru en; do
    ls $D/frames/$L-$n-*.png >/dev/null 2>&1 || continue
    case $n in sleep) R=3.3;; idle) R=3.8;; purr) R=5;; tickle) R=9;; esac
    ffmpeg -loglevel error -y -framerate $R -pattern_type glob -i "$D/frames/$L-$n-*.png" -vf "scale=300:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=128[p];[b][p]paletteuse=dither=bayer" -loop 0 $D/$L-$n.gif
    echo "$D/$L-$n.gif"
  done
done
