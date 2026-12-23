#!/bin/bash
# Copy tools/ps3-headless/ to ~/.cache/gameslate-dev/ds/ on the PC; snap needs ds-start.sh to have started the game.
# ds-seq.sh <run tag> <seq file>: a planned sequence, followed blind: "press <steps>", "snap <name>", "wait <s>".
# Snapshots go to snaps/<tag>-<name> (screen.png before the memory, screen-after.png after it);
# "shot <name>" is a screenshot alone, its start and end times in shots/<tag>/times.txt; "trace <spec> <hz>"
# logs guest reads to traces/<tag>.jsonl until the sequence ends (ds-probe.mjs), so a shot can be put beside them;
# "dump <name> <ms> <count> <guest hex>:<bytes>..." reads ranges again and again while the sequence goes on;
# "bracket <name> <guest hex> <bytes>" reads one range either side of a screenshot instead (ds-bracket.sh).
set -eu
D=~/.cache/gameslate-dev/ds; tag=$1; t0=$(date +%s.%N)
# the game may have ended, and the probe with it: a write with no reader would wait for ever
send() { timeout 5 bash -c 'echo "$1" > "$2"' _ "$1" $D/probe.fifo || { echo "the probe is gone: did the game crash?"; exit 1; }; }
dumps=()
while IFS= read -r -u 3 line || [ -n "$line" ]; do
  line=${line%%#*}; [ -z "${line// }" ] && continue
  op=${line%% *}; arg=${line#* }; arg=${arg%"${arg##*[![:space:]]}"}
  printf '+%5.1fs %s\n' "$(echo "$(date +%s.%N) - $t0" | bc)" "$line"
  case "$op" in
    press) ~/.local/bin/gs-game press "Demon" "$arg" >/dev/null < /dev/null ;;
    snap) $D/ds-snap.sh "$tag-$arg" < /dev/null ;;
    wait) sleep "$arg" ;;
    shot) mkdir -p $D/shots/$tag; [ ! -e $D/shots/$tag/$arg.png ] || { echo "shot $arg is there already: a tag is one run"; exit 1; }
      s0=$(date +%s.%N)
      ~/.local/bin/gs-game shot "Demon" $D/shots/$tag/$arg.png > /dev/null < /dev/null
      echo "$arg $s0 $(date +%s.%N)" >> $D/shots/$tag/times.txt ;;
    trace) read -r spec hz <<<"$arg"; mkdir -p $D/traces; out=$D/traces/$tag.jsonl
      [ ! -e $out ] || { echo "$out is there already: a tag is one run"; exit 1; }
      send "trace $out $D/$spec $hz"; sleep 0.5
      [ -s $out ] || { cat $out.err 2>/dev/null; echo "the trace didn't start"; exit 1; } ;;
    dump) read -r name rest <<<"$arg"; mkdir -p $D/snaps; out=$D/snaps/$tag-$name
      [ ! -e $out ] || { echo "$out is there already: its old reads would pass for this run's"; exit 1; }
      send "dump $out $rest"; dumps+=("$out")
      for _ in $(seq 1 500); do [ -s $out/times.txt ] && break; [ -f $out.err ] && { cat $out.err; exit 1; }; sleep 0.02; done
      [ -s $out/times.txt ] || { echo "the dump didn't start"; exit 1; } ;;
    key) $D/ds-key.sh $arg < /dev/null ;;
    bracket) read -r name at len <<<"$arg"; $D/ds-bracket.sh "$tag-$name" "$at" "$len" < /dev/null ;;
    *) echo "unknown op: $op" >&2; exit 1 ;;
  esac
done 3< "$2"
# a dump part-way when the game stops would pass for a whole one
for d in ${dumps[@]+"${dumps[@]}"}; do
  for _ in $(seq 1 300); do [ -f $d/done ] || [ -f $d/error.txt ] && break; sleep 0.2; done
  [ -f $d/done ] || { echo "$d didn't finish: $(head -1 $d/error.txt 2>/dev/null)"; exit 1; }
done
send untrace
