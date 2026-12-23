#!/bin/bash
# ds-run.sh <run tag> <save folder> <seq file> [keep]: one run: import the save into the headless profile, boot
# (the save folder is the one holding PARAM.SFO, saves/apollo/BLES00932DEMONSS005, not its parent: gs-game
# refuses the parent, which cost run ccds1 a start on 2026-12-22)
# (ds-start.sh), follow the sequence, read the leads from every snapshot into its leads.txt, stop
# the game. Without "keep" a snapshot's memory is deleted once its leads are read (each is ~700 MB).
set -eu
D=~/.cache/gameslate-dev/ds; N=~/.local/share/gameslate/node/bin/node; tag=$1; save=$2
cd $D
# never beside another game: the player's, or another agent's run
games=$(~/.local/bin/gs-game running)
[ "$games" = "player: none | agent: none" ] || { echo "a game is running: not started ($games)"; exit 3; }
~/.local/bin/gs-game save-import "$save" < /dev/null
./ds-start.sh < /dev/null
rc=0; ./ds-seq.sh "$tag" "$3" || rc=$?
~/.local/bin/gs-game stop "Demon" < /dev/null
for s in snaps/$tag-*; do
  [ -d $s ] || continue   # no snapshot in this run
  [ -f $s/times.txt ] && continue   # a bracket (ds-bracket.sh): its two reads are the evidence, kept
  $N ds-read.mjs $s "[[[0x019AD72C]-0x8000]]+0x3AD0:u32x1" "[[0x01b4f21c]+8]+0x0c:s32x10" "[[0x01b4f21c]+8]+0x38:s32x16" "[[0x01b4f21c]+8]+0x78:s32x1" "[[0x01b4f21c]+8]+0x1a8:u32x18" "[[0x01b4f21c]+8]+0x1fc:u32x3" "[[[0x01b4f21c]+8]+0x204]:u32x512" > $s/leads.txt 2>&1
  [ "${4:-}" = keep ] || rm -f $s/*.bin
done
[ $rc = 0 ] || { echo "the sequence failed ($rc): a partial run, not evidence"; exit $rc; }
