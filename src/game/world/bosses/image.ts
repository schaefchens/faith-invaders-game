/**
 * The great image of Daniel 2: head of gold, breast and arms of silver, belly of brass, legs of iron,
 * feet part iron and part clay. Five phases, one per part, from the feet up: only the lowest part
 * left can be hurt (the rest blocks), and each time a part breaks the statue sinks lower.
 *  I    feet of iron and clay: lobbed clay shards
 *  II   legs of iron: stomps that send a shockwave (hide behind a rock), iron shards
 *  III  belly of brass: fans of fire
 *  IV   breast and arms of silver: rapid bolts from both fists
 *  V    head of gold: columns of golden light (aimed at the Dove; a rock shelters you)
 * When it falls, "the stone cut out without hands" strikes it (Dan 2:34).
 */
import { haptic } from '../../core/bridge';
import { WORLD_W } from '../../core/balance';
import { clamp, damp, easeOutCubic, rand } from '../../core/math';
import { B, IMAGE_PARTS } from '../../render/bossSprites';
import { S, blit } from '../../render/sprites';
import type { Game } from '../../game';
import { Shockwave } from '../shockwave';
import { BossBase, boxHit, boxRay, lower, shoot, type HitPart } from './base';

/** Part index by phase: phase 0 = feet (4) … phase 4 = head (0). */
const PART_OF_PHASE = [4, 3, 2, 1, 0];

interface Ray {
  x: number;
  warn: number;
  burn: number;
}

export class GreatImage extends BossBase {
  readonly kind = 'image' as const;
  private enterT = 0;
  /** y of the statue's lowest edge (stays put; the statue sinks as parts break). */
  private readonly floor: number;
  /** Visual lift that eases to 0 after a part breaks, so the statue sinks smoothly. */
  private drop = 0;
  private atkT = 1.6;
  private stompT = 3;
  private hand = 1;
  private burst = 0;
  private rays: Ray[] = [];
  private stoneY = -60;

  constructor(hpMul: number, worldH: number) {
    super(76, hpMul, [0.8, 0.6, 0.4, 0.2], worldH);
    this.transDur = 1.6;
    this.floor = clamp(worldH * 0.4, 230, 290);
    this.y = -260;
  }

  /** Lowest remaining part index (4 = feet). */
  private get active(): number {
    return PART_OF_PHASE[Math.min(this.phase, 4)];
  }

  /** Centre y of a part, given the current sink. */
  private partY(i: number): number {
    let bottom = this.y + this.drop;
    for (let j = IMAGE_PARTS.length - 1; j > i; j--) {
      if (j <= this.active) bottom -= IMAGE_PARTS[j].h;
    }
    return bottom - IMAGE_PARTS[i].h / 2;
  }

  bodyPoint(): { x: number; y: number } {
    const i = Math.floor(rand(0, this.active + 1));
    const p = IMAGE_PARTS[i];
    return { x: this.x + rand(-p.hw, p.hw), y: this.partY(i) + rand(-p.h / 2, p.h / 2) };
  }

  protected override move(_g: Game, dt: number): void {
    this.drop += (0 - this.drop) * damp(2.5, dt);
  }

  protected enter(_g: Game, dt: number): boolean {
    this.enterT += dt;
    const k = clamp(this.enterT / 2.6, 0, 1);
    this.y = -60 + (this.floor + 60) * easeOutCubic(k);
    return k >= 1;
  }

  protected override onPhase(g: Game): void {
    // the broken part crumbles; the rest sinks onto the ground
    const broken = PART_OF_PHASE[this.phase - 1];
    const p = IMAGE_PARTS[broken];
    this.drop -= p.h;
    const col = ['gold', 'white', 'orange', 'smoke', 'dust'][broken] as 'gold' | 'white' | 'orange' | 'smoke' | 'dust';
    for (let i = 0; i < 4; i++) {
      g.parts.burst(this.x + rand(-p.hw, p.hw), this.floor - p.h / 2 + rand(-8, 8), 14, col, { speed: 160, size: 7, life: 0.8 });
    }
    g.parts.burst(this.x, this.floor, 20, 'dust', { speed: 120, size: 12, life: 1 });
    g.shakeIt(10);
    haptic('heavy');
    this.rays = [];
    this.atkT = 1;
    this.stompT = 1.6;
  }

  protected override transition(): void {
    this.y = this.floor + Math.sin(this.t * 30) * (this.transT / this.transDur) * 2;
  }

  protected override dyingMove(g: Game, dt: number): void {
    // the stone strikes
    this.stoneY += 520 * dt;
    if (this.stoneY > this.partY(this.active) - 20 && Math.random() < dt * 30) {
      g.parts.burst(this.x + rand(-30, 30), this.stoneY + 10, 6, 'white', { speed: 200, size: 6, life: 0.5 });
    }
    this.y += 6 * dt;
  }

  protected act(g: Game, dt: number): void {
    this.y = this.floor;
    this.x = WORLD_W / 2 + Math.sin(this.t * 0.35) * 34;
    const part = this.active;
    this.atkT -= dt;

    // the golden rays burn on their own clock
    for (const r of this.rays) {
      if (r.warn > 0) {
        r.warn -= dt;
        if (r.warn <= 0) g.audio.play('shootLaser', { pitch: 0.5, volume: 0.9 });
      } else {
        r.burn -= dt;
        this.burnRay(g, r);
      }
    }
    this.rays = this.rays.filter((r) => r.warn > 0 || r.burn > 0);

    switch (part) {
      case 4: // feet: clay shards lobbed in an arc
        if (this.atkT <= 0) {
          const n = 7;
          for (let i = 0; i < n; i++) {
            const a = (i / (n - 1) - 0.5) * 2.2;
            shoot(g, 'shard', this.x + Math.sin(a) * 20, this.y - 10, a, rand(110, 150));
          }
          g.audio.play('enemyHit', { pitch: 0.5 });
          this.atkT = rand(1.3, 1.7);
        }
        break;
      case 3: // legs of iron: stomp → shockwave; iron shards between
        this.stompT -= dt;
        if (this.stompT <= 0) {
          // "iron breaketh in pieces and subdueth all things" (Dan 2:40)
          g.shockwaves.push(new Shockwave(this.x, this.y, g.worldH));
          g.audio.play('spear', { pitch: 0.6 });
          g.audio.play('bossRoar', { pitch: 0.6, volume: 0.7 });
          g.shakeIt(9);
          g.flashIt(0.12, '200,210,240');
          haptic('heavy');
          g.parts.burst(this.x, this.y, 30, 'dust', { speed: 180, size: 12, life: 0.8 });
          this.stompT = rand(4.2, 5.2);
        }
        if (this.atkT <= 0) {
          const a = this.aimAt(g, this.x, this.y - 20);
          for (let i = -1; i <= 1; i++) shoot(g, 'dart', this.x + i * 14, this.y - 20, a + i * 0.12, g.spec.dartSpeed);
          g.audio.play('dart', { pitch: 0.7 });
          this.atkT = rand(1.6, 2.1);
        }
        break;
      case 2: // belly of brass: fans of fire, two at a time
        if (this.atkT <= 0) {
          const a = this.aimAt(g, this.x, this.partY(2));
          for (let i = 0; i < 7; i++) shoot(g, 'fire', this.x, this.partY(2) + 10, a + (i / 6 - 0.5) * 1.1, g.spec.dartSpeed * 0.95);
          g.audio.play('spear', { pitch: 1.2 });
          this.burst++;
          this.atkT = this.burst % 2 ? 0.5 : rand(1.5, 1.9);
        }
        break;
      case 1: // silver: rapid bolts from alternating fists
        if (this.atkT <= 0) {
          const fx = this.x + this.hand * 47;
          const fy = this.partY(1) + 22;
          shoot(g, 'dart', fx, fy, this.aimAt(g, fx, fy) + rand(-0.05, 0.05), g.spec.dartSpeed * 1.25);
          g.audio.play('dart', { pitch: 1.5, volume: 0.8 });
          this.burst++;
          if (this.burst % 4 === 0) {
            this.hand = -this.hand;
            this.atkT = rand(0.9, 1.2);
          } else {
            this.atkT = 0.12;
          }
        }
        break;
      case 0: // head of gold: columns of light
        if (this.atkT <= 0) {
          const n = this.rays.length ? 0 : 2 + (this.hp < this.maxHp * 0.1 ? 1 : 0);
          const xs = [clamp(g.player.x, 16, WORLD_W - 16)];
          while (xs.length < n) {
            const x = rand(24, WORLD_W - 24);
            if (xs.every((o) => Math.abs(o - x) > 50)) xs.push(x);
          }
          for (const x of xs) this.rays.push({ x, warn: 1.0, burn: 0.6 });
          // and slow aimed sparks
          const a = this.aimAt(g, this.x, this.partY(0));
          for (let i = -2; i <= 2; i++) shoot(g, 'fire', this.x, this.partY(0) + 14, a + i * 0.22, g.spec.dartSpeed * 0.8);
          this.atkT = rand(2.2, 2.7);
        }
        break;
    }
  }

  /** A column of golden light: a Rock of Refuge above the Dove shelters it (and gets scorched). */
  private burnRay(g: Game, r: Ray): void {
    const p = g.player;
    const hw = 9;
    // light falls from above: it scorches the top of the first rock in its path
    const rock = g.bunkers.hitSegment(r.x, 0, r.x, g.worldH, hw * 0.5);
    if (rock && Math.random() < 0.4) rock.b.erode(rock.x, rock.y, 4, 0.6);
    if (!p.visible || Math.abs(p.x - r.x) > hw + 8) return;
    if (g.bunkers.hitSegment(p.x, 0, p.x, p.y - 10, 2)) return; // sheltered
    g.damagePlayer('blast', p.x, p.y);
  }

  private parts(): { i: number; cx: number; cy: number; hw: number; hh: number }[] {
    const out = [];
    for (let i = 0; i <= this.active; i++) {
      const p = IMAGE_PARTS[i];
      out.push({ i, cx: this.x, cy: this.partY(i), hw: p.hw, hh: p.h / 2 });
    }
    return out;
  }

  hitTest(x: number, y: number, r: number): HitPart | null {
    for (const p of this.parts()) {
      if (boxHit(p.cx, p.cy, p.hw, p.hh, x, y, r)) return p.i === this.active ? 'hit' : 'block';
    }
    return null;
  }

  rayTest(x: number, hw: number): { y: number; part: HitPart } | null {
    let best: { y: number; part: HitPart } | null = null;
    for (const p of this.parts()) best = lower(best, boxRay(p.cx, p.cy, p.hw, p.hh, x, hw), p.i === this.active ? 'hit' : 'block');
    return best;
  }

  draw(ctx: CanvasRenderingContext2D, g: Game): void {
    // rays: warning lines, then the burning column
    for (const r of this.rays) {
      ctx.save();
      if (r.warn > 0) {
        ctx.globalAlpha = 0.3 + 0.35 * (0.5 + 0.5 * Math.sin(g.t * 28));
        ctx.strokeStyle = '#ffd36a';
        ctx.setLineDash([6, 6]);
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(r.x - 9, 0);
        ctx.lineTo(r.x - 9, g.worldH);
        ctx.moveTo(r.x + 9, 0);
        ctx.lineTo(r.x + 9, g.worldH);
        ctx.stroke();
      } else {
        ctx.globalCompositeOperation = 'lighter';
        const k = Math.min(1, r.burn / 0.2);
        const gr = ctx.createLinearGradient(r.x - 16, 0, r.x + 16, 0);
        gr.addColorStop(0, 'rgba(255,200,90,0)');
        gr.addColorStop(0.5, 'rgba(255,245,200,1)');
        gr.addColorStop(1, 'rgba(255,200,90,0)');
        ctx.globalAlpha = k;
        ctx.fillStyle = gr;
        ctx.fillRect(r.x - 16, 0, 32, g.worldH);
      }
      ctx.restore();
    }
    // before a stomp the statue rises a little: the tell to take cover
    const lift = this.active === 3 && this.transT <= 0 && this.stompT < 0.7 && this.stompT > 0 ? -((0.7 - this.stompT) / 0.7) * 10 : 0;
    for (let i = 0; i <= this.active; i++) {
      const glowOn = i === this.active && this.dying <= 0;
      blit(ctx, B.imageParts[i], this.x, this.partY(i) + lift);
      if (glowOn && this.transT <= 0 && !this.entering) {
        // the weak part pulses
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = 0.18 + 0.12 * Math.sin(g.t * 6);
        const p = IMAGE_PARTS[i];
        const s = Math.max(p.hw, p.h) * 1.3;
        ctx.drawImage(S.glow.white.c, this.x - s, this.partY(i) - s, s * 2, s * 2);
        ctx.globalAlpha = 1;
        ctx.globalCompositeOperation = 'source-over';
      }
    }
    if (this.dying > 0) blit(ctx, B.stone, this.x, Math.min(this.stoneY, this.partY(this.active)));
    this.drawFx(ctx, g, this.x, this.partY(this.active), 50);
  }
}
