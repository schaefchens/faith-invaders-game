/**
 * Brimstone blast: an expanding ring of fire that sweeps the whole screen.
 *
 * Whatever the ring reaches is checked for a clear line to the blast centre:
 *  - the Dove is hit unless a Rock of Refuge stands in between (the rock takes a small chip
 *    instead). The blast tears away ALL Shield of Faith charges at once; with no shield left
 *    it costs a life;
 *  - falling powerups and coins burn up unless a rock shelters them.
 * The ring travels at a reactable speed: shoot, then duck behind a rock.
 */
import { WORLD_W } from '../core/balance';
import { TAU } from '../core/math';
import { S } from '../render/sprites';
import type { Game } from '../game';
import type { Pickup } from './pickups';

const SPEED = 270; // world units per second

export class Shockwave {
  r = 6;
  private readonly maxR: number;
  private playerDone = false;
  private readonly burnt = new Set<Pickup>();
  alive = true;

  constructor(
    readonly x: number,
    readonly y: number,
    worldH: number,
  ) {
    const far = Math.max(Math.hypot(x, y), Math.hypot(WORLD_W - x, y), Math.hypot(x, worldH - y), Math.hypot(WORLD_W - x, worldH - y));
    this.maxR = far + 30;
  }

  update(g: Game, dt: number): void {
    const r0 = this.r;
    this.r += SPEED * dt;
    const r1 = this.r;
    const p = g.player;

    if (!this.playerDone && p.visible) {
      const d = Math.hypot(p.x - this.x, p.y - 4 - this.y);
      if (d <= r1) {
        this.playerDone = true;
        const block = g.bunkers.hitSegment(this.x, this.y, p.x, p.y - 4, 0);
        if (block) {
          // the rock takes the blast
          block.b.erode(block.x, block.y, 3, 0.7);
          g.rockHit(block.x, block.y, true);
          g.floats.add(p.x, p.y - 40, g.shelteredText, '#bff0c8', 10, 1);
        } else {
          g.damagePlayer('blast', p.x, p.y);
        }
      }
    }

    for (const k of g.pickups) {
      if (!k.alive || k.vacuum || this.burnt.has(k)) continue;
      const d = Math.hypot(k.x - this.x, k.y - this.y);
      if (d > r1 || d < r0 - 40) continue;
      this.burnt.add(k);
      if (!g.bunkers.hitSegment(this.x, this.y, k.x, k.y, 0)) g.destroyPickup(k);
    }

    if (this.r >= this.maxR) this.alive = false;
  }

  draw(ctx: CanvasRenderingContext2D): void {
    const k = 1 - this.r / this.maxR;
    ctx.globalCompositeOperation = 'lighter';
    // heat haze inside the ring
    ctx.globalAlpha = 0.12 * k;
    ctx.fillStyle = 'rgb(255,110,40)';
    ctx.beginPath();
    ctx.arc(this.x, this.y, this.r, 0, TAU);
    ctx.fill();
    // the burning front
    ctx.globalAlpha = 0.85 * k + 0.1;
    ctx.strokeStyle = '#ff7a2a';
    ctx.lineWidth = 9;
    ctx.beginPath();
    ctx.arc(this.x, this.y, this.r, 0, TAU);
    ctx.stroke();
    ctx.strokeStyle = '#fff0c0';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(this.x, this.y, this.r, 0, TAU);
    ctx.stroke();
    // embers riding the front
    const n = 18;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU + this.r * 0.01;
      const s = 5 + 3 * Math.sin(this.r * 0.08 + i);
      ctx.drawImage(S.glow.orange.c, this.x + Math.cos(a) * this.r - s, this.y + Math.sin(a) * this.r - s, s * 2, s * 2);
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  }
}
