import { rand, TAU } from '../core/math';
import { S, type GlowColor } from './sprites';

interface Particle {
  alive: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  max: number;
  size: number;
  size1: number;
  color: GlowColor;
  drag: number;
  grav: number;
}

export interface BurstOpts {
  speed?: number;
  speedMin?: number;
  size?: number;
  size1?: number;
  life?: number;
  drag?: number;
  grav?: number;
  angle?: number;
  spread?: number;
  vx?: number;
  vy?: number;
}

const MAX_PARTICLES = 520;

export class Particles {
  private pool: Particle[] = [];
  private cursor = 0;

  constructor() {
    for (let i = 0; i < MAX_PARTICLES; i++) {
      this.pool.push({ alive: false, x: 0, y: 0, vx: 0, vy: 0, life: 0, max: 1, size: 1, size1: 0, color: 'white', drag: 0, grav: 0 });
    }
  }

  clear(): void {
    for (const p of this.pool) p.alive = false;
  }

  spawn(x: number, y: number, vx: number, vy: number, color: GlowColor, size: number, life: number, drag = 2, grav = 0, size1 = 0): void {
    // ring buffer — the oldest particle is recycled when the pool is full
    let p = this.pool[this.cursor];
    for (let i = 0; i < 16 && p.alive; i++) {
      this.cursor = (this.cursor + 1) % MAX_PARTICLES;
      p = this.pool[this.cursor];
    }
    this.cursor = (this.cursor + 1) % MAX_PARTICLES;
    p.alive = true;
    p.x = x;
    p.y = y;
    p.vx = vx;
    p.vy = vy;
    p.life = life;
    p.max = life;
    p.size = size;
    p.size1 = size1;
    p.color = color;
    p.drag = drag;
    p.grav = grav;
  }

  burst(x: number, y: number, n: number, color: GlowColor, o: BurstOpts = {}): void {
    const sp = o.speed ?? 120;
    const spMin = o.speedMin ?? sp * 0.25;
    const ang = o.angle ?? 0;
    const spread = o.spread ?? TAU;
    for (let i = 0; i < n; i++) {
      const a = ang + (Math.random() - 0.5) * spread;
      const s = rand(spMin, sp);
      const size = (o.size ?? 6) * rand(0.6, 1.2);
      this.spawn(
        x,
        y,
        Math.sin(a) * s + (o.vx ?? 0),
        -Math.cos(a) * s + (o.vy ?? 0),
        color,
        size,
        (o.life ?? 0.6) * rand(0.6, 1.3),
        o.drag ?? 3,
        o.grav ?? 0,
        o.size1 ?? 0,
      );
    }
  }

  update(dt: number): void {
    for (const p of this.pool) {
      if (!p.alive) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.alive = false;
        continue;
      }
      const d = Math.max(0, 1 - p.drag * dt);
      p.vx *= d;
      p.vy = p.vy * d + p.grav * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }
  }

  draw(ctx: CanvasRenderingContext2D): void {
    // smoke first (normal blending), then glows additively
    for (const p of this.pool) {
      if (!p.alive || (p.color !== 'smoke' && p.color !== 'dust')) continue;
      const t = p.life / p.max;
      const s = p.size1 + (p.size - p.size1) * t;
      ctx.globalAlpha = t * 0.9;
      const sp = S.glow[p.color];
      ctx.drawImage(sp.c, p.x - s, p.y - s, s * 2, s * 2);
    }
    ctx.globalCompositeOperation = 'lighter';
    for (const p of this.pool) {
      if (!p.alive || p.color === 'smoke' || p.color === 'dust') continue;
      const t = p.life / p.max;
      const s = p.size1 + (p.size - p.size1) * t;
      ctx.globalAlpha = Math.min(1, t * 1.6);
      const sp = S.glow[p.color];
      ctx.drawImage(sp.c, p.x - s, p.y - s, s * 2, s * 2);
    }
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
  }
}

// ---------------------------------------------------------------------------

interface Floater {
  x: number;
  y: number;
  text: string;
  color: string;
  size: number;
  life: number;
  max: number;
  vy: number;
}

export class Floaters {
  list: Floater[] = [];

  add(x: number, y: number, text: string, color = '#fff3c4', size = 11, life = 0.9): void {
    if (this.list.length > 40) this.list.shift();
    this.list.push({ x, y, text, color, size, life, max: life, vy: -38 });
  }

  clear(): void {
    this.list.length = 0;
  }

  update(dt: number): void {
    for (const f of this.list) {
      f.life -= dt;
      f.y += f.vy * dt;
      f.vy *= Math.max(0, 1 - dt * 2.5);
    }
    this.list = this.list.filter((f) => f.life > 0);
  }

  /** minX..maxX: the visible part of the world (texts are kept inside it). */
  draw(ctx: CanvasRenderingContext2D, minX: number, maxX: number): void {
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const f of this.list) {
      const t = f.life / f.max;
      const pop = t > 0.85 ? 1 + (t - 0.85) * 2.5 : 1;
      ctx.globalAlpha = Math.min(1, t * 2.2);
      ctx.font = `800 ${f.size * pop}px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif`;
      const w = ctx.measureText(f.text).width;
      const x = Math.min(Math.max(f.x, minX + w / 2 + 4), maxX - w / 2 - 4);
      ctx.lineWidth = 3;
      ctx.strokeStyle = 'rgba(10,6,30,0.75)';
      ctx.strokeText(f.text, x, f.y);
      ctx.fillStyle = f.color;
      ctx.fillText(f.text, x, f.y);
    }
    ctx.globalAlpha = 1;
  }
}

// ---------------------------------------------------------------------------

interface Ring {
  x: number;
  y: number;
  r0: number;
  r1: number;
  life: number;
  max: number;
  color: string;
  width: number;
}

export class Rings {
  list: Ring[] = [];

  add(x: number, y: number, r0: number, r1: number, life: number, color: string, width = 3): void {
    this.list.push({ x, y, r0, r1, life, max: life, color, width });
  }

  clear(): void {
    this.list.length = 0;
  }

  update(dt: number): void {
    for (const r of this.list) r.life -= dt;
    this.list = this.list.filter((r) => r.life > 0);
  }

  draw(ctx: CanvasRenderingContext2D): void {
    ctx.globalCompositeOperation = 'lighter';
    for (const r of this.list) {
      const t = 1 - r.life / r.max;
      const e = 1 - Math.pow(1 - t, 3);
      ctx.globalAlpha = (1 - t) * 0.9;
      ctx.strokeStyle = r.color;
      ctx.lineWidth = r.width * (1 - t) + 0.5;
      ctx.beginPath();
      ctx.arc(r.x, r.y, r.r0 + (r.r1 - r.r0) * e, 0, TAU);
      ctx.stroke();
    }
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
  }
}

// ---------------------------------------------------------------------------

/** Small lights / doves rising from redeemed enemies. */
interface Soul {
  x: number;
  y: number;
  vx: number;
  life: number;
  max: number;
  ph: number;
}

export class Souls {
  list: Soul[] = [];

  add(x: number, y: number): void {
    if (this.list.length > 24) this.list.shift();
    this.list.push({ x, y, vx: rand(-12, 12), life: 1.4, max: 1.4, ph: rand(0, TAU) });
  }

  clear(): void {
    this.list.length = 0;
  }

  update(dt: number): void {
    for (const s of this.list) {
      s.life -= dt;
      s.y -= 46 * dt;
      s.x += (s.vx + Math.sin(s.life * 6 + s.ph) * 14) * dt;
    }
    this.list = this.list.filter((s) => s.life > 0);
  }

  draw(ctx: CanvasRenderingContext2D, t: number): void {
    for (const s of this.list) {
      const k = s.life / s.max;
      ctx.globalAlpha = Math.min(1, k * 1.5) * 0.9;
      const sp = S.miniDove[Math.floor(t * 10 + s.ph) % 2];
      const sc = 0.7 + (1 - k) * 0.25;
      ctx.drawImage(sp.c, s.x - (sp.w * sc) / 2, s.y - (sp.h * sc) / 2, sp.w * sc, sp.h * sc);
    }
    ctx.globalAlpha = 1;
  }
}
