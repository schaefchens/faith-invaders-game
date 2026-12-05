/**
 * Shared boss machinery: entering, phases, dying, hit helpers.
 *
 * Every boss fights in phases. `marks` are the health fractions where a phase ends (e.g. [0.66, 0.33]
 * → three phases). Damage never skips a phase: it stops at the mark, the boss becomes untouchable for
 * a short transition (roar, golden aura, the next phase's title), then fights on with new patterns.
 */
import { WORLD_W } from '../../core/balance';
import { rand } from '../../core/math';
import type { BossKind } from '../../core/types';
import { S } from '../../render/sprites';
import type { Game } from '../../game';
import type { Target } from '../shots';

export type HitPart = 'hit' | 'block';
export type DamageResult = 'immune' | 'hit' | 'phase' | 'dead';

export interface Boss extends Target {
  kind: BossKind;
  hp: number;
  maxHp: number;
  entering: boolean;
  dying: number;
  /** Past the first phase (used for colouring the health bar). */
  readonly enraged: boolean;
  /** 0-based phase index. */
  phase: number;
  readonly phaseCount: number;
  /** Health fractions where the phases end, highest first. */
  readonly marks: readonly number[];
  /** > 0 while changing phase: the boss can't be hurt. */
  transT: number;
  takeDamage(g: Game, dmg: number): DamageResult;
  update(g: Game, dt: number): void;
  draw(ctx: CanvasRenderingContext2D, g: Game): void;
  hitTest(x: number, y: number, r: number): HitPart | null;
  rayTest(x: number, hw: number): { y: number; part: HitPart } | null;
  flashHit(): void;
  /** Random point on the body (for effects). */
  bodyPoint(): { x: number; y: number };
}

export function circleHit(cx: number, cy: number, cr: number, x: number, y: number, r: number): boolean {
  const dx = cx - x;
  const dy = cy - y;
  return dx * dx + dy * dy <= (cr + r) * (cr + r);
}

/** Lowest y where a vertical ray of half-width hw at x meets the circle (null: misses). */
export function circleRay(cx: number, cy: number, cr: number, x: number, hw: number): number | null {
  const dx = Math.abs(cx - x);
  if (dx > cr + hw) return null;
  const inner = Math.max(0, dx - hw);
  return cy + Math.sqrt(Math.max(0, cr * cr - inner * inner));
}

/** Axis-aligned box helpers (centre x/y, half sizes). */
export function boxHit(cx: number, cy: number, hw: number, hh: number, x: number, y: number, r: number): boolean {
  return Math.abs(x - cx) < hw + r && Math.abs(y - cy) < hh + r;
}

export function boxRay(cx: number, cy: number, hw: number, hh: number, x: number, rhw: number): number | null {
  return Math.abs(x - cx) < hw + rhw ? cy + hh : null;
}

/** Keeps the lower (nearer to the Dove) of two ray results. */
export function lower(
  a: { y: number; part: HitPart } | null,
  y: number | null,
  part: HitPart,
): { y: number; part: HitPart } | null {
  if (y === null) return a;
  return !a || y > a.y ? { y, part } : a;
}

export abstract class BossBase implements Boss {
  abstract readonly kind: BossKind;
  x = WORLD_W / 2;
  y = -120;
  hp: number;
  maxHp: number;
  alive = true;
  entering = true;
  dying = 0;
  phase = 0;
  transT = 0;
  protected t = 0;
  protected flash = 0;
  /** Seconds of untouchable transition between phases. */
  protected transDur = 1.4;

  constructor(
    hpBase: number,
    protected readonly hpMul: number,
    readonly marks: readonly number[],
    protected readonly worldH: number,
  ) {
    this.hp = this.maxHp = Math.round(hpBase * hpMul);
  }

  get phaseCount(): number {
    return this.marks.length + 1;
  }
  get enraged(): boolean {
    return this.phase > 0;
  }
  /** In the final phase. */
  get last(): boolean {
    return this.phase >= this.marks.length;
  }

  takeDamage(g: Game, dmg: number): DamageResult {
    if (this.transT > 0 || this.entering || this.dying > 0) return 'immune';
    this.hp -= dmg;
    if (this.phase < this.marks.length) {
      const floor = this.maxHp * this.marks[this.phase];
      if (this.hp <= floor) {
        this.hp = floor;
        this.phase++;
        this.transT = this.transDur;
        this.onPhase(g);
        return 'phase';
      }
    }
    if (this.hp <= 0) {
      this.hp = 0;
      return 'dead';
    }
    return 'hit';
  }

  flashHit(): void {
    this.flash = 0.08;
  }

  abstract bodyPoint(): { x: number; y: number };
  abstract hitTest(x: number, y: number, r: number): HitPart | null;
  abstract rayTest(x: number, hw: number): { y: number; part: HitPart } | null;
  abstract draw(ctx: CanvasRenderingContext2D, g: Game): void;

  update(g: Game, dt: number): void {
    this.t += dt;
    this.flash = Math.max(0, this.flash - dt);
    this.move(g, dt);
    if (this.entering) {
      if (this.enter(g, dt)) this.entering = false;
      return;
    }
    if (this.dying > 0) {
      this.dyingMove(g, dt);
      dyingFx(g, this, dt);
      return;
    }
    if (this.transT > 0) {
      this.transT = Math.max(0, this.transT - dt);
      this.transition(g, dt);
      return;
    }
    this.act(g, dt);
  }

  /** Runs every frame before anything else (bodies that trail, sway …). */
  protected move(_g: Game, _dt: number): void {}
  /** Fly in; return true when arrived. */
  protected abstract enter(g: Game, dt: number): boolean;
  /** Fight (only while not entering, dying or changing phase). */
  protected abstract act(g: Game, dt: number): void;
  /** During the phase change. */
  protected transition(_g: Game, _dt: number): void {}
  protected dyingMove(_g: Game, dt: number): void {
    this.y += 10 * dt;
  }
  /** A new phase began (this.phase is the new index). */
  protected onPhase(_g: Game): void {}

  /** White hit flash and the golden phase-change aura around (x, y). */
  protected drawFx(ctx: CanvasRenderingContext2D, g: Game, x: number, y: number, r: number): void {
    if (this.flash <= 0 && this.transT <= 0) return;
    ctx.globalCompositeOperation = 'lighter';
    if (this.flash > 0) {
      // a softer glow with Flashes off: the boss is big and gets hit several times a second
      ctx.globalAlpha = this.flash * (g.save.data.settings.flashes ? 6 : 2);
      ctx.drawImage(S.glow.white.c, x - r, y - r, r * 2, r * 2);
    }
    if (this.transT > 0) {
      const k = this.transT / this.transDur;
      const s = r * (1.1 + 0.25 * Math.sin(g.t * 18));
      ctx.globalAlpha = 0.35 + 0.4 * k;
      ctx.drawImage(S.glow.gold.c, x - s, y - s, s * 2, s * 2);
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  }

  /** Aimed shot helper. */
  protected aimAt(g: Game, x: number, y: number): number {
    return Math.atan2(g.player.x - x, g.player.y - y);
  }
}

export function dyingFx(g: Game, b: Boss, dt: number): boolean {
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

/** Fires one projectile of the given kind. */
export function shoot(
  g: Game,
  kind: 'dart' | 'spear' | 'fire' | 'wheel' | 'water' | 'shard',
  x: number,
  y: number,
  angle: number,
  speed: number,
  r?: number,
): void {
  const R = r ?? (kind === 'spear' ? 6 : kind === 'wheel' ? 11 : kind === 'fire' ? 5 : 4);
  g.darts.push({ kind, x, y, vx: Math.sin(angle) * speed, vy: Math.cos(angle) * speed, r: R, t: 0, alive: true });
}

/** Damage the Dove if it touches a circle (bosses that ram). */
export function contact(g: Game, x: number, y: number, r: number): void {
  const p = g.player;
  if (!p.visible || !g.playerVulnerable) return;
  if (Math.hypot(p.x - x, p.y - y) < r + 12) g.damagePlayer('collide', p.x, p.y);
}
