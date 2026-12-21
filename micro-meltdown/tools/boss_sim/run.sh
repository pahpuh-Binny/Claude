#!/bin/sh
# Builds the game's C natively (the -DWEB platform layer, no graphics output) around a boss bot and runs it.
# usage: tools/boss_sim/run.sh abduct|race [bot arguments]     (run from micro-meltdown/, after "make")
set -e
case "$1" in abduct) MOD=m_blorpo.c ;; race) MOD=m_granny.c ;; *) echo "usage: $0 abduct|race [args]"; exit 1 ;; esac
SIM=$1; shift
T=$(mktemp -d)
for f in $(ls src/*.c | grep -v "$MOD\|util.c") build/assets.c; do
  cc -O1 -w -DWEB -Dmain=game_main -Isrc -Ibuild -c "$f" -o "$T/$(basename "$f" .c).o"
done
cc -O1 -w -DWEB -Isrc -Ibuild -c "tools/boss_sim/sim_$SIM.c" -o "$T/sim.o"
cc -o "$T/sim" "$T"/*.o
"$T/sim" "$@"
rm -rf "$T"
