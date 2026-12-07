import type { WeaponId } from '../../../native/protocol';
import { WORLD_W } from '../core/balance';
import { clamp, rand, TAU, weighted } from '../core/math';
import type { PickupKind } from '../core/types';
import { S } from '../render/sprites';
import type { Game } from '../game';

export interface Pickup {
  kind: PickupKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  t: number;
  ph: number;
  alive: boolean;
  /** Pulled to the player at the end of a wave. */
  vacuum: boolean;
}

const isCoin = (k: PickupKind): boolean => k === 'silver' || k === 'gold';

/** Fresh drops are safe for a moment (a piercing shot would otherwise destroy the gift it just freed). */
const SAFE_TIME = 0.6;
/** Hit radius of a falling pickup for the Dove's own shots. */
export const PICKUP_HIT_R = 10;

/** Falling powerups and Talent coins can be destroyed by the Dove's own shots — careful! */
export function pickupShootable(k: Pickup): boolean {
  return k.alive && !k.vacuum && k.t > SAFE_TIME;
}

export function spawnPickup(g: Game, kind: PickupKind, x: number, y: number, pop = false): void {
  g.pickups.push({
    kind,
    x: clamp(x, 16, WORLD_W - 16),
    y,
    vx: pop ? rand(-50, 50) : 0,
    vy: pop ? rand(-110, -60) : rand(55, 70),
    t: 0,
    ph: rand(0, TAU),
    alive: true,
    vacuum: false,
  });
}

/** A random gift (not a coin). */
export function randomGift(g: Game): PickupKind {
  const p = g.player;
  const weapons: PickupKind[] = (['w_bolt', 'w_laser', 'w_seekers', 'w_scatter'] as PickupKind[]).filter(
    (k) => k !== (`w_${p.weapon}` as PickupKind),
  );
  const w = weighted<PickupKind | 'weapon'>([
    ['manna', p.energy < p.stats.maxEnergy * 0.5 ? 34 : 22],
    // Hardcore: no shield and no extra life ever falls
    ['shield', g.hardcore ? 0 : p.shield < p.stats.maxShield ? 26 : 10],
    ['wings', 13],
    ['fire', 13],
    ['loaves', 11],
    ['weapon', g.wave >= 2 ? 13 : 5],
    ['grace', g.hardcore ? 0 : p.lives <= 1 ? 3 : 1],
  ]);
  if (w === 'weapon') return weapons[Math.floor(Math.random() * weapons.length)];
  return w;
}

export function updatePickups(g: Game, dt: number): void {
  const p = g.player;
  const H = g.worldH;
  const st = p.stats;
  for (const k of g.pickups) {
    if (!k.alive) continue;
    k.t += dt;
    const dx = p.x - k.x;
    const dy = p.y - k.y;
    const d = Math.hypot(dx, dy) || 1;
    if (k.vacuum || (st.magnetRadius > 0 && d < st.magnetRadius && p.visible)) {
      const pull = k.vacuum ? 900 : st.magnetPull * (1.4 - d / Math.max(1, st.magnetRadius));
      k.vx += (dx / d) * pull * dt;
      k.vy += (dy / d) * pull * dt;
      k.vx *= 1 - Math.min(1, dt * 3);
      k.vy *= 1 - Math.min(1, dt * 3);
    } else {
      // fall with a gentle sway (coins drop a bit faster)
      const term = isCoin(k.kind) ? 105 : 72;
      k.vy = Math.min(k.vy + 160 * dt, term);
      k.vx *= 1 - Math.min(1, dt * 2);
      k.x += Math.sin(k.t * 2.3 + k.ph) * (isCoin(k.kind) ? 6 : 16) * dt;
    }
    k.x += k.vx * dt;
    k.y += k.vy * dt;
    k.x = clamp(k.x, 10, WORLD_W - 10);
    if (p.visible && d < st.pickupRadius + (isCoin(k.kind) ? 6 : 10)) {
      k.alive = false;
      g.collect(k);
      continue;
    }
    if (k.y > H + 16) {
      k.alive = false;
      if (!isCoin(k.kind)) g.audio.play('pickupMiss', { volume: 0.7 });
    }
  }
  g.pickups = g.pickups.filter((k) => k.alive);
}

export function drawPickups(ctx: CanvasRenderingContext2D, g: Game): void {
  const H = g.worldH;
  for (const k of g.pickups) {
    const spr = S.pickups[k.kind];
    const nearEnd = k.y > H - 70;
    if (nearEnd && Math.floor(k.t * 12) % 2 === 0) ctx.globalAlpha = 0.45;
    if (isCoin(k.kind)) {
      const sx = Math.abs(Math.cos(k.t * 5 + k.ph)) * 0.8 + 0.2;
      ctx.drawImage(spr.c, k.x - (spr.w * sx) / 2, k.y - spr.h / 2, spr.w * sx, spr.h);
    } else {
      const bob = 1 + 0.06 * Math.sin(k.t * 5);
      ctx.drawImage(spr.c, k.x - (spr.w * bob) / 2, k.y - (spr.h * bob) / 2, spr.w * bob, spr.h * bob);
      // twinkle
      ctx.globalCompositeOperation = 'lighter';
      const fs = 0.2 + 0.08 * Math.sin(k.t * 7);
      ctx.drawImage(S.flare.c, k.x + 9 - (S.flare.w * fs) / 2, k.y - 9 - (S.flare.h * fs) / 2, S.flare.w * fs, S.flare.h * fs);
      ctx.globalCompositeOperation = 'source-over';
    }
    ctx.globalAlpha = 1;
  }
}

export function weaponOf(kind: PickupKind): WeaponId | null {
  switch (kind) {
    case 'w_bolt':
      return 'bolt';
    case 'w_laser':
      return 'laser';
    case 'w_seekers':
      return 'seekers';
    case 'w_scatter':
      return 'scatter';
    default:
      return null;
  }
}
