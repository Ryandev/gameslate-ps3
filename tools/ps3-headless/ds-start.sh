#!/bin/bash
# ds-start.sh: Demon's Souls headless, with ds-probe.mjs as the game's parent so it may read RPCS3's memory.
# Through gs-game itself, never a launcher of our own: its record is what tells the PC's check runner that this is
# an agent's run (on 2026-12-23 ours left none, and every remote check paused for it).
set -euo pipefail
D=~/.cache/gameslate-dev/ds
[ -p $D/probe.fifo ] || mkfifo $D/probe.fifo
~/.local/bin/gs-game headless "Demon's Souls" --under ~/.local/share/gameslate/node/bin/node $D/ds-probe.mjs $D/probe.fifo
