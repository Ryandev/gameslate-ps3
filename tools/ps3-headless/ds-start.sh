#!/bin/bash
# ds-start.sh: Demon's Souls headless, as `gs-game headless` starts it, with ds-probe.mjs between
# gamescope and the game so it may read RPCS3's memory. Records the pid and display gs-game reads,
# so `gs-game shot/press/recipe/stop "Demon"` work on it.
set -euo pipefail
APP=$(~/.local/bin/gs-game list | grep -F "Demon's Souls" | cut -f1)
[ -n "$APP" ] || { echo "no Demon's Souls shortcut"; exit 1; }
D=~/.cache/gameslate-dev/ds
H=~/.cache/gameslate/headless
N=~/.local/share/gameslate/node/bin/node
[ -p $D/probe.fifo ] || mkfifo $D/probe.fifo
out=$($N ~/.local/bin/gs-shortcuts.mjs command $APP)
cwd=$(sed -n 1p <<<"$out"); cmd=$(sed -n 2p <<<"$out")
shim=$(~/.local/bin/gameslate drive headless profile retroarch)
before=$(ls /tmp/.X11-unix)
cd "$cwd"
PATH="${shim:+$shim:}$PATH" GAMESLATE_HEADLESS=1 XDG_RUNTIME_DIR="/run/user/$(id -u)" nohup gamescope --backend headless -W 1280 -H 720 -- $N $D/ds-probe.mjs $D/probe.fifo bash -c "$cmd" > $H/$APP.log 2>&1 < /dev/null &
echo $! > $H/$APP.pid
for _ in $(seq 1 40); do
  display=$(comm -13 <(printf '%s\n' "$before" | sort) <(ls /tmp/.X11-unix | sort) | sed -n 's/^X/:/p' | head -n1)
  [ -n "$display" ] && break; sleep 0.5
done
[ -n "$display" ] || { echo "no display appeared in 20 s"; exit 1; }
echo "$display" > $H/$APP.display
echo "started: gamescope $(cat $H/$APP.pid) display $display"
