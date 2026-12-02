#!/usr/bin/env bash
# Native builds of the Faith Invaders store app. Results land in app/build/.
#
#   bash scripts/build.sh android      release APK (install on a phone) + AAB (upload to Google Play)
#   bash scripts/build.sh ios          Release build for the iOS Simulator (no Apple account needed)
#   bash scripts/build.sh ios-device   Release build signed for development, installed + launched on the
#                                      connected iPhone (IOS_DEVICE=<id> to pick one; xcrun devicectl list devices)
#   bash scripts/build.sh ios-archive  App Store archive
#
# iOS signing uses the team in app.json (ios.appleTeamId) or APPLE_TEAM_ID; Xcode must be signed in to it.
#   bash scripts/build.sh all          android + ios
#
# ios/ and android/ are regenerated from app.json on every build (expo prebuild --clean); never edit them.
# Android release signing: see plugins/withReleaseSigning.js (app/credentials/, gitignored).
set -euo pipefail

APP_DIR="$(cd "$(dirname "$0")/.." && pwd)"
cd "$APP_DIR"
TARGET="${1:-all}"
OUT="$APP_DIR/build"
mkdir -p "$OUT"

VERSION=$(node -p "require('./app.json').expo.version")
ANDROID_CODE=$(node -p "require('./app.json').expo.android.versionCode")
IOS_BUILD=$(node -p "require('./app.json').expo.ios.buildNumber")
BUNDLE_ID=$(node -p "require('./app.json').expo.ios.bundleIdentifier")
APPLE_TEAM_ID="${APPLE_TEAM_ID:-$(node -p "require('./app.json').expo.ios.appleTeamId || ''")}"

info() { printf '\033[34m==>\033[0m %s\n' "$*"; }
ok() { printf '  \033[32m✓\033[0m %s\n' "$*"; }
die() { printf '\033[31m✗ %s\033[0m\n' "$*" >&2; exit 1; }

# The app ships the game as a string (native/gameHtml.ts): rebuild it so the app is never behind.
build_game() {
  info "Building the game"
  (cd "$APP_DIR/.." && node scripts/build.mjs >/dev/null)
  ok "native/gameHtml.ts is current"
}

find_jdk() {
  local j
  for v in 21 17; do
    j=$(/usr/libexec/java_home -v "$v" 2>/dev/null || true)
    [ -n "$j" ] && { echo "$j"; return; }
    for base in /opt/homebrew/opt /usr/local/opt; do
      j="$base/openjdk@$v/libexec/openjdk.jdk/Contents/Home"
      [ -x "$j/bin/java" ] && { echo "$j"; return; }
    done
  done
  [ -x "/Applications/Android Studio.app/Contents/jbr/Contents/Home/bin/java" ] && { echo "/Applications/Android Studio.app/Contents/jbr/Contents/Home"; return; }
  return 1
}

build_android() {
  if [ -z "${JAVA_HOME:-}" ]; then
    JAVA_HOME=$(find_jdk) || die "no JDK 17/21 found (brew install openjdk@21)"
    export JAVA_HOME
  fi
  export ANDROID_HOME="${ANDROID_HOME:-$HOME/Library/Android/sdk}"
  [ -d "$ANDROID_HOME" ] || die "Android SDK not found at $ANDROID_HOME (set ANDROID_HOME)"
  # keep Gradle's downloads and caches inside the project
  export GRADLE_USER_HOME="${GRADLE_USER_HOME:-$APP_DIR/.gradle-home}"
  info "Android: JDK $("$JAVA_HOME/bin/java" -version 2>&1 | head -1 | cut -d'"' -f2), SDK $ANDROID_HOME"

  info "Android: generating the native project"
  npx expo prebuild --clean --platform android --no-install >/dev/null
  info "Android: Gradle release build (APK + AAB) — the first run downloads Gradle and dependencies"
  local log="$OUT/android-build.log"
  if ! (cd android && ./gradlew --no-daemon assembleRelease bundleRelease) >"$log" 2>&1; then
    tail -n 40 "$log" >&2
    die "Gradle failed — full log: $log"
  fi
  local apk="$OUT/faith-invaders-$VERSION-$ANDROID_CODE.apk"
  local aab="$OUT/faith-invaders-$VERSION-$ANDROID_CODE.aab"
  cp android/app/build/outputs/apk/release/app-release.apk "$apk"
  cp android/app/build/outputs/bundle/release/app-release.aab "$aab"
  ok "$(basename "$apk")  $(du -h "$apk" | cut -f1)"
  ok "$(basename "$aab")  $(du -h "$aab" | cut -f1)"
  if [ -f credentials/android-signing.properties ]; then
    ok "signed with the upload key (credentials/)"
  else
    printf '  \033[33m!\033[0m signed with the DEBUG key: fine for testing, Google Play needs the upload key (see README)\n'
  fi
}

ios_prebuild() {
  command -v xcodebuild >/dev/null || die "Xcode is not installed"
  command -v pod >/dev/null || die "CocoaPods is not installed (brew install cocoapods)"
  info "iOS: generating the native project and installing pods"
  npx expo prebuild --clean --platform ios >/dev/null
  WORKSPACE=$(ls -d ios/*.xcworkspace | head -n1)
  SCHEME=$(basename "$WORKSPACE" .xcworkspace)
}

build_ios() {
  ios_prebuild
  info "iOS: Release build for the Simulator ($SCHEME)"
  local log="$OUT/ios-build.log"
  if ! xcodebuild -workspace "$WORKSPACE" -scheme "$SCHEME" -configuration Release \
    -sdk iphonesimulator -destination 'generic/platform=iOS Simulator' \
    -derivedDataPath ios/build CODE_SIGNING_ALLOWED=NO build >"$log" 2>&1; then
    grep -E "error:|BUILD FAILED" "$log" | tail -n 30 >&2 || tail -n 40 "$log" >&2
    die "xcodebuild failed — full log: $log"
  fi
  local app="ios/build/Build/Products/Release-iphonesimulator/$SCHEME.app"
  local zip="$OUT/faith-invaders-$VERSION-$IOS_BUILD-simulator.zip"
  rm -f "$zip"
  (cd "$(dirname "$app")" && zip -qry "$zip" "$SCHEME.app")
  ok "$(basename "$zip")  $(du -h "$zip" | cut -f1)  (unzip, then drag the .app onto a running Simulator)"
}

# The first paired, available iPhone/iPad (or IOS_DEVICE).
pick_device() {
  if [ -n "${IOS_DEVICE:-}" ]; then echo "$IOS_DEVICE"; return; fi
  local json="$OUT/devices.json"
  xcrun devicectl list devices --json-output "$json" >/dev/null 2>&1 || return 1
  node -e "
    const d = require('$json').result.devices.filter((x) =>
      x.connectionProperties && x.connectionProperties.pairingState === 'paired' &&
      x.hardwareProperties && x.hardwareProperties.platform === 'iOS' &&
      x.deviceProperties && x.deviceProperties.developerModeStatus === 'enabled');
    if (!d.length) process.exit(1);
    console.log(d[0].identifier);"
}

build_ios_device() {
  [ -n "$APPLE_TEAM_ID" ] || die "set ios.appleTeamId in app.json or APPLE_TEAM_ID"
  local device
  device=$(pick_device) || die "no paired iPhone with Developer Mode found (connect it, trust this Mac, enable Developer Mode)"
  ios_prebuild
  info "iOS: Release build for a device, team $APPLE_TEAM_ID"
  local log="$OUT/ios-device.log"
  if ! xcodebuild -workspace "$WORKSPACE" -scheme "$SCHEME" -configuration Release \
    -destination 'generic/platform=iOS' -derivedDataPath ios/build \
    DEVELOPMENT_TEAM="$APPLE_TEAM_ID" CODE_SIGN_STYLE=Automatic -allowProvisioningUpdates build >"$log" 2>&1; then
    grep -E "error:|BUILD FAILED" "$log" | tail -n 30 >&2 || tail -n 40 "$log" >&2
    die "device build failed — full log: $log"
  fi
  local app="ios/build/Build/Products/Release-iphoneos/$SCHEME.app"
  info "iOS: installing on device $device"
  xcrun devicectl device install app --device "$device" "$app" >"$OUT/ios-install.log" 2>&1 || {
    tail -n 20 "$OUT/ios-install.log" >&2
    die "install failed — full log: $OUT/ios-install.log"
  }
  ok "installed $BUNDLE_ID"
  xcrun devicectl device process launch --device "$device" "$BUNDLE_ID" >/dev/null 2>&1 &&
    ok "launched (unlock the phone if it doesn't show)" ||
    printf '  \033[33m!\033[0m installed, but not launched: open it on the phone (first time: trust the developer in Settings → General → VPN & Device Management)\n'
}

build_ios_archive() {
  [ -n "$APPLE_TEAM_ID" ] || die "set ios.appleTeamId in app.json or APPLE_TEAM_ID"
  ios_prebuild
  info "iOS: App Store archive for team $APPLE_TEAM_ID"
  local archive="$OUT/FaithInvaders-$VERSION-$IOS_BUILD.xcarchive"
  local log="$OUT/ios-archive.log"
  rm -rf "$archive"
  if ! xcodebuild -workspace "$WORKSPACE" -scheme "$SCHEME" -configuration Release \
    -destination 'generic/platform=iOS' -archivePath "$archive" -derivedDataPath ios/build \
    DEVELOPMENT_TEAM="$APPLE_TEAM_ID" CODE_SIGN_STYLE=Automatic -allowProvisioningUpdates archive >"$log" 2>&1; then
    grep -E "error:|ARCHIVE FAILED" "$log" | tail -n 30 >&2 || tail -n 40 "$log" >&2
    die "archive failed — full log: $log"
  fi
  ok "$(basename "$archive")"
  echo "  Upload: open it in Xcode (Window → Organizer → Distribute App → App Store Connect)."
}

build_game
case "$TARGET" in
  android) build_android ;;
  ios) build_ios ;;
  ios-device) build_ios_device ;;
  ios-archive) build_ios_archive ;;
  all)
    build_android
    build_ios
    ;;
  *) die "unknown target '$TARGET' (android | ios | ios-device | ios-archive | all)" ;;
esac
info "Done — $OUT"
