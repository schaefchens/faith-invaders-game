/**
 * Apollyon, king of the locusts (Revelation 9).
 *  I    swarms of locusts, scorpion-tail stings
 *  II   "the smoke of the pit": dive-bombs straight down at the Dove (telegraphed); the impact sends a
 *       blast wave that tears away every shield (take cover behind a rock)
 *  III  "Abaddon": bigger swarms, five-barb stings, dives more often
 */
import { haptic } from '../../core/bridge';
import { WORLD_W } from '../../core/balance';
import { clamp, damp, easeOutCubic, rand, weighted } from '../../core/math';
import { B } from '../../render/bossSprites';
import { S, blit } from '../../render/sprites';
import type { Game } from '../../game';
import { spawnFreeDiver } from '../enemies';
import { Shockwave } from '../shockwave';
import { BossBase, circleHit, circleRay, contact, lower, shoot, type HitPart } from './base';

type State = 'idle' | 'swarm' | 'sting' | 'aim' | 'dive' | 'rise';

export class Apollyon extends BossBase {
  readonly kind = 'apollyon' as const;
  private enterT = 0;
  private readonly baseY: number;
  private state: State = 'idle';
  private stateT = 1.6;
  private barbs = 0;
  private diveX = 0;
  private hoverT = 0;
  private smoke: { x: number; y: number; r: number; t: number }[] = [];

  constructor(hpMul: number, worldH: number) {
    super(64, hpMul, [0.66, 0.33], worldH);
    this.baseY = Math.min(112, worldH * 0.22);
  }

  bodyPoint(): { x: number; y: number } {
    return { x: this.x + rand(-40, 40), y: this.y + rand(-30, 40) };
  }

  protected override move(g: Game, dt: number): void {
    // smoke of the pit drifts around him from phase II on
    if (this.phase >= 1 && this.dying <= 0 && Math.random() < dt * 3) {
      this.smoke.push({ x: this.x + rand(-60, 60), y: this.y + rand(-20, 40), r: rand(14, 26), t: 0 });
    }
    for (const s of this.smoke) {
      s.t += dt;
      s.y -= 8 * dt;
    }
    this.smoke = this.smoke.filter((s) => s.t < 2.2);
    if (this.state === 'dive') contact(g, this.x, this.y + 6, 30);
  }

  protected enter(_g: Game, dt: number): boolean {
    this.enterT += dt;
    const k = clamp(this.enterT / 2.2, 0, 1);
    this.y = -120 + (this.baseY + 120) * easeOutCubic(k);
    return k >= 1;
  }

  protected override onPhase(g: Game): void {
    this.state = 'rise';
    this.stateT = 2;
    g.audio.play('bossRoar', { pitch: 1.2 });
    haptic('heavy');
  }

  protected override transition(_g: Game, dt: number): void {
    // climb back to the hover band if the phase broke mid-dive
    this.y += (this.baseY - this.y) * damp(4, dt);
  }

  private hover(dt: number): void {
    this.hoverT += dt * [0.7, 0.85, 1][this.phase];
    const tx = WORLD_W / 2 + Math.sin(this.hoverT) * (WORLD_W / 2 - 74);
    const ty = this.baseY + Math.sin(this.hoverT * 2) * 18;
    this.x += (tx - this.x) * damp(2.4, dt);
    this.y += (ty - this.y) * damp(3, dt);
  }

  protected act(g: Game, dt: number): void {
    this.stateT -= dt;
    switch (this.state) {
      case 'idle':
        this.hover(dt);
        if (this.stateT <= 0) this.choose(g);
        break;
      case 'swarm':
        this.hover(dt);
        if (this.stateT <= 0) {
          const n = [3, 4, 6][this.phase];
          for (let i = 0; i < n; i++) {
            const a = (i / n) * Math.PI * 2;
            spawnFreeDiver(g, 'locust', clamp(this.x + Math.cos(a) * 46, 20, WORLD_W - 20), this.y + 10 + Math.sin(a) * 20, this.hpMul * 0.8);
          }
          g.parts.burst(this.x, this.y, 28, 'orange', { speed: 150, size: 7, life: 0.6 });
          g.audio.play('dive', { pitch: 1.4, volume: 0.7 });
          this.toIdle();
        }
        break;
      case 'sting':
        this.hover(dt * 0.4);
        if (this.stateT <= 0) {
          const tx = this.x + 19;
          const ty = this.y + 34;
          const a = this.aimAt(g, tx, ty);
          const spread = this.barbs > 1 ? 0.12 : 0;
          shoot(g, 'dart', tx, ty, a + rand(-spread, spread), g.spec.dartSpeed * 1.15);
          g.audio.play('dart', { pitch: 1.2 });
          this.barbs--;
          if (this.barbs > 0) this.stateT = 0.13;
          else this.toIdle();
        }
        break;
      case 'aim':
        // telegraph: a red line straight down where he will strike
        this.diveX = clamp(g.player.x, 50, WORLD_W - 50);
        this.x += (this.diveX - this.x) * damp(6, dt);
        if (this.stateT <= 0) {
          this.state = 'dive';
          this.stateT = 3;
          g.audio.play('dive', { pitch: 0.7 });
          haptic('medium');
        }
        break;
      case 'dive': {
        this.y += 560 * dt;
        const bottom = g.worldH * 0.62;
        if (this.y >= bottom) {
          this.y = bottom;
          this.state = 'rise';
          this.stateT = 2;
          g.shakeIt(8);
          g.parts.burst(this.x, this.y + 30, 24, 'orange', { speed: 220, size: 7, life: 0.6 });
          g.parts.burst(this.x, this.y + 30, 12, 'smoke', { speed: 90, size: 14, life: 0.9 });
          // the pit bursts open: a blast wave rolls out from the impact
          g.shockwaves.push(new Shockwave(this.x, this.y + 30, g.worldH));
          g.audio.play('spear', { pitch: 0.6 });
          haptic('heavy');
        }
        break;
      }
      case 'rise':
        this.y += (this.baseY - this.y) * damp(3, dt);
        if (Math.abs(this.y - this.baseY) < 4 || this.stateT <= 0) this.toIdle();
        break;
    }
  }

  private toIdle(): void {
    this.state = 'idle';
    this.stateT = [rand(1.1, 1.6), rand(0.9, 1.3), rand(0.6, 1.0)][this.phase];
  }

  private choose(g: Game): void {
    const free = g.enemies.filter((e) => e.alive && e.state === 'free').length;
    this.state = weighted<State>([
      ['swarm', free < [4, 5, 7][this.phase] ? 30 : 0],
      ['sting', 40],
      ['aim', this.phase >= 1 ? [0, 22, 32][this.phase] : 0],
    ]);
    if (this.state === 'swarm') {
      this.stateT = 0.5;
      g.audio.play('bossRoar', { volume: 0.6, pitch: 1.4 });
    } else if (this.state === 'sting') {
      this.barbs = this.phase === 2 ? 5 : 3;
      this.stateT = 0.35;
    } else {
      this.stateT = this.phase === 2 ? 0.65 : 0.85;
      g.audio.play('uiOpen', { pitch: 0.45, volume: 0.8 });
    }
  }

  hitTest(x: number, y: number, r: number): HitPart | null {
    if (circleHit(this.x + 19, this.y + 34, 9, x, y, r)) return 'block';
    if (circleHit(this.x, this.y - 6, 24, x, y, r) || circleHit(this.x, this.y + 22, 16, x, y, r) || circleHit(this.x, this.y - 30, 12, x, y, r)) return 'hit';
    return null;
  }

  rayTest(x: number, hw: number): { y: number; part: HitPart } | null {
    let best = lower(null, circleRay(this.x, this.y - 6, 24, x, hw), 'hit');
    best = lower(best, circleRay(this.x, this.y + 22, 16, x, hw), 'hit');
    best = lower(best, circleRay(this.x, this.y - 30, 12, x, hw), 'hit');
    best = lower(best, circleRay(this.x + 19, this.y + 34, 9, x, hw), 'block');
    return best;
  }

  draw(ctx: CanvasRenderingContext2D, g: Game): void {
    // smoke behind him
    for (const s of this.smoke) {
      const k = 1 - s.t / 2.2;
      ctx.globalAlpha = 0.35 * k;
      const r = s.r * (1 + s.t * 0.4);
      ctx.drawImage(S.glow.smoke.c, s.x - r, s.y - r, r * 2, r * 2);
    }
    ctx.globalAlpha = 1;
    if (this.state === 'aim') {
      const k = 0.5 + 0.5 * Math.sin(g.t * 30);
      ctx.save();
      ctx.globalAlpha = 0.25 + 0.35 * k;
      ctx.strokeStyle = '#ff5a3a';
      ctx.lineWidth = 1.4;
      ctx.setLineDash([7, 7]);
      ctx.beginPath();
      ctx.moveTo(this.diveX, this.y + 40);
      ctx.lineTo(this.diveX, g.worldH * 0.62 + 40);
      ctx.stroke();
      ctx.restore();
    }
    const flap = Math.floor(this.t * (this.state === 'dive' ? 6 : 18)) % 2;
    blit(ctx, B.apollyon[flap], this.x, this.y);
    if (this.phase === 2) {
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = 0.3 + 0.2 * Math.sin(g.t * 9);
      ctx.drawImage(S.glow.red.c, this.x - 46, this.y - 46, 92, 92);
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
    }
    this.drawFx(ctx, g, this.x, this.y, 56);
  }
}
