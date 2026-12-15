#!/bin/bash
# Copy tools/ps3-headless/ to ~/.cache/gameslate-dev/ds/ on the PC; snap needs ds-start.sh to have started the game.
# ds-seq.sh <run tag> <seq file>: a planned sequence, followed blind: "press <steps>", "snap <name>", "wait <s>".
# Snapshots go to snaps/<tag>-<name> (screen.png before the memory, screen-after.png after it);
# "bracket <name> <guest hex> <bytes>" reads one range either side of a screenshot instead (ds-bracket.sh).
set -eu
D=~/.cache/gameslate-dev/ds; tag=$1; t0=$(date +%s.%N)
while IFS= read -r -u 3 line; do
  line=${line%%#*}; [ -z "${line// }" ] && continue
  op=${line%% *}; arg=${line#* }; arg=${arg%"${arg##*[![:space:]]}"}
  printf '+%5.1fs %s\n' "$(echo "$(date +%s.%N) - $t0" | bc)" "$line"
  case "$op" in
    press) ~/.local/bin/gs-game press "Demon" "$arg" >/dev/null < /dev/null ;;
    snap) $D/ds-snap.sh "$tag-$arg" < /dev/null ;;
    wait) sleep "$arg" ;;
    shot) mkdir -p $D/shots/$tag; ~/.local/bin/gs-game shot "Demon" $D/shots/$tag/$arg.png > /dev/null < /dev/null ;;
    key) $D/ds-key.sh $arg < /dev/null ;;
    bracket) read -r name at len <<<"$arg"; $D/ds-bracket.sh "$tag-$name" "$at" "$len" < /dev/null ;;
    *) echo "unknown op: $op" >&2; exit 1 ;;
  esac
done 3< "$2"
