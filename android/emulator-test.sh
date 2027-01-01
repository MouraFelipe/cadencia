#!/bin/bash
set -eu
cd "$(dirname "$0")/.."
APK="${1:-android/app/build/outputs/apk/debug/app-debug.apk}"
if [ ! -f "$APK" ]; then
  echo "APK de debug não encontrado: $APK" >&2
  exit 1
fi
adb wait-for-device
adb root || true
adb wait-for-device
adb shell 'while [ "$(getprop sys.boot_completed)" != 1 ]; do sleep 1; done'
adb install -r -d "$APK"
adb shell pm clear dev.cadencia.app
adb shell input keyevent 82 || true
adb shell wm dismiss-keyguard || true
adb shell 'rm -f /sdcard/Download/cadencia*.json /sdcard/Documents/cadencia*.json /storage/emulated/0/Download/cadencia*.json' || true
adb logcat -c
adb shell am start -W -n dev.cadencia.app/.MainActivity
node android/emulator-drive.mjs
