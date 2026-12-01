/**
 * Rocks of Refuge — classic destructible bunkers ("The LORD is my rock, and my fortress", Ps 18:2).
 * Each rock is a grid of small cells. Fiery darts, the Dove's own shots and invaders
 * that push into them all chip cells away.
 */
import { WORLD_W } from '../core/balance';
import { S } from '../render/sprites';

const COLS = 24;
const ROWS = 16;
const CELL = 2;
export const BUNKER_W = COLS * CELL;
export const BUNKER_H = ROWS * CELL;
export const BUNKER_COUNT = 3;
/** Centre-to-centre distance. With 3 rocks this leaves a 66-unit open lane at each screen edge. */
const SPACING = 90;
/** Distance from the Dove's line up to the bunker centre. */
const ABOVE_PLAYER = 62;

// --- shape: classic dome with cut corners and an arched notch at the bottom
const MASK = new Uint8Array(COLS * ROWS);
const SHADE = new Uint8Array(COLS * ROWS);
const CROSS = new Uint8Array(COLS * ROWS);
(() => {
  const mid = (COLS - 1) / 2;
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const i = r * COLS + c;
      let solid = true;
      if (c + r < 4 || COLS - 1 - c + r < 4) solid = false; // cut top corners
      const fromBottom = ROWS - 1 - r;
      if (fromBottom < 5) {
        const half = fromBottom === 4 ? 2.5 : fromBottom === 3 ? 3.5 : 4.5; // arched notch
        if (Math.abs(c - mid) < half) solid = false;
      }
      MASK[i] = solid ? 1 : 0;
      SHADE[i] = Math.floor(Math.random() * 4);
      const vBar = (c === 11 || c === 12) && r >= 2 && r <= 9;
      const hBar = (r === 4 || r === 5) && c >= 8 && c <= 15;
      CROSS[i] = vBar || hBar ? 1 : 0;
    }
  }
})();

const STONE = ['#b59c7c', '#a88f70', '#9b8264', '#8f775b'];
const STONE_LIT = '#e8d2a2';
const STONE_SHADOW = '#5f4b3b';
const GOLD = ['#f4d27a', '#e8c262', '#f0cc70', '#e2ba58'];
const GOLD_LIT = '#fff2c0';

export class Bunker {
  readonly cells = MASK.slice();
  count: number;
  readonly total: number;
  dirty = true;
  readonly canvas = document.createElement('canvas');

  constructor(
    public x: number,
    public y: number,
  ) {
    let n = 0;
    for (let i = 0; i < this.cells.length; i++) n += this.cells[i];
    this.count = this.total = n;
  }

  get left(): number {
    return this.x - BUNKER_W / 2;
  }
  get top(): number {
    return this.y - BUNKER_H / 2;
  }

  solidAt(wx: number, wy: number): boolean {
    const c = Math.floor((wx - this.left) / CELL);
    const r = Math.floor((wy - this.top) / CELL);
    if (c < 0 || r < 0 || c >= COLS || r >= ROWS) return false;
    return this.cells[r * COLS + c] === 1;
  }

  /** Knock out cells around a point. `hard` = fraction of the radius that is always cleared. */
  erode(wx: number, wy: number, radius: number, hard = 0.5): number {
    const l = this.left;
    const t = this.top;
    const c0 = Math.max(0, Math.floor((wx - radius - l) / CELL));
    const c1 = Math.min(COLS - 1, Math.floor((wx + radius - l) / CELL));
    const r0 = Math.max(0, Math.floor((wy - radius - t) / CELL));
    const r1 = Math.min(ROWS - 1, Math.floor((wy + radius - t) / CELL));
    let killed = 0;
    for (let r = r0; r <= r1; r++) {
      for (let c = c0; c <= c1; c++) {
        const i = r * COLS + c;
        if (!this.cells[i]) continue;
        const cx = l + (c + 0.5) * CELL;
        const cy = t + (r + 0.5) * CELL;
        const d = Math.hypot(cx - wx, cy - wy);
        if (d <= radius && (d < radius * hard || Math.random() < 0.5)) {
          this.cells[i] = 0;
          killed++;
        }
      }
    }
    if (killed) {
      this.count -= killed;
      this.dirty = true;
    }
    return killed;
  }

  /** Clear every cell inside a rectangle (invaders plough through). */
  eraseRect(cx: number, cy: number, hw: number, hh: number): number {
    const l = this.left;
    const t = this.top;
    const c0 = Math.max(0, Math.floor((cx - hw - l) / CELL));
    const c1 = Math.min(COLS - 1, Math.floor((cx + hw - l) / CELL));
    const r0 = Math.max(0, Math.floor((cy - hh - t) / CELL));
    const r1 = Math.min(ROWS - 1, Math.floor((cy + hh - t) / CELL));
    let killed = 0;
    for (let r = r0; r <= r1; r++) {
      for (let c = c0; c <= c1; c++) {
        const i = r * COLS + c;
        if (this.cells[i]) {
          this.cells[i] = 0;
          killed++;
        }
      }
    }
    if (killed) {
      this.count -= killed;
      this.dirty = true;
    }
    return killed;
  }

  redraw(k: number): void {
    this.dirty = false;
    const cv = this.canvas;
    const w = Math.ceil(BUNKER_W * k);
    const h = Math.ceil(BUNKER_H * k);
    if (cv.width !== w || cv.height !== h) {
      cv.width = w;
      cv.height = h;
    }
    const g = cv.getContext('2d')!;
    g.clearRect(0, 0, w, h);
    const s = CELL * k;
    const cells = this.cells;
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        const i = r * COLS + c;
        if (!cells[i]) continue;
        const upOpen = r === 0 || !cells[i - COLS];
        const downOpen = r === ROWS - 1 || !cells[i + COLS];
        const gold = CROSS[i] === 1;
        g.fillStyle = upOpen ? (gold ? GOLD_LIT : STONE_LIT) : downOpen && !gold ? STONE_SHADOW : gold ? GOLD[SHADE[i]] : STONE[SHADE[i]];
        g.fillRect(Math.floor(c * s), Math.floor(r * s), Math.ceil(s) + 0.5, Math.ceil(s) + 0.5);
      }
    }
  }
}

export interface Hit {
  x: number;
  y: number;
  b: Bunker;
}

export class Bunkers {
  list: Bunker[] = [];
  private k = 2;

  build(playerY: number): void {
    this.list = [];
    for (let i = 0; i < BUNKER_COUNT; i++) {
      const x = WORLD_W / 2 + (i - (BUNKER_COUNT - 1) / 2) * SPACING;
      this.list.push(new Bunker(x, playerY - ABOVE_PLAYER));
    }
  }

  clear(): void {
    this.list = [];
  }

  /** Keep the rocks above the Dove when the screen changes. */
  relayout(playerY: number): void {
    for (const b of this.list) b.y = playerY - ABOVE_PLAYER;
  }

  setScale(k: number): void {
    this.k = k;
    for (const b of this.list) b.dirty = true;
  }

  /** Swept test along a projectile's path (so fast shots can't tunnel through thin walls). */
  hitSegment(x0: number, y0: number, x1: number, y1: number, r: number): Hit | null {
    if (!this.list.length) return null;
    const minX = Math.min(x0, x1) - r;
    const maxX = Math.max(x0, x1) + r;
    const minY = Math.min(y0, y1) - r;
    const maxY = Math.max(y0, y1) + r;
    for (const b of this.list) {
      if (b.count === 0) continue;
      if (maxX < b.left || minX > b.left + BUNKER_W || maxY < b.top || minY > b.top + BUNKER_H) continue;
      const len = Math.hypot(x1 - x0, y1 - y0);
      const steps = Math.max(1, Math.ceil(len / 1.5));
      const off = r * 0.7;
      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const x = x0 + (x1 - x0) * t;
        const y = y0 + (y1 - y0) * t;
        // report the exact cell that was struck, so erosion always removes it
        if (b.solidAt(x, y)) return { x, y, b };
        if (off > 0.5) {
          if (b.solidAt(x - off, y)) return { x: x - off, y, b };
          if (b.solidAt(x + off, y)) return { x: x + off, y, b };
        }
      }
    }
    return null;
  }

  /** First solid cell hit by a vertical ray travelling up from `yFrom` (returns its bottom edge). */
  rayUp(x: number, hw: number, yFrom: number): Hit | null {
    let best: Hit | null = null;
    for (const b of this.list) {
      if (b.count === 0 || x + hw < b.left || x - hw > b.left + BUNKER_W || b.top > yFrom) continue;
      const c0 = Math.max(0, Math.floor((x - hw - b.left) / CELL));
      const c1 = Math.min(COLS - 1, Math.floor((x + hw - b.left) / CELL));
      for (let c = c0; c <= c1; c++) {
        for (let r = ROWS - 1; r >= 0; r--) {
          if (!b.cells[r * COLS + c]) continue;
          const yb = b.top + (r + 1) * CELL;
          if (yb > yFrom) continue;
          if (!best || yb > best.y) best = { x: b.left + (c + 0.5) * CELL, y: yb, b };
          break;
        }
      }
    }
    return best;
  }

  /** Invaders that reach the rocks plough through them. */
  eraseRect(cx: number, cy: number, hw: number, hh: number): void {
    for (const b of this.list) {
      if (b.count === 0) continue;
      if (cx + hw < b.left || cx - hw > b.left + BUNKER_W || cy + hh < b.top || cy - hh > b.top + BUNKER_H) continue;
      b.eraseRect(cx, cy, hw, hh);
    }
  }

  get top(): number {
    return this.list.length ? this.list[0].top : Infinity;
  }

  draw(ctx: CanvasRenderingContext2D): void {
    for (const b of this.list) {
      if (b.count === 0) continue;
      // soft golden aura that fades as the rock crumbles
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = 0.16 * (b.count / b.total);
      const gs = 34;
      ctx.drawImage(S.glow.gold.c, b.x - gs, b.y - gs * 0.8, gs * 2, gs * 1.6);
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
      if (b.dirty) b.redraw(this.k);
      ctx.drawImage(b.canvas, b.left, b.top, BUNKER_W, BUNKER_H);
    }
  }
}
