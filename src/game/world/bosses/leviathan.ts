/**
 * Leviathan (Job 41; Psalm 74:14). It surfaces from whirlpools and dives again: only a head that is
 * up can be hurt. Coils of its scaly body drift across the field and block shots.
 *  I    one head: "burning lamps" (fans of fire) and smoke
 *  II   "he maketh the deep to boil like a pot": the coils spit boiling drops, faster surfacing
 *  III  "the heads of leviathan": two heads surface at once
 */
import { haptic } from '../../core/bridge';
import { WORLD_W } from '../../core/balance';
import { TAU, clamp, rand } from '../../core/math';
import { B } from '../../render/bossSprites';
import { S, blitRot } from '../../render/sprites';
import type { Game } from '../../game';
import { BossBase, circleHit, circleRay, lower, shoot, type HitPart } from './base';

type HeadState = 'under' | 'rise' | 'up' | 'sink';

interface Head {
  x: number;
  y: number;
  state: HeadState;
  t: number;
  /** Whirlpool shows this long before rising. */
  dur: number;
  shots: number;
  shotT: number;
  mouth: number;
}

interface Coil {
  x: number;
  y: number;
  vx: number;
  /** 0 → 1 surfacing. */
  k: number;
}

const COIL_SEGS = 5;
const COIL_R = 30;

export class Leviathan extends BossBase {
  readonly kind = 'leviathan' as const;
  private enterT = 0;
  private heads: Head[] = [];
  private coils: Coil[] = [];
  private boilT = 1.5;

  constructor(hpMul: number, worldH: number) {
    super(64, hpMul, [0.66, 0.33], worldH);
    this.heads.push(this.newHead(WORLD_W / 2, 0.6));
    for (let i = 0; i < 2; i++) this.coils.push(this.newCoil(i));
  }

  private newHead(x: number, dur: number): Head {
    return { x, y: this.headY(), state: 'under', t: 0, dur, shots: 0, shotT: 0, mouth: 0 };
  }

  private newCoil(i: number): Coil {
    const y = clamp(this.worldH * 0.36, 180, 240) + (i % 2) * 26;
    return { x: rand(60, WORLD_W - 60), y, vx: (i % 2 ? -1 : 1) * rand(18, 30), k: 0 };
  }

  private headY(): number {
    return clamp(this.worldH * 0.2, 96, 130) + rand(-12, 12);
  }

  /** x/y used by the HUD, effects and homing shots: the first head that is up, else the field centre. */
  private syncPos(): void {
    const h = this.heads.find((q) => q.state !== 'under') ?? this.heads[0];
    this.x = h.x;
    this.y = h.y;
  }

  bodyPoint(): { x: number; y: number } {
    const c = this.coils[Math.floor(Math.random() * this.coils.length)];
    if (c && Math.random() < 0.5) return { x: c.x + rand(-COIL_R, COIL_R), y: c.y - rand(0, COIL_R) };
    return { x: this.x + rand(-24, 24), y: this.y + rand(-20, 20) };
  }

  /** How much a head is above water (0–1). */
  private up(h: Head): number {
    switch (h.state) {
      case 'under':
        return 0;
      case 'rise':
        return clamp(h.t / 0.5, 0, 1);
      case 'up':
        return 1;
      case 'sink':
        return clamp(1 - h.t / 0.4, 0, 1);
    }
  }

  protected override move(_g: Game, dt: number): void {
    for (const c of this.coils) {
      c.k = Math.min(1, c.k + dt * 0.8);
      c.x += c.vx * dt;
      if ((c.x < 50 && c.vx < 0) || (c.x > WORLD_W - 50 && c.vx > 0)) c.vx = -c.vx;
    }
    for (const h of this.heads) h.mouth = Math.max(0, h.mouth - dt * 2.5);
    if (this.dying > 0) {
      for (const c of this.coils) c.k = Math.max(0, c.k - dt);
    }
    this.syncPos();
  }

  protected enter(g: Game, dt: number): boolean {
    this.enterT += dt;
    this.stepHeads(g, dt, false);
    return this.enterT >= 1.6;
  }

  protected override onPhase(g: Game): void {
    g.audio.play('bossRoar', { pitch: 0.7 });
    haptic('heavy');
    // every head dives; the deep stirs
    for (const h of this.heads) {
      if (h.state !== 'under') {
        h.state = 'sink';
        h.t = 0;
      }
    }
    if (this.phase === 1) this.coils.push(this.newCoil(2));
    if (this.phase === 2) {
      const other = this.heads[0].x < WORLD_W / 2 ? WORLD_W * 0.72 : WORLD_W * 0.28;
      this.heads.push(this.newHead(other, 0.9));
    }
  }

  protected override transition(g: Game, dt: number): void {
    for (const h of this.heads) {
      if (h.state === 'sink') {
        h.t += dt;
        if (h.t >= 0.4) {
          h.state = 'under';
          h.t = 0;
          h.dur = 0.6;
          h.x = this.pickX(h);
          h.y = this.headY();
        }
      }
    }
    if (Math.random() < dt * 30) {
      const c = this.coils[Math.floor(Math.random() * this.coils.length)];
      g.parts.spawn(c.x + rand(-COIL_R, COIL_R), c.y, rand(-20, 20), rand(-60, -20), 'cyan', rand(2, 4), 0.6, 0);
    }
  }

  protected override dyingMove(): void {
    for (const h of this.heads) h.y += 0.2;
  }

  private pickX(h: Head): number {
    for (let i = 0; i < 8; i++) {
      const x = rand(50, WORLD_W - 50);
      if (Math.abs(x - h.x) > 70 && this.heads.every((o) => o === h || Math.abs(o.x - x) > 90)) return x;
    }
    return rand(50, WORLD_W - 50);
  }

  private stepHeads(g: Game, dt: number, fight: boolean): void {
    const p = this.phase;
    for (const h of this.heads) {
      h.t += dt;
      switch (h.state) {
        case 'under':
          if (h.t >= h.dur) {
            h.state = 'rise';
            h.t = 0;
            g.audio.play('dive', { pitch: 0.5, volume: 0.7 });
            g.parts.burst(h.x, h.y + 10, 18, 'cyan', { speed: 140, size: 6, life: 0.6 });
          }
          break;
        case 'rise':
          if (h.t >= 0.5) {
            h.state = 'up';
            h.t = 0;
            h.shots = p === 0 ? 2 : 3;
            h.shotT = 0.5;
          }
          break;
        case 'up':
          if (fight) {
            h.shotT -= dt;
            if (h.shotT <= 0 && h.shots > 0) {
              this.lamps(g, h);
              h.shots--;
              h.shotT = p === 0 ? 0.9 : 0.7;
            }
          }
          if (h.t >= [2.8, 2.4, 2.6][p]) {
            h.state = 'sink';
            h.t = 0;
          }
          break;
        case 'sink':
          if (h.t >= 0.4) {
            h.state = 'under';
            h.t = 0;
            h.dur = [0.9, 0.7, 0.8][p];
            h.x = this.pickX(h);
            h.y = this.headY();
          }
          break;
      }
    }
  }

  /** "Out of his mouth go burning lamps, and sparks of fire leap out" (Job 41:19). */
  private lamps(g: Game, h: Head): void {
    h.mouth = 1;
    const n = this.phase === 0 ? 5 : 6;
    const aim = this.aimAt(g, h.x, h.y + 26);
    for (let i = 0; i < n; i++) shoot(g, 'fire', h.x, h.y + 26, aim + (i / (n - 1) - 0.5) * 0.9, g.spec.dartSpeed * rand(0.9, 1.05));
    g.audio.play('spear', { pitch: 1.25 });
    g.parts.burst(h.x - 4, h.y + 4, 4, 'smoke', { speed: 40, size: 9, life: 0.6, angle: -Math.PI / 2, spread: 0.8 });
    g.parts.burst(h.x + 4, h.y + 4, 4, 'smoke', { speed: 40, size: 9, life: 0.6, angle: -Math.PI / 2, spread: 0.8 });
  }

  protected act(g: Game, dt: number): void {
    this.stepHeads(g, dt, true);
    // the deep boils: drops spit from the coils
    if (this.phase >= 1) {
      this.boilT -= dt;
      if (this.boilT <= 0) {
        const c = this.coils[Math.floor(Math.random() * this.coils.length)];
        for (let i = 0; i < 3; i++) shoot(g, 'water', c.x + rand(-COIL_R, COIL_R), c.y - rand(0, 20), rand(-0.35, 0.35), rand(120, 160));
        g.audio.play('dart', { pitch: 0.6, volume: 0.5 });
        this.boilT = this.phase === 1 ? rand(0.8, 1.2) : rand(1.1, 1.5);
      }
    }
  }

  /** Segment centres of a coil (an arch rising out of the deep). */
  private coilSegs(c: Coil): { x: number; y: number }[] {
    const out = [];
    for (let i = 0; i < COIL_SEGS; i++) {
      const a = Math.PI + (i / (COIL_SEGS - 1)) * Math.PI;
      out.push({ x: c.x + Math.cos(a) * COIL_R, y: c.y + Math.sin(a) * COIL_R * c.k });
    }
    return out;
  }

  hitTest(x: number, y: number, r: number): HitPart | null {
    for (const h of this.heads) if (this.up(h) > 0.5 && circleHit(h.x, h.y, 22, x, y, r)) return 'hit';
    for (const c of this.coils) {
      if (c.k < 0.5) continue;
      for (const s of this.coilSegs(c)) if (circleHit(s.x, s.y, 13, x, y, r)) return 'block';
    }
    return null;
  }

  rayTest(x: number, hw: number): { y: number; part: HitPart } | null {
    let best: { y: number; part: HitPart } | null = null;
    for (const h of this.heads) if (this.up(h) > 0.5) best = lower(best, circleRay(h.x, h.y, 22, x, hw), 'hit');
    for (const c of this.coils) {
      if (c.k < 0.5) continue;
      for (const s of this.coilSegs(c)) best = lower(best, circleRay(s.x, s.y, 13, x, hw), 'block');
    }
    return best;
  }

  draw(ctx: CanvasRenderingContext2D, g: Game): void {
    // whirlpools where a head will surface
    for (const h of this.heads) {
      const show = h.state === 'under' ? clamp(h.t / Math.max(0.1, h.dur), 0, 1) : h.state === 'rise' ? 1 - h.t / 0.5 : 0;
      if (show <= 0 || this.dying > 0) continue;
      ctx.save();
      ctx.translate(h.x, h.y + 6);
      ctx.scale(1, 0.45);
      for (let i = 0; i < 3; i++) {
        ctx.globalAlpha = show * (0.55 - i * 0.12);
        ctx.strokeStyle = i === 0 ? '#7af0e0' : '#2a8a8a';
        ctx.lineWidth = 3 - i * 0.6;
        ctx.beginPath();
        const r = 10 + i * 9;
        const a0 = g.t * (4 - i) + i;
        ctx.arc(0, 0, r, a0, a0 + TAU * 0.7);
        ctx.stroke();
      }
      ctx.restore();
    }
    // coils
    for (const c of this.coils) {
      if (c.k <= 0) continue;
      ctx.globalAlpha = Math.min(1, c.k * 1.5);
      const segs = this.coilSegs(c);
      for (let i = 0; i < segs.length; i++) blitRot(ctx, B.levScale, segs[i].x, segs[i].y, ((i / (segs.length - 1)) - 0.5) * 2.2);
      ctx.globalAlpha = 1;
    }
    // heads
    for (const h of this.heads) {
      const u = this.up(h);
      if (u <= 0) continue;
      ctx.globalAlpha = u;
      blitRot(ctx, B.levHead[h.mouth > 0.3 ? 1 : 0], h.x, h.y + (1 - u) * 18, Math.sin(this.t * 2 + h.x) * 0.08, 0.6 + 0.4 * u);
      ctx.globalAlpha = 1;
      this.drawFx(ctx, g, h.x, h.y, 40);
    }
    if (this.phase >= 1 && this.dying <= 0) {
      ctx.globalCompositeOperation = 'lighter';
      for (const c of this.coils) {
        ctx.globalAlpha = 0.15 + 0.1 * Math.sin(g.t * 6 + c.x);
        ctx.drawImage(S.glow.cyan.c, c.x - 40, c.y - 40, 80, 50);
      }
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
    }
  }
}
