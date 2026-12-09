import type { FreshProgress, GameSettings, OnlinePlayer, SavedRun, SaveData, SpecialId, UpgradeId, WeaponId } from '../../../native/protocol';
import { config, send } from './bridge';
import { earnedBefore, isAchievement, stateAchievements } from './achievements';
import { SPECIAL_MAX_CHARGES, SPECIALS, UPGRADES, WEAPONS, WEAPON_MAX_LEVEL, everythingMaxed } from './balance';

const LS_KEY = 'faith-invaders:save:v1';

/** The system's "reduce motion" setting turns screen flashes off by default. */
function reducedMotion(): boolean {
  try {
    return typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch {
    return false;
  }
}

export function defaultSave(): SaveData {
  return {
    v: 1,
    talents: 0,
    lifetimeTalents: 0,
    highScore: 0,
    bestWave: 0,
    upgrades: {},
    weapons: { owned: ['bolt'], equipped: 'bolt', levels: {} },
    settings: { sound: true, music: true, haptics: true, flashes: !reducedMotion(), oneHand: false, controlsAsked: false },
    special: null,
    stats: { gamesPlayed: 0, redeemed: 0 },
    tutorialDone: false,
  };
}

const num = (v: unknown, d: number): number => (typeof v === 'number' && isFinite(v) && v >= 0 ? Math.floor(v) : d);

/** A saved run in progress, or null when it is missing or broken. */
function savedRun(v: unknown): SavedRun | null {
  if (!v || typeof v !== 'object') return null;
  const r = v as Record<string, unknown>;
  const wave = num(r.wave, 0);
  const lives = num(r.lives, 0);
  if (wave < 1 || lives < 1) return null;
  const asked = Array.isArray(r.asked) ? r.asked.filter((i): i is number => typeof i === 'number' && Number.isInteger(i) && i >= 0) : [];
  const boon = (['life', 'shield', 'manna'] as const).find((b) => b === r.boon) ?? null;
  const run: SavedRun = { wave, score: num(r.score, 0), lives, talents: num(r.talents, 0), noShield: r.noShield === true, asked, boon };
  if (r.hardcore === true) run.hardcore = true;
  return run;
}

/** The online identity, or null when it is missing or broken (or from the first version's hex IDs). */
function onlinePlayer(v: unknown): OnlinePlayer | null {
  if (!v || typeof v !== 'object') return null;
  const r = v as Record<string, unknown>;
  const code = (x: unknown, n: number): x is string => typeof x === 'string' && new RegExp(`^[0-9A-HJKMNP-TV-Z]{${n}}$`).test(x);
  if (!code(r.id, 8) || !code(r.key, 12)) return null;
  const p: OnlinePlayer = { id: r.id, key: r.key, name: typeof r.name === 'string' ? r.name.slice(0, 32) : '' };
  if (r.registered === true) p.registered = true;
  if (r.backup === true) p.backup = true;
  if (r.conflict === true) p.conflict = true;
  if (typeof r.rev === 'number' && r.rev >= 0) p.rev = Math.floor(r.rev);
  if (typeof r.backedUpAt === 'number' && r.backedUpAt > 0) p.backedUpAt = Math.floor(r.backedUpAt);
  if (typeof r.hash === 'string') p.hash = r.hash.slice(0, 16);
  return p;
}
const bool = (v: unknown, d: boolean): boolean => (typeof v === 'boolean' ? v : d);

/** The progress a Fresh run plays with (the rest of the save it shares with the player's). */
function pickFresh(d: SaveData): FreshProgress {
  const f: FreshProgress = {
    talents: d.talents,
    lifetimeTalents: d.lifetimeTalents,
    bestWave: d.bestWave,
    upgrades: d.upgrades,
    weapons: d.weapons,
    special: d.special,
    specialCharges: d.specialCharges,
    specialGift: d.specialGift,
    specialStake: d.specialStake,
    allInPlays: d.allInPlays,
    allInWave: d.allInWave,
    run: d.run,
    bank: d.bank,
    bankCarry: d.bankCarry,
    stats: d.stats,
  };
  return JSON.parse(JSON.stringify(f)) as FreshProgress;
}

/** A Fresh run put aside, or null when it is missing, broken or has no run left to continue. */
function freshProgress(v: unknown): FreshProgress | null {
  if (!v || typeof v !== 'object') return null;
  const d = sanitizeSave({ ...(v as Record<string, unknown>), v: 1, fresh: null });
  return d.run ? pickFresh(d) : null;
}

/** `to` with what a Fresh run shares with the player's save: settings, achievements, identity, bests. */
function withShared(to: SaveData, from: SaveData): SaveData {
  return {
    ...to,
    settings: from.settings,
    achievements: from.achievements,
    player: from.player,
    hardcoreUnlocked: from.hardcoreUnlocked,
    highScore: from.highScore,
    hardcoreBest: from.hardcoreBest,
    freshBest: from.freshBest,
  };
}

/** Earned achievements (id → ms since 1970); only known ids. */
function achievements(v: unknown): Record<string, number> {
  const out: Record<string, number> = {};
  if (!v || typeof v !== 'object') return out;
  for (const [id, at] of Object.entries(v as Record<string, unknown>)) {
    if (isAchievement(id) && typeof at === 'number' && isFinite(at) && at >= 0) out[id] = Math.floor(at);
  }
  return out;
}
/** A non-negative amount that may have a fraction (the bank), to the cent. */
const amount = (v: unknown): number => (typeof v === 'number' && isFinite(v) && v > 0 ? Math.round(v * 100) / 100 : 0);

export function sanitizeSave(raw: unknown): SaveData {
  const d = defaultSave();
  if (!raw || typeof raw !== 'object') return d;
  const r = raw as Record<string, unknown>;
  if (r.v !== 1) return d;
  const upgradesIn = (r.upgrades && typeof r.upgrades === 'object' ? r.upgrades : {}) as Record<string, unknown>;
  const upgrades: Partial<Record<UpgradeId, number>> = {};
  for (const u of UPGRADES) {
    const lvl = num(upgradesIn[u.id], 0);
    if (lvl > 0) upgrades[u.id] = Math.min(lvl, u.max);
  }
  const weaponIds = WEAPONS.map((w) => w.id);
  const wIn = (r.weapons && typeof r.weapons === 'object' ? r.weapons : {}) as Record<string, unknown>;
  const owned = Array.isArray(wIn.owned)
    ? (wIn.owned.filter((x) => weaponIds.includes(x as WeaponId)) as WeaponId[])
    : [];
  if (!owned.includes('bolt')) owned.unshift('bolt');
  const equipped = owned.includes(wIn.equipped as WeaponId) ? (wIn.equipped as WeaponId) : 'bolt';
  const lvIn = (wIn.levels && typeof wIn.levels === 'object' ? wIn.levels : {}) as Record<string, unknown>;
  const levels: Partial<Record<WeaponId, number>> = {};
  for (const id of owned) {
    const lvl = Math.min(num(lvIn[id], 0), WEAPON_MAX_LEVEL);
    if (lvl > 0) levels[id] = lvl;
  }
  const sIn = (r.settings && typeof r.settings === 'object' ? r.settings : {}) as Record<string, unknown>;
  const stIn = (r.stats && typeof r.stats === 'object' ? r.stats : {}) as Record<string, unknown>;
  return {
    v: 1,
    talents: num(r.talents, 0),
    lifetimeTalents: num(r.lifetimeTalents, 0),
    highScore: num(r.highScore, 0),
    bestWave: num(r.bestWave, 0),
    upgrades,
    weapons: { owned: Array.from(new Set(owned)), equipped, levels },
    settings: {
      sound: bool(sIn.sound, true),
      music: bool(sIn.music, true),
      haptics: bool(sIn.haptics, true),
      flashes: bool(sIn.flashes, d.settings.flashes),
      oneHand: bool(sIn.oneHand, false),
      controlsAsked: bool(sIn.controlsAsked, false),
    },
    special: SPECIALS.some((s) => s.id === r.special) ? (r.special as SpecialId) : null,
    specialCharges: !SPECIALS.some((s) => s.id === r.special)
      ? 0
      : r.special === 'allin'
        ? 1
        : Math.min(SPECIAL_MAX_CHARGES, Math.max(1, num(r.specialCharges, 1))),
    specialGift: bool(r.specialGift, false),
    specialStake: r.special === 'allin' ? num(r.specialStake, 0) : 0,
    allInPlays: num(r.allInPlays, 0),
    allInWave: num(r.allInWave, 0),
    run: savedRun(r.run),
    bank: amount(r.bank),
    bankCarry: amount(r.bankCarry),
    stats: { gamesPlayed: num(stIn.gamesPlayed, 0), redeemed: num(stIn.redeemed, 0) },
    tutorialDone: bool(r.tutorialDone, false),
    hardcoreUnlocked: bool(r.hardcoreUnlocked, false),
    hardcoreBest: num(r.hardcoreBest, 0),
    freshBest: num(r.freshBest, 0),
    fresh: freshProgress(r.fresh),
    achievements: achievements(r.achievements),
    player: onlinePlayer(r.player),
  };
}

/**
 * A save as the game keeps it. One from before achievements gets those it has clearly earned
 * already (every boss below its best wave, everything maxed or unlocked), without a fanfare.
 */
export function loadSave(raw: unknown): SaveData {
  const d = sanitizeSave(raw);
  const r = raw as Record<string, unknown> | null;
  if (r && typeof r === 'object' && r.v === 1 && r.achievements === undefined) {
    const now = Date.now();
    for (const id of earnedBefore(d)) d.achievements![id] = now;
  }
  return d;
}

function readLocal(): unknown {
  try {
    const s = window.localStorage.getItem(LS_KEY);
    return s ? JSON.parse(s) : null;
  } catch {
    return null;
  }
}

export class SaveStore {
  data: SaveData;
  private dirty = false;
  /** Cheat mode: the real save, frozen. `data` may change freely meanwhile; only settings persist. */
  private frozen: SaveData | null = null;
  /**
   * A Fresh run: the player's save, put aside while `data` holds the run's progress from nothing.
   * Settings, achievements, identity and bests stay shared; the run's progress is stored in `fresh`.
   */
  private base: SaveData | null = null;
  /** Called when Hardcore opens (everything maxed), once. In cheat mode it opens for that session only. */
  onHardcoreUnlock: (() => void) | null = null;
  /** Called when an achievement is earned (never in cheat mode). */
  onAchievement: ((id: string) => void) | null = null;

  constructor() {
    // Host-provided save wins (React Native storage); otherwise localStorage.
    const fromHost = config.save ?? null;
    this.data = loadSave(fromHost ?? readLocal());
    if (config.settings) this.applySettings(config.settings, false);
  }

  replace(raw: unknown): void {
    this.frozen = null;
    this.base = null;
    this.data = loadSave(raw);
  }

  /** True while cheat mode keeps the real save frozen. */
  get locked(): boolean {
    return this.frozen !== null;
  }

  /** True while a Fresh run plays with its own progress. */
  get inFresh(): boolean {
    return this.base !== null;
  }

  /** The player's save as stored: in cheat mode as it was, in a Fresh run with the run put aside. */
  get real(): SaveData {
    return this.frozen ?? (this.base ? this.stored() : this.data);
  }

  /** What goes to storage (and into a backup). */
  private stored(): SaveData {
    if (this.frozen) return { ...this.frozen, settings: this.data.settings };
    if (this.base) return withShared({ ...this.base, fresh: this.data.run ? pickFresh(this.data) : null }, this.data);
    return this.data;
  }

  /**
   * A Fresh run starts (or the one put aside continues): from here on `data` is its progress, from
   * nothing, and the player's own waits. Not in cheat mode.
   */
  enterFresh(resume: boolean): void {
    if (this.frozen || this.base) return;
    const real = this.data;
    const progress = resume && real.fresh ? (JSON.parse(JSON.stringify(real.fresh)) as FreshProgress) : {};
    this.base = { ...real, fresh: null };
    this.data = withShared({ ...defaultSave(), ...progress, tutorialDone: true }, real);
    this.commit();
  }

  /**
   * Back to the player's save: the Fresh run ended (Game Over), or is put aside (left for the title
   * screen) and kept in `fresh` until Play continues it.
   */
  leaveFresh(): void {
    if (!this.base) return;
    this.data = this.stored();
    this.base = null;
    this.commit();
  }

  /** Cheat mode: from now on nothing but the settings is saved. */
  lock(): void {
    if (this.frozen) return;
    this.leaveFresh();
    this.commit();
    this.frozen = JSON.parse(JSON.stringify(this.data)) as SaveData;
  }

  /** Leaves cheat mode: back to the real save, with the current settings. */
  unlock(): void {
    const real = this.frozen;
    if (!real) return;
    this.frozen = null;
    this.data = { ...real, settings: { ...this.data.settings } };
    this.commit();
  }

  /**
   * Back to starting conditions. Audio/vibration preferences survive, and so do an unlocked Hardcore
   * and the achievements (earned once, kept for good) and the online identity (the player's entry
   * stays theirs).
   */
  reset(): void {
    const real = this.real;
    this.frozen = null; // a real reset also ends cheat mode, and a Fresh run
    this.base = null;
    const settings = { ...this.data.settings };
    const { hardcoreUnlocked, achievements, player } = real;
    this.data = defaultSave();
    this.data.settings = settings;
    this.data.hardcoreUnlocked = hardcoreUnlocked === true;
    this.data.achievements = { ...(achievements ?? {}) };
    this.data.player = player ?? null;
    this.commit();
  }

  /** The achievement was earned already (in the real save, also in cheat mode). */
  has(id: string): boolean {
    return (this.frozen ?? this.data).achievements?.[id] !== undefined;
  }

  /**
   * Earns an achievement, if it is new (not in cheat mode). The caller saves (commit) soon after.
   * Returns true when it was new.
   */
  earn(id: string): boolean {
    if (this.frozen || this.has(id)) return false;
    (this.data.achievements ??= {})[id] = Date.now();
    this.dirty = true;
    this.onAchievement?.(id);
    return true;
  }

  applySettings(s: Partial<GameSettings>, persist = true): void {
    this.data.settings = { ...this.data.settings, ...s };
    if (persist) this.commit();
  }

  level(id: UpgradeId): number {
    return this.data.upgrades[id] ?? 0;
  }

  /** Armory upgrade level of a weapon (0 when not owned or not upgraded). */
  weaponLevel(id: WeaponId): number {
    return this.data.weapons.owned.includes(id) ? (this.data.weapons.levels?.[id] ?? 0) : 0;
  }

  setWeaponLevel(id: WeaponId, level: number): void {
    const w = this.data.weapons;
    w.levels = { ...(w.levels ?? {}), [id]: Math.max(0, Math.min(WEAPON_MAX_LEVEL, level)) };
  }

  markDirty(): void {
    this.dirty = true;
  }

  /** Persist now (localStorage + host). */
  commit(): void {
    if (!this.data.hardcoreUnlocked && everythingMaxed(this.data)) {
      this.data.hardcoreUnlocked = true;
      this.onHardcoreUnlock?.();
    }
    // achievements for what is maxed, full or unlocked now
    if (!this.frozen) for (const id of stateAchievements(this.data)) this.earn(id);
    this.dirty = false;
    // cheat mode: the real save stays as it was, only settings changes get through; a Fresh run: the
    // player's save, with the run's progress put aside
    const json = JSON.stringify(this.stored());
    try {
      window.localStorage.setItem(LS_KEY, json);
    } catch {
      /* storage may be unavailable inside some WebViews */
    }
    send({ type: 'save', data: JSON.parse(json) as SaveData });
  }

  commitIfDirty(): void {
    if (this.dirty) this.commit();
  }
}
