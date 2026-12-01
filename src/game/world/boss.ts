import { haptic } from '../core/bridge';
import { WORLD_W } from '../core/balance';
import { clamp, damp, easeOutCubic, rand, weighted } from '../core/math';
import type { BossKind } from '../core/types';
import { DRAGON_SEG_RADII, S, blit, blitRot } from '../render/sprites';
import type { Game } from '../game';
import { spawnFreeDiver } from './enemies';
import type { Target } from './shots';

export type HitPart = 'hit' | 'block';

export interface Boss extends Target {
  kind: BossKind;
  hp: number;
  maxHp: number;
  entering: boolean;
  dying: number;
  enraged: boolean;
  update(g: Game, dt: number): void;
  draw(ctx: CanvasRenderingContext2D, g: Game): void;
  hitTest(x: number, y: number, r: number): HitPart | null;
  rayTest(x: number, hw: number): { y: number; part: HitPart } | null;
  flashHit(): void;
  /** Random point on the body (for effects). */
  bodyPoint(): { x: number; y: number };
}

function circleHit(cx: number, cy: number, cr: number, x: number, y: number, r: number): boolean {
  const dx = cx - x;
  const dy = cy - y;
  return dx * dx + dy * dy <= (cr + r) * (cr + r);
}

function circleRay(cx: number, cy: number, cr: number, x: number, hw: number): number | null {
  const dx = Math.abs(cx - x);
  if (dx > cr + hw) return null;
  const inner = Math.max(0, dx - hw);
  return cy + Math.sqrt(Math.max(0, cr * cr - inner * inner));
}

function dyingFx(g: Game, b: Boss, dt: number): boolean {
  b.dying -= dt;
  if (Math.random() < dt * 14) {
    const p = b.bodyPoint();
    g.parts.burst(p.x, p.y, 10, 'gold', { speed: 180, size: 7, life: 0.6 });
    g.parts.burst(p.x, p.y, 6, 'smoke', { speed: 70, size: 12, life: 0.8 });
    g.rings.add(p.x, p.y, 4, 34, 0.35, 'rgba(255,230,170,1)', 2);
    g.audio.play('redeemBig', { pitch: rand(0.8, 1.3), volume: 0.6 });
    g.shakeIt(3);
  }
  if (b.dying <= 0) {
    b.alive = false;
    g.onBossGone(b);
    return true;
  }
  return false;
}

// ---------------------------------------------------------------------------
// Goliath
// ---------------------------------------------------------------------------

type GoliathState = 'idle' | 'aim' | 'fan' | 'summon';

export class Goliath implements Boss {
  readonly kind = 'goliath' as const;
  x = WORLD_W / 2;
  y = -120;
  hp: number;
  maxHp: number;
  alive = true;
  entering = true;
  dying = 0;
  enraged = false;
  private t = 0;
  private enterT = 0;
  private baseY = 112;
  private state: GoliathState = 'idle';
  private stateT = 1.5;
  private spearAway = 0;
  private aimX = 0;
  private aimY = 0;
  private flash = 0;
  private volleys = 0;

  constructor(private readonly hpMul: number, worldH: number) {
    this.hp = this.maxHp = Math.round(55 * hpMul);
    this.baseY = Math.min(118, worldH * 0.24);
  }

  flashHit(): void {
    this.flash = 0.08;
  }

  bodyPoint(): { x: number; y: number } {
    return { x: this.x + rand(-50, 50), y: this.y + rand(-40, 40) };
  }

  update(g: Game, dt: number): void {
    this.t += dt;
    this.flash = Math.max(0, this.flash - dt);
    this.spearAway = Math.max(0, this.spearAway - dt);
    if (this.entering) {
      this.enterT += dt;
      const k = clamp(this.enterT / 2.2, 0, 1);
      this.y = -120 + (this.baseY + 120) * easeOutCubic(k);
      if (k >= 1) this.entering = false;
      return;
    }
    if (this.dying > 0) {
      this.y += 10 * dt;
      dyingFx(g, this, dt);
      return;
    }
    if (!this.enraged && this.hp < this.maxHp * 0.5) {
      this.enraged = true;
      g.audio.play('bossRoar');
      g.shakeIt(8);
      g.flashIt(0.25, '255,90,60');
      haptic('heavy');
    }
    const sway = WORLD_W / 2 - 78;
    const tx = WORLD_W / 2 + Math.sin(this.t * (this.enraged ? 0.75 : 0.55)) * sway;
    this.x += (tx - this.x) * damp(this.state === 'aim' ? 1.2 : 2.5, dt);
    this.y = this.baseY + Math.sin(this.t * 1.3) * 6;

    this.stateT -= dt;
    switch (this.state) {
      case 'idle':
        if (this.stateT <= 0) this.chooseAttack(g);
        break;
      case 'aim':
        this.aimX = g.player.x;
        this.aimY = g.player.y;
        if (this.stateT <= 0) {
          this.throwSpear(g);
          this.toIdle();
        }
        break;
      case 'fan':
        if (this.stateT <= 0) {
          this.fan(g);
          this.volleys--;
          if (this.volleys > 0) this.stateT = 0.45;
          else this.toIdle();
        }
        break;
      case 'summon':
        if (this.stateT <= 0) {
          const n = this.enraged ? 4 : 3;
          for (let i = 0; i < n; i++) {
            const side = i % 2 ? 1 : -1;
            spawnFreeDiver(g, 'shade', clamp(this.x + side * rand(30, 60), 20, WORLD_W - 20), this.y + 20, this.hpMul);
          }
          g.parts.burst(this.x, this.y + 20, 24, 'purple', { speed: 140, size: 8, life: 0.6 });
          this.toIdle();
        }
        break;
    }
  }

  private toIdle(): void {
    this.state = 'idle';
    this.stateT = this.enraged ? rand(0.7, 1.1) : rand(1.2, 1.8);
  }

  private chooseAttack(g: Game): void {
    const free = g.enemies.filter((e) => e.alive && e.state === 'free').length;
    const pickd = weighted<GoliathState>([
      ['aim', this.spearAway > 0 ? 0 : 40],
      ['fan', 38],
      ['summon', free < 3 ? 22 : 0],
    ]);
    this.state = pickd;
    if (pickd === 'aim') {
      this.stateT = this.enraged ? 0.65 : 0.9;
      g.audio.play('uiOpen', { pitch: 0.5, volume: 0.7 });
    } else if (pickd === 'fan') {
      this.stateT = 0.45;
      this.volleys = this.enraged ? 2 : 1;
    } else {
      this.stateT = 0.6;
      g.audio.play('bossRoar', { volume: 0.7 });
    }
  }

  private throwSpear(g: Game): void {
    const sx = this.x + 50;
    const sy = this.y + 6;
    const dx = this.aimX - sx;
    const dy = Math.max(80, this.aimY - sy);
    const d = Math.hypot(dx, dy);
    const sp = this.enraged ? 470 : 390;
    g.darts.push({ kind: 'spear', x: sx, y: sy, vx: (dx / d) * sp, vy: (dy / d) * sp, r: 6, t: 0, alive: true });
    this.spearAway = 1.4;
    g.audio.play('spear');
    g.shakeIt(3);
  }

  private fan(g: Game): void {
    const n = this.enraged ? 7 : 5;
    const spread = this.enraged ? 1.25 : 0.95;
    const base = Math.atan2(g.player.x - this.x, g.player.y - this.y) * 0.5;
    for (let i = 0; i < n; i++) {
      const a = base + (i / (n - 1) - 0.5) * spread;
      const sp = g.spec.dartSpeed * 0.95;
      g.darts.push({ kind: 'dart', x: this.x, y: this.y + 14, vx: Math.sin(a) * sp, vy: Math.cos(a) * sp, r: 4, t: 0, alive: true });
    }
    g.audio.play('dart', { pitch: 0.8 });
  }

  hitTest(x: number, y: number, r: number): HitPart | null {
    if (circleHit(this.x - 50, this.y + 26, 21, x, y, r)) return 'block';
    if (Math.abs(x - this.x) < 42 + r && Math.abs(y - (this.y + 4)) < 42 + r) return 'hit';
    if (circleHit(this.x - 40, this.y + 4, 17, x, y, r) || circleHit(this.x + 40, this.y + 4, 17, x, y, r)) return 'hit';
    return null;
  }

  rayTest(x: number, hw: number): { y: number; part: HitPart } | null {
    let best: { y: number; part: HitPart } | null = null;
    const sh = circleRay(this.x - 50, this.y + 26, 21, x, hw);
    if (sh !== null) best = { y: sh, part: 'block' };
    if (Math.abs(x - this.x) < 42 + hw) {
      const by = this.y + 46;
      if (!best || by > best.y) best = { y: by, part: 'hit' };
    }
    for (const sx of [-40, 40]) {
      const py = circleRay(this.x + sx, this.y + 4, 17, x, hw);
      if (py !== null && (!best || py > best.y)) best = { y: py, part: 'hit' };
    }
    return best;
  }

  draw(ctx: CanvasRenderingContext2D, g: Game): void {
    const spr = this.enraged ? S.goliathRage : S.goliath;
    blit(ctx, spr, this.x, this.y);
    // spear
    if (this.spearAway <= 0 && this.dying <= 0) {
      const sx = this.x + 50;
      const sy = this.y + 6;
      let rot = Math.PI;
      if (this.state === 'aim') {
        rot = Math.atan2(-(this.aimX - sx), this.aimY - sy);
        const k = 1 - this.stateT / (this.enraged ? 0.65 : 0.9);
        ctx.save();
        ctx.globalAlpha = 0.25 + 0.45 * k * (0.5 + 0.5 * Math.sin(g.t * 30));
        ctx.strokeStyle = '#ff5a3a';
        ctx.lineWidth = 1.2;
        ctx.setLineDash([6, 6]);
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.lineTo(this.aimX, this.aimY);
        ctx.stroke();
        ctx.restore();
      }
      blitRot(ctx, S.spear, sx, sy, rot, 0.9);
      if (this.state === 'aim') {
        ctx.globalCompositeOperation = 'lighter';
        const tipX = sx - Math.sin(rot) * 28;
        const tipY = sy + Math.cos(rot) * 28;
        blitRot(ctx, S.flare, tipX, tipY, g.t * 5, 0.4);
        ctx.globalCompositeOperation = 'source-over';
      }
    }
    if (this.state === 'fan' && this.stateT < 0.4) {
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = 0.8;
      const s = 18 + 10 * Math.sin(g.t * 30);
      ctx.drawImage(S.glow.orange.c, this.x - s, this.y + 8 - s, s * 2, s * 2);
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
    }
    if (this.flash > 0) {
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = this.flash * 6;
      ctx.drawImage(S.glow.white.c, this.x - 60, this.y - 60, 120, 120);
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
    }
  }
}

// ---------------------------------------------------------------------------
// The Dragon — a segmented serpent. Only the head can be hurt.
// ---------------------------------------------------------------------------

type DragonState = 'idle' | 'breath' | 'swoop' | 'rain';

export class Dragon implements Boss {
  readonly kind = 'dragon' as const;
  x = -60;
  y = 60;
  hp: number;
  maxHp: number;
  alive = true;
  entering = true;
  dying = 0;
  enraged = false;
  private t = 0;
  private pathT = 0;
  private enterT = 0;
  private trail: { x: number; y: number }[] = [];
  readonly segs: { x: number; y: number; r: number }[] = [];
  private state: DragonState = 'idle';
  private stateT = 2;
  private swoopK = 0;
  private mouth = 0;
  private flash = 0;
  private rainIdx = -1;
  private rainT = 0;
  private readonly spacing = 15;
  private headAngle = 0;

  constructor(hpMul: number, private readonly worldH: number) {
    this.hp = this.maxHp = Math.round(60 * hpMul);
    for (const r of DRAGON_SEG_RADII) this.segs.push({ x: -60, y: 60, r });
    for (let i = 0; i < 120; i++) this.trail.push({ x: -60 - i * 2, y: 60 });
  }

  flashHit(): void {
    this.flash = 0.08;
  }

  bodyPoint(): { x: number; y: number } {
    if (Math.random() < 0.35) return { x: this.x + rand(-14, 14), y: this.y + rand(-14, 14) };
    const s = this.segs[Math.floor(Math.random() * this.segs.length)];
    return { x: s.x + rand(-s.r, s.r), y: s.y + rand(-s.r, s.r) };
  }

  private pathPos(t: number): { x: number; y: number } {
    const base = 118 + this.swoopK * (this.worldH * 0.5 - 118);
    return {
      x: WORLD_W / 2 + Math.sin(t * 0.85) * (WORLD_W / 2 - 46),
      y: base + Math.sin(t * 1.7) * (46 - this.swoopK * 20),
    };
  }

  update(g: Game, dt: number): void {
    this.t += dt;
    this.flash = Math.max(0, this.flash - dt);
    this.mouth = Math.max(0, this.mouth - dt * 2);
    let nx: number;
    let ny: number;
    if (this.entering) {
      this.enterT += dt;
      const k = clamp(this.enterT / 2.4, 0, 1);
      const target = this.pathPos(0);
      nx = -60 + (target.x + 60) * easeOutCubic(k);
      ny = -40 + (target.y + 40) * Math.sin((k * Math.PI) / 2);
      if (k >= 1) this.entering = false;
    } else if (this.dying > 0) {
      nx = this.x + Math.sin(this.t * 9) * 0.6;
      ny = this.y + 6 * dt;
    } else {
      this.pathT += dt * (this.enraged ? 1.25 : 1);
      const p = this.pathPos(this.pathT);
      nx = p.x;
      ny = p.y;
    }
    const mdx = nx - this.x;
    const mdy = ny - this.y;
    if (Math.abs(mdx) + Math.abs(mdy) > 0.01) this.headAngle = Math.atan2(mdy, mdx);
    this.x = nx;
    this.y = ny;
    // record trail
    const last = this.trail[0];
    if (Math.hypot(this.x - last.x, this.y - last.y) >= 2) {
      this.trail.unshift({ x: this.x, y: this.y });
      if (this.trail.length > 160) this.trail.length = 160;
    }
    // place segments along the trail
    let acc = 0;
    let si = 0;
    let need = this.spacing + 6;
    for (let i = 1; i < this.trail.length && si < this.segs.length; i++) {
      const a = this.trail[i - 1];
      const b = this.trail[i];
      const d = Math.hypot(b.x - a.x, b.y - a.y);
      while (acc + d >= need && si < this.segs.length) {
        const k = (need - acc) / d;
        this.segs[si].x = a.x + (b.x - a.x) * k;
        this.segs[si].y = a.y + (b.y - a.y) * k;
        si++;
        need += this.spacing - si * 0.35;
      }
      acc += d;
    }

    if (this.entering) return;
    if (this.dying > 0) {
      dyingFx(g, this, dt);
      return;
    }
    if (!this.enraged && this.hp < this.maxHp * 0.5) {
      this.enraged = true;
      g.audio.play('bossRoar');
      g.shakeIt(8);
      g.flashIt(0.25, '255,60,80');
      haptic('heavy');
    }

    // rain of fire from the body
    if (this.rainIdx >= 0) {
      this.rainT -= dt;
      if (this.rainT <= 0) {
        const s = this.segs[this.rainIdx];
        g.darts.push({ kind: 'fire', x: s.x, y: s.y + s.r, vx: 0, vy: g.spec.dartSpeed * 0.85, r: 5, t: 0, alive: true });
        this.rainIdx -= this.enraged ? 1 : 2;
        this.rainT = 0.09;
        if (this.rainIdx < 0) g.audio.play('dart', { pitch: 0.7 });
      }
    }

    this.stateT -= dt;
    switch (this.state) {
      case 'idle':
        this.swoopK = Math.max(0, this.swoopK - dt * 0.8);
        if (this.stateT <= 0) {
          this.state = weighted<DragonState>([
            ['breath', 45],
            ['swoop', this.swoopK > 0 ? 0 : 25],
            ['rain', this.rainIdx >= 0 ? 0 : 30],
          ]);
          this.stateT = this.state === 'breath' ? 0.6 : this.state === 'swoop' ? 3.2 : 0.2;
          if (this.state === 'breath') g.audio.play('bossRoar', { volume: 0.55, pitch: 1.2 });
          if (this.state === 'swoop') g.audio.play('dive', { pitch: 0.6 });
        }
        break;
      case 'breath':
        this.mouth = 1;
        if (this.stateT <= 0) {
          const n = this.enraged ? 9 : 6;
          const aim = Math.atan2(g.player.x - this.x, g.player.y - this.y);
          for (let i = 0; i < n; i++) {
            const a = aim + (i / (n - 1) - 0.5) * (this.enraged ? 1.1 : 0.8);
            const sp = g.spec.dartSpeed * rand(0.9, 1.1);
            g.darts.push({ kind: 'fire', x: this.x, y: this.y + 16, vx: Math.sin(a) * sp, vy: Math.cos(a) * sp, r: 5, t: 0, alive: true });
          }
          g.audio.play('spear', { pitch: 1.3 });
          g.parts.burst(this.x, this.y + 18, 16, 'orange', { speed: 160, size: 7, life: 0.4, angle: Math.PI, spread: 1.2 });
          this.toIdle();
        }
        break;
      case 'swoop':
        this.swoopK = Math.min(1, this.swoopK + dt * 1.2);
        if (this.stateT <= 0) this.toIdle();
        break;
      case 'rain':
        if (this.stateT <= 0) {
          this.rainIdx = this.segs.length - 1;
          this.rainT = 0;
          this.toIdle();
        }
        break;
    }
  }

  private toIdle(): void {
    this.state = 'idle';
    this.stateT = this.enraged ? rand(0.6, 1.0) : rand(1.1, 1.7);
  }

  hitTest(x: number, y: number, r: number): HitPart | null {
    if (circleHit(this.x, this.y, 18, x, y, r)) return 'hit';
    for (const s of this.segs) if (circleHit(s.x, s.y, s.r, x, y, r)) return 'block';
    return null;
  }

  rayTest(x: number, hw: number): { y: number; part: HitPart } | null {
    let best: { y: number; part: HitPart } | null = null;
    const h = circleRay(this.x, this.y, 18, x, hw);
    if (h !== null) best = { y: h, part: 'hit' };
    for (const s of this.segs) {
      const sy = circleRay(s.x, s.y, s.r, x, hw);
      if (sy !== null && (!best || sy > best.y)) best = { y: sy, part: 'block' };
    }
    return best;
  }

  draw(ctx: CanvasRenderingContext2D, g: Game): void {
    for (let i = this.segs.length - 1; i >= 0; i--) {
      const s = this.segs[i];
      blit(ctx, S.dragonSeg[i], s.x, s.y);
    }
    const rot = this.headAngle - Math.PI / 2;
    const tilt = clamp(Math.sin(rot) * 0.5, -0.5, 0.5);
    blitRot(ctx, S.dragonHead[this.mouth > 0.3 ? 1 : 0], this.x, this.y, -tilt);
    if (this.flash > 0) {
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = this.flash * 6;
      ctx.drawImage(S.glow.white.c, this.x - 34, this.y - 34, 68, 68);
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
    }
    if (this.enraged) {
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = 0.35 + 0.2 * Math.sin(g.t * 8);
      ctx.drawImage(S.glow.red.c, this.x - 40, this.y - 40, 80, 80);
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
    }
  }
}

export function createBoss(kind: BossKind, hpMul: number, worldH: number): Boss {
  return kind === 'goliath' ? new Goliath(hpMul, worldH) : new Dragon(hpMul, worldH);
}

