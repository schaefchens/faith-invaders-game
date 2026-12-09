# Faith Invaders — store app

The game as a standalone app for the **App Store** and **Google Play**: an Expo / React Native shell
around the `faith-invaders` component from the parent folder, full screen, nothing else.

- Language follows the device (German → Deutsch, everything else → English).
- Progress is saved on the device (AsyncStorage). No network, no accounts, no tracking.
- Vibration through `expo-haptics`; the splash screen stays until the game is ready.
- Portrait only (also on iPad); leaving the app pauses the game.

| | |
|---|---|
| Name | Faith Invaders |
| iOS bundle ID / Android package | `de.schaefchens.games.faithinvaders` (permanent once uploaded) |
| Version | `app.json` → `version`, plus `ios.buildNumber` / `android.versionCode` (raise for every upload) |
| Icons | `assets/` — regenerate with `npm run app:icons` in the parent folder |

## Building

```sh
cd app
npm install
npm run build:android      # → build/faith-invaders-<version>-<code>.apk and .aab
npm run build:ios          # → build/faith-invaders-<version>-<build>-simulator.zip
npm run build:ios-device   # signed development build, installed + launched on the connected iPhone
npm run build:ios-archive  # → build/FaithInvaders-<version>-<build>.xcarchive (App Store)
```

`scripts/build.sh` rebuilds the game first (so the app ships the current version), regenerates
`ios/` and `android/` from `app.json` (`expo prebuild --clean`: never edit those folders, they are not
committed) and copies the results to `build/`. Logs: `build/android-build.log`, `build/ios-build.log`.

Needs: Node, Xcode + CocoaPods (iOS), a JDK 17 or 21 and the Android SDK (Android). The script finds
Homebrew's `openjdk@21` and `~/Library/Android/sdk` on its own (or set `JAVA_HOME` / `ANDROID_HOME`).
Gradle's downloads stay in `app/.gradle-home/`, Xcode's in `app/ios/build/`.

During development, `npx expo start` plus a dev build (`npx expo run:ios` / `run:android`) gives live
reload; the game itself is developed in the browser (`npm run dev` in the parent folder).

## Signing

**Android.** Release builds are signed with the debug key until an upload key exists. That's fine
to install the APK on a phone, but Google Play needs your **upload key**:

```sh
mkdir -p credentials
keytool -genkeypair -v -storetype PKCS12 -keystore credentials/upload-keystore.jks \
  -alias upload -keyalg RSA -keysize 2048 -validity 10000
```

then create `credentials/android-signing.properties`:

```properties
storeFile=upload-keystore.jks
storePassword=…
keyAlias=upload
keyPassword=…
```

`credentials/` is gitignored. **Back up the keystore and passwords** (password manager): with Play App
Signing, Google holds the real app signing key, and a lost upload key can be reset through Play support,
but it takes time. Upload the `.aab` in the Play Console.

This project's upload key exists (alias `upload`, RSA 4096, valid until 2054; certificate SHA-256
`50:DE:28:D2:0A:F6:36:BA:B7:2F:6A:B4:78:4B:62:68:59:20:2D:50:51:DB:8C:AF:8F:1C:F5:9D:A7:F3:0A:AD`).
A copy lives in the gitignored `.env` in the parent folder (`PLAY_UPLOAD_*`: alias, password and the
keystore as base64). To restore `credentials/` on another machine:

```sh
env_get() { grep "^$1=" ../.env | cut -d= -f2-; }   # reads single keys; never source .env
mkdir -p credentials && chmod 700 credentials
env_get PLAY_UPLOAD_KEYSTORE_BASE64 | base64 -D > credentials/upload-keystore.jks
pw=$(env_get PLAY_UPLOAD_KEYSTORE_PASSWORD)
printf 'storeFile=upload-keystore.jks\nstorePassword=%s\nkeyAlias=upload\nkeyPassword=%s\n' "$pw" "$pw" \
  > credentials/android-signing.properties
```

**iOS.** Simulator builds need no signing. Device and App Store builds use the team in `app.json`
(`ios.appleTeamId`, override with `APPLE_TEAM_ID`); Xcode must be signed in to that account (Xcode →
Settings → Accounts) and creates the certificates and profiles itself. For a phone: connect it, trust this
Mac, enable Developer Mode (Settings → Privacy & Security), then `build:ios-device` (`IOS_DEVICE=<id>` picks
one of several; `xcrun devicectl list devices`). For the App Store, create the app in App Store Connect with
the bundle ID above, then run `build:ios-archive` and upload the archive from Xcode's Organizer
(Distribute App → App Store Connect). Or open `ios/FaithInvaders.xcworkspace` after `npm run prebuild`
and use Product → Archive.

## Notes

- **Patched dependency.** `patches/expo-modules-jsi+58.0.24.patch` (applied by `patch-package` on every
  `npm install`) fixes one line that Xcode 26.3's Swift 6.3 compiler rejects ("sending 'slot' risks
  causing data races"). Delete the patch once an Expo update builds without it.
- **Silent mode (iOS).** The game is silent while the Ring/Silent switch is on, the usual rule for
  games (the player's own music keeps playing). This is deliberate: the WebView does not set
  `ignoreSilentHardwareSwitch`. "No sound" on an iPhone usually means the switch is on.
- **Android system bars.** The navigation bar is transparent with light buttons over the game
  (`expo-navigation-bar`: `enforceContrast: false`, `style: light`); the status bar is hidden.
- **Disk space.** Gradle (`.gradle-home/`), Xcode (`ios/build/`) and the generated projects take several
  GB; `npm run clean:all` in the parent folder removes them (the next build re-downloads).
- **Version and APK updates.** `App.tsx` passes the version from `app.json` to the game (shown on the
  title screen). On Android, the local module `modules/install-source` (Kotlin, autolinked from
  `modules/`) tells which app installed this one: anything but Google Play (`com.android.vending`)
  means the APK from the website, and the game then checks `<website>/app-version.json` at start
  and offers a newer APK.
- **Testing.** iOS: unzip the simulator build and drag `FaithInvaders.app` onto a booted Simulator
  (or `xcrun simctl install booted FaithInvaders.app`). Android: `adb install -r build/*.apk`.

## Before each store upload

1. Raise `ios.buildNumber` and `android.versionCode` in `app.json` (and `version` for a new release).
2. `npm run build:android` / `build:ios-archive`.
3. Listing texts, screenshots and the checklist: `../store/` (see `../store/README.md`).
