#!/usr/bin/env bash
# Runs the iOS port's tests from a terminal on the Mac:
#   npm run test:ios                     every Swift test (engine, golden parity, codec, i18n, models)
#   npm run test:ios -- --filter NameCopy  only the suites/tests whose name matches
#   npm run test:ios -- --app            the tests, then a simulator build of the app itself
#
# `swift test` compiles the whole Dashtan target for macOS, SwiftUI screens included, so a broken
# screen fails here too. `--app` adds the iOS build (xcodegen + xcodebuild), which catches what only
# the iOS SDK sees. Needs Xcode or the Command Line Tools; `--app` needs Xcode and `brew install xcodegen`.
# Build caches go to /tmp, never into the repo.
set -euo pipefail

cd "$(dirname "$0")/../ios-native"

BUILD_APP=0
SWIFT_ARGS=()
for arg in "$@"; do
  if [[ "$arg" == "--app" ]]; then BUILD_APP=1; else SWIFT_ARGS+=("$arg"); fi
done

command -v swift >/dev/null || { echo "ios-test: 'swift' not found. Install Xcode or run: xcode-select --install" >&2; exit 1; }

swift test -j 2 --disable-sandbox \
  --scratch-path /tmp/dashtan-ios-build --cache-path /tmp/dashtan-ios-cache \
  --config-path /tmp/dashtan-ios-config --security-path /tmp/dashtan-ios-sec \
  ${SWIFT_ARGS[@]+"${SWIFT_ARGS[@]}"}

if [[ "$BUILD_APP" == 1 ]]; then
  command -v xcodegen >/dev/null || { echo "ios-test: --app needs xcodegen (brew install xcodegen)" >&2; exit 1; }
  command -v xcodebuild >/dev/null || { echo "ios-test: --app needs Xcode (xcodebuild)" >&2; exit 1; }
  xcodegen generate --quiet   # new Swift files are only in the project after this
  xcodebuild -project Dashtan.xcodeproj -scheme Dashtan \
    -destination 'generic/platform=iOS Simulator' -derivedDataPath /tmp/dashtan-ios-derived \
    -quiet CODE_SIGNING_ALLOWED=NO build
  echo "ios-test: simulator build succeeded"
fi
