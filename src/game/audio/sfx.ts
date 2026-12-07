/**
 * Sound-effect recipes. Each recipe schedules its voices on the given Synth
 * (whose t0 / pitch / vol / pan are set by the engine) and returns the
 * absolute time at which it ends.
 */
import { Synth, hz } from './synth';

export type SfxName =
  | 'shootBolt'
  | 'shootLaser'
  | 'shootSeeker'
  | 'shootScatter'
  | 'shootEmpty'
  | 'chargeFull'
  | 'powerShot'
  | 'flockRelease'
  | 'scatterBurst'
  | 'enemyHit'
  | 'redeem'
  | 'redeemBig'
  | 'dart'
  | 'spear'
  | 'dive'
  | 'playerHit'
  | 'shieldBlock'
  | 'shieldBreak'
  | 'invade'
  | 'powerup'
  | 'coin'
  | 'coinBig'
  | 'lifeUp'
  | 'weaponPickup'
  | 'pickupMiss'
  | 'calfAppear'
  | 'calfHit'
  | 'calfRedeem'
  | 'bossAppear'
  | 'bossHit'
  | 'bossRoar'
  | 'bossDefeat'
  | 'waveStart'
  | 'waveClear'
  | 'gameOver'
  | 'newHighScore'
  | 'allInOffer'
  | 'hardcoreUnlock'
  | 'trophy'
  | 'uiTap'
  | 'uiOpen'
  | 'uiBuy'
  | 'uiDeny'
  | 'specialJar'
  | 'seedBlast'
  | 'holyBlast'
  | 'specialTower'
  | 'specialFire'
  | 'specialSamson'
  | 'specialMirror';

export interface SfxDef {
  fn: (s: Synth) => number;
  /** Minimum ms between two plays of this sound. */
  throttle?: number;
  /** Ignores the voice cap. */
  priority?: boolean;
  /** Duck the music for this many seconds. */
  duck?: number;
}

const rnd = (a: number, b: number): number => a + Math.random() * (b - a);
const pick = <T>(arr: readonly T[]): T => arr[Math.floor(Math.random() * arr.length)];

/** Major pentatonic chime notes (C6 pentatonic, two octaves). */
const CHIME = ['C6', 'D6', 'E6', 'G6', 'A6', 'C7'].map(hz);
const CHIME_HI = ['E6', 'G6', 'A6', 'C7', 'D7', 'E7'].map(hz);

/** Soft brass-ish note: detuned saws with an opening filter. */
function brass(s: Synth, freq: number, at: number, dur: number, gain: number, wet = 0.3): number {
  s.tone({ type: 'sawtooth', freq, at, dur, gain, attack: 0.03, hold: true, release: Math.min(0.25, dur * 0.5), detune: -6, wet, filter: { type: 'lowpass', freq: 700, freqEnd: 2600, glide: 0.12, q: 1 } });
  return s.tone({ type: 'sawtooth', freq, at, dur, gain: gain * 0.8, attack: 0.03, hold: true, release: Math.min(0.25, dur * 0.5), detune: 7, wet, filter: { type: 'lowpass', freq: 700, freqEnd: 2600, glide: 0.12, q: 1 } });
}

function sparkles(s: Synth, count: number, spread: number, gain: number, start = 0, notes = CHIME_HI): number {
  let end = s.t0;
  for (let i = 0; i < count; i++) {
    end = Math.max(end, s.bell(pick(notes), { at: start + Math.random() * spread, dur: rnd(0.25, 0.5), gain: gain * rnd(0.6, 1), pan: rnd(-0.7, 0.7), wet: 0.45, ratio: 3.5, index: 0.8 }));
  }
  return end;
}

export const SFX: Record<SfxName, SfxDef> = {
  // ------------------------------------------------------------------ weapons
  shootBolt: {
    throttle: 30,
    fn: (s) => {
      const r = rnd(0.97, 1.03);
      s.tone({ type: 'triangle', freq: 880 * r, freqEnd: 1900 * r, glide: 0.06, gain: 0.15, dur: 0.11, wet: 0.08 });
      return s.tone({ type: 'sine', freq: 2640 * r, freqEnd: 3500 * r, gain: 0.045, dur: 0.07, at: 0.012, wet: 0.15 });
    },
  },
  shootLaser: {
    throttle: 30,
    fn: (s) => {
      const r = rnd(0.98, 1.02);
      s.fm({ freq: 1700 * r, freqEnd: 520 * r, glide: 0.14, ratio: 1.5, index: 1.6, indexEnd: 0.1, dur: 0.17, gain: 0.11, filter: { type: 'lowpass', freq: 6000 }, wet: 0.12 });
      return s.tone({ type: 'triangle', freq: 2350 * r, gain: 0.04, dur: 0.06, wet: 0.2 });
    },
  },
  shootSeeker: {
    throttle: 40,
    fn: (s) => {
      const r = rnd(0.95, 1.05);
      s.tone({ type: 'sine', freq: 620 * r, freqEnd: 980 * r, glide: 0.07, gain: 0.12, dur: 0.2, vibrato: { rate: 28, depth: 70 }, wet: 0.2 });
      return s.noise({ gain: 0.035, dur: 0.12, filter: { type: 'bandpass', freq: 3200, q: 1.2 }, tremolo: { rate: 30, depth: 0.9 } });
    },
  },
  shootScatter: {
    throttle: 35,
    fn: (s) => {
      const notes = [1320, 1568, 1760];
      let end = s.t0;
      notes.forEach((f, i) => {
        end = s.tone({ type: 'triangle', freq: f * rnd(0.99, 1.01), at: i * 0.022, dur: 0.08, gain: 0.08, pan: (i - 1) * 0.35, wet: 0.12 });
      });
      return end;
    },
  },
  shootEmpty: {
    throttle: 90,
    fn: (s) => {
      s.noise({ gain: 0.08, dur: 0.06, filter: { type: 'lowpass', freq: 900 } });
      return s.tone({ type: 'square', freq: 130, freqEnd: 90, gain: 0.035, dur: 0.05, filter: { type: 'lowpass', freq: 700 } });
    },
  },
  chargeFull: {
    throttle: 150,
    fn: (s) => {
      s.bell(hz('A6'), { dur: 0.7, gain: 0.12, wet: 0.35 });
      return s.bell(hz('E7'), { at: 0.04, dur: 0.6, gain: 0.07, wet: 0.35 });
    },
  },
  powerShot: {
    priority: true,
    fn: (s) => {
      s.noise({ gain: 0.22, dur: 0.5, attack: 0.01, filter: { type: 'bandpass', freq: 350, freqEnd: 3200, glide: 0.3, q: 0.9 }, wet: 0.25 });
      s.tone({ type: 'sine', freq: 130, freqEnd: 55, glide: 0.2, gain: 0.28, dur: 0.3 });
      let end = s.t0;
      ['D5', 'F#5', 'A5', 'D6'].forEach((n, i) => {
        end = s.tone({ type: 'triangle', freq: hz(n), at: 0.02 + i * 0.012, dur: 0.95, gain: 0.07, attack: 0.01, wet: 0.45, pan: (i - 1.5) * 0.25 });
      });
      s.bell(hz('D7'), { at: 0.05, dur: 0.8, gain: 0.05, wet: 0.5 });
      return end;
    },
  },
  flockRelease: {
    priority: true,
    fn: (s) => {
      for (let i = 0; i < 7; i++) {
        s.noise({ at: i * 0.035, gain: 0.06 * (1 - i * 0.1), dur: 0.05, filter: { type: 'bandpass', freq: rnd(1800, 3200), q: 1.5 }, pan: rnd(-0.6, 0.6) });
      }
      let end = s.t0;
      ['G5', 'B5', 'D6'].forEach((n, i) => {
        end = s.bell(hz(n), { at: 0.05 + i * 0.03, dur: 0.7, gain: 0.07, index: 0.7, wet: 0.45, pan: (i - 1) * 0.4 });
      });
      return end;
    },
  },
  scatterBurst: {
    priority: true,
    fn: (s) => {
      s.noise({ gain: 0.12, dur: 0.25, filter: { type: 'highpass', freq: 1800, freqEnd: 5000 }, wet: 0.2 });
      let end = s.t0;
      CHIME.concat(CHIME_HI.slice(3)).forEach((f, i) => {
        end = s.tone({ type: 'triangle', freq: f, at: i * 0.028, dur: 0.14, gain: 0.06, pan: rnd(-0.7, 0.7), wet: 0.3 });
      });
      return end;
    },
  },

  // ------------------------------------------------------------------ enemies
  enemyHit: {
    throttle: 25,
    fn: (s) => {
      s.tone({ type: 'square', freq: 1500 * rnd(0.95, 1.05), freqEnd: 1100, gain: 0.035, dur: 0.03, filter: { type: 'lowpass', freq: 4000 } });
      return s.noise({ gain: 0.04, dur: 0.035, filter: { type: 'highpass', freq: 3000 } });
    },
  },
  redeem: {
    throttle: 20,
    fn: (s) => {
      const f = pick(CHIME);
      s.bell(f, { dur: 0.55, gain: 0.1, index: 1.1, wet: 0.4, pan: rnd(-0.3, 0.3) });
      s.bell(f * 1.5, { at: 0.045, dur: 0.4, gain: 0.05, index: 0.6, wet: 0.45 });
      return s.noise({ gain: 0.04, dur: 0.14, filter: { type: 'bandpass', freq: 1400, freqEnd: 4000, q: 0.8 }, wet: 0.2 });
    },
  },
  redeemBig: {
    throttle: 40,
    fn: (s) => {
      let end = s.t0;
      [0, 2, 4].forEach((idx, i) => {
        end = s.bell(CHIME[idx] * (i === 2 ? 2 : 1), { at: i * 0.05, dur: 0.9, gain: 0.08, wet: 0.5, pan: (i - 1) * 0.4 });
      });
      s.tone({ type: 'triangle', freq: hz('G3'), freqEnd: hz('G4'), glide: 0.35, gain: 0.12, dur: 0.75, attack: 0.05, wet: 0.4 });
      s.noise({ gain: 0.06, dur: 0.45, attack: 0.03, filter: { type: 'lowpass', freq: 700, freqEnd: 2500 }, wet: 0.3 });
      return end;
    },
  },
  dart: {
    throttle: 45,
    fn: (s) =>
      s.noise({ gain: 0.04, dur: 0.18, attack: 0.02, filter: { type: 'bandpass', freq: 1300 * rnd(0.9, 1.1), freqEnd: 600, q: 1.2 } }),
  },
  spear: {
    throttle: 120,
    priority: true,
    fn: (s) => {
      s.noise({ gain: 0.2, dur: 0.45, attack: 0.04, filter: { type: 'bandpass', freq: 260, freqEnd: 1600, glide: 0.25, q: 1.1 }, wet: 0.2 });
      return s.tone({ type: 'sawtooth', freq: 110, freqEnd: 65, gain: 0.08, dur: 0.35, filter: { type: 'lowpass', freq: 500 } });
    },
  },
  dive: {
    throttle: 150,
    fn: (s) =>
      s.tone({ type: 'sawtooth', freq: 620, freqEnd: 190, glide: 0.5, gain: 0.05, dur: 0.5, vibrato: { rate: 26, depth: 45 }, filter: { type: 'lowpass', freq: 1600, freqEnd: 700 } }),
  },

  // ------------------------------------------------------------------- player
  playerHit: {
    priority: true,
    fn: (s) => {
      s.tone({ type: 'sine', freq: 150, freqEnd: 38, glide: 0.3, gain: 0.4, dur: 0.45 });
      s.noise({ gain: 0.18, dur: 0.35, filter: { type: 'lowpass', freq: 900, freqEnd: 200 }, wet: 0.2 });
      return s.tone({ type: 'triangle', freq: 620, freqEnd: 140, glide: 0.5, gain: 0.1, dur: 0.55, wet: 0.3 });
    },
  },
  shieldBlock: {
    priority: true,
    throttle: 60,
    fn: (s) => {
      s.noise({ gain: 0.11, dur: 0.32, attack: 0.005, filter: { type: 'highpass', freq: 2600, freqEnd: 5200 }, wet: 0.2 });
      return s.fm({ freq: 1320, ratio: 1.41, index: 1.8, indexEnd: 0.05, dur: 0.6, gain: 0.12, attack: 0.002, wet: 0.4 });
    },
  },
  shieldBreak: {
    priority: true,
    fn: (s) => {
      let end = s.t0;
      for (let i = 0; i < 6; i++) {
        end = Math.max(end, s.fm({ freq: rnd(2000, 4200), ratio: 2.76, index: 1.2, at: i * 0.025, dur: rnd(0.2, 0.45), gain: 0.05, pan: rnd(-0.8, 0.8), wet: 0.4 }));
      }
      s.noise({ gain: 0.1, dur: 0.4, filter: { type: 'highpass', freq: 3500 }, wet: 0.3 });
      s.tone({ type: 'triangle', freq: 880, freqEnd: 330, gain: 0.07, dur: 0.4 });
      return end;
    },
  },
  invade: {
    priority: true,
    throttle: 500,
    fn: (s) => {
      let end = s.t0;
      for (let i = 0; i < 3; i++) {
        s.tone({ type: 'sawtooth', freq: 110, at: i * 0.3, dur: 0.24, gain: 0.12, hold: true, release: 0.06, filter: { type: 'lowpass', freq: 900 } });
        end = s.tone({ type: 'sawtooth', freq: 165, at: i * 0.3, dur: 0.24, gain: 0.08, hold: true, release: 0.06, filter: { type: 'lowpass', freq: 900 } });
      }
      return end;
    },
  },

  // ------------------------------------------------------------------ pickups
  powerup: {
    throttle: 60,
    fn: (s) => {
      let end = s.t0;
      ['C6', 'E6', 'G6', 'C7'].forEach((n, i) => {
        end = s.tone({ type: 'triangle', freq: hz(n), at: i * 0.05, dur: 0.18, gain: 0.09, wet: 0.3 });
      });
      return Math.max(end, s.bell(hz('C7'), { at: 0.15, dur: 0.5, gain: 0.05, wet: 0.4 }));
    },
  },
  coin: {
    throttle: 25,
    fn: (s) => {
      s.tone({ type: 'square', freq: hz('B5'), gain: 0.045, dur: 0.07, filter: { type: 'lowpass', freq: 6000 } });
      return s.tone({ type: 'square', freq: hz('E6'), at: 0.065, gain: 0.045, dur: 0.28, filter: { type: 'lowpass', freq: 6000 }, wet: 0.15 });
    },
  },
  coinBig: {
    throttle: 40,
    fn: (s) => {
      s.tone({ type: 'square', freq: hz('E6'), gain: 0.045, dur: 0.07, filter: { type: 'lowpass', freq: 6500 } });
      s.tone({ type: 'square', freq: hz('G#6'), at: 0.06, gain: 0.045, dur: 0.07, filter: { type: 'lowpass', freq: 6500 } });
      s.tone({ type: 'square', freq: hz('B6'), at: 0.12, gain: 0.045, dur: 0.35, filter: { type: 'lowpass', freq: 6500 }, wet: 0.2 });
      return s.bell(hz('E7'), { at: 0.12, dur: 0.6, gain: 0.05, wet: 0.4 });
    },
  },
  lifeUp: {
    priority: true,
    duck: 1.4,
    fn: (s) => {
      const notes: [string, number, number][] = [
        ['G5', 0, 0.12],
        ['C6', 0.12, 0.12],
        ['E6', 0.24, 0.12],
        ['G6', 0.36, 0.6],
      ];
      let end = s.t0;
      for (const [n, at, d] of notes) {
        s.tone({ type: 'square', freq: hz(n), at, dur: d, gain: 0.04, filter: { type: 'lowpass', freq: 4000 }, wet: 0.25 });
        end = s.tone({ type: 'triangle', freq: hz(n), at, dur: d + 0.1, gain: 0.08, wet: 0.3 });
      }
      return Math.max(end, sparkles(s, 5, 0.5, 0.05, 0.36));
    },
  },
  weaponPickup: {
    priority: true,
    fn: (s) => {
      s.tone({ type: 'sawtooth', freq: 260, freqEnd: 2200, glide: 0.3, gain: 0.07, dur: 0.34, filter: { type: 'bandpass', freq: 600, freqEnd: 4000, glide: 0.3, q: 3 }, wet: 0.2 });
      s.fm({ freq: hz('A6'), at: 0.28, ratio: 1.41, index: 1.2, dur: 0.6, gain: 0.08, wet: 0.4 });
      return s.bell(hz('E7'), { at: 0.32, dur: 0.6, gain: 0.05, wet: 0.4 });
    },
  },
  pickupMiss: {
    throttle: 120,
    fn: (s) => s.tone({ type: 'sine', freq: 660, freqEnd: 300, gain: 0.06, dur: 0.22, wet: 0.2 }),
  },

  // -------------------------------------------------------------- golden calf
  calfAppear: {
    throttle: 400,
    fn: (s) => {
      s.fm({ freq: 196, ratio: 1.4, index: 3, indexEnd: 0.2, indexDecay: 1.6, dur: 2.2, gain: 0.1, attack: 0.01, wet: 0.55 });
      s.fm({ freq: 293.7, ratio: 1.4, index: 1.5, dur: 1.6, gain: 0.04, attack: 0.01, wet: 0.55 });
      return Math.max(s.t0 + 2.2, sparkles(s, 6, 0.9, 0.035, 0.1));
    },
  },
  calfHit: {
    throttle: 40,
    fn: (s) => {
      s.noise({ gain: 0.05, dur: 0.05, filter: { type: 'bandpass', freq: 2500, q: 1 } });
      return s.fm({ freq: 820 * rnd(0.95, 1.05), ratio: 2.76, index: 2, dur: 0.28, gain: 0.1, attack: 0.001, wet: 0.25 });
    },
  },
  calfRedeem: {
    priority: true,
    duck: 0.8,
    fn: (s) => {
      let end = s.t0;
      const seq = CHIME.concat(CHIME_HI);
      seq.forEach((f, i) => {
        end = s.bell(f, { at: i * 0.045, dur: 0.5, gain: 0.07, wet: 0.45, pan: Math.sin(i) * 0.6 });
      });
      for (let i = 0; i < 4; i++) {
        s.tone({ type: 'square', freq: hz('B6'), at: 0.1 + i * 0.12, gain: 0.025, dur: 0.06, filter: { type: 'lowpass', freq: 6000 } });
        s.tone({ type: 'square', freq: hz('E7'), at: 0.16 + i * 0.12, gain: 0.025, dur: 0.12, filter: { type: 'lowpass', freq: 6000 } });
      }
      s.tone({ type: 'triangle', freq: hz('C4'), freqEnd: hz('C5'), glide: 0.4, gain: 0.1, dur: 0.8, attack: 0.03, wet: 0.4 });
      return end;
    },
  },

  // -------------------------------------------------------------------- boss
  bossAppear: {
    priority: true,
    duck: 2.6,
    fn: (s) => {
      s.pad([55, 82.4, 110], { dur: 2.8, gain: 0.24, attack: 0.9, release: 1.0, cutoff: 300, cutoffEnd: 1100, type: 'sawtooth', detune: 10, wet: 0.45 });
      s.tone({ type: 'sine', freq: 41, gain: 0.25, dur: 2.6, attack: 0.6, hold: true, release: 0.8 });
      return s.noise({ gain: 0.08, dur: 2.6, attack: 1.2, hold: true, release: 0.8, rate: 0.5, filter: { type: 'lowpass', freq: 200, freqEnd: 600 }, wet: 0.3 });
    },
  },
  bossHit: {
    throttle: 45,
    fn: (s) => {
      s.noise({ gain: 0.04, dur: 0.05, filter: { type: 'bandpass', freq: 2000, q: 1 } });
      return s.fm({ freq: 380 * rnd(0.96, 1.04), ratio: 3.1, index: 2.2, dur: 0.2, gain: 0.1, attack: 0.001, wet: 0.2 });
    },
  },
  bossRoar: {
    priority: true,
    throttle: 800,
    duck: 1.2,
    fn: (s) => {
      s.noise({ gain: 0.22, dur: 1.2, attack: 0.08, rate: 0.4, filter: { type: 'lowpass', freq: 520, freqEnd: 180, q: 2 }, tremolo: { rate: 13, depth: 0.7 }, wet: 0.3 });
      return s.tone({ type: 'sawtooth', freq: 62, freqEnd: 44, gain: 0.16, dur: 1.15, attack: 0.08, vibrato: { rate: 8, depth: 60 }, filter: { type: 'lowpass', freq: 380 } });
    },
  },
  bossDefeat: {
    priority: true,
    duck: 3.6,
    fn: (s) => {
      s.pad(['C4', 'E4', 'G4', 'C5', 'E5'].map(hz), { dur: 3.2, gain: 0.16, attack: 0.08, release: 1.6, vowel: true, cutoff: 2400, detune: 9, chorus: 7, wet: 0.6 });
      s.pad(['C3', 'G3'].map(hz), { dur: 3.0, gain: 0.08, attack: 0.05, release: 1.5, cutoff: 900, type: 'triangle', wet: 0.4 });
      s.noise({ gain: 0.22, dur: 2.0, attack: 0.02, rate: 0.35, filter: { type: 'lowpass', freq: 260, freqEnd: 80 }, wet: 0.3 });
      s.tone({ type: 'sine', freq: 90, freqEnd: 30, glide: 1.0, gain: 0.3, dur: 1.2 });
      return Math.max(s.t0 + 3.2, sparkles(s, 14, 1.6, 0.05, 0.1));
    },
  },

  // ------------------------------------------------------------- game flow
  waveStart: {
    priority: true,
    throttle: 500,
    duck: 1.6,
    fn: (s) => {
      // Shofar: a raw, nasal horn — short low blast, then a long rising call.
      const horn = (f0: number, f1: number, at: number, dur: number, gain: number): number => {
        s.tone({ type: 'sawtooth', freq: f0, freqEnd: f1, glide: dur * 0.85, glideLinear: true, at, dur, gain, attack: 0.06, hold: true, release: 0.12, vibrato: { rate: 5.2, depth: 18 }, filter: { type: 'bandpass', freq: 1150, q: 1.6 }, wet: 0.45 });
        return s.tone({ type: 'square', freq: f0 * 2, freqEnd: f1 * 2, glide: dur * 0.85, glideLinear: true, at, dur, gain: gain * 0.25, attack: 0.08, hold: true, release: 0.12, filter: { type: 'lowpass', freq: 1800 }, wet: 0.45 });
      };
      horn(hz('Bb3') * 0.985, hz('Bb3'), 0, 0.34, 0.18);
      return horn(hz('Bb3'), hz('F4') * 1.01, 0.42, 0.95, 0.2);
    },
  },
  waveClear: {
    priority: true,
    duck: 2.2,
    fn: (s) => {
      const seq: [string, number, number][] = [
        ['G4', 0, 0.11],
        ['C5', 0.12, 0.11],
        ['E5', 0.24, 0.11],
        ['G5', 0.36, 0.22],
        ['E5', 0.6, 0.11],
        ['G5', 0.72, 0.8],
      ];
      let end = s.t0;
      for (const [n, at, d] of seq) end = brass(s, hz(n), at, d, 0.07);
      s.pad(['C4', 'E4', 'G4'].map(hz), { at: 0.72, dur: 0.9, gain: 0.07, attack: 0.04, release: 0.5, cutoff: 2200, wet: 0.4 });
      s.tone({ type: 'triangle', freq: hz('C3'), at: 0.72, dur: 0.9, gain: 0.12, hold: true, release: 0.4 });
      return Math.max(end, sparkles(s, 5, 0.5, 0.035, 0.75));
    },
  },
  gameOver: {
    priority: true,
    duck: 4.2,
    fn: (s) => {
      // Gentle descending minor phrase, then a hopeful plagal "Amen" (F -> C).
      const mel: [string, number, number][] = [
        ['A4', 0, 0.42],
        ['G4', 0.42, 0.42],
        ['F4', 0.84, 0.42],
        ['E4', 1.26, 0.8],
      ];
      for (const [n, at, d] of mel) {
        s.bell(hz(n), { at, dur: d + 0.9, gain: 0.08, index: 0.8, wet: 0.5 });
        s.tone({ type: 'sine', freq: hz(n), at, dur: d + 0.05, gain: 0.05, attack: 0.05, hold: true, release: 0.15, vibrato: { rate: 5, depth: 8 }, wet: 0.5 });
      }
      s.pad(['A3', 'C4', 'E4'].map(hz), { dur: 1.3, gain: 0.07, attack: 0.3, release: 0.5, vowel: true, cutoff: 1600, wet: 0.55 });
      s.pad(['F3', 'A3', 'C4', 'F4'].map(hz), { at: 1.3, dur: 1.0, gain: 0.08, attack: 0.15, release: 0.4, vowel: true, cutoff: 1800, wet: 0.55 });
      s.pad(['E3', 'G3', 'C4', 'E4'].map(hz), { at: 2.25, dur: 2.0, gain: 0.09, attack: 0.15, release: 1.2, vowel: true, cutoff: 2000, wet: 0.6 });
      s.tone({ type: 'triangle', freq: hz('F2'), at: 1.3, dur: 0.95, gain: 0.1, hold: true, release: 0.3 });
      return s.tone({ type: 'triangle', freq: hz('C2'), at: 2.25, dur: 2.0, gain: 0.1, hold: true, release: 1.0 });
    },
  },
  newHighScore: {
    priority: true,
    duck: 2.2,
    fn: (s) => {
      let end = s.t0;
      ['C5', 'E5', 'G5', 'C6', 'E6', 'G6', 'C7'].forEach((n, i) => {
        end = s.tone({ type: 'triangle', freq: hz(n), at: i * 0.055, dur: 0.22, gain: 0.08, wet: 0.35, pan: (i - 3) * 0.12 });
      });
      s.pad(['C5', 'E5', 'G5', 'C6'].map(hz), { at: 0.38, dur: 1.2, gain: 0.07, attack: 0.03, release: 0.7, cutoff: 3000, wet: 0.5 });
      brass(s, hz('C5'), 0.38, 1.0, 0.05);
      return Math.max(end, s.t0 + 1.6, sparkles(s, 8, 0.8, 0.04, 0.4));
    },
  },

  allInOffer: {
    priority: true,
    duck: 2,
    fn: (s) => {
      // the quiz's rare offer: a rising call, coins jingling, and a chord left open (Asus): a question
      const mel: [string, number, number][] = [
        ['D5', 0, 0.1],
        ['F#5', 0.11, 0.1],
        ['A5', 0.22, 0.1],
        ['D6', 0.33, 0.18],
        ['C#6', 0.55, 0.1],
        ['D6', 0.66, 0.1],
        ['E6', 0.77, 0.55],
      ];
      let end = s.t0;
      for (const [n, at, d] of mel) {
        s.tone({ type: 'square', freq: hz(n), at, dur: d, gain: 0.035, filter: { type: 'lowpass', freq: 3800 }, wet: 0.25 });
        end = s.tone({ type: 'triangle', freq: hz(n), at, dur: d + 0.08, gain: 0.08, wet: 0.3 });
      }
      for (let i = 0; i < 3; i++) {
        s.tone({ type: 'square', freq: hz('B6'), at: 0.36 + i * 0.09, gain: 0.022, dur: 0.05, filter: { type: 'lowpass', freq: 6500 } });
        s.tone({ type: 'square', freq: hz('E7'), at: 0.405 + i * 0.09, gain: 0.022, dur: 0.07, filter: { type: 'lowpass', freq: 6500 } });
      }
      s.pad(['A4', 'D5', 'E5'].map(hz), { at: 0.77, dur: 0.9, gain: 0.06, attack: 0.04, release: 0.6, cutoff: 2600, wet: 0.45 });
      s.tone({ type: 'triangle', freq: hz('A2'), at: 0.77, dur: 0.9, gain: 0.1, hold: true, release: 0.4 });
      return Math.max(end, s.t0 + 1.7, sparkles(s, 5, 0.6, 0.035, 0.8));
    },
  },

  hardcoreUnlock: {
    priority: true,
    duck: 3.4,
    fn: (s) => {
      // Hardcore unlocked: drums of the trial, a brass call climbing out of D minor, then a crown of
      // D major with bells: everything is won, now the real test begins
      for (let i = 0; i < 4; i++) {
        const at = i < 3 ? i * 0.15 : 0.5;
        s.tone({ type: 'sine', freq: hz('D3'), freqEnd: hz('D2'), glide: 0.12, at, dur: 0.22, gain: i < 3 ? 0.14 : 0.2, wet: 0.2 });
        s.noise({ at, dur: 0.08, gain: 0.05, rate: 0.5, filter: { type: 'lowpass', freq: 900 }, wet: 0.2 });
      }
      const call: [string, number, number][] = [
        ['D4', 0.5, 0.16],
        ['A4', 0.68, 0.16],
        ['D5', 0.86, 0.34],
        ['C5', 1.22, 0.14],
        ['D5', 1.38, 0.14],
        ['F5', 1.54, 0.34],
        ['E5', 1.9, 0.14],
        ['F#5', 2.06, 0.14],
        ['A5', 2.22, 1.1],
      ];
      let end = s.t0;
      for (const [n, at, d] of call) {
        end = brass(s, hz(n), at, d, 0.045, 0.4);
        s.tone({ type: 'triangle', freq: hz(n), at, dur: d + 0.06, gain: 0.05, wet: 0.35 });
      }
      s.pad(['D4', 'F4', 'A4'].map(hz), { at: 0.5, dur: 1.6, gain: 0.045, attack: 0.2, release: 0.3, vowel: true, cutoff: 1400, wet: 0.5 });
      s.pad(['D4', 'F#4', 'A4', 'D5'].map(hz), { at: 2.22, dur: 1.6, gain: 0.08, attack: 0.04, release: 1.1, cutoff: 3200, wet: 0.6 });
      s.tone({ type: 'triangle', freq: hz('D2'), at: 2.22, dur: 1.6, gain: 0.12, hold: true, release: 0.9 });
      for (const [n, at] of [['D6', 2.22], ['F#6', 2.34], ['A6', 2.46], ['D7', 2.58]] as [string, number][]) {
        s.bell(hz(n), { at, dur: 1.2, gain: 0.05, index: 0.9, wet: 0.55 });
      }
      return Math.max(end, s.t0 + 3.9, sparkles(s, 12, 1.2, 0.04, 2.3));
    },
  },

  trophy: {
    priority: true,
    duck: 1.2,
    fn: (s) => {
      // an achievement: a quick climb of bells (G, C, E, G) that lands on a bright C chord, a soft
      // low C under it, a high bell ringing on, and a little glitter
      const steps: [string, number][] = [
        ['G5', 0],
        ['C6', 0.075],
        ['E6', 0.15],
        ['G6', 0.225],
      ];
      for (const [n, at] of steps) s.bell(hz(n), { at, dur: 0.45, gain: 0.07, index: 0.7, wet: 0.4, pan: (at - 0.11) * 3 });
      s.pad(['C5', 'E5', 'G5', 'D6'].map(hz), { at: 0.3, dur: 0.95, gain: 0.05, attack: 0.02, release: 0.7, cutoff: 4200, wet: 0.55 });
      s.tone({ type: 'triangle', freq: hz('C4'), at: 0.3, dur: 0.7, gain: 0.09, release: 0.5 });
      const end = s.bell(hz('C7'), { at: 0.3, dur: 1.1, gain: 0.055, index: 0.9, wet: 0.6 });
      return Math.max(end, sparkles(s, 7, 0.55, 0.03, 0.34));
    },
  },

  // ---------------------------------------------------------------------- UI
  uiTap: {
    throttle: 30,
    fn: (s) => {
      s.tone({ type: 'sine', freq: 1250, freqEnd: 900, gain: 0.06, dur: 0.04 });
      return s.noise({ gain: 0.02, dur: 0.02, filter: { type: 'highpass', freq: 4000 } });
    },
  },
  uiOpen: {
    throttle: 80,
    fn: (s) => {
      s.noise({ gain: 0.05, dur: 0.28, attack: 0.06, filter: { type: 'bandpass', freq: 500, freqEnd: 2400, q: 0.9 }, wet: 0.25 });
      return s.tone({ type: 'sine', freq: 520, freqEnd: 880, gain: 0.04, dur: 0.22, attack: 0.03, wet: 0.3 });
    },
  },
  uiBuy: {
    priority: true,
    throttle: 60,
    fn: (s) => {
      s.bell(hz('E6'), { dur: 0.7, gain: 0.1, wet: 0.4 });
      s.bell(hz('B6'), { at: 0.07, dur: 0.7, gain: 0.08, wet: 0.4 });
      s.tone({ type: 'square', freq: hz('B5'), gain: 0.03, dur: 0.06, filter: { type: 'lowpass', freq: 6000 } });
      return Math.max(s.t0 + 0.8, sparkles(s, 5, 0.35, 0.035, 0.1));
    },
  },

  // ------------------------------------------------------- weapon blasts
  seedBlast: {
    throttle: 60,
    fn: (s) => {
      // a seed pops: a soft thump with a crackle
      s.noise({ gain: 0.09, dur: 0.16, attack: 0.002, filter: { type: 'lowpass', freq: 2200, freqEnd: 300, glide: 0.14 }, wet: 0.15 });
      return s.tone({ type: 'sine', freq: rnd(150, 180), freqEnd: 60, glide: 0.12, gain: 0.14, dur: 0.16 });
    },
  },
  holyBlast: {
    priority: true,
    duck: 0.6,
    fn: (s) => {
      // the Glory Orb bursts: a deep boom crowned with a bright chord
      s.noise({ gain: 0.26, dur: 0.7, attack: 0.005, filter: { type: 'lowpass', freq: 2600, freqEnd: 160, glide: 0.6 }, wet: 0.35 });
      s.tone({ type: 'sine', freq: 95, freqEnd: 38, glide: 0.5, gain: 0.32, dur: 0.6 });
      s.pad(['D5', 'A5', 'D6'].map(hz), { at: 0.03, dur: 0.8, gain: 0.06, attack: 0.02, release: 0.5, cutoff: 4000, wet: 0.5 });
      return s.t0 + 0.9;
    },
  },
  // ------------------------------------------------------------- specials
  specialJar: {
    priority: true,
    duck: 0.9,
    fn: (s) => {
      // oil poured out in a few rising glugs, then the lamp flares up warm
      for (let i = 0; i < 4; i++) {
        s.tone({ type: 'sine', at: i * 0.08, freq: 260 + i * 70, freqEnd: 420 + i * 90, glide: 0.06, gain: 0.12, dur: 0.09, attack: 0.005, wet: 0.25 });
      }
      s.pad(['D4', 'F#4', 'A4', 'D5'].map(hz), { at: 0.3, dur: 0.9, gain: 0.08, attack: 0.08, release: 0.5, cutoff: 2600, wet: 0.5 });
      return Math.max(s.t0 + 1.2, sparkles(s, 5, 0.5, 0.08, 0.35));
    },
  },
  specialTower: {
    priority: true,
    duck: 1.2,
    fn: (s) => {
      // stone walls rising around the Dove, crowned with a bright chord
      s.noise({ gain: 0.16, dur: 0.5, attack: 0.02, filter: { type: 'lowpass', freq: 420, freqEnd: 120, glide: 0.45 }, wet: 0.3 });
      s.tone({ type: 'sine', freq: 70, freqEnd: 45, glide: 0.4, gain: 0.25, dur: 0.5 });
      s.pad(['G4', 'B4', 'D5', 'G5'].map(hz), { at: 0.08, dur: 1.2, gain: 0.09, attack: 0.05, release: 0.6, cutoff: 3200, wet: 0.5 });
      return Math.max(s.t0 + 1.3, sparkles(s, 6, 0.6, 0.04, 0.1));
    },
  },
  specialFire: {
    priority: true,
    duck: 1.6,
    fn: (s) => {
      // a rushing fall of fire, then the roar of the strike
      s.noise({ gain: 0.2, dur: 0.45, attack: 0.25, filter: { type: 'bandpass', freq: 4500, freqEnd: 500, glide: 0.4, q: 0.8 }, wet: 0.3 });
      s.noise({ at: 0.35, gain: 0.3, dur: 1.1, attack: 0.01, filter: { type: 'lowpass', freq: 1800, freqEnd: 200, glide: 0.9 }, wet: 0.35 });
      s.tone({ type: 'sine', at: 0.35, freq: 110, freqEnd: 32, glide: 0.8, gain: 0.32, dur: 0.9 });
      brass(s, hz('D4'), 0.38, 0.5, 0.06, 0.4);
      return brass(s, hz('A4'), 0.38, 0.7, 0.05, 0.4);
    },
  },
  specialSamson: {
    priority: true,
    duck: 1.0,
    fn: (s) => {
      // a heavy, rising growl of strength
      s.tone({ type: 'sawtooth', freq: 55, freqEnd: 110, glide: 0.5, gain: 0.12, dur: 0.6, hold: true, release: 0.2, filter: { type: 'lowpass', freq: 400, freqEnd: 1600, glide: 0.5 }, wet: 0.2 });
      s.noise({ gain: 0.12, dur: 0.35, attack: 0.02, filter: { type: 'bandpass', freq: 300, freqEnd: 900, q: 1 }, wet: 0.2 });
      brass(s, hz('D4'), 0.3, 0.18, 0.07);
      return brass(s, hz('G4'), 0.48, 0.5, 0.08);
    },
  },
  specialMirror: {
    priority: true,
    duck: 1.0,
    fn: (s) => {
      // two voices answering each other from left and right
      s.bell(hz('E6'), { dur: 0.6, gain: 0.08, pan: -0.6, wet: 0.45 });
      s.bell(hz('E6'), { at: 0.12, dur: 0.6, gain: 0.08, pan: 0.6, wet: 0.45 });
      s.bell(hz('B6'), { at: 0.24, dur: 0.7, gain: 0.07, pan: -0.6, wet: 0.45 });
      return s.bell(hz('B6'), { at: 0.36, dur: 0.9, gain: 0.07, pan: 0.6, wet: 0.45 });
    },
  },
  uiDeny: {
    throttle: 120,
    fn: (s) => {
      s.tone({ type: 'square', freq: 110, gain: 0.05, dur: 0.2, hold: true, release: 0.05, filter: { type: 'lowpass', freq: 600 } });
      return s.tone({ type: 'square', freq: 116.5, gain: 0.05, dur: 0.2, hold: true, release: 0.05, filter: { type: 'lowpass', freq: 600 } });
    },
  },
};
