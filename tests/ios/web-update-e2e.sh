#!/usr/bin/env bash
# The phone's own update of its web app in the simulator (D833; CI's `ios` job, after the smoke test – a Debug build):
#   1. a package signed with a test key is downloaded, tried at the next launch and kept once its start reaches a phase;
#   2. a package that never starts, killed on its trial launch – the next launch goes back to the last good one, whose start makes the
#      version bad (T4514; the web app's check says so and nothing is downloaded again);
#   3. a package that never starts, left running – no first screen in time on the screen (T4515): the page goes back to the last good one
#      in the same launch.
# The Debug build reads the test key and the source (file:// – the simulator reads the Mac's files) from the launch's environment; a
# release build never does. bash tests/ios/web-update-e2e.sh <simulator udid> <path of App.app>
set -euo pipefail
device="$1"
app="$2"
here=$(cd "$(dirname "$0")" && pwd)
root=$(cd "$here/../.." && pwd)
cd "$root"
# The physical path (no `//`, /var = /private/var): the package's file:// address (Node) must start with the source's folder (bash).
work=$(cd "$(mktemp -d)" && pwd -P)
src="$work/source"
logs="${RD_WEB_E2E_LOGS:-$work/logs}"
mkdir -p "$src" "$logs"
public="$root/ios/App/App/public"
bundle=app.regulatedday.ios

node tests/ios/web-update-package.mjs keys "$work"
pub=$(cat "$work/public.txt")
package() { node tests/ios/web-update-package.mjs package "$public" "$1" "$src" "$work/private.txt" ${2:-}; }

launcher=''
launch() {
  local log="$logs/$1.log"
  SIMCTL_CHILD_RD_WEB_TEST_KEY="$pub" SIMCTL_CHILD_RD_WEB_TEST_SOURCE="file://$src/phone-web.json" SIMCTL_CHILD_RD_WEB_TEST_WATCHDOG="${2:-15}" \
    xcrun simctl launch --console-pty --terminate-running-process "$device" "$bundle" > "$log" 2>&1 &
  launcher=$!
  echo "launch $1"
}
stop() {
  xcrun simctl terminate "$device" "$bundle" > /dev/null 2>&1 || true
  # The launch's console ends with the app: waited for (at most 10 s), never a fixed time.
  local i
  for i in $(seq 1 50); do
    kill -0 "$launcher" 2> /dev/null || break
    sleep 0.2
  done
  kill "$launcher" 2> /dev/null || true
  wait "$launcher" 2> /dev/null || true
}
saw() { grep -q -- "$2" "$logs/$1.log"; }
wait_for() {
  local i
  for i in $(seq 1 "${3:-120}"); do
    if saw "$1" "$2"; then return 0; fi
    sleep 1
  done
  echo "::error::Aktualizacja telefonu w symulatorze: brak „$2” w uruchomieniu $1."
  tail -n 80 "$logs/$1.log"
  stop
  exit 1
}

# A clean container: no state nor downloads of the smoke test.
xcrun simctl uninstall "$device" "$bundle" > /dev/null 2>&1 || true
xcrun simctl install "$device" "$app"

# 1. The good package: downloaded by the built-in web app, tried, kept.
package 99.0.0
launch l1
wait_for l1 'RD_WEB_LAUNCH builtin'
wait_for l1 'RD_WEB_INSTALLED 99.0.0'
stop
package 99.0.1 --broken
launch l2
wait_for l2 'RD_WEB_LAUNCH 99.0.0'
wait_for l2 'RD_WEB_STARTED 99.0.0'
# The kept version's own check downloads the next one (it never starts).
wait_for l2 'RD_WEB_INSTALLED 99.0.1'
# Every page named itself by its index.html's version (T4524): no signal of the built-in one or of 99.0.0 taken for another's.
if saw l1 'RD_WEB_STALE_SIGNAL' || saw l2 'RD_WEB_STALE_SIGNAL'; then
  echo "::error::Sygnał startu strony nie został rozpoznany (wersja w index.html inna niż wczytana)."
  exit 1
fi
stop

# 2. Its trial launch killed before any start (`RD_WEB_LAUNCH` is printed once the launch is noted on the disk): the next launch goes back
#    – a suspect (T4514) – and the last good one's start makes the version bad.
launch l3 600
wait_for l3 'RD_WEB_LAUNCH 99.0.1'
stop
launch l4
wait_for l4 'RD_WEB_TRIAL_FAILED 99.0.1'
wait_for l4 'RD_WEB_LAUNCH 99.0.0'
wait_for l4 'RD_WEB_GAVE_UP 99.0.1'
wait_for l4 'RD_PHONE_BOOT_OK'
wait_for l4 'RD_WEB_CHECK bad 99.0.1'
if saw l4 'RD_WEB_INSTALLED'; then
  echo "::error::Wersja, która nie wystartowała, została pobrana ponownie."
  exit 1
fi
stop

# 3. A trial with no first screen in time: back in the same launch.
package 99.0.2 --broken
launch l5
wait_for l5 'RD_WEB_INSTALLED 99.0.2'
stop
launch l6
wait_for l6 'RD_WEB_LAUNCH 99.0.2'
wait_for l6 'RD_WEB_NO_BOOT 99.0.2' 60
wait_for l6 'RD_WEB_TRIAL_FAILED 99.0.2'
wait_for l6 'RD_PHONE_BOOT_OK' 90
wait_for l6 'RD_WEB_GAVE_UP 99.0.2'
stop
echo "Aktualizacja telefonu w symulatorze: pobranie, start, powrót po zabitym starcie i po braku pierwszego ekranu – w porządku."
