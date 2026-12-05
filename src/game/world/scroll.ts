/**
 * Scroll of Wisdom — appears once per wave and flutters across the screen.
 * Shoot it down and a short Bible quiz follows when the wave is cleared.
 */
import { WORLD_W } from '../core/balance';
import { chance, rand } from '../core/math';
import { S } from '../render/sprites';
import type { Game } from '../game';

export class Scroll {
  x: number;
  y: number;
  readonly hw = 14;
  readonly hh = 11;
  alive = true;
  private readonly dir: number;
  private readonly speed: number;
  private readonly baseY: number;
  private t = 0;

  constructor(worldH: number) {
    this.dir = chance(0.5) ? 1 : -1;
    this.x = this.dir > 0 ? -30 : WORLD_W + 30;
    this.baseY = worldH * rand(0.3, 0.4);
    this.y = this.baseY;
    this.speed = rand(124, 148); // fast: it should take aim to catch, not a stray shot
  }

  update(g: Game, dt: number): void {
    this.t += dt;
    this.x += this.dir * this.speed * dt;
    this.y = this.baseY + Math.sin(this.t * 2.4) * 14;
    if (Math.random() < 0.7) {
      g.parts.spawn(this.x - this.dir * 14 + rand(-3, 3), this.y + rand(-6, 6), -this.dir * rand(10, 30), rand(-12, 12), 'gold', rand(2, 3.5), 0.5, 1.5);
    }
    if ((this.dir > 0 && this.x > WORLD_W + 40) || (this.dir < 0 && this.x < -40)) this.alive = false;
  }

  draw(ctx: CanvasRenderingContext2D): void {
    const sp = S.scroll;
    const pulse = 1 + 0.06 * Math.sin(this.t * 6);
    ctx.save();
    ctx.translate(this.x, this.y);
    ctx.rotate(Math.sin(this.t * 3.1) * 0.18);
    ctx.drawImage(sp.c, (-sp.w * pulse) / 2, (-sp.h * pulse) / 2, sp.w * pulse, sp.h * pulse);
    ctx.restore();
    // twinkle so it stands out from the invaders
    ctx.globalCompositeOperation = 'lighter';
    const fs = 0.3 + 0.12 * Math.sin(this.t * 7);
    ctx.drawImage(S.flare.c, this.x + 12 - (S.flare.w * fs) / 2, this.y - 10 - (S.flare.h * fs) / 2, S.flare.w * fs, S.flare.h * fs);
    ctx.globalCompositeOperation = 'source-over';
  }
}
