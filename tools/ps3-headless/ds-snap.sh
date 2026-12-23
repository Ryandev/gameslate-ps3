#!/bin/bash
# ds-snap.sh <name>: a full guest snapshot into ~/.cache/gameslate-dev/ds/snaps/<name>, plus a screenshot
set -u
D=~/.cache/gameslate-dev/ds
dir=$D/snaps/$1
mkdir -p $dir
~/.local/bin/gs-game shot "Demon" $dir/screen.png >/dev/null
echo "snap $dir" > $D/probe.fifo
for _ in $(seq 1 120); do [ -f $dir/done ] && break; [ -f $dir/done.err ] && { cat $dir/done.err; exit 1; }; sleep 0.5; done
[ -f $dir/done ] || { echo "$1: the probe gave no snapshot in 60 s"; exit 1; }
~/.local/bin/gs-game shot "Demon" $dir/screen-after.png >/dev/null
echo "$1: $(du -sh $dir | cut -f1)"
