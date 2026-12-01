import type { Insets } from '../../../native/protocol';
import { WORLD_W } from './balance';
import { clamp } from './math';

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface StickLayout {
  cx: number;
  cy: number;
  r: number;
  zone: Rect;
}

export interface Layout {
  cw: number;
  ch: number;
  dpr: number;
  landscape: boolean;
  safe: Insets;
  hud: Rect;
  play: Rect;
  /** CSS px per world unit. */
  scale: number;
  worldH: number;
  panels: Rect[];
  move: StickLayout;
  fire: StickLayout;
  dash: Rect;
}

const HUD_H = 46;
const MIN_WORLD_H = 460;

export function computeLayout(cw: number, ch: number, dpr: number, safe: Insets): Layout {
  const landscape = cw > ch * 1.1;
  const hud: Rect = { x: safe.left, y: safe.top, w: cw - safe.left - safe.right, h: HUD_H };
  const playTop = safe.top + HUD_H;

  if (!landscape) {
    const inner = clamp(ch * 0.22, 140, 200);
    const panelH = inner + safe.bottom;
    const panel: Rect = { x: 0, y: ch - panelH, w: cw, h: panelH };
    const playH = panel.y - playTop;
    let playW = cw - safe.left - safe.right;
    if ((playH * WORLD_W) / playW < MIN_WORLD_H) playW = (playH * WORLD_W) / MIN_WORLD_H;
    const play: Rect = { x: (cw - playW) / 2, y: playTop, w: playW, h: playH };
    const scale = playW / WORLD_W;
    const r = clamp(inner * 0.3, 40, 58);
    const cy = panel.y + inner * 0.53;
    const moveCx = safe.left + r + 22;
    const fireCx = cw - safe.right - r - 22;
    const zoneTop = panel.y - 36;
    const move: StickLayout = { cx: moveCx, cy, r, zone: { x: 0, y: zoneTop, w: cw / 2, h: ch - zoneTop } };
    const fire: StickLayout = { cx: fireCx, cy, r, zone: { x: cw / 2, y: zoneTop, w: cw / 2, h: ch - zoneTop } };
    const dx0 = moveCx + r + 16;
    const dx1 = fireCx - r - 16;
    const dash: Rect = { x: dx0, y: panel.y + 16, w: Math.max(40, dx1 - dx0), h: inner - 30 };
    return {
      cw,
      ch,
      dpr,
      landscape,
      safe,
      hud,
      play,
      scale,
      worldH: playH / scale,
      panels: [panel],
      move,
      fire,
      dash,
    };
  }

  // Landscape: playfield centred, sticks in the side margins.
  const playH = ch - playTop - safe.bottom - 6;
  const playW = Math.min((playH * WORLD_W) / 440, cw * 0.5);
  const play: Rect = { x: (cw - playW) / 2, y: playTop, w: playW, h: playH };
  const scale = playW / WORLD_W;
  const side = play.x;
  const r = clamp(Math.min(side * 0.2, ch * 0.15), 38, 60);
  const cy = ch - safe.bottom - r - 24;
  const moveCx = safe.left + r + 36;
  const fireCx = cw - safe.right - r - 36;
  const top = hud.y + hud.h;
  const move: StickLayout = { cx: moveCx, cy, r, zone: { x: 0, y: top, w: play.x, h: ch - top } };
  const fire: StickLayout = {
    cx: fireCx,
    cy,
    r,
    zone: { x: play.x + play.w, y: top, w: cw - play.x - play.w, h: ch - top },
  };
  const dash: Rect = {
    x: safe.left + 16,
    y: top + 14,
    w: clamp(side - safe.left - 32, 60, 240),
    h: Math.max(40, cy - r - 24 - (top + 14)),
  };
  return {
    cw,
    ch,
    dpr,
    landscape,
    safe,
    hud,
    play,
    scale,
    worldH: playH / scale,
    panels: [
      { x: 0, y: 0, w: play.x, h: ch },
      { x: play.x + play.w, y: 0, w: cw - play.x - play.w, h: ch },
    ],
    move,
    fire,
    dash,
  };
}

export function inRect(r: Rect, x: number, y: number): boolean {
  return x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;
}
