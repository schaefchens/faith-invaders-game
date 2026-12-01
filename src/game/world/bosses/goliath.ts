/**
 * Goliath (1 Samuel 17) — spear throws, dart fans, summoned shades.
 *  I    the champion of Gath
 *  II   "the staff of his spear was like a weaver's beam": faster spear, double fans
 *  III  "one bearing a shield went before him": a shield bearer walks in front and blocks shots
 */
import { haptic } from '../../core/bridge';
import { WORLD_W } from '../../core/balance';
import { clamp, damp, easeOutCubic, rand, weighted } from '../../core/math';
import { B } from '../../render/bossSprites';
import { S, blit, blitRot } from '../../render/sprites';
import type { Game } from '../../game';
import { spawnFreeDiver } from '../enemies';
import { BossBase, circleHit, circleRay, lower, type HitPart } from './base';

type State = 'idle' | 'aim' | 'fan' | 'summon';

const AIM = [0.9, 0.7, 0.62];
const SPEAR_SPEED = [390, 450, 480];
const FAN = [5, 7, 7];
const VOLLEYS = [1, 2, 2];

export class Goliath extends BossBase {
  readonly kind = 'goliath' as const;
  private enterT = 0;
  private readonly baseY: number;
  private state: State = 'idle';
  private stateT = 1.5;
  private spearAway = 0;
  private aimX = 0;
  private aimY = 0;
  private volleys = 0;
  /** Shield bearer (phase III): 0 → 1 while he steps out. */
  private bearerK = 0;
  private bearerX = WORLD_W / 2;

  constructor(hpMul: number, worldH: number) {
    super(60, hpMul, [0.66, 0.33], worldH);
    this.baseY = Math.min(118, worldH * 0.24);
  }

  bodyPoint(): { x: number; y: number } {
    return { x: this.x + rand(-50, 50), y: this.y + rand(-40, 40) };
  }

  private get bearerY(): number {
    return this.y + 30 + 48 * this.bearerK;
  }

  protected override move(_g: Game, dt: number): void {
    this.spearAway = Math.max(0, this.spearAway - dt);
    if (this.phase >= 2) this.bearerK = Math.min(1, this.bearerK + dt * 0.9);
    // the bearer keeps between the Dove and his master
    const want = clamp(this.x + Math.sin(this.t * 1.7) * 64, 30, WORLD_W - 30);
    this.bearerX += (want - this.bearerX) * damp(3, dt);
  }

  protected enter(_g: Game, dt: number): boolean {
    this.enterT += dt;
    const k = clamp(this.enterT / 2.2, 0, 1);
    this.y = -120 + (this.baseY + 120) * easeOutCubic(k);
    return k >= 1;
  }

  protected override transition(g: Game, dt: number): void {
    this.y = this.baseY + Math.sin(this.t * 9) * 2;
    if (this.phase >= 2 && Math.random() < dt * 20) g.parts.spawn(this.bearerX + rand(-14, 14), this.bearerY + 10, 0, rand(20, 50), 'dust', rand(4, 7), 0.5, 0);
  }

  protected override onPhase(g: Game): void {
    this.state = 'idle';
    this.stateT = 0.6;
    if (this.phase >= 2) this.bearerX = this.x;
    g.audio.play('bossRoar');
    haptic('heavy');
  }

  protected act(g: Game, dt: number): void {
    const p = this.phase;
    const sway = WORLD_W / 2 - 78;
    const tx = WORLD_W / 2 + Math.sin(this.t * (0.55 + 0.12 * p)) * sway;
    this.x += (tx - this.x) * damp(this.state === 'aim' ? 1.2 : 2.5, dt);
    this.y = this.baseY + Math.sin(this.t * 1.3) * 6;

    this.stateT -= dt;
    switch (this.state) {
      case 'idle':
        if (this.stateT <= 0) this.choose(g);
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
          const n = p === 1 ? 4 : 3;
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
    this.stateT = this.phase === 0 ? rand(1.2, 1.8) : this.phase === 1 ? rand(0.8, 1.2) : rand(0.7, 1.05);
  }

  private choose(g: Game): void {
    const free = g.enemies.filter((e) => e.alive && e.state === 'free').length;
    this.state = weighted<State>([
      ['aim', this.spearAway > 0 ? 0 : 40],
      ['fan', 38],
      ['summon', free < 3 ? 22 : 0],
    ]);
    if (this.state === 'aim') {
      this.stateT = AIM[this.phase];
      g.audio.play('uiOpen', { pitch: 0.5, volume: 0.7 });
    } else if (this.state === 'fan') {
      this.stateT = 0.45;
      this.volleys = VOLLEYS[this.phase];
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
    const sp = SPEAR_SPEED[this.phase];
    g.darts.push({ kind: 'spear', x: sx, y: sy, vx: (dx / d) * sp, vy: (dy / d) * sp, r: 6, t: 0, alive: true });
    this.spearAway = 1.4;
    g.audio.play('spear');
    g.shakeIt(3);
  }

  private fan(g: Game): void {
    const n = FAN[this.phase];
    const spread = this.phase ? 1.25 : 0.95;
    const base = Math.atan2(g.player.x - this.x, g.player.y - this.y) * 0.5;
    for (let i = 0; i < n; i++) {
      const a = base + (i / (n - 1) - 0.5) * spread;
      const sp = g.spec.dartSpeed * 0.95;
      g.darts.push({ kind: 'dart', x: this.x, y: this.y + 14, vx: Math.sin(a) * sp, vy: Math.cos(a) * sp, r: 4, t: 0, alive: true });
    }
    g.audio.play('dart', { pitch: 0.8 });
  }

  hitTest(x: number, y: number, r: number): HitPart | null {
    if (this.bearerK > 0.3 && circleHit(this.bearerX, this.bearerY, 19, x, y, r)) return 'block';
    if (circleHit(this.x - 50, this.y + 26, 21, x, y, r)) return 'block';
    if (Math.abs(x - this.x) < 42 + r && Math.abs(y - (this.y + 4)) < 42 + r) return 'hit';
    if (circleHit(this.x - 40, this.y + 4, 17, x, y, r) || circleHit(this.x + 40, this.y + 4, 17, x, y, r)) return 'hit';
    return null;
  }

  rayTest(x: number, hw: number): { y: number; part: HitPart } | null {
    let best = lower(null, circleRay(this.x - 50, this.y + 26, 21, x, hw), 'block');
    if (Math.abs(x - this.x) < 42 + hw) best = lower(best, this.y + 46, 'hit');
    for (const sx of [-40, 40]) best = lower(best, circleRay(this.x + sx, this.y + 4, 17, x, hw), 'hit');
    if (this.bearerK > 0.3) best = lower(best, circleRay(this.bearerX, this.bearerY, 19, x, hw), 'block');
    return best;
  }

  draw(ctx: CanvasRenderingContext2D, g: Game): void {
    blit(ctx, this.phase > 0 ? S.goliathRage : S.goliath, this.x, this.y);
    if (this.spearAway <= 0 && this.dying <= 0) {
      const sx = this.x + 50;
      const sy = this.y + 6;
      let rot = Math.PI;
      if (this.state === 'aim') {
        rot = Math.atan2(-(this.aimX - sx), this.aimY - sy);
        const k = 1 - this.stateT / AIM[this.phase];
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
        blitRot(ctx, S.flare, sx - Math.sin(rot) * 28, sy + Math.cos(rot) * 28, g.t * 5, 0.4);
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
    if (this.bearerK > 0) {
      ctx.globalAlpha = Math.min(1, this.bearerK * 2);
      blit(ctx, B.shieldBearer, this.bearerX, this.bearerY + Math.abs(Math.sin(this.t * 6)) * -2);
      ctx.globalAlpha = 1;
    }
    this.drawFx(ctx, g, this.x, this.y, 60);
  }
}
