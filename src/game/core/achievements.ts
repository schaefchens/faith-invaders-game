/**
 * Achievements: earned once, kept for good (they survive "Reset progress" and come with a backup).
 *
 * - Every boss defeated, and again each time it comes back stronger (Goliath on wave 5, 40, 75 …).
 * - Each weapon at its highest level; the Armor of God (Shield, Breastplate, Sandals, Sword) and the
 *   Faithful Steward at theirs; everything maxed; a full purse and bank; Hardcore unlocked; wave 100
 *   cleared in Hardcore.
 * - Firsts: a perfect wave, bank interest after a wave, All or Nothing won.
 * - Three for fun: opening the game, Game Over on wave 1, and bursting from holding a charge too long.
 *
 * The game only ever shows the ones earned (no list of what is still to get). None in cheat mode.
 */
import type { SaveData, UpgradeId, WeaponId } from '../../../native/protocol';
import { BANK_CAP, TALENT_CAP, UPGRADES, WEAPONS, WEAPON_MAX_LEVEL } from './balance';
import { T } from './i18n';
import { BOSS_ORDER, roman } from './stages';
import type { BossKind } from './types';

export type Tier = 'bronze' | 'silver' | 'gold' | 'platinum';
export const TIERS: readonly Tier[] = ['platinum', 'gold', 'silver', 'bronze'];

/** The achievements with a fixed id (bosses and weapons have ids of their own, see below). */
export type FixedAchievement =
  | 'hardcore100'
  | 'hardcore'
  | 'maxed'
  | 'rich'
  | 'armor'
  | 'steward'
  | 'perfect'
  | 'interest'
  | 'allin'
  | 'overcharge'
  | 'wave1'
  | 'start';

const FIXED: Record<FixedAchievement, Tier> = {
  hardcore100: 'platinum',
  hardcore: 'gold',
  maxed: 'gold',
  rich: 'gold',
  armor: 'gold',
  steward: 'silver',
  perfect: 'bronze',
  interest: 'bronze',
  allin: 'bronze',
  overcharge: 'bronze',
  wave1: 'bronze',
  start: 'bronze',
};
const FIXED_IDS = Object.keys(FIXED) as FixedAchievement[];

/** The Armor of God: these upgrades at their highest level earn one achievement together. */
const ARMOR_OF_GOD: readonly UpgradeId[] = ['shield', 'armor', 'sandals', 'sword'];

/** The boss of a boss wave, and the how-manieth time it is fought (1 on waves 5–35, 2 on 40–70 …). */
export function bossOfWave(wave: number): { kind: BossKind; round: number } | null {
  if (wave < 5 || wave % 5 !== 0) return null;
  const cycle = wave / 5 - 1;
  return { kind: BOSS_ORDER[cycle % BOSS_ORDER.length], round: Math.floor(cycle / BOSS_ORDER.length) + 1 };
}

/** The achievement for defeating the boss of a boss wave (null: no boss on that wave). */
export function bossAchievement(wave: number): string | null {
  const b = bossOfWave(wave);
  return b ? `boss-${b.kind}-${b.round}` : null;
}

function waveOfBoss(kind: BossKind, round: number): number {
  return 5 * ((round - 1) * BOSS_ORDER.length + BOSS_ORDER.indexOf(kind) + 1);
}

const weaponMaxed = (d: SaveData, id: WeaponId): boolean =>
  d.weapons.owned.includes(id) && (d.weapons.levels?.[id] ?? 0) >= WEAPON_MAX_LEVEL;
const upgradeMaxed = (d: SaveData, id: UpgradeId): boolean => {
  const u = UPGRADES.find((x) => x.id === id);
  return !!u && (d.upgrades[id] ?? 0) >= u.max;
};

/** The achievements the save's state qualifies for (what is maxed, full, unlocked). */
export function stateAchievements(d: SaveData): string[] {
  const out: string[] = [];
  for (const w of WEAPONS) if (weaponMaxed(d, w.id)) out.push(`weapon-${w.id}`);
  if (ARMOR_OF_GOD.every((id) => upgradeMaxed(d, id))) out.push('armor');
  if (upgradeMaxed(d, 'steward')) out.push('steward');
  if (UPGRADES.every((u) => upgradeMaxed(d, u.id)) && WEAPONS.every((w) => weaponMaxed(d, w.id))) out.push('maxed');
  if (d.talents >= TALENT_CAP && (d.bank ?? 0) >= BANK_CAP) out.push('rich');
  if (d.hardcoreUnlocked) out.push('hardcore');
  return out;
}

/**
 * For a save from before achievements: what it has clearly earned already (no fanfare for these).
 * Every wave below the best one reached was cleared, so were their bosses.
 */
export function earnedBefore(d: SaveData): string[] {
  const out = stateAchievements(d);
  const cleared = Math.max(d.bestWave - 1, (d.run?.wave ?? 1) - 1);
  for (let w = 5; w <= cleared; w += 5) out.push(bossAchievement(w) as string);
  return out;
}

/** Only well-formed ids: the fixed ones, `weapon-<id>`, `boss-<kind>-<round>`. */
export function isAchievement(id: string): boolean {
  if ((FIXED_IDS as string[]).includes(id)) return true;
  const w = /^weapon-([a-z]+)$/.exec(id);
  if (w) return WEAPONS.some((x) => x.id === w[1]);
  const b = /^boss-([a-z]+)-([1-9]\d{0,2})$/.exec(id);
  return !!b && (BOSS_ORDER as string[]).includes(b[1]);
}

export interface AchievementInfo {
  id: string;
  tier: Tier;
  name: string;
  desc: string;
  /** When it was earned (ms since 1970). */
  at: number;
  /** Sort key within its tier. */
  order: number;
}

/** Name, text and tier of an achievement (null for an unknown id). */
export function describe(id: string, at = 0): AchievementInfo | null {
  const fixed = FIXED_IDS.indexOf(id as FixedAchievement);
  if (fixed >= 0) {
    const t = T.ach.list[id as FixedAchievement];
    // the milestones lead; the firsts and the two for fun come after weapons and bosses
    const order = fixed < FIXED_IDS.indexOf('perfect') ? fixed : 10000 + fixed;
    return { id, tier: FIXED[id as FixedAchievement], name: t.name, desc: t.desc, at, order };
  }
  const w = /^weapon-([a-z]+)$/.exec(id);
  if (w) {
    const i = WEAPONS.findIndex((x) => x.id === w[1]);
    if (i < 0) return null;
    return { id, tier: 'silver', name: T.ach.weapon(T.weapons[WEAPONS[i].id].name), desc: T.ach.weaponDesc, at, order: 100 + i };
  }
  const b = /^boss-([a-z]+)-(\d+)$/.exec(id);
  if (b && (BOSS_ORDER as string[]).includes(b[1])) {
    const kind = b[1] as BossKind;
    const round = parseInt(b[2], 10);
    const wave = waveOfBoss(kind, round);
    // the later the wave, the rarer the trophy
    const tier: Tier = wave <= 20 ? 'bronze' : wave <= 50 ? 'silver' : 'gold';
    return {
      id,
      tier,
      name: round > 1 ? `${T.ach.boss[kind]} ${roman(round)}` : T.ach.boss[kind],
      desc: T.ach.bossDesc(wave),
      at,
      order: 200 + wave,
    };
  }
  return null;
}

/** The earned achievements, best first: by tier, then in a fixed order (bosses by wave). */
export function earnedList(d: SaveData): AchievementInfo[] {
  const out: AchievementInfo[] = [];
  for (const [id, at] of Object.entries(d.achievements ?? {})) {
    const a = describe(id, at);
    if (a) out.push(a);
  }
  return out.sort((a, b) => TIERS.indexOf(a.tier) - TIERS.indexOf(b.tier) || a.order - b.order);
}
