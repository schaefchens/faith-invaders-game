/**
 * Procedural art for the bosses beyond Goliath and the Dragon, and their projectiles.
 * Built right after buildSprites() at the same pixel scale.
 */
import { TAU } from '../core/math';
import { eye, glow, linear, makeSprite, radial, type Sprite } from './sprites';

type Ctx = CanvasRenderingContext2D;

export interface BossSpriteBank {
  shieldBearer: Sprite;
  apollyon: Sprite[];
  chariot: Sprite[];
  wheel: Sprite;
  imageParts: Sprite[];
  stone: Sprite;
  levHead: Sprite[];
  levScale: Sprite;
  beastBody: Sprite;
  beastHead: Sprite[];
  drop: Sprite;
  shard: Sprite;
}

export let B: BossSpriteBank;

/** Statue parts top → bottom: head, breast & arms, belly & thighs, legs, feet. Heights in world units. */
export const IMAGE_PARTS = [
  { w: 38, h: 36, hw: 15 },
  { w: 108, h: 46, hw: 50 },
  { w: 64, h: 42, hw: 28 },
  { w: 52, h: 56, hw: 22 },
  { w: 66, h: 24, hw: 30 },
] as const;

const BRONZE: [number, string][] = [
  [0, '#5a3a12'],
  [0.3, '#b98232'],
  [0.5, '#f0c36a'],
  [0.7, '#b98232'],
  [1, '#5a3a12'],
];

function stroke(g: Ctx, color: string, w: number): void {
  g.strokeStyle = color;
  g.lineWidth = w;
  g.stroke();
}

// ---------------------------------------------------------------------------
// Goliath's shield bearer (1 Sam 17:7)
// ---------------------------------------------------------------------------

function drawShieldBearer(g: Ctx): void {
  glow(g, 30, 'rgba(255,170,80,0.3)');
  // feet
  g.fillStyle = '#3a2410';
  g.fillRect(-9, 16, 6, 7);
  g.fillRect(3, 16, 6, 7);
  // helmet peeking over the shield
  g.beginPath();
  g.ellipse(0, -18, 8, 7, 0, Math.PI, 0);
  g.lineTo(8, -14);
  g.lineTo(-8, -14);
  g.closePath();
  g.fillStyle = linear(g, -8, 0, 8, 0, BRONZE);
  g.fill();
  stroke(g, '#3a2408', 0.8);
  g.beginPath();
  g.moveTo(-1, -25);
  g.quadraticCurveTo(6, -32, 12, -27);
  g.quadraticCurveTo(5, -27, 1, -24);
  g.fillStyle = '#b0283a';
  g.fill();
  // the great round shield
  g.beginPath();
  g.arc(0, 2, 18, 0, TAU);
  g.fillStyle = radial(g, -6, -4, 24, [
    [0, '#ffe3a0'],
    [0.35, '#c89038'],
    [0.8, '#7a4c14'],
    [1, '#3e2408'],
  ]);
  g.fill();
  stroke(g, '#2e1a06', 1.4);
  for (const r of [14, 9]) {
    g.beginPath();
    g.arc(0, 2, r, 0, TAU);
    stroke(g, 'rgba(60,30,6,0.65)', 0.9);
  }
  g.beginPath();
  g.arc(0, 2, 4, 0, TAU);
  g.fillStyle = radial(g, -1, 1, 5, [
    [0, '#fff4c8'],
    [1, '#a86e22'],
  ]);
  g.fill();
  g.fillStyle = '#ffe6a6';
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * TAU;
    g.beginPath();
    g.arc(Math.cos(a) * 16, 2 + Math.sin(a) * 16, 0.9, 0, TAU);
    g.fill();
  }
}

// ---------------------------------------------------------------------------
// Apollyon, king of the locusts (Rev 9)
// ---------------------------------------------------------------------------

function drawApollyon(g: Ctx, f: number): void {
  glow(g, 76, 'rgba(255,140,40,0.28)', 1, 0, 4);
  // wings: two pairs of smoky amber membranes
  const up = f === 0 ? -0.35 : 0.18;
  for (const s of [-1, 1]) {
    for (const [len, rot, alpha] of [
      [62, up - 0.15, 0.55],
      [50, up + 0.45, 0.45],
    ] as const) {
      g.save();
      g.translate(s * 10, -8);
      g.scale(s, 1);
      g.rotate(-rot);
      g.beginPath();
      g.moveTo(0, 0);
      g.bezierCurveTo(len * 0.3, -18, len * 0.9, -16, len, -4);
      g.bezierCurveTo(len * 0.8, 8, len * 0.35, 10, 0, 4);
      g.closePath();
      g.globalAlpha = alpha;
      g.fillStyle = linear(g, 0, 0, len, 0, [
        [0, 'rgba(255,190,110,0.9)'],
        [1, 'rgba(120,60,30,0.4)'],
      ]);
      g.fill();
      g.globalAlpha = 1;
      stroke(g, 'rgba(255,210,150,0.55)', 0.7);
      g.strokeStyle = 'rgba(80,30,10,0.55)';
      g.lineWidth = 0.5;
      for (let i = 1; i < 4; i++) {
        g.beginPath();
        g.moveTo(0, 1);
        g.quadraticCurveTo(len * 0.5, -10 + i * 4, len * (0.6 + i * 0.1), -8 + i * 4);
        g.stroke();
      }
      g.restore();
    }
  }
  // "hair as the hair of women": dark strands streaming back from the head
  g.strokeStyle = '#2a1408';
  g.lineWidth = 1.6;
  for (let i = -3; i <= 3; i++) {
    g.beginPath();
    g.moveTo(i * 2.2, -34);
    g.bezierCurveTo(i * 5, -26, i * 7, -16, i * 8 + (i < 0 ? -3 : 3), -4);
    g.stroke();
  }
  // abdomen
  for (let i = 0; i < 4; i++) {
    g.beginPath();
    g.ellipse(0, 10 + i * 8, 13 - i * 1.8, 6, 0, 0, TAU);
    g.fillStyle = linear(g, -13, 0, 13, 0, [
      [0, '#2a2a30'],
      [0.5, '#7a7a86'],
      [1, '#2a2a30'],
    ]);
    g.fill();
    stroke(g, '#121216', 0.8);
  }
  // scorpion tail curling down and right, the sting glowing
  g.beginPath();
  g.moveTo(0, 38);
  g.bezierCurveTo(4, 52, 22, 52, 20, 40);
  g.strokeStyle = '#3a3a44';
  g.lineWidth = 6;
  g.stroke();
  g.strokeStyle = '#8a8a96';
  g.lineWidth = 1.2;
  g.stroke();
  g.beginPath();
  g.moveTo(20, 40);
  g.quadraticCurveTo(26, 34, 18, 30);
  g.quadraticCurveTo(20, 36, 16, 38);
  g.closePath();
  g.fillStyle = '#c8202a';
  g.fill();
  glow(g, 7, 'rgba(255,60,60,0.8)', 1, 19, 33);
  // six legs
  g.strokeStyle = '#1e1e24';
  g.lineWidth = 2;
  for (const s of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      g.beginPath();
      g.moveTo(s * 9, -2 + i * 6);
      g.lineTo(s * (20 + i * 3), 6 + i * 7);
      g.lineTo(s * (18 + i * 5), 16 + i * 8);
      g.stroke();
    }
  }
  // thorax: "breastplates of iron"
  g.beginPath();
  g.ellipse(0, -6, 17, 16, 0, 0, TAU);
  g.fillStyle = radial(g, -5, -12, 26, [
    [0, '#c8cad4'],
    [0.45, '#6a6c78'],
    [1, '#1c1c22'],
  ]);
  g.fill();
  stroke(g, '#101014', 1.2);
  g.strokeStyle = 'rgba(255,255,255,0.25)';
  g.lineWidth = 0.8;
  for (let i = 0; i < 3; i++) {
    g.beginPath();
    g.arc(0, -10 + i * 6, 13 - i, 0.15 * Math.PI, 0.85 * Math.PI);
    g.stroke();
  }
  // head
  g.beginPath();
  g.ellipse(0, -28, 10, 9, 0, 0, TAU);
  g.fillStyle = radial(g, -3, -31, 13, [
    [0, '#5a4a3a'],
    [1, '#1a120c'],
  ]);
  g.fill();
  // "teeth as the teeth of lions": mandibles
  g.fillStyle = '#e8dcc0';
  for (const s of [-1, 1]) {
    g.beginPath();
    g.moveTo(s * 3, -21);
    g.quadraticCurveTo(s * 8, -16, s * 2, -12);
    g.lineTo(s * 4, -18);
    g.closePath();
    g.fill();
  }
  eye(g, -4.5, -29, 2.8, 2, 0.3, '#ff6a3a', '#c21800');
  eye(g, 4.5, -29, 2.8, 2, -0.3, '#ff6a3a', '#c21800');
  // "crowns like gold"
  g.beginPath();
  g.moveTo(-9, -36);
  for (let i = 0; i <= 4; i++) {
    const x = -9 + i * 4.5;
    g.lineTo(x, i % 2 ? -40 : -46);
  }
  g.lineTo(9, -36);
  g.closePath();
  g.fillStyle = linear(g, 0, -46, 0, -36, [
    [0, '#fff2b8'],
    [1, '#c48a1c'],
  ]);
  g.fill();
  stroke(g, '#6a4208', 0.7);
  g.fillStyle = '#d02a3a';
  g.beginPath();
  g.arc(0, -38.5, 1.3, 0, TAU);
  g.fill();
}

// ---------------------------------------------------------------------------
// Pharaoh's chariot (Ex 14), facing right. The wheel is a separate sprite.
// ---------------------------------------------------------------------------

function drawHorse(g: Ctx, f: number, dx: number, shade: number): void {
  g.save();
  g.translate(dx, 0);
  const body = shade ? '#3a2214' : '#5a361e';
  const hi = shade ? '#6a4228' : '#94603a';
  // legs (galloping)
  g.strokeStyle = shade ? '#24140a' : '#3a2214';
  g.lineWidth = 3;
  const legs = f === 0 ? [[-14, 10, -22, 24], [-8, 10, -4, 25], [12, 10, 20, 22], [17, 10, 26, 18]] : [[-14, 10, -10, 25], [-8, 10, -16, 24], [12, 10, 8, 25], [17, 10, 14, 24]];
  for (const [x0, y0, x1, y1] of legs) {
    g.beginPath();
    g.moveTo(x0, y0);
    g.lineTo((x0 + x1) / 2 + 2, (y0 + y1) / 2);
    g.lineTo(x1, y1);
    g.stroke();
  }
  // body
  g.beginPath();
  g.ellipse(0, 2, 22, 11, -0.05, 0, TAU);
  g.fillStyle = linear(g, 0, -9, 0, 13, [
    [0, hi],
    [1, body],
  ]);
  g.fill();
  // neck & head
  g.beginPath();
  g.moveTo(14, -4);
  g.quadraticCurveTo(22, -20, 30, -22);
  g.lineTo(38, -14);
  g.quadraticCurveTo(36, -10, 31, -11);
  g.quadraticCurveTo(26, -6, 22, 4);
  g.closePath();
  g.fillStyle = hi;
  g.fill();
  // mane
  g.strokeStyle = '#1a0c06';
  g.lineWidth = 2.2;
  g.beginPath();
  g.moveTo(14, -4);
  g.quadraticCurveTo(20, -18, 28, -22);
  g.stroke();
  // gold harness and a red plume
  g.strokeStyle = '#f0c040';
  g.lineWidth = 1.4;
  g.beginPath();
  g.moveTo(-10, -6);
  g.quadraticCurveTo(4, -2, 20, -6);
  g.stroke();
  g.beginPath();
  g.moveTo(31, -20);
  g.lineTo(35, -12);
  g.stroke();
  g.fillStyle = '#d0283a';
  g.beginPath();
  g.ellipse(27, -27, 2.5, 5, -0.5, 0, TAU);
  g.fill();
  g.fillStyle = '#fff';
  g.beginPath();
  g.arc(33, -17, 0.9, 0, TAU);
  g.fill();
  // tail
  g.strokeStyle = '#1a0c06';
  g.lineWidth = 2.5;
  g.beginPath();
  g.moveTo(-21, 0);
  g.quadraticCurveTo(-30, f ? 0 : 4, -32, 10);
  g.stroke();
  g.restore();
}

function drawChariot(g: Ctx, f: number): void {
  glow(g, 80, 'rgba(255,170,60,0.25)', 1, 0, 0);
  // the far horse, then the near one
  drawHorse(g, 1 - f, 40, 1);
  drawHorse(g, f, 28, 0);
  // pole and reins
  g.strokeStyle = '#7a4a1a';
  g.lineWidth = 2;
  g.beginPath();
  g.moveTo(-20, 10);
  g.lineTo(14, 4);
  g.stroke();
  g.strokeStyle = 'rgba(240,200,120,0.8)';
  g.lineWidth = 0.8;
  g.beginPath();
  g.moveTo(-26, -14);
  g.quadraticCurveTo(10, -8, 56, -14);
  g.stroke();
  // charioteer: an archer drawing a bow (stylised)
  g.fillStyle = '#2a1a10';
  g.beginPath();
  g.ellipse(-30, -14, 7, 12, 0, 0, TAU);
  g.fill();
  g.beginPath();
  g.arc(-30, -29, 6, 0, TAU);
  g.fillStyle = '#7a4a2a';
  g.fill();
  // blue-and-gold war crown
  g.beginPath();
  g.moveTo(-36, -30);
  g.quadraticCurveTo(-37, -42, -28, -41);
  g.quadraticCurveTo(-22, -40, -24, -30);
  g.closePath();
  g.fillStyle = linear(g, -36, 0, -24, 0, [
    [0, '#1d3f8a'],
    [0.5, '#3a6ad0'],
    [1, '#1d3f8a'],
  ]);
  g.fill();
  g.fillStyle = '#f0c040';
  g.fillRect(-36, -32, 12, 1.6);
  // bow
  g.strokeStyle = '#c89048';
  g.lineWidth = 1.6;
  g.beginPath();
  g.arc(-18, -18, 12, -1.2, 1.2);
  g.stroke();
  g.strokeStyle = 'rgba(255,240,210,0.8)';
  g.lineWidth = 0.6;
  g.beginPath();
  g.moveTo(-18 + Math.cos(-1.2) * 12, -18 + Math.sin(-1.2) * 12);
  g.lineTo(-26, -18);
  g.lineTo(-18 + Math.cos(1.2) * 12, -18 + Math.sin(1.2) * 12);
  g.stroke();
  // chariot box: gold with Egyptian bands
  g.beginPath();
  g.moveTo(-52, -8);
  g.quadraticCurveTo(-54, 14, -40, 18);
  g.lineTo(-12, 18);
  g.quadraticCurveTo(-8, 4, -14, -8);
  g.closePath();
  g.fillStyle = linear(g, -54, 0, -8, 0, BRONZE);
  g.fill();
  stroke(g, '#4a2a08', 1.2);
  g.fillStyle = '#c0283a';
  g.fillRect(-50, -2, 38, 3);
  g.fillStyle = '#2a58b8';
  g.fillRect(-50, 4, 38, 3);
  g.fillStyle = '#fff2b8';
  for (let i = 0; i < 6; i++) {
    g.beginPath();
    g.arc(-46 + i * 6.5, 11, 1.1, 0, TAU);
    g.fill();
  }
  // axle hub (the wheel is drawn on top at runtime)
  g.fillStyle = '#3a2408';
  g.beginPath();
  g.arc(-30, 20, 3, 0, TAU);
  g.fill();
}

function drawWheel(g: Ctx): void {
  const R = 13;
  g.beginPath();
  g.arc(0, 0, R, 0, TAU);
  g.strokeStyle = '#3a2408';
  g.lineWidth = 4;
  g.stroke();
  g.strokeStyle = '#e8b048';
  g.lineWidth = 2.4;
  g.stroke();
  g.strokeStyle = '#c08a34';
  g.lineWidth = 1.6;
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU;
    g.beginPath();
    g.moveTo(0, 0);
    g.lineTo(Math.cos(a) * R, Math.sin(a) * R);
    g.stroke();
  }
  g.beginPath();
  g.arc(0, 0, 3.4, 0, TAU);
  g.fillStyle = radial(g, -1, -1, 4, [
    [0, '#fff0c0'],
    [1, '#8a5a1a'],
  ]);
  g.fill();
}

// ---------------------------------------------------------------------------
// The great image (Dan 2:31–33): gold, silver, brass, iron, iron & clay
// ---------------------------------------------------------------------------

function metal(g: Ctx, x0: number, x1: number, stops: string[]): CanvasGradient {
  return linear(g, x0, 0, x1, 0, stops.map((c, i) => [i / (stops.length - 1), c] as [number, string]));
}

const GOLD = ['#6a4208', '#d8a030', '#fff0b0', '#d8a030', '#6a4208'];
const SILVER = ['#4a4e5a', '#a8aebc', '#f4f6fa', '#a8aebc', '#4a4e5a'];
const BRASS = ['#4a2a10', '#a86a2a', '#f0b870', '#a86a2a', '#4a2a10'];
const IRON = ['#1a1c22', '#4a4e58', '#8a909c', '#4a4e58', '#1a1c22'];

function drawImageHead(g: Ctx): void {
  glow(g, 30, 'rgba(255,215,110,0.45)');
  g.beginPath();
  g.moveTo(-12, 16);
  g.lineTo(-14, -4);
  g.quadraticCurveTo(-14, -17, 0, -17);
  g.quadraticCurveTo(14, -17, 14, -4);
  g.lineTo(12, 16);
  g.closePath();
  g.fillStyle = metal(g, -14, 14, GOLD);
  g.fill();
  stroke(g, '#5a3606', 1);
  // a crown of rays
  g.fillStyle = metal(g, -14, 14, GOLD);
  for (let i = -3; i <= 3; i++) {
    g.beginPath();
    g.moveTo(i * 4 - 2, -15);
    g.lineTo(i * 4.6, -24 - (i % 2 ? 0 : 3));
    g.lineTo(i * 4 + 2, -15);
    g.fill();
  }
  // stern face
  g.fillStyle = '#5a3606';
  g.fillRect(-8, -5, 6, 1.6);
  g.fillRect(2, -5, 6, 1.6);
  g.fillRect(-1, -3, 2, 8);
  g.fillRect(-5, 9, 10, 1.4);
  eye(g, -5, -2, 1.8, 1.1, 0, '#fff4c0', '#ffb020');
  eye(g, 5, -2, 1.8, 1.1, 0, '#fff4c0', '#ffb020');
  // braided beard
  g.strokeStyle = '#8a5a10';
  g.lineWidth = 0.8;
  for (let i = -2; i <= 2; i++) {
    g.beginPath();
    g.moveTo(i * 2.5, 11);
    g.lineTo(i * 2.5, 16);
    g.stroke();
  }
}

function drawImageChest(g: Ctx): void {
  glow(g, 56, 'rgba(220,230,255,0.3)');
  // arms out to the sides
  for (const s of [-1, 1]) {
    g.beginPath();
    g.moveTo(s * 22, -18);
    g.quadraticCurveTo(s * 44, -14, s * 50, 4);
    g.lineTo(s * 52, 20);
    g.lineTo(s * 42, 20);
    g.lineTo(s * 40, 6);
    g.quadraticCurveTo(s * 34, -2, s * 22, 2);
    g.closePath();
    g.fillStyle = metal(g, s * 22, s * 52, SILVER);
    g.fill();
    stroke(g, '#2a2e38', 1);
    // fists
    g.beginPath();
    g.arc(s * 47, 22, 6, 0, TAU);
    g.fillStyle = radial(g, s * 45, 20, 8, [
      [0, '#ffffff'],
      [1, '#7a808e'],
    ]);
    g.fill();
  }
  // breast
  g.beginPath();
  g.moveTo(-24, -22);
  g.lineTo(24, -22);
  g.lineTo(20, 22);
  g.lineTo(-20, 22);
  g.closePath();
  g.fillStyle = metal(g, -24, 24, SILVER);
  g.fill();
  stroke(g, '#2a2e38', 1);
  g.strokeStyle = 'rgba(40,44,56,0.6)';
  g.lineWidth = 0.9;
  for (const s of [-1, 1]) {
    g.beginPath();
    g.arc(s * 9, -6, 9, 0.1 * Math.PI, 0.9 * Math.PI);
    g.stroke();
  }
  g.beginPath();
  g.moveTo(0, -18);
  g.lineTo(0, 18);
  g.stroke();
}

function drawImageBelly(g: Ctx): void {
  glow(g, 40, 'rgba(255,160,80,0.3)');
  g.beginPath();
  g.moveTo(-20, -20);
  g.lineTo(20, -20);
  g.quadraticCurveTo(30, 0, 26, 20);
  g.lineTo(-26, 20);
  g.quadraticCurveTo(-30, 0, -20, -20);
  g.closePath();
  g.fillStyle = metal(g, -30, 30, BRASS);
  g.fill();
  stroke(g, '#2a1606', 1);
  // girdle
  g.fillStyle = '#5a3210';
  g.fillRect(-24, -6, 48, 4);
  g.fillStyle = '#f8d090';
  for (let i = -2; i <= 2; i++) {
    g.beginPath();
    g.arc(i * 9, -4, 1.2, 0, TAU);
    g.fill();
  }
  g.strokeStyle = 'rgba(40,20,6,0.6)';
  g.lineWidth = 0.9;
  g.beginPath();
  g.moveTo(0, 2);
  g.lineTo(0, 20);
  g.stroke();
}

function drawImageLegs(g: Ctx): void {
  glow(g, 34, 'rgba(160,170,200,0.25)');
  for (const s of [-1, 1]) {
    g.beginPath();
    g.moveTo(s * 4, -28);
    g.lineTo(s * 22, -28);
    g.lineTo(s * 19, 28);
    g.lineTo(s * 7, 28);
    g.closePath();
    g.fillStyle = metal(g, s * 4, s * 22, IRON);
    g.fill();
    stroke(g, '#0a0a0e', 1);
    // knee and rivets
    g.fillStyle = 'rgba(200,210,230,0.5)';
    g.fillRect(s * 13 - 5, -2, 10, 2);
    g.fillStyle = '#c8ccd8';
    for (let i = 0; i < 3; i++) {
      g.beginPath();
      g.arc(s * 13, -20 + i * 18, 0.9, 0, TAU);
      g.fill();
    }
  }
}

function drawImageFeet(g: Ctx): void {
  for (const s of [-1, 1]) {
    // "part of iron, and part of clay"
    g.beginPath();
    g.moveTo(s * 6, -12);
    g.lineTo(s * 22, -12);
    g.lineTo(s * 32, 10);
    g.lineTo(s * 4, 12);
    g.closePath();
    g.save();
    g.clip();
    g.fillStyle = metal(g, s * 4, s * 32, IRON);
    g.fillRect(-40, -14, 80, 30);
    g.fillStyle = '#8a5a3a';
    g.beginPath();
    g.moveTo(s * 4, -2);
    for (let i = 0; i <= 6; i++) g.lineTo(s * (4 + i * 5), (i % 2 ? 2 : -4) + i * 0.6);
    g.lineTo(s * 34, 14);
    g.lineTo(s * 2, 14);
    g.closePath();
    g.fill();
    g.strokeStyle = 'rgba(40,20,10,0.8)';
    g.lineWidth = 0.7;
    for (let i = 0; i < 4; i++) {
      g.beginPath();
      g.moveTo(s * (8 + i * 6), 2);
      g.lineTo(s * (10 + i * 6), 10);
      g.stroke();
    }
    g.restore();
    g.beginPath();
    g.moveTo(s * 6, -12);
    g.lineTo(s * 22, -12);
    g.lineTo(s * 32, 10);
    g.lineTo(s * 4, 12);
    g.closePath();
    stroke(g, '#1a100a', 1);
  }
}

function drawStone(g: Ctx): void {
  glow(g, 34, 'rgba(255,255,230,0.6)');
  g.beginPath();
  g.moveTo(-16, -6);
  g.lineTo(-8, -15);
  g.lineTo(9, -14);
  g.lineTo(17, -3);
  g.lineTo(13, 12);
  g.lineTo(-6, 15);
  g.lineTo(-16, 7);
  g.closePath();
  g.fillStyle = radial(g, -5, -6, 24, [
    [0, '#f4efe0'],
    [0.6, '#b8b0a0'],
    [1, '#6a6458'],
  ]);
  g.fill();
  stroke(g, '#3a362e', 1);
}

// ---------------------------------------------------------------------------
// Leviathan (Job 41)
// ---------------------------------------------------------------------------

function drawLevHead(g: Ctx, open: number): void {
  glow(g, 46, 'rgba(40,200,190,0.3)');
  // lower jaw
  g.save();
  g.translate(0, 8);
  g.rotate(0);
  g.beginPath();
  g.moveTo(-15, -4);
  g.lineTo(15, -4);
  g.lineTo(9, 26 + open * 8);
  g.quadraticCurveTo(0, 30 + open * 9, -9, 26 + open * 8);
  g.closePath();
  g.fillStyle = linear(g, 0, -4, 0, 34, [
    [0, '#1e5a5a'],
    [1, '#0c2a30'],
  ]);
  g.fill();
  stroke(g, '#06161a', 1);
  g.restore();
  if (open) {
    // "out of his mouth go burning lamps"
    g.beginPath();
    g.moveTo(-10, 8);
    g.lineTo(10, 8);
    g.lineTo(6, 30);
    g.lineTo(-6, 30);
    g.closePath();
    g.fillStyle = radial(g, 0, 18, 18, [
      [0, '#fff0a0'],
      [0.5, '#ff7a20'],
      [1, '#601008'],
    ]);
    g.fill();
  }
  // teeth
  g.fillStyle = '#f0ead6';
  for (let i = -3; i <= 3; i++) {
    g.beginPath();
    g.moveTo(i * 3.6 - 1.4, 8);
    g.lineTo(i * 3.6, 12 + (i % 2 ? 0 : 2));
    g.lineTo(i * 3.6 + 1.4, 8);
    g.fill();
  }
  // skull: armoured, broad, scaled
  g.beginPath();
  g.moveTo(-22, -24);
  g.quadraticCurveTo(0, -36, 22, -24);
  g.lineTo(17, 6);
  g.quadraticCurveTo(0, 14, -17, 6);
  g.closePath();
  g.fillStyle = radial(g, -6, -18, 36, [
    [0, '#5ab8b0'],
    [0.5, '#1e6a6a'],
    [1, '#0a2a30'],
  ]);
  g.fill();
  stroke(g, '#04141a', 1.2);
  // "his scales are his pride"
  g.strokeStyle = 'rgba(160,255,240,0.35)';
  g.lineWidth = 0.8;
  for (let row = 0; row < 4; row++) {
    for (let i = -2; i <= 2; i++) {
      g.beginPath();
      g.arc(i * 7 + (row % 2 ? 3.5 : 0), -22 + row * 7, 4, 0.1 * Math.PI, 0.9 * Math.PI);
      g.stroke();
    }
  }
  // horns / frills
  g.fillStyle = '#c8d8c0';
  for (const s of [-1, 1]) {
    g.beginPath();
    g.moveTo(s * 18, -22);
    g.lineTo(s * 30, -34);
    g.lineTo(s * 22, -16);
    g.closePath();
    g.fill();
  }
  // "his eyes are like the eyelids of the morning"
  eye(g, -9, -8, 3.6, 2.2, 0.25, '#ffe080', '#ff6a10');
  eye(g, 9, -8, 3.6, 2.2, -0.25, '#ffe080', '#ff6a10');
  // nostrils
  g.fillStyle = '#04141a';
  g.beginPath();
  g.ellipse(-4, 2, 1.6, 1, 0, 0, TAU);
  g.ellipse(4, 2, 1.6, 1, 0, 0, TAU);
  g.fill();
}

function drawLevScale(g: Ctx): void {
  const r = 13;
  glow(g, r * 1.7, 'rgba(40,200,190,0.25)');
  g.fillStyle = '#b8d0c0';
  g.beginPath();
  g.moveTo(-4, -r * 0.8);
  g.lineTo(0, -r * 1.5);
  g.lineTo(4, -r * 0.8);
  g.fill();
  g.beginPath();
  g.arc(0, 0, r, 0, TAU);
  g.fillStyle = radial(g, -r * 0.3, -r * 0.3, r * 1.3, [
    [0, '#3a9a92'],
    [0.6, '#145050'],
    [1, '#06222a'],
  ]);
  g.fill();
  stroke(g, 'rgba(160,255,240,0.3)', 1);
  g.strokeStyle = 'rgba(0,0,0,0.35)';
  g.lineWidth = 0.8;
  for (let i = -1; i <= 1; i++) {
    g.beginPath();
    g.arc(0, i * r * 0.45, r * 0.75, 0.2 * Math.PI, 0.8 * Math.PI);
    g.stroke();
  }
}

// ---------------------------------------------------------------------------
// The beast with seven heads and ten horns (Rev 13:1–2)
// ---------------------------------------------------------------------------

function drawBeastBody(g: Ctx): void {
  glow(g, 96, 'rgba(160,40,60,0.3)', 1, 0, 0);
  // "his feet were as the feet of a bear"
  for (const s of [-1, 1]) {
    g.beginPath();
    g.ellipse(s * 62, 22, 16, 12, s * 0.3, 0, TAU);
    g.fillStyle = '#2a1a14';
    g.fill();
    g.fillStyle = '#e8dcc0';
    for (let i = 0; i < 4; i++) {
      g.beginPath();
      g.moveTo(s * (52 + i * 6), 30);
      g.lineTo(s * (53 + i * 6), 37);
      g.lineTo(s * (56 + i * 6), 30);
      g.fill();
    }
  }
  // "like unto a leopard": a broad spotted body
  g.beginPath();
  g.ellipse(0, 0, 80, 30, 0, 0, TAU);
  g.fillStyle = radial(g, -20, -14, 96, [
    [0, '#d8a050'],
    [0.5, '#9a5a24'],
    [1, '#3a1a0c'],
  ]);
  g.fill();
  stroke(g, '#1a0a04', 1.4);
  g.fillStyle = 'rgba(30,12,4,0.7)';
  const spots = [
    [-52, -8],
    [-34, 8],
    [-18, -14],
    [-4, 6],
    [14, -12],
    [30, 8],
    [48, -6],
    [62, 6],
    [-62, 8],
    [2, -20],
  ];
  for (const [x, y] of spots) {
    g.beginPath();
    g.ellipse(x, y, 4.5, 3.2, 0.4, 0, TAU);
    g.fill();
  }
  // seven neck roots
  g.fillStyle = '#5a2a14';
  for (let i = 0; i < 7; i++) {
    const x = -48 + i * 16;
    g.beginPath();
    g.ellipse(x, 22, 7, 6, 0, 0, TAU);
    g.fill();
  }
}

function drawBeastHead(g: Ctx, horns: number): void {
  glow(g, 26, 'rgba(255,60,60,0.3)');
  // horns with crowns
  const hx = horns === 2 ? [-7, 7] : [0];
  for (const x of hx) {
    g.beginPath();
    g.moveTo(x - 3, -10);
    g.quadraticCurveTo(x + (x < 0 ? -6 : x > 0 ? 6 : 0), -20, x, -26);
    g.lineTo(x + 3, -10);
    g.closePath();
    g.fillStyle = '#d8ccb0';
    g.fill();
    stroke(g, '#4a3a2a', 0.7);
    g.beginPath();
    g.moveTo(x - 4, -24);
    g.lineTo(x - 4, -30);
    g.lineTo(x - 1.5, -27);
    g.lineTo(x, -31);
    g.lineTo(x + 1.5, -27);
    g.lineTo(x + 4, -30);
    g.lineTo(x + 4, -24);
    g.closePath();
    g.fillStyle = linear(g, 0, -31, 0, -24, [
      [0, '#fff2b8'],
      [1, '#c48a1c'],
    ]);
    g.fill();
  }
  // mane: "his mouth as the mouth of a lion"
  g.beginPath();
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * TAU;
    const r = i % 2 ? 15 : 18;
    g.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  g.closePath();
  g.fillStyle = '#5a2a10';
  g.fill();
  g.beginPath();
  g.ellipse(0, 1, 11, 12, 0, 0, TAU);
  g.fillStyle = radial(g, -3, -3, 15, [
    [0, '#c87a3a'],
    [1, '#5a2a10'],
  ]);
  g.fill();
  eye(g, -4.5, -2, 2.4, 1.5, 0.3, '#ff7a5a', '#c20020');
  eye(g, 4.5, -2, 2.4, 1.5, -0.3, '#ff7a5a', '#c20020');
  // jaws
  g.fillStyle = '#2a0a06';
  g.beginPath();
  g.ellipse(0, 7, 5, 3, 0, 0, TAU);
  g.fill();
  g.fillStyle = '#f0e6d0';
  for (const s of [-1, 1]) {
    g.beginPath();
    g.moveTo(s * 3, 5);
    g.lineTo(s * 2, 9);
    g.lineTo(s * 1, 5);
    g.fill();
  }
}

// ---------------------------------------------------------------------------
// Projectiles
// ---------------------------------------------------------------------------

function drawDrop(g: Ctx): void {
  glow(g, 9, 'rgba(110,200,255,0.6)');
  g.beginPath();
  g.moveTo(0, -6);
  g.quadraticCurveTo(4.5, 1, 0, 5);
  g.quadraticCurveTo(-4.5, 1, 0, -6);
  g.fillStyle = radial(g, -1, 0, 6, [
    [0, '#ffffff'],
    [0.4, '#8ad4ff'],
    [1, '#2a6ac0'],
  ]);
  g.fill();
}

function drawShard(g: Ctx): void {
  glow(g, 8, 'rgba(220,150,90,0.45)');
  g.beginPath();
  g.moveTo(-4, -3);
  g.lineTo(1, -5);
  g.lineTo(5, 0);
  g.lineTo(2, 4);
  g.lineTo(-4, 3);
  g.closePath();
  g.fillStyle = radial(g, -1, -1, 6, [
    [0, '#e0b090'],
    [1, '#6a3a20'],
  ]);
  g.fill();
  stroke(g, '#2a160a', 0.7);
}

export function buildBossSprites(): void {
  B = {
    shieldBearer: makeSprite(44, 60, drawShieldBearer, 8),
    apollyon: [0, 1].map((f) => makeSprite(150, 120, (g) => drawApollyon(g, f), 16)),
    chariot: [0, 1].map((f) => makeSprite(150, 84, (g) => drawChariot(g, f), 14)),
    wheel: makeSprite(30, 30, drawWheel, 4),
    imageParts: [
      makeSprite(38, 50, drawImageHead, 12),
      makeSprite(108, 50, drawImageChest, 10),
      makeSprite(64, 44, drawImageBelly, 10),
      makeSprite(52, 58, drawImageLegs, 8),
      makeSprite(70, 28, drawImageFeet, 6),
    ],
    stone: makeSprite(40, 36, drawStone, 12),
    levHead: [0, 1].map((o) => makeSprite(70, 80, (g) => drawLevHead(g, o), 16)),
    levScale: makeSprite(34, 40, drawLevScale, 6),
    beastBody: makeSprite(190, 84, drawBeastBody, 16),
    beastHead: [1, 2].map((h) => makeSprite(40, 64, (g) => drawBeastHead(g, h), 8)),
    drop: makeSprite(10, 14, drawDrop, 4),
    shard: makeSprite(12, 12, drawShard, 4),
  };
}
