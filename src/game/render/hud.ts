import { WAVE_LONG, WORLD_W } from '../core/balance';
import { T, fmt } from '../core/i18n';
import type { Rect } from '../core/layout';
import { clamp, easeOutCubic, TAU } from '../core/math';
import { roman, stageFor } from '../core/stages';
import type { Game } from '../game';
import { S } from './sprites';

export const FONT_TITLE = 'Cinzel, "Trajan Pro", "Palatino Linotype", Palatino, Georgia, serif';
export const FONT_UI = 'system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", sans-serif';
export const FONT_VERSE = 'Georgia, "Times New Roman", "Noto Serif", serif';

type Ctx = CanvasRenderingContext2D;

function wrap(ctx: Ctx, text: string, maxW: number): string[] {
  const words = text.split(' ');
  const lines: string[] = [];
  let cur = '';
  for (const w of words) {
    const test = cur ? `${cur} ${w}` : w;
    if (ctx.measureText(test).width > maxW && cur) {
      lines.push(cur);
      cur = w;
    } else cur = test;
  }
  if (cur) lines.push(cur);
  return lines;
}

function roundRect(ctx: Ctx, x: number, y: number, w: number, h: number, r: number): void {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

function icon(ctx: Ctx, name: string, x: number, y: number, size: number, alpha = 1): void {
  const s = S.icons[name];
  if (!s) return;
  ctx.globalAlpha = alpha;
  ctx.drawImage(s.c, x - size / 2, y - size / 2, size, size);
  ctx.globalAlpha = 1;
}

// ---------------------------------------------------------------------------
// In-playfield overlay (view coordinates: world units, 0..L.viewW, not panned): banners, boss bar
// ---------------------------------------------------------------------------

export function drawPlayOverlay(ctx: Ctx, g: Game): void {
  const viewW = g.L.viewW;
  const b = g.boss;
  if (b && b.alive) {
    const k = b.entering ? 0 : 1;
    if (k > 0) {
      const x0 = viewW < WORLD_W ? 14 : 24;
      const w = viewW - 2 * x0;
      const y = g.L.top + 10; // below the HUD
      ctx.font = `700 9px ${FONT_TITLE}`;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'bottom';
      ctx.fillStyle = b.enraged ? '#ff8a6a' : '#ffd9a0';
      ctx.fillText(T.bosses[b.kind].name, x0, y + 1);
      if (b.phaseCount > 1) {
        // phase as a Roman numeral, right-aligned: "II / III"
        ctx.textAlign = 'right';
        ctx.fillStyle = 'rgba(255,217,160,0.85)';
        ctx.fillText(`${roman(b.phase + 1)} / ${roman(b.phaseCount)}`, x0 + w, y + 1);
        ctx.textAlign = 'left';
      }
      roundRect(ctx, x0, y + 3, w, 6, 3);
      ctx.fillStyle = 'rgba(0,0,0,0.55)';
      ctx.fill();
      const frac = clamp(b.hp / b.maxHp, 0, 1);
      if (frac > 0) {
        roundRect(ctx, x0, y + 3, w * frac, 6, 3);
        const gr = ctx.createLinearGradient(x0, 0, x0 + w, 0);
        gr.addColorStop(0, '#ff4a5a');
        gr.addColorStop(1, '#ffb347');
        ctx.fillStyle = b.transT > 0 ? '#fff2d0' : gr;
        ctx.globalAlpha = b.transT > 0 ? 0.6 + 0.4 * Math.sin(g.t * 24) : b.enraged ? 0.8 + 0.2 * Math.sin(g.t * 10) : 1;
        ctx.fill();
        ctx.globalAlpha = 1;
      }
      // notches where the phases end
      ctx.fillStyle = 'rgba(10,6,20,0.9)';
      for (const m of b.marks) ctx.fillRect(x0 + w * m - 0.6, y + 2, 1.2, 8);
    }
  }

  const bn = g.banner;
  if (!bn) return;
  const tIn = clamp(bn.t / 0.35, 0, 1);
  const tOut = clamp((bn.dur - bn.t) / 0.5, 0, 1);
  const a = Math.min(tIn, tOut);
  if (a <= 0) return;
  const cx = viewW / 2;
  // below the formation, above the Rocks of Refuge
  let y = g.worldH * 0.5;
  ctx.save();
  ctx.globalAlpha = a;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  // soft backdrop
  const bg = ctx.createRadialGradient(cx, y + 20, 0, cx, y + 20, 190);
  bg.addColorStop(0, 'rgba(4,4,18,0.55)');
  bg.addColorStop(1, 'rgba(4,4,18,0)');
  ctx.fillStyle = bg;
  ctx.fillRect(cx - 200, y - 90, 400, 220);

  if (bn.sub && bn.verse) {
    ctx.font = `700 11px ${FONT_TITLE}`;
    ctx.fillStyle = 'rgba(255,240,210,0.8)';
    ctx.fillText(bn.sub, cx, y - 30);
  }
  const sc = 1 + (1 - easeOutCubic(tIn)) * 0.25;
  ctx.save();
  ctx.translate(cx, y);
  ctx.scale(sc, sc);
  let size = bn.title.length > 16 ? 19 : 30;
  ctx.font = `700 ${size}px ${FONT_TITLE}`;
  const fit = (viewW - 24) / ctx.measureText(bn.title).width;
  if (fit < 1) {
    size *= fit;
    ctx.font = `700 ${size}px ${FONT_TITLE}`;
  }
  ctx.shadowColor = bn.color;
  ctx.shadowBlur = 14 * g.L.scale * g.L.dpr;
  const grad = ctx.createLinearGradient(0, -size / 2, 0, size / 2);
  grad.addColorStop(0, '#ffffff');
  grad.addColorStop(1, bn.color);
  ctx.fillStyle = grad;
  ctx.fillText(bn.title, 0, 0);
  ctx.restore();
  y += 28;
  if (bn.sub && !bn.verse) {
    ctx.font = `700 14px ${FONT_TITLE}`;
    ctx.fillStyle = '#ffd36a';
    ctx.fillText(bn.sub, cx, y);
    y += 22;
  }
  if (bn.verse) {
    ctx.font = `italic 12.5px ${FONT_VERSE}`;
    ctx.fillStyle = 'rgba(255,255,255,0.88)';
    const lines = wrap(ctx, `“${bn.verse.t}”`, Math.min(290, viewW - 30));
    for (const line of lines) {
      ctx.fillText(line, cx, y);
      y += 17;
    }
    ctx.font = `700 8.5px ${FONT_TITLE}`;
    ctx.fillStyle = 'rgba(255,214,140,0.9)';
    ctx.fillText(bn.verse.r.toUpperCase(), cx, y + 4);
    y += 22;
  }
  if (bn.hint) {
    ctx.font = `700 10.5px ${FONT_UI}`;
    const tw = ctx.measureText(bn.hint).width + 20;
    roundRect(ctx, cx - tw / 2, y - 9, tw, 20, 10);
    ctx.fillStyle = bn.warn ? 'rgba(110,16,30,0.82)' : 'rgba(60,20,90,0.75)';
    ctx.fill();
    ctx.strokeStyle = bn.warn ? 'rgba(255,120,140,0.85)' : 'rgba(200,140,255,0.7)';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = bn.warn ? '#ffd6dc' : '#ead2ff';
    ctx.fillText(bn.hint, cx, y + 1);
  }
  ctx.restore();
}

/**
 * Phones see part of the world's width (the view pans with the Dove): small chevrons at the edges
 * show enemies beyond them. World coordinates, drawn inside the panned view.
 */
export function drawOffscreen(ctx: Ctx, g: Game, cam: number): void {
  const viewW = g.L.viewW;
  if (viewW >= WORLD_W || g.scene !== 'play') return;
  const right = cam + viewW;
  const seen = new Set<number>();
  ctx.fillStyle = '#ff6a5a';
  for (const e of g.enemies) {
    if (!e.alive || e.y < 0) continue;
    const side = e.x + e.hw * 0.5 < cam ? -1 : e.x - e.hw * 0.5 > right ? 1 : 0;
    if (!side) continue;
    const key = side * 1000 + Math.round(e.y / 10);
    if (seen.has(key)) continue;
    seen.add(key);
    const x = side < 0 ? cam + 3 : right - 3;
    ctx.globalAlpha = 0.45 + 0.2 * Math.sin(g.t * 5 + e.y * 0.05);
    ctx.beginPath();
    ctx.moveTo(x, e.y);
    ctx.lineTo(x - side * 6, e.y - 5);
    ctx.lineTo(x - side * 6, e.y + 5);
    ctx.closePath();
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

// ---------------------------------------------------------------------------
// Top HUD (screen coordinates)
// ---------------------------------------------------------------------------

/** A little sprout (Fresh Hardcore), about 10 px wide, from x, centred on y. */
function drawSprout(ctx: Ctx, x: number, y: number, color: string): void {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = 1.4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x + 5, y + 5);
  ctx.lineTo(x + 5, y - 0.5);
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(x + 2.4, y - 1.4, 2.9, 1.5, Math.PI / 5, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(x + 7.6, y - 2.6, 2.9, 1.5, -Math.PI / 5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

export function drawHud(ctx: Ctx, g: Game): void {
  const L = g.L;
  const h = L.hud;
  const top = 0;
  const bottom = h.y + h.h;
  const gr = ctx.createLinearGradient(0, top, 0, bottom + 18);
  gr.addColorStop(0, 'rgba(3,4,16,0.92)');
  gr.addColorStop(0.75, 'rgba(3,4,16,0.6)');
  gr.addColorStop(1, 'rgba(3,4,16,0)');
  ctx.fillStyle = gr;
  ctx.fillRect(0, top, L.cw, bottom + 18);

  const cy = h.y + h.h / 2 + 1;
  const left = h.x + 14;
  ctx.textBaseline = 'middle';
  // score
  ctx.textAlign = 'left';
  ctx.font = `600 9px ${FONT_UI}`;
  ctx.fillStyle = 'rgba(255,236,200,0.55)';
  ctx.fillText(T.score.toUpperCase(), left, cy - 10);
  // tags next to the score: cheat mode (nothing counts for real), a Hardcore run, and a sprout for
  // a Fresh one (a word would run into the wave label on narrow phones)
  let tagX = left + ctx.measureText(T.score.toUpperCase()).width + 6;
  ctx.font = `800 9px ${FONT_UI}`;
  for (const [on, text, color] of [
    [g.cheatMode, T.cheat.hud, 'rgba(255,130,110,0.95)'],
    [g.hardcore, T.hardcore.hud, 'rgba(255,96,96,0.95)'],
  ] as const) {
    if (!on) continue;
    ctx.fillStyle = color;
    ctx.fillText(text, tagX, cy - 10);
    tagX += ctx.measureText(text).width + 6;
  }
  if (g.freshRun) drawSprout(ctx, tagX, cy - 10, 'rgba(150,236,140,0.95)');
  ctx.font = `700 18px ${FONT_TITLE}`;
  ctx.fillStyle = '#fff6dc';
  const scoreText = fmt(g.score);
  ctx.fillText(scoreText, left, cy + 7);
  if (g.mult > 1) {
    const w = ctx.measureText(scoreText).width;
    const x = left + w + 8;
    ctx.font = `800 11px ${FONT_UI}`;
    const label = `×${g.mult}`;
    const lw = ctx.measureText(label).width + 10;
    roundRect(ctx, x, cy - 1, lw, 16, 8);
    ctx.fillStyle = 'rgba(255,200,90,0.22)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,210,110,0.7)';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = '#ffd36a';
    ctx.fillText(label, x + 5, cy + 7.5);
  }

  // wave + chapter name
  ctx.textAlign = 'center';
  const stage = stageFor(g.wave);
  ctx.font = `700 12px ${FONT_TITLE}`;
  ctx.fillStyle = '#ffd890';
  ctx.fillText(T.wave(g.wave), h.x + h.w / 2, cy - 5);
  ctx.font = `700 8px ${FONT_TITLE}`;
  ctx.fillStyle = stage.theme.accent;
  ctx.globalAlpha = 0.75;
  ctx.fillText(T.stages[stage.theme.id].name.toUpperCase(), h.x + h.w / 2, cy + 9);
  ctx.globalAlpha = 1;

  // talents (leave room for the DOM pause button on the right)
  const right = h.x + h.w - 54;
  ctx.textAlign = 'right';
  ctx.font = `700 16px ${FONT_TITLE}`;
  ctx.fillStyle = '#ffe08a';
  const tt = fmt(g.save.data.talents);
  ctx.fillText(tt, right, cy + 1);
  const tw = ctx.measureText(tt).width;
  icon(ctx, 'gold', right - tw - 11, cy, 18);
}

// ---------------------------------------------------------------------------
// Control panel, sticks and the dashboard (screen coordinates)
// ---------------------------------------------------------------------------

export function drawControls(ctx: Ctx, g: Game): void {
  const L = g.L;
  for (const p of L.panels) {
    if (!L.landscape) {
      const gr = ctx.createLinearGradient(0, p.y - 24, 0, p.y + 30);
      gr.addColorStop(0, 'rgba(5,6,20,0)');
      gr.addColorStop(0.45, 'rgba(6,7,22,0.88)');
      gr.addColorStop(1, 'rgba(4,4,15,0.97)');
      ctx.fillStyle = gr;
      ctx.fillRect(p.x, p.y - 24, p.w, 54);
      ctx.fillStyle = 'rgba(4,4,15,0.97)';
      ctx.fillRect(p.x, p.y + 30, p.w, p.h - 30);
      // golden hairline with an ornament
      const lg = ctx.createLinearGradient(p.x, 0, p.x + p.w, 0);
      lg.addColorStop(0, 'rgba(226,190,110,0)');
      lg.addColorStop(0.5, 'rgba(226,190,110,0.75)');
      lg.addColorStop(1, 'rgba(226,190,110,0)');
      ctx.fillStyle = lg;
      ctx.fillRect(p.x, p.y + 2, p.w, 1);
      const mx = p.x + p.w / 2;
      ctx.save();
      ctx.translate(mx, p.y + 2.5);
      ctx.rotate(Math.PI / 4);
      ctx.fillStyle = '#e2be6e';
      ctx.fillRect(-3, -3, 6, 6);
      ctx.restore();
    } else {
      const gr = ctx.createLinearGradient(p.x, 0, p.x + p.w, 0);
      const leftSide = p.x === 0;
      gr.addColorStop(leftSide ? 0 : 1, 'rgba(4,4,15,0.75)');
      gr.addColorStop(leftSide ? 1 : 0, 'rgba(4,4,15,0.35)');
      ctx.fillStyle = gr;
      ctx.fillRect(p.x, p.y, p.w, p.h);
    }
  }
  if (g.input.oneHand) {
    // the one stick floats under the thumb, so it goes over the dashboard
    drawDash(ctx, g, L.dash);
    drawBowStick(ctx, g);
  } else {
    drawMoveStick(ctx, g);
    drawFireStick(ctx, g);
    drawDash(ctx, g, L.dash);
  }
  drawHints(ctx, g);
  drawSpecialHint(ctx, g);
}

/** A bought special waits: remind the player at the start of the wave how to fire it (All or Nothing: what is at stake). */
function drawSpecialHint(ctx: Ctx, g: Game): void {
  if (!g.special || g.specialLeft <= 0 || g.paused) return;
  const early = g.phase === 'intro' || (g.phase === 'combat' && g.phaseT < 4);
  if (!early || (g.tutorial.active && g.wave === 1)) return;
  const L = g.L;
  const name = T.specials[g.special].name + (g.specialLeft > 1 ? ` ×${g.specialLeft}` : '');
  const how = g.input.oneHand ? T.specialHintOneHand : T.specialHint;
  const text = `${name} · ${g.special === 'allin' ? T.allInHint(fmt(g.stake)) : how}`;
  ctx.font = `700 12px ${FONT_UI}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  let tw = ctx.measureText(text).width + 40;
  if (tw > L.cw - 16) {
    ctx.font = `700 10px ${FONT_UI}`;
    tw = Math.min(L.cw - 8, ctx.measureText(text).width + 36);
  }
  const x = L.cw / 2;
  const y = Math.min(L.move.cy, L.fire.cy) - Math.max(L.move.r, L.fire.r) - 30;
  const fade = g.phase === 'combat' ? clamp((4 - g.phaseT) / 0.6, 0, 1) : clamp(g.phaseT / 0.4, 0, 1);
  ctx.globalAlpha = fade;
  roundRect(ctx, x - tw / 2, y - 13, tw, 26, 13);
  ctx.fillStyle = 'rgba(10,10,30,0.88)';
  ctx.fill();
  ctx.strokeStyle = `rgba(255,214,120,${0.5 + 0.3 * Math.sin(g.t * 4)})`;
  ctx.lineWidth = 1;
  ctx.stroke();
  icon(ctx, g.special, x - tw / 2 + 15, y, 16, fade);
  ctx.globalAlpha = fade;
  ctx.fillStyle = '#fff4d6';
  ctx.fillText(text, x + 8, y + 0.5);
  ctx.globalAlpha = 1;
}

function stickBase(ctx: Ctx, cx: number, cy: number, r: number, warm: boolean, active: boolean): void {
  const gr = ctx.createRadialGradient(cx, cy - r * 0.3, r * 0.1, cx, cy, r);
  if (warm) {
    gr.addColorStop(0, 'rgba(70,52,30,0.95)');
    gr.addColorStop(1, 'rgba(22,16,12,0.96)');
  } else {
    gr.addColorStop(0, 'rgba(40,46,92,0.95)');
    gr.addColorStop(1, 'rgba(12,14,36,0.96)');
  }
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, TAU);
  ctx.fillStyle = gr;
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = active ? 'rgba(255,226,160,0.55)' : 'rgba(255,255,255,0.13)';
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(cx, cy, r * 0.74, 0, TAU);
  ctx.lineWidth = 1;
  ctx.strokeStyle = 'rgba(255,255,255,0.05)';
  ctx.stroke();
}

/** The move stick's ◀ ▶ chevrons, lit by the move value, and the deflection arc (how hard you accelerate). */
function drawSteer(ctx: Ctx, cx: number, cy: number, r: number, v: number): void {
  ctx.lineCap = 'round';
  for (const s of [-1, 1]) {
    const on = Math.sign(v) === s ? Math.abs(v) : 0;
    ctx.strokeStyle = `rgba(255,${226 - on * 30},${170 - on * 80},${0.25 + on * 0.75})`;
    ctx.lineWidth = 2.2;
    const x = cx + s * r * 0.84;
    ctx.beginPath();
    ctx.moveTo(x - s * 4, cy - 6);
    ctx.lineTo(x + s * 1, cy);
    ctx.lineTo(x - s * 4, cy + 6);
    ctx.stroke();
  }
  if (Math.abs(v) > 0.02) {
    const a0 = v > 0 ? 0 : Math.PI;
    const span = Math.abs(v) * 1.2;
    ctx.strokeStyle = 'rgba(255,214,120,0.9)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(cx, cy, r + 4, a0 - span / 2, a0 + span / 2);
    ctx.stroke();
  }
}

function drawMoveStick(ctx: Ctx, g: Game): void {
  const { cx, cy, r } = g.L.move;
  const m = g.input.move;
  const v = g.input.moveValue;
  stickBase(ctx, cx, cy, r, false, m.active);
  // track
  ctx.lineCap = 'round';
  ctx.lineWidth = 6;
  ctx.strokeStyle = 'rgba(255,255,255,0.07)';
  ctx.beginPath();
  ctx.moveTo(cx - r * 0.62, cy);
  ctx.lineTo(cx + r * 0.62, cy);
  ctx.stroke();
  drawSteer(ctx, cx, cy, r, v);
  // knob
  const kx = cx + m.knobX;
  const ky = cy + m.knobY;
  const kr = r * 0.46;
  if (m.active) {
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 0.25 + Math.abs(v) * 0.35;
    const s = kr * 2.4;
    ctx.drawImage(S.glow.white.c, kx - s, ky - s, s * 2, s * 2);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  }
  const kg = ctx.createRadialGradient(kx - kr * 0.35, ky - kr * 0.4, kr * 0.1, kx, ky, kr);
  kg.addColorStop(0, '#ffffff');
  kg.addColorStop(0.55, '#d4def6');
  kg.addColorStop(1, '#8796c4');
  ctx.beginPath();
  ctx.arc(kx, ky, kr, 0, TAU);
  ctx.fillStyle = kg;
  ctx.fill();
  ctx.lineWidth = 1.6;
  ctx.strokeStyle = '#e2c27a';
  ctx.stroke();
  // grip lines
  ctx.strokeStyle = 'rgba(70,80,130,0.35)';
  ctx.lineWidth = 1.4;
  for (const o of [-4, 0, 4]) {
    ctx.beginPath();
    ctx.moveTo(kx + o, ky - kr * 0.38);
    ctx.lineTo(kx + o, ky + kr * 0.38);
    ctx.stroke();
  }
}

function drawFireStick(ctx: Ctx, g: Game): void {
  const { cx, cy, r } = g.L.fire;
  const f = g.input.fire;
  stickBase(ctx, cx, cy, r, true, g.input.fireHeld);
  drawFireParts(ctx, g, cx, cy, r, cx + f.knobX, cy + f.knobY);
}

/**
 * One hand: a single stick drawn as a bow. Its centre sits under the thumb (Input.bow); the knob
 * slides sideways to steer, and pulled down it draws the string back. The shot pips, charge ring and
 * weapon knob are the fire stick's.
 */
function drawBowStick(ctx: Ctx, g: Game): void {
  const b = g.input.bow;
  const r = g.L.fire.r;
  const { cx, cy } = b;
  const active = g.input.move.active;
  const drawn = g.input.fireHeld;
  const kx = cx + b.knobX;
  const ky = cy + b.knobY;
  const pull = clamp(b.knobY / (r * 0.5), 0, 1);
  stickBase(ctx, cx, cy, r, true, active);
  drawSteer(ctx, cx, cy, r, g.input.moveValue);
  // pull-down hint below the knob's rest, lit as the string comes back
  ctx.strokeStyle = `rgba(255,226,160,${drawn ? 0.9 : 0.22 + pull * 0.5})`;
  ctx.lineWidth = 2.2;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(cx - 6, cy + r * 0.7 - 4);
  ctx.lineTo(cx, cy + r * 0.7 + 1);
  ctx.lineTo(cx + 6, cy + r * 0.7 - 4);
  ctx.stroke();
  // the bow: a golden arc over the top, its string from tip to tip through the knob
  const br = r * 0.8;
  const tip = 0.32;
  const lx = cx - Math.cos(tip) * br;
  const rx = cx + Math.cos(tip) * br;
  const ty = cy - Math.sin(tip) * br;
  ctx.strokeStyle = drawn ? '#ffe7a8' : 'rgba(226,190,110,0.8)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(cx, cy, br, Math.PI + tip, -tip);
  ctx.stroke();
  ctx.strokeStyle = drawn ? 'rgba(255,246,216,0.95)' : 'rgba(255,240,200,0.45)';
  ctx.lineWidth = drawn ? 1.6 : 1.2;
  ctx.beginPath();
  ctx.moveTo(lx, ty);
  ctx.lineTo(kx, ky);
  ctx.lineTo(rx, ty);
  ctx.stroke();
  drawFireParts(ctx, g, cx, cy, r, kx, ky);
}

/** The fire stick's shot pips, charge and beam rings around (cx, cy), and the weapon knob at (kx, ky). */
function drawFireParts(ctx: Ctx, g: Game, cx: number, cy: number, r: number, kx: number, ky: number): void {
  const f = g.input.fire;
  const p = g.player;
  const held = g.input.fireHeld;

  // consecutive-shot pips along the top arc
  const n = p.maxBurst;
  const span = Math.min(Math.PI * 0.9, 0.3 * (n - 1) + 0.0001);
  for (let i = 0; i < n; i++) {
    const a = -Math.PI / 2 + (n > 1 ? (i / (n - 1) - 0.5) * span : 0);
    const px = cx + Math.cos(a) * (r + 10);
    const py = cy + Math.sin(a) * (r + 10);
    const filled = i < Math.floor(p.burst);
    const partial = i === Math.floor(p.burst) ? p.reloadProgress : 0;
    ctx.beginPath();
    ctx.arc(px, py, 3.6, 0, TAU);
    ctx.fillStyle = filled ? '#ffd36a' : 'rgba(255,255,255,0.1)';
    ctx.fill();
    if (filled) {
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = 0.5;
      ctx.drawImage(S.glow.gold.c, px - 8, py - 8, 16, 16);
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
    } else if (partial > 0) {
      ctx.beginPath();
      ctx.arc(px, py, 3.6, -Math.PI / 2, -Math.PI / 2 + partial * TAU);
      ctx.strokeStyle = 'rgba(255,211,106,0.85)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
  }

  // charge ring
  if (p.charging && p.charge > 0) {
    const full = p.charge >= 0.995;
    const hot = p.overheat > 0;
    ctx.lineCap = 'round';
    ctx.lineWidth = hot ? 6 + Math.abs(Math.sin(g.t * (18 + p.overheat * 20))) * 3 : full ? 5 + Math.sin(g.t * 20) * 1.5 : 4;
    ctx.strokeStyle = hot ? '#ff4a5a' : full ? '#fff6d8' : '#ffd36a';
    ctx.beginPath();
    ctx.arc(cx, cy, r - 3, -Math.PI / 2, -Math.PI / 2 + p.charge * TAU);
    ctx.stroke();
    if (full) {
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = 0.35 + 0.2 * Math.sin(g.t * 20);
      const s = r * 1.6;
      ctx.drawImage(S.glow.gold.c, cx - s, cy - s, s * 2, s * 2);
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
    }
  }
  // sustained beam remaining
  if (p.beam) {
    ctx.lineWidth = 4;
    ctx.strokeStyle = '#bff6ff';
    ctx.beginPath();
    ctx.arc(cx, cy, r - 3, -Math.PI / 2, -Math.PI / 2 + (1 - p.beam.t / p.beam.dur) * TAU);
    ctx.stroke();
  }

  // knob
  const press = f.pressAnim < 0.12 ? 1 - f.pressAnim / 0.12 : 0;
  const kr = r * 0.5 * (held ? 0.9 : 1) * (1 - press * 0.06);
  const kg = ctx.createRadialGradient(kx - kr * 0.35, ky - kr * 0.4, kr * 0.1, kx, ky, kr);
  kg.addColorStop(0, '#fffaf0');
  kg.addColorStop(0.5, '#f2c14e');
  kg.addColorStop(1, '#a86f16');
  ctx.beginPath();
  ctx.arc(kx, ky, kr, 0, TAU);
  ctx.fillStyle = kg;
  ctx.fill();
  ctx.lineWidth = 1.6;
  ctx.strokeStyle = '#fff0b8';
  ctx.stroke();
  // dark inset so the weapon emblem reads on the gold knob
  const ig = ctx.createRadialGradient(kx, ky - kr * 0.1, 0, kx, ky, kr * 0.66);
  ig.addColorStop(0, 'rgba(46,24,4,0.85)');
  ig.addColorStop(1, 'rgba(46,24,4,0.45)');
  ctx.beginPath();
  ctx.arc(kx, ky, kr * 0.66, 0, TAU);
  ctx.fillStyle = ig;
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,240,190,0.5)';
  ctx.lineWidth = 1;
  ctx.stroke();
  icon(ctx, p.weapon, kx, ky, kr * 1.15);
  const lowLight = p.energy < p.shotCost;
  if (lowLight) {
    ctx.beginPath();
    ctx.arc(kx, ky, kr, 0, TAU);
    ctx.fillStyle = 'rgba(20,10,10,0.5)';
    ctx.fill();
  }
  if (press > 0) {
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = press * 0.6;
    const s = kr * 2;
    ctx.drawImage(S.glow.gold.c, kx - s, ky - s, s * 2, s * 2);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  }
}

function drawDash(ctx: Ctx, g: Game, d: Rect): void {
  const p = g.player;
  g.specialHit = null;
  const narrow = d.w < 110;
  const rowH = narrow ? 18 : 20;
  const contentH = 26 + rowH * 3;
  let y = d.y + Math.max(0, (d.h - contentH) / 2);
  const x = d.x;
  const w = d.w;

  // Light (energy)
  icon(ctx, 'lamp', x + 7, y + 4, 14);
  ctx.font = `700 8.5px ${FONT_UI}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(255,236,200,0.65)';
  ctx.fillText(T.light, x + 17, y + 4);
  ctx.textAlign = 'right';
  ctx.fillStyle = 'rgba(255,236,200,0.5)';
  ctx.fillText(`${Math.floor(p.energy)}`, x + w, y + 4);
  y += 12;
  const frac = clamp(p.energy / p.stats.maxEnergy, 0, 1);
  roundRect(ctx, x, y, w, 8, 4);
  ctx.fillStyle = 'rgba(255,255,255,0.08)';
  ctx.fill();
  if (frac > 0) {
    roundRect(ctx, x, y, Math.max(8, w * frac), 8, 4);
    const low = p.energy < p.shotCost * 2;
    const eg = ctx.createLinearGradient(x, 0, x + w, 0);
    if (low) {
      eg.addColorStop(0, '#ff6a5a');
      eg.addColorStop(1, '#ffb08a');
    } else {
      eg.addColorStop(0, '#f2b440');
      eg.addColorStop(1, '#fff6d6');
    }
    ctx.fillStyle = eg;
    ctx.globalAlpha = low ? 0.6 + 0.4 * Math.sin(g.t * 12) : 1;
    ctx.fill();
    ctx.globalAlpha = 1;
  }
  if (p.buffs.manna > 0) {
    ctx.strokeStyle = 'rgba(255,240,200,0.8)';
    ctx.lineWidth = 1;
    roundRect(ctx, x - 1, y - 1, w + 2, 10, 5);
    ctx.stroke();
  }
  y += 14 + rowH / 2;

  // shields
  const sz = narrow ? 13 : 15;
  const maxShow = Math.max(p.stats.maxShield, p.shield);
  const step = Math.min(sz + 2, (w - sz) / Math.max(1, maxShow - 1));
  for (let i = 0; i < maxShow; i++) icon(ctx, 'shield', x + sz / 2 + i * step, y, sz, i < p.shield ? 1 : 0.2);
  y += rowH;

  // lives
  const lives = Math.max(0, p.lives);
  if (lives <= 5) {
    for (let i = 0; i < lives; i++) icon(ctx, 'dove', x + sz / 2 + i * (sz + 1), y, sz + 2);
  } else {
    icon(ctx, 'dove', x + sz / 2, y, sz + 2);
    ctx.font = `700 11px ${FONT_UI}`;
    ctx.textAlign = 'left';
    ctx.fillStyle = '#fff6dc';
    ctx.fillText(`×${lives}`, x + sz + 4, y + 0.5);
  }
  y += rowH;

  // active blessings
  let bx = x + 9;
  const buffs: [string, number, number][] = [
    ['wings', p.buffs.wings, 12],
    ['fire', p.buffs.fire, 12],
    ['loaves', p.buffs.loaves, 12],
    ['manna', p.buffs.manna, 6],
  ];
  for (const [name, t, max] of buffs) {
    if (t <= 0) continue;
    // standard mode: lasts until the wave ends → a full ring
    const frac = t >= WAVE_LONG / 2 ? 1 : t / max;
    const blink = t < 2.5 && Math.floor(t * 6) % 2 === 0;
    icon(ctx, name, bx, y, 16, blink ? 0.4 : 1);
    ctx.strokeStyle = 'rgba(255,214,120,0.85)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(bx, y, 9.5, -Math.PI / 2, -Math.PI / 2 + frac * TAU);
    ctx.stroke();
    bx += 21;
  }
  // the special bought for this wave: waiting (gently pulsing, dashed ring) or running (ring counts down);
  // All or Nothing runs all wave long (full ring). A number counts the charges still to fire.
  const sp = p.special;
  if (sp || (g.special && g.specialLeft > 0)) {
    const id = sp ? sp.id : g.special!;
    const wait = !sp && id !== 'allin';
    // a tap on it fires the special (a generous target: the icon is small)
    if (g.specialReady) g.specialHit = { x: bx - 22, y: y - 20, w: 44, h: 40 };
    icon(ctx, id, bx, y, 17, wait ? 0.75 + 0.25 * Math.sin(g.t * 3) : 1);
    ctx.strokeStyle = wait ? 'rgba(255,214,120,0.7)' : 'rgba(255,236,170,0.95)';
    ctx.lineWidth = wait ? 1.2 : 1.8;
    ctx.beginPath();
    if (wait) {
      for (let i = 0; i < 8; i++) {
        const a0 = g.t * 0.8 + (i / 8) * TAU;
        ctx.moveTo(bx + Math.cos(a0) * 10, y + Math.sin(a0) * 10);
        ctx.arc(bx, y, 10, a0, a0 + (TAU / 8) * 0.55);
      }
    } else {
      ctx.arc(bx, y, 10, -Math.PI / 2, -Math.PI / 2 + (sp ? Math.max(0, sp.t / sp.dur) : 1) * TAU);
    }
    ctx.stroke();
    if (id !== 'allin' && g.specialLeft > 0 && (g.specialLeft > 1 || sp)) {
      ctx.font = `800 9px ${FONT_UI}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = 'rgba(10,10,30,0.95)';
      ctx.strokeText(String(g.specialLeft), bx + 9, y + 8);
      ctx.fillStyle = '#ffe08a';
      ctx.fillText(String(g.specialLeft), bx + 9, y + 8);
    }
    bx += 22;
  }
  if (g.scrollCaught) {
    // caught the Scroll of Wisdom: quiz after this wave
    icon(ctx, 'scroll', bx, y, 18, 0.8 + 0.2 * Math.sin(g.t * 4));
    bx += 21;
  }
  if (p.weapon !== p.equipped) {
    const timed = p.weaponT < WAVE_LONG / 2;
    const blink = timed && p.weaponT < 3 && Math.floor(p.weaponT * 6) % 2 === 0;
    icon(ctx, p.weapon, bx, y, 16, blink ? 0.4 : 1);
    ctx.strokeStyle = timed ? 'rgba(160,240,255,0.95)' : 'rgba(160,240,255,0.7)';
    ctx.lineWidth = timed ? 1.8 : 1.2;
    ctx.beginPath();
    // the laser capsule counts down; other capsules last until the wave ends
    ctx.arc(bx, y, 9.5, -Math.PI / 2, -Math.PI / 2 + (timed ? Math.max(0, p.weaponT / Math.max(1, p.weaponMax)) : 1) * TAU);
    ctx.stroke();
  }
}

function drawHints(ctx: Ctx, g: Game): void {
  if (!g.tutorial.active || g.wave !== 1 || (g.phase !== 'intro' && g.phase !== 'combat') || g.paused) return;
  const pulse = 0.65 + 0.35 * Math.sin(g.t * 4);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `700 12px ${FONT_UI}`;
  const label = (text: string, x0: number, y: number): void => {
    const tw = ctx.measureText(text).width + 18;
    const x = clamp(x0, tw / 2 + 8, g.L.cw - tw / 2 - 8);
    roundRect(ctx, x - tw / 2, y - 12, tw, 24, 12);
    ctx.fillStyle = 'rgba(10,10,30,0.85)';
    ctx.fill();
    ctx.strokeStyle = `rgba(255,214,120,${0.4 + 0.4 * pulse})`;
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = '#fff4d6';
    ctx.fillText(text, x, y + 0.5);
  };
  const one = g.input.oneHand;
  const b = g.input.bow;
  const m = g.L.move;
  const f = g.L.fire;
  // one hand: both hints over the one stick (it follows the thumb)
  const mx = one ? b.cx : m.cx;
  const fx = one ? b.cx : f.cx;
  const fy = one ? b.cy : f.cy;
  // float the hints above the Rocks of Refuge so they don't cover them
  const rockTop = g.bunkers.top;
  const yAbove = Number.isFinite(rockTop) ? g.L.play.y + (rockTop - 28) * g.L.scale : g.L.play.y + g.L.play.h - 70;
  const y = Math.min(m.cy - m.r - 30, yAbove);
  const both = g.tutorial.moved < 0.6 && g.firedCount < 3;
  if (g.tutorial.moved < 0.6) {
    label(`◀  ${T.moveHint}  ▶`, mx, y - (both ? 30 : 0));
  }
  if (g.firedCount < 3) {
    label(one ? T.fireHintOneHand : T.fireHint, fx, y);
    ctx.strokeStyle = `rgba(255,214,120,${0.6 * pulse})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(fx, fy, f.r + 16 + pulse * 4, 0, TAU);
    ctx.stroke();
  }
}
