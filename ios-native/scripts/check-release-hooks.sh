#!/bin/bash
# The UI-test launch hooks (Dashtan/Core/UITestLaunchHooks.swift: a seeded vault, a short re-lock, a decoy PIN set
# at unlock) must not exist in a Release build: there, a launch argument must do nothing. Builds Release for the
# simulator and fails if the binary still carries the hooks' type or the argument
# names long enough to be stored as strings.
#
# Swift keeps a string of 15 bytes or fewer INLINE in the code, so short names (-dashtanToday, -dashtanOpenDay)
# cannot be found this way; the type name covers them, because every hook is read through UITestLaunchHooks or sits
# in the same `#if DEBUG` blocks, and a Release reference to a DEBUG-only type does not compile.
#
#   scripts/check-release-hooks.sh                 build Release, check it
#   scripts/check-release-hooks.sh --binary PATH   check an existing binary (negative control: the Debug build's
#                                                  Dashtan.debug.dylib must FAIL)
set -euo pipefail
cd "$(dirname "$0")/.."

NEEDLES=(UITestLaunchHooks -dashtanSeedDecoyPin -dashtanRelockAfterMs DASHTAN_UITEST_VAULT)

if [ "${1:-}" = "--binary" ]; then
  BIN="$2"
else
  DD="${TMPDIR:-/tmp}/dashtan-release-hooks"
  xcodebuild -project Dashtan.xcodeproj -scheme Dashtan -configuration Release \
    -destination 'generic/platform=iOS Simulator' -derivedDataPath "$DD" \
    CODE_SIGNING_ALLOWED=NO build -quiet
  BIN="$DD/Build/Products/Release-iphonesimulator/Dashtan.app/Dashtan"
fi
[ -f "$BIN" ] || { echo "no binary at $BIN"; exit 2; }

found=0
for n in "${NEEDLES[@]}"; do
  if LC_ALL=C grep -a -q -- "$n" "$BIN"; then echo "FOUND in $(basename "$BIN"): $n"; found=1; fi
done
if [ $found = 1 ]; then echo "FAIL: UI-test hooks are in this build"; exit 1; fi
echo "OK: none of ${NEEDLES[*]} in $(basename "$BIN")"
