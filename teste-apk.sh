adb install Cadencia.apk
adb logcat -c
adb shell am start -W -n dev.cadencia.app/.MainActivity
tela() { adb shell uiautomator dump /sdcard/t.xml >/dev/null 2>&1; adb shell cat /sdcard/t.xml | grep -oE '(text|content-desc)="[^"]+"' | sort -u | head -40; }
foto() { adb exec-out screencap -p > f.png; convert f.png -resize 270x -quality 45 f.jpg && echo "FOTO$1:$(base64 -w0 f.jpg)"; }
sleep 20; echo "== TELA"; tela; foto 1
adb shell cat /sdcard/t.xml | tr '>' '\n' | grep -E 'clickable="true"' | grep -oE '(text|content-desc|class|bounds)="[^"]*"' | paste -sd' ' | fold -w 900
echo "== REABRIR"; adb shell am force-stop dev.cadencia.app; adb shell am start -W -n dev.cadencia.app/.MainActivity; sleep 8; tela
echo "== ERROS"; adb logcat -d | grep -iE 'cadencia|chromium.*(error|console)|AndroidRuntime' | tail -30
adb shell pidof dev.cadencia.app && echo VIVO
