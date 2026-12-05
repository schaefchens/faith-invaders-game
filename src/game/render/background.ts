import type { Layout } from '../core/layout';
import { clamp, lerp, rand, TAU } from '../core/math';
import { STAGES, type AmbientKind, type RGB, type StageTheme } from '../core/stages';
import { S, blit } from './sprites';

interface Star {
  x: number;
  y: number;
  layer: number;
  size: number;
  tw: number;
  ph: number;
  a: number;
}

interface Streak {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
}

/** Chapter ambience particle (screen-normalised coordinates). */
interface Mote {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  max: number;
  size: number;
  ph: number;
  k: AmbientKind;
}

interface Bolt {
  pts: number[];
  life: number;
}

const BOSS: [RGB, RGB, RGB] = [
  [16, 3, 10],
  [30, 6, 20],
  [64, 10, 26],
];

const mix = (a: RGB, b: RGB, t: number): RGB => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
const css = (c: RGB): string => `rgb(${c[0] | 0},${c[1] | 0},${c[2] | 0})`;

/** Seconds for the sky to blend into a new chapter. */
const THEME_BLEND = 2.5;

export class Background {
  private stars: Star[] = [];
  private nebulae = new Map<string, HTMLCanvasElement>();
  private t = 0;
  private nebY = 0;
  private streaks: Streak[] = [];
  private streakT = 4;
  private theme: StageTheme = STAGES[0];
  private prevTheme: StageTheme | null = null;
  private themeK = 1;
  private motes: Mote[] = [];
  private moteAcc = 0;
  private flashA = 0;
  /** The Flashes setting: off, lightning still strikes but doesn't light up the sky. */
  flashes = true;
  private flashT = 5;
  private bolt: Bolt | null = null;
  /** 0 = start of the chapter, 1 = its boss wave (the sky slowly brightens). */
  dawn = 0;
  private dawnShown = 0;
  /** 0..1 red tint during boss fights. */
  boss = 0;
  private bossShown = 0;
  /** Star scroll speed multiplier. */
  speed = 1;
  private grad: CanvasGradient | null = null;
  private gradKey = '';

  constructor() {
    for (let i = 0; i < 150; i++) {
      const layer = i < 80 ? 0 : i < 125 ? 1 : 2;
      this.stars.push({
        x: Math.random(),
        y: Math.random(),
        layer,
        size: layer === 0 ? rand(0.6, 1.1) : layer === 1 ? rand(1, 1.6) : rand(1.6, 2.6),
        tw: rand(1, 4),
        ph: rand(0, TAU),
        a: layer === 0 ? rand(0.25, 0.6) : layer === 1 ? rand(0.45, 0.85) : rand(0.7, 1),
      });
    }
  }

  get themeId(): string {
    return this.theme.id;
  }

  /** Switch chapter look; blends over a few seconds unless `instant`. */
  setTheme(theme: StageTheme, instant = false): void {
    if (theme.id === this.theme.id) return;
    this.prevTheme = instant ? null : this.theme;
    this.theme = theme;
    this.themeK = instant ? 1 : 0;
    if (instant) this.motes.length = 0;
  }

  private nebula(theme: StageTheme): HTMLCanvasElement {
    let c = this.nebulae.get(theme.id);
    if (c) return c;
    c = document.createElement('canvas');
    c.width = 160;
    c.height = 320;
    const g = c.getContext('2d')!;
    // every blob is drawn three times (y-320, y, y+320) so the tile wraps seamlessly
    for (const [x, y, r, col] of theme.nebula) {
      for (const oy of [-320, 0, 320]) {
        const gr = g.createRadialGradient(x, y + oy, 0, x, y + oy, r);
        gr.addColorStop(0, col);
        gr.addColorStop(1, 'rgba(0,0,0,0)');
        g.fillStyle = gr;
        g.fillRect(0, 0, 160, 320);
      }
    }
    this.nebulae.set(theme.id, c);
    return c;
  }

  private skyColors(theme: StageTheme, d: number, b: number): RGB[] {
    return [0, 1, 2].map((i) => mix(mix(theme.early[i], theme.late[i], d), BOSS[i], b));
  }

  update(dt: number): void {
    this.t += dt;
    this.dawnShown += (this.dawn - this.dawnShown) * Math.min(1, dt * 0.8);
    this.bossShown += (this.boss - this.bossShown) * Math.min(1, dt * 1.2);
    if (this.themeK < 1) {
      this.themeK = Math.min(1, this.themeK + dt / THEME_BLEND);
      if (this.themeK >= 1) this.prevTheme = null;
    }
    const sp = this.speed;
    for (const s of this.stars) {
      const v = s.layer === 0 ? 0.008 : s.layer === 1 ? 0.02 : 0.05;
      s.y += v * dt * sp;
      if (s.y > 1.02) {
        s.y -= 1.04;
        s.x = Math.random();
      }
    }
    this.nebY = (this.nebY + dt * 0.006 * sp) % 1;

    // shooting stars (Bethlehem night and the holy city)
    const amb = this.theme.ambient;
    this.streakT -= dt;
    if (this.streakT <= 0) {
      this.streakT = rand(5, 11);
      if (amb === 'shooting' || amb === 'rays') {
        const dir = Math.random() < 0.5 ? -1 : 1;
        this.streaks.push({ x: dir < 0 ? rand(0.5, 1.1) : rand(-0.1, 0.5), y: rand(-0.05, 0.35), vx: dir * rand(0.5, 0.8), vy: rand(0.25, 0.4), life: 1 });
      }
    }
    for (const st of this.streaks) {
      st.x += st.vx * dt;
      st.y += st.vy * dt;
      st.life -= dt * 1.1;
    }
    this.streaks = this.streaks.filter((s) => s.life > 0);

    this.updateMotes(dt);

    // Sinai: lightning
    this.flashA = Math.max(0, this.flashA - dt * 2.4);
    if (this.bolt) {
      this.bolt.life -= dt;
      if (this.bolt.life <= 0) this.bolt = null;
    }
    if (amb === 'storm' && this.themeK > 0.5) {
      this.flashT -= dt;
      if (this.flashT <= 0) {
        this.flashT = rand(4, 9);
        this.flashA = this.flashes ? rand(0.25, 0.4) : 0;
        const pts: number[] = [];
        let x = rand(0.12, 0.88);
        let y = 0;
        const end = rand(0.28, 0.5);
        pts.push(x, y);
        while (y < end) {
          y += rand(0.03, 0.06);
          x += rand(-0.035, 0.035);
          pts.push(x, y);
        }
        this.bolt = { pts, life: 0.3 };
      }
    }
  }

  private updateMotes(dt: number): void {
    const amb = this.theme.ambient;
    const rate = amb === 'sand' ? 30 : amb === 'bubbles' ? 7 : amb === 'storm' ? 46 : amb === 'rays' ? 6 : 0;
    this.moteAcc += rate * dt * Math.min(1, this.themeK * 2);
    while (this.moteAcc >= 1 && this.motes.length < 160) {
      this.moteAcc -= 1;
      const m: Mote = { x: 0, y: 0, vx: 0, vy: 0, life: 1, max: 1, size: 1, ph: rand(0, TAU), k: amb };
      if (amb === 'sand') {
        m.x = rand(-0.15, 1);
        m.y = rand(-0.05, 1);
        m.vx = rand(0.02, 0.055);
        m.vy = rand(0.004, 0.018);
        m.max = m.life = rand(3, 6);
        m.size = rand(1.1, 2.6);
      } else if (amb === 'bubbles') {
        m.x = rand(0, 1);
        m.y = 1.03;
        m.vx = 0;
        m.vy = -rand(0.03, 0.07);
        m.max = m.life = 30;
        m.size = rand(1.5, 4.5);
      } else if (amb === 'storm') {
        m.x = rand(-0.05, 1.15);
        m.y = rand(-0.1, 1);
        m.vx = -0.09;
        m.vy = 1.15;
        m.max = m.life = rand(0.4, 0.9);
        m.size = rand(10, 16);
      } else {
        m.x = rand(0.05, 0.95);
        m.y = rand(0.2, 1.05);
        m.vx = 0;
        m.vy = -rand(0.01, 0.025);
        m.max = m.life = rand(4, 7);
        m.size = rand(2, 4);
      }
      this.motes.push(m);
    }
    for (const m of this.motes) {
      m.life -= dt;
      m.x += m.vx * dt;
      m.y += m.vy * dt;
    }
    const done = this.themeK >= 1;
    this.motes = this.motes.filter((m) => m.life > 0 && m.y > -0.08 && m.x < 1.2 && (!done || m.k === amb));
  }

  draw(ctx: CanvasRenderingContext2D, L: Layout): void {
    const { cw, ch } = L;
    const d = clamp(this.dawnShown, 0, 1);
    const b = clamp(this.bossShown, 0, 1);
    let cols = this.skyColors(this.theme, d, b);
    if (this.prevTheme && this.themeK < 1) {
      const prev = this.skyColors(this.prevTheme, d, b);
      const k = this.themeK;
      cols = cols.map((c, i) => mix(prev[i], c, k));
    }
    const key = `${cw}|${ch}|${cols.map(css).join()}`;
    if (key !== this.gradKey) {
      const gr = ctx.createLinearGradient(0, 0, 0, ch);
      gr.addColorStop(0, css(cols[0]));
      gr.addColorStop(0.55, css(cols[1]));
      gr.addColorStop(1, css(cols[2]));
      this.grad = gr;
      this.gradKey = key;
    }
    ctx.fillStyle = this.grad!;
    ctx.fillRect(0, 0, cw, ch);

    // nebula (tiled vertically, slowly scrolling, cross-faded between chapters)
    const nh = Math.max(ch, cw * 2);
    const oy = this.nebY * nh;
    const neb = (theme: StageTheme, a: number): void => {
      if (a <= 0.01) return;
      const c = this.nebula(theme);
      ctx.globalAlpha = a * (0.9 - b * 0.4);
      ctx.drawImage(c, 0, oy - nh, cw, nh);
      ctx.drawImage(c, 0, oy, cw, nh);
    };
    if (this.prevTheme && this.themeK < 1) neb(this.prevTheme, 1 - this.themeK);
    neb(this.theme, this.themeK);
    ctx.globalAlpha = 1;

    // lightning lights up the clouds
    if (this.flashA > 0) {
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = this.flashA * 0.5;
      ctx.fillStyle = 'rgb(170,160,230)';
      ctx.fillRect(0, 0, cw, ch);
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = 1;
    }

    // stars
    const t = this.t;
    ctx.fillStyle = this.theme.star;
    const starDim = this.theme.ambient === 'storm' ? 0.55 : 1;
    for (const s of this.stars) {
      if (s.layer === 2) continue;
      ctx.globalAlpha = s.a * starDim * (0.65 + 0.35 * Math.sin(t * s.tw + s.ph));
      ctx.fillRect(s.x * cw, s.y * ch, s.size, s.size);
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'lighter';
    for (const s of this.stars) {
      if (s.layer !== 2) continue;
      ctx.globalAlpha = s.a * starDim * (0.6 + 0.4 * Math.sin(t * s.tw + s.ph));
      const sz = s.size * 3.2;
      ctx.drawImage(S.glow.white.c, s.x * cw - sz / 2, s.y * ch - sz / 2, sz, sz);
    }

    this.drawAmbience(ctx, L);

    // the guiding star
    const sx = L.play.x + L.play.w * 0.84;
    const sy = L.hud.y + L.hud.h + Math.min(60, L.play.h * 0.08);
    ctx.globalAlpha = (0.45 + 0.15 * Math.sin(t * 1.3)) * this.theme.flare;
    const fs = (0.9 + 0.08 * Math.sin(t * 2.1)) * Math.max(0.8, L.scale);
    blit(ctx, S.flare, sx, sy, fs);
    // shooting stars
    for (const st of this.streaks) {
      const x = st.x * cw;
      const y = st.y * ch;
      const len = 60;
      const n = Math.hypot(st.vx, st.vy);
      const gr = ctx.createLinearGradient(x, y, x - (st.vx / n) * len, y - (st.vy / n) * len);
      gr.addColorStop(0, `rgba(255,255,255,${0.8 * st.life})`);
      gr.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.globalAlpha = 1;
      ctx.strokeStyle = gr;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x - (st.vx / n) * len, y - (st.vy / n) * len);
      ctx.stroke();
    }
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
  }

  private drawAmbience(ctx: CanvasRenderingContext2D, L: Layout): void {
    const { cw, ch } = L;
    const t = this.t;
    const fade = this.themeK;

    // golden light rays over the holy city
    if (this.theme.ambient === 'rays' && fade > 0) {
      for (let i = 0; i < 4; i++) {
        const cx = cw * (0.18 + i * 0.22) + Math.sin(t * 0.25 + i * 1.7) * cw * 0.05;
        const w0 = cw * 0.05;
        const w1 = cw * (0.16 + 0.04 * Math.sin(t * 0.4 + i));
        const tilt = cw * 0.12 * Math.sin(t * 0.15 + i * 2.1);
        const gr = ctx.createLinearGradient(0, 0, 0, ch * 0.85);
        gr.addColorStop(0, 'rgba(255,230,160,0.13)');
        gr.addColorStop(1, 'rgba(255,230,160,0)');
        ctx.globalAlpha = fade * (0.6 + 0.4 * Math.sin(t * 0.5 + i * 2.3));
        ctx.fillStyle = gr;
        ctx.beginPath();
        ctx.moveTo(cx - w0, 0);
        ctx.lineTo(cx + w0, 0);
        ctx.lineTo(cx + tilt + w1, ch * 0.85);
        ctx.lineTo(cx + tilt - w1, ch * 0.85);
        ctx.closePath();
        ctx.fill();
      }
    }

    // Sinai: the lightning bolt itself
    if (this.bolt) {
      const p = this.bolt.pts;
      const a = Math.min(1, this.bolt.life / 0.12);
      for (const [w, alpha] of [
        [6, 0.25],
        [2, 0.95],
      ] as const) {
        ctx.globalAlpha = a * alpha;
        ctx.strokeStyle = '#f2ecff';
        ctx.lineWidth = w;
        ctx.beginPath();
        ctx.moveTo(p[0] * cw, p[1] * ch);
        for (let i = 2; i < p.length; i += 2) ctx.lineTo(p[i] * cw, p[i + 1] * ch);
        ctx.stroke();
      }
    }

    for (const m of this.motes) {
      const k = m.k;
      const life = m.life / m.max;
      const keep = k === this.theme.ambient ? 1 : 1 - this.themeK;
      if (keep <= 0.01) continue;
      const x = m.x * cw;
      const y = m.y * ch;
      if (k === 'sand') {
        // wind-blown grains: short streaks along the wind
        ctx.globalAlpha = keep * 0.55 * Math.sin(life * Math.PI);
        ctx.fillStyle = '#ffd6a0';
        ctx.fillRect(x, y + Math.sin(t * 2 + m.ph) * 2, m.size * 2.4, m.size * 0.75);
      } else if (k === 'bubbles') {
        const bx = x + Math.sin(t * 1.6 + m.ph) * 4;
        ctx.globalAlpha = keep * 0.32;
        ctx.strokeStyle = '#b4f0ff';
        ctx.lineWidth = 0.8;
        ctx.beginPath();
        ctx.arc(bx, y, m.size, 0, TAU);
        ctx.stroke();
        ctx.globalAlpha = keep * 0.5;
        ctx.fillStyle = '#e8fbff';
        ctx.fillRect(bx - m.size * 0.4, y - m.size * 0.45, 1, 1);
      } else if (k === 'storm') {
        ctx.globalAlpha = keep * 0.2;
        ctx.strokeStyle = '#cfc6ff';
        ctx.lineWidth = 1;
        const n = Math.hypot(m.vx, m.vy);
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x - (m.vx / n) * m.size, y - (m.vy / n) * m.size);
        ctx.stroke();
      } else if (k === 'rays') {
        ctx.globalAlpha = keep * 0.55 * Math.sin(life * Math.PI);
        const s = m.size * 2;
        ctx.drawImage(S.glow.gold.c, x - s / 2, y - s / 2, s, s);
      }
    }
    ctx.globalAlpha = 1;
  }
}
