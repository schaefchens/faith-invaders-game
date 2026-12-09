import type { BoardMode, Boon, GameSettings, SaveData, SpecialId, UpgradeId, WeaponId } from '../../native/protocol';
import { AudioEngine } from './audio';
import { config, haptic, send, setHapticsEnabled } from './core/bridge';
import {
  ALL_IN_PERFECT,
  bankPayout,
  SPECIAL_MAX_CHARGES,
  ALL_IN_WIN,
  BLESSING_LEVEL_CHANCE,
  BLESSING_SPECIAL_CHANCE,
  FREE_ALL_IN_CHANCE,
  FREE_ALL_IN_MIN,
  HARDCORE_TALENTS,
  TALENT_CAP,
  TALENT_SCORE,
  LASER_CAPSULE_TIME,
  SPECIALS,
  SKYFIRE_KILL_CHANCE,
  SKYFIRE_LEFT_MAX,
  SKYFIRE_SPREAD,
  UPGRADES,
  WAVE_LONG,
  WEAPON_MAX_LEVEL,
  WORLD_W,
  blessingTalents,
  clearTalents,
  computeStats,
  specialDef,
  type ShipStats,
} from './core/balance';
import { T } from './core/i18n';
import type { Input } from './core/input';
import { inRect, type Layout, type Rect } from './core/layout';
import { chance, clamp, pick, rand, randInt } from './core/math';
import { CHEAT_MAX_WAVE, CHEAT_RICH, CHEAT_TAPS, NO_CHEATS, TapAlong, type CheatOptions } from './core/cheats';
import { bossAchievement, describe as describeAchievement } from './core/achievements';
import { CloudSync } from './core/cloud';
import type { SaveStore } from './core/save';
import { STAGES, roman, stageFor } from './core/stages';
import { pickQuestion, type QuizRound } from './core/quiz';
import { Scroll } from './world/scroll';
import { Shockwave } from './world/shockwave';
import type { MusicTrack } from './audio';
import type { Verse } from './core/types';
import { Background } from './render/background';
import { Floaters, Particles, Rings, Souls } from './render/fx';
import { drawControls, drawHud, drawOffscreen, drawPlayOverlay } from './render/hud';
import { buildBossSprites } from './render/bossSprites';
import { S, buildSprites, pickupColor } from './render/sprites';
import type { Overlay } from './ui/overlay';
import { createBoss, type Boss } from './world/boss';
import {
  Calf,
  Formation,
  buildWaveEnemies,
  drawEnemies,
  updateEnemies,
  waveSpec,
  type Enemy,
  type WaveSpec,
} from './world/enemies';
import { drawPickups, randomGift, spawnPickup, updatePickups, weaponOf, type Pickup } from './world/pickups';
import { Bunkers } from './world/bunkers';
import { Player } from './world/player';
import {
  drawDarts,
  drawShots,
  updateBeam,
  updateBeamFx,
  updateDarts,
  updateShots,
  type BeamFx,
  type Dart,
  type Shot,
} from './world/shots';

export type Scene = 'title' | 'play';
export type Phase = 'intro' | 'combat' | 'cleared' | 'quiz' | 'tally' | 'dying' | 'over';

export interface WaveStats {
  shots: number;
  hits: number;
  redeemed: number;
  damaged: boolean;
  talents: number;
  /** All the Talents the wave brought, before the purse's limit (Hardcore multiplies these). */
  earned: number;
  /** Talents earned beyond a full purse this wave (they became score). */
  overflow: number;
  /** Permanent upgrades won this wave (Golden Calf). */
  blessings: string[];
}

export interface Banner {
  title: string;
  sub?: string;
  verse?: Verse;
  hint?: string;
  color: string;
  t: number;
  dur: number;
  /** Show the hint as a red warning. */
  warn?: boolean;
}

export interface TallyData {
  wave: number;
  redeemed: number;
  accuracy: number;
  waveBonus: number;
  accuracyBonus: number;
  perfectBonus: number;
  talents: number;
  boss: boolean;
  /** Result of the Scroll of Wisdom quiz, if one was taken this wave. */
  quiz?: { correct: boolean; text: string };
  /** Permanent upgrades from the Golden Calf this wave. */
  blessings: string[];
  /** Talents the bank paid out for this wave (into the hand). */
  interest: number;
  /** Talents beyond a full purse this wave: they became score (TALENT_SCORE each). */
  overflow: number;
  /** All or Nothing was staked on this wave: what came back. */
  allIn?: { stake: number; payout: number; perfect: boolean };
  /** Hardcore: the wave's Talents counted ×`mult`; `talents` is what that added. */
  hardcore?: { mult: number; talents: number };
}

/** Fire from Heaven: seconds a column takes to fall, then to burn out after its strike. */
const FIRE_FALL = 0.14;
const FIRE_BURN = 0.42;

/** One Fire from Heaven column: falls after `delay` on its enemy and leaves it at `left` HP. */
interface FireStrike {
  e: Enemy;
  x: number;
  y: number;
  t: number;
  delay: number;
  left: number;
  hit: boolean;
}

/** What a blessing brought: exactly one of these is set. */
interface Blessing {
  upgrade?: UpgradeId;
  weapon?: WeaponId;
  special?: SpecialId;
  talents?: number;
  /** Everything maxed: a life, a shield charge or manna instead of a level. */
  boon?: Boon;
}

const BOONS: readonly Boon[] = ['life', 'shield', 'manna'];

const COIN_CHANCE: Record<Enemy['type'], number> = { shade: 0.05, locust: 0.07, serpent: 0.12, idol: 0.45, brimstone: 0.1 };

export class Game {
  L!: Layout;
  ui!: Overlay;
  readonly ctx: CanvasRenderingContext2D;
  readonly bg = new Background();
  readonly parts = new Particles();
  readonly floats = new Floaters();
  readonly rings = new Rings();
  readonly souls = new Souls();

  scene: Scene = 'title';
  phase: Phase = 'intro';
  paused = false;
  t = 0;
  phaseT = 0;

  wave = 0;
  score = 0;
  combo = 0;
  mult = 1;
  runTalents = 0;
  runRedeemed = 0;
  firedCount = 0;
  spec: WaveSpec = waveSpec(1);
  stats: ShipStats;

  /** Arcade: classic rules — pickups persist across waves. Standard: they last until the wave ends. */
  readonly arcade = config.mode === 'arcade';
  readonly formation = new Formation();
  readonly bunkers = new Bunkers();
  readonly player: Player;
  enemies: Enemy[] = [];
  calf: Calf | null = null;
  /** Scroll of Wisdom: appears once per wave; shooting it earns a quiz at the end of the wave. */
  scroll: Scroll | null = null;
  private scrollT = 8;
  private scrollSpawned = false;
  scrollCaught = false;
  quiz: QuizRound | null = null;
  private quizAsked = new Set<number>(); // this run's questions: never asked twice
  /** Hardcore: the quiz was answered wrong; the run ends once the player closes the quiz card. */
  private quizFatal = false;
  /** The quiz offered a free All or Nothing round and waits for the player's yes or no. */
  private offerOpen = false;
  /** A quiz blessing for the next wave once everything is maxed (an extra life, shield charge or manna). */
  private pendingBoon: Boon | null = null;
  /** Wrong answer: the next wave is played without any shield. */
  private curseNext = false;
  noShieldWave = false;
  boss: Boss | null = null;
  shots: Shot[] = [];
  darts: Dart[] = [];
  pickups: Pickup[] = [];
  beamFx: BeamFx[] = [];
  /** Brimstone blasts sweeping the screen. */
  shockwaves: Shockwave[] = [];
  beamTop = 0;
  /** Where the mirrored Dove's Ray ends (Two by Two). */
  mirrorBeamTop = 0;
  /** True while the mirrored Dove fires: its shots don't count for accuracy or the combo. */
  private mirrorFiring = false;
  /** The special bought for this wave (one kind per wave; lost when the wave ends), and its charges left. */
  special: SpecialId | null = null;
  specialLeft = 0;
  /** All or Nothing: the Talents at stake this wave (0: none), and what a fall cost this run. */
  stake = 0;
  private stakeLost = 0;
  /** The score when the current wave began: a run left mid-wave continues from there. */
  private waveStartScore = 0;
  /** Fire from Heaven: columns of fire falling on each enemy, one by one. */
  private fireFx: FireStrike[] = [];
  /** A Fire from Heaven strike is landing: a Brimstone it redeems doesn't burst. */
  private skyStriking = false;
  /** Cheat mode options (they only count while the save is locked, see cheatMode). */
  cheats: CheatOptions = { ...NO_CHEATS };
  /** This run is Hardcore: one life, no shield (open once everything was maxed, see everythingMaxed). */
  hardcore = false;
  /** A Fresh Hardcore run: from nothing, with its own progress; the player's comes back at Game Over. */
  freshRun = false;
  /** Player ID and backup: sends the progress to the server when due (opt-in). */
  readonly cloud: CloudSync;
  private tapAlong = new TapAlong(CHEAT_TAPS);

  enemyFireT = 2;
  diveT = 4;
  calfT = 20;
  /** A Golden Calf fell this wave: no more come until the next wave (one blessing per wave). */
  private calfDown = false;
  mannaT = 16;
  private noLightT = 0;
  private verseIdx = Math.floor(Math.random() * 15);

  ws: WaveStats = { shots: 0, hits: 0, redeemed: 0, damaged: false, talents: 0, earned: 0, overflow: 0, blessings: [] };
  banner: Banner | null = null;
  tally: TallyData | null = null;
  tutorial = { active: false, moved: 0 };
  private wardHintShown = false;
  private brimHintShown = false;

  private shakeMag = 0;
  /** Where the special's icon sits in the panel while it can be fired (the HUD sets it each frame); a tap there fires it. */
  specialHit: Rect | null = null;
  flash = 0;
  flashColor = '255,255,255';
  private hitstop = 0;
  private spriteKey = '';

  constructor(
    readonly canvas: HTMLCanvasElement,
    readonly save: SaveStore,
    readonly audio: AudioEngine,
    readonly input: Input,
  ) {
    this.ctx = canvas.getContext('2d', { alpha: false })!;
    this.stats = computeStats(save.data.upgrades);
    this.player = new Player(this.stats);
    this.player.levelOf = (w) => this.save.weaponLevel(w);
    input.specialReady = () => this.specialReady;
    input.specialAt = (x, y) => !!this.specialHit && inRect(this.specialHit, x, y);
    this.cloud = new CloudSync(save);
    // everything maxed: Hardcore opens, with a fanfare
    save.onHardcoreUnlock = () => {
      this.audio.play('hardcoreUnlock');
      haptic('success');
      this.ui?.hardcoreUnlocked();
    };
    // an achievement: the overlay shows it (with its tune) when the moment allows
    save.onAchievement = (id) => {
      const a = describeAchievement(id);
      if (a) send({ type: 'achievement', id, tier: a.tier });
      this.ui?.achievement(id);
    };
  }

  // -------------------------------------------------------------------------
  // getters
  // -------------------------------------------------------------------------

  /**
   * Left edge of the visible world. Phones show only part of the width (Layout.viewW) and pan with
   * the Dove: at a wall the view shows that wall, in the middle the middle.
   */
  get camX(): number {
    const L = this.L;
    if (L.viewW >= WORLD_W) return 0;
    return clamp((this.player.x - 20) / (WORLD_W - 40), 0, 1) * (WORLD_W - L.viewW);
  }

  get worldH(): number {
    return this.L.worldH;
  }

  get playerVulnerable(): boolean {
    return (
      this.player.invuln <= 0 && !this.player.tower && !this.cheatInvincible && (this.phase === 'combat' || this.phase === 'intro')
    );
  }

  /** Cheat mode: on while the save is locked, so nothing is gained for real. */
  get cheatMode(): boolean {
    return this.save.locked;
  }

  /** New games may be played in Hardcore (standard mode only; arcade has its own rules). */
  get hardcoreAvailable(): boolean {
    return !this.arcade && this.save.data.hardcoreUnlocked === true;
  }

  /** The highscore list this run's score belongs on. */
  get boardMode(): BoardMode {
    return this.hardcore ? 'hardcore' : this.arcade ? 'arcade' : 'standard';
  }

  get cheatInvincible(): boolean {
    return this.cheatMode && this.cheats.invincible;
  }

  get controlsActive(): boolean {
    return this.scene === 'play' && !this.paused && (this.phase === 'intro' || this.phase === 'combat' || this.phase === 'cleared');
  }

  // -------------------------------------------------------------------------
  // layout
  // -------------------------------------------------------------------------

  resize(L: Layout): void {
    const prevH = this.L ? this.L.worldH : L.worldH;
    this.L = L;
    this.canvas.width = Math.round(L.cw * L.dpr);
    this.canvas.height = Math.round(L.ch * L.dpr);
    this.canvas.style.width = `${L.cw}px`;
    this.canvas.style.height = `${L.ch}px`;
    const k = L.scale * L.dpr;
    const key = k.toFixed(3);
    if (key !== this.spriteKey) {
      this.spriteKey = key;
      buildSprites(k);
      buildBossSprites();
      this.bunkers.setScale(k);
    }
    // keep the Dove (and the rocks above it) on their line when the screen changes
    this.player.y = L.worldH - 36;
    this.bunkers.relayout(this.player.y);
    if (prevH !== L.worldH) {
      for (const k2 of this.pickups) k2.y = (k2.y / prevH) * L.worldH;
    }
  }

  // -------------------------------------------------------------------------
  // run flow
  // -------------------------------------------------------------------------

  applySettings(s: Partial<GameSettings>, persist = true): void {
    this.save.applySettings(s, persist);
    const st = this.save.data.settings;
    this.audio.setSfxEnabled(st.sound);
    this.audio.setMusicEnabled(st.music);
    setHapticsEnabled(st.haptics);
    this.bg.flashes = st.flashes;
    if (!st.flashes) this.flash = 0;
    this.input.oneHand = st.oneHand;
  }

  refreshStats(): void {
    const st = computeStats(this.save.data.upgrades);
    // Hardcore: one life and no shield, whatever the Armory says
    this.stats = this.hardcore ? { ...st, lives: 1, maxShield: 0 } : st;
    this.player.stats = this.stats;
  }

  /**
   * Play: continues the saved run at its wave (see saveRun), or starts a new one at wave 1, in
   * Hardcore if asked (and open). Cheat mode starts at its own wave and leaves the saved run alone.
   */
  startRun(hardcore = false, fresh = false): void {
    if (!this.cheatMode) {
      // Fresh Hardcore: a new one (only without a run in progress), or the one left continues
      if (this.save.data.fresh) this.save.enterFresh(true);
      else if (fresh && hardcore && this.hardcoreAvailable && !this.save.data.run) this.save.enterFresh(false);
    }
    this.freshRun = this.save.inFresh;
    const run = this.cheatMode ? null : (this.save.data.run ?? null);
    this.hardcore = this.freshRun || (run ? run.hardcore === true : hardcore && this.hardcoreAvailable);
    this.scene = 'play';
    this.paused = false;
    this.wave = 0;
    this.score = run ? run.score : 0;
    this.combo = 0;
    this.mult = 1;
    this.runTalents = run ? run.talents : 0;
    this.stake = 0;
    this.stakeLost = 0;
    this.runRedeemed = 0;
    this.firedCount = 0;
    this.refreshStats();
    this.player.resetForRun(this.stats, this.save.data.weapons.equipped, this.worldH);
    if (run) this.player.lives = clamp(run.lives, 1, this.arcade ? 9 : this.stats.lives);
    const startAt = this.cheatMode ? clamp(Math.round(this.cheats.startWave), 1, CHEAT_MAX_WAVE) : run ? run.wave : 1;
    this.tutorial = { active: !this.save.data.tutorialDone && startAt === 1, moved: 0 };
    this.wardHintShown = false;
    this.brimHintShown = false;
    this.curseNext = run?.noShield ?? false;
    this.noShieldWave = false;
    this.quizAsked = new Set(run?.asked ?? []);
    this.quizFatal = false;
    this.pendingBoon = run?.boon ?? null;
    if (!run) this.save.data.stats.gamesPlayed++;
    this.save.markDirty();
    this.input.reset();
    send({ type: 'gameStart' });
    this.wave = startAt - 1;
    this.nextWave();
  }

  nextWave(): void {
    this.wave++;
    this.waveStartScore = this.score;
    this.spec = waveSpec(this.wave);
    this.refreshStats();
    this.clearField();
    if (!this.arcade && this.wave > 1) {
      // standard mode: whatever fell from the sky lasted for its wave only
      const p = this.player;
      p.buffs = { wings: 0, fire: 0, loaves: 0, manna: 0 };
      p.weapon = p.equipped;
      p.weaponT = 0;
      p.weaponMax = 0;
      p.lives = Math.min(p.lives, this.stats.lives); // Grace lives were for that wave
    }
    this.player.resetForWave(this.stats);
    // a wrong quiz answer breaks the shield for this whole wave
    this.noShieldWave = this.curseNext;
    this.curseNext = false;
    if (this.noShieldWave) this.player.shield = 0;
    // a quiz blessing for this wave (everything maxed): an extra life, shield charge or manna
    if (this.pendingBoon) this.applyBoon(this.pendingBoon);
    this.pendingBoon = null;
    this.scroll = null;
    this.scrollSpawned = false;
    this.scrollCaught = false;
    this.quiz = null;
    this.offerOpen = false;
    this.scrollT = rand(4, 13);
    this.player.visible = true;
    this.player.y = this.worldH - 36;
    this.bunkers.build(this.player.y); // fresh Rocks of Refuge every wave
    this.ws = { shots: 0, hits: 0, redeemed: 0, damaged: false, talents: 0, earned: 0, overflow: 0, blessings: [] };
    // the special bought in the Armory belongs to this wave
    this.special = this.save.data.special ?? null;
    this.specialLeft = 0;
    this.stake = 0;
    if (this.special) {
      // All or Nothing: the stake rides on this wave (it left the purse when it was bought), and the
      // next one costs twice the fee
      if (this.special === 'allin') {
        this.stake = this.save.data.specialStake ?? 0;
        // a free round (the quiz's offer) doesn't raise the fee; any round blocks this wave and lower ones
        if (!this.save.data.specialGift) this.save.data.allInPlays = (this.save.data.allInPlays ?? 0) + 1;
        this.save.data.allInWave = this.wave;
      }
      this.specialLeft = this.special === 'allin' ? 1 : clamp(this.save.data.specialCharges ?? 1, 1, SPECIAL_MAX_CHARGES);
      this.save.data.special = null;
      this.save.data.specialCharges = 0;
      this.save.data.specialGift = false;
      this.save.data.specialStake = 0;
      this.save.commit();
    }
    this.enemyFireT = 2.2;
    this.diveT = this.spec.diveEvery + 1.5;
    this.calfT = rand(16, 24);
    this.calfDown = false;
    this.mannaT = rand(10, 16);
    this.phase = 'intro';
    this.phaseT = 0;
    this.saveRun(); // from here on, leaving continues at this wave
    // chapters: every boss ends one; the next wave opens a new sky, ambience and music
    const stage = stageFor(this.wave);
    this.bg.setTheme(stage.theme);
    this.bg.dawn = stage.progress;
    if (this.spec.boss) {
      this.enemies = [];
      this.boss = createBoss(this.spec.boss, 1 + 0.5 * this.spec.cycle, this.worldH);
      const b = T.bosses[this.spec.boss];
      this.setBanner(b.name, {
        sub: T.wave(this.wave),
        verse: b.intro,
        color: '#ff8a6a',
        dur: this.noShieldWave ? 4.6 : 3.6,
        hint: this.noShieldWave ? T.noShieldWave : undefined,
        warn: this.noShieldWave,
      });
      this.audio.playMusic('boss');
      this.audio.play('bossAppear');
      this.bg.boss = 1;
      haptic('heavy');
    } else {
      this.boss = null;
      this.enemies = buildWaveEnemies(this, this.spec);
      // one hint per banner, most important first
      let hint: string | undefined;
      let warn = false;
      if (this.noShieldWave) {
        hint = T.noShieldWave;
        warn = true;
      } else if (!this.brimHintShown && this.enemies.some((e) => e.type === 'brimstone')) {
        hint = T.brimstoneHint;
        warn = true;
        this.brimHintShown = true;
      } else if (!this.wardHintShown && this.enemies.some((e) => e.wardMax > 0)) {
        hint = T.wardHint;
        this.wardHintShown = true;
      }
      if (stage.first) {
        // a new chapter opens with its name and verse
        const st = T.stages[stage.theme.id];
        this.setBanner(st.name.toUpperCase(), {
          sub: `${T.chapter(roman(stage.chapter))} · ${T.wave(this.wave)}`,
          verse: st.verse,
          hint,
          warn,
          color: stage.theme.accent,
          dur: hint ? 5 : 4.2,
        });
      } else {
        const verse = T.verses[this.verseIdx++ % T.verses.length];
        this.setBanner(T.wave(this.wave), { verse, hint, warn, color: stage.theme.accent, dur: hint ? 4.2 : 3.2 });
      }
      this.audio.playMusic(stage.theme.music);
      this.audio.setIntensity(Math.min(0.3, 0.1 + this.wave * 0.03));
      this.audio.play('waveStart');
      this.bg.boss = 0;
    }
    this.bg.speed = 4;
    send({ type: 'waveStart', wave: this.wave });
    this.ui.showHud(true);
  }

  private clearField(): void {
    this.shots.length = 0;
    this.darts.length = 0;
    this.pickups.length = 0;
    this.beamFx.length = 0;
    this.calf = null;
    this.scroll = null;
    this.shockwaves = [];
    this.fireFx.length = 0;
    this.parts.clear();
    this.floats.clear();
    this.rings.clear();
    this.souls.clear();
    this.audio.beamStop();
    this.audio.chargeStop();
  }

  private checkCleared(): void {
    if (this.phase !== 'combat') return;
    if (this.boss) return; // boss waves end in onBossGone
    if (this.shockwaves.length) return; // a Brimstone blast must pass first
    for (const e of this.enemies) if (e.alive) return;
    this.waveCleared();
  }

  private waveCleared(): void {
    this.phase = 'cleared';
    this.phaseT = 0;
    // a special lasts for its wave only, used or not
    this.special = null;
    this.player.special = null;
    const acc = this.ws.shots > 0 ? clamp(this.ws.hits / this.ws.shots, 0, 1) : 1;
    const waveBonus = this.wave * 100;
    const accuracyBonus = Math.round(acc * this.wave * 60);
    const perfectBonus = this.ws.damaged ? 0 : Math.round((waveBonus + accuracyBonus) * 0.5);
    this.score += waveBonus + accuracyBonus + perfectBonus;
    this.addTalents(clearTalents(this.wave, !!this.spec.boss));
    const d = this.save.data;
    // the bank pays its interest into the hand; the balance stays the same, so interest only
    // earns interest once the player deposits it again
    const { paid: interest, carry } = bankPayout(d.bank ?? 0, this.player.stats.interest, d.bankCarry);
    d.bankCarry = carry;
    if (interest > 0) this.addTalents(interest, false);
    // All or Nothing: the stake comes back with +50 %, or +100 % for a perfect wave
    let allIn: TallyData['allIn'];
    if (this.stake > 0) {
      const perfect = !this.ws.damaged;
      const payout = Math.round(this.stake * (perfect ? ALL_IN_PERFECT : ALL_IN_WIN));
      this.addTalents(payout, false);
      d.lifetimeTalents -= this.stake; // only the winnings were earned
      allIn = { stake: this.stake, payout, perfect };
      this.stake = 0;
    }
    this.save.markDirty();
    // achievements: the boss (again each time it returns), Hardcore's wave 100, and some firsts
    const bossWon = this.spec.boss ? bossAchievement(this.wave) : null;
    if (bossWon) this.save.earn(bossWon);
    if (this.hardcore && this.wave >= 100) this.save.earn('hardcore100');
    if (!this.ws.damaged) this.save.earn('perfect');
    if (interest > 0) this.save.earn('interest');
    if (allIn) this.save.earn('allin');
    this.tally = {
      wave: this.wave,
      redeemed: this.ws.redeemed,
      accuracy: acc,
      waveBonus,
      accuracyBonus,
      perfectBonus,
      talents: this.ws.talents,
      boss: !!this.spec.boss,
      blessings: this.ws.blessings.slice(),
      interest,
      overflow: this.ws.overflow,
      allIn,
    };
    this.saveRun(); // cleared: leaving now continues at the next wave
    for (const k of this.pickups) k.vacuum = true;
    for (const d of this.darts) if (d.alive) this.quenchDart(d, true);
    this.player.beam = null;
    this.audio.beamStop();
    if (!this.ws.damaged) this.audio.play('waveClear'); // the fanfare is the Perfect wave's reward
    this.audio.setIntensity(0.2);
    haptic('success');
    if (!this.spec.boss) {
      this.setBanner(T.waveCleared, { sub: this.ws.damaged ? undefined : T.perfect, color: '#ffe3a3', dur: 2.4 });
    }
    if (this.tutorial.active) {
      this.tutorial.active = false;
      this.save.data.tutorialDone = true;
    }
    if (this.wave > this.save.data.bestWave) this.save.data.bestWave = this.wave;
    this.save.commit();
    send({ type: 'waveClear', wave: this.wave, score: this.score });
  }

  private toTally(): void {
    this.input.enabled = false;
    this.input.reset();
    this.player.cancelCharge();
    this.audio.chargeStop();
    // Hardcore pays more: the wave's Talents (the coins vacuumed up after the clear too) count
    // ×HARDCORE_TALENTS; not the bank's interest or All or Nothing (both outside ws.earned)
    if (this.hardcore && this.ws.earned > 0) {
      const mult = HARDCORE_TALENTS;
      const extra = Math.round(this.ws.earned * (mult - 1));
      this.addTalents(extra, false);
      this.tally!.hardcore = { mult, talents: extra };
    }
    // coins vacuumed up after the clear count too
    this.tally!.talents = this.ws.talents;
    this.tally!.overflow = this.ws.overflow;
    this.save.commitIfDirty();
    if (this.scrollCaught && !this.quiz) {
      // Scroll of Wisdom: a quiz before the tally
      const q = pickQuestion(T.locale, this.quizAsked);
      if (q) {
        this.phase = 'quiz';
        this.quiz = q;
        this.saveRun(); // the question counts as asked, even if the run is left now
        this.audio.play('uiOpen');
        this.ui.showQuiz(q);
        return;
      }
      // every question was asked this run: the Scroll blesses as a maxed-out Calf does
      this.quizBlessing(true);
      this.audio.play('lifeUp');
      this.saveRun();
    }
    this.phase = 'tally';
    this.ui.showTally(this.tally!);
  }

  /**
   * The player picked an answer. Returns what happened so the quiz card can show it: a blessing, or
   * (rarely, see FREE_ALL_IN_CHANCE) `offer`, the Talents a free All or Nothing round would stake;
   * the player then answers it with answerOffer.
   */
  answerQuiz(choice: number): { correct: boolean; offer?: number; fatal?: boolean } & Partial<Blessing> {
    const q = this.quiz;
    if (!q || this.phase !== 'quiz') return { correct: false };
    const correct = choice === q.correct;
    send({ type: 'quizAnswered', correct, question: q.question, timedOut: choice < 0 });
    let result: { correct: boolean; offer?: number; fatal?: boolean } & Partial<Blessing>;
    const d = this.save.data;
    const allInOk = !d.special && d.talents >= FREE_ALL_IN_MIN && this.wave + 1 > (d.allInWave ?? 0);
    if (correct && allInOk && Math.random() < FREE_ALL_IN_CHANCE) {
      this.offerOpen = true;
      result = { correct, offer: d.talents };
      this.audio.play('allInOffer'); // a little tune for the rare offer
      haptic('success');
    } else if (correct) {
      result = { correct, ...this.quizBlessing() };
      this.audio.play('lifeUp');
      haptic('success');
    } else if (this.hardcore) {
      // Hardcore has no shield to break: a wrong answer ends the run. It is over in the save at once
      // (saveRun below, no life left), so closing the app now doesn't escape it; Game Over follows
      // when the player closes the quiz card (afterQuiz).
      this.quizFatal = true;
      this.player.lives = 0;
      result = { correct, fatal: true };
      this.audio.play('playerHit');
      this.audio.play('uiDeny', { volume: 0.6 });
      haptic('error');
    } else {
      this.curseNext = true;
      result = { correct };
      this.tally!.quiz = { correct, text: T.quizPenaltyShort };
      this.audio.play('shieldBreak');
      this.audio.play('uiDeny', { volume: 0.6 });
      haptic('error');
    }
    this.saveRun();
    return result;
  }

  /**
   * A quiz's blessing (no weapon levels: from a quiz they would be too strong), noted in the tally.
   * `noLevels`: every question was asked, so it blesses as when everything is maxed.
   */
  private quizBlessing(noLevels = false): Blessing {
    const b = this.bless('quiz', noLevels);
    // the tally already counted the wave's Talents
    this.tally!.talents = this.ws.talents;
    this.tally!.overflow = this.ws.overflow;
    this.tally!.quiz = { correct: true, text: this.blessingText(b, true) };
    return b;
  }

  /**
   * The player's answer to the quiz's free All or Nothing offer. Yes: every Talent in hand is staked
   * on the next wave, without a fee (refunded in full if swapped in the Armory). No: a blessing.
   */
  answerOffer(accept: boolean): Partial<Blessing> & { stake?: number } {
    if (!this.offerOpen || this.phase !== 'quiz') return {};
    this.offerOpen = false;
    const d = this.save.data;
    if (accept && !d.special && d.talents >= 1) {
      const stake = d.talents;
      d.special = 'allin';
      d.specialCharges = 1;
      d.specialGift = true;
      d.specialStake = stake;
      d.talents = 0;
      this.save.commit();
      this.tally!.quiz = { correct: true, text: T.offerTakenShort };
      this.audio.play('uiBuy');
      haptic('success');
      return { special: 'allin', stake };
    }
    const b = this.quizBlessing();
    this.audio.play('uiTap');
    return b;
  }

  afterQuiz(): void {
    if (this.phase !== 'quiz' || this.offerOpen) return;
    if (this.quizFatal) {
      this.quizFatal = false;
      this.gameOver();
      return;
    }
    this.phase = 'tally';
    this.ui.showTally(this.tally!);
  }

  /** A free level of an Armory upgrade (quiz reward). */
  grantUpgrade(id: UpgradeId): void {
    const d = this.save.data;
    const def = UPGRADES.find((u) => u.id === id);
    if (!def) return;
    const lvl = d.upgrades[id] ?? 0;
    if (lvl >= def.max) return;
    d.upgrades[id] = lvl + 1;
    this.save.commit();
    this.refreshStats();
    if (id === 'armor' && !this.hardcore) this.player.lives += 1;
  }

  /**
   * A blessing (quiz reward, Golden Calf), by chance: a permanent level (see grantLevel), a free
   * special for the next wave, or Talents (see BLESSING_LEVEL_CHANCE). With nothing left to level
   * (or `noLevels`), a boon takes the level's place: an extra life, shield charge or manna, at once
   * from the Calf, for the next wave from the quiz.
   */
  private bless(from: 'calf' | 'quiz', noLevels = false): Blessing {
    const d = this.save.data;
    const roll = Math.random();
    if (roll < BLESSING_LEVEL_CHANCE) {
      const b = noLevels ? null : this.grantLevel(from === 'calf');
      if (b) return b;
      const boon: Boon = this.hardcore ? 'manna' : pick(BOONS); // Hardcore: no extra life, no shield
      if (from === 'calf') this.applyBoon(boon);
      else this.pendingBoon = boon;
      return { boon };
    } else if (roll < BLESSING_LEVEL_CHANCE + BLESSING_SPECIAL_CHANCE && !d.special) {
      const special = pick(SPECIALS.filter((s) => s.id !== 'allin')).id; // a gift never stakes your Talents
      d.special = special;
      d.specialCharges = 1;
      d.specialGift = true;
      this.save.commit();
      return { special };
    }
    const talents = blessingTalents(this.wave);
    this.addTalents(talents);
    this.save.commit();
    return { talents };
  }

  /** What a blessing brought, short (tally, floating text); `nextWave`: a boon waits for the next wave. */
  private blessingText(b: Blessing, nextWave = false): string {
    if (b.upgrade) return T.quizRewardShort(T.upgrades[b.upgrade].name);
    if (b.weapon) return T.quizRewardShort(T.weapons[b.weapon].name);
    if (b.special) return T.blessSpecialShort(T.specials[b.special].name);
    if (b.boon) return nextWave ? T.blessSpecialShort(T.boons[b.boon]) : T.boons[b.boon];
    return `+${b.talents ?? 0} ${T.talents}`;
  }

  /** A boon: an extra life, an extra shield charge (a life instead in a shieldless wave), or manna. */
  private applyBoon(b: Boon): void {
    const p = this.player;
    if (this.hardcore) b = 'manna';
    if (b === 'shield' && !this.noShieldWave) p.shield += 1;
    else if (b === 'manna') p.applyBuff('manna', this.arcade);
    else p.lives = Math.min(p.lives + 1, 9);
  }

  /**
   * A permanent level: of an Armory upgrade that isn't maxed, or (only if `weapons`) of the
   * equipped weapon. `null` when everything is maxed.
   */
  private grantLevel(weapons: boolean): Blessing | null {
    const d = this.save.data;
    const pool: ({ upgrade: UpgradeId } | { weapon: WeaponId })[] = UPGRADES.filter((u) => (d.upgrades[u.id] ?? 0) < u.max).map((u) => ({
      upgrade: u.id,
    }));
    const w = d.weapons.equipped;
    if (weapons && this.save.weaponLevel(w) < WEAPON_MAX_LEVEL) pool.push({ weapon: w });
    if (!pool.length) return null;
    const b = pick(pool);
    if ('upgrade' in b) {
      this.grantUpgrade(b.upgrade);
      return { upgrade: b.upgrade };
    }
    this.save.setWeaponLevel(b.weapon, this.save.weaponLevel(b.weapon) + 1);
    this.save.commit();
    return { weapon: b.weapon };
  }

  /** Standard mode: the fallen Golden Calf brings a blessing (a level may be the weapon's). */
  private calfBlessing(x: number, y: number): void {
    const text = this.blessingText(this.bless('calf'));
    this.ws.blessings.push(text);
    this.floats.add(x, y + 26, `${T.calfBlessing} ${text}`, '#ffe08a', 12, 2.4);
    this.audio.play('lifeUp');
    haptic('success');
  }

  /** A picked-up weapon ran out (the laser capsule): back to the equipped weapon. */
  capsuleExpired(): void {
    const p = this.player;
    const name = T.weapons[p.weapon].name;
    p.weapon = p.equipped;
    p.weaponT = 0;
    p.weaponMax = 0;
    this.floats.add(p.x, p.y - 38, T.capsuleFaded(name), '#bfefff', 10, 1.3);
    this.audio.play('pickupMiss');
  }

  /** Overcharge warning: shaking, red glow, alarm and vibration say it all — no text. */
  overchargeWarning(): void {
    this.audio.play('invade', { volume: 0.7 });
    haptic('error');
  }

  /** Held the charge too long: the ship bursts — game over. */
  overchargeExplode(): void {
    if (this.phase === 'dying' || this.phase === 'over') return;
    const p = this.player;
    if (p.tower || this.cheatInvincible) {
      // the Strong Tower holds: the charge fizzles out harmlessly
      this.audio.chargeStop();
      p.cancelCharge();
      this.parts.burst(p.x, p.y - 20, 18, 'gold', { speed: 140, size: 5, life: 0.4 });
      this.audio.play('shieldBlock', { pitch: 0.8 });
      return;
    }
    this.audio.chargeStop();
    p.cancelCharge();
    this.floats.add(p.x, p.y - 40, T.overcharged, '#ff7a6a', 15, 2);
    this.parts.burst(p.x, p.y - 10, 44, 'orange', { speed: 300, size: 9, life: 1 });
    this.parts.burst(p.x, p.y - 10, 26, 'red', { speed: 220, size: 8, life: 0.8 });
    this.audio.play('playerHit');
    this.audio.play('shieldBreak', { pitch: 0.6 });
    haptic('error');
    p.lives = 0;
    p.shield = 0;
    this.ws.damaged = true;
    this.save.earn('overcharge'); // the ironic one: held on too long
    this.die();
  }

  /** The Dove's light struck the Scroll of Wisdom. */
  catchScroll(): void {
    const sc = this.scroll;
    if (!sc || !sc.alive) return;
    sc.alive = false;
    this.scroll = null;
    this.scrollCaught = true;
    this.parts.burst(sc.x, sc.y, 30, 'gold', { speed: 200, size: 7, life: 0.8 });
    this.parts.burst(sc.x, sc.y, 12, 'white', { speed: 140, size: 6, life: 0.5 });
    this.rings.add(sc.x, sc.y, 6, 54, 0.5, 'rgba(255,230,160,1)', 3);
    this.floats.add(sc.x, sc.y - 14, T.scrollCaught, '#ffe6a0', 11, 1.6);
    this.addScore(150, sc.x, sc.y + 8, false);
    this.audio.play('calfRedeem');
    haptic('success');
  }

  private die(): void {
    this.phase = 'dying';
    this.phaseT = 0;
    // the run is over: Play starts a new one at wave 1
    this.save.data.run = null;
    this.save.commit();
    const p = this.player;
    p.visible = false;
    p.special = null;
    this.special = null;
    this.stakeLost += this.stake; // All or Nothing: gone
    this.stake = 0;
    p.beam = null;
    this.audio.beamStop();
    this.audio.chargeStop();
    this.parts.burst(p.x, p.y, 50, 'white', { speed: 260, size: 8, life: 1 });
    this.parts.burst(p.x, p.y, 40, 'gold', { speed: 200, size: 9, life: 1.2 });
    this.rings.add(p.x, p.y, 6, 120, 0.8, 'rgba(255,240,200,1)', 5);
    this.shakeIt(16);
  }

  private gameOver(): void {
    this.phase = 'over';
    this.save.data.run = null;
    this.input.enabled = false;
    this.input.reset();
    const d = this.save.data;
    const fresh = this.freshRun;
    // Hardcore and Fresh runs keep their own records (a Fresh run counts for Hardcore too); none in
    // cheat mode
    const record = (): number => (fresh ? (d.freshBest ?? 0) : this.hardcore ? (d.hardcoreBest ?? 0) : d.highScore);
    const isNew = !this.cheatMode && this.score > record();
    if (isNew) {
      if (fresh) d.freshBest = this.score;
      else if (this.hardcore) d.hardcoreBest = this.score;
      else d.highScore = this.score;
    }
    if (fresh && !this.cheatMode && this.score > (d.hardcoreBest ?? 0)) d.hardcoreBest = this.score;
    const best = record();
    if (this.wave > d.bestWave) d.bestWave = this.wave;
    d.stats.redeemed += this.runRedeemed;
    if (this.wave === 1) this.save.earn('wave1'); // the ironic one
    this.save.commit();
    // a Fresh run is over: everything is as it was before it
    if (fresh) {
      this.save.leaveFresh();
      this.refreshStats();
    }
    void this.cloud.backup();
    this.audio.playMusic('none');
    this.audio.play(isNew ? 'newHighScore' : 'gameOver');
    haptic('warning');
    send({
      type: 'gameOver',
      score: this.score,
      wave: this.wave,
      talentsEarned: this.runTalents,
      highScore: best,
      isNewHighScore: isNew,
      hardcore: this.hardcore,
      fresh,
    });
    this.ui.showGameOver(
      { score: this.score, wave: this.wave, talents: this.runTalents, best, isNew, lost: this.stakeLost, mode: this.boardMode, freshRun: fresh },
      true,
    );
  }

  toTitle(): void {
    if (this.scene === 'play' && this.phase !== 'over') {
      // leaving a run banks talents and stats, and keeps the run: Play continues it
      this.save.data.stats.redeemed += this.runRedeemed;
      this.runRedeemed = 0;
      this.saveRun();
    }
    // a Fresh run is put aside (Play continues it): the player's own progress is back meanwhile
    if (this.save.inFresh) {
      this.save.leaveFresh();
      this.refreshStats();
    }
    this.freshRun = false;
    this.scene = 'title';
    this.paused = false;
    this.phase = 'intro';
    this.clearField();
    this.bunkers.clear();
    this.enemies = [];
    this.boss = null;
    this.banner = null;
    this.bg.boss = 0;
    this.bg.dawn = 0;
    this.bg.setTheme(STAGES[0]);
    this.input.enabled = false;
    this.input.reset();
    this.player.visible = true;
    this.player.cancelCharge();
    this.save.commit();
    this.audio.playMusic('title');
    this.ui.showTitle();
  }

  /**
   * Keeps the run in progress in the save, so Play continues it after leaving for the title screen
   * or closing the app, until it ends at Game Over (die). Between waves it continues at the next
   * wave; during one, that wave starts over, from the score it began with and the lives left now.
   * Cheat-mode runs are never kept.
   */
  private saveRun(): void {
    if (this.scene !== 'play' || this.cheatMode) return;
    const d = this.save.data;
    const p = this.player;
    if (p.lives <= 0 || this.phase === 'dying' || this.phase === 'over') {
      d.run = null;
    } else {
      const between = this.phase === 'cleared' || this.phase === 'quiz' || this.phase === 'tally';
      d.run = {
        wave: between ? this.wave + 1 : this.wave,
        score: between ? this.score : this.waveStartScore,
        lives: p.lives,
        talents: this.runTalents,
        noShield: between ? this.curseNext : this.noShieldWave,
        asked: [...this.quizAsked],
        boon: between ? this.pendingBoon : null,
      };
      if (this.hardcore) d.run.hardcore = true;
    }
    this.save.commit();
  }

  /**
   * Leaving a wave in play (pause menu: Main menu, Restart wave, Exit) costs a life, so a wave going
   * badly can't be escaped for free. With no life left the run ends: Game Over (returns false).
   * Cheat mode and leaving between waves cost nothing.
   */
  leaveWave(): boolean {
    if (this.scene !== 'play' || this.cheatMode || (this.phase !== 'intro' && this.phase !== 'combat')) return true;
    const p = this.player;
    p.lives = Math.max(0, p.lives - 1);
    if (p.lives > 0) {
      this.saveRun();
      return true;
    }
    this.paused = false;
    this.stakeLost += this.stake; // All or Nothing: gone
    this.stake = 0;
    this.gameOver();
    return false;
  }

  /** Pause menu "Main menu": the run is kept (Play continues it), for a life if a wave is in play. */
  leaveToTitle(): void {
    if (this.leaveWave()) this.toTitle();
  }

  /** Pause menu "Restart wave": the wave starts over, for a life. */
  restartWave(): void {
    if (!this.leaveWave()) return;
    const hardcore = this.hardcore;
    this.toTitle();
    this.startRun(hardcore); // cheat mode keeps no run: say again whether it was Hardcore
  }

  /**
   * Progress from a backup (Player ID & backup → Restore): replaces this device's progress and
   * player ID; the device's settings stay. Back to the title screen.
   */
  restoreSave(next: SaveData): void {
    const settings = { ...this.save.real.settings };
    this.save.replace({ ...next, settings });
    this.save.commit();
    this.cloud.markSynced();
    this.save.commit();
    this.refreshStats();
    this.ui.showTitle();
  }

  /** Wipe progress (talents, upgrades, weapons, best score) and return to the title screen. */
  resetProgress(): void {
    this.toTitle();
    this.runRedeemed = 0;
    this.runTalents = 0;
    this.stake = 0;
    this.stakeLost = 0;
    this.score = 0;
    this.wave = 0;
    this.save.reset();
    this.refreshStats();
    this.player.resetForRun(this.stats, this.save.data.weapons.equipped, this.worldH);
    this.ui.showTitle();
  }

  pause(): void {
    if (this.scene !== 'play' || this.paused) return;
    if (this.phase === 'tally' || this.phase === 'quiz' || this.phase === 'over' || this.phase === 'dying') return;
    this.paused = true;
    this.input.enabled = false;
    this.input.reset();
    if (this.player.charging) {
      this.audio.chargeStop();
      this.player.cancelCharge();
    }
    this.audio.beamStop();
    this.save.commitIfDirty();
    this.ui.showPause();
  }

  resume(): void {
    if (!this.paused) return;
    this.paused = false;
    this.input.enabled = true;
    this.input.reset();
    this.audio.resume();
    if (this.player.beam) this.audio.beamStart();
    this.ui.showHud(true);
  }

  continueAfterTally(): void {
    if (this.phase !== 'tally') return;
    this.input.enabled = true;
    this.nextWave();
  }

  // -------------------------------------------------------------------------
  // update
  // -------------------------------------------------------------------------

  update(rawDt: number): void {
    this.t += rawDt;
    this.input.update(rawDt);
    this.bg.speed += (1 - this.bg.speed) * Math.min(1, rawDt * 1.5);
    this.bg.update(rawDt);
    this.flash = Math.max(0, this.flash - rawDt * 2.2);
    this.shakeMag = Math.max(0, this.shakeMag - rawDt * 40);

    if (this.scene === 'title') {
      this.updateTitle(rawDt);
      return;
    }
    if (this.paused) return;

    let dt = rawDt;
    if (this.hitstop > 0) {
      this.hitstop -= rawDt;
      dt *= 0.08;
    }
    if (this.phase === 'dying') dt *= 0.35;
    this.phaseT += rawDt;
    if (this.banner) {
      this.banner.t += rawDt;
      if (this.banner.t >= this.banner.dur) this.banner = null;
    }
    this.noLightT = Math.max(0, this.noLightT - rawDt);

    const controls = this.controlsActive;
    this.input.enabled = controls;
    this.player.update(this, dt, controls);
    if (this.input.consumeSpecials() > 0 && controls) this.useSpecial();
    this.updateSkyfire(dt);
    if (this.tutorial.active && Math.abs(this.player.vx) > 30) this.tutorial.moved += dt;

    updateEnemies(this, dt);
    if (this.calf) {
      this.calf.update(this, dt);
      if (!this.calf.alive) this.calf = null;
    }
    if (this.scroll) {
      this.scroll.update(this, dt);
      if (this.scroll && !this.scroll.alive) this.scroll = null;
    }
    if (this.shockwaves.length) {
      for (const w of this.shockwaves) w.update(this, dt);
      this.shockwaves = this.shockwaves.filter((w) => w.alive);
    }
    if (this.boss) this.boss.update(this, dt);
    updateBeam(this, dt);
    updateShots(this, dt);
    updateDarts(this, dt);
    updateBeamFx(this, dt);
    updatePickups(this, dt);
    this.parts.update(dt);
    this.floats.update(dt);
    this.rings.update(dt);
    this.souls.update(dt);

    switch (this.phase) {
      case 'intro':
        if (this.phaseT > (this.boss ? 2.6 : 1.9)) {
          this.phase = 'combat';
          this.phaseT = 0;
        }
        break;
      case 'combat': {
        this.timers(dt);
        const alive = this.enemies.reduce((n, e) => n + (e.alive ? 1 : 0), 0);
        if (!this.boss && this.formation.total > 0) {
          this.audio.setIntensity(clamp(0.25 + 0.55 * (1 - alive / this.formation.total) + Math.min(0.2, this.wave * 0.025), 0, 1));
        }
        this.checkCleared();
        break;
      }
      case 'cleared':
        if (this.phaseT > 2.4 && this.pickups.length === 0) this.toTally();
        else if (this.phaseT > 4) this.toTally();
        break;
      case 'dying':
        if (this.phaseT > 1.8) this.gameOver();
        break;
    }
  }

  private timers(dt: number): void {
    if (!this.scrollSpawned) {
      this.scrollT -= dt;
      if (this.scrollT <= 0) {
        this.scrollSpawned = true;
        const sc = new Scroll(this.worldH);
        this.scroll = sc;
        this.audio.play('calfAppear', { pitch: 1.6, volume: 0.6 });
        this.floats.add(sc.x < WORLD_W / 2 ? 60 : WORLD_W - 60, sc.y - 22, T.scrollName, '#ffe6a0', 9, 1.6);
      }
    }
    if (!this.boss) {
      this.calfT -= dt;
      if (this.calfT <= 0 && !this.calf && !this.calfDown) {
        this.calf = new Calf(this.spec.hpMul);
        this.calfT = rand(20, 30);
        this.audio.play('calfAppear');
      }
    }
    this.mannaT -= dt;
    if (this.mannaT <= 0) {
      this.mannaT = rand(14, 22);
      spawnPickup(this, randomGift(this), rand(30, WORLD_W - 30), -16);
    }
  }

  private titleT = 0;
  private updateTitle(dt: number): void {
    this.titleT += dt;
    const p = this.player;
    p.x = WORLD_W / 2 + Math.sin(this.titleT * 0.7) * 40;
    p.y = this.worldH * 0.62 + Math.sin(this.titleT * 1.6) * 6;
    p.vx = Math.cos(this.titleT * 0.7) * 28;
    p.visible = true;
    p.update(this, dt, false);
    p.x = WORLD_W / 2 + Math.sin(this.titleT * 0.7) * 40;
    if (Math.random() < dt * 3) {
      this.parts.spawn(rand(0, WORLD_W), rand(0, this.worldH), rand(-5, 5), rand(-20, -5), chance(0.5) ? 'gold' : 'white', rand(2, 4), rand(1, 2), 0.2);
    }
    this.parts.update(dt);
  }

  // -------------------------------------------------------------------------
  // specials (Armory, one kind per wave, up to two charges; both sticks tapped at once)
  // -------------------------------------------------------------------------

  /**
   * A special can be fired now: one is bought for this wave with a charge left, and the wave is on.
   * Only then does the stick gesture (both tapped at once) count (Input.specialReady).
   */
  get specialReady(): boolean {
    const id = this.special;
    if (!id || id === 'allin' || this.specialLeft <= 0 || !this.player.visible) return false; // All or Nothing works by itself
    return this.phase === 'intro' || this.phase === 'combat';
  }

  /**
   * Fires one charge of the special bought for this wave. A timed one fired while it still runs
   * adds its full time to what is left, so no charge is wasted.
   */
  useSpecial(): void {
    const id = this.special;
    const p = this.player;
    if (!id || !this.specialReady) return;
    this.specialLeft--;
    const def = specialDef(id);
    const time = (p.special?.id === id ? p.special.t : 0) + def.dur;
    haptic('heavy');
    this.floats.add(p.x, p.y - 48, T.specials[id].name, '#ffe08a', 13, 1.4);
    switch (id) {
      case 'jar':
        p.energy = p.stats.maxEnergy;
        this.audio.play('specialJar');
        this.rings.add(p.x, p.y - 2, 8, 40, 0.45, 'rgba(255,214,110,1)', 3);
        this.parts.burst(p.x, p.y - 6, 22, 'gold', { speed: 150, size: 6, life: 0.55 });
        break;
      case 'skyfire':
        this.skyfire();
        break;
      case 'tower':
        p.special = { id, t: time, dur: time };
        this.audio.play('specialTower');
        this.rings.add(p.x, p.y - 2, 10, 46, 0.5, 'rgba(255,226,150,1)', 4);
        this.parts.burst(p.x, p.y, 24, 'gold', { speed: 170, size: 6, life: 0.6 });
        break;
      case 'samson':
        p.special = { id, t: time, dur: time };
        this.audio.play('specialSamson');
        this.shakeIt(6);
        this.rings.add(p.x, p.y - 4, 8, 50, 0.45, 'rgba(255,150,70,1)', 4);
        this.parts.burst(p.x, p.y, 26, 'orange', { speed: 190, size: 6, life: 0.55 });
        break;
      case 'mirror': {
        p.special = { id, t: time, dur: time };
        this.audio.play('specialMirror');
        const mx = WORLD_W - p.x;
        this.rings.add(mx, p.y, 8, 44, 0.45, 'rgba(150,240,255,1)', 3);
        this.parts.burst(mx, p.y, 24, 'cyan', { speed: 160, size: 6, life: 0.55 });
        break;
      }
    }
  }

  /**
   * Fire from Heaven: all enemy fire and blast waves burn up at once, and a column of fire falls
   * on every enemy on screen, one by one. Each strike burns its enemy up or leaves it at a random
   * 0–10 % of its health; wards break outright. Bosses are untouched; their fire is not.
   */
  private skyfire(): void {
    this.audio.play('specialFire');
    this.shakeIt(8);
    for (const e of this.enemies) {
      if (!e.alive || e.y < -12) continue;
      const left = chance(SKYFIRE_KILL_CHANCE) ? 0 : rand(0, SKYFIRE_LEFT_MAX) * e.maxHp;
      this.fireFx.push({ e, x: e.x, y: e.y + e.hh * 0.5, t: 0, delay: rand(0, SKYFIRE_SPREAD), left, hit: false });
    }
    this.quenchSky();
  }

  private updateSkyfire(dt: number): void {
    if (!this.fireFx.length) return;
    let raining = false;
    for (const f of this.fireFx) {
      f.t += dt;
      if (f.hit) continue;
      if (f.e.alive) {
        // the column follows its enemy until it lands
        f.x = f.e.x;
        f.y = f.e.y + f.e.hh * 0.5;
      }
      if (f.t >= f.delay + FIRE_FALL) {
        f.hit = true;
        this.skyStrike(f);
      } else raining = true;
    }
    // while the fire falls, no enemy shot gets through
    if (raining) this.quenchSky();
    this.fireFx = this.fireFx.filter((f) => f.t < f.delay + FIRE_FALL + FIRE_BURN);
  }

  private quenchSky(): void {
    for (const d of this.darts) if (d.alive) this.quenchDart(d, true);
    if (this.shockwaves.length) this.shockwaves = [];
  }

  private skyStrike(f: FireStrike): void {
    const e = f.e;
    this.shakeIt(3);
    this.parts.burst(f.x, f.y, 10, 'orange', { speed: 120, size: 6, life: 0.5 });
    if (!e.alive) return; // already redeemed: the fire hits empty sky
    const pan = (e.x / WORLD_W) * 1.2 - 0.6;
    if (e.ward > 0) {
      e.ward = 0;
      e.wardT = 0;
      this.parts.burst(e.x, e.y, 10, 'purple', { speed: 140, size: 5, life: 0.4 });
      this.audio.play('shieldBreak', { pitch: 0.75, volume: 0.45, pan });
    }
    const dmg = e.hp - f.left;
    if (dmg <= 0) return; // already weaker than the fire leaves it
    this.skyStriking = true;
    try {
      this.hitEnemy(e, dmg, e.x, e.y);
    } finally {
      this.skyStriking = false;
    }
  }

  /**
   * Two by Two: runs the mirrored Dove's firing. Its shots deal full damage but count neither
   * for accuracy nor for the combo.
   */
  mirrorFire(fn: () => void): void {
    const from = this.shots.length;
    const shots = this.ws.shots;
    this.mirrorFiring = true;
    try {
      fn();
    } finally {
      this.mirrorFiring = false;
    }
    for (let i = from; i < this.shots.length; i++) this.shots[i].counted = false;
    this.ws.shots = shots;
  }

  private drawFireFx(ctx: CanvasRenderingContext2D): void {
    if (!this.fireFx.length) return;
    ctx.globalCompositeOperation = 'lighter';
    for (const f of this.fireFx) {
      const local = f.t - f.delay;
      if (local <= 0) continue;
      // the column falls fast, then burns out
      const reach = Math.min(1, local / FIRE_FALL);
      const k = Math.max(0, local - FIRE_FALL) / FIRE_BURN;
      const y1 = -20 + (f.y + 20) * reach;
      const a = (1 - k) * (1 - k);
      const w = 9 * (1 - k * 0.5);
      const grad = ctx.createLinearGradient(0, -20, 0, y1);
      grad.addColorStop(0, 'rgba(255,90,20,0)');
      grad.addColorStop(0.6, 'rgba(255,140,40,0.55)');
      grad.addColorStop(1, 'rgba(255,230,150,1)');
      ctx.globalAlpha = a;
      ctx.fillStyle = grad;
      ctx.fillRect(f.x - w, -20, w * 2, y1 + 20);
      const s = 20 * (0.6 + reach * 0.6);
      ctx.drawImage(S.glow.orange.c, f.x - s, y1 - s, s * 2, s * 2);
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  }

  // -------------------------------------------------------------------------
  // cheat mode (for testing; the save is locked meanwhile)
  // -------------------------------------------------------------------------

  /**
   * A tap on the title screen's background. CHEAT_TAPS in a row, each on the next note of the
   * title melody, open cheat mode. Returns the taps in a row so far (0: off the beat).
   */
  titleTap(timeStamp: number): number {
    if (this.cheatMode) return 0;
    const heard = this.audio.heardTime(timeStamp);
    if (heard === null) return 0;
    const n = this.tapAlong.tap(heard, this.audio.melodyOnsets());
    if (n >= CHEAT_TAPS) this.enterCheats();
    return n;
  }

  /** A moment after a title tap: a tap ahead of its note counts once the note is scheduled. */
  titleRecheck(): void {
    if (this.cheatMode || this.scene !== 'title') return;
    if (this.tapAlong.check(this.audio.melodyOnsets()) >= CHEAT_TAPS) this.enterCheats();
  }

  private enterCheats(): void {
    if (this.cheatMode) return;
    this.save.lock();
    this.cheats = { ...NO_CHEATS };
    this.audio.play('waveClear');
    haptic('success');
    this.ui.showCheats(true);
  }

  /** Back to the real save, as it was when cheat mode began (settings changes are kept). */
  leaveCheats(): void {
    this.cheats = { ...NO_CHEATS };
    this.save.unlock();
    this.refreshStats();
    this.ui.showTitle();
  }

  setCheat(key: 'rich' | 'invincible' | 'skip', on: boolean): void {
    if (!this.cheatMode) return;
    this.cheats[key] = on;
    if (key === 'rich') this.save.data.talents = on ? CHEAT_RICH : this.save.real.talents;
  }

  /** Cheat: the wave, or its boss, is won on the spot. */
  cheatClearWave(): void {
    if (!this.cheatMode || this.scene !== 'play') return;
    if (this.phase !== 'intro' && this.phase !== 'combat') return;
    const b = this.boss;
    if (b) {
      if (!b.alive || b.dying > 0) return;
      b.entering = false;
      b.hp = 0;
      this.bossDefeated(b);
      return;
    }
    this.fireFx.length = 0;
    for (const e of this.enemies) if (e.alive) this.redeemEnemy(e, false);
    for (const d of this.darts) if (d.alive) this.quenchDart(d, true);
    this.shockwaves = [];
    this.waveCleared();
  }

  // -------------------------------------------------------------------------
  // combat events
  // -------------------------------------------------------------------------

  hitEnemy(e: Enemy, dmg: number, x: number, y: number, continuous = false): void {
    if (!e.alive) return;
    e.wardT = 0; // any hit postpones ward regeneration
    if (e.ward > 0) {
      const absorbed = Math.min(e.ward, dmg);
      e.ward -= absorbed;
      dmg -= absorbed;
      e.wardFlash = 0.1;
      if (e.ward <= 0.001) {
        e.ward = 0;
        this.parts.burst(e.x, e.y, 14, 'purple', { speed: 150, size: 5, life: 0.45 });
        this.rings.add(e.x, e.y, Math.max(e.hw, e.hh) + 4, Math.max(e.hw, e.hh) + 18, 0.3, 'rgba(200,140,255,1)', 2);
        this.audio.play('shieldBreak', { pitch: 0.75, volume: 0.55, pan: (x / WORLD_W) * 1.2 - 0.6 });
      } else if (!continuous || Math.random() < 0.15) {
        this.parts.burst(x, y, 4, 'purple', { speed: 90, size: 4, life: 0.25 });
        this.audio.play('shieldBlock', { pitch: 0.7, volume: 0.45, pan: (x / WORLD_W) * 1.2 - 0.6 });
      }
      if (dmg <= 0.0001) return;
    }
    e.hp -= dmg;
    e.flash = 0.07;
    if (e.hp <= 0.001) {
      this.redeemEnemy(e, true);
    } else if (!continuous || Math.random() < 0.15) {
      this.parts.burst(x, y, continuous ? 2 : 5, 'white', { speed: 90, size: 4, life: 0.25 });
      this.audio.play('enemyHit', { pan: (x / WORLD_W) * 1.2 - 0.6 });
    }
  }

  redeemEnemy(e: Enemy, byPlayer: boolean): void {
    if (!e.alive) return;
    e.alive = false;
    if (e.type === 'brimstone' && byPlayer && this.phase === 'combat' && !this.skyStriking) {
      // the Brimstone bursts: a ring of fire sweeps the screen
      this.shockwaves.push(new Shockwave(e.x, e.y, this.worldH));
      this.parts.burst(e.x, e.y, 30, 'orange', { speed: 230, size: 8, life: 0.7 });
      this.audio.play('spear', { pitch: 0.7 });
      this.shakeIt(6);
      haptic('medium');
    }
    const big = e.type === 'idol' || e.type === 'serpent';
    // darkness dissolves into light
    this.parts.burst(e.x, e.y, 6, 'smoke', { speed: 50, size: 12, life: 0.7, size1: 4 });
    this.parts.burst(e.x, e.y, big ? 22 : 14, 'gold', { speed: big ? 190 : 150, size: 6, life: 0.6 });
    this.parts.burst(e.x, e.y, 6, 'white', { speed: 90, size: 7, life: 0.35 });
    this.rings.add(e.x, e.y, 3, big ? 34 : 24, 0.3, 'rgba(255,236,180,1)', 2);
    this.souls.add(e.x, e.y);
    this.audio.play(big ? 'redeemBig' : 'redeem', {
      pitch: 1 + Math.min(this.combo, 24) * 0.025,
      pan: (e.x / WORLD_W) * 1.2 - 0.6,
    });
    if (big) haptic('light');
    if (byPlayer) {
      const diving = e.state === 'dive' || e.state === 'free';
      this.addScore(e.score * (diving ? 2 : 1) * (e.blessed ? 2 : 1), e.x, e.y);
      this.ws.redeemed++;
      this.runRedeemed++;
      if (e.blessed) {
        spawnPickup(this, randomGift(this), e.x, e.y, true);
        this.audio.play('powerup', { volume: 0.5, pitch: 1.3 });
      }
      if (chance(COIN_CHANCE[e.type])) spawnPickup(this, chance(e.type === 'idol' ? 0.3 : 0.08) ? 'gold' : 'silver', e.x, e.y, true);
    }
    if (big) this.hitstop = 0.03;
  }

  hitCalf(dmg: number, x: number, y: number, continuous = false): void {
    const c = this.calf;
    if (!c || !c.alive) return;
    c.hp -= dmg;
    c.flash = 0.07;
    if (!continuous || Math.random() < 0.2) {
      this.audio.play('calfHit');
      this.parts.burst(x, y, 6, 'gold', { speed: 120, size: 5, life: 0.3 });
    }
    if (c.hp <= 0) {
      c.alive = false;
      this.calfDown = true;
      const pts = pick([100, 150, 200, 300]) * (1 + this.spec.cycle);
      this.score += pts;
      this.floats.add(c.x, c.y + 8, `${pts}`, '#ffd24a', 15, 1.3);
      this.parts.burst(c.x, c.y, 40, 'gold', { speed: 240, size: 8, life: 0.9 });
      this.parts.burst(c.x, c.y, 12, 'white', { speed: 140, size: 8, life: 0.5 });
      this.rings.add(c.x, c.y, 6, 60, 0.5, 'rgba(255,220,120,1)', 4);
      this.audio.play('calfRedeem');
      haptic('success');
      this.shakeIt(5);
      const coins = randInt(4, 7);
      for (let i = 0; i < coins; i++) spawnPickup(this, 'silver', c.x + rand(-10, 10), c.y, true);
      spawnPickup(this, 'gold', c.x, c.y, true);
      if (this.arcade) spawnPickup(this, randomGift(this), c.x, c.y, true);
      else this.calfBlessing(c.x, c.y);
      this.calf = null;
    }
  }

  hitBoss(dmg: number, x: number, y: number, continuous = false): void {
    const b = this.boss;
    if (!b || !b.alive || b.entering || b.dying > 0) return;
    const res = b.takeDamage(this, dmg);
    if (res === 'immune') {
      // changing phase: the light glances off
      this.bossBlock(x, y, continuous);
      return;
    }
    b.flashHit();
    if (!continuous || Math.random() < 0.2) {
      this.parts.burst(x, y, 6, 'gold', { speed: 140, size: 5, life: 0.3 });
      this.audio.play('bossHit', { pitch: rand(0.9, 1.1) });
      haptic('selection');
    }
    if (res === 'phase') {
      this.bossPhaseBreak(b);
    } else if (res === 'dead') {
      this.bossDefeated(b);
    }
  }

  /** The final blow: the boss starts dying; its minions and its fire go with it. */
  private bossDefeated(b: Boss): void {
    b.dying = 2.2;
    this.addScore(2000 * (1 + this.spec.cycle), b.x, b.y, false);
    this.audio.play('bossDefeat');
    haptic('success');
    this.shakeIt(10);
    this.flashIt(0.6, '255,250,230'); // the one full-screen flash: the final blow
    this.player.beam = null;
    this.audio.beamStop();
    for (const d of this.darts) if (d.alive) this.quenchDart(d, true);
    this.shockwaves = [];
    for (const e of this.enemies) if (e.alive) this.redeemEnemy(e, true);
  }

  /**
   * A boss lost a phase: a breather (incoming fire is quenched), a gift, and the next phase's title.
   * The boss is untouchable for its short transition.
   */
  private bossPhaseBreak(b: Boss): void {
    const n = b.phase; // the new phase (0-based)
    this.addScore(500 * (1 + this.spec.cycle), b.x, b.y, false);
    this.audio.play('bossDefeat', { volume: 0.55, pitch: 1.3 });
    this.shakeIt(9);
    haptic('heavy');
    for (const d of this.darts) if (d.alive) this.quenchDart(d, true);
    this.shockwaves = [];
    this.rings.add(b.x, b.y, 10, 130, 0.7, 'rgba(255,230,170,1)', 5);
    this.parts.burst(b.x, b.y, 36, 'gold', { speed: 240, size: 8, life: 0.8 });
    // a gift per phase (every second one for bosses with many phases)
    if (b.phaseCount <= 3 || n % 2 === 0) spawnPickup(this, randomGift(this), b.x, b.y + 16, true);
    const titles = T.bosses[b.kind].phases;
    const title = titles[n - 1] ?? T.bossPhase(roman(n + 1));
    this.setBanner(title, { sub: T.bossPhase(roman(n + 1)), color: '#ffb48a', dur: 2 });
  }

  bossBlock(x: number, y: number, quiet = false): void {
    this.parts.burst(x, y, quiet ? 2 : 5, 'orange', { speed: 120, size: 4, life: 0.25, angle: Math.PI, spread: 2 });
    if (!quiet) this.audio.play('enemyHit', { pitch: 0.6, volume: 0.6 });
  }

  onBossGone(b: Boss): void {
    const n = 12 + 4 * this.spec.cycle;
    for (let i = 0; i < n; i++) spawnPickup(this, i < 3 ? 'gold' : 'silver', b.x + rand(-40, 40), b.y + rand(-20, 20), true);
    spawnPickup(this, randomGift(this), b.x - 20, b.y, true);
    spawnPickup(this, randomGift(this), b.x + 20, b.y, true);
    this.parts.burst(b.x, b.y, 80, 'gold', { speed: 320, size: 10, life: 1.3 });
    this.parts.burst(b.x, b.y, 40, 'white', { speed: 220, size: 9, life: 0.9 });
    this.rings.add(b.x, b.y, 10, 200, 1, 'rgba(255,240,200,1)', 6);
    for (let i = 0; i < 6; i++) this.souls.add(b.x + rand(-40, 40), b.y + rand(-20, 20));
    this.shakeIt(14);
    const fallen = T.bosses[b.kind].fallen;
    this.setBanner(T.waveCleared, { verse: fallen, color: '#ffe3a3', dur: 3.6 });
    this.boss = null;
    this.bg.boss = 0;
    this.waveCleared();
    this.phaseT = -1.2; // linger a little longer on the fallen verse
  }

  /** A falling powerup was hit by the Dove's own shot. */
  destroyPickup(k: Pickup): void {
    if (!k.alive) return;
    k.alive = false;
    const col = pickupColor(k.kind);
    this.parts.burst(k.x, k.y, 16, 'white', { speed: 160, size: 5, life: 0.45 });
    this.parts.burst(k.x, k.y, 6, 'smoke', { speed: 50, size: 8, life: 0.5, size1: 2 });
    this.rings.add(k.x, k.y, 4, 28, 0.35, col, 2.5);
    const coin = k.kind === 'silver' || k.kind === 'gold';
    this.floats.add(k.x, k.y - 14, coin ? T.pickupLost : `${T.pickups[k.kind]} · ${T.pickupLost}`, '#ffb0a0', coin ? 8.5 : 9.5, coin ? 0.8 : 1.1);
    this.audio.play('shieldBreak', { pitch: 1.35, volume: 0.6 });
    haptic('light');
  }

  /** Stone dust when something strikes a Rock of Refuge. */
  rockHit(x: number, y: number, big: boolean, quiet = false): void {
    this.parts.burst(x, y, big ? 10 : 5, 'dust', { speed: big ? 80 : 50, size: big ? 6 : 4, life: 0.45, size1: 1.5 });
    this.parts.burst(x, y, big ? 5 : 2, 'gold', { speed: 90, size: 3, life: 0.25 });
    if (!quiet) this.audio.play('enemyHit', { pitch: big ? 0.42 : 0.55, volume: big ? 0.7 : 0.4 });
    if (big) this.shakeIt(2);
  }

  quenchDart(d: Dart, quiet = false): void {
    if (!d.alive) return;
    d.alive = false;
    const col = d.kind === 'water' ? 'cyan' : d.kind === 'shard' ? 'dust' : 'orange';
    this.parts.burst(d.x, d.y, quiet ? 4 : 7, col, { speed: 90, size: 4, life: 0.3 });
    this.parts.burst(d.x, d.y, 3, 'smoke', { speed: 30, size: 7, life: 0.4 });
    if (!quiet) this.audio.play('shieldBlock', { volume: 0.35, pitch: 1.4 });
  }

  damagePlayer(kind: 'dart' | 'spear' | 'collide' | 'invade' | 'blast', x: number, y: number): void {
    if (!this.playerVulnerable) return;
    const p = this.player;
    this.combo = 0;
    this.mult = 1;
    this.ws.damaged = true;
    if (p.shield > 0 && kind !== 'invade') {
      // a blast wave (Brimstone, the Great Image's stomp) tears away every shield charge at once
      const blast = kind === 'blast';
      p.shield = blast ? 0 : p.shield - 1;
      p.invuln = 0.75;
      p.shieldFlash = blast ? 0.45 : 0.25;
      this.audio.play(p.shield === 0 ? 'shieldBreak' : 'shieldBlock');
      haptic(blast ? 'heavy' : 'medium');
      this.rings.add(p.x, p.y, 20, blast ? 70 : 46, blast ? 0.55 : 0.4, 'rgba(120,190,255,1)', blast ? 4 : 3);
      this.parts.burst(x, y, blast ? 26 : 14, 'blue', { speed: blast ? 220 : 160, size: 6, life: 0.45 });
      if (p.shield === 0) this.floats.add(p.x, p.y - 34, T.shieldBroken, '#9fd0ff', 11, 1.1);
      this.shakeIt(blast ? 7 : 4);
      return;
    }
    p.lives--;
    p.invuln = 2.4;
    p.hitFlash = 0.3;
    this.audio.play('playerHit');
    haptic('error');
    this.shakeIt(12);
    this.parts.burst(p.x, p.y, 26, 'white', { speed: 200, size: 7, life: 0.7 });
    this.parts.burst(p.x, p.y, 18, 'red', { speed: 150, size: 6, life: 0.6 });
    p.weapon = p.equipped;
    p.buffs = { wings: 0, fire: 0, loaves: 0, manna: 0 };
    if (p.charging) this.audio.chargeStop();
    p.cancelCharge();
    if (p.beam) {
      p.beam = null;
      this.audio.beamStop();
    }
    if (p.lives <= 0) this.die();
    else this.saveRun(); // a life lost stays lost, even if the run is left and continued
  }

  invade(): void {
    if (this.phase !== 'combat') return;
    const f = this.formation;
    f.oyTarget = Math.max(66, f.oyTarget - 120);
    f.oy = Math.max(66, f.oy - 60);
    this.setBanner(T.darknessAdvances, { color: '#ff9a9a', dur: 1.8 });
    this.audio.play('invade');
    this.rings.add(this.player.x, this.player.y, 10, 260, 0.8, 'rgba(255,240,200,1)', 6);
    this.damagePlayer('invade', this.player.x, this.player.y);
  }

  collect(k: Pickup): void {
    const p = this.player;
    const T2 = T.pickups;
    let color = '#fff3c4';
    let label: string | null = null;
    switch (k.kind) {
      case 'silver':
        this.addTalents(1);
        this.audio.play('coin', { pitch: rand(0.97, 1.05) });
        haptic('selection');
        this.parts.burst(k.x, k.y, 6, 'gold', { speed: 80, size: 4, life: 0.35 });
        this.floats.add(k.x, k.y - 10, '+1', '#e9eef7', 9, 0.6);
        return;
      case 'gold':
        this.addTalents(5);
        this.audio.play('coinBig');
        haptic('light');
        this.parts.burst(k.x, k.y, 12, 'gold', { speed: 110, size: 5, life: 0.45 });
        this.floats.add(k.x, k.y - 10, '+5', '#ffd24a', 11, 0.8);
        return;
      case 'manna':
        p.energy = p.stats.maxEnergy;
        p.applyBuff('manna', this.arcade);
        color = '#fff0c8';
        break;
      case 'shield':
        if (this.noShieldWave) {
          // the shield stays broken for this wave
          this.addScore(100, k.x, k.y, false);
          label = T.shieldLocked;
          color = '#ff9aa6';
          break;
        }
        if (p.shield < p.stats.maxShield) p.shield++;
        else this.addScore(100, k.x, k.y, false);
        p.shieldFlash = 0.3;
        color = '#9fd0ff';
        break;
      case 'wings':
        p.applyBuff('wings', this.arcade);
        color = '#c8f4ff';
        break;
      case 'fire':
        p.applyBuff('fire', this.arcade);
        p.burst = Math.min(p.burst + 2, p.maxBurst);
        color = '#ffb070';
        break;
      case 'loaves':
        p.applyBuff('loaves', this.arcade);
        color = '#f0c890';
        break;
      case 'grace':
        // Hardcore: one life, always (Grace doesn't fall there; one already falling gives points)
        if (this.hardcore) this.addScore(100, k.x, k.y, false);
        else p.lives = Math.min(p.lives + 1, 9);
        color = '#ff9ab8';
        this.audio.play('lifeUp');
        break;
      default: {
        const w = weaponOf(k.kind) as WeaponId;
        // the laser is too strong to keep: a laser capsule lasts LASER_CAPSULE_TIME seconds;
        // other capsules last until the wave ends (standard) or a life is lost (arcade)
        const time = w === 'laser' ? LASER_CAPSULE_TIME : WAVE_LONG;
        if (w === p.weapon && w === p.equipped) this.addScore(150, k.x, k.y, false);
        else if (w === p.weapon) {
          p.weaponT = time;
          p.weaponMax = time;
        } else {
          if (p.charging) this.audio.chargeStop();
          p.cancelCharge();
          if (p.beam) {
            p.beam = null;
            this.audio.beamStop();
          }
          p.weapon = w;
          p.weaponT = time;
          p.weaponMax = time;
        }
        if (w === 'laser' && w !== p.equipped) label = `${T2[k.kind]} · ${LASER_CAPSULE_TIME}s`;
        color = '#bff6ff';
        this.audio.play('weaponPickup');
      }
    }
    if (k.kind !== 'grace' && !k.kind.startsWith('w_')) this.audio.play('powerup');
    haptic('light');
    this.floats.add(p.x, p.y - 36, label ?? T2[k.kind], color, 11, 1.2);
    this.rings.add(p.x, p.y, 8, 40, 0.4, color, 3);
    this.parts.burst(p.x, p.y - 6, 16, 'gold', { speed: 140, size: 5, life: 0.5 });
  }

  onHit(): void {
    if (this.mirrorFiring) return;
    this.ws.hits++;
    this.combo++;
    const m = Math.min(5, 1 + Math.floor(this.combo / 8));
    if (m > this.mult) {
      this.mult = m;
      this.floats.add(this.player.x, this.player.y - 44, T.combo(m), '#ffd36a', 12, 1);
      this.audio.play('uiTap', { pitch: 1 + m * 0.15 });
    }
  }

  onMiss(): void {
    if (this.mirrorFiring) return;
    this.combo = 0;
    this.mult = 1;
  }

  addScore(base: number, x: number, y: number, useMult = true): void {
    const pts = Math.round(base * (useMult ? this.mult : 1));
    this.score += pts;
    this.floats.add(x, y - 6, `+${pts}`, this.mult > 1 && useMult ? '#ffd36a' : '#fff3c4', this.mult > 2 ? 11 : 9, 0.7);
  }

  /**
   * Talents into the purse, up to TALENT_CAP: what doesn't fit becomes score (TALENT_SCORE points
   * each). `tally`: counted as this wave's Talents earned. Returns what went into the purse.
   */
  addTalents(n: number, tally = true): number {
    const d = this.save.data;
    const kept = Math.max(0, Math.min(n, TALENT_CAP - d.talents));
    const over = n - kept;
    d.talents += kept;
    d.lifetimeTalents += n;
    this.runTalents += kept;
    if (tally) {
      this.ws.talents += kept;
      this.ws.earned += n;
    }
    if (over > 0) {
      this.score += over * TALENT_SCORE;
      this.ws.overflow += over;
    }
    this.save.markDirty();
    return kept;
  }

  /** The wave the next special is bought for: the next one in a run, else the one Play starts at. */
  upcomingWave(): number {
    if (this.scene === 'play' && this.phase !== 'over') return this.wave + 1;
    if (this.cheatMode) return clamp(Math.round(this.cheats.startWave), 1, CHEAT_MAX_WAVE);
    return this.save.data.run?.wave ?? 1;
  }

  noLight(): void {
    if (this.noLightT > 0) return;
    this.noLightT = 0.7;
    this.audio.play('shootEmpty');
    haptic('warning');
    this.floats.add(this.player.x, this.player.y - 34, T.noLight, '#ffb0a0', 10, 0.8);
  }

  shakeIt(m: number): void {
    this.shakeMag = Math.max(this.shakeMag, m);
  }

  /** Full-screen flash. Only a boss's final blow uses it, and only while the Flashes setting is on. */
  flashIt(a: number, color: string): void {
    if (!this.save.data.settings.flashes) return;
    if (a > this.flash) {
      this.flash = a;
      this.flashColor = color;
    }
  }

  setBanner(title: string, o: { sub?: string; verse?: Verse; hint?: string; warn?: boolean; color?: string; dur?: number } = {}): void {
    this.banner = { title, sub: o.sub, verse: o.verse, hint: o.hint, warn: o.warn, color: o.color ?? '#ffe3a3', t: 0, dur: o.dur ?? 2.5 };
  }

  // -------------------------------------------------------------------------
  // render
  // -------------------------------------------------------------------------

  render(): void {
    const ctx = this.ctx;
    const L = this.L;
    ctx.setTransform(L.dpr, 0, 0, L.dpr, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    this.bg.draw(ctx, L);

    const sx = this.shakeMag > 0 ? rand(-this.shakeMag, this.shakeMag) * 0.5 : 0;
    const sy = this.shakeMag > 0 ? rand(-this.shakeMag, this.shakeMag) * 0.5 : 0;
    const cam = this.camX;
    ctx.save();
    ctx.translate(L.play.x + sx, L.play.y + sy);
    ctx.scale(L.scale, L.scale);
    ctx.translate(-cam, 0);
    ctx.beginPath();
    ctx.rect(cam - 20, -8, L.viewW + 40, this.worldH + 8);
    ctx.clip();

    if (this.scene === 'title') {
      this.parts.draw(ctx);
      this.player.draw(ctx, this);
      ctx.restore();
      this.drawFlash();
      return;
    }

    this.souls.draw(ctx, this.t);
    this.bunkers.draw(ctx);
    drawPickups(ctx, this);
    drawEnemies(ctx, this);
    if (this.calf) this.calf.draw(ctx);
    if (this.scroll) this.scroll.draw(ctx);
    for (const w of this.shockwaves) w.draw(ctx);
    if (this.boss) this.boss.draw(ctx, this);
    drawShots(ctx, this);
    drawDarts(ctx, this);
    this.drawFireFx(ctx);
    this.player.draw(ctx, this);
    this.parts.draw(ctx);
    this.rings.draw(ctx);
    this.floats.draw(ctx, cam, cam + L.viewW);
    drawOffscreen(ctx, this, cam);
    ctx.restore();

    // banners and the boss bar stay put while the view pans
    ctx.save();
    ctx.translate(L.play.x + sx, L.play.y + sy);
    ctx.scale(L.scale, L.scale);
    drawPlayOverlay(ctx, this);
    ctx.restore();

    drawControls(ctx, this);
    drawHud(ctx, this);
    this.drawFlash();
  }

  private drawFlash(): void {
    if (this.flash <= 0) return;
    const ctx = this.ctx;
    ctx.globalAlpha = Math.min(1, this.flash);
    ctx.fillStyle = `rgb(${this.flashColor})`;
    ctx.fillRect(0, 0, this.L.cw, this.L.ch);
    ctx.globalAlpha = 1;
  }

  get shelteredText(): string {
    return T.sheltered;
  }

  /** Music of the current chapter (regular waves). */
  get stageMusic(): MusicTrack {
    return stageFor(Math.max(1, this.wave)).theme.music;
  }

  /** Sprite bank is ready (used by the overlay for previews). */
  get spritesReady(): boolean {
    return !!S;
  }
}
