import { WORLD_W } from '../core/balance';
import { approach, chance, clamp, easeOutBack, pick, rand, TAU } from '../core/math';
import type { BossKind, EnemyType } from '../core/types';
import { S, blit, type Sprite } from '../render/sprites';
import type { Game } from '../game';

export interface EnemyDef {
  hp: number;
  hw: number;
  hh: number;
  score: number;
  /** Dark-ward points (regenerating shield) at cycle 0. */
  ward: number;
  frames: () => Sprite[];
}

/** Seconds without being hit before a ward starts to regenerate. */
export const WARD_DELAY = 2.2;
/** Seconds to regenerate a ward from empty to full once it starts. */
export const WARD_REFILL = 1.4;

export const ENEMY_DEF: Record<EnemyType, EnemyDef> = {
  shade: { hp: 1, hw: 12, hh: 12, score: 10, ward: 0, frames: () => S.shade },
  locust: { hp: 1, hw: 13, hh: 11, score: 20, ward: 0, frames: () => S.locust },
  serpent: { hp: 3, hw: 12, hh: 13, score: 30, ward: 1, frames: () => S.serpent },
  idol: { hp: 5, hw: 13, hh: 15, score: 50, ward: 1, frames: () => S.idol },
  brimstone: { hp: 2, hw: 12, hh: 13, score: 40, ward: 0, frames: () => S.brimstone },
};

export type EnemyState = 'enter' | 'form' | 'dive' | 'return' | 'free';

export interface Enemy {
  type: EnemyType;
  col: number;
  row: number;
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  hw: number;
  hh: number;
  score: number;
  state: EnemyState;
  t: number;
  flash: number;
  blessed: boolean;
  alive: boolean;
  enterT: number;
  enterDelay: number;
  sy: number;
  vx: number;
  vy: number;
  diveT: number;
  shotsLeft: number;
  ph: number;
  /** Current dark-ward points (absorb damage first). */
  ward: number;
  wardMax: number;
  /** Seconds since this enemy was last hit (ward regenerates after WARD_DELAY). */
  wardT: number;
  wardFlash: number;
}

// ---------------------------------------------------------------------------
// Waves
// ---------------------------------------------------------------------------

export interface WaveSpec {
  n: number;
  boss: BossKind | null;
  rows: EnemyType[];
  cols: number;
  march: number;
  fireRate: number;
  dartSpeed: number;
  diveEvery: number;
  hpMul: number;
  blessed: number;
  /** Chance that a shade or locust carries a dark ward (wave 6+). */
  wardChance: number;
  /** Brimstones mixed into the formation (they burst into a ring of fire when hit). */
  brimstones: number;
  cycle: number;
}

const EARLY: EnemyType[][] = [
  ['shade', 'shade', 'shade'],
  ['locust', 'shade', 'shade', 'shade'],
  ['serpent', 'locust', 'shade', 'shade'],
  ['idol', 'serpent', 'locust', 'shade', 'shade'],
];
const LATER: EnemyType[][] = [
  ['serpent', 'locust', 'shade', 'shade', 'shade'],
  ['idol', 'locust', 'locust', 'shade', 'shade'],
  ['serpent', 'serpent', 'locust', 'shade', 'shade'],
  ['idol', 'idol', 'serpent', 'locust', 'shade'],
];

/** One boss ends every chapter (wave 5, 10, 15 …) in this order; the list repeats, stronger each time. */
export const BOSS_ORDER: readonly BossKind[] = ['goliath', 'apollyon', 'chariot', 'image', 'dragon', 'leviathan', 'beast'];

export function waveSpec(n: number): WaveSpec {
  const cycle = Math.floor((n - 1) / 5);
  const idx = (n - 1) % 5;
  const boss: BossKind | null = idx === 4 ? BOSS_ORDER[cycle % BOSS_ORDER.length] : null;
  const rows = boss ? [] : cycle === 0 ? EARLY[idx] : LATER[idx];
  return {
    n,
    boss,
    rows,
    cols: n <= 2 ? 7 : 8,
    // a slow climb to the top values: dives reach theirs at wave 46, Brimstones at 52, wards at
    // 60, march speed at 69, fire rate at 72, dart speed at 78
    march: Math.min(12 + 0.525 * n, 48),
    fireRate: Math.min(0.42 + 0.0275 * n, 2.4),
    dartSpeed: Math.min(135 + 1.75 * n, 270),
    diveEvery: Math.max(1.4, 4.6 - 0.07 * n),
    hpMul: 1 + 0.15 * cycle + (n > 10 ? 0.04 * (n - 10) : 0),
    blessed: Math.min(2 + Math.floor(n / 4), 4),
    wardChance: n >= 6 ? Math.min(0.15 + (n - 6) / 216, 0.4) : 0,
    brimstones: boss ? 0 : n >= 4 ? Math.min(1 + Math.floor((n - 4) / 16), 4) : 0,
    cycle,
  };
}

// ---------------------------------------------------------------------------
// Formation
// ---------------------------------------------------------------------------

export class Formation {
  ox = 0;
  oy = 64;
  oyTarget = 64;
  dir = 1;
  sx = 37;
  sy = 34;
  cols = 8;
  rows = 4;
  speed = 20;
  total = 1;
  active = false;

  setup(spec: WaveSpec): void {
    this.cols = spec.cols;
    this.rows = spec.rows.length;
    this.speed = spec.march;
    this.ox = (WORLD_W - (this.cols - 1) * this.sx) / 2;
    this.oy = this.oyTarget = 66;
    this.dir = chance(0.5) ? 1 : -1;
    this.active = false;
  }

  slotX(col: number): number {
    return this.ox + col * this.sx;
  }
  slotY(row: number): number {
    return this.oy + row * this.sy;
  }

  update(g: Game, dt: number): void {
    if (!this.active) return;
    let minX = Infinity;
    let maxX = -Infinity;
    let alive = 0;
    for (const e of g.enemies) {
      if (!e.alive || e.state === 'free') continue;
      alive++;
      const x = this.slotX(e.col);
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
    }
    if (alive === 0) return;
    const sp = this.speed * (1 + 1.9 * (1 - alive / this.total));
    this.ox += this.dir * sp * dt;
    const margin = 18;
    if (this.dir > 0 && maxX > WORLD_W - margin) {
      this.dir = -1;
      this.oyTarget += 10;
    } else if (this.dir < 0 && minX < margin) {
      this.dir = 1;
      this.oyTarget += 10;
    }
    this.oy = approach(this.oy, this.oyTarget, 50 * dt);
  }
}

export function buildWaveEnemies(g: Game, spec: WaveSpec): Enemy[] {
  const f = g.formation;
  f.setup(spec);
  const list: Enemy[] = [];
  spec.rows.forEach((type, row) => {
    const def = ENEMY_DEF[type];
    for (let col = 0; col < spec.cols; col++) {
      const hp = Math.round(def.hp * spec.hpMul * 10) / 10;
      const extraWard = (type === 'shade' || type === 'locust') && chance(spec.wardChance) ? 1 : 0;
      const wardMax = Math.round((def.ward + extraWard) * (1 + 0.5 * spec.cycle));
      list.push({
        type,
        col,
        row,
        x: f.slotX(col),
        y: -40 - (spec.rows.length - row) * 26,
        hp,
        maxHp: hp,
        hw: def.hw,
        hh: def.hh,
        score: def.score,
        state: 'enter',
        t: rand(0, 10),
        flash: 0,
        blessed: false,
        alive: true,
        enterT: 0,
        enterDelay: (spec.rows.length - 1 - row) * 0.14 + Math.abs(col - (spec.cols - 1) / 2) * 0.05,
        sy: -40 - (spec.rows.length - row) * 26,
        vx: 0,
        vy: 0,
        diveT: 0,
        shotsLeft: 0,
        ph: rand(0, TAU),
        ward: wardMax,
        wardMax,
        wardT: 99,
        wardFlash: 0,
      });
    }
  });
  // a few Brimstones replace ordinary members (any row)
  const pool = list.slice();
  for (let i = 0; i < spec.brimstones && pool.length; i++) {
    const k = Math.floor(Math.random() * pool.length);
    const e = pool[k];
    pool.splice(k, 1);
    const def = ENEMY_DEF.brimstone;
    e.type = 'brimstone';
    e.hp = e.maxHp = Math.round(def.hp * spec.hpMul * 10) / 10;
    e.hw = def.hw;
    e.hh = def.hh;
    e.score = def.score;
    e.ward = e.wardMax = 0;
  }
  // a few blessed (glowing) enemies always drop a gift (never a Brimstone — its blast would burn it)
  const candidates = list.filter((e) => e.type !== 'brimstone');
  for (let i = 0; i < spec.blessed && candidates.length; i++) {
    const k = Math.floor(Math.random() * candidates.length);
    candidates[k].blessed = true;
    candidates.splice(k, 1);
  }
  f.total = list.length;
  return list;
}

/** Shades summoned by bosses — they dive once and leave. */
export function spawnFreeDiver(g: Game, type: EnemyType, x: number, y: number, hpMul: number): void {
  const def = ENEMY_DEF[type];
  const hp = Math.round(def.hp * hpMul * 10) / 10;
  g.enemies.push({
    type,
    col: 0,
    row: 0,
    x,
    y,
    hp,
    maxHp: hp,
    hw: def.hw,
    hh: def.hh,
    score: def.score,
    state: 'free',
    t: rand(0, 10),
    flash: 0,
    blessed: chance(0.12),
    alive: true,
    enterT: 1,
    enterDelay: 0,
    sy: y,
    vx: rand(-40, 40),
    vy: rand(30, 60),
    diveT: 0,
    shotsLeft: 1,
    ph: rand(0, TAU),
    ward: 0,
    wardMax: 0,
    wardT: 99,
    wardFlash: 0,
  });
}

// ---------------------------------------------------------------------------
// Enemy update
// ---------------------------------------------------------------------------

export function updateEnemies(g: Game, dt: number): void {
  const f = g.formation;
  const spec = g.spec;
  const H = g.worldH;
  const rockTop = g.bunkers.top;
  let entering = false;
  for (const e of g.enemies) {
    if (!e.alive) continue;
    e.t += dt;
    e.flash = Math.max(0, e.flash - dt);
    if (e.wardMax > 0) {
      e.wardT += dt;
      e.wardFlash = Math.max(0, e.wardFlash - dt);
      if (e.ward < e.wardMax && e.wardT > WARD_DELAY) {
        const was = e.ward;
        e.ward = Math.min(e.wardMax, e.ward + (e.wardMax / WARD_REFILL) * dt);
        if (was === 0) g.parts.burst(e.x, e.y, 6, 'purple', { speed: 40, size: 4, life: 0.4 });
      }
    }
    const slotX = f.slotX(e.col);
    const slotY = f.slotY(e.row) + Math.sin(e.t * 2.2 + e.col * 0.7) * 1.6;
    switch (e.state) {
      case 'enter': {
        entering = true;
        e.enterT += dt;
        const k = clamp((e.enterT - e.enterDelay) / 0.85, 0, 1);
        e.x = slotX;
        e.y = e.sy + (slotY - e.sy) * easeOutBack(k);
        if (k >= 1) e.state = 'form';
        break;
      }
      case 'form':
        e.x = slotX;
        e.y = slotY;
        break;
      case 'dive':
      case 'free': {
        e.diveT += dt;
        const tx = g.player.x;
        e.vx = clamp(e.vx + clamp((tx - e.x) * 2.6, -260, 260) * dt, -140, 140);
        const vmax = (e.state === 'free' ? 170 : 210) + spec.n * 3;
        e.vy = Math.min(e.vy + 300 * dt, vmax);
        e.x += (e.vx + Math.sin(e.diveT * 6 + e.ph) * 55) * dt;
        e.y += e.vy * dt;
        e.x = clamp(e.x, 12, WORLD_W - 12);
        if (e.shotsLeft > 0 && e.y > H * 0.35 && e.y < g.player.y - 120) {
          e.shotsLeft--;
          fireDart(g, e.x, e.y + e.hh, true);
        }
        if (g.player.visible && g.playerVulnerable && Math.abs(e.x - g.player.x) < e.hw + 11 && Math.abs(e.y - g.player.y) < e.hh + 10) {
          g.damagePlayer('collide', e.x, e.y);
          g.redeemEnemy(e, false);
          break;
        }
        if (e.y > H + 24) {
          if (e.state === 'free') {
            e.alive = false;
          } else {
            e.state = 'return';
            e.y = -30;
            e.x = slotX;
          }
        }
        break;
      }
      case 'return': {
        const dx = slotX - e.x;
        const dy = slotY - e.y;
        const d = Math.hypot(dx, dy);
        const sp = 170 * dt;
        if (d <= sp) {
          e.state = 'form';
          e.x = slotX;
          e.y = slotY;
        } else {
          e.x += (dx / d) * sp;
          e.y += (dy / d) * sp;
        }
        break;
      }
    }
    if (e.alive && e.state !== 'enter' && e.y + e.hh > rockTop) g.bunkers.eraseRect(e.x, e.y, e.hw * 0.9, e.hh * 0.85);
  }
  if (!entering && !f.active && g.enemies.some((e) => e.alive && e.state === 'form')) f.active = true;
  f.update(g, dt);

  if (g.phase !== 'combat' || !f.active) return;

  // invasion check — darkness reaches the Dove's line
  for (const e of g.enemies) {
    if (e.alive && e.state === 'form' && e.y + e.hh > g.player.y - 30) {
      g.invade();
      break;
    }
  }

  // fiery darts from the lowest enemy of a random column
  g.enemyFireT -= dt;
  if (g.enemyFireT <= 0) {
    g.enemyFireT = rand(0.55, 1.45) / spec.fireRate;
    const lowest = new Map<number, Enemy>();
    for (const e of g.enemies) {
      if (!e.alive || e.state !== 'form') continue;
      const cur = lowest.get(e.col);
      if (!cur || e.row > cur.row) lowest.set(e.col, e);
    }
    if (lowest.size) {
      const shooters = Array.from(lowest.values());
      // favour columns near the player a little
      const near = shooters.filter((e) => Math.abs(e.x - g.player.x) < 70);
      const e = near.length && chance(0.45) ? pick(near) : pick(shooters);
      if (e.type === 'idol') {
        fireDart(g, e.x - 5, e.y + e.hh, false);
        fireDart(g, e.x + 5, e.y + e.hh, false);
      } else {
        fireDart(g, e.x, e.y + e.hh, e.type === 'serpent');
      }
    }
  }

  // locusts dive out of formation
  g.diveT -= dt;
  if (g.diveT <= 0) {
    g.diveT = spec.diveEvery * rand(0.7, 1.3);
    const divers = g.enemies.filter((e) => e.alive && e.state === 'form' && (e.type === 'locust' || (spec.n >= 7 && e.type === 'shade' && chance(0.3))));
    if (divers.length) {
      const e = pick(divers);
      e.state = 'dive';
      e.diveT = 0;
      e.vx = 0;
      e.vy = -70;
      e.shotsLeft = spec.n >= 4 ? 1 : 0;
      g.audio.play('dive', { pan: (e.x / WORLD_W) * 1.2 - 0.6 });
    }
  }
}

export function fireDart(g: Game, x: number, y: number, aimed: boolean, speedMul = 1): void {
  const sp = g.spec.dartSpeed * speedMul;
  let vx = rand(-10, 10);
  let vy = sp;
  if (aimed) {
    const dx = g.player.x - x;
    const dy = Math.max(60, g.player.y - y);
    const d = Math.hypot(dx, dy);
    vx = (dx / d) * sp;
    vy = (dy / d) * sp;
  }
  g.darts.push({ kind: 'dart', x, y, vx, vy, r: 4, t: 0, alive: true });
  g.audio.play('dart', { volume: 0.6, pan: (x / WORLD_W) * 1.2 - 0.6 });
}

export function drawEnemies(ctx: CanvasRenderingContext2D, g: Game): void {
  for (const e of g.enemies) {
    if (!e.alive) continue;
    const frames = ENEMY_DEF[e.type].frames();
    const fr = frames[Math.floor(e.t * (e.type === 'locust' ? 12 : 3) + e.ph) % 2];
    if (e.blessed) {
      ctx.globalCompositeOperation = 'lighter';
      const s = 26 + 3 * Math.sin(e.t * 4);
      ctx.globalAlpha = 0.55;
      ctx.drawImage(S.glow.gold.c, e.x - s, e.y - s, s * 2, s * 2);
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
    }
    let rot = 0;
    if (e.state === 'dive' || e.state === 'free') rot = Math.atan2(-e.vx, Math.max(40, e.vy)) * 0.6;
    if (rot) {
      ctx.save();
      ctx.translate(e.x, e.y);
      ctx.rotate(rot);
      ctx.drawImage(fr.c, -fr.w / 2, -fr.h / 2, fr.w, fr.h);
      ctx.restore();
    } else {
      blit(ctx, fr, e.x, e.y);
    }
    if (e.flash > 0) {
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = Math.min(1, e.flash * 8);
      const s = 20;
      ctx.drawImage(S.glow.white.c, e.x - s, e.y - s, s * 2, s * 2);
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
    }
    if (e.blessed) {
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = 0.6 + 0.4 * Math.sin(e.t * 5);
      const a = e.t * 2;
      const r = 17;
      const fs = 0.22;
      ctx.drawImage(S.flare.c, e.x + Math.cos(a) * r - (S.flare.w * fs) / 2, e.y + Math.sin(a) * r - (S.flare.h * fs) / 2, S.flare.w * fs, S.flare.h * fs);
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
    }
    if (e.wardMax > 0) drawWard(ctx, e, g.t);
    // damage pips for tougher enemies
    if (e.maxHp > 1.5 && e.hp < e.maxHp) {
      const w = e.hw * 1.6;
      ctx.fillStyle = 'rgba(0,0,0,0.5)';
      ctx.fillRect(e.x - w / 2, e.y - e.hh - 6, w, 2.5);
      ctx.fillStyle = '#ffd36a';
      ctx.fillRect(e.x - w / 2, e.y - e.hh - 6, (w * Math.max(0, e.hp)) / e.maxHp, 2.5);
    }
  }
}

/** Dark ward: violet ring, one segment per point; a regenerating segment visibly refills. */
function drawWard(ctx: CanvasRenderingContext2D, e: Enemy, t: number): void {
  const R = Math.max(e.hw, e.hh) + 5;
  const n = e.wardMax;
  const gap = n > 1 ? 0.3 : 0.55;
  const seg = (TAU - gap * n) / n;
  const strength = e.ward / n;
  ctx.globalCompositeOperation = 'lighter';
  if (e.ward > 0) {
    ctx.globalAlpha = 0.1 * strength + e.wardFlash * 2;
    ctx.fillStyle = 'rgb(150,70,230)';
    ctx.beginPath();
    ctx.arc(e.x, e.y, R, 0, TAU);
    ctx.fill();
  }
  ctx.lineCap = 'round';
  const pulse = 0.5 + 0.5 * Math.sin(t * 4 + e.ph);
  for (let i = 0; i < n; i++) {
    const a0 = -Math.PI / 2 + gap / 2 + i * (seg + gap);
    // faint track for every point
    ctx.globalAlpha = 0.12;
    ctx.strokeStyle = '#b46bff';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(e.x, e.y, R, a0, a0 + seg);
    ctx.stroke();
    const fill = Math.max(0, Math.min(1, e.ward - i));
    if (fill <= 0) continue;
    ctx.globalAlpha = Math.min(1, (fill >= 1 ? 0.6 + 0.25 * pulse : 0.45) + e.wardFlash * 4);
    ctx.strokeStyle = e.wardFlash > 0 ? '#ffffff' : '#c98bff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(e.x, e.y, R, a0, a0 + seg * fill);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'source-over';
}

// ---------------------------------------------------------------------------
// Golden calf (the "mystery ship")
// ---------------------------------------------------------------------------

export class Calf {
  x: number;
  y = 34;
  dir: number;
  speed = 74;
  hp: number;
  maxHp: number;
  hw = 22;
  hh = 13;
  flash = 0;
  t = 0;
  alive = true;

  constructor(hpMul: number) {
    this.dir = chance(0.5) ? 1 : -1;
    this.x = this.dir > 0 ? -40 : WORLD_W + 40;
    this.hp = this.maxHp = Math.round(4 * hpMul);
  }

  update(g: Game, dt: number): void {
    this.t += dt;
    this.flash = Math.max(0, this.flash - dt);
    this.x += this.dir * this.speed * dt;
    this.y = 34 + Math.sin(this.t * 2.5) * 5;
    if (Math.random() < 0.6) g.parts.spawn(this.x - this.dir * 18 + rand(-4, 4), this.y + rand(-6, 6), -this.dir * rand(10, 30), rand(-10, 10), 'gold', rand(2, 4), 0.5, 1.5);
    if ((this.dir > 0 && this.x > WORLD_W + 50) || (this.dir < 0 && this.x < -50)) this.alive = false;
  }

  draw(ctx: CanvasRenderingContext2D): void {
    const fr = S.calf[Math.floor(this.t * 6) % 2];
    ctx.save();
    ctx.translate(this.x, this.y);
    if (this.dir < 0) ctx.scale(-1, 1);
    ctx.drawImage(fr.c, -fr.w / 2, -fr.h / 2, fr.w, fr.h);
    ctx.restore();
    if (this.flash > 0) {
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = Math.min(1, this.flash * 8);
      ctx.drawImage(S.glow.white.c, this.x - 26, this.y - 26, 52, 52);
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
    }
  }
}
