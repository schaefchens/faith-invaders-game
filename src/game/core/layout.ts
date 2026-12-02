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
  /**
   * World units visible across the playfield. Phones show less than WORLD_W, so the game is drawn
   * bigger, and the view pans with the Dove (Game.camX).
   */
  viewW: number;
  /** World units at the top of the playfield that the HUD covers (portrait: the empty sky above the formation). */
  top: number;
  panels: Rect[];
  move: StickLayout;
  fire: StickLayout;
  dash: Rect;
}

const HUD_H = 46;
/**
 * The world is at least this tall everywhere (landscape: exactly), so the formation has as far to
 * fall on a phone as on a laptop. In portrait the HUD sits over the top of it, the empty sky above
 * the formation.
 */
const MIN_WORLD_H = 440;
/** Phones: draw the world at about this many CSS px per unit (a laptop shows ~1.8)… */
const PHONE_SCALE = 1.45;
/** …showing at least this much of its width; the rest pans into view as the Dove moves. */
const MIN_VIEW_W = 288;

export function computeLayout(cw: number, ch: number, dpr: number, safe: Insets): Layout {
  const landscape = cw > ch * 1.1;
  const hud: Rect = { x: safe.left, y: safe.top, w: cw - safe.left - safe.right, h: HUD_H };
  const playTop = safe.top + HUD_H;

  if (!landscape) {
    const inner = clamp(ch * 0.2, 132, 190);
    const panelH = inner + safe.bottom;
    const panel: Rect = { x: 0, y: ch - panelH, w: cw, h: panelH };
    const playY = safe.top; // the HUD overlays the top of the playfield
    const playH = panel.y - playY;
    let playW = cw - safe.left - safe.right;
    // zoom in on small screens (narrower view, see MIN_VIEW_W), as far as the world's height allows
    const want = playW / clamp(playW / PHONE_SCALE, MIN_VIEW_W, WORLD_W);
    let scale = Math.min(want, playH / MIN_WORLD_H);
    let viewW = playW / scale;
    if (viewW > WORLD_W) {
      // too short for the full width (tablets): a narrower playfield, centred
      viewW = WORLD_W;
      playW = WORLD_W * scale;
    }
    scale = playW / viewW;
    const play: Rect = { x: (cw - playW) / 2, y: playY, w: playW, h: playH };
    const r = clamp(inner * 0.32, 42, 58);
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
      viewW,
      top: (hud.y + hud.h - playY) / scale,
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
    viewW: WORLD_W,
    top: 0,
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
