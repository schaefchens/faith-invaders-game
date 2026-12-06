/**
 * Procedurally drawn sprites. Every sprite is rendered once into an offscreen
 * canvas at the current pixel scale (world units × css scale × dpr), so the
 * game loop only blits images.
 */
import type { WeaponId } from '../../../native/protocol';
import { TAU } from '../core/math';
import type { PickupKind } from '../core/types';

export interface Sprite {
  c: HTMLCanvasElement;
  /** Size in world units (including padding). */
  w: number;
  h: number;
}

type Ctx = CanvasRenderingContext2D;

let K = 2; // pixels per world unit

export function makeSprite(w: number, h: number, draw: (g: Ctx) => void, pad = 6, k = K): Sprite {
  const c = document.createElement('canvas');
  const W = w + pad * 2;
  const H = h + pad * 2;
  c.width = Math.max(1, Math.ceil(W * k));
  c.height = Math.max(1, Math.ceil(H * k));
  const g = c.getContext('2d')!;
  g.scale(k, k);
  g.translate(W / 2, H / 2);
  g.lineJoin = 'round';
  g.lineCap = 'round';
  draw(g);
  return { c, w: W, h: H };
}

export function blit(ctx: Ctx, s: Sprite, x: number, y: number, scale = 1): void {
  const w = s.w * scale;
  const h = s.h * scale;
  ctx.drawImage(s.c, x - w / 2, y - h / 2, w, h);
}

export function blitRot(ctx: Ctx, s: Sprite, x: number, y: number, rot: number, sx = 1, sy = sx): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.scale(sx, sy);
  ctx.drawImage(s.c, -s.w / 2, -s.h / 2, s.w, s.h);
  ctx.restore();
}

// ---------------------------------------------------------------------------
// helpers
// ---------------------------------------------------------------------------

export function radial(g: Ctx, x: number, y: number, r: number, stops: [number, string][]): CanvasGradient {
  const gr = g.createRadialGradient(x, y, 0, x, y, r);
  for (const [o, c] of stops) gr.addColorStop(o, c);
  return gr;
}

export function linear(g: Ctx, x0: number, y0: number, x1: number, y1: number, stops: [number, string][]): CanvasGradient {
  const gr = g.createLinearGradient(x0, y0, x1, y1);
  for (const [o, c] of stops) gr.addColorStop(o, c);
  return gr;
}

export function glow(g: Ctx, r: number, color: string, alpha = 1, x = 0, y = 0): void {
  g.save();
  g.globalAlpha = alpha;
  g.fillStyle = radial(g, x, y, r, [
    [0, color],
    [1, 'rgba(0,0,0,0)'],
  ]);
  g.beginPath();
  g.arc(x, y, r, 0, TAU);
  g.fill();
  g.restore();
}

export function eye(g: Ctx, x: number, y: number, rx: number, ry: number, rot: number, core: string, outer: string): void {
  g.save();
  g.translate(x, y);
  g.rotate(rot);
  glow(g, rx * 3.2, outer, 0.55);
  g.fillStyle = radial(g, 0, 0, rx, [
    [0, '#ffffff'],
    [0.35, core],
    [1, outer],
  ]);
  g.beginPath();
  g.ellipse(0, 0, rx, ry, 0, 0, TAU);
  g.fill();
  g.restore();
}

function cross(g: Ctx, s: number, color: string, w = 0.28): void {
  g.fillStyle = color;
  g.fillRect(-s * w * 0.5, -s * 0.5, s * w, s);
  g.fillRect(-s * 0.36, -s * 0.24, s * 0.72, s * w);
}

// ---------------------------------------------------------------------------
// The Dove (player)
// ---------------------------------------------------------------------------

function drawDove(g: Ctx, flap: number, tint = 0): void {
  // flap: 0 (wings up) .. 1 (wings down)
  glow(g, 30, 'rgba(255,226,150,0.55)', 0.9, 0, 2);
  glow(g, 16, 'rgba(255,255,255,0.7)', 0.6, 0, 0);
  const tipY = -9 + flap * 9;
  const wingGrad = linear(g, 0, -10, 0, 12, [
    [0, '#ffffff'],
    [0.55, tint ? '#ffe9b8' : '#e8f1ff'],
    [1, tint ? '#f3c66b' : '#a9c6ff'],
  ]);
  for (const s of [-1, 1]) {
    g.save();
    g.scale(s, 1);
    g.beginPath();
    g.moveTo(3, -4);
    g.bezierCurveTo(9, -8, 16, tipY - 3, 23, tipY);
    // trailing feathers
    g.lineTo(20.5, tipY + 4.5);
    g.lineTo(21.5, tipY + 6);
    g.lineTo(17, tipY + 8);
    g.lineTo(17.5, tipY + 10);
    g.lineTo(12.5, tipY + 10.5);
    g.lineTo(12.5, tipY + 12);
    g.bezierCurveTo(9, 8, 6, 7, 3, 6);
    g.closePath();
    g.fillStyle = wingGrad;
    g.fill();
    g.strokeStyle = 'rgba(214,170,74,0.95)';
    g.lineWidth = 0.9;
    g.stroke();
    // feather lines
    g.strokeStyle = 'rgba(140,170,230,0.55)';
    g.lineWidth = 0.6;
    for (let i = 0; i < 3; i++) {
      g.beginPath();
      g.moveTo(6 + i * 3, 2 + i * 0.5);
      g.lineTo(13 + i * 3.4, tipY + 7 - i * 1.5);
      g.stroke();
    }
    g.restore();
  }
  // tail
  g.beginPath();
  g.moveTo(-3, 9);
  g.lineTo(-7, 17);
  g.lineTo(-3, 16);
  g.lineTo(0, 19);
  g.lineTo(3, 16);
  g.lineTo(7, 17);
  g.lineTo(3, 9);
  g.closePath();
  g.fillStyle = linear(g, 0, 9, 0, 19, [
    [0, '#ffffff'],
    [1, '#b9cff7'],
  ]);
  g.fill();
  g.strokeStyle = 'rgba(214,170,74,0.9)';
  g.lineWidth = 0.8;
  g.stroke();
  // body
  g.beginPath();
  g.ellipse(0, 1.5, 4.6, 10.5, 0, 0, TAU);
  g.fillStyle = linear(g, -4, 0, 4, 0, [
    [0, '#dfe9ff'],
    [0.5, '#ffffff'],
    [1, '#c9d9fb'],
  ]);
  g.fill();
  // head
  g.beginPath();
  g.arc(0, -10, 4, 0, TAU);
  g.fillStyle = '#ffffff';
  g.fill();
  g.strokeStyle = 'rgba(214,170,74,0.9)';
  g.lineWidth = 0.7;
  g.stroke();
  // beak
  g.beginPath();
  g.moveTo(-1.6, -13);
  g.lineTo(0, -16.6);
  g.lineTo(1.6, -13);
  g.closePath();
  g.fillStyle = '#f2b544';
  g.fill();
  // eyes
  g.fillStyle = '#2b3a67';
  g.beginPath();
  g.arc(-1.9, -10.6, 0.75, 0, TAU);
  g.arc(1.9, -10.6, 0.75, 0, TAU);
  g.fill();
  // golden heart-light on chest
  g.save();
  g.translate(0, 2);
  glow(g, 6, 'rgba(255,214,120,0.9)', 0.9);
  cross(g, 5.5, '#f6c453', 0.3);
  g.restore();
}

// ---------------------------------------------------------------------------
// Enemies
// ---------------------------------------------------------------------------

function drawShade(g: Ctx, f: number): void {
  glow(g, 22, 'rgba(120,60,190,0.55)', 0.8);
  g.beginPath();
  g.moveTo(-12, 2);
  g.bezierCurveTo(-13, -10, -7, -15, 0, -15);
  g.bezierCurveTo(7, -15, 13, -10, 12, 2);
  const o = f ? 2.2 : -2.2;
  g.bezierCurveTo(12, 8, 11, 10, 10 + o * 0.3, 14);
  g.quadraticCurveTo(7, 9, 5 + o * 0.5, 13 + (f ? 1 : 0));
  g.quadraticCurveTo(2.5, 8, 0 + o * 0.6, 14);
  g.quadraticCurveTo(-2.5, 8, -5 + o * 0.5, 13 + (f ? 0 : 1));
  g.quadraticCurveTo(-7, 9, -10 + o * 0.3, 14);
  g.bezierCurveTo(-11, 10, -12, 8, -12, 2);
  g.closePath();
  g.fillStyle = radial(g, -3, -6, 22, [
    [0, '#5b3a8c'],
    [0.5, '#2d1850'],
    [1, '#120724'],
  ]);
  g.fill();
  g.strokeStyle = 'rgba(170,120,255,0.45)';
  g.lineWidth = 1;
  g.stroke();
  // brow shadow
  g.fillStyle = 'rgba(8,2,18,0.75)';
  g.beginPath();
  g.ellipse(0, -4, 9, 4.5, 0, 0, TAU);
  g.fill();
  eye(g, -4.4, -3.5, 2.6, 1.5, 0.35, '#ff7a8a', '#d4103a');
  eye(g, 4.4, -3.5, 2.6, 1.5, -0.35, '#ff7a8a', '#d4103a');
  // mouth
  g.strokeStyle = 'rgba(255,80,110,0.5)';
  g.lineWidth = 0.9;
  g.beginPath();
  g.moveTo(-3, 3.5);
  g.quadraticCurveTo(0, f ? 2 : 2.8, 3, 3.5);
  g.stroke();
}

function drawLocust(g: Ctx, f: number): void {
  glow(g, 20, 'rgba(140,130,40,0.4)', 0.8);
  // wings
  g.save();
  g.globalAlpha = 0.65;
  for (const s of [-1, 1]) {
    g.save();
    g.scale(s, 1);
    g.rotate(f ? -0.55 : -0.15);
    g.beginPath();
    g.ellipse(9, -2, 11, 4, 0.25, 0, TAU);
    g.fillStyle = linear(g, 0, 0, 18, 0, [
      [0, 'rgba(200,190,150,0.75)'],
      [1, 'rgba(120,110,80,0.25)'],
    ]);
    g.fill();
    g.strokeStyle = 'rgba(230,220,170,0.45)';
    g.lineWidth = 0.5;
    g.stroke();
    g.restore();
  }
  g.restore();
  // legs
  g.strokeStyle = '#2a2610';
  g.lineWidth = 1.2;
  for (const s of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      g.beginPath();
      g.moveTo(s * 3, -2 + i * 3.5);
      g.lineTo(s * (8 + (f ? 1 : 0)), -4 + i * 5);
      g.lineTo(s * 10, 1 + i * 5);
      g.stroke();
    }
  }
  // abdomen (top, because the locust faces down)
  g.beginPath();
  g.ellipse(0, -7, 4.5, 8, 0, 0, TAU);
  g.fillStyle = linear(g, -4, 0, 4, 0, [
    [0, '#2c2a12'],
    [0.5, '#5d5a24'],
    [1, '#24220d'],
  ]);
  g.fill();
  g.strokeStyle = 'rgba(0,0,0,0.5)';
  g.lineWidth = 0.7;
  for (let i = 0; i < 4; i++) {
    g.beginPath();
    g.moveTo(-4, -12 + i * 3);
    g.quadraticCurveTo(0, -10.5 + i * 3, 4, -12 + i * 3);
    g.stroke();
  }
  // thorax
  g.beginPath();
  g.ellipse(0, 2, 5, 4.5, 0, 0, TAU);
  g.fillStyle = '#3c3916';
  g.fill();
  // head
  g.beginPath();
  g.ellipse(0, 8, 4.6, 4.2, 0, 0, TAU);
  g.fillStyle = radial(g, 0, 7, 5, [
    [0, '#6d6830'],
    [1, '#2a2710'],
  ]);
  g.fill();
  eye(g, -3.2, 8.5, 1.8, 2.2, 0.2, '#ff6b4a', '#b31d00');
  eye(g, 3.2, 8.5, 1.8, 2.2, -0.2, '#ff6b4a', '#b31d00');
  // antennae
  g.strokeStyle = '#4a4520';
  g.lineWidth = 0.8;
  g.beginPath();
  g.moveTo(-1.5, 11.5);
  g.quadraticCurveTo(-4, 15, -6, 15.5);
  g.moveTo(1.5, 11.5);
  g.quadraticCurveTo(4, 15, 6, 15.5);
  g.stroke();
}

function drawSerpent(g: Ctx, f: number): void {
  glow(g, 22, 'rgba(60,170,90,0.45)', 0.8);
  // hood
  g.beginPath();
  g.moveTo(0, -15);
  g.bezierCurveTo(10, -15, 14, -4, 12, 4);
  g.bezierCurveTo(10, 10, 5, 12, 0, 12);
  g.bezierCurveTo(-5, 12, -10, 10, -12, 4);
  g.bezierCurveTo(-14, -4, -10, -15, 0, -15);
  g.closePath();
  g.fillStyle = radial(g, 0, -4, 18, [
    [0, '#2f7a45'],
    [0.6, '#17432a'],
    [1, '#0a2014'],
  ]);
  g.fill();
  g.strokeStyle = 'rgba(140,255,170,0.35)';
  g.lineWidth = 0.9;
  g.stroke();
  // hood pattern
  g.strokeStyle = 'rgba(190,255,120,0.35)';
  g.lineWidth = 1;
  g.beginPath();
  g.arc(-6, -3, 3, 0, TAU);
  g.moveTo(9, -3);
  g.arc(6, -3, 3, 0, TAU);
  g.stroke();
  // scales
  g.fillStyle = 'rgba(0,0,0,0.25)';
  for (let y = -10; y < 8; y += 4) {
    for (let x = -8; x <= 8; x += 4) {
      g.beginPath();
      g.arc(x + ((y / 4) % 2 ? 2 : 0), y, 1.1, 0, Math.PI);
      g.fill();
    }
  }
  // head
  g.beginPath();
  g.moveTo(-6, 2);
  g.bezierCurveTo(-6, -4, 6, -4, 6, 2);
  g.bezierCurveTo(6, 7, 3, 11, 0, 11);
  g.bezierCurveTo(-3, 11, -6, 7, -6, 2);
  g.fillStyle = linear(g, 0, -3, 0, 11, [
    [0, '#3d9b5a'],
    [1, '#1c5a33'],
  ]);
  g.fill();
  eye(g, -2.8, 2, 1.7, 1.1, 0.4, '#e9ff6b', '#7ac700');
  eye(g, 2.8, 2, 1.7, 1.1, -0.4, '#e9ff6b', '#7ac700');
  // tongue
  if (f) {
    g.strokeStyle = '#ff4466';
    g.lineWidth = 0.9;
    g.beginPath();
    g.moveTo(0, 10.5);
    g.lineTo(0, 14.5);
    g.lineTo(-1.6, 16.5);
    g.moveTo(0, 14.5);
    g.lineTo(1.6, 16.5);
    g.stroke();
  }
}

function drawIdol(g: Ctx, f: number): void {
  glow(g, 24, f ? 'rgba(255,140,50,0.45)' : 'rgba(255,120,40,0.35)', 0.8);
  // horns
  g.fillStyle = linear(g, -16, -14, 16, -14, [
    [0, '#8a6420'],
    [0.5, '#f0c45a'],
    [1, '#8a6420'],
  ]);
  for (const s of [-1, 1]) {
    g.beginPath();
    g.moveTo(s * 9, -9);
    g.quadraticCurveTo(s * 17, -12, s * 16, -20);
    g.quadraticCurveTo(s * 13, -14, s * 6, -12);
    g.closePath();
    g.fill();
  }
  // face block
  g.beginPath();
  g.moveTo(-11, -12);
  g.lineTo(11, -12);
  g.quadraticCurveTo(13, 0, 10, 12);
  g.lineTo(-10, 12);
  g.quadraticCurveTo(-13, 0, -11, -12);
  g.closePath();
  g.fillStyle = linear(g, 0, -12, 0, 12, [
    [0, '#7d6a52'],
    [0.5, '#5a4a39'],
    [1, '#3a2f25'],
  ]);
  g.fill();
  g.strokeStyle = '#c99a45';
  g.lineWidth = 1.2;
  g.stroke();
  // bronze band
  g.fillStyle = linear(g, -11, 0, 11, 0, [
    [0, '#7a5518'],
    [0.5, '#e0b04c'],
    [1, '#7a5518'],
  ]);
  g.fillRect(-11.5, -12.5, 23, 3.5);
  // brow
  g.fillStyle = 'rgba(20,12,6,0.8)';
  g.beginPath();
  g.moveTo(-9, -5);
  g.lineTo(-2, -3);
  g.lineTo(-9, -1);
  g.moveTo(9, -5);
  g.lineTo(2, -3);
  g.lineTo(9, -1);
  g.fill();
  eye(g, -5.5, -2, 2.2, 1.4, 0.2, f ? '#ffe08a' : '#ffb347', '#d45500');
  eye(g, 5.5, -2, 2.2, 1.4, -0.2, f ? '#ffe08a' : '#ffb347', '#d45500');
  // nose & mouth
  g.fillStyle = 'rgba(20,12,6,0.7)';
  g.fillRect(-1, -1, 2, 6);
  g.fillRect(-5, 7, 10, 2);
  // cracks
  g.strokeStyle = 'rgba(15,8,2,0.7)';
  g.lineWidth = 0.6;
  g.beginPath();
  g.moveTo(7, -8);
  g.lineTo(5, -6);
  g.lineTo(6.5, -4);
  g.moveTo(-8, 5);
  g.lineTo(-6, 8);
  g.lineTo(-7, 11);
  g.stroke();
}

/** Brimstone (Gen 19:24): a cracked, molten orb that bursts into a ring of fire when struck. */
function drawBrimstone(g: Ctx, f: number): void {
  glow(g, 22, f ? 'rgba(255,90,30,0.6)' : 'rgba(255,70,20,0.45)', 0.9);
  // flames licking upward
  for (const [x, h, w] of [
    [-6, f ? 9 : 7, 3.2],
    [0, f ? 8 : 11, 3.8],
    [6, f ? 8 : 6, 3],
  ] as const) {
    g.beginPath();
    g.moveTo(x - w, -6);
    g.quadraticCurveTo(x - w * 0.6, -6 - h * 0.6, x, -6 - h);
    g.quadraticCurveTo(x + w * 0.6, -6 - h * 0.6, x + w, -6);
    g.closePath();
    g.fillStyle = linear(g, 0, -6 - h, 0, -6, [
      [0, 'rgba(255,230,120,0.9)'],
      [0.5, 'rgba(255,130,30,0.9)'],
      [1, 'rgba(200,40,10,0.5)'],
    ]);
    g.fill();
  }
  // the rock
  g.beginPath();
  g.arc(0, 1, 11.5, 0, TAU);
  g.fillStyle = radial(g, -3, -3, 15, [
    [0, '#4a2018'],
    [0.6, '#24100c'],
    [1, '#120605'],
  ]);
  g.fill();
  // glowing cracks
  g.save();
  g.shadowColor = '#ff7a1a';
  g.shadowBlur = 4;
  g.strokeStyle = f ? '#ffd27a' : '#ff8a2a';
  g.lineWidth = 1.2;
  g.beginPath();
  g.moveTo(-9, -3);
  g.lineTo(-4, -1);
  g.lineTo(-6, 4);
  g.lineTo(-2, 8);
  g.moveTo(-4, -1);
  g.lineTo(1, -5);
  g.lineTo(5, -2);
  g.lineTo(9, 1);
  g.moveTo(5, -2);
  g.lineTo(4, 4);
  g.lineTo(7, 8);
  g.stroke();
  g.restore();
  eye(g, -4, 2, 1.9, 1.2, 0.3, '#ffe066', '#ff5a00');
  eye(g, 4, 2, 1.9, 1.2, -0.3, '#ffe066', '#ff5a00');
}

function drawCalf(g: Ctx, f: number): void {
  glow(g, 34, 'rgba(255,200,80,0.6)', 0.9);
  const gold = linear(g, 0, -12, 0, 12, [
    [0, '#fff4c2'],
    [0.35, '#f3c851'],
    [0.75, '#c58e22'],
    [1, '#8f5f12'],
  ]);
  // legs
  g.fillStyle = '#b07a1a';
  const lp = f ? 2 : -2;
  for (const [x, o] of [
    [-11, lp],
    [-6, -lp],
    [7, lp],
    [12, -lp],
  ] as const) {
    g.beginPath();
    g.moveTo(x - 1.8, 3);
    g.lineTo(x + o - 1.5, 12);
    g.lineTo(x + o + 1.5, 12);
    g.lineTo(x + 1.8, 3);
    g.fill();
  }
  // tail
  g.strokeStyle = '#c58e22';
  g.lineWidth = 1.4;
  g.beginPath();
  g.moveTo(-16, -3);
  g.quadraticCurveTo(-21, 0, -20, 6);
  g.stroke();
  // body
  g.beginPath();
  g.ellipse(-1, -1, 16, 8.5, 0, 0, TAU);
  g.fillStyle = gold;
  g.fill();
  g.strokeStyle = '#7a4f0e';
  g.lineWidth = 0.9;
  g.stroke();
  // head
  g.beginPath();
  g.ellipse(17, -7, 6.5, 5.5, 0.3, 0, TAU);
  g.fillStyle = gold;
  g.fill();
  g.stroke();
  // snout
  g.beginPath();
  g.ellipse(21.5, -5, 3, 2.6, 0.2, 0, TAU);
  g.fillStyle = '#e3b24a';
  g.fill();
  // horns
  g.strokeStyle = '#fff1b0';
  g.lineWidth = 1.6;
  g.beginPath();
  g.moveTo(15, -11);
  g.quadraticCurveTo(13, -17, 17, -18);
  g.moveTo(19, -11);
  g.quadraticCurveTo(20, -16, 24, -16);
  g.stroke();
  // eye
  g.fillStyle = '#5a1a00';
  g.beginPath();
  g.arc(18.5, -8, 1.1, 0, TAU);
  g.fill();
  // shine
  g.fillStyle = 'rgba(255,255,255,0.6)';
  g.beginPath();
  g.ellipse(-4, -5.5, 8, 2, -0.1, 0, TAU);
  g.fill();
}

// ---------------------------------------------------------------------------
// Bosses
// ---------------------------------------------------------------------------

function drawGoliath(g: Ctx, enraged: boolean): void {
  glow(g, 80, enraged ? 'rgba(255,60,40,0.45)' : 'rgba(255,150,60,0.32)', 1, 0, 0);
  const bronze = linear(g, -60, 0, 60, 0, [
    [0, '#5a3a12'],
    [0.3, '#b98232'],
    [0.5, '#f0c36a'],
    [0.7, '#b98232'],
    [1, '#5a3a12'],
  ]);
  // cape / shoulders mass
  g.beginPath();
  g.moveTo(-58, 30);
  g.bezierCurveTo(-60, 0, -40, -10, -22, -12);
  g.lineTo(22, -12);
  g.bezierCurveTo(40, -10, 60, 0, 58, 30);
  g.bezierCurveTo(40, 46, -40, 46, -58, 30);
  g.closePath();
  g.fillStyle = linear(g, 0, -12, 0, 46, [
    [0, '#3a1d2a'],
    [1, '#160a12'],
  ]);
  g.fill();
  // scale armour (chest)
  g.save();
  g.beginPath();
  g.moveTo(-30, -6);
  g.lineTo(30, -6);
  g.lineTo(26, 40);
  g.lineTo(-26, 40);
  g.closePath();
  g.clip();
  g.fillStyle = '#4a2f10';
  g.fillRect(-32, -8, 64, 50);
  for (let row = 0; row < 9; row++) {
    for (let col = -5; col <= 5; col++) {
      const x = col * 6 + (row % 2 ? 3 : 0);
      const y = -6 + row * 5.2;
      g.beginPath();
      g.arc(x, y, 3.6, 0, Math.PI);
      g.fillStyle = row % 2 ? '#a56f28' : '#c58b3a';
      g.fill();
      g.strokeStyle = 'rgba(40,20,4,0.7)';
      g.lineWidth = 0.6;
      g.stroke();
    }
  }
  g.restore();
  // pauldrons
  for (const s of [-1, 1]) {
    g.beginPath();
    g.ellipse(s * 40, 4, 19, 13, s * 0.25, 0, TAU);
    g.fillStyle = bronze;
    g.fill();
    g.strokeStyle = '#3a2408';
    g.lineWidth = 1.2;
    g.stroke();
    for (let i = 0; i < 3; i++) {
      g.beginPath();
      g.arc(s * 40, 4 + i * 3, 15 - i * 3, Math.PI * 1.1, Math.PI * 1.9);
      g.strokeStyle = 'rgba(255,230,170,0.35)';
      g.lineWidth = 0.8;
      g.stroke();
    }
  }
  // helmet
  g.beginPath();
  g.moveTo(-20, -8);
  g.bezierCurveTo(-24, -40, 24, -40, 20, -8);
  g.lineTo(16, 10);
  g.lineTo(-16, 10);
  g.closePath();
  g.fillStyle = bronze;
  g.fill();
  g.strokeStyle = '#3a2408';
  g.lineWidth = 1.4;
  g.stroke();
  // crest plume
  g.beginPath();
  g.moveTo(-3, -36);
  g.bezierCurveTo(-6, -52, 10, -56, 26, -46);
  g.bezierCurveTo(14, -48, 6, -42, 3, -36);
  g.closePath();
  g.fillStyle = linear(g, 0, -56, 0, -36, [
    [0, enraged ? '#ff4a3a' : '#c4283a'],
    [1, '#5a0d18'],
  ]);
  g.fill();
  // face slit / visor
  g.fillStyle = '#0d0604';
  g.beginPath();
  g.moveTo(-15, -14);
  g.lineTo(15, -14);
  g.lineTo(13, -6);
  g.lineTo(3, -6);
  g.lineTo(3, 8);
  g.lineTo(-3, 8);
  g.lineTo(-3, -6);
  g.lineTo(-13, -6);
  g.closePath();
  g.fill();
  const ec = enraged ? '#ff5a3a' : '#ffb347';
  eye(g, -8, -10, 3.2, 1.6, 0.1, ec, '#c21800');
  eye(g, 8, -10, 3.2, 1.6, -0.1, ec, '#c21800');
  // rivets
  g.fillStyle = '#ffe6a6';
  for (const [x, y] of [
    [-17, -2],
    [17, -2],
    [-12, -28],
    [12, -28],
  ] as const) {
    g.beginPath();
    g.arc(x, y, 1.2, 0, TAU);
    g.fill();
  }
  // round shield (left arm, his right)
  g.save();
  g.translate(-50, 26);
  g.beginPath();
  g.arc(0, 0, 21, 0, TAU);
  g.fillStyle = bronze;
  g.fill();
  g.strokeStyle = '#3a2408';
  g.lineWidth = 1.6;
  g.stroke();
  g.beginPath();
  g.arc(0, 0, 15, 0, TAU);
  g.strokeStyle = 'rgba(60,30,6,0.7)';
  g.lineWidth = 1;
  g.stroke();
  g.beginPath();
  g.arc(0, 0, 5, 0, TAU);
  g.fillStyle = '#ffe6a6';
  g.fill();
  g.restore();
  // fist (right) holding spear position
  g.beginPath();
  g.arc(50, 30, 7, 0, TAU);
  g.fillStyle = '#8a5a2a';
  g.fill();
}

function drawSpear(g: Ctx): void {
  glow(g, 14, 'rgba(255,120,50,0.45)', 0.8, 0, 22);
  g.fillStyle = linear(g, -2, 0, 2, 0, [
    [0, '#4a2c10'],
    [0.5, '#8a5a2a'],
    [1, '#4a2c10'],
  ]);
  g.fillRect(-1.6, -30, 3.2, 50);
  // head (pointing down)
  g.beginPath();
  g.moveTo(-5, 18);
  g.lineTo(0, 34);
  g.lineTo(5, 18);
  g.lineTo(0, 15);
  g.closePath();
  g.fillStyle = linear(g, -5, 0, 5, 0, [
    [0, '#8f9bb0'],
    [0.5, '#f4f7ff'],
    [1, '#8f9bb0'],
  ]);
  g.fill();
  g.strokeStyle = '#3a3f4a';
  g.lineWidth = 0.6;
  g.stroke();
  g.fillStyle = '#c58b3a';
  g.fillRect(-2.5, 13, 5, 3);
}

function drawDragonHead(g: Ctx, open: number): void {
  glow(g, 44, 'rgba(220,40,60,0.45)', 1);
  const scale = linear(g, -20, 0, 20, 0, [
    [0, '#3a0a18'],
    [0.5, '#8e1c33'],
    [1, '#3a0a18'],
  ]);
  // horns
  g.fillStyle = '#d9c7a0';
  for (const s of [-1, 1]) {
    g.beginPath();
    g.moveTo(s * 9, -14);
    g.quadraticCurveTo(s * 22, -22, s * 24, -34);
    g.quadraticCurveTo(s * 16, -22, s * 4, -18);
    g.closePath();
    g.fill();
  }
  // lower jaw
  g.beginPath();
  g.moveTo(-10, 6);
  g.lineTo(10, 6);
  g.lineTo(7, 20 + open * 6);
  g.lineTo(-7, 20 + open * 6);
  g.closePath();
  g.fillStyle = '#4a0c1c';
  g.fill();
  if (open > 0) {
    g.fillStyle = radial(g, 0, 14, 10, [
      [0, '#fff1a8'],
      [0.4, '#ff8a2a'],
      [1, 'rgba(255,40,0,0)'],
    ]);
    g.beginPath();
    g.ellipse(0, 14 + open * 2, 7, 4 + open * 3, 0, 0, TAU);
    g.fill();
  }
  // skull
  g.beginPath();
  g.moveTo(-15, -12);
  g.bezierCurveTo(-18, -24, 18, -24, 15, -12);
  g.bezierCurveTo(16, 0, 11, 8, 8, 16);
  g.lineTo(-8, 16);
  g.bezierCurveTo(-11, 8, -16, 0, -15, -12);
  g.closePath();
  g.fillStyle = scale;
  g.fill();
  g.strokeStyle = 'rgba(255,120,120,0.35)';
  g.lineWidth = 1;
  g.stroke();
  // snout ridges
  g.strokeStyle = 'rgba(0,0,0,0.4)';
  g.lineWidth = 0.8;
  for (let i = 0; i < 3; i++) {
    g.beginPath();
    g.moveTo(-6 + i, 2 + i * 4);
    g.quadraticCurveTo(0, 4 + i * 4, 6 - i, 2 + i * 4);
    g.stroke();
  }
  // nostrils
  g.fillStyle = '#1a0308';
  g.beginPath();
  g.ellipse(-3, 13, 1.3, 2, 0.3, 0, TAU);
  g.ellipse(3, 13, 1.3, 2, -0.3, 0, TAU);
  g.fill();
  // teeth
  g.fillStyle = '#f2e8d0';
  for (const x of [-7, -3.5, 3.5, 7]) {
    g.beginPath();
    g.moveTo(x - 1, 16);
    g.lineTo(x, 19 + open * 2);
    g.lineTo(x + 1, 16);
    g.fill();
  }
  eye(g, -7, -6, 3.4, 1.8, 0.45, '#ffe066', '#ff7a00');
  eye(g, 7, -6, 3.4, 1.8, -0.45, '#ffe066', '#ff7a00');
}

function drawDragonSegment(g: Ctx, r: number): void {
  glow(g, r * 1.8, 'rgba(180,30,60,0.35)', 0.9);
  // spikes
  g.fillStyle = '#d9c7a0';
  for (const s of [-1, 1]) {
    g.beginPath();
    g.moveTo(s * r * 0.7, -r * 0.5);
    g.lineTo(s * r * 1.45, -r * 0.1);
    g.lineTo(s * r * 0.8, r * 0.25);
    g.closePath();
    g.fill();
  }
  g.beginPath();
  g.arc(0, 0, r, 0, TAU);
  g.fillStyle = radial(g, -r * 0.3, -r * 0.3, r * 1.3, [
    [0, '#a02642'],
    [0.6, '#5a0f26'],
    [1, '#2a0612'],
  ]);
  g.fill();
  g.strokeStyle = 'rgba(255,140,140,0.3)';
  g.lineWidth = 1;
  g.stroke();
  g.strokeStyle = 'rgba(0,0,0,0.35)';
  g.lineWidth = 0.8;
  for (let i = -1; i <= 1; i++) {
    g.beginPath();
    g.arc(0, i * r * 0.45, r * 0.75, 0.2 * Math.PI, 0.8 * Math.PI);
    g.stroke();
  }
}

// ---------------------------------------------------------------------------
// Projectiles
// ---------------------------------------------------------------------------

function drawBolt(g: Ctx): void {
  glow(g, 12, 'rgba(255,220,130,0.7)', 0.9);
  g.fillStyle = linear(g, 0, -9, 0, 9, [
    [0, '#ffffff'],
    [0.5, '#fff3c4'],
    [1, 'rgba(255,200,90,0)'],
  ]);
  g.beginPath();
  g.ellipse(0, 0, 2.4, 9, 0, 0, TAU);
  g.fill();
  g.fillStyle = '#ffffff';
  g.beginPath();
  g.ellipse(0, -3, 1.2, 4.5, 0, 0, TAU);
  g.fill();
}

function drawSeed(g: Ctx): void {
  glow(g, 9, 'rgba(190,255,120,0.6)', 0.9);
  g.beginPath();
  g.ellipse(0, 0, 2.6, 3.8, 0, 0, TAU);
  g.fillStyle = radial(g, -0.8, -1, 4, [
    [0, '#fffbe0'],
    [0.6, '#e8d070'],
    [1, '#a7902e'],
  ]);
  g.fill();
}

function drawMiniDove(g: Ctx, flap: number): void {
  glow(g, 12, 'rgba(200,230,255,0.75)', 0.9);
  g.fillStyle = '#ffffff';
  const ty = -3 + flap * 4;
  for (const s of [-1, 1]) {
    g.beginPath();
    g.moveTo(s * 1, -1);
    g.quadraticCurveTo(s * 5, -4, s * 8, ty);
    g.quadraticCurveTo(s * 5, 2, s * 1, 2.5);
    g.closePath();
    g.fill();
  }
  g.beginPath();
  g.ellipse(0, 0.5, 1.9, 4.5, 0, 0, TAU);
  g.fill();
  g.beginPath();
  g.arc(0, -4, 1.9, 0, TAU);
  g.fill();
  g.fillStyle = '#f2b544';
  g.beginPath();
  g.moveTo(-0.8, -5.5);
  g.lineTo(0, -7.6);
  g.lineTo(0.8, -5.5);
  g.fill();
}

function drawDart(g: Ctx): void {
  // fiery arrow pointing down; flame trails upward
  glow(g, 12, 'rgba(255,90,30,0.6)', 0.9, 0, 2);
  g.fillStyle = linear(g, 0, -14, 0, 4, [
    [0, 'rgba(255,60,0,0)'],
    [0.4, 'rgba(255,120,20,0.8)'],
    [0.8, '#ffd36a'],
    [1, '#fff6d0'],
  ]);
  g.beginPath();
  g.moveTo(0, -15);
  g.quadraticCurveTo(4.5, -4, 2.2, 4);
  g.lineTo(-2.2, 4);
  g.quadraticCurveTo(-4.5, -4, 0, -15);
  g.fill();
  g.fillStyle = '#3b1608';
  g.fillRect(-0.7, -2, 1.4, 8);
  g.beginPath();
  g.moveTo(-2.6, 5);
  g.lineTo(0, 11);
  g.lineTo(2.6, 5);
  g.closePath();
  g.fillStyle = '#ffefc0';
  g.fill();
}

function drawFireball(g: Ctx): void {
  glow(g, 13, 'rgba(255,70,30,0.7)', 1);
  g.fillStyle = radial(g, 0, 1, 6.5, [
    [0, '#fffbe6'],
    [0.35, '#ffd060'],
    [0.75, '#ff6a1a'],
    [1, 'rgba(200,20,0,0)'],
  ]);
  g.beginPath();
  g.arc(0, 0, 6.5, 0, TAU);
  g.fill();
}

// ---------------------------------------------------------------------------
// Pickups
// ---------------------------------------------------------------------------

const PICKUP_COLOR: Record<PickupKind, string> = {
  manna: '#ffe7a8',
  shield: '#5fb4ff',
  wings: '#bff2ff',
  fire: '#ff8a3a',
  loaves: '#e2b27a',
  grace: '#ff7aa2',
  w_bolt: '#ffd36a',
  w_laser: '#6af2ff',
  w_seekers: '#e9f2ff',
  w_scatter: '#b8f06a',
  silver: '#dfe6f2',
  gold: '#ffd24a',
};

export function pickupColor(k: PickupKind): string {
  return PICKUP_COLOR[k];
}

export function drawIcon(g: Ctx, kind: string, s = 1): void {
  g.save();
  g.scale(s, s);
  switch (kind) {
    case 'manna': {
      for (const [x, y, r] of [
        [-3.5, 1.5, 3.4],
        [3.5, 2, 3],
        [0, -3, 3.2],
      ] as const) {
        g.beginPath();
        g.arc(x, y, r, 0, TAU);
        g.fillStyle = radial(g, x - 1, y - 1, r * 1.4, [
          [0, '#ffffff'],
          [0.7, '#fff0c8'],
          [1, '#e9c98a'],
        ]);
        g.fill();
        g.fillStyle = 'rgba(180,140,70,0.5)';
        g.beginPath();
        g.arc(x + 0.6, y + 0.4, 0.5, 0, TAU);
        g.arc(x - 0.9, y + 0.9, 0.4, 0, TAU);
        g.fill();
      }
      break;
    }
    case 'shield': {
      g.beginPath();
      g.moveTo(0, -7.5);
      g.lineTo(6.5, -5);
      g.quadraticCurveTo(6.5, 4, 0, 8);
      g.quadraticCurveTo(-6.5, 4, -6.5, -5);
      g.closePath();
      g.fillStyle = linear(g, 0, -8, 0, 8, [
        [0, '#9fd6ff'],
        [1, '#2a6fd0'],
      ]);
      g.fill();
      g.strokeStyle = '#e8f4ff';
      g.lineWidth = 0.9;
      g.stroke();
      g.save();
      g.translate(0, 0);
      cross(g, 8, '#ffffff', 0.26);
      g.restore();
      break;
    }
    case 'wings': {
      for (const sx of [-1, 1]) {
        g.save();
        g.scale(sx, 1);
        g.beginPath();
        g.moveTo(0.8, 2);
        g.bezierCurveTo(2, -4, 6, -7, 8.5, -6);
        g.lineTo(7, -3.5);
        g.lineTo(8, -2);
        g.lineTo(6, 0);
        g.lineTo(6.5, 1.8);
        g.lineTo(3.5, 3);
        g.closePath();
        g.fillStyle = linear(g, 0, -6, 0, 3, [
          [0, '#ffffff'],
          [1, '#a7e6ff'],
        ]);
        g.fill();
        g.restore();
      }
      break;
    }
    case 'fire': {
      g.beginPath();
      g.moveTo(0, -8);
      g.bezierCurveTo(5, -3, 6, 1, 4.5, 4.5);
      g.bezierCurveTo(3, 8, -3, 8, -4.5, 4.5);
      g.bezierCurveTo(-6, 1, -3, -1, -2, -4);
      g.bezierCurveTo(-1, -2, 0, -1, 0, -8);
      g.fillStyle = linear(g, 0, -8, 0, 8, [
        [0, '#ffd56a'],
        [0.5, '#ff7a1a'],
        [1, '#d6300a'],
      ]);
      g.fill();
      g.beginPath();
      g.moveTo(0, -1);
      g.bezierCurveTo(2.5, 1.5, 2.5, 5, 0, 6);
      g.bezierCurveTo(-2.5, 5, -2.5, 2, 0, -1);
      g.fillStyle = '#fff3b0';
      g.fill();
      break;
    }
    case 'loaves': {
      g.beginPath();
      g.ellipse(-1.5, -1.5, 6, 3.8, -0.15, 0, TAU);
      g.fillStyle = linear(g, 0, -5, 0, 2, [
        [0, '#f6c37a'],
        [1, '#a4682a'],
      ]);
      g.fill();
      g.strokeStyle = 'rgba(90,50,10,0.6)';
      g.lineWidth = 0.6;
      for (let i = -1; i <= 1; i++) {
        g.beginPath();
        g.moveTo(-1.5 + i * 2.5 - 1, -4);
        g.lineTo(-1.5 + i * 2.5 + 1, -0.5);
        g.stroke();
      }
      // fish
      g.beginPath();
      g.ellipse(2.5, 4.5, 4, 1.9, 0, 0, TAU);
      g.moveTo(6, 4.5);
      g.lineTo(8.5, 2.5);
      g.lineTo(8.5, 6.5);
      g.closePath();
      g.fillStyle = '#bcd6ee';
      g.fill();
      g.fillStyle = '#26384d';
      g.beginPath();
      g.arc(0, 4, 0.5, 0, TAU);
      g.fill();
      break;
    }
    case 'grace': {
      g.beginPath();
      g.moveTo(0, 7);
      g.bezierCurveTo(-9, 0, -6, -8, 0, -3.5);
      g.bezierCurveTo(6, -8, 9, 0, 0, 7);
      g.fillStyle = linear(g, 0, -7, 0, 7, [
        [0, '#ffb3c8'],
        [1, '#e0325f'],
      ]);
      g.fill();
      g.fillStyle = 'rgba(255,255,255,0.7)';
      g.beginPath();
      g.ellipse(-3, -2.5, 1.6, 1, -0.6, 0, TAU);
      g.fill();
      break;
    }
    case 'w_bolt':
    case 'bolt': {
      for (const x of [-3, 3]) {
        g.save();
        g.translate(x, x < 0 ? 1.5 : -1.5);
        g.fillStyle = linear(g, 0, -6, 0, 6, [
          [0, '#ffffff'],
          [1, 'rgba(255,200,80,0.3)'],
        ]);
        g.beginPath();
        g.ellipse(0, 0, 1.8, 6, 0, 0, TAU);
        g.fill();
        g.restore();
      }
      break;
    }
    case 'w_laser':
    case 'laser': {
      g.fillStyle = linear(g, -3, 0, 3, 0, [
        [0, 'rgba(106,242,255,0)'],
        [0.5, '#ffffff'],
        [1, 'rgba(106,242,255,0)'],
      ]);
      g.fillRect(-3.5, -8, 7, 16);
      g.fillStyle = '#ffffff';
      g.fillRect(-0.9, -8, 1.8, 16);
      g.strokeStyle = 'rgba(106,242,255,0.9)';
      g.lineWidth = 0.8;
      g.beginPath();
      g.moveTo(-6, -2);
      g.lineTo(-3.5, -2);
      g.moveTo(6, 2);
      g.lineTo(3.5, 2);
      g.moveTo(-6, 4);
      g.lineTo(-3.5, 4);
      g.stroke();
      break;
    }
    case 'w_seekers':
    case 'seekers': {
      g.save();
      g.scale(0.95, 0.95);
      drawMiniDove(g, 0.2);
      g.restore();
      break;
    }
    case 'w_scatter':
    case 'scatter': {
      for (const a of [-0.55, 0, 0.55]) {
        g.save();
        g.rotate(a);
        g.translate(0, -4);
        g.beginPath();
        g.ellipse(0, 0, 1.8, 2.8, 0, 0, TAU);
        g.fillStyle = '#f4e08a';
        g.fill();
        g.restore();
      }
      g.strokeStyle = '#8bc34a';
      g.lineWidth = 1.2;
      g.beginPath();
      g.moveTo(0, 7);
      g.quadraticCurveTo(-0.5, 3, 0, 1);
      g.stroke();
      g.fillStyle = '#8bc34a';
      g.beginPath();
      g.ellipse(-2, 4, 2, 1, 0.6, 0, TAU);
      g.ellipse(2, 4.5, 2, 1, -0.6, 0, TAU);
      g.fill();
      break;
    }
    case 'trumpets': {
      g.rotate(-0.6);
      g.fillStyle = linear(g, -8, 0, 8, 0, [
        [0, '#a8741a'],
        [0.5, '#ffe08a'],
        [1, '#a8741a'],
      ]);
      g.fillRect(-8, -1, 11, 2);
      g.beginPath();
      g.moveTo(3, -1.2);
      g.lineTo(8.5, -4.5);
      g.lineTo(8.5, 4.5);
      g.lineTo(3, 1.2);
      g.closePath();
      g.fill();
      g.fillRect(-9, -1.8, 1.6, 3.6);
      break;
    }
    case 'sword': {
      g.rotate(0.6);
      g.fillStyle = linear(g, -1.5, 0, 1.5, 0, [
        [0, '#9aa6bb'],
        [0.5, '#ffffff'],
        [1, '#9aa6bb'],
      ]);
      g.beginPath();
      g.moveTo(0, -9);
      g.lineTo(1.6, -6.5);
      g.lineTo(1.6, 4);
      g.lineTo(-1.6, 4);
      g.lineTo(-1.6, -6.5);
      g.closePath();
      g.fill();
      g.fillStyle = '#e3b04c';
      g.fillRect(-4.5, 4, 9, 1.8);
      g.fillStyle = '#7a4b1a';
      g.fillRect(-1, 5.8, 2, 3.5);
      g.fillStyle = '#e3b04c';
      g.beginPath();
      g.arc(0, 9.8, 1.3, 0, TAU);
      g.fill();
      break;
    }
    case 'oil': {
      g.beginPath();
      g.moveTo(-7, 3);
      g.quadraticCurveTo(-6, -1, 0, -1);
      g.quadraticCurveTo(6, -1, 8, -3);
      g.lineTo(6.5, 1);
      g.quadraticCurveTo(5, 5, 0, 5);
      g.quadraticCurveTo(-6, 5, -7, 3);
      g.fillStyle = linear(g, 0, -2, 0, 5, [
        [0, '#e8b866'],
        [1, '#8a5a1a'],
      ]);
      g.fill();
      g.fillStyle = '#8a5a1a';
      g.fillRect(-2, 5, 4, 1.6);
      // flame
      g.beginPath();
      g.moveTo(7.2, -4);
      g.quadraticCurveTo(9.5, -7, 7.6, -10);
      g.quadraticCurveTo(5.5, -7, 7.2, -4);
      g.fillStyle = '#ffcf4a';
      g.fill();
      glow(g, 5, 'rgba(255,220,120,0.8)', 0.8, 7.5, -7);
      break;
    }
    case 'sandals': {
      g.beginPath();
      g.ellipse(-1, 2, 3.6, 7, 0.15, 0, TAU);
      g.fillStyle = '#b07a3a';
      g.fill();
      g.strokeStyle = '#5a3612';
      g.lineWidth = 1.1;
      g.beginPath();
      g.moveTo(-4, -1);
      g.lineTo(2.5, -2);
      g.moveTo(-4.2, 3);
      g.lineTo(2.8, 2.4);
      g.stroke();
      // little wing
      g.beginPath();
      g.moveTo(2.5, 0);
      g.quadraticCurveTo(7, -6, 9.5, -5);
      g.lineTo(8, -2.5);
      g.lineTo(9, -1);
      g.quadraticCurveTo(6, 1.5, 2.5, 1.5);
      g.fillStyle = '#ffffff';
      g.fill();
      break;
    }
    case 'crook': {
      g.strokeStyle = linear(g, 0, -8, 0, 9, [
        [0, '#d9a55a'],
        [1, '#7a4b1a'],
      ]);
      g.lineWidth = 2;
      g.beginPath();
      g.moveTo(1, 9);
      g.lineTo(1, -3);
      g.arc(-2.5, -3, 3.5, 0, Math.PI, true);
      g.lineTo(-6, -1);
      g.stroke();
      break;
    }
    case 'armor': {
      g.beginPath();
      g.moveTo(-7, -6);
      g.quadraticCurveTo(0, -3, 7, -6);
      g.lineTo(6, 4);
      g.quadraticCurveTo(0, 9, -6, 4);
      g.closePath();
      g.fillStyle = linear(g, -7, 0, 7, 0, [
        [0, '#8a6a2a'],
        [0.5, '#f2d07a'],
        [1, '#8a6a2a'],
      ]);
      g.fill();
      g.strokeStyle = '#4a3410';
      g.lineWidth = 0.8;
      g.stroke();
      g.beginPath();
      g.moveTo(0, -4.5);
      g.lineTo(0, 6);
      g.stroke();
      cross(g, 5, 'rgba(255,255,255,0.85)', 0.3);
      break;
    }
    case 'silver':
    case 'gold': {
      const gold = kind === 'gold';
      const r = gold ? 7.5 : 6.2;
      g.beginPath();
      g.arc(0, 0, r, 0, TAU);
      g.fillStyle = radial(g, -r * 0.35, -r * 0.35, r * 1.4, gold
        ? [
            [0, '#fffbe0'],
            [0.45, '#ffd24a'],
            [1, '#a8741a'],
          ]
        : [
            [0, '#ffffff'],
            [0.5, '#d4dbe8'],
            [1, '#7c8799'],
          ]);
      g.fill();
      g.strokeStyle = gold ? '#8f5f12' : '#5d6778';
      g.lineWidth = 0.9;
      g.stroke();
      g.beginPath();
      g.arc(0, 0, r - 1.8, 0, TAU);
      g.strokeStyle = gold ? 'rgba(143,95,18,0.55)' : 'rgba(93,103,120,0.55)';
      g.lineWidth = 0.6;
      g.stroke();
      // ichthys
      g.strokeStyle = gold ? '#8f5f12' : '#4d5768';
      g.lineWidth = 0.9;
      const fs = r * 0.55;
      g.beginPath();
      g.moveTo(-fs, -fs * 0.5);
      g.quadraticCurveTo(0, -fs * 1.05, fs, fs * 0.45);
      g.moveTo(-fs, fs * 0.5);
      g.quadraticCurveTo(0, fs * 1.05, fs, -fs * 0.45);
      g.stroke();
      break;
    }
    case 'lamp': {
      // small lamp for the Light meter
      g.beginPath();
      g.moveTo(-6, 2);
      g.quadraticCurveTo(-5, -1, 0, -1);
      g.quadraticCurveTo(5, -1, 7, -2.5);
      g.lineTo(5.5, 1);
      g.quadraticCurveTo(4.5, 4, 0, 4);
      g.quadraticCurveTo(-5, 4, -6, 2);
      g.fillStyle = '#e3b04c';
      g.fill();
      g.beginPath();
      g.moveTo(6.2, -3);
      g.quadraticCurveTo(8.4, -5.5, 6.6, -8.5);
      g.quadraticCurveTo(4.6, -5.5, 6.2, -3);
      g.fillStyle = '#fff1b0';
      g.fill();
      break;
    }
    case 'dove': {
      drawMiniDove(g, 0.3);
      break;
    }
    case 'scroll': {
      drawScrollShape(g);
      break;
    }
    // ---- specials
    case 'allin': {
      // All or Nothing: the widow's two mites, all that she had
      glow(g, 11, 'rgba(255,140,70,0.55)', 0.9, 0, 0);
      for (const [cx, cy] of [
        [-3.2, 2.6],
        [3.2, -2.6],
      ] as const) {
        const r = 5.6;
        g.beginPath();
        g.arc(cx, cy, r, 0, TAU);
        g.fillStyle = radial(g, cx - r * 0.35, cy - r * 0.35, r * 1.4, [
          [0, '#ffe8c4'],
          [0.45, '#e2894a'],
          [1, '#7a3a14'],
        ]);
        g.fill();
        g.strokeStyle = '#6a3010';
        g.lineWidth = 0.8;
        g.stroke();
        g.beginPath();
        g.arc(cx, cy, r - 1.7, 0, TAU);
        g.strokeStyle = 'rgba(106,48,16,0.55)';
        g.lineWidth = 0.6;
        g.stroke();
      }
      break;
    }
    case 'steward': {
      // Faithful Steward: a money bag, tied, with a gold coin in front
      g.fillStyle = linear(g, -7, 0, 7, 0, [
        [0, '#7a5326'],
        [0.5, '#c99654'],
        [1, '#6a4520'],
      ]);
      g.beginPath();
      g.moveTo(-2.6, -4.6);
      g.quadraticCurveTo(-8.2, 0.5, -6.6, 6.4);
      g.quadraticCurveTo(-5.6, 9, 0, 9);
      g.quadraticCurveTo(5.6, 9, 6.6, 6.4);
      g.quadraticCurveTo(8.2, 0.5, 2.6, -4.6);
      g.closePath();
      g.fill();
      // the neck and its tie
      g.beginPath();
      g.moveTo(-2.6, -4.6);
      g.lineTo(-4, -8.4);
      g.lineTo(4, -8.4);
      g.lineTo(2.6, -4.6);
      g.fill();
      g.strokeStyle = '#ffd24a';
      g.lineWidth = 1.2;
      g.beginPath();
      g.moveTo(-3, -5);
      g.lineTo(3, -5);
      g.stroke();
      // a coin
      g.beginPath();
      g.arc(2.6, 4.4, 3.6, 0, TAU);
      g.fillStyle = radial(g, 1.4, 3.2, 5, [
        [0, '#fffbe0'],
        [0.45, '#ffd24a'],
        [1, '#a8741a'],
      ]);
      g.fill();
      g.strokeStyle = '#8f5f12';
      g.lineWidth = 0.7;
      g.stroke();
      glow(g, 5, 'rgba(255,225,130,0.7)', 0.8, 2.6, 4.4);
      break;
    }
    case 'bank': {
      // the bank: a treasury front, pediment over three columns
      glow(g, 11, 'rgba(255,215,130,0.4)', 0.9, 0, 0);
      const stone = linear(g, -8, 0, 8, 0, [
        [0, '#b59a62'],
        [0.5, '#fff1c8'],
        [1, '#a08650'],
      ]);
      g.fillStyle = stone;
      g.beginPath();
      g.moveTo(-9, -3.4);
      g.lineTo(0, -8.8);
      g.lineTo(9, -3.4);
      g.closePath();
      g.fill();
      g.fillRect(-8.4, -3, 16.8, 1.8);
      for (const cx of [-5.8, 0, 5.8]) g.fillRect(cx - 1.3, -0.8, 2.6, 7.2);
      g.fillRect(-9, 6.6, 18, 2.2);
      g.fillStyle = '#ffd24a';
      g.beginPath();
      g.arc(0, -5.2, 1.3, 0, TAU);
      g.fill();
      break;
    }
    case 'jar': {
      // Widow's Oil: a clay jar brimming with golden oil
      glow(g, 11, 'rgba(255,205,110,0.5)', 0.9, 0, -1);
      g.fillStyle = linear(g, -6, 0, 6, 0, [
        [0, '#8a4f2a'],
        [0.45, '#e09a5e'],
        [1, '#6e3b1e'],
      ]);
      g.beginPath();
      g.moveTo(-2.5, -4.4);
      g.quadraticCurveTo(-2.3, -2.5, -4.5, -0.9);
      g.quadraticCurveTo(-6.9, 1.6, -5.1, 6.2);
      g.quadraticCurveTo(-3.5, 8.8, 0, 8.8);
      g.quadraticCurveTo(3.5, 8.8, 5.1, 6.2);
      g.quadraticCurveTo(6.9, 1.6, 4.5, -0.9);
      g.quadraticCurveTo(2.3, -2.5, 2.5, -4.4);
      g.closePath();
      g.fill();
      g.fillStyle = '#c27a45';
      g.fillRect(-3.5, -5.8, 7, 1.7);
      g.strokeStyle = 'rgba(60,30,12,0.45)';
      g.lineWidth = 0.7;
      g.beginPath();
      g.moveTo(-5.6, 2.4);
      g.quadraticCurveTo(0, 3.8, 5.6, 2.4);
      g.stroke();
      // oil brimming at the mouth, and a falling drop
      g.fillStyle = '#ffd25a';
      g.beginPath();
      g.ellipse(0, -5.9, 3.2, 1, 0, 0, Math.PI * 2);
      g.fill();
      g.beginPath();
      g.moveTo(0, -10.6);
      g.quadraticCurveTo(2, -7.9, 0, -7.2);
      g.quadraticCurveTo(-2, -7.9, 0, -10.6);
      g.fill();
      glow(g, 4, 'rgba(255,225,130,0.9)', 0.9, 0, -7.4);
      break;
    }
    case 'tower': {
      // Strong Tower: a stone tower with a lit window
      glow(g, 11, 'rgba(255,215,130,0.55)', 0.9, 0, -1);
      g.fillStyle = linear(g, -5, 0, 5, 0, [
        [0, '#8d8478'],
        [0.5, '#efe7d8'],
        [1, '#7a7166'],
      ]);
      g.beginPath();
      g.moveTo(-5.2, 9);
      g.lineTo(-4.2, -4.5);
      g.lineTo(4.2, -4.5);
      g.lineTo(5.2, 9);
      g.closePath();
      g.fill();
      for (const mx of [-5.6, -1.5, 2.6]) g.fillRect(mx, -8.6, 3, 4.6);
      g.strokeStyle = 'rgba(80,70,60,0.45)';
      g.lineWidth = 0.6;
      g.beginPath();
      g.moveTo(-4.6, 1.5);
      g.lineTo(4.6, 1.5);
      g.moveTo(-4.9, 5.2);
      g.lineTo(4.9, 5.2);
      g.stroke();
      g.fillStyle = '#3a2f24';
      g.beginPath();
      g.moveTo(-1.7, 9);
      g.lineTo(-1.7, 6.6);
      g.arc(0, 6.6, 1.7, Math.PI, 0);
      g.lineTo(1.7, 9);
      g.fill();
      g.fillStyle = '#ffd56a';
      g.fillRect(-0.9, -2.6, 1.8, 3);
      glow(g, 4, 'rgba(255,220,120,0.9)', 0.9, 0, -1.1);
      break;
    }
    case 'skyfire': {
      // Fire from Heaven: flames falling from a cloud
      for (const [fx, fy, k] of [
        [-4.5, 2.5, 0.55],
        [4.6, 1.5, 0.5],
        [0, 3.5, 0.8],
      ] as const) {
        g.save();
        g.translate(fx, fy);
        g.scale(k, k);
        g.beginPath();
        g.moveTo(0, 8);
        g.bezierCurveTo(5, 4, 4.5, -1, 0, -7);
        g.bezierCurveTo(-4.5, -1, -5, 4, 0, 8);
        g.fillStyle = linear(g, 0, -7, 0, 8, [
          [0, '#d6300a'],
          [0.5, '#ff7a1a'],
          [1, '#ffe08a'],
        ]);
        g.fill();
        g.restore();
      }
      glow(g, 6, 'rgba(255,150,60,0.8)', 0.8, 0, 6);
      g.fillStyle = linear(g, 0, -10, 0, -3, [
        [0, '#ffffff'],
        [1, '#b9c2d8'],
      ]);
      g.beginPath();
      g.arc(-4, -5, 3.3, 0, TAU);
      g.arc(0.5, -6.8, 4, 0, TAU);
      g.arc(4.8, -5, 3, 0, TAU);
      g.rect(-4, -5, 8.8, 3);
      g.fill();
      break;
    }
    case 'samson': {
      // Samson's Strength: a chain snapping apart
      g.lineWidth = 2;
      g.strokeStyle = linear(g, -8, 0, 8, 0, [
        [0, '#8f97a8'],
        [0.5, '#f4f6fb'],
        [1, '#8f97a8'],
      ]);
      g.beginPath();
      g.ellipse(-4.8, 3.2, 3.8, 2.3, -0.65, 0.35, TAU - 0.35);
      g.stroke();
      g.beginPath();
      g.ellipse(4.8, -3.2, 3.8, 2.3, -0.65, Math.PI + 0.35, Math.PI + TAU - 0.35);
      g.stroke();
      glow(g, 6, 'rgba(255,170,70,0.9)', 0.9);
      g.strokeStyle = '#ffd56a';
      g.lineWidth = 1.1;
      g.lineCap = 'round';
      g.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * TAU + 0.3;
        g.moveTo(Math.cos(a) * 1.4, Math.sin(a) * 1.4);
        g.lineTo(Math.cos(a) * 3.6, Math.sin(a) * 3.6);
      }
      g.stroke();
      break;
    }
    case 'mirror': {
      // Two by Two: two Doves, mirrored
      for (const sx of [-1, 1]) {
        g.save();
        g.translate(sx * 4.8, 0.5);
        g.scale(sx * 0.66, 0.66);
        drawMiniDove(g, 0.3);
        g.restore();
      }
      g.strokeStyle = 'rgba(150,240,255,0.8)';
      g.lineWidth = 0.8;
      g.setLineDash([1.6, 1.4]);
      g.beginPath();
      g.moveTo(0, -8.5);
      g.lineTo(0, 8.5);
      g.stroke();
      g.setLineDash([]);
      break;
    }
  }
  g.restore();
}

/** Scroll of Wisdom: parchment between two golden rollers, sealed in red. */
function drawScrollShape(g: Ctx): void {
  g.fillStyle = linear(g, 0, -7, 0, 7, [
    [0, '#fff7de'],
    [1, '#e6c98e'],
  ]);
  g.fillRect(-10, -6.5, 20, 13);
  g.strokeStyle = 'rgba(120,80,30,0.45)';
  g.lineWidth = 0.8;
  for (let i = 0; i < 3; i++) {
    g.beginPath();
    g.moveTo(-7, -3.2 + i * 3.2);
    g.lineTo(i === 2 ? 2 : 7, -3.2 + i * 3.2);
    g.stroke();
  }
  for (const s of [-1, 1]) {
    const x = s * 11;
    g.fillStyle = linear(g, x - 2.6, 0, x + 2.6, 0, [
      [0, '#b8914c'],
      [0.5, '#fff0c8'],
      [1, '#9a7434'],
    ]);
    g.beginPath();
    g.ellipse(x, 0, 2.6, 8.5, 0, 0, TAU);
    g.fill();
    g.fillStyle = '#e8b84a';
    g.beginPath();
    g.arc(x, -9.2, 1.7, 0, TAU);
    g.arc(x, 9.2, 1.7, 0, TAU);
    g.fill();
  }
  g.fillStyle = '#c0392b';
  g.beginPath();
  g.arc(0, 4.2, 2.3, 0, TAU);
  g.fill();
  g.fillStyle = 'rgba(255,200,190,0.7)';
  g.beginPath();
  g.arc(-0.6, 3.6, 0.7, 0, TAU);
  g.fill();
}

function drawPickup(g: Ctx, kind: PickupKind): void {
  const col = PICKUP_COLOR[kind];
  if (kind === 'silver' || kind === 'gold') {
    glow(g, kind === 'gold' ? 15 : 12, kind === 'gold' ? 'rgba(255,210,80,0.7)' : 'rgba(220,230,255,0.55)', 0.9);
    drawIcon(g, kind);
    return;
  }
  const isWeapon = kind.startsWith('w_');
  glow(g, 22, col, 0.55);
  g.beginPath();
  if (isWeapon) {
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU + Math.PI / 6;
      g.lineTo(Math.cos(a) * 12.5, Math.sin(a) * 12.5);
    }
    g.closePath();
  } else {
    g.arc(0, 0, 12, 0, TAU);
  }
  g.fillStyle = radial(g, -3, -4, 16, [
    [0, 'rgba(70,80,130,0.95)'],
    [1, 'rgba(12,14,34,0.95)'],
  ]);
  g.fill();
  g.strokeStyle = col;
  g.lineWidth = 1.6;
  g.stroke();
  g.strokeStyle = 'rgba(255,255,255,0.35)';
  g.lineWidth = 0.7;
  g.beginPath();
  g.arc(0, 0, 9.6, Math.PI * 1.1, Math.PI * 1.6);
  g.stroke();
  drawIcon(g, kind, 1);
}

// ---------------------------------------------------------------------------
// Glows & particles
// ---------------------------------------------------------------------------

export const GLOW_COLORS = {
  white: 'rgba(255,255,255,1)',
  gold: 'rgba(255,205,100,1)',
  blue: 'rgba(110,180,255,1)',
  orange: 'rgba(255,120,40,1)',
  red: 'rgba(255,60,80,1)',
  purple: 'rgba(160,90,255,1)',
  green: 'rgba(150,255,110,1)',
  cyan: 'rgba(110,240,255,1)',
  pink: 'rgba(255,130,180,1)',
} as const;
export type GlowColor = keyof typeof GLOW_COLORS | 'smoke' | 'dust';

function drawGlowDot(g: Ctx, color: string): void {
  g.fillStyle = radial(g, 0, 0, 8, [
    [0, 'rgba(255,255,255,1)'],
    [0.18, color],
    [0.5, color.replace(',1)', ',0.35)')],
    [1, color.replace(',1)', ',0)')],
  ]);
  g.beginPath();
  g.arc(0, 0, 8, 0, TAU);
  g.fill();
}

function drawSmoke(g: Ctx): void {
  g.fillStyle = radial(g, 0, 0, 8, [
    [0, 'rgba(40,16,70,0.85)'],
    [0.6, 'rgba(25,8,45,0.4)'],
    [1, 'rgba(10,0,20,0)'],
  ]);
  g.beginPath();
  g.arc(0, 0, 8, 0, TAU);
  g.fill();
}

function drawDust(g: Ctx): void {
  g.fillStyle = radial(g, 0, 0, 8, [
    [0, 'rgba(226,200,160,0.95)'],
    [0.55, 'rgba(170,140,105,0.5)'],
    [1, 'rgba(120,95,70,0)'],
  ]);
  g.beginPath();
  g.arc(0, 0, 8, 0, TAU);
  g.fill();
}

function drawFlare(g: Ctx): void {
  // four-point star (cross-shaped light)
  g.globalCompositeOperation = 'lighter';
  const ray = (w: number, l: number, rot: number, a: number): void => {
    g.save();
    g.rotate(rot);
    g.fillStyle = linear(g, 0, -l, 0, l, [
      [0, 'rgba(255,240,200,0)'],
      [0.5, `rgba(255,250,235,${a})`],
      [1, 'rgba(255,240,200,0)'],
    ]);
    g.beginPath();
    g.moveTo(0, -l);
    g.lineTo(w, 0);
    g.lineTo(0, l);
    g.lineTo(-w, 0);
    g.closePath();
    g.fill();
    g.restore();
  };
  ray(1.6, 30, 0, 1);
  ray(1.6, 22, Math.PI / 2, 0.9);
  ray(0.9, 12, Math.PI / 4, 0.5);
  ray(0.9, 12, -Math.PI / 4, 0.5);
  glow(g, 9, 'rgba(255,250,230,1)', 1);
}

// ---------------------------------------------------------------------------
// Sprite bank
// ---------------------------------------------------------------------------

export interface SpriteBank {
  dove: Sprite[];
  doveGold: Sprite[];
  shade: Sprite[];
  locust: Sprite[];
  serpent: Sprite[];
  idol: Sprite[];
  brimstone: Sprite[];
  calf: Sprite[];
  goliath: Sprite;
  goliathRage: Sprite;
  spear: Sprite;
  dragonHead: Sprite[];
  dragonSeg: Sprite[];
  bolt: Sprite;
  seed: Sprite;
  miniDove: Sprite[];
  dart: Sprite;
  fireball: Sprite;
  pickups: Record<PickupKind, Sprite>;
  glow: Record<GlowColor, Sprite>;
  flare: Sprite;
  icons: Record<string, Sprite>;
  scroll: Sprite;
}

export let S: SpriteBank;

export const DRAGON_SEG_RADII = [14, 13.5, 13, 12.5, 12, 11.2, 10.4, 9.6, 8.8, 8, 7.2, 6.4];

export function buildSprites(k: number): void {
  K = k;
  const pickups = {} as Record<PickupKind, Sprite>;
  for (const kind of Object.keys(PICKUP_COLOR) as PickupKind[]) {
    pickups[kind] = makeSprite(30, 30, (g) => drawPickup(g, kind), 10);
  }
  const glowS = {} as Record<GlowColor, Sprite>;
  for (const name of Object.keys(GLOW_COLORS) as (keyof typeof GLOW_COLORS)[]) {
    glowS[name] = makeSprite(16, 16, (g) => drawGlowDot(g, GLOW_COLORS[name]), 0, Math.min(k, 3));
  }
  glowS.smoke = makeSprite(16, 16, drawSmoke, 0, Math.min(k, 3));
  glowS.dust = makeSprite(16, 16, drawDust, 0, Math.min(k, 3));
  const icons: Record<string, Sprite> = {};
  for (const name of ['lamp', 'shield', 'dove', 'wings', 'fire', 'loaves', 'manna', 'bolt', 'laser', 'seekers', 'scatter', 'gold', 'scroll', 'jar', 'tower', 'skyfire', 'samson', 'mirror', 'allin']) {
    icons[name] = makeSprite(20, 20, (g) => drawIcon(g, name), 2);
  }
  S = {
    dove: [0, 0.5, 1].map((f) => makeSprite(50, 40, (g) => drawDove(g, f), 12)),
    doveGold: [0, 0.5, 1].map((f) => makeSprite(50, 40, (g) => drawDove(g, f, 1), 12)),
    shade: [0, 1].map((f) => makeSprite(30, 32, (g) => drawShade(g, f), 10)),
    locust: [0, 1].map((f) => makeSprite(40, 34, (g) => drawLocust(g, f), 8)),
    serpent: [0, 1].map((f) => makeSprite(32, 36, (g) => drawSerpent(g, f), 10)),
    idol: [0, 1].map((f) => makeSprite(36, 44, (g) => drawIdol(g, f), 10)),
    brimstone: [0, 1].map((f) => makeSprite(32, 40, (g) => drawBrimstone(g, f), 10)),
    calf: [0, 1].map((f) => makeSprite(56, 40, (g) => drawCalf(g, f), 14)),
    goliath: makeSprite(150, 130, (g) => drawGoliath(g, false), 24),
    goliathRage: makeSprite(150, 130, (g) => drawGoliath(g, true), 24),
    spear: makeSprite(14, 70, drawSpear, 10),
    dragonHead: [0, 1].map((o) => makeSprite(56, 64, (g) => drawDragonHead(g, o), 18)),
    dragonSeg: DRAGON_SEG_RADII.map((r) => makeSprite(r * 3, r * 3, (g) => drawDragonSegment(g, r), 8)),
    bolt: makeSprite(10, 20, drawBolt, 6),
    seed: makeSprite(8, 9, drawSeed, 5),
    miniDove: [0, 1].map((f) => makeSprite(18, 16, (g) => drawMiniDove(g, f), 6)),
    dart: makeSprite(10, 28, drawDart, 6),
    fireball: makeSprite(14, 14, drawFireball, 7),
    pickups,
    glow: glowS,
    flare: makeSprite(60, 60, drawFlare, 2),
    icons,
    scroll: makeSprite(
      30,
      24,
      (g) => {
        glow(g, 24, 'rgba(255,215,130,0.75)', 0.9);
        g.scale(1.15, 1.15);
        drawScrollShape(g);
      },
      10,
    ),
  };
}

/** Render an icon into a standalone canvas for DOM use (Armory). */
export function iconCanvas(kind: string, px: number): HTMLCanvasElement {
  const k = (px / 48) * Math.min(window.devicePixelRatio || 1, 3);
  const s = makeSprite(
    48,
    48,
    (g) => {
      glow(g, 24, 'rgba(255,210,120,0.3)', 1);
      drawIcon(g, kind, 2.1);
    },
    0,
    k,
  );
  s.c.style.width = `${px}px`;
  s.c.style.height = `${px}px`;
  return s.c;
}

export function weaponIconKind(w: WeaponId): string {
  return w;
}
