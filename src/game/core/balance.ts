import type { UpgradeId, WeaponId } from '../../../native/protocol';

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
}

export const WEAPONS: readonly WeaponDef[] = [
  { id: 'bolt', cost: 0, dmg: 1, cost_mul: 1 },
  { id: 'scatter', cost: 60, dmg: 0.5, cost_mul: 1.1 },
  { id: 'seekers', cost: 90, dmg: 0.8, cost_mul: 1.15 },
  { id: 'laser', cost: 120, dmg: 0.9, cost_mul: 1.3 },
];

export const weaponDef = (id: WeaponId): WeaponDef => WEAPONS.find((w) => w.id === id) ?? WEAPONS[0];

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
