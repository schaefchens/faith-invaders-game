import { ORB_BLAST, PERK_LEVELS, SEED_BLAST, SEED_BLAST_BIG, SEED_SPLIT, WORLD_W, chargeMul, chargePower, raySpec, tapMul, weaponDef } from '../core/balance';
import { circleRect, clamp, dist2, rand, wrapAngle } from '../core/math';
import { B } from '../render/bossSprites';
import { S, blit, blitRot } from '../render/sprites';
import type { Game } from '../game';
import { PICKUP_HIT_R, pickupShootable } from './pickups';
import type { Player, SustainedBeam } from './player';
import type { Enemy } from './enemies';

export interface Target {
  x: number;
  y: number;
  alive: boolean;
}

export type ShotKind = 'bolt' | 'seed' | 'dove' | 'orb';

export interface Shot {
  kind: ShotKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  dmg: number;
  /** Orb only: damage it can still deal while piercing. */
  pool: number;
  life: number;
  t: number;
  target: Target | null;
  hit: Set<object> | null;
  counted: boolean;
  /** Fired under Samson's Strength (drawn mightier). */
  mighty?: boolean;
  /** Enemies it may still fly through (weapon perks). */
  pierce?: number;
  /** Explodes on impact (seeds level 5+, the Glory Orb level 9). */
  blast?: { r: number; dmg: number };
  /** Dove Seekers level 5+: faster, nimbler doves. */
  fast?: boolean;
  /** Sower's Seeds level 5+: on hitting an enemy, two splinters fly off with this share of the damage. */
  split?: number;
  /** A seed's splinter (small; it doesn't split again). */
  frag?: boolean;
  alive: boolean;
}

/** Weapon perks: tier 0, 1, 2 unlock at PERK_LEVELS (5, 7, 9). */
const perk = (level: number, tier: 0 | 1 | 2): boolean => level >= PERK_LEVELS[tier];

/** Seeds explode from level 5 (bigger from level 9). */
function seedBlast(level: number, dmg: number): Shot['blast'] {
  if (!perk(level, 0)) return undefined;
  const b = perk(level, 2) ? SEED_BLAST_BIG : SEED_BLAST;
  return { r: b.r, dmg: dmg * b.share };
}

/** Seeds split from level 5: the share of their damage each splinter deals (SEED_SPLIT). */
function seedSplit(level: number): number | undefined {
  const tier = PERK_LEVELS.filter((l) => level >= l).length;
  return tier > 0 ? SEED_SPLIT[tier - 1] : undefined;
}

export type DartKind = 'dart' | 'spear' | 'fire' | 'wheel' | 'water' | 'shard';

/** Heavy projectiles can't be shot down by ordinary shots (only the Glory Orb and the beam stop them). */
const HEAVY: ReadonlySet<DartKind> = new Set<DartKind>(['spear', 'wheel']);

export interface Dart {
  kind: DartKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  t: number;
  alive: boolean;
}

export interface BeamFx {
  x: number;
  y0: number;
  y1: number;
  t: number;
  max: number;
  w: number;
}

function shot(kind: ShotKind, x: number, y: number, vx: number, vy: number, r: number, dmg: number, counted = true): Shot {
  return { kind, x, y, vx, vy, r, dmg, pool: 0, life: 0, t: 0, target: null, hit: null, counted, alive: true };
}

// ---------------------------------------------------------------------------
// Firing
// ---------------------------------------------------------------------------

export function fireTap(g: Game, p: Player): void {
  const lvl = p.weaponLevel;
  const dmg = p.damage * weaponDef(p.weapon).dmg * tapMul(lvl);
  const loaves = p.buffs.loaves > 0;
  const y = p.y - 20;
  switch (p.weapon) {
    case 'bolt': {
      // level 7: three bolts per shot; level 5: each flies through one more enemy
      const xs = perk(lvl, 1) ? (loaves ? [-16, -8, 0, 8, 16] : [-8, 0, 8]) : loaves ? [-7, 7] : [0];
      for (const ox of xs) {
        const s = shot('bolt', p.x + ox, y, p.vx * 0.06, -560, 3.5, dmg);
        if (perk(lvl, 0)) s.pierce = 1;
        g.shots.push(s);
      }
      g.ws.shots += xs.length;
      g.audio.play('shootBolt', { pitch: rand(0.96, 1.05), pan: (p.x / WORLD_W) * 1.2 - 0.6 });
      break;
    }
    case 'scatter': {
      // level 5: they explode and split on impact; level 7: five seeds per shot (splinters stronger at 7, 9)
      const angs = perk(lvl, 1) ? (loaves ? [-36, -24, -12, 0, 12, 24, 36] : [-28, -14, 0, 14, 28]) : loaves ? [-28, -14, 0, 14, 28] : [-14, 0, 14];
      const blast = seedBlast(lvl, dmg);
      for (const a of angs) {
        const r = (a * Math.PI) / 180;
        const s = shot('seed', p.x, y, Math.sin(r) * 470, -Math.cos(r) * 470, 3.2, dmg, false);
        s.blast = blast;
        s.split = seedSplit(lvl);
        g.shots.push(s);
      }
      g.audio.play('shootScatter', { pitch: rand(0.96, 1.05) });
      break;
    }
    case 'seekers': {
      // level 5: faster doves; level 7: two per shot; level 9: three, each flying through one more enemy
      const n = perk(lvl, 2) ? (loaves ? 5 : 3) : perk(lvl, 1) ? (loaves ? 4 : 2) : loaves ? 2 : 1;
      const fast = perk(lvl, 0);
      for (let i = 0; i < n; i++) {
        const k = n > 1 ? i - (n - 1) / 2 : 0;
        const s = shot('dove', p.x + k * 12, y, k * 140 + p.vx * 0.2, fast ? -320 : -250, 4.5, dmg);
        s.life = 2.6;
        s.fast = fast;
        if (perk(lvl, 2)) s.pierce = 1;
        g.shots.push(s);
      }
      g.ws.shots += n;
      g.audio.play('shootSeeker', { pitch: rand(0.95, 1.08) });
      break;
    }
    case 'laser': {
      const xs = loaves ? [p.x - 8, p.x + 8] : [p.x];
      for (const x of xs) laserPulse(g, p, x, dmg, perk(lvl, 2) ? 1 : 0); // level 9: pierces one more
      g.audio.play('shootLaser', { pitch: rand(0.97, 1.04) });
      break;
    }
  }
}

export function fireCharged(g: Game, p: Player, charge: number): void {
  const level = p.weaponLevel;
  const full = chargePower(p.damage, p.maxBurst) * chargeMul(weaponDef(p.weapon), level);
  const power = full * charge;
  const y = p.y - 22;
  g.rings.add(p.x, y, 6, 40 + 30 * charge, 0.45, 'rgba(255,236,180,1)', 4);
  g.shakeIt(3 + charge * 4);
  switch (p.weapon) {
    case 'bolt': {
      const s = shot('orb', p.x, y, 0, -360, 9 + 9 * charge, 0, false);
      s.pool = power;
      s.hit = new Set();
      // level 9: when its power is spent, the orb ends in a holy explosion
      if (perk(level, 2)) s.blast = { r: ORB_BLAST.r, dmg: power * ORB_BLAST.share };
      g.shots.push(s);
      g.audio.play('powerShot');
      break;
    }
    case 'laser': {
      // the Ray's reach grows with its Armory level: how many it pierces, how long, how wide,
      // and how freely the Dove can move (sweep) while it burns
      const ray = raySpec(level);
      p.beam = {
        t: 0,
        dur: 0.3 + (ray.dur - 0.3) * charge,
        dps: full * 1.25,
        w: ray.width * (0.45 + 0.55 * charge),
        pierce: ray.pierce,
        slow: ray.slow,
      };
      g.audio.beamStart();
      break;
    }
    case 'seekers': {
      const n = Math.round((3 + p.maxBurst) * (0.5 + 0.5 * charge)) + (p.buffs.loaves > 0 ? 2 : 0);
      const each = (power / n) * 1.6;
      const taken = new Set<Target>();
      for (let i = 0; i < n; i++) {
        const a = ((i / Math.max(1, n - 1)) - 0.5) * 2.4;
        const s = shot('dove', p.x, y, Math.sin(a) * 260, -Math.cos(a) * 200 - 60, 5, each, false);
        s.life = 3.2;
        s.fast = perk(level, 0);
        if (perk(level, 2)) s.pierce = 1;
        s.target = findTarget(g, p.x, y, taken);
        if (s.target) taken.add(s.target);
        g.shots.push(s);
      }
      g.audio.play('flockRelease');
      break;
    }
    case 'scatter': {
      const n = 7 + 2 * p.maxBurst + (p.buffs.loaves > 0 ? 4 : 0);
      const each = (power / n) * 1.8;
      const spread = (110 * Math.PI) / 180;
      const blast = seedBlast(level, each);
      for (let i = 0; i < n; i++) {
        const a = (i / (n - 1) - 0.5) * spread;
        const sp = rand(430, 500);
        const s = shot('seed', p.x, y, Math.sin(a) * sp, -Math.cos(a) * sp, 4, each, false);
        s.blast = blast;
        s.split = seedSplit(level);
        g.shots.push(s);
      }
      g.audio.play('scatterBurst');
      break;
    }
  }
}

function laserPulse(g: Game, p: Player, x: number, dmg: number, pierce = 0): void {
  const y0 = p.y - 20;
  let bestY = -Infinity;
  let act: (() => void) | null = null;
  let first: Enemy | null = null;
  for (const e of g.enemies) {
    if (!e.alive || e.state === 'enter') continue;
    if (Math.abs(e.x - x) <= e.hw + 2 && e.y < y0 && e.y + e.hh > bestY) {
      bestY = e.y + e.hh;
      first = e;
      act = () => g.hitEnemy(e, dmg, x, e.y + e.hh * 0.5);
    }
  }
  const enemyAct = act;
  const c = g.calf;
  if (c && c.alive && Math.abs(c.x - x) <= c.hw + 2 && c.y + c.hh > bestY) {
    bestY = c.y + c.hh;
    act = () => g.hitCalf(dmg, x, c.y);
  }
  if (g.boss && g.boss.alive) {
    const r = g.boss.rayTest(x, 2);
    if (r && r.y > bestY) {
      bestY = r.y;
      act = r.part === 'hit' ? () => g.hitBoss(dmg, x, r.y) : () => g.bossBlock(x, r.y);
    }
  }
  for (const d of g.darts) {
    if (!d.alive || HEAVY.has(d.kind)) continue;
    if (Math.abs(d.x - x) < d.r + 2 && d.y < y0 && d.y > bestY) {
      bestY = d.y;
      act = () => g.quenchDart(d);
    }
  }
  let rock = false;
  const sc = g.scroll;
  if (sc && sc.alive && Math.abs(sc.x - x) <= sc.hw + 2 && sc.y < y0 && sc.y + sc.hh > bestY) {
    bestY = sc.y + sc.hh;
    act = () => g.catchScroll();
  }
  for (const k of g.pickups) {
    if (!pickupShootable(k)) continue;
    if (Math.abs(k.x - x) < PICKUP_HIT_R + 2 && k.y < y0 && k.y + PICKUP_HIT_R > bestY) {
      bestY = k.y + PICKUP_HIT_R;
      rock = true; // counts as a miss
      act = () => g.destroyPickup(k);
    }
  }
  const rh = g.bunkers.rayUp(x, 2, y0);
  if (rh && rh.y > bestY) {
    bestY = rh.y;
    rock = true;
    act = () => {
      rh.b.erode(rh.x, rh.y - 1, 3, 0.7);
      g.rockHit(x, rh.y, false);
    };
  }
  g.ws.shots++;
  if (act) {
    act();
    if (rock) g.onMiss();
    else g.onHit();
  } else {
    g.onMiss();
  }
  let top = act ? bestY : -20;
  if (pierce > 0 && first && act === enemyAct) {
    // the pulse burns on through the next enemy above
    const f = first;
    let next: Enemy | null = null;
    let nb = -Infinity;
    for (const e of g.enemies) {
      if (!e.alive || e === f || e.state === 'enter') continue;
      if (Math.abs(e.x - x) <= e.hw + 2 && e.y + e.hh < f.y + f.hh && e.y + e.hh > nb) {
        nb = e.y + e.hh;
        next = e;
      }
    }
    if (next) {
      g.hitEnemy(next, dmg, x, next.y + next.hh * 0.5);
      top = nb;
    }
  }
  g.beamFx.push({ x, y0, y1: top, t: 0, max: 0.14, w: 4.5 });
}

// ---------------------------------------------------------------------------
// Homing helpers
// ---------------------------------------------------------------------------

export function findTarget(g: Game, x: number, y: number, exclude?: Set<Target>): Target | null {
  let best: Target | null = null;
  let bd = Infinity;
  const consider = (t: Target): void => {
    if (!t.alive || (exclude && exclude.has(t))) return;
    const d = dist2(x, y, t.x, t.y) + (t.y > y ? 60000 : 0);
    if (d < bd) {
      bd = d;
      best = t;
    }
  };
  for (const e of g.enemies) if (e.state !== 'enter') consider(e);
  if (g.calf) consider(g.calf);
  if (g.boss && g.boss.alive && !g.boss.entering) consider(g.boss);
  if (!best && exclude && exclude.size) return findTarget(g, x, y);
  return best;
}

// ---------------------------------------------------------------------------
// Update
// ---------------------------------------------------------------------------

export function updateShots(g: Game, dt: number): void {
  const H = g.worldH;
  for (const s of g.shots) {
    if (!s.alive) continue;
    s.t += dt;
    if (s.kind === 'dove') {
      if (!s.target || !s.target.alive) s.target = findTarget(g, s.x, s.y);
      const sp = Math.min(s.fast ? 540 : 420, Math.hypot(s.vx, s.vy) + (s.fast ? 420 : 300) * dt);
      let ang = Math.atan2(s.vy, s.vx);
      if (s.target) {
        const want = Math.atan2(s.target.y - s.y, s.target.x - s.x);
        const turn = (4 + s.t * 6) * (s.fast ? 1.3 : 1) * dt;
        ang += clamp(wrapAngle(want - ang), -turn, turn);
      }
      s.vx = Math.cos(ang) * sp;
      s.vy = Math.sin(ang) * sp;
      if (Math.random() < 0.5) g.parts.spawn(s.x, s.y, 0, 0, 'cyan', 2.5, 0.25, 0);
    } else if (s.kind === 'orb') {
      if (Math.random() < 0.9) g.parts.spawn(s.x + rand(-s.r, s.r) * 0.6, s.y + s.r * 0.6, rand(-20, 20), rand(30, 80), 'gold', rand(3, 6), 0.4, 2);
      // level 9: an orb that tore through its column bursts once it is above every enemy
      if (s.blast && s.hit!.size > 0 && !g.enemies.some((e) => e.alive && e.state !== 'enter' && e.y - e.hh < s.y)) {
        orbBurst(g, s);
        continue;
      }
    }
    const px = s.x;
    const py = s.y;
    s.x += s.vx * dt;
    s.y += s.vy * dt;
    const out = s.y < -40 || s.y > H + 30 || s.x < -30 || s.x > WORLD_W + 30 || (s.life > 0 && s.t > s.life);
    if (out) {
      s.alive = false;
      if (s.counted) g.onMiss();
      continue;
    }
    // Rocks of Refuge block the Dove's shots too (classic) — the orb carves straight through
    if (s.kind === 'orb') {
      if (g.bunkers.hitSegment(px, py, s.x, s.y, s.r * 0.8)) {
        for (const b of g.bunkers.list) b.erode(s.x, s.y, s.r * 0.6, 0.8);
        if (Math.random() < 0.5) g.rockHit(s.x, s.y, false, true);
      }
    } else {
      const hit = g.bunkers.hitSegment(px, py, s.x, s.y, s.r * 0.6);
      if (hit) {
        hit.b.erode(hit.x, hit.y, s.kind === 'seed' ? 2.6 : 3.2, 0.6);
        g.rockHit(hit.x, hit.y, false);
        s.alive = false;
        if (s.counted) g.onMiss();
        continue;
      }
    }
    collideShot(g, s);
  }
  compact(g.shots);
}

function collideShot(g: Game, s: Shot): void {
  // fiery darts can be shot down
  for (const d of g.darts) {
    if (!d.alive) continue;
    if (dist2(s.x, s.y, d.x, d.y) > (s.r + d.r) * (s.r + d.r)) continue;
    if (s.kind === 'orb') {
      g.quenchDart(d);
    } else if (!HEAVY.has(d.kind)) {
      g.quenchDart(d);
      s.alive = false;
      if (s.counted) g.onHit();
      return;
    }
  }
  // Scroll of Wisdom
  const sc = g.scroll;
  if (sc && sc.alive && circleRect(s.x, s.y, s.r, sc.x, sc.y, sc.hw, sc.hh)) {
    g.catchScroll();
    if (s.kind !== 'orb') {
      s.alive = false;
      if (s.counted) g.onHit();
      return;
    }
  }
  // falling powerups get destroyed by your own shots
  for (const k of g.pickups) {
    if (!pickupShootable(k)) continue;
    if (dist2(s.x, s.y, k.x, k.y) > (s.r + PICKUP_HIT_R) * (s.r + PICKUP_HIT_R)) continue;
    g.destroyPickup(k);
    if (s.kind !== 'orb') {
      s.alive = false;
      if (s.counted) g.onMiss();
      return;
    }
  }
  for (const e of g.enemies) {
    if (!e.alive || e.state === 'enter') continue;
    if (!circleRect(s.x, s.y, s.r, e.x, e.y, e.hw, e.hh)) continue;
    if (s.kind === 'orb') {
      if (s.hit!.has(e)) continue;
      s.hit!.add(e);
      const dealt = Math.min(s.pool, e.hp + e.ward);
      g.hitEnemy(e, dealt, s.x, s.y, true);
      s.pool -= dealt;
      if (s.pool <= 0.05) {
        orbBurst(g, s);
        return;
      }
      continue;
    }
    if (s.hit?.has(e)) continue; // already flown through
    g.hitEnemy(e, s.dmg, s.x, s.y);
    if (s.blast) blastAt(g, s.x, s.y, s.blast.r, s.blast.dmg, e, false);
    if (s.split) splinter(g, s, e);
    if (s.counted) {
      g.onHit();
      s.counted = false; // one shot, one hit for the accuracy
    }
    if (s.pierce) {
      s.pierce--;
      (s.hit ??= new Set()).add(e);
      if (s.kind === 'dove') s.target = findTarget(g, s.x, s.y, s.hit as Set<Target>);
      continue;
    }
    s.alive = false;
    return;
  }
  const c = g.calf;
  if (c && c.alive && circleRect(s.x, s.y, s.r, c.x, c.y, c.hw, c.hh)) {
    if (s.kind === 'orb') {
      if (!s.hit!.has(c)) {
        s.hit!.add(c);
        const dealt = Math.min(s.pool, c.hp);
        g.hitCalf(dealt, s.x, s.y);
        s.pool -= dealt;
        if (s.pool <= 0.05) orbBurst(g, s);
      }
      return;
    }
    g.hitCalf(s.dmg, s.x, s.y);
    if (s.blast) blastAt(g, s.x, s.y, s.blast.r, s.blast.dmg, null, false);
    s.alive = false;
    if (s.counted) g.onHit();
    return;
  }
  const b = g.boss;
  if (b && b.alive && !b.entering) {
    const r = b.hitTest(s.x, s.y, s.r);
    if (r === 'hit') {
      g.hitBoss(s.kind === 'orb' ? s.pool : s.dmg, s.x, s.y);
      if (s.kind === 'orb') orbBurst(g, s);
      else {
        s.alive = false;
        if (s.blast) blastAt(g, s.x, s.y, s.blast.r, s.blast.dmg, null, false);
      }
      if (s.counted) g.onHit();
    } else if (r === 'block') {
      g.bossBlock(s.x, s.y);
      if (s.kind === 'orb') orbBurst(g, s);
      else {
        s.alive = false;
        if (s.blast) blastAt(g, s.x, s.y, s.blast.r, s.blast.dmg, null, false);
      }
    }
  }
}

/** A splitting seed hit `e`: two splinters fly off, one up-left, one up-right, at random angles. */
function splinter(g: Game, s: Shot, e: Enemy): void {
  for (const side of [-1, 1]) {
    const a = -Math.PI / 2 + side * rand(0.15, 1.35); // between nearly straight up and nearly sideways
    const sp = rand(300, 380);
    const f = shot('seed', s.x, s.y, Math.cos(a) * sp, Math.sin(a) * sp, 2, s.dmg * s.split!, false);
    f.frag = true;
    f.life = 0.6;
    f.hit = new Set([e]); // not the enemy it split on
    f.mighty = s.mighty;
    g.shots.push(f);
  }
  g.parts.burst(s.x, s.y, 4, 'gold', { speed: 90, size: 3, life: 0.2 });
}

function orbBurst(g: Game, s: Shot): void {
  s.alive = false;
  g.parts.burst(s.x, s.y, 22, 'gold', { speed: 220, size: 7, life: 0.6 });
  g.parts.burst(s.x, s.y, 10, 'white', { speed: 160, size: 6, life: 0.4 });
  g.rings.add(s.x, s.y, 4, 46, 0.4, 'rgba(255,230,160,1)', 3);
  if (s.blast) blastAt(g, s.x, s.y, s.blast.r, s.blast.dmg, null, true);
}

/** An explosion (seeds, the Glory Orb): hurts every enemy within r, except the one hit directly. */
function blastAt(g: Game, x: number, y: number, r: number, dmg: number, except: Enemy | null, big: boolean): void {
  for (const e of g.enemies) {
    if (!e.alive || e === except || e.state === 'enter') continue;
    if (circleRect(x, y, r, e.x, e.y, e.hw, e.hh)) g.hitEnemy(e, dmg, e.x, e.y, true);
  }
  const pan = (x / WORLD_W) * 1.2 - 0.6;
  if (big) {
    g.rings.add(x, y, 6, r, 0.45, 'rgba(255,236,170,1)', 4);
    g.parts.burst(x, y, 30, 'gold', { speed: 240, size: 8, life: 0.6 });
    g.parts.burst(x, y, 12, 'white', { speed: 170, size: 7, life: 0.4 });
    g.shakeIt(5);
    g.audio.play('holyBlast', { pan });
  } else {
    g.rings.add(x, y, 2, r, 0.25, 'rgba(255,190,110,1)', 2);
    g.parts.burst(x, y, 6, 'orange', { speed: 110, size: 4, life: 0.3 });
    g.audio.play('seedBlast', { pan });
  }
}

/** Sustained laser (charged Ray of Glory) — from the Dove, and from its mirror during Two by Two. */
export function updateBeam(g: Game, dt: number): void {
  const p = g.player;
  const b = p.beam;
  if (!b) return;
  g.beamTop = beamAt(g, b, p.x, p.y - 20, dt);
  if (p.mirrored) g.mirrorBeamTop = beamAt(g, b, WORLD_W - p.x, p.y - 20, dt);
}

/** One beam column at x: burns what it reaches, returns where it ends (top). */
function beamAt(g: Game, b: SustainedBeam, x: number, y0: number, dt: number): number {
  const hw = b.w / 2;
  let top = -20;
  const dmg = b.dps * dt;
  // what the beam can strike, nearest first: it burns through `pierce` of them, then stops
  const targets: { bottom: number; stop: number; hit: () => void }[] = [];
  const rock = g.bunkers.rayUp(x, hw * 0.6, y0);
  if (rock) {
    top = rock.y;
    rock.b.erode(rock.x, rock.y - 1, hw * 0.6 + 2, 0.8);
    if (Math.random() < 0.5) g.rockHit(x, rock.y, false, true);
  } else if (g.boss && g.boss.alive && !g.boss.entering) {
    const r = g.boss.rayTest(x, hw);
    if (r) {
      if (r.part === 'block') {
        top = r.y;
        if (Math.random() < 0.4) g.bossBlock(x, r.y, true);
      } else {
        targets.push({ bottom: r.y, stop: r.y, hit: () => g.hitBoss(dmg, x, r.y, true) });
      }
    }
  }
  for (const e of g.enemies) {
    if (!e.alive || e.state === 'enter') continue;
    if (Math.abs(e.x - x) < e.hw + hw && e.y < y0 && e.y + e.hh > top) {
      targets.push({ bottom: e.y + e.hh, stop: e.y, hit: () => g.hitEnemy(e, dmg, x + rand(-hw, hw) * 0.5, e.y + e.hh * 0.5, true) });
    }
  }
  const c = g.calf;
  if (c && c.alive && Math.abs(c.x - x) < c.hw + hw && c.y + c.hh > top) {
    targets.push({ bottom: c.y + c.hh, stop: c.y, hit: () => g.hitCalf(dmg, x, c.y, true) });
  }
  targets.sort((m, n) => n.bottom - m.bottom);
  const n = Math.min(targets.length, Math.max(1, b.pierce));
  for (let i = 0; i < n; i++) targets[i].hit();
  if (n > 0 && n < targets.length) top = Math.max(top, targets[n - 1].stop);
  for (const d of g.darts) {
    if (d.alive && Math.abs(d.x - x) < d.r + hw && d.y < y0 && d.y > top) g.quenchDart(d);
  }
  for (const k of g.pickups) {
    if (pickupShootable(k) && Math.abs(k.x - x) < PICKUP_HIT_R + hw && k.y < y0 && k.y > top) g.destroyPickup(k);
  }
  const sc = g.scroll;
  if (sc && sc.alive && Math.abs(sc.x - x) < sc.hw + hw && sc.y < y0 && sc.y + sc.hh > top) g.catchScroll();
  if (Math.random() < 0.8) g.parts.spawn(x + rand(-hw, hw), rand(Math.max(top, 0), y0), rand(-30, 30), rand(-60, 0), 'gold', rand(2, 4), 0.35, 2);
  return top;
}

export function updateDarts(g: Game, dt: number): void {
  const H = g.worldH;
  const p = g.player;
  for (const d of g.darts) {
    if (!d.alive) continue;
    d.t += dt;
    const px = d.x;
    const py = d.y;
    if (d.kind === 'shard') d.vy += 150 * dt; // lobbed clay falls in an arc
    if (d.kind === 'wheel' && ((d.x < d.r && d.vx < 0) || (d.x > WORLD_W - d.r && d.vx > 0))) d.vx = -d.vx; // bounces off the walls
    d.x += d.vx * dt;
    d.y += d.vy * dt;
    const hit = g.bunkers.hitSegment(px, py, d.x, d.y, d.r * 0.6);
    if (hit) {
      const big = d.kind !== 'dart' && d.kind !== 'water' && d.kind !== 'shard';
      const dig = d.kind === 'spear' ? 9 : d.kind === 'wheel' ? 11 : d.kind === 'fire' ? 6 : 4.5;
      // splat digs slightly downward into the rock, like the original
      hit.b.erode(hit.x, hit.y + (HEAVY.has(d.kind) ? 3 : 1.5), dig, 0.55);
      d.alive = false;
      g.rockHit(hit.x, hit.y, big);
      continue;
    }
    if ((d.kind === 'dart' || d.kind === 'fire') && Math.random() < 0.35) {
      g.parts.spawn(d.x + rand(-1.5, 1.5), d.y - 6, rand(-8, 8), rand(-30, -10), d.kind === 'fire' ? 'red' : 'orange', rand(2, 3.5), 0.25, 1);
    } else if (d.kind === 'water' && Math.random() < 0.25) {
      g.parts.spawn(d.x, d.y - 5, rand(-6, 6), rand(-20, -5), 'cyan', rand(1.5, 2.5), 0.25, 0);
    } else if (d.kind === 'wheel' && Math.random() < 0.5) {
      g.parts.spawn(d.x + rand(-6, 6), d.y + 8, rand(-20, 20), rand(-10, 10), 'dust', rand(3, 5), 0.35, 0);
    }
    if (d.y > H + 30 || d.y < -60 || d.x < -40 || d.x > WORLD_W + 40) {
      d.alive = false;
      continue;
    }
    if (p.visible && p.tower) {
      // the Strong Tower: enemy fire breaks on its walls
      const rr = d.r + 34;
      if (dist2(d.x, d.y, p.x, p.y - 2) < rr * rr) g.quenchDart(d);
    } else if (p.visible && g.playerVulnerable) {
      const rr = d.r + (HEAVY.has(d.kind) ? 8 : 10);
      if (dist2(d.x, d.y, p.x, p.y) < rr * rr) {
        d.alive = false;
        g.damagePlayer(HEAVY.has(d.kind) ? 'spear' : 'dart', d.x, d.y);
      }
    }
  }
  compact(g.darts);
}

export function updateBeamFx(g: Game, dt: number): void {
  for (const b of g.beamFx) b.t += dt;
  g.beamFx = g.beamFx.filter((b) => b.t < b.max);
}

function compact<T extends { alive: boolean }>(arr: T[]): void {
  let j = 0;
  for (let i = 0; i < arr.length; i++) if (arr[i].alive) arr[j++] = arr[i];
  arr.length = j;
}

// ---------------------------------------------------------------------------
// Drawing
// ---------------------------------------------------------------------------

export function drawShots(ctx: CanvasRenderingContext2D, g: Game): void {
  ctx.globalCompositeOperation = 'lighter';
  for (const s of g.shots) {
    if (s.mighty) {
      // Samson's Strength: a hot glow around every shot
      const gs = s.r * 3 + 5;
      ctx.globalAlpha = 0.75;
      ctx.drawImage(S.glow.orange.c, s.x - gs, s.y - gs, gs * 2, gs * 2);
      ctx.globalAlpha = 1;
    }
    switch (s.kind) {
      case 'bolt':
        blit(ctx, S.bolt, s.x, s.y, s.mighty ? 1.3 : 1);
        break;
      case 'seed':
        blit(ctx, S.seed, s.x, s.y, s.r > 3.5 ? 1.25 : s.frag ? 0.6 : 1);
        break;
      case 'dove': {
        const f = S.miniDove[Math.floor(s.t * 14) % 2];
        blitRot(ctx, f, s.x, s.y, Math.atan2(s.vx, -s.vy), 1.1);
        break;
      }
      case 'orb': {
        const r = s.r * (0.6 + 0.4 * Math.min(1, s.pool / 4));
        const gs = r * 2.8;
        ctx.globalAlpha = 0.9;
        ctx.drawImage(S.glow.gold.c, s.x - gs, s.y - gs, gs * 2, gs * 2);
        const ws = r * 1.4;
        ctx.globalAlpha = 1;
        ctx.drawImage(S.glow.white.c, s.x - ws, s.y - ws, ws * 2, ws * 2);
        blitRot(ctx, S.flare, s.x, s.y, s.t * 3, r / 16);
        break;
      }
    }
  }
  // laser pulses
  for (const b of g.beamFx) {
    const k = 1 - b.t / b.max;
    const len = b.y0 - b.y1;
    ctx.globalAlpha = k * 0.55;
    ctx.fillStyle = 'rgba(106,242,255,1)';
    ctx.fillRect(b.x - b.w * 1.4, b.y1, b.w * 2.8, len);
    ctx.globalAlpha = k;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(b.x - b.w * 0.35, b.y1, b.w * 0.7, len);
    if (b.y1 > -10) {
      const fs = 10 * k + 4;
      ctx.drawImage(S.glow.cyan.c, b.x - fs, b.y1 - fs, fs * 2, fs * 2);
    }
  }
  ctx.globalAlpha = 1;
  // sustained beam
  const p = g.player;
  if (p.beam) {
    drawBeam(ctx, g, p.beam, p.x, p.y - 20, g.beamTop);
    if (p.mirrored) drawBeam(ctx, g, p.beam, WORLD_W - p.x, p.y - 20, g.mirrorBeamTop);
  }
  ctx.globalCompositeOperation = 'source-over';
}

function drawBeam(ctx: CanvasRenderingContext2D, g: Game, b: SustainedBeam, x: number, y0: number, top: number): void {
  const fadeIn = Math.min(1, b.t / 0.08);
  const fadeOut = Math.min(1, (b.dur - b.t) / 0.2);
  const k = fadeIn * fadeOut;
  const w = b.w * (0.85 + 0.15 * Math.sin(g.t * 40));
  const grad = ctx.createLinearGradient(x - w * 1.6, 0, x + w * 1.6, 0);
  grad.addColorStop(0, 'rgba(255,200,90,0)');
  grad.addColorStop(0.3, 'rgba(255,215,120,0.55)');
  grad.addColorStop(0.5, 'rgba(255,255,255,1)');
  grad.addColorStop(0.7, 'rgba(255,215,120,0.55)');
  grad.addColorStop(1, 'rgba(255,200,90,0)');
  ctx.globalAlpha = k;
  ctx.fillStyle = grad;
  ctx.fillRect(x - w * 1.6, top, w * 3.2, y0 - top);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(x - w * 0.22, top, w * 0.44, y0 - top);
  const gs = w * 2.2;
  ctx.drawImage(S.glow.gold.c, x - gs, y0 - gs, gs * 2, gs * 2);
  if (top > -10) blitRot(ctx, S.flare, x, top, g.t * 4, w / 14);
  ctx.globalAlpha = 1;
}

export function drawDarts(ctx: CanvasRenderingContext2D, g: Game): void {
  for (const d of g.darts) {
    const rot = Math.atan2(-d.vx, d.vy);
    if (d.kind === 'dart') blitRot(ctx, S.dart, d.x, d.y, rot);
    else if (d.kind === 'spear') {
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = 0.7;
      ctx.drawImage(S.glow.orange.c, d.x - 16, d.y - 16, 32, 32);
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
      blitRot(ctx, S.spear, d.x, d.y, rot, 1.15);
    }
    else if (d.kind === 'wheel') blitRot(ctx, B.wheel, d.x, d.y, d.t * (d.vx >= 0 ? 9 : -9));
    else if (d.kind === 'water') blit(ctx, B.drop, d.x, d.y);
    else if (d.kind === 'shard') blitRot(ctx, B.shard, d.x, d.y, d.t * 6);
    else {
      ctx.globalCompositeOperation = 'lighter';
      blit(ctx, S.fireball, d.x, d.y, 1 + 0.1 * Math.sin(d.t * 30));
      ctx.globalCompositeOperation = 'source-over';
    }
  }
}
