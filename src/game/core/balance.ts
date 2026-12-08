import type { SaveData, SpecialId, UpgradeId, WeaponId } from '../../../native/protocol';

/** The playfield is always 360 world units wide; its height depends on the screen. */
export const WORLD_W = 360;

export interface UpgradeDef {
  id: UpgradeId;
  base: number;
  max: number;
}

export const UPGRADES: readonly UpgradeDef[] = [
  { id: 'trumpets', base: 25, max: 6 },
  { id: 'sword', base: 25, max: 6 },
  { id: 'oil', base: 15, max: 6 },
  { id: 'sandals', base: 15, max: 6 },
  { id: 'shield', base: 20, max: 5 },
  { id: 'armor', base: 45, max: 3 },
  { id: 'crook', base: 12, max: 5 },
  { id: 'steward', base: 30, max: 5 },
];

export function upgradeCost(def: UpgradeDef, level: number): number {
  return Math.round(def.base * Math.pow(1.6, level));
}

export interface WeaponDef {
  id: WeaponId;
  cost: number;
  /** Damage multiplier for a tap shot. */
  dmg: number;
  /** Light cost multiplier. */
  cost_mul: number;
  /** Price of the first weapon upgrade; each further level costs ×1.7. */
  up: number;
  /** Charge-shot power multiplier at level 0 and at WEAPON_CLASSIC_LEVEL (linear in between). */
  charge: readonly [number, number];
  /** Charge power gained per level beyond WEAPON_CLASSIC_LEVEL (the Ray: its beam damage). */
  late: number;
}

/**
 * Weapons are bought in the Armory, then upgraded there level by level. A fresh weapon charges
 * at reduced power; the top level is the full strength, so the early waves don't fall to a
 * just-bought Ray of Glory. Light Bolts (the starter) only gain from their upgrades.
 */
export const WEAPONS: readonly WeaponDef[] = [
  { id: 'bolt', cost: 0, dmg: 1, cost_mul: 1, up: 20, charge: [1, 1.35], late: 0.08 },
  { id: 'scatter', cost: 60, dmg: 0.5, cost_mul: 1.1, up: 40, charge: [0.65, 1], late: 0.08 },
  { id: 'seekers', cost: 90, dmg: 0.8, cost_mul: 1.15, up: 55, charge: [0.65, 1], late: 0.08 },
  { id: 'laser', cost: 120, dmg: 0.9, cost_mul: 1.3, up: 80, charge: [0.55, 1], late: 0.15 },
];

export const weaponDef = (id: WeaponId): WeaponDef => WEAPONS.find((w) => w.id === id) ?? WEAPONS[0];

/** Upgrade levels per weapon (on top of the bought weapon, level 0). */
export const WEAPON_MAX_LEVEL = 9;
/** Levels 1–4 are the classic ones; levels 5–9 are late-game power with a perk at 5, 7 and 9. */
export const WEAPON_CLASSIC_LEVEL = 4;
/** Levels that unlock a weapon's perks (see PERKS in the docs and T.perks). */
export const PERK_LEVELS = [5, 7, 9] as const;
/** Price of levels 5–9, the same for every weapon. */
const LATE_UPGRADE_COST = [250, 350, 500, 700, 950];

export function weaponUpgradeCost(def: WeaponDef, level: number): number {
  if (level >= WEAPON_CLASSIC_LEVEL) return LATE_UPGRADE_COST[Math.min(level - WEAPON_CLASSIC_LEVEL, LATE_UPGRADE_COST.length - 1)];
  return Math.round(def.up * Math.pow(1.7, level));
}

/** Levels beyond the classic four. */
const lateLevels = (level: number): number => Math.max(0, level - WEAPON_CLASSIC_LEVEL);

/** Tap-shot damage multiplier of a weapon level: +6 % per level up to 4, then +10 % per level. */
export function tapMul(level: number): number {
  return 1 + 0.06 * Math.min(level, WEAPON_CLASSIC_LEVEL) + 0.1 * lateLevels(level);
}

/** Charge-shot power multiplier of a weapon level. */
export function chargeMul(def: WeaponDef, level: number): number {
  const f = Math.max(0, Math.min(1, level / WEAPON_CLASSIC_LEVEL));
  return (def.charge[0] + (def.charge[1] - def.charge[0]) * f) * (1 + def.late * lateLevels(level));
}

/** Seeds (level 5+) and the Glory Orb (level 9) explode: radius and share of the hit's damage. */
export const SEED_BLAST = { r: 28, share: 0.5 } as const;
export const SEED_BLAST_BIG = { r: 40, share: 0.7 } as const;
export const ORB_BLAST = { r: 60, share: 0.5 } as const;
/**
 * Seeds split from level 5: a seed that hits an enemy sends two splinters flying (up-left and
 * up-right, at random angles), each with this share of the seed's damage, at levels 5, 7 and 9.
 */
export const SEED_SPLIT = [0.1, 0.25, 0.5] as const;

export interface RaySpec {
  /** Enemies the charged beam passes through before it stops (Infinity: the whole column). */
  pierce: number;
  /** Beam duration at full charge (s). */
  dur: number;
  /** Beam width at full charge (world units). */
  width: number;
  /** Ship speed multiplier while the beam burns: a weak Ray can't sweep the formation. */
  slow: number;
}

const RAY: readonly RaySpec[] = [
  { pierce: 2, dur: 0.8, width: 12, slow: 0.45 },
  { pierce: 3, dur: 1.0, width: 14, slow: 0.55 },
  { pierce: 4, dur: 1.2, width: 16, slow: 0.65 },
  { pierce: 6, dur: 1.45, width: 18, slow: 0.75 },
  { pierce: Infinity, dur: 1.7, width: 20, slow: 0.85 },
  { pierce: Infinity, dur: 1.7, width: 20, slow: 0.85 },
  { pierce: Infinity, dur: 1.7, width: 20, slow: 0.85 },
  { pierce: Infinity, dur: 1.7, width: 26, slow: 0.85 }, // level 7: wider
  { pierce: Infinity, dur: 1.7, width: 26, slow: 0.85 },
  { pierce: Infinity, dur: 1.7, width: 26, slow: 0.85 },
];

/** The charged Ray of Glory of a weapon level. */
export function raySpec(level: number): RaySpec {
  return RAY[Math.max(0, Math.min(RAY.length - 1, Math.round(level)))];
}

export interface SpecialDef {
  id: SpecialId;
  /** Talents, for one wave. */
  cost: number;
  /** Seconds it lasts (0: instant). */
  dur: number;
}

/**
 * Specials: late-game content. Each is bought in the Armory for the NEXT wave only (one kind per
 * wave, up to SPECIAL_MAX_CHARGES charges of it) and is lost when that wave ends, used or not.
 * Fired by tapping both sticks at once, one charge per tap.
 */
export const SPECIALS: readonly SpecialDef[] = [
  { id: 'jar', cost: 50, dur: 0 },
  { id: 'tower', cost: 120, dur: 3 },
  { id: 'skyfire', cost: 220, dur: 0 },
  { id: 'samson', cost: 150, dur: 6 },
  { id: 'mirror', cost: 180, dur: 5 },
  { id: 'allin', cost: 100, dur: 0 }, // the first fee, gone either way, 100 more with every play (allInFee); the stake is every Talent left
];

export const specialDef = (id: SpecialId): SpecialDef => SPECIALS.find((s) => s.id === id) ?? SPECIALS[0];

/** Charges of one special a wave can hold, each bought at full price (All or Nothing: always one). */
export const SPECIAL_MAX_CHARGES = 2;

/**
 * All or Nothing: buying it costs a fee (allInFee, gone either way) and stakes ALL the other Talents
 * in hand (not the bank) on the next wave. It works by itself, no tap. Clear that wave and the stake
 * comes back ×ALL_IN_WIN, perfectly (no damage) ×ALL_IN_PERFECT; fall in it (or leave the run) and
 * the stake is gone. The fee makes small bets a loss: winning +50 % only pays once the stake is twice it.
 */
export const ALL_IN_WIN = 1.5;
export const ALL_IN_PERFECT = 2;

/**
 * Hardcore pays more: the Talents a wave brought (coins, the clear reward, the Golden Calf's) count
 * ×HARDCORE_TALENTS, added at the end of the wave. One flat rate: the first hit ends a Hardcore run,
 * so every wave cleared there is a perfect one. Bank interest, All or Nothing and the quiz's
 * blessing are not multiplied.
 */
export const HARDCORE_TALENTS = 2;

/**
 * All or Nothing's fee: 100, plus 100 for every time it was played before (SaveData.allInPlays,
 * never reset): 100, 200, 300, 400 … It also can't be played again at or below the last wave it
 * was played on (SaveData.allInWave), so early waves can't be farmed with it.
 */
export const allInFee = (plays: number): number => specialDef('allin').cost * (1 + Math.max(0, plays));

/**
 * Talents for clearing a wave: 5 + 2 × wave, plus WAVE_BONUS_STEP more for every WAVE_BONUS_EVERY
 * waves past the first ten (+10 for waves 11–20, +20 for 21–30 …), so playing on into later waves
 * pays better than restarting the easy ones: wave 9 gives 23, wave 11 37, wave 21 67, wave 49 143.
 * A boss wave (every fifth) pays it BOSS_CLEAR_MUL times: wave 5 30, wave 10 50, wave 50 290.
 */
export const WAVE_BONUS_EVERY = 10;
export const WAVE_BONUS_STEP = 10;
export const BOSS_CLEAR_MUL = 2;
export const clearTalents = (wave: number, boss = false): number =>
  (5 + 2 * wave + Math.floor(Math.max(0, wave - 1) / WAVE_BONUS_EVERY) * WAVE_BONUS_STEP) * (boss ? BOSS_CLEAR_MUL : 1);

/**
 * The bank (Armory): on every wave cleared it pays interest on its balance into the player's hand.
 * The balance itself stays, so interest only earns interest once the player deposits it again.
 * The rate: BANK_INTEREST_BASE, plus BANK_INTEREST_STEP per Faithful Steward level (see
 * ShipStats.interest). The bank is never lost.
 */
export const BANK_INTEREST_BASE = 0.01;
export const BANK_INTEREST_STEP = 0.008; // 5 levels: 1 % → 5 %

/**
 * Most Talents the purse (in hand) and the bank can each hold: about 20,000 in all. Deposits stop
 * at BANK_CAP (the rest stays in hand); what is earned beyond a full purse turns into score,
 * TALENT_SCORE points per Talent.
 */
export const TALENT_CAP = 9999;
export const BANK_CAP = 9999;
export const TALENT_SCORE = 10;

/**
 * Hardcore opens once everything is maxed: every Armory upgrade, every weapon owned at
 * WEAPON_MAX_LEVEL, a full purse and a full bank. From then on a new game may be played in Hardcore:
 * one life and no shield, so the first hit ends the run (its own highscore list).
 */
export function everythingMaxed(d: SaveData): boolean {
  return (
    UPGRADES.every((u) => (d.upgrades[u.id] ?? 0) >= u.max) &&
    WEAPONS.every((w) => d.weapons.owned.includes(w.id) && (d.weapons.levels?.[w.id] ?? 0) >= WEAPON_MAX_LEVEL) &&
    d.talents >= TALENT_CAP &&
    (d.bank ?? 0) >= BANK_CAP
  );
}

/** Taking the bank's Talents out costs this share of them: moving money around has a price. */
export const BANK_WITHDRAW_FEE = 0.1;
/** What withdrawing the whole bank puts in the hand: the balance less the fee, in whole Talents. */
export const bankWithdrawal = (bank: number): number => Math.floor(bank * (1 - BANK_WITHDRAW_FEE) + 1e-9);

/**
 * One wave's payout from the bank, in whole Talents. What is below one whole Talent is owed
 * (`carry`) and added to the next payout, so small balances get paid too, just less often.
 */
export function bankPayout(bank: number, rate: number, carry = 0): { paid: number; carry: number } {
  const due = bank * rate + carry;
  const paid = Math.floor(due + 1e-9);
  return { paid, carry: Math.max(0, Math.round((due - paid) * 100) / 100) };
}

/**
 * A blessing (right quiz answer, fallen Golden Calf) brings one of three, by chance: a permanent
 * level (BLESSING_LEVEL_CHANCE), a free special for the next wave (BLESSING_SPECIAL_CHANCE), or
 * else Talents. With nothing left to level, or a special already waiting, it brings Talents.
 */
export const BLESSING_LEVEL_CHANCE = 1 / 3;
export const BLESSING_SPECIAL_CHANCE = 1 / 3;
export const blessingTalents = (wave: number): number => 20 + 2 * wave;

/**
 * A right quiz answer rarely brings an offer instead of a blessing: a free round of All or Nothing
 * (no fee, and it doesn't raise the fee). The player must accept it; declining
 * brings an ordinary blessing. Only offered with no special waiting and FREE_ALL_IN_MIN+ in hand.
 */
export const FREE_ALL_IN_CHANCE = 0.1;
export const FREE_ALL_IN_MIN = 100;

/**
 * Fire from Heaven strikes every enemy on screen (wards break outright). Each strike burns the
 * enemy up with SKYFIRE_KILL_CHANCE, otherwise leaves it at a random 0 – SKYFIRE_LEFT_MAX of its
 * full health. The columns land one by one, spread over SKYFIRE_SPREAD seconds.
 */
export const SKYFIRE_KILL_CHANCE = 2 / 3;
export const SKYFIRE_LEFT_MAX = 0.1;
export const SKYFIRE_SPREAD = 0.75;

export interface ShipStats {
  maxEnergy: number;
  energyRegen: number;
  shotCost: number;
  maxBurst: number;
  reload: number;
  damage: number;
  maxShield: number;
  lives: number;
  maxSpeed: number;
  accel: number;
  pickupRadius: number;
  magnetRadius: number;
  magnetPull: number;
  chargeTime: number;
  /** Bank interest per wave cleared (0.01 = 1 %). */
  interest: number;
}

export function computeStats(upg: Partial<Record<UpgradeId, number>>): ShipStats {
  const L = (id: UpgradeId): number => upg[id] ?? 0;
  return {
    maxEnergy: 100 * (1 + 0.3 * L('oil')),
    energyRegen: 16 * (1 + 0.15 * L('oil')),
    shotCost: 7,
    maxBurst: 1 + L('trumpets'),
    reload: 0.84 * Math.pow(0.88, L('trumpets')),
    damage: 1 + 0.25 * L('sword'),
    maxShield: 1 + L('shield'),
    lives: 1 + L('armor'),
    maxSpeed: 190 * (1 + 0.12 * L('sandals')),
    accel: 560 * (1 + 0.2 * L('sandals')),
    pickupRadius: 20 + 4 * L('crook'),
    magnetRadius: L('crook') > 0 ? 50 + 26 * L('crook') : 0,
    magnetPull: 260 + 60 * L('crook'),
    chargeTime: 1.0,
    interest: BANK_INTEREST_BASE + BANK_INTEREST_STEP * L('steward'),
  };
}

/** Standard mode: pickups from the sky last until the end of the wave (cleared at the next wave). */
export const WAVE_LONG = 1e6;
/** A laser capsule (Ray of Glory picked up, not bought) only lasts this long — in every mode. */
export const LASER_CAPSULE_TIME = 10;
/** Overcharge: safe seconds holding a FULL charge, then the warning before the ship explodes. */
export const OVERCHARGE_SAFE = 1.5;
export const OVERCHARGE_WARN = 1.0;

/** Seconds to answer the Scroll of Wisdom quiz; running out counts as a wrong answer. */
export const QUIZ_TIME = 7;

/** Arcade mode durations (seconds). */
export const BUFF_TIME = {
  wings: 12,
  fire: 12,
  loaves: 12,
  manna: 6,
} as const;

/** Charge-shot power at full charge — scales with rapid fire capacity. */
export function chargePower(damage: number, maxBurst: number): number {
  return damage * (2.5 + 1.25 * maxBurst);
}

/** Light needed for a full charge. */
export function chargeCost(shotCost: number, maxBurst: number): number {
  return shotCost * (1.5 + maxBurst);
}
