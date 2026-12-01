/**
 * The Dragon (Revelation 12) — a segmented serpent. Only the head can be hurt; the body blocks.
 *  I    fire breath, swoops, fire rain from the body
 *  II   "a great red dragon": faster, wider breath, denser rain
 *  III  "the great dragon was cast out": flies lower, double breath, rain from every scale, and
 *       "great wrath" (Rev 12:12): the head glows, then a blast wave that tears away every shield
 */
import { WORLD_W } from '../../core/balance';
import { clamp, easeOutCubic, rand, weighted } from '../../core/math';
import { DRAGON_SEG_RADII, S, blit, blitRot } from '../../render/sprites';
import type { Game } from '../../game';
import { haptic } from '../../core/bridge';
import { Shockwave } from '../shockwave';
import { BossBase, circleHit, circleRay, lower, type HitPart } from './base';

type State = 'idle' | 'breath' | 'swoop' | 'rain' | 'wrath';

/** Seconds of glowing before the wrath wave. */
const WRATH_TELL = 1.0;

export class Dragon extends BossBase {
  readonly kind = 'dragon' as const;
  private pathT = 0;
  private enterT = 0;
  private trail: { x: number; y: number }[] = [];
  readonly segs: { x: number; y: number; r: number }[] = [];
  private state: State = 'idle';
  private stateT = 2;
  private swoopK = 0;
  private mouth = 0;
  private rainIdx = -1;
  private rainT = 0;
  private breaths = 0;
  private readonly spacing = 15;
  private headAngle = 0;
  /** Phase III: the whole flight path sinks. */
  private low = 0;
  private wrathCd = 2;

  constructor(hpMul: number, worldH: number) {
    super(66, hpMul, [0.66, 0.33], worldH);
    this.x = -60;
    this.y = 60;
    for (const r of DRAGON_SEG_RADII) this.segs.push({ x: -60, y: 60, r });
    for (let i = 0; i < 120; i++) this.trail.push({ x: -60 - i * 2, y: 60 });
  }

  bodyPoint(): { x: number; y: number } {
    if (Math.random() < 0.35) return { x: this.x + rand(-14, 14), y: this.y + rand(-14, 14) };
    const s = this.segs[Math.floor(Math.random() * this.segs.length)];
    return { x: s.x + rand(-s.r, s.r), y: s.y + rand(-s.r, s.r) };
  }

  private pathPos(t: number): { x: number; y: number } {
    const top = 118 + this.low * 50;
    const base = top + this.swoopK * (this.worldH * 0.5 - top);
    return {
      x: WORLD_W / 2 + Math.sin(t * 0.85) * (WORLD_W / 2 - 46),
      y: base + Math.sin(t * 1.7) * (46 - this.swoopK * 20),
    };
  }

  protected override move(_g: Game, dt: number): void {
    this.mouth = Math.max(0, this.mouth - dt * 2);
    if (this.phase >= 2) this.low = Math.min(1, this.low + dt * 0.5);
    let nx: number;
    let ny: number;
    if (this.entering) {
      this.enterT += dt;
      const k = clamp(this.enterT / 2.4, 0, 1);
      const target = this.pathPos(0);
      nx = -60 + (target.x + 60) * easeOutCubic(k);
      ny = -40 + (target.y + 40) * Math.sin((k * Math.PI) / 2);
    } else if (this.dying > 0) {
      nx = this.x + Math.sin(this.t * 9) * 0.6;
      ny = this.y + 6 * dt;
    } else {
      this.pathT += dt * (this.transT > 0 ? 0.35 : [1, 1.25, 1.35][this.phase]);
      const p = this.pathPos(this.pathT);
      nx = p.x;
      ny = p.y;
    }
    const mdx = nx - this.x;
    const mdy = ny - this.y;
    if (Math.abs(mdx) + Math.abs(mdy) > 0.01) this.headAngle = Math.atan2(mdy, mdx);
    this.x = nx;
    this.y = ny;
    const last = this.trail[0];
    if (Math.hypot(this.x - last.x, this.y - last.y) >= 2) {
      this.trail.unshift({ x: this.x, y: this.y });
      if (this.trail.length > 160) this.trail.length = 160;
    }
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
  }

  protected enter(): boolean {
    return this.enterT >= 2.4;
  }

  protected override dyingMove(): void {
    /* handled in move() */
  }

  protected override onPhase(): void {
    this.state = 'idle';
    this.stateT = 0.5;
    this.rainIdx = -1;
    this.swoopK = 0;
  }

  protected act(g: Game, dt: number): void {
    const p = this.phase;
    this.wrathCd -= dt;
    // rain of fire from the body
    if (this.rainIdx >= 0) {
      this.rainT -= dt;
      if (this.rainT <= 0) {
        const s = this.segs[this.rainIdx];
        g.darts.push({ kind: 'fire', x: s.x, y: s.y + s.r, vx: 0, vy: g.spec.dartSpeed * 0.85, r: 5, t: 0, alive: true });
        this.rainIdx -= p === 0 ? 2 : 1;
        this.rainT = p === 2 ? 0.07 : 0.09;
        if (this.rainIdx < 0) g.audio.play('dart', { pitch: 0.7 });
      }
    }

    this.stateT -= dt;
    switch (this.state) {
      case 'idle':
        this.swoopK = Math.max(0, this.swoopK - dt * 0.8);
        if (this.stateT <= 0) {
          this.state = weighted<State>([
            ['breath', 45],
            ['swoop', this.swoopK > 0 || p === 2 ? 0 : 25],
            ['rain', this.rainIdx >= 0 ? 0 : 30],
            ['wrath', p === 2 && this.wrathCd <= 0 ? 30 : 0],
          ]);
          this.stateT = this.state === 'breath' ? 0.6 : this.state === 'swoop' ? 3.2 : this.state === 'wrath' ? WRATH_TELL : 0.2;
          if (this.state === 'wrath') g.audio.play('bossRoar', { pitch: 0.7 });
          this.breaths = p === 2 ? 2 : 1;
          if (this.state === 'breath') g.audio.play('bossRoar', { volume: 0.55, pitch: 1.2 });
          if (this.state === 'swoop') g.audio.play('dive', { pitch: 0.6 });
        }
        break;
      case 'breath':
        this.mouth = 1;
        if (this.stateT <= 0) {
          const n = p === 0 ? 6 : 9;
          const aim = this.aimAt(g, this.x, this.y);
          for (let i = 0; i < n; i++) {
            const a = aim + (i / (n - 1) - 0.5) * (p === 0 ? 0.8 : 1.1);
            const sp = g.spec.dartSpeed * rand(0.9, 1.1);
            g.darts.push({ kind: 'fire', x: this.x, y: this.y + 16, vx: Math.sin(a) * sp, vy: Math.cos(a) * sp, r: 5, t: 0, alive: true });
          }
          g.audio.play('spear', { pitch: 1.3 });
          g.parts.burst(this.x, this.y + 18, 16, 'orange', { speed: 160, size: 7, life: 0.4, angle: Math.PI, spread: 1.2 });
          this.breaths--;
          if (this.breaths > 0) this.stateT = 0.4;
          else this.toIdle();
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
      case 'wrath':
        this.mouth = 1;
        if (this.stateT <= 0) {
          g.shockwaves.push(new Shockwave(this.x, this.y, g.worldH));
          g.audio.play('spear', { pitch: 0.55 });
          g.shakeIt(8);
          g.flashIt(0.18, '255,70,60');
          haptic('heavy');
          this.wrathCd = rand(5.5, 7);
          this.toIdle();
        }
        break;
    }
  }

  private toIdle(): void {
    this.state = 'idle';
    this.stateT = this.phase === 0 ? rand(1.1, 1.7) : rand(0.6, 1.0);
  }

  hitTest(x: number, y: number, r: number): HitPart | null {
    if (circleHit(this.x, this.y, 18, x, y, r)) return 'hit';
    for (const s of this.segs) if (circleHit(s.x, s.y, s.r, x, y, r)) return 'block';
    return null;
  }

  rayTest(x: number, hw: number): { y: number; part: HitPart } | null {
    let best = lower(null, circleRay(this.x, this.y, 18, x, hw), 'hit');
    for (const s of this.segs) best = lower(best, circleRay(s.x, s.y, s.r, x, hw), 'block');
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
    if (this.phase > 0) {
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = (0.3 + 0.2 * Math.sin(g.t * 8)) * (this.phase === 2 ? 1.4 : 1);
      ctx.drawImage(S.glow.red.c, this.x - 40, this.y - 40, 80, 80);
      if (this.state === 'wrath') {
        // the tell: a swelling, flickering red glow before the wave
        const k = 1 - this.stateT / WRATH_TELL;
        const s = 30 + 60 * k;
        ctx.globalAlpha = 0.4 + 0.5 * k * (0.6 + 0.4 * Math.sin(g.t * 40));
        ctx.drawImage(S.glow.red.c, this.x - s, this.y - s, s * 2, s * 2);
      }
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
    }
    this.drawFx(ctx, g, this.x, this.y, 34);
  }
}
