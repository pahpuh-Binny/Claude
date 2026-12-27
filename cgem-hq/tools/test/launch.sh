#!/usr/bin/env bash
# Installs the APK on a running emulator and checks the real app opens and works.
set -euo pipefail
PKG=io.github.pahpuhbinny.cgemhq
see() { # wait for text on screen, leaving the screen's layout in /tmp/ui.xml
  for _ in $(seq 30); do
    adb exec-out uiautomator dump /dev/tty > /tmp/ui.xml 2>/dev/null || true
    grep -q "$1" /tmp/ui.xml && { echo "ok  sees: $1"; return; }
    sleep 2
  done
  echo "MISSING: $1"; tr '>' '\n' < /tmp/ui.xml | grep -o 'text="[^"]\+"' | head -40
  adb logcat -d | grep -E 'AndroidRuntime|CONSOLE' | tail -30; exit 1
}
adb install -r "$1"
adb shell am start -W -n $PKG/.MainActivity
see 'text="Get started"'
b=$(tr '>' '\n' < /tmp/ui.xml | grep 'android.widget.EditText' | head -1 | grep -o 'bounds="[^"]*"' | grep -o '[0-9]\+' | tr '\n' ' ')
read -r x1 y1 x2 y2 <<< "$b"
adb shell input tap $(((x1 + x2) / 2)) $(((y1 + y2) / 2)); sleep 2
adb shell input text Sam; adb shell input keyevent 66
see 'Only on this phone'
see 'Next steps'
adb shell am force-stop $PKG
adb shell am start -W -n $PKG/.MainActivity
see 'Only on this phone'
echo "PASS: opens, saves a profile, and remembers it after a restart"
