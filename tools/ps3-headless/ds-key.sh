#!/bin/bash
# ds-key.sh <keysym> <seconds>: hold an X key in the headless Demon's Souls display (RPCS3's keyboard pad;
# its defaults put the left stick on W A S D), through the gs-xtools image gs-game uses
set -eu
[[ $1 =~ ^[A-Za-z0-9_]+$ && $2 =~ ^[0-9.]+$ ]] || { echo "usage: ds-key.sh <keysym> <seconds>" >&2; exit 1; }
app=$(~/.local/bin/gs-game list | grep -F "Demon's Souls" | cut -f1)
display=$(cat ~/.cache/gameslate/headless/$app.display)
podman run --rm --network none -v /tmp/.X11-unix:/tmp/.X11-unix -e "DISPLAY=$display" gs-xtools sh -c 'xdotool keydown "$1"; sleep "$2"; xdotool keyup "$1"' _ "$1" "$2" < /dev/null
