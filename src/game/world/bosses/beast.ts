/**
 * The beast with seven heads and ten horns (Revelation 13:1–5). Seven phases, one per head: only the
 * marked head (golden aura) can be hurt; the others and the body block. A head that falls is gone,
 * and every head left fires faster. From the fourth phase on, "a mouth speaking great things" adds
 * slow rings of dark fire from the body. With two heads left, the body glows and roars out blast
 * waves that tear away every shield (take cover behind a rock).
 */
import { haptic } from '../../core/bridge';
import { WORLD_W } from '../../core/balance';
import { TAU, clamp, easeOutCubic, pick, rand } from '../../core/math';
import { B } from '../../render/bossSprites';
import { S, blit } from '../../render/sprites';
import type { Game } from '../../game';
import { Shockwave } from '../shockwave';
import { BossBase, boxHit, boxRay, circleHit, circleRay, lower, shoot, type HitPart } from './base';

/** Seconds the body glows before a blast wave. */
const WAVE_TELL = 1.0;

interface Head {
  alive: boolean;
  /** Fan angle of the neck. */
  a: number;
  x: number;
  y: number;
  horns: number;
  shotT: number;
  /** Severed: falling. */
  fall: number;
  fy: number;
}

const HEADS = 7;
const NECK = 84;

export class Beast extends BossBase {
  readonly kind = 'beast' as const;
  private enterT = 0;
  private readonly baseY: number;
  private heads: Head[] = [];
  private target = 3;
  private ringT = 4;
  /** Blast wave clock (phases VI–VII); the tell runs during its last WAVE_TELL seconds. */
  private waveT = 3;

  constructor(hpMul: number, worldH: number) {
    super(80, hpMul, [6 / 7, 5 / 7, 4 / 7, 3 / 7, 2 / 7, 1 / 7], worldH);
    this.transDur = 0.9;
    this.baseY = Math.min(66, worldH * 0.13);
    for (let i = 0; i < HEADS; i++) {
      // ten horns on seven heads: three heads carry two
      this.heads.push({ alive: true, a: (i / (HEADS - 1) - 0.5) * 2.4, x: 0, y: 0, horns: i % 3 === 0 ? 2 : 1, shotT: 1.5 + i * 0.35, fall: 0, fy: 0 });
    }
    this.target = Math.floor(rand(0, HEADS));
    this.place();
  }

  private place(): void {
    const bx = this.x;
    const by = this.y + 14;
    for (let i = 0; i < this.heads.length; i++) {
      const h = this.heads[i];
      if (h.fall > 0) continue;
      const sway = Math.sin(this.t * 1.6 + i * 1.3) * 0.12;
      const len = NECK + Math.sin(this.t * 2.1 + i) * 6;
      h.x = bx + Math.sin(h.a + sway) * len * 1.5;
      h.y = by + Math.cos(h.a + sway) * len * 0.72;
    }
  }

  bodyPoint(): { x: number; y: number } {
    if (Math.random() < 0.5) {
      const h = pick(this.heads.filter((q) => q.alive) as Head[]) ?? this.heads[0];
      return { x: h.x + rand(-10, 10), y: h.y + rand(-10, 10) };
    }
    return { x: this.x + rand(-70, 70), y: this.y + rand(-20, 20) };
  }

  protected override move(g: Game, dt: number): void {
    this.place();
    for (const h of this.heads) {
      if (h.fall > 0) {
        h.fall += dt;
        h.fy += (60 + h.fall * 400) * dt;
        if (Math.random() < dt * 20) g.parts.spawn(h.x + rand(-6, 6), h.y + h.fy, 0, 0, 'red', rand(3, 5), 0.4, 0);
      }
    }
  }

  protected enter(_g: Game, dt: number): boolean {
    this.enterT += dt;
    const k = clamp(this.enterT / 2.4, 0, 1);
    this.y = -110 + (this.baseY + 110) * easeOutCubic(k);
    return k >= 1;
  }

  protected override onPhase(g: Game): void {
    // the marked head is cut off
    const h = this.heads[this.target];
    h.alive = false;
    h.fall = 0.001;
    g.parts.burst(h.x, h.y, 30, 'red', { speed: 200, size: 7, life: 0.7 });
    g.parts.burst(h.x, h.y, 16, 'gold', { speed: 140, size: 6, life: 0.5 });
    g.audio.play('bossRoar', { pitch: 0.9 + this.phase * 0.05 });
    haptic('heavy');
    const living = this.heads.map((q, i) => (q.alive ? i : -1)).filter((i) => i >= 0);
    this.target = living.length ? pick(living) : 0;
  }

  protected act(g: Game, dt: number): void {
    this.x = WORLD_W / 2 + Math.sin(this.t * 0.4) * 26;
    this.y = this.baseY + Math.sin(this.t * 0.9) * 5;
    const living = this.heads.filter((q) => q.alive).length;
    for (let i = 0; i < this.heads.length; i++) {
      const h = this.heads[i];
      if (!h.alive) continue;
      h.shotT -= dt;
      if (h.shotT <= 0) {
        const a = this.aimAt(g, h.x, h.y + 10);
        if (i % 2) {
          shoot(g, 'fire', h.x, h.y + 10, a, g.spec.dartSpeed * 0.9);
        } else {
          for (let k = -1; k <= 1; k++) shoot(g, 'dart', h.x, h.y + 10, a + k * 0.18, g.spec.dartSpeed);
        }
        g.audio.play('dart', { pitch: 0.8 + i * 0.06, volume: 0.6 });
        // fewer heads, faster fire
        h.shotT = (1.4 + 0.42 * living) * rand(0.85, 1.15);
      }
    }
    // two heads left: the body roars out a blast wave
    if (this.phase >= 5) {
      const before = this.waveT;
      this.waveT -= dt;
      if (before > WAVE_TELL && this.waveT <= WAVE_TELL) g.audio.play('bossRoar', { pitch: 0.6 });
      if (this.waveT <= 0) {
        g.shockwaves.push(new Shockwave(this.x, this.y + 20, g.worldH));
        g.audio.play('spear', { pitch: 0.5 });
        g.shakeIt(8);
        g.flashIt(0.16, '255,70,60');
        haptic('heavy');
        this.waveT = rand(6, 7);
      }
    }
    // "a mouth speaking great things": rings of slow dark fire
    if (this.phase >= 3) {
      this.ringT -= dt;
      if (this.ringT <= 0) {
        const n = 12;
        const off = rand(0, TAU);
        for (let i = 0; i < n; i++) {
          const a = off + (i / n) * TAU;
          if (Math.cos(a) < -0.2) continue; // not straight back up
          shoot(g, 'fire', this.x, this.y + 20, a, g.spec.dartSpeed * 0.55);
        }
        g.audio.play('bossRoar', { volume: 0.5, pitch: 1.3 });
        this.ringT = rand(4.5, 5.5) - (this.phase - 3) * 0.5;
      }
    }
  }

  hitTest(x: number, y: number, r: number): HitPart | null {
    for (let i = 0; i < this.heads.length; i++) {
      const h = this.heads[i];
      if (!h.alive) continue;
      if (circleHit(h.x, h.y, 15, x, y, r)) return i === this.target ? 'hit' : 'block';
    }
    if (boxHit(this.x, this.y, 80, 26, x, y, r)) return 'block';
    return null;
  }

  rayTest(x: number, hw: number): { y: number; part: HitPart } | null {
    let best = lower(null, boxRay(this.x, this.y, 80, 26, x, hw), 'block');
    for (let i = 0; i < this.heads.length; i++) {
      const h = this.heads[i];
      if (h.alive) best = lower(best, circleRay(h.x, h.y, 15, x, hw), i === this.target ? 'hit' : 'block');
    }
    return best;
  }

  draw(ctx: CanvasRenderingContext2D, g: Game): void {
    // necks behind the body
    for (let i = 0; i < this.heads.length; i++) {
      const h = this.heads[i];
      if (!h.alive) continue;
      const bx = this.x - 48 + i * 16;
      const by = this.y + 22;
      ctx.beginPath();
      ctx.moveTo(bx, by);
      ctx.quadraticCurveTo(bx + (h.x - bx) * 0.2, h.y - 10, h.x, h.y);
      ctx.strokeStyle = '#3a1a0c';
      ctx.lineWidth = 9;
      ctx.stroke();
      ctx.strokeStyle = '#8a4a24';
      ctx.lineWidth = 5;
      ctx.stroke();
    }
    blit(ctx, B.beastBody, this.x, this.y);
    if (this.phase >= 5 && this.waveT < WAVE_TELL && this.transT <= 0 && this.dying <= 0) {
      const k = 1 - this.waveT / WAVE_TELL;
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = 0.3 + 0.55 * k * (0.6 + 0.4 * Math.sin(g.t * 40));
      ctx.drawImage(S.glow.red.c, this.x - 90 - 40 * k, this.y - 40 - 20 * k, 180 + 80 * k, 80 + 40 * k);
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
    }
    for (let i = 0; i < this.heads.length; i++) {
      const h = this.heads[i];
      if (!h.alive && h.fall <= 0) continue;
      if (h.fall > 0) {
        if (h.fall > 1.4) continue;
        ctx.globalAlpha = clamp(1 - h.fall / 1.4, 0, 1);
        blit(ctx, B.beastHead[h.horns - 1], h.x, h.y + h.fy);
        ctx.globalAlpha = 1;
        continue;
      }
      if (i === this.target && this.transT <= 0 && !this.entering) {
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = 0.45 + 0.3 * Math.sin(g.t * 8);
        ctx.drawImage(S.glow.gold.c, h.x - 26, h.y - 26, 52, 52);
        ctx.globalAlpha = 1;
        ctx.globalCompositeOperation = 'source-over';
      }
      blit(ctx, B.beastHead[h.horns - 1], h.x, h.y);
    }
    const t = this.heads[this.target];
    this.drawFx(ctx, g, t.x, t.y, 30);
  }
}
