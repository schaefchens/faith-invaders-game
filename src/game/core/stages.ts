/**
 * Chapters: every 5 waves (ending with a boss) form a chapter with its own sky, ambience and music.
 * After each boss the next chapter begins; the list repeats after the last one.
 */
import type { MusicTrack } from '../audio';
import type { BossKind } from './types';

/** One boss ends every chapter (wave 5, 10, 15 …) in this order; the list repeats, stronger each time. */
export const BOSS_ORDER: readonly BossKind[] = ['goliath', 'apollyon', 'chariot', 'image', 'dragon', 'leviathan', 'beast'];

export type StageId = 'bethlehem' | 'wilderness' | 'sea' | 'sinai' | 'zion';
export type AmbientKind = 'shooting' | 'sand' | 'bubbles' | 'storm' | 'rays';
export type RGB = [number, number, number];

export interface StageTheme {
  id: StageId;
  /** Sky gradient (top, middle, bottom) at the start of the chapter… */
  early: [RGB, RGB, RGB];
  /** …and by its boss wave. */
  late: [RGB, RGB, RGB];
  /** Nebula blobs: x, y (in a 160×320 tile), radius, colour. */
  nebula: [number, number, number, string][];
  star: string;
  ambient: AmbientKind;
  /** Banner / accent colour. */
  accent: string;
  /** Strength of the guiding-star flare. */
  flare: number;
  music: MusicTrack;
}

export const STAGES: readonly StageTheme[] = [
  {
    id: 'bethlehem',
    early: [
      [4, 6, 22],
      [12, 10, 38],
      [26, 12, 46],
    ],
    late: [
      [10, 16, 52],
      [38, 26, 74],
      [96, 44, 72],
    ],
    nebula: [
      [30, 60, 80, 'rgba(110,60,200,0.35)'],
      [130, 120, 70, 'rgba(40,90,200,0.28)'],
      [70, 200, 90, 'rgba(160,50,140,0.22)'],
      [140, 280, 70, 'rgba(70,40,160,0.3)'],
      [20, 300, 60, 'rgba(40,110,190,0.2)'],
    ],
    star: '#ffffff',
    ambient: 'shooting',
    accent: '#ffe3a3',
    flare: 1,
    music: 'game',
  },
  {
    id: 'wilderness',
    early: [
      [14, 8, 26],
      [56, 24, 38],
      [112, 54, 34],
    ],
    late: [
      [24, 12, 36],
      [92, 40, 40],
      [150, 82, 40],
    ],
    nebula: [
      [30, 60, 80, 'rgba(230,120,60,0.24)'],
      [130, 120, 70, 'rgba(200,80,70,0.22)'],
      [70, 200, 90, 'rgba(250,180,100,0.16)'],
      [140, 280, 70, 'rgba(150,60,90,0.24)'],
      [20, 300, 60, 'rgba(255,150,80,0.16)'],
    ],
    star: '#ffe8c4',
    ambient: 'sand',
    accent: '#ffc27a',
    flare: 0.8,
    music: 'wilderness',
  },
  {
    id: 'sea',
    early: [
      [2, 10, 28],
      [4, 34, 60],
      [6, 64, 84],
    ],
    late: [
      [4, 16, 42],
      [8, 52, 84],
      [16, 98, 112],
    ],
    nebula: [
      [30, 60, 80, 'rgba(40,160,200,0.24)'],
      [130, 120, 70, 'rgba(30,90,180,0.26)'],
      [70, 200, 90, 'rgba(60,200,190,0.16)'],
      [140, 280, 70, 'rgba(20,60,140,0.28)'],
      [20, 300, 60, 'rgba(120,220,255,0.12)'],
    ],
    star: '#d6f6ff',
    ambient: 'bubbles',
    accent: '#8fe9ff',
    flare: 0.7,
    music: 'sea',
  },
  {
    id: 'sinai',
    early: [
      [8, 6, 16],
      [28, 20, 46],
      [44, 32, 58],
    ],
    late: [
      [12, 8, 22],
      [42, 28, 64],
      [66, 46, 76],
    ],
    nebula: [
      [30, 60, 80, 'rgba(120,110,150,0.26)'],
      [130, 120, 70, 'rgba(80,70,120,0.3)'],
      [70, 200, 90, 'rgba(160,140,190,0.15)'],
      [140, 280, 70, 'rgba(60,50,90,0.32)'],
      [20, 300, 60, 'rgba(110,100,140,0.2)'],
    ],
    star: '#e4ddff',
    ambient: 'storm',
    accent: '#d9c2ff',
    flare: 0.35,
    music: 'sinai',
  },
  {
    id: 'zion',
    early: [
      [10, 14, 52],
      [38, 44, 104],
      [104, 78, 62],
    ],
    late: [
      [16, 22, 70],
      [66, 64, 132],
      [146, 108, 70],
    ],
    nebula: [
      [30, 60, 80, 'rgba(255,220,140,0.2)'],
      [130, 120, 70, 'rgba(200,180,255,0.18)'],
      [70, 200, 90, 'rgba(255,240,200,0.14)'],
      [140, 280, 70, 'rgba(160,140,255,0.2)'],
      [20, 300, 60, 'rgba(255,200,120,0.16)'],
    ],
    star: '#fff4d2',
    ambient: 'rays',
    accent: '#fff0b0',
    flare: 1.2,
    music: 'zion',
  },
];

export interface StageInfo {
  theme: StageTheme;
  /** 1-based chapter number (keeps counting when the themes repeat). */
  chapter: number;
  /** 0 at the chapter's first wave … 1 at its boss wave. */
  progress: number;
  /** First wave of the chapter. */
  first: boolean;
}

export function stageFor(wave: number): StageInfo {
  const w = Math.max(1, wave);
  const idx = Math.floor((w - 1) / 5);
  const inChapter = (w - 1) % 5;
  return { theme: STAGES[idx % STAGES.length], chapter: idx + 1, progress: inChapter / 4, first: inChapter === 0 };
}

export function roman(n: number): string {
  const map: [number, string][] = [
    [1000, 'M'],
    [900, 'CM'],
    [500, 'D'],
    [400, 'CD'],
    [100, 'C'],
    [90, 'XC'],
    [50, 'L'],
    [40, 'XL'],
    [10, 'X'],
    [9, 'IX'],
    [5, 'V'],
    [4, 'IV'],
    [1, 'I'],
  ];
  let out = '';
  for (const [v, s] of map) {
    while (n >= v) {
      out += s;
      n -= v;
    }
  }
  return out;
}
