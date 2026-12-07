# Faith Invaders

> *“Let us cast off the works of darkness, and let us put on the armour of light.”* — Romans 13:12

An embeddable, faith-themed arcade shooter in the spirit of Space Invaders, built for **React Native apps**. It runs in a WebView and also works on the web. You fly the Dove and redeem formations of shadows with light. Collect Talents and spend them in the Armory on the Armor of God.

- **One self-contained HTML file** (~190 kB): canvas rendering and procedurally drawn art. Sound effects and music are synthesised with WebAudio, so there are no asset files.
- **Two thumb joysticks**:
  - Left stick: analog movement. Acceleration follows how far you push.
  - Right stick: tap to shoot, hold to charge a power shot.
- **Haptics** through the React Native bridge: expo-haptics, react-native-haptic-feedback, or RN `Vibration`. In browsers it uses `navigator.vibrate`.
- **Settings** on the title and pause screens: sound, music, vibration and **flashes**. The only full-screen flash is a boss's final blow; turning Flashes off removes it and the Sinai lightning glow (it starts off when the system asks to reduce motion).
- **Two modes**:
  - Standard (default): pickups from the sky last until the end of the wave; permanent progress comes from the Armory, the Golden Calf and the quiz.
  - Arcade (`?mode=arcade`): classic rules, pickups persist.
- **Brimstone** enemies burst into a ring of fire when shot: take cover behind a rock.
- **Overcharge**: hold the charge too long and the ship explodes. The ship shakes and the phone vibrates about 1 s before.
- **Scroll of Wisdom**: shoot the scroll that flies past once per wave to get a Bible quiz after the wave. A right answer brings a blessing: a free permanent upgrade, a free special for the next wave or Talents; a wrong one means no shield next wave. The Golden Calf brings a blessing too.
- **Installable PWA** that works offline. `npm run deploy` publishes it.
- **Rocks of Refuge**: classic destructible bunkers to hide behind. They block fiery darts, and your own shots carve through them.
- **Progression**: a run goes on until Game Over: leave it or close the app, and Play continues at the same wave (leaving a wave in play costs a life). Talents (money) are kept between runs. They buy eight upgrades and four weapons, so players can choose to be tanky, speedy or damage-focused. Late in the game they also buy one-wave specials, among them All or Nothing, a bet of all Talents in hand on the next wave. The Armory's bank pays out interest on every wave cleared; deposited again, the interest earns interest too.
- **Content**:
  - 4 enemy types and the Golden Calf "mystery ship".
  - 7 bosses with phases: Goliath, Apollyon, Pharaoh's Chariots, the Great Image, the Dragon, Leviathan and the Beast.
  - 8 kinds of falling pickups.
  - Scripture verses between waves.
- **Chapters**: after every boss a new chapter begins with its own sky, background effects and music:
  - Night of Bethlehem
  - The Wilderness
  - The Red Sea
  - Mount Sinai
  - New Jerusalem
- **English (KJV) and German (Luther 1912)**.
- Works in portrait and landscape, respects safe areas, and pauses automatically when the app goes to the background.

## Quick start

```sh
npm install
npm run dev      # dev server with live reload → http://localhost:5173
                 # phone-sized preview:          http://localhost:5173/phone?w=390&h=844
                 # landscape / German:           http://localhost:5173/phone?w=844&h=390&lang=de
npm run build    # → dist/faith-invaders.html, native/gameHtml.ts and the PWA in dist/web/
                 # local PWA test (after a build):  http://localhost:5173/pwa/
npm run typecheck
npm run store    # App Store / Google Play screenshots, graphics and texts → store/ (see store/README.md)
```

Desktop keys for testing: **← →** / **A D** to move, **Space** to fire (hold to charge), **P / Esc** to pause.

## Embedding

### React Native (Expo or bare)

```tsx
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Haptics from 'expo-haptics';
import { FaithInvaders, createExpoHaptics } from 'faith-invaders';

<FaithInvaders
  style={{ flex: 1 }}
  storage={AsyncStorage}                 // progress (talents, upgrades, best score)
  onHaptic={createExpoHaptics(Haptics)}  // optional; the default uses RN Vibration
  safeAreaInsets={insets}
  onExit={() => navigation.goBack()}     // shows an "Exit" button in the menus
  onGameOver={({ score, wave }) => {}}
  autoStart                              // optional: skip the title screen, start playing immediately
  mode="arcade"                          // optional: classic rules; default "standard"
/>
```

Peer dependencies are `react`, `react-native` and `react-native-webview`. Full guide (props, ref API, haptics recipes, troubleshooting): **[docs/REACT_NATIVE.md](docs/REACT_NATIVE.md)**. A runnable Expo app is in **[example/](example)**: `cd example && npm install && npx expo start`.

### Web

Host `dist/faith-invaders.html` anywhere, or put it in an iframe:

```html
<!-- ?lang=de|en  ·  ?autostart=1 skips the title screen and starts playing immediately
     ?mode=arcade  classic rules (pickups persist across waves)
     ?install=1 (on the deployed PWA) opens the "Install the game" card -->
<iframe src="faith-invaders.html?lang=de&autostart=1" style="width:100%;height:100%;border:0" allow="autoplay"></iframe>
<script>
  // game → page: { source: 'faith-invaders', type: 'gameOver', score, … }
  addEventListener('message', (e) => e.data?.source === 'faith-invaders' && console.log(e.data));
  // page → game
  frame.contentWindow.postMessage({ target: 'faith-invaders', type: 'pause' }, '*');
</script>
```

On the web, progress is saved in `localStorage`.

**Reset:** players can wipe progress from the title screen (**Reset progress**, with confirmation). Host apps can trigger it with `ref.resetProgress()` (React Native) or `postMessage({ target: 'faith-invaders', type: 'resetProgress' }, '*')` (web).

### Installable web app (PWA) and deploy

`npm run build` also writes **`dist/web/`**, the game as an installable Progressive Web App:
- `index.html` with the manifest link, iOS meta tags and service-worker registration.
- `manifest.webmanifest`.
- `sw.js`, which caches the whole game for offline play. Its cache name changes with every build.
- `privacy.html` and `datenschutz.html`, the privacy notice (EN/DE), linked from the title screen. They are generated from **`publisher.config.mjs`** and only once it names the publisher (name and email).

**Updates:** a fresh start always loads the newest deploy (the page is fetched network-first).
- An already-open game checks for a new version when it comes back to the foreground and every 30 minutes. Each check is one small request for `sw.js`, at most once every 10 minutes.
- When a new version is found, the game reloads into it right away if you're on the title screen; your save is stored first.
- During a run it never interrupts. The pause, wave-tally and game-over screens show **✨ New version available: tap to update**, and returning to the title screen applies it. The first time the player then presses Play / Continue, Resume or Next wave, a short prompt says a new version is ready, with **Update now** (the run is kept; mid-wave, that wave starts over) or **Later** (asked once per update).
- The title screen shows the running build (`v0.1.0 · 2026-12-01 15:30 UTC`). The code is in `src/game/core/pwaUpdate.ts`.
- Icons from `src/pwa/icons/`. To change the artwork, edit `scripts/gen-icons.mjs` and run `npm run icons`.

**Install link:** `https://your-site/?install=1` opens an **Install the game** card. Use it for QR codes and newsletter links.
- In Chrome, Edge and Android, the card shows **Install now**, which opens the browser's install dialog.
- On iPhone, iPad, Firefox and desktop Safari, which have no install API, it shows short step-by-step instructions.
- The parameter is removed from the address bar and remembered for the browser session.
- It does nothing when the game is already running as the installed app.
- The code is in `src/game/core/pwaInstall.ts`, following the same approach as `bible-quiz-game`.

Deploy to your web space over SFTP. Credentials live in **`.env`** (gitignored); see `.env.example` for `SITE_BASE_URL`, `SFTP_HOST`, `SFTP_PORT`, `SFTP_USER`, `SFTP_PASSWORD` and `SFTP_REMOTE_ROOT`.

```sh
brew install sshpass      # once
npm run deploy:dry        # build and show what would be uploaded
npm run deploy            # build, upload (icons → page → sw.js last), then verify over HTTP
npm run deploy:verify     # only the HTTP checks
bash scripts/deploy.sh --verify-only --url http://…   # check over plain http, e.g. while the TLS certificate is pending
```

**`publisher.config.mjs`** is the one place for publisher details and store facts: name, address and contact email, copyright, website, support and privacy URLs, hosting provider, store categories and age ratings. Every `npm run build` picks it up for the privacy notice, the in-game **Privacy** link and the submission details in `store/texts/*.md`, and lists the fields still empty.

The server config (`.htaccess`: no caching for the app shell, gzip, manifest MIME type, dotfiles denied) is a template in `deploy/htaccess` and is uploaded with every deploy.

### Store app (App Store & Google Play)

**`app/`** is the game as a standalone app: an Expo shell around the component, full screen, the device's language, progress saved on the device. Name, bundle ID `de.schaefchens.games.faithinvaders`, version and icons are in `app/app.json`.

```sh
cd app && npm install
npm run build:android      # release APK + AAB → app/build/
npm run build:ios          # Simulator build → app/build/
APPLE_TEAM_ID=… npm run build:ios-archive   # App Store archive
```

Signing (Android upload key, Apple team), versioning and the upload steps: **[app/README.md](app/README.md)**. The listing texts and screenshots are in `store/`.

### Cleaning up

```sh
npm run clean             # dist/web, the dev build, Expo caches
npm run clean:all         # also node_modules (root and example/)
sh scripts/clean.sh -n    # dry run: list what would go, with sizes
```

The cleanup never removes `.env`, `.deploy/`, the shipped builds (`dist/faith-invaders.html`, `native/gameHtml.ts`) or the icons. It refuses to run while the dev server is running (`--force` overrides).

## The game

| | |
|---|---|
| **Light** (energy) | Each shot costs Light, and Light regenerates over time. More Light allows longer rapid fire. |
| **Consecutive shots** | You start with 1 and a 0.84 s reload. Trumpets of Jericho raise it to 7 and reload faster. Tongues of Fire adds +2 for a while. |
| **Charge shot** | Hold fire. Its power scales with your consecutive shots (and damage), and it consumes Light. |
| **Lives** | You start with 1 life and 1 shield, so you survive one hit and the next ends the game. Breastplate upgrades and Grace pickups add lives. |
| **Shield** | Absorbs one fiery dart per charge and refills every wave. A subtle bubble around the Dove shows the charges left; a faint red ring means no shield. |
| **Agility** | Top speed and acceleration. Raised by Sandals of Peace, and temporarily by Eagle Wings. |
| **Talents** | Collected from coins, the Golden Calf, bosses and wave clears (5 + 2 × wave, plus 10 more for waves 11–20, 20 more for 21–30, and so on; twice that for a boss wave). They are kept after Game Over. The Armory's bank pays interest on its balance into the hand on every wave cleared (1–5 %); deposited again, it earns interest too. Withdrawing costs 10 %. Purse and bank hold up to 9,999 each; Talents beyond a full purse turn into score (10 points each). |

**Weapons**:
- Light Bolts (missiles). Charged: a piercing Glory Orb.
- Ray of Glory (laser). Charged: a holy beam that pierces more enemies with every upgrade.
- Dove Seekers (homing). Charged: a flock.
- Sower's Seeds (spread). Charged: a harvest burst.

Weapons can be bought in the Armory, then upgraded there in 9 levels. Levels 1–4 bring a fresh weapon to full strength; levels 5–9 are late-game power with a perk at levels 5, 7 and 9 (piercing and triple bolts with an exploding Glory Orb, exploding, splitting seeds, a stronger and wider Ray, faster, double and then triple doves). Weapon capsules that fall during play let you try them, at least at your equipped weapon's level.

**Specials** (late game, Armory): bought for the next wave, up to 2 charges of one special, lost when the wave ends. Tap both sticks at once to fire a charge. All or Nothing needs no tap: for a fee (100, rising by 100 with every play) it stakes all other Talents in hand on the next wave (+50 % if you clear it, +100 % if perfect, gone if you fall; the fee is gone either way).
- Widow's Oil: your Light is full again (the cheap one).
- Strong Tower: 3 s of no damage at all.
- Fire from Heaven: clears every enemy shot, then fire rains on every enemy on screen (not bosses), burning most of them up and leaving the rest at 0–10 % health.
- Samson's Strength: double damage for 6 s.
- Two by Two: a mirrored second Dove fires with you for 5 s.

**Pickups** fall from the top every 14–22 s ("manna from heaven"). Golden "blessed" enemies, the Golden Calf and bosses drop them too. Catch them before they leave the screen, and don't shoot them: your own shots destroy falling powerups and Talent coins.

**Cheat mode** (for testing): tap the title screen along with the title melody, 7 notes in a row. While it is on, nothing is saved; it offers 99,999 Talents, invincibility, a "Clear wave" button and a start wave of your choice. See `docs/DESIGN.md`.

Some enemies carry a **dark ward**, a violet ring that absorbs hits and regenerates 2.2 s after the last hit. Focus your fire on one enemy, or use a charged shot to break it.

Every 5th wave is a boss, seven in turn: **Goliath**, **Apollyon**, **Pharaoh's Chariots**, **the Great Image**, **the Dragon**, **Leviathan** and **the Beast**. Each fights in phases (2–7) with new attacks per phase; damage never skips a phase, and between phases the boss is briefly untouchable. Every boss ends a **chapter**. The next one changes the sky colours, the background effects (sand, bubbles, storm, light rays) and the music, and it opens with its own verse. See the chapter table in `docs/DESIGN.md`.

Full mechanics, numbers and the audio API are in **[docs/DESIGN.md](docs/DESIGN.md)**.

## Project layout

```
src/game/
  main.ts              boot, main loop, host messages
  game.ts              game state machine, combat events, scoring
  core/                bridge (RN/web messaging + haptics), save, balance, i18n, input, layout
  world/               player, shots & weapons, enemies & waves, pickups, bunkers (Rocks of Refuge)
  world/bosses/        one file per boss + base.ts (phases, entering, dying)
  render/              procedural sprites, background, HUD + joysticks, particles
  ui/overlay.ts        DOM menus: title, armory, pause, wave tally, game over
  audio/               WebAudio engine, 40 synthesised SFX, music sequencer (4 tracks)
  index.html, styles.css
src/pwa/               PWA manifest, service worker template, generated icons
native/                React Native component (TypeScript source, compiled by Metro)
  gameHtml.ts          GENERATED: the built game as a string (run `npm run build`)
scripts/build.mjs      esbuild → single inlined HTML, PWA build, dev server
scripts/deploy.sh      SFTP deploy of dist/web (+ scripts/lib/sftp.sh, deploy/htaccess)
scripts/clean.sh       removes build output (and with --all node_modules)
scripts/gen-icons.mjs  renders the PWA icons
scripts/store-assets.mjs  store screenshots, icons, feature graphic and listing texts (headless Chromium)
store/                 generated store assets + texts.json (the listing copy) and an upload checklist
example/               Expo example app
docs/                  DESIGN.md, REACT_NATIVE.md
```

**Tuning**:
- Balance (costs, stats, buff durations): `src/game/core/balance.ts`
- Waves and enemies: `src/game/world/enemies.ts`
- Texts and verses: `src/game/core/i18n.ts`

After changing anything in `src/`, run `npm run build` so `native/gameHtml.ts` is regenerated.

## Credits & licences

- Code: [Apache License 2.0](LICENSE).

- Scripture: King James Version and Luther 1912, both public domain.
- Title music: an arrangement of *Amazing Grace* (New Britain, public domain). All other tracks, including the five chapter themes, are original.
- Font: [Cinzel](https://fonts.google.com/specimen/Cinzel) by Natanael Gama, SIL Open Font License 1.1. It is embedded in the HTML.
