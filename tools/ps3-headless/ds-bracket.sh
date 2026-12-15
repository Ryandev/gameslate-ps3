#!/bin/bash
# ds-bracket.sh <name> <guest hex> <bytes>: one guest range read just before and just after a screenshot
# (snaps/<name>/before.bin, screen.png, after.bin, times.txt), for a value that moves faster than a full
# snapshot (ds-snap.sh) takes: where before and after agree, the screen showed that value.
set -eu
D=~/.cache/gameslate-dev/ds; dir=$D/snaps/$1
mkdir $dir   # a reused name fails: its old reads would pass for this run's
peek() {
  echo "peek $dir/$1.bin $2 $3" > $D/probe.fifo
  for _ in $(seq 1 100); do [ -f $dir/$1.bin ] && return 0; [ -f $dir/$1.bin.err ] && { cat $dir/$1.bin.err; exit 1; }; sleep 0.02; done
  echo "$1: the probe gave no read in 2 s"; exit 1
}
t0=$(date +%s.%N); peek before "$2" "$3"
t1=$(date +%s.%N); ~/.local/bin/gs-game shot "Demon" $dir/screen.png > /dev/null || { echo "$1: no screenshot"; exit 1; }
t2=$(date +%s.%N); peek after "$2" "$3"
t3=$(date +%s.%N)
echo "before $t0 shot $t1 to $t2 after $t3" > $dir/times.txt
echo "$1: shot in $(echo "$t2 - $t1" | bc) s, the reads $(echo "$t3 - $t0" | bc) s apart"
