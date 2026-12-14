#!/bin/bash
# ds-daemon.sh start|stop: a scratch daemon (port 4377) with the evidence build in ds/plugins, and a watcher
# logging its states to ds/watch-<tag>.jsonl. Launch the game with GAMESLATE_SOCK=$D/gs-ds.sock and GAMESLATE_PLUGINS_DIR=$D/plugins for it to read.
D=~/.cache/gameslate-dev/ds; N=~/.local/share/gameslate/node/bin/node
case $1 in
  start)
    mkdir -p $D/home; chmod 700 $D; cd $D
    HOME=$D/home GAMESLATE_PORT=4377 GAMESLATE_SOCK=$D/gs-ds.sock GAMESLATE_PLUGINS_DIR=$D/plugins \
      nohup $N ~/.local/share/gameslate/gameslate.mjs daemon > daemon.log 2>&1 < /dev/null &
    echo $! > daemon.pid; sleep 5; grep -o "Plugins:.*" daemon.log
    nohup $N ds-watch.mjs 4377 > watch-$2.jsonl 2>&1 < /dev/null & echo $! > watch.pid ;;
  stop)
    for f in watch daemon; do [ -f $D/$f.pid ] && kill "$(cat $D/$f.pid)" 2>/dev/null; rm -f $D/$f.pid; done; echo stopped ;;
esac
