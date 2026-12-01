/**
 * Pharaoh's chariots (Exodus 14) — a war chariot charging back and forth across the top.
 * The archer in the box can be hurt; the horses block.
 *  I    arrow volleys and spears while charging
 *  II   "took off their chariot wheels": wheels fly off and roll down the screen (bounce off the walls)
 *  III  "the waters returned": curtains of water fall with one gap to slip through
 */
import { haptic } from '../../core/bridge';
import { WORLD_W } from '../../core/balance';
import { clamp, easeOutCubic, rand } from '../../core/math';
import { B } from '../../render/bossSprites';
import { S, blitRot } from '../../render/sprites';
import type { Game } from '../../game';
import { BossBase, boxHit, boxRay, circleHit, circleRay, lower, shoot, type HitPart } from './base';

export class Chariot extends BossBase {
  readonly kind = 'chariot' as const;
  private enterT = 0;
  private readonly baseY: number;
  private dir = 1;
  private turnT = 0;
  private arrowT = 1.4;
  private spearT = 3;
  private wheelT = 2;
  private waterT = 2.5;
  /** x of the gap in the coming water curtain, and its warning time left. */
  private gapX = 0;
  private warnT = 0;
  private wheelRot = 0;

  constructor(hpMul: number, worldH: number) {
    super(68, hpMul, [0.6, 0.3], worldH);
    this.baseY = Math.min(104, worldH * 0.2);
    this.x = -90;
  }

  /** Archer & box (vulnerable), horses (block), wheel. */
  private get boxX(): number {
    return this.x - this.dir * 30;
  }
  private get horseX(): number {
    return this.x + this.dir * 34;
  }

  bodyPoint(): { x: number; y: number } {
    return { x: this.x + rand(-60, 60), y: this.y + rand(-20, 24) };
  }

  protected override move(g: Game, dt: number): void {
    const speed = this.entering || this.dying > 0 ? 0 : [130, 92, 112][this.phase];
    this.wheelRot += (dt * speed * this.dir) / 13;
    if (this.warnT > 0) {
      this.warnT -= dt;
      if (this.warnT <= 0) this.pourWater(g);
    }
  }

  protected enter(_g: Game, dt: number): boolean {
    this.enterT += dt;
    const k = clamp(this.enterT / 2, 0, 1);
    this.x = -90 + (WORLD_W * 0.3 + 90) * easeOutCubic(k);
    this.y = this.baseY;
    return k >= 1;
  }

  protected override onPhase(g: Game): void {
    g.audio.play('bossRoar', { pitch: 0.8 });
    haptic('heavy');
    this.wheelT = 0.8;
    this.waterT = 1.2;
    this.warnT = 0;
  }

  protected override transition(g: Game, dt: number): void {
    // horses rear: a little dust and shaking
    this.y = this.baseY + Math.sin(this.t * 20) * 1.5;
    if (Math.random() < dt * 25) g.parts.spawn(this.horseX + rand(-20, 20), this.y + 24, rand(-30, 30), rand(-20, 0), 'dust', rand(4, 8), 0.5, 0);
  }

  protected override dyingMove(_g: Game, dt: number): void {
    // swallowed by the sea
    this.y += 24 * dt;
  }

  protected act(g: Game, dt: number): void {
    const p = this.phase;
    // charge across; turn at the edges
    if (this.turnT > 0) {
      this.turnT -= dt;
    } else {
      const speed = [130, 92, 112][p];
      this.x += this.dir * speed * dt;
      const lim = 80;
      if ((this.dir > 0 && this.x > WORLD_W - lim) || (this.dir < 0 && this.x < lim)) {
        this.dir = -this.dir as 1 | -1;
        this.turnT = 0.35;
        g.parts.burst(this.x, this.y + 26, 12, 'dust', { speed: 80, size: 8, life: 0.5 });
      }
    }
    // "they drave them heavily": the chariot judders once the wheels go
    this.y = this.baseY + (p >= 1 ? Math.abs(Math.sin(this.t * 7)) * 4 : Math.sin(this.t * 14) * 1);
    if (p >= 1 && Math.random() < dt * 14) g.parts.spawn(this.boxX, this.y + 26, -this.dir * rand(20, 60), rand(-30, -5), 'orange', rand(2, 3), 0.3, 1);

    // arrow volleys
    this.arrowT -= dt;
    if (this.arrowT <= 0) {
      const n = p === 0 ? 3 : 2;
      const ax = this.boxX + this.dir * 14;
      const ay = this.y - 18;
      const aim = this.aimAt(g, ax, ay);
      for (let i = 0; i < n; i++) shoot(g, 'dart', ax, ay, aim + (i - (n - 1) / 2) * 0.16, g.spec.dartSpeed * 1.1);
      g.audio.play('dart', { pitch: 1.1 });
      this.arrowT = [1.5, 1.7, 1.9][p] * rand(0.85, 1.15);
    }
    // spear (phases I–II)
    if (p < 2) {
      this.spearT -= dt;
      if (this.spearT <= 0) {
        shoot(g, 'spear', this.boxX, this.y - 10, this.aimAt(g, this.boxX, this.y - 10), 380);
        g.audio.play('spear');
        this.spearT = rand(3.2, 4.4);
      }
    }
    // wheels off (phase II+)
    if (p >= 1) {
      this.wheelT -= dt;
      if (this.wheelT <= 0) {
        const wx = this.boxX;
        const wy = this.y + 20;
        g.darts.push({ kind: 'wheel', x: wx, y: wy, vx: -this.dir * rand(70, 120), vy: rand(85, 110), r: 11, t: 0, alive: true });
        g.audio.play('spear', { pitch: 0.7 });
        g.parts.burst(wx, wy, 10, 'gold', { speed: 120, size: 4, life: 0.4 });
        this.wheelT = p === 1 ? rand(2.6, 3.4) : rand(4, 5);
      }
    }
    // the waters return (phase III)
    if (p >= 2 && this.warnT <= 0) {
      this.waterT -= dt;
      if (this.waterT <= 0) {
        this.gapX = clamp(g.player.x + rand(-70, 70), 40, WORLD_W - 40);
        this.warnT = 1;
        this.waterT = rand(3.2, 3.8);
        g.audio.play('uiOpen', { pitch: 0.4, volume: 0.6 });
      }
    }
  }

  private pourWater(g: Game): void {
    const gap = 26;
    for (let x = 8; x < WORLD_W; x += 15) {
      if (Math.abs(x - this.gapX) < gap) continue;
      g.darts.push({ kind: 'water', x, y: -8 + rand(-4, 4), vx: 0, vy: 150, r: 4, t: 0, alive: true });
    }
    g.audio.play('dive', { pitch: 0.5, volume: 0.6 });
  }

  hitTest(x: number, y: number, r: number): HitPart | null {
    if (circleHit(this.horseX, this.y, 24, x, y, r)) return 'block';
    if (boxHit(this.boxX, this.y - 6, 22, 26, x, y, r)) return 'hit';
    return null;
  }

  rayTest(x: number, hw: number): { y: number; part: HitPart } | null {
    let best = lower(null, boxRay(this.boxX, this.y - 6, 22, 26, x, hw), 'hit');
    best = lower(best, circleRay(this.horseX, this.y, 24, x, hw), 'block');
    return best;
  }

  draw(ctx: CanvasRenderingContext2D, g: Game): void {
    // warning shimmer for the water curtain
    if (this.warnT > 0) {
      const k = 0.5 + 0.5 * Math.sin(g.t * 24);
      ctx.save();
      ctx.globalAlpha = 0.25 + 0.3 * k;
      ctx.fillStyle = 'rgba(90,170,255,1)';
      ctx.fillRect(0, 0, this.gapX - 26, 6);
      ctx.fillRect(this.gapX + 26, 0, WORLD_W, 6);
      ctx.globalAlpha = 0.5;
      ctx.strokeStyle = '#bfe8ff';
      ctx.setLineDash([4, 4]);
      ctx.strokeRect(this.gapX - 24, 2, 48, g.worldH * 0.5);
      ctx.restore();
    }
    const frame = Math.floor(this.t * 10) % 2;
    const sx = this.dir;
    blitRot(ctx, B.chariot[frame], this.x, this.y, 0, sx, 1);
    // the wheel: wobbling loose from phase II on
    const wob = this.phase >= 1 ? Math.sin(this.t * 11) * 0.25 : 0;
    blitRot(ctx, B.wheel, this.x - this.dir * 30, this.y + 20, this.wheelRot, 1, 1 - Math.abs(wob));
    if (this.phase === 2) {
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = 0.25 + 0.15 * Math.sin(g.t * 8);
      ctx.drawImage(S.glow.blue.c, this.x - 70, this.y - 40, 140, 80);
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
    }
    this.drawFx(ctx, g, this.boxX, this.y - 6, 50);
  }
}
