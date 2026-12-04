#!/usr/bin/env bash
# The Swift tests of the phone's own update (D833): ios/App/App/RdWebState.swift and RdWebBundles.swift built with
# tests/ios/RdWebTests/main.swift and run against the fixtures the scripts of CI make (tests/ios/make-fixtures.mjs). macOS only
# (CryptoKit) – CI's `ios` job; the Windows computer has no Swift.
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
root=$(cd "$here/../.." && pwd)
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
node "$here/make-fixtures.mjs" "$work/fixtures"
xcrun swiftc -O -target "$(uname -m)-apple-macos13" -o "$work/rdweb-tests" \
  "$root/ios/App/App/RdWebState.swift" "$root/ios/App/App/RdWebBundles.swift" "$here/RdWebTests/main.swift"
"$work/rdweb-tests" "$work/fixtures"
