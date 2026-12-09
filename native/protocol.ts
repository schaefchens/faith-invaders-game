/**
 * Message protocol shared between the game (runs inside the WebView) and the
 * React Native host component. Types only — no runtime code besides constants.
 */

export type HapticStyle =
  | 'selection'
  | 'light'
  | 'medium'
  | 'heavy'
  | 'success'
  | 'warning'
  | 'error';

export type Locale = 'en' | 'de';

export type UpgradeId =
  | 'shield' // Shield of Faith — shield charges
  | 'armor' // Breastplate of Righteousness — extra lives
  | 'oil' // Lamp Oil — energy capacity & regen
  | 'trumpets' // Trumpets of Jericho — consecutive shots & reload
  | 'sword' // Two-Edged Sword — damage & charge power
  | 'sandals' // Sandals of Peace — agility
  | 'crook' // Shepherd's Crook — pickup magnet
  | 'steward'; // Faithful Steward — bank interest per wave

export type WeaponId =
  | 'bolt' // Light Bolts — default missiles
  | 'laser' // Ray of Glory — laser beam
  | 'seekers' // Dove Seekers — homing
  | 'scatter'; // Sower's Seeds — spread

/** Specials: bought in the Armory for the next wave only, one per wave, fired by tapping both sticks at once. */
export type SpecialId =
  | 'jar' // Widow's Oil — Light refilled to full
  | 'tower' // Strong Tower — 3 s untouchable, shields kept
  | 'skyfire' // Fire from Heaven — quenches all enemy fire, strikes every enemy (not bosses)
  | 'samson' // Samson's Strength — 6 s double damage
  | 'mirror' // Two by Two — 5 s a mirrored Dove does everything the player does
  | 'allin'; // All or Nothing — stakes all Talents on the next wave (passive, no tap)

export interface GameSettings {
  sound: boolean;
  music: boolean;
  haptics: boolean;
  /** Screen flashes (a boss's final blow, Sinai lightning). Off for light-sensitive players. */
  flashes: boolean;
  /** One-hand controls: a single stick under the thumb (slide to move, pull down to shoot). */
  oneHand: boolean;
  /**
   * The player has answered "two thumbs or one hand?" (asked once, at the first Play on a touch
   * screen) or switched the controls in the settings. Pass `true` to never ask.
   */
  controlsAsked: boolean;
}

/** A run in progress, kept until it ends at Game Over: Play continues it at `wave`. */
export interface SavedRun {
  /** The wave to play next (from its start). */
  wave: number;
  /** Score when that wave starts. */
  score: number;
  lives: number;
  /** Talents earned in this run so far (for the Game Over screen). */
  talents: number;
  /** A wrong quiz answer: that wave is played without a shield. */
  noShield?: boolean;
  /** Quiz questions already asked in this run (never asked twice). */
  asked?: number[];
  /** A quiz blessing waiting for that wave: an extra life, shield charge, or manna. */
  boon?: Boon | null;
  /** A Hardcore run: one life, no shield. */
  hardcore?: boolean;
}

/**
 * The player's online identity: a unique player ID and a secret recovery code, made on the device
 * when the player creates them (or first enters a score). With both, the highscore entries and the
 * backed-up progress can be recovered on any device.
 */
export interface OnlinePlayer {
  /** Player ID: public and unique, 8 characters of 0-9 A-Z without I L O U (shown as XXXX-XXXX). */
  id: string;
  /** Recovery code: secret, 12 such characters (shown as XXXX-XXXX-XXXX). The server keeps only a hash. */
  key: string;
  /** The name last entered with a score. */
  name: string;
  /** The server knows this ID. */
  registered?: boolean;
  /** Progress is backed up automatically (the player's choice). */
  backup?: boolean;
  /** Server revision of the backup this device last wrote or restored. */
  rev?: number;
  /** When this device last backed up (ms since 1970). */
  backedUpAt?: number;
  /** A fingerprint of what was backed up last: unchanged progress isn't sent again. */
  hash?: string;
  /** Another device backed up this ID since: automatic backups wait for the player to decide. */
  conflict?: boolean;
}

/** The online highscore lists: standard play, arcade mode, Hardcore runs. */
export type BoardMode = 'standard' | 'arcade' | 'hardcore';

/** What a blessing brings once every upgrade (and, for the Calf, the weapon) is maxed. */
export type Boon = 'life' | 'shield' | 'manna';

export interface SaveData {
  v: 1;
  /** Current spendable balance. */
  talents: number;
  lifetimeTalents: number;
  highScore: number;
  bestWave: number;
  upgrades: Partial<Record<UpgradeId, number>>;
  /** `levels`: Armory upgrade level per owned weapon (0–4); missing means 0. */
  weapons: { owned: WeaponId[]; equipped: WeaponId; levels?: Partial<Record<WeaponId, number>> };
  settings: GameSettings;
  /** The special bought for the next wave (spent when that wave starts). */
  special?: SpecialId | null;
  /** How many charges of `special` (1–2; All or Nothing always 1). */
  specialCharges?: number;
  /** One charge of that special was a blessing, not bought: swapping it in the Armory refunds nothing for that charge. */
  specialGift?: boolean;
  /** All or Nothing: the Talents staked on the next wave. */
  specialStake?: number;
  /** How many waves All or Nothing was played on; its fee rises by 100 with each (never reset). */
  allInPlays?: number;
  /** The last wave All or Nothing was played on: it can't be bought for that wave or a lower one. */
  allInWave?: number;
  /** The run in progress (left for the title screen, or the app closed), until it ends at Game Over. */
  run?: SavedRun | null;
  /** Talents in the bank (Armory): it pays interest into `talents` on every wave cleared. May have a fraction. */
  bank?: number;
  /** Bank interest owed below one whole Talent; added to the next payout. */
  bankCarry?: number;
  stats: { gamesPlayed: number; redeemed: number };
  tutorialDone: boolean;
  /**
   * Hardcore is open: everything was maxed once (every upgrade and weapon, a full purse and bank).
   * New games may then be played in Hardcore (one life, no shield). Survives "Reset progress".
   */
  hardcoreUnlocked?: boolean;
  /** Best Hardcore score (Fresh runs included). */
  hardcoreBest?: number;
  /** Best Fresh Hardcore score. */
  freshBest?: number;
  /**
   * A Fresh Hardcore run in progress (Play continues it): its own progress from nothing, kept apart
   * from the player's until the run ends at Game Over. Then all is as it was before the run.
   */
  fresh?: FreshProgress | null;
  /**
   * Achievements earned: id → when (ms since 1970). Ids: `start`, `wave1`, `perfect`, `interest`,
   * `allin`, `armor`, `steward`, `maxed`, `rich`, `hardcore`, `hardcore100`, `weapon-<WeaponId>`,
   * `boss-<BossKind>-<round>` (round 1 on waves 5–35, 2 on 40–70, …). Survive "Reset progress".
   */
  achievements?: Record<string, number>;
  /** The player's online identity (highscore list, backup). Survives "Reset progress"; never backed up itself. */
  player?: OnlinePlayer | null;
}

/** What a Fresh Hardcore run plays with: a new save's progress, its own until the run ends. */
export type FreshProgress = Pick<
  SaveData,
  | 'talents'
  | 'lifetimeTalents'
  | 'bestWave'
  | 'upgrades'
  | 'weapons'
  | 'special'
  | 'specialCharges'
  | 'specialGift'
  | 'specialStake'
  | 'allInPlays'
  | 'allInWave'
  | 'run'
  | 'bank'
  | 'bankCarry'
  | 'stats'
>;

export interface Insets {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

/** Injected before the game boots as `window.__FAITH_INVADERS_CONFIG__`. */
export interface GameConfig {
  locale?: Locale;
  save?: SaveData | null;
  settings?: Partial<GameSettings>;
  /** Safe-area insets in CSS px. Per edge, the game uses max(this, env(safe-area-inset-*)). */
  insets?: Partial<Insets>;
  /** Show an "Exit" button on the title / pause / game-over screens. */
  showExitButton?: boolean;
  /** Show the "Reset progress" link on the title screen (with confirmation). Default true. */
  showResetButton?: boolean;
  /**
   * Skip the title screen and start a run right away, as if the player had tapped "Play".
   * Sound starts with the player's first touch (browsers/WebViews only allow audio after a gesture).
   */
  autoStart?: boolean;
  /**
   * 'standard' (default): pickups that fall from the sky last until the end of the wave; lasting
   * progress comes from the Armory, the Golden Calf and the Scroll of Wisdom.
   * 'arcade': the classic rules — timed boosts and capsule weapons persist across waves.
   */
  mode?: GameMode;
  /**
   * Privacy notice linked on the title screen. Omitted: the game's own notice (from
   * publisher.config.mjs, in the player's language). A URL: your app's policy. `null`: no link.
   * The game never navigates away: in React Native the link arrives as an `openUrl` message.
   */
  privacyUrl?: string | null;
  /**
   * The online API (scores.php, see server/api): the highscore list and Player ID & backup.
   * Omitted: the game's own server (from publisher.config.mjs; production builds only).
   * `null`: neither, nothing is sent.
   */
  leaderboardUrl?: string | null;
  /** Who receives messages. Auto-detected when omitted. */
  bridge?: 'react-native' | 'web';
  /**
   * The app hosting the game. Its version is shown on the title screen instead of the game's own
   * (e.g. "v1.0.0 (10)"). With `updateUrl` (the website's app-version.json), the game checks it at
   * start and offers a newer APK: only for an Android app installed from the website's APK, as a
   * store install updates through its store (and Android refuses an APK signed by another key).
   */
  app?: {
    version: string;
    /** Android versionCode / iOS buildNumber. */
    build: number;
    updateUrl?: string;
  };
}

export type GameMode = 'standard' | 'arcade';

export type GameToHostMessage =
  | { type: 'ready'; version: string }
  | { type: 'haptic'; style: HapticStyle }
  | { type: 'save'; data: SaveData }
  | { type: 'gameStart' }
  | { type: 'waveStart'; wave: number }
  | { type: 'waveClear'; wave: number; score: number }
  | {
      type: 'gameOver';
      score: number;
      wave: number;
      talentsEarned: number;
      highScore: number;
      isNewHighScore: boolean;
      /** A Hardcore run (`highScore` is then the best Hardcore score). */
      hardcore: boolean;
      /** A Fresh Hardcore run, from nothing (`highScore` is then the best Fresh score). */
      fresh: boolean;
    }
  /** An achievement was earned (see SaveData.achievements); e.g. for Game Center or Play Games. */
  | { type: 'achievement'; id: string; tier: 'bronze' | 'silver' | 'gold' | 'platinum' }
  /** The player answered a Scroll of Wisdom quiz question. */
  | { type: 'quizAnswered'; correct: boolean; question: string; timedOut?: boolean }
  | { type: 'exit' }
  /** The player tapped a link (e.g. the privacy notice); open it in the browser. */
  | { type: 'openUrl'; url: string }
  | { type: 'log'; level: 'info' | 'warn' | 'error'; message: string };

export type HostToGameMessage =
  /** Pause gameplay (shows the pause menu) and suspend audio. */
  | { type: 'pause' }
  /** Resume audio after a host-side pause. Gameplay stays on the pause menu until the player continues. */
  | { type: 'resume' }
  /** Leave the current run for the title screen; it is kept, and Play continues it at its wave. */
  | { type: 'restart' }
  /**
   * Wipe all progress back to starting conditions (talents, upgrades, weapons, best score, stats,
   * tutorial) and return to the title screen; the next run starts at wave 1. Sound/music/vibration
   * settings, an unlocked Hardcore, the achievements and the online identity are kept. The game answers with a `save` message containing the fresh save.
   */
  | { type: 'resetProgress' }
  | { type: 'setSettings'; settings: Partial<GameSettings> }
  | { type: 'setInsets'; insets: Partial<Insets> }
  | { type: 'setSave'; data: SaveData };

/** `window[CONFIG_GLOBAL]` holds the GameConfig. */
export const CONFIG_GLOBAL = '__FAITH_INVADERS_CONFIG__';
/** `window[API_GLOBAL].receive(msg: HostToGameMessage)` delivers host messages. */
export const API_GLOBAL = 'FaithInvaders';
