# React Native integration

The game is a single self-contained HTML file (canvas, WebAudio). The `FaithInvaders` component
loads it into a `react-native-webview` and handles haptics, saving progress, and pause/resume.
It works in both Expo and bare React Native apps.

## Install

```sh
npm install faith-invaders            # or "file:../faith-invaders-game", a git URL, …
npx expo install react-native-webview # bare RN: npm install react-native-webview && cd ios && pod install
```

Peer dependencies: `react`, `react-native`, `react-native-webview` (≥ 13).
Optional: `@react-native-async-storage/async-storage` (persistence) and `expo-haptics` or
`react-native-haptic-feedback` (better haptics).

The package ships TypeScript source (`"react-native": "native/index.ts"`), which Metro compiles like app code.

## Basic usage

```tsx
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Haptics from 'expo-haptics';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { FaithInvaders, createExpoHaptics } from 'faith-invaders';

const haptics = createExpoHaptics(Haptics);

export function GameScreen({ navigation }) {
  const insets = useSafeAreaInsets();
  return (
    <FaithInvaders
      style={{ flex: 1 }}
      storage={AsyncStorage}
      onHaptic={haptics}
      safeAreaInsets={insets}
      onExit={() => navigation.goBack()}
      onGameOver={({ score, wave }) => console.log('game over', score, wave)}
    />
  );
}
```

Render it full screen with the status bar hidden for the best experience. The game is designed for
portrait, but it adapts to landscape (the joysticks move to the side margins).

A runnable Expo app is in [`example/`](../example). Run `cd example && npm install && npx expo start`.

## Props

| Prop | Type | Default | Notes |
|---|---|---|---|
| `style` | `StyleProp<ViewStyle>` | — | Container style (the container has `flex: 1`). |
| `backgroundColor` | `string` | `#05060f` | Shown behind and before the WebView. |
| `locale` | `'en' \| 'de'` | `'en'` | UI and scripture language (KJV / Luther 1912). Read at boot. Changing it reloads the game; progress is kept. |
| `storage` | `{ getItem, setItem }` | — | AsyncStorage-compatible. Loads the save before booting and writes every save (debounced 250 ms). |
| `storageKey` | `string` | `faith-invaders:save:v1` | |
| `initialSave` | `SaveData \| null` | — | Boot from this save instead of loading from `storage`. `null` starts fresh. |
| `settings` | `Partial<{ sound, music, haptics, flashes, oneHand, controlsAsked }>` | — | Overrides the player's settings. Later changes are forwarded live. `oneHand`: one-hand controls. `controlsAsked: true` skips the "two thumbs or one hand?" question at the first Play. |
| `safeAreaInsets` | `Partial<{ top, right, bottom, left }>` | — | Safe-area padding in px, e.g. from `useSafeAreaInsets()`. Forwarded live. |
| `onSave` | `(save: SaveData) => void` | — | Called every time the game persists progress. Use this if you store saves yourself, e.g. in a backend. |
| `onReady` | `(version: string) => void` | — | The game has booted. |
| `onGameStart` | `() => void` | — | A run started. |
| `onWaveStart` | `(wave: number) => void` | — | |
| `onWaveClear` | `({ wave, score }) => void` | — | |
| `onGameOver` | `({ score, wave, talentsEarned, highScore, isNewHighScore, hardcore, fresh }) => void` | — | In a Hardcore run `highScore` is the best Hardcore score; in a Fresh Hardcore run (from nothing), the best Fresh score. |
| `onAchievement` | `(id, tier) => void` | — | An achievement was earned; `tier` is `bronze`, `silver`, `gold` or `platinum`. The game shows it itself; use this to mirror it to Game Center or Play Games. Ids: see `SaveData.achievements` in `native/protocol.ts`. |
| `onMessage` | `(msg: GameToHostMessage) => void` | — | Every raw message (see protocol below). |
| `onExit` | `() => void` | — | When set, the game shows an **Exit** button on the title, pause, and game-over screens. |
| `mode` | `'standard' \| 'arcade'` | `'standard'` | Standard: pickups from the sky last until the end of the wave, the Golden Calf grants permanent upgrades. Arcade: classic rules, pickups persist across waves. Read at boot. |
| `autoStart` | `boolean` | `false` | Skips the title screen and starts a run as soon as the game loads, as if the player tapped **Play**. Read at boot. Sound starts with the player's first touch. After game over, the normal game-over screen appears. |
| `showResetButton` | `boolean` | `true` | Shows the **Reset progress** link (with confirmation) on the title screen. Set `false` if your app offers its own reset via `ref.resetProgress()`. |
| `privacyUrl` | `string \| null` | the game's own notice | The **Privacy** link on the title screen. Default: the notice built from `publisher.config.mjs`, in the player's language (no link until that config names the publisher). Pass your app's policy URL instead, or `null` to hide the link. Read at boot. |
| `leaderboardUrl` | `string \| null` | the game's own server | The online API (`server/api/scores.php`): the **Highscores** button, the name entry at Game Over and **Player ID & backup**. Pass `null` to turn it all off (nothing is sent anywhere), or your own deployment's URL. Read at boot. |
| `app` | `{ version, build, updateUrl? }` | — | Your app's version, shown on the title screen instead of the game's (`v1.0.0 (10)`). With `updateUrl` (the website's `app-version.json`) the game checks it at start and offers a newer APK (**Update available** → **Download update** opens it via `onOpenUrl`). Pass `updateUrl` only for an Android app installed from that APK, not from a store. Read at boot. |
| `onOpenUrl` | `(url: string) => void` | `Linking.openURL` | Called when the player taps a link in the game. The WebView never navigates away from the game. |
| `hapticsEnabled` | `boolean` | `true` | Host-side master switch. Players can also turn vibration off in the game settings. |
| `onHaptic` | `(style: HapticStyle) => void` | RN `Vibration` adapter | Custom haptics; see below. |
| `pauseOnBackground` | `boolean` | `true` | Pauses when the app goes to background or becomes inactive. |
| `paused` | `boolean` | — | Controlled pause, e.g. `paused={!isFocused}` with React Navigation. |
| `loadingView` | `ReactNode` | — | Shown while the save loads from `storage`. |

## Ref API

```tsx
const ref = useRef<FaithInvadersHandle>(null);
<FaithInvaders ref={ref} … />

ref.current?.pause();                         // pause gameplay (pause menu) + suspend audio
ref.current?.resume();                        // resume audio; the player continues from the pause menu
ref.current?.restart();                       // abort the run, back to the title screen
ref.current?.resetProgress();                 // wipe talents/upgrades/weapons/best score → fresh start at wave 1
ref.current?.setSettings({ music: false });
ref.current?.postMessage({ type: 'setInsets', insets: { bottom: 34 } });
```

Messages sent before the game reports `ready` are queued and delivered once it does.

## Persistence

Progress (Talents, upgrades, weapons, the special bought for the next wave, high score, achievements, settings) is one JSON object (`SaveData`, `v: 1`).
The game never relies on WebView `localStorage`, because it is not reliable for inline-HTML WebViews.
Instead:

- Pass `storage` (simplest), or
- Load the save yourself and pass `initialSave`, then persist it from `onSave`.

Corrupt or unknown save data is ignored, so the game starts fresh. Storage errors never crash the game.

**Resetting progress.** Players can reset from the title screen (**Reset progress**, with a confirmation). Your app can also call `ref.current?.resetProgress()`. Either way the game returns to the title screen with starting conditions: 0 Talents, no upgrades, only Light Bolts, best score 0, and the tutorial shown again. The next game starts at wave 1. Sound, music and vibration settings, an unlocked Hardcore, the achievements and the player ID are kept. The fresh save goes through the normal `save` path, so `storage` and `onSave` are updated automatically.

## Haptics

The game sends semantic haptic styles: `selection`, `light`, `medium`, `heavy`, `success`, `warning`, and `error`.
All adapters are throttled (about 35 ms for ticks).

| Adapter | Usage |
|---|---|
| Default (`Vibration`) | No dependency. On **Android** it uses short durations and patterns. It needs `android.permission.VIBRATE` in `AndroidManifest.xml` (Expo adds it automatically). On **iOS**, `Vibration` can only do a long buzz (about 400 ms), so it fires only for `error` (life lost). |
| `createExpoHaptics(Haptics)` | `import * as Haptics from 'expo-haptics'`. Recommended for Expo. |
| `createRNHapticFeedback(RNHF)` | `import RNHF from 'react-native-haptic-feedback'`. Recommended for bare RN. |
| Your own function | `onHaptic={(style) => …}` |

## Pausing

- `pauseOnBackground` (on by default) sends `pause` when the app goes to background and `resume` when it returns. The game stays on the pause menu until the player taps *Resume*.
- With navigation, pass `paused={!isFocused}` (`useIsFocused()`) so the game pauses when another screen is pushed.

## Safe areas

The WebView usually fills the screen edge to edge. Pass `safeAreaInsets` (from `react-native-safe-area-context`) so the HUD and joysticks avoid the notch, home indicator, and navigation bar. For each edge, the game uses the larger of this value and the WebView's own `env(safe-area-inset-*)`, so passing insets on iOS does not double the padding.

## Message protocol

Defined in [`native/protocol.ts`](../native/protocol.ts).

- **Boot config**: `window.__FAITH_INVADERS_CONFIG__ = { locale, save, settings, insets, showExitButton, bridge: 'react-native' }`. It is inlined as the first `<script>` in `<head>` and also passed via `injectedJavaScriptBeforeContentLoaded`.
- **Game → host**: `window.ReactNativeWebView.postMessage(JSON.stringify(msg))` with `ready`, `haptic`, `save`, `gameStart`, `waveStart`, `waveClear`, `gameOver`, `achievement` `{ id, tier }`, `exit`, `openUrl` `{ url }` (handled by `onOpenUrl`), or `log`.
- **Host → game**: `window.FaithInvaders.receive(msg)` with `pause`, `resume`, `restart`, `resetProgress`, `setSettings`, `setInsets`, or `setSave`.
- **Game → host** (besides the callbacks above): `quizAnswered` `{ correct, question, timedOut }` when the player answers a Scroll of Wisdom quiz, available through `onMessage`.

## Troubleshooting

- **No sound until the first tap**: browsers and WebViews only allow audio after a user gesture. The game unlocks audio on the first touch (the title screen asks for a tap).
- **No sound on iOS with the silent switch on**: WebAudio follows the ring/silent switch. This matches iOS conventions for games.
- **"Invalid hook call" or duplicate React when developing against a local copy**: Metro resolved `react` or `react-native` from the game folder's own `node_modules`. See [`example/metro.config.js`](../example/metro.config.js): `nodeModulesPaths` set to the app's `node_modules`, `disableHierarchicalLookup: true`, and a `blockList` for the game's `node_modules`.
- **WebView crashed** (iOS content process terminated or Android render process gone): the component remounts the WebView automatically with the latest save.
- **Debugging**: in `__DEV__`, the WebView is inspectable (Safari → Develop, or `chrome://inspect`). Game `log` messages are printed to the Metro console.
