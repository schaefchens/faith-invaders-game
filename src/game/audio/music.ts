/**
 * Procedural music: a lookahead step sequencer plus four tracks.
 *
 *  - title : "Amazing Grace" (New Britain, public domain), G major, 3/4
 *  - shop  : original calm music-box piece in F major
 *  - game  : original heroic D-minor track with intensity layers
 *  - boss  : original dark, driving E-phrygian track
 *  Chapter tracks (one per 5-wave chapter, all original):
 *  - wilderness : E Phrygian dominant (Hijaz), hand drums, oud-like plucks, ney-style flute
 *  - sea        : A minor, rolling harp arpeggios and swelling pads
 *  - sinai      : C minor, ostinato bass, brass stabs, timpani
 *  - zion       : E major, bright bells and choir, uplifting
 */
import { Synth, clamp, disconnectAll, hz, midi, mtof } from './synth';
import type { Dest, Shared } from './synth';
import type { MelodyOnset } from '../core/cheats';

export type MusicTrack = 'title' | 'game' | 'boss' | 'shop' | 'wilderness' | 'sea' | 'sinai' | 'zion' | 'none';

const LOOKAHEAD = 0.15;
const TICK_MS = 25;
const FADE = 0.8;

interface StepCtx {
  /** Absolute time of this step (also `t0` of every layer synth). */
  t: number;
  /** Seconds per step. */
  sd: number;
  /** Seconds per beat. */
  beat: number;
  step: number;
  loop: number;
  /** Layer synths; null when the layer is silent. */
  L: Record<string, Synth | null>;
}

interface TrackDef {
  bpm: number;
  /** Steps per beat. */
  spb: number;
  /** Steps per loop. */
  steps: number;
  /** First step when the track starts. */
  start?: number;
  layers: string[];
  levels?: (intensity: number) => Record<string, number>;
  /**
   * Where a melody note starts (for tapping along): 'note', or 'grace' for a short ornament note
   * (sung on the same syllable, so a tap may skip it).
   */
  melody?: (step: number) => 'note' | 'grace' | null;
  onStep(c: StepCtx): void;
}

// ------------------------------------------------------------------ helpers

const PC: Record<string, number> = {
  C: 0, 'C#': 1, Db: 1, D: 2, 'D#': 3, Eb: 3, E: 4, F: 5, 'F#': 6, Gb: 6, G: 7, 'G#': 8, Ab: 8, A: 9, 'A#': 10, Bb: 10, B: 11,
};

interface Chord {
  /** Root as MIDI note in A3..G#4. */
  root: number;
  /** Semitone offsets (triad, +7th when given). */
  tones: number[];
}

function chord(name: string): Chord {
  const m = /^([A-G][#b]?)(m?)(7?)$/.exec(name);
  if (!m) return { root: 57, tones: [0, 4, 7] };
  const pc = PC[m[1]] ?? 9;
  const tones = m[2] === 'm' ? [0, 3, 7] : [0, 4, 7];
  if (m[3]) tones.push(10);
  return { root: 57 + ((pc - 9 + 12) % 12), tones };
}

type Mel = [string | null, number][];

interface NoteEv {
  f: number;
  beats: number;
}

function buildMelody(mel: Mel, spb: number, startBeat: number, steps: number): Map<number, NoteEv> {
  const map = new Map<number, NoteEv>();
  let pos = startBeat;
  for (const [n, b] of mel) {
    if (n) {
      const step = ((Math.round(pos * spb) % steps) + steps) % steps;
      map.set(step, { f: hz(n), beats: b });
    }
    pos += b;
  }
  return map;
}

// -------------------------------------------------------------- instruments

function choir(s: Synth, notes: number[], dur: number, gain: number): void {
  s.pad(notes.map(mtof), { dur, gain, attack: 0.55, release: 0.9, vowel: true, cutoff: 1700, detune: 9, chorus: 6, wet: 0.6 });
}

function strings(
  s: Synth,
  notes: number[],
  dur: number,
  gain: number,
  opts: { attack?: number; tremolo?: { rate: number; depth: number }; cutoff?: number } = {},
): void {
  s.pad(notes.map(mtof), {
    dur,
    gain,
    attack: opts.attack ?? 0.25,
    release: 0.5,
    cutoff: opts.cutoff ?? 1500,
    detune: 8,
    chorus: 5,
    wet: 0.45,
    tremolo: opts.tremolo,
  });
}

function celesta(s: Synth, f: number, dur: number, gain: number, pan = 0): void {
  s.bell(f, { dur, gain, ratio: 4, index: 1.1, indexEnd: 0.03, wet: 0.5, pan });
  s.tone({ type: 'sine', freq: f * 2, gain: gain * 0.12, dur: dur * 0.35, wet: 0.5, pan });
}

function flute(s: Synth, f: number, dur: number, gain: number): void {
  s.tone({ type: 'sine', freq: f, dur, gain, attack: 0.07, hold: true, release: Math.min(0.25, dur * 0.4), vibrato: { rate: 5, depth: 9 }, wet: 0.5 });
}

function musicBox(s: Synth, f: number, dur: number, gain: number, pan: number): void {
  s.tone({ type: 'sine', freq: f, gain, dur, attack: 0.002, wet: 0.45, pan });
  s.tone({ type: 'sine', freq: f * 4.02, gain: gain * 0.18, dur: dur * 0.22, attack: 0.001, wet: 0.45, pan });
}

function harp(s: Synth, f: number, dur: number, gain: number, pan: number): void {
  s.tone({ type: 'triangle', freq: f, gain, dur, attack: 0.004, filter: { type: 'lowpass', freq: Math.min(12000, f * 6), freqEnd: f * 1.5, glide: dur * 0.6 }, wet: 0.4, pan });
}

function softBass(s: Synth, f: number, dur: number, gain: number): void {
  s.tone({ type: 'triangle', freq: f, dur, gain, attack: 0.03, hold: true, release: Math.min(0.4, dur * 0.3), filter: { type: 'lowpass', freq: 500 } });
}

function pulseBass(s: Synth, f: number, dur: number, gain: number, q = 3): void {
  s.tone({ type: 'sawtooth', freq: f, dur, gain, attack: 0.004, filter: { type: 'lowpass', freq: 1500, freqEnd: 240, glide: dur * 0.9, q } });
}

function arpSynth(s: Synth, f: number, dur: number, gain: number, pan: number): void {
  s.tone({ type: 'square', freq: f, dur, gain, attack: 0.003, filter: { type: 'lowpass', freq: 3200, freqEnd: 900, glide: dur }, pan, wet: 0.22 });
}

function lead(s: Synth, f: number, dur: number, gain: number): void {
  const vibrato = dur > 0.25 ? { rate: 5.5, depth: 14 } : undefined;
  const release = Math.min(0.12, dur * 0.3);
  s.tone({ type: 'sawtooth', freq: f, dur, gain, attack: 0.012, hold: true, release, vibrato, detune: -5, filter: { type: 'lowpass', freq: 2600, q: 1.2 }, wet: 0.28 });
  s.tone({ type: 'square', freq: f, dur, gain: gain * 0.55, attack: 0.012, hold: true, release, vibrato, detune: 6, filter: { type: 'lowpass', freq: 2200 }, wet: 0.28 });
}

function kick(s: Synth, gain: number): void {
  s.tone({ type: 'sine', freq: 155, freqEnd: 42, glide: 0.12, gain, dur: 0.34, attack: 0.002 });
  s.tone({ type: 'triangle', freq: 1100, freqEnd: 220, gain: gain * 0.12, dur: 0.025, attack: 0.001 });
}

function snare(s: Synth, gain: number): void {
  s.noise({ gain, dur: 0.17, attack: 0.001, filter: { type: 'bandpass', freq: 1900, q: 0.8 }, wet: 0.18 });
  s.tone({ type: 'triangle', freq: 205, freqEnd: 150, gain: gain * 0.6, dur: 0.09, attack: 0.001 });
}

function hat(s: Synth, gain: number, open = false, pan = 0.25): void {
  s.noise({ gain, dur: open ? 0.2 : 0.035, attack: 0.001, filter: { type: 'highpass', freq: 7600 }, pan });
}

function crash(s: Synth, gain: number): void {
  s.noise({ gain, dur: 1.4, attack: 0.002, filter: { type: 'highpass', freq: 5200 }, wet: 0.3, pan: -0.2 });
}

function tom(s: Synth, f: number, gain: number): void {
  s.tone({ type: 'sine', freq: f, freqEnd: f * 0.55, glide: 0.25, gain, dur: 0.36, attack: 0.002, wet: 0.15 });
  s.noise({ gain: gain * 0.18, dur: 0.05, filter: { type: 'lowpass', freq: 1400 } });
}

function stab(s: Synth, notes: number[], gain: number): void {
  s.pad(notes.map(mtof), { dur: 0.42, gain, attack: 0.005, release: 0.3, cutoff: 3200, cutoffEnd: 450, detune: 12, wet: 0.35 });
}

// ------------------------------------------------------- title: Amazing Grace

const AG_STEPS = 96; // 16 bars of 3/4 in eighth notes
const AG_MEL: Mel = [
  ['D4', 1], // pickup
  ['G4', 2], ['B4', 0.5], ['G4', 0.5], ['B4', 2], ['A4', 1], ['G4', 2], ['E4', 1], ['D4', 2], ['D4', 1],
  ['G4', 2], ['B4', 0.5], ['G4', 0.5], ['B4', 2], ['A4', 1], ['D5', 5], ['B4', 0.5], ['D5', 0.5],
  ['D5', 2], ['B4', 0.5], ['G4', 0.5], ['B4', 2], ['A4', 1], ['G4', 2], ['E4', 1], ['D4', 2], ['D4', 1],
  ['G4', 2], ['B4', 0.5], ['G4', 0.5], ['B4', 2], ['A4', 1], ['G4', 5],
];
const AG = buildMelody(AG_MEL, 2, -1, AG_STEPS);
const AG_VOICING: Record<string, number[]> = {
  G: ['G3', 'B3', 'D4', 'G4'].map(midi),
  G7: ['G3', 'B3', 'D4', 'F4'].map(midi),
  C: ['G3', 'C4', 'E4', 'G4'].map(midi),
  Em: ['G3', 'B3', 'E4'].map(midi),
  D: ['F#3', 'A3', 'D4'].map(midi),
  D7: ['F#3', 'A3', 'C4', 'D4'].map(midi),
};
const AG_BARS = ['G', 'G7', 'C', 'G', 'G', 'Em', 'D', 'D7', 'G', 'G7', 'C', 'G', 'Em', 'D', 'G', 'G'];
const AG_BASS = ['G2', 'G2', 'C3', 'G2', 'G2', 'E2', 'D2', 'D2', 'G2', 'G2', 'C3', 'G2', 'E2', 'D2', 'G2', 'G2'].map(hz);
const AG_HARP = [0, 1, 2, 3, 2, 1];

const TITLE: TrackDef = {
  bpm: 68,
  spb: 2,
  steps: AG_STEPS,
  start: 90, // last bar: a soft G chord, then the pickup
  layers: ['main'],
  melody: (step) => {
    const ev = AG.get(step);
    return ev ? (ev.beats <= 0.5 ? 'grace' : 'note') : null;
  },
  onStep(c) {
    const s = c.L.main;
    if (!s) return;
    const bar = Math.floor(c.step / 6);
    const inBar = c.step % 6;
    const voicing = AG_VOICING[AG_BARS[bar]];
    if (inBar === 0) {
      const barDur = 6 * c.sd;
      choir(s, voicing, barDur + 0.7, 0.065);
      softBass(s, AG_BASS[bar], barDur * 0.98, 0.11);
    }
    const ev = AG.get(c.step);
    if (ev) {
      celesta(s, ev.f, Math.max(1.4, ev.beats * c.beat * 1.7), 0.11);
      flute(s, ev.f, ev.beats * c.beat * 0.98, 0.035);
    }
    // every second full pass: a soft harp arpeggio
    if (c.loop >= 2 && c.loop % 2 === 0) {
      const n = voicing[AG_HARP[inBar] % voicing.length] + 12;
      harp(s, mtof(n), 1.1, 0.03, inBar % 2 ? 0.35 : -0.35);
    }
  },
};

// ------------------------------------------------------ shop: "Sanctuary"

const SHOP_BARS = ['F', 'Dm', 'Bb', 'C', 'F', 'Am', 'Bb', 'C'];
const SHOP_PAD: Record<string, number[]> = {
  F: ['F3', 'A3', 'C4'].map(midi),
  Dm: ['F3', 'A3', 'D4'].map(midi),
  Bb: ['F3', 'Bb3', 'D4'].map(midi),
  C: ['E3', 'G3', 'C4'].map(midi),
  Am: ['E3', 'A3', 'C4'].map(midi),
};
const SHOP_ARP: Record<string, number[]> = {
  F: ['F4', 'C5', 'F5', 'A5', 'C6'].map(hz),
  Dm: ['D4', 'A4', 'D5', 'F5', 'A5'].map(hz),
  Bb: ['Bb3', 'F4', 'Bb4', 'D5', 'F5'].map(hz),
  C: ['C4', 'G4', 'C5', 'E5', 'G5'].map(hz),
  Am: ['A3', 'E4', 'A4', 'C5', 'E5'].map(hz),
};
const SHOP_BASS = ['F2', 'D2', 'Bb1', 'C2', 'F2', 'A1', 'Bb1', 'C2'].map(hz);
const SHOP_PAT = [0, 1, 2, 3, 4, 3, 2, 1];
const SHOP_MEL: Mel = [
  ['A5', 2], ['C6', 2], ['D6', 3], ['C6', 1], ['Bb5', 2], ['A5', 1], ['G5', 1], ['G5', 4],
  ['A5', 2], ['C6', 2], ['E6', 3], ['D6', 1], ['D6', 2], ['C6', 1], ['Bb5', 1], ['C6', 4],
];
const SHOP_M = buildMelody(SHOP_MEL, 2, 0, 64);

const SHOP: TrackDef = {
  bpm: 80,
  spb: 2,
  steps: 64,
  layers: ['main'],
  onStep(c) {
    const s = c.L.main;
    if (!s) return;
    const bar = c.step >> 3;
    const inBar = c.step & 7;
    const name = SHOP_BARS[bar];
    if (inBar === 0) {
      const barDur = 8 * c.sd;
      strings(s, SHOP_PAD[name], barDur + 0.5, 0.035, { attack: 0.6, cutoff: 1300 });
      softBass(s, SHOP_BASS[bar], barDur * 0.95, 0.09);
    }
    musicBox(s, SHOP_ARP[name][SHOP_PAT[inBar]], 1.0, 0.045, inBar % 2 ? 0.3 : -0.3);
    if (c.loop % 2 === 1) {
      const ev = SHOP_M.get(c.step);
      if (ev) {
        celesta(s, ev.f, Math.max(1.5, ev.beats * c.beat * 1.5), 0.06);
        flute(s, ev.f / 2, ev.beats * c.beat * 0.95, 0.03);
      }
    }
  },
};

// ------------------------------------------------- game: original, D minor

const GAME_BARS = ['Dm', 'Bb', 'F', 'C', 'Dm', 'Bb', 'F', 'C', 'Bb', 'C', 'Am', 'Dm', 'Bb', 'C', 'A', 'A'].map(chord);
const GAME_MEL: Mel = [
  // A
  ['D5', 1.5], ['A4', 0.5], ['D5', 0.5], ['E5', 0.5], ['F5', 1],
  ['G5', 1], ['F5', 0.5], ['E5', 0.5], ['D5', 2],
  ['C5', 1.5], ['A4', 0.5], ['C5', 0.5], ['D5', 0.5], ['E5', 1],
  ['F5', 1], ['E5', 0.5], ['D5', 0.5], ['E5', 2],
  ['D5', 1.5], ['A4', 0.5], ['D5', 0.5], ['E5', 0.5], ['F5', 1],
  ['G5', 1], ['A5', 0.5], ['Bb5', 0.5], ['A5', 1], ['G5', 1],
  ['A5', 1.5], ['G5', 0.5], ['F5', 1], ['C5', 1],
  ['E5', 2], ['G5', 2],
  // B
  ['F5', 1], ['D5', 0.5], ['F5', 0.5], ['Bb5', 2],
  ['A5', 1], ['G5', 0.5], ['E5', 0.5], ['G5', 2],
  ['A5', 1], ['E5', 0.5], ['A5', 0.5], ['C6', 2],
  ['D6', 1.5], ['C6', 0.5], ['A5', 1], ['F5', 1],
  ['Bb5', 1], ['A5', 0.5], ['G5', 0.5], ['F5', 1], ['D5', 1],
  ['E5', 1], ['G5', 0.5], ['C6', 0.5], ['Bb5', 1], ['G5', 1],
  ['A5', 1.5], ['G5', 0.5], ['F5', 0.5], ['E5', 0.5], ['C#5', 1],
  ['E5', 2], ['C#5', 1], ['A4', 1],
];
const GAME_M = buildMelody(GAME_MEL, 4, 0, 256);
const GAME_ARP = [0, 1, 2, 3, 4, 3, 2, 1, 0, 2, 3, 4, 3, 2, 1, 2];
const GAME_BASS = [0, 0, 12, 0, 0, 0, 12, 7];

const GAME: TrackDef = {
  bpm: 126,
  spb: 4,
  steps: 256,
  layers: ['base', 'drums', 'lead'],
  levels: (i) => ({ base: 1, drums: i >= 0.35 ? 1 : 0, lead: i >= 0.7 ? 1 : 0 }),
  onStep(c) {
    const bar = c.step >> 4;
    const st = c.step & 15;
    const ch = GAME_BARS[bar];
    const arpTones = [ch.tones[0], ch.tones[1], ch.tones[2], 12, 12 + ch.tones[1]];

    const b = c.L.base;
    if (b) {
      if (st === 0) strings(b, ch.tones.map((x) => ch.root - 12 + x), 16 * c.sd + 0.3, 0.035);
      if (st % 2 === 0) pulseBass(b, mtof(ch.root - 24 + GAME_BASS[st >> 1]), c.sd * 1.8, 0.11);
      arpSynth(b, mtof(ch.root + arpTones[GAME_ARP[st]]), c.sd * 1.6, 0.028, st % 2 ? 0.3 : -0.3);
      if (st === 14 && bar % 4 === 3) hat(b, 0.02, true);
      else hat(b, st % 4 === 2 ? 0.03 : 0.011);
    }

    const d = c.L.drums;
    if (d) {
      if (st === 0 || st === 8 || (st === 10 && bar % 4 === 3) || (st === 14 && bar % 2 === 1)) kick(d, 0.42);
      if (st === 4 || st === 12) snare(d, 0.14);
      if (bar === 15 && st >= 13) snare(d, 0.06 + (st - 13) * 0.03);
      if (st === 0 && (bar === 0 || bar === 8)) crash(d, 0.05);
    }

    const l = c.L.lead;
    if (l) {
      const ev = GAME_M.get(c.step);
      if (ev) lead(l, ev.f, ev.beats * c.beat * 0.92, 0.045);
      if (st === 0 || st === 8) {
        const f = mtof(ch.root + 12 + (st === 0 ? ch.tones[1] : ch.tones[2]));
        l.bell(f, { dur: 1.2, gain: 0.025, ratio: 3.5, index: 0.6, wet: 0.5, pan: st === 0 ? -0.4 : 0.4 });
      }
    }
  },
};

// ----------------------------------------------- boss: original, E phrygian

const BOSS_BARS = ['Em', 'F', 'Em', 'D', 'Em', 'F', 'G', 'B'].map(chord);
const BOSS_BASS = [0, 0, 12, 0, 0, 12, 0, 0, 0, 0, 12, 0, 7, 12, 0, 1];
const BOSS_HI = ['E5', 'F5', 'E5', 'D5', 'E5', 'F5', 'G5', 'F#5'].map(midi);

const BOSS: TrackDef = {
  bpm: 140,
  spb: 4,
  steps: 128,
  layers: ['main'],
  onStep(c) {
    const s = c.L.main;
    if (!s) return;
    const bar = c.step >> 4;
    const st = c.step & 15;
    const ch = BOSS_BARS[bar];

    s.tone({ type: 'sawtooth', freq: mtof(ch.root - 24 + BOSS_BASS[st]), dur: c.sd * 0.9, gain: 0.085, attack: 0.003, filter: { type: 'lowpass', freq: 1100, freqEnd: 220, q: 5 } });

    if (st === 0) {
      strings(s, ch.tones.map((x) => ch.root - 12 + x).concat([ch.root]), 16 * c.sd + 0.2, 0.045, {
        attack: 0.08,
        tremolo: { rate: 1 / c.sd, depth: 0.5 },
        cutoff: 1800,
      });
      if (c.loop % 2 === 1) choir(s, [BOSS_HI[bar]], 16 * c.sd + 0.3, 0.05);
    }
    if ((st === 0 && bar % 2 === 0) || (bar === 7 && (st === 6 || st === 12))) {
      stab(s, ch.tones.map((x) => ch.root + x), 0.06);
    }

    if (st === 0 || st === 8 || st === 11) kick(s, 0.45);
    if (st === 4 || st === 12) snare(s, 0.15);
    if (st === 6) tom(s, 110, 0.22);
    if (st === 14) tom(s, 150, 0.2);
    if (st === 15) tom(s, 190, 0.2);
    hat(s, st % 2 ? 0.01 : 0.022, false, -0.2);
  },
};


// ------------------------------------------------- chapter tracks (original)

/** Same layering as GAME: base always, drums from 0.35, lead from 0.7 intensity. */
const LAYERED = (i: number): Record<string, number> => ({ base: 1, drums: i >= 0.35 ? 1 : 0, lead: i >= 0.7 ? 1 : 0 });

function oud(s: Synth, f: number, dur: number, gain: number, pan: number): void {
  // plucked, slightly bent-in string
  s.tone({ type: 'sawtooth', freq: f * 1.025, freqEnd: f, glide: 0.035, gain, dur, attack: 0.003, filter: { type: 'lowpass', freq: 2600, freqEnd: 650, glide: dur * 0.7, q: 2 }, wet: 0.3, pan });
  s.tone({ type: 'triangle', freq: f * 2, gain: gain * 0.35, dur: dur * 0.5, attack: 0.002, wet: 0.3, pan });
}

function ney(s: Synth, f: number, dur: number, gain: number): void {
  s.tone({ type: 'sine', freq: f, dur, gain, attack: 0.08, hold: true, release: Math.min(0.3, dur * 0.4), vibrato: { rate: 5.2, depth: 16 }, wet: 0.55 });
  s.tone({ type: 'triangle', freq: f, dur, gain: gain * 0.25, attack: 0.1, hold: true, release: Math.min(0.3, dur * 0.4), vibrato: { rate: 5.2, depth: 16 }, filter: { type: 'lowpass', freq: f * 3 }, wet: 0.55 });
  s.noise({ dur, gain: gain * 0.18, attack: 0.06, hold: true, release: 0.2, filter: { type: 'bandpass', freq: f * 2, q: 3 }, wet: 0.4 });
}

function doum(s: Synth, gain: number): void {
  s.tone({ type: 'sine', freq: 105, freqEnd: 62, glide: 0.18, gain, dur: 0.42, attack: 0.002, wet: 0.12 });
}

function tek(s: Synth, gain: number, pan = 0.15): void {
  s.noise({ gain, dur: 0.06, attack: 0.001, filter: { type: 'bandpass', freq: 3400, q: 1.4 }, pan, wet: 0.15 });
  s.tone({ type: 'triangle', freq: 620, freqEnd: 420, glide: 0.04, gain: gain * 0.5, dur: 0.05, attack: 0.001, pan });
}

function timpani(s: Synth, f: number, gain: number): void {
  s.tone({ type: 'sine', freq: f * 1.06, freqEnd: f, glide: 0.08, gain, dur: 1.1, attack: 0.003, wet: 0.3 });
  s.tone({ type: 'triangle', freq: f * 1.5, gain: gain * 0.2, dur: 0.5, attack: 0.003, wet: 0.3 });
  s.noise({ gain: gain * 0.12, dur: 0.08, filter: { type: 'lowpass', freq: 900 } });
}

function brass(s: Synth, notes: number[], dur: number, gain: number): void {
  s.pad(notes.map(mtof), { type: 'sawtooth', dur, gain, attack: 0.03, release: 0.2, cutoff: 2400, cutoffEnd: 700, detune: 10, wet: 0.3 });
}

// ---- II · The Wilderness — E Phrygian dominant, 108 BPM, maqsum rhythm

const WILD_BARS = ['E', 'E', 'F', 'E', 'Am', 'G', 'F', 'E'].map(chord);
const WILD_MEL: Mel = [
  ['B4', 1], ['C5', 0.5], ['B4', 0.5], ['G#4', 1], ['F4', 0.5], ['E4', 0.5],
  ['F4', 0.5], ['G#4', 0.5], ['A4', 0.5], ['B4', 0.5], ['C5', 1.5], ['B4', 0.5],
  ['A4', 1], ['C5', 1], ['B4', 0.5], ['A4', 0.5], ['G#4', 1],
  ['F4', 1], ['E4', 3],
  ['E5', 1], ['D5', 0.5], ['C5', 0.5], ['B4', 1], ['A4', 1],
  ['D5', 1], ['C5', 0.5], ['B4', 0.5], ['A4', 1], ['G4', 1],
  ['C5', 1], ['B4', 0.5], ['A4', 0.5], ['G#4', 1], ['A4', 0.5], ['G#4', 0.5],
  ['F4', 0.5], ['G#4', 0.5], ['F4', 0.5], ['E4', 0.5], ['E4', 2],
];
const WILD_M = buildMelody(WILD_MEL, 4, 0, 128);
const HIJAZ = [0, 1, 4, 1, 7, 4, 1, 0];

const WILDERNESS: TrackDef = {
  bpm: 108,
  spb: 4,
  steps: 128,
  layers: ['base', 'drums', 'lead'],
  levels: LAYERED,
  onStep(c) {
    const bar = c.step >> 4;
    const st = c.step & 15;
    const ch = WILD_BARS[bar];
    const b = c.L.base;
    if (b) {
      if (st === 0 && bar % 4 === 0) {
        // desert drone: low E and B
        strings(b, [midi('E2'), midi('B2'), midi('E3')], 64 * c.sd + 0.5, 0.03, { attack: 1.2, cutoff: 900 });
      }
      if (st === 0) strings(b, ch.tones.map((x) => ch.root + x), 16 * c.sd + 0.2, 0.018, { attack: 0.4, cutoff: 1300 });
      if (st % 2 === 0) {
        const i = st >> 1;
        const tonic = bar === 0 || bar === 1 || bar === 3 || bar === 7;
        const off = tonic ? HIJAZ[i] : [0, ch.tones[1], ch.tones[2], ch.tones[1], 12, ch.tones[2], ch.tones[1], 0][i];
        oud(b, mtof(ch.root + off), c.sd * 2.6, 0.04, i % 2 ? 0.25 : -0.25);
      }
      if (st === 0 || st === 8) softBass(b, mtof(ch.root - 24), c.sd * 7, 0.1);
    }
    const d = c.L.drums;
    if (d) {
      // maqsum: DUM tek - tek DUM - tek -
      if (st === 0 || st === 8) doum(d, 0.36);
      if (st === 2 || st === 6 || st === 12) tek(d, 0.07, st === 6 ? -0.2 : 0.2);
      if (st === 10 || st === 14) tek(d, 0.035, -0.1);
      if (st % 2 === 1) hat(d, 0.012, false, 0.35);
      if (bar === 7 && st >= 12) tek(d, 0.03 + (st - 12) * 0.015);
    }
    const l = c.L.lead;
    if (l) {
      const ev = WILD_M.get(c.step);
      if (ev) ney(l, ev.f, ev.beats * c.beat * 0.95, 0.05);
    }
  },
};

// ---- III · The Red Sea — A minor, 132 BPM, rolling arpeggios

const SEA_BARS = ['Am', 'F', 'C', 'G', 'Am', 'F', 'C', 'E', 'F', 'G', 'Am', 'Am', 'F', 'G', 'E', 'E'].map(chord);
const SEA_MEL: Mel = [
  ['E5', 2], ['A5', 1], ['B5', 1],
  ['C6', 2], ['B5', 1], ['A5', 1],
  ['G5', 2], ['E5', 1], ['G5', 1],
  ['D5', 3], ['B4', 1],
  ['E5', 2], ['A5', 1], ['B5', 1],
  ['C6', 2], ['D6', 1], ['C6', 1],
  ['E6', 2], ['D6', 1], ['C6', 1],
  ['B5', 3], ['G#5', 1],
  ['A5', 1.5], ['G5', 0.5], ['F5', 1], ['A5', 1],
  ['B5', 1.5], ['A5', 0.5], ['G5', 1], ['B5', 1],
  ['C6', 2], ['B5', 1], ['A5', 1],
  ['E6', 3], ['C6', 1],
  ['D6', 1.5], ['C6', 0.5], ['A5', 1], ['F5', 1],
  ['G5', 1.5], ['A5', 0.5], ['B5', 1], ['D6', 1],
  ['C6', 1], ['B5', 1], ['A5', 1], ['G#5', 1],
  ['B5', 4],
];
const SEA_M = buildMelody(SEA_MEL, 4, 0, 256);
const SEA_ROLL = [0, 1, 2, 3, 4, 5, 4, 3, 2, 1, 2, 3, 4, 5, 4, 3];

const SEA: TrackDef = {
  bpm: 132,
  spb: 4,
  steps: 256,
  layers: ['base', 'drums', 'lead'],
  levels: LAYERED,
  onStep(c) {
    const bar = c.step >> 4;
    const st = c.step & 15;
    const ch = SEA_BARS[bar];
    const tones = [ch.tones[0], ch.tones[1], ch.tones[2], 12, 12 + ch.tones[1], 12 + ch.tones[2]];
    const b = c.L.base;
    if (b) {
      if (st === 0) strings(b, ch.tones.map((x) => ch.root - 12 + x).concat([ch.root]), 16 * c.sd + 0.6, 0.04, { attack: 0.9, cutoff: 1400 });
      // rolling waters
      harp(b, mtof(ch.root + tones[SEA_ROLL[st]]), c.sd * 3, 0.034, Math.sin((c.step / 16) * Math.PI) * 0.6);
      if (st % 4 === 0) pulseBass(b, mtof(ch.root - 24 + (st === 8 ? 12 : 0)), c.sd * 3.5, 0.1, 1.5);
      hat(b, st % 4 === 2 ? 0.026 : 0.009, false, -0.25);
    }
    const d = c.L.drums;
    if (d) {
      if (st === 0 || st === 6 || st === 8) kick(d, 0.4);
      if (st === 4 || st === 12) snare(d, 0.13);
      if (bar % 4 === 3 && st >= 12) tom(d, [190, 160, 130, 105][st - 12], 0.2);
      if (st === 0 && (bar === 0 || bar === 8)) crash(d, 0.05);
    }
    const l = c.L.lead;
    if (l) {
      const ev = SEA_M.get(c.step);
      if (ev) {
        lead(l, ev.f, ev.beats * c.beat * 0.92, 0.038);
        if (ev.beats >= 2) l.bell(ev.f, { dur: 1.6, gain: 0.02, ratio: 3.5, index: 0.5, wet: 0.6 });
      }
    }
  },
};

// ---- IV · Mount Sinai — C minor, 138 BPM, thunder and trumpets

const SINAI_BARS = ['Cm', 'Cm', 'Ab', 'Bb', 'Cm', 'Fm', 'G', 'G'].map(chord);
const SINAI_BASS = [0, 0, 12, 0, 0, 0, 10, 0, 0, 0, 12, 0, 7, 0, 10, 12];
const SINAI_MEL: Mel = [
  ['G4', 1], ['C5', 1], ['Eb5', 1], ['D5', 1],
  ['C5', 3], ['G4', 1],
  ['Ab4', 1], ['C5', 1], ['Eb5', 1], ['F5', 1],
  ['D5', 3], ['Bb4', 1],
  ['G5', 2], ['F5', 1], ['Eb5', 1],
  ['F5', 2], ['Eb5', 1], ['D5', 1],
  ['D5', 1], ['B4', 1], ['D5', 1], ['F5', 1],
  ['G5', 4],
];
const SINAI_M = buildMelody(SINAI_MEL, 4, 0, 128);

const SINAI: TrackDef = {
  bpm: 138,
  spb: 4,
  steps: 128,
  layers: ['base', 'drums', 'lead'],
  levels: LAYERED,
  onStep(c) {
    const bar = c.step >> 4;
    const st = c.step & 15;
    const ch = SINAI_BARS[bar];
    const b = c.L.base;
    if (b) {
      b.tone({ type: 'sawtooth', freq: mtof(ch.root - 24 + SINAI_BASS[st]), dur: c.sd * 0.9, gain: 0.075, attack: 0.003, filter: { type: 'lowpass', freq: 900, freqEnd: 200, q: 4 } });
      if (st === 0) strings(b, ch.tones.map((x) => ch.root - 12 + x), 16 * c.sd + 0.2, 0.035, { attack: 0.06, tremolo: { rate: 2 / c.sd / 2, depth: 0.45 }, cutoff: 1600 });
      hat(b, st % 2 ? 0.008 : 0.018, false, 0.2);
    }
    const d = c.L.drums;
    if (d) {
      if (st === 0 || st === 10) timpani(d, mtof(ch.root - 24), 0.3);
      if (st === 0 || st === 8) kick(d, 0.4);
      if (st === 4 || st === 12) snare(d, 0.14);
      if (bar % 2 === 0 && (st === 0 || st === 6)) brass(d, ch.tones.map((x) => ch.root + x), 0.38, 0.05);
      if (bar === 7 && st >= 8 && st % 2 === 0) tom(d, 220 - (st - 8) * 18, 0.2);
      if (st === 0 && bar === 0) crash(d, 0.06);
    }
    const l = c.L.lead;
    if (l) {
      const ev = SINAI_M.get(c.step);
      if (ev) brass(l, [Math.round(Math.log2(ev.f / 440) * 12 + 69)], ev.beats * c.beat * 0.9, 0.05);
      if (st === 0 && bar % 4 === 0) choir(l, [ch.root + 12, ch.root + 19], 64 * c.sd, 0.035);
    }
  },
};

// ---- V · New Jerusalem — E major, 128 BPM, bright and uplifting

const ZION_BARS = ['E', 'B', 'C#m', 'A', 'E', 'B', 'A', 'B', 'C#m', 'A', 'E', 'B', 'C#m', 'A', 'B', 'B'].map(chord);
const ZION_MEL: Mel = [
  ['B4', 1], ['E5', 1], ['G#5', 1], ['B5', 1],
  ['F#5', 2], ['D#5', 1], ['B4', 1],
  ['E5', 1], ['G#5', 1], ['C#6', 1], ['B5', 1],
  ['A5', 3], ['E5', 1],
  ['G#5', 1], ['B5', 1], ['E6', 1.5], ['D#6', 0.5],
  ['C#6', 1], ['B5', 1], ['A5', 1], ['F#5', 1],
  ['E5', 1], ['F#5', 1], ['A5', 1], ['C#6', 1],
  ['B5', 4],
  ['C#6', 1.5], ['B5', 0.5], ['G#5', 1], ['E5', 1],
  ['A5', 1.5], ['G#5', 0.5], ['F#5', 1], ['A5', 1],
  ['G#5', 1], ['B5', 1], ['E6', 2],
  ['D#6', 1.5], ['C#6', 0.5], ['B5', 2],
  ['E6', 1], ['D#6', 1], ['C#6', 1], ['B5', 1],
  ['A5', 1], ['C#6', 1], ['E6', 1], ['C#6', 1],
  ['B5', 1], ['C#6', 1], ['D#6', 1], ['F#6', 1],
  ['E6', 4],
];
const ZION_M = buildMelody(ZION_MEL, 4, 0, 256);
const ZION_ARP = [0, 2, 1, 3, 2, 4, 3, 5, 4, 3, 2, 4, 1, 3, 2, 1];

const ZION: TrackDef = {
  bpm: 128,
  spb: 4,
  steps: 256,
  layers: ['base', 'drums', 'lead'],
  levels: LAYERED,
  onStep(c) {
    const bar = c.step >> 4;
    const st = c.step & 15;
    const ch = ZION_BARS[bar];
    const tones = [ch.tones[0], ch.tones[1], ch.tones[2], 12, 12 + ch.tones[1], 12 + ch.tones[2]];
    const b = c.L.base;
    if (b) {
      if (st === 0) choir(b, ch.tones.map((x) => ch.root - 12 + x).concat([ch.root]), 16 * c.sd + 0.5, 0.045);
      if (st % 2 === 0) pulseBass(b, mtof(ch.root - 24 + (st % 8 === 4 ? 12 : 0)), c.sd * 1.8, 0.09, 2);
      arpSynth(b, mtof(ch.root + 12 + tones[ZION_ARP[st]]), c.sd * 1.5, 0.02, st % 2 ? 0.35 : -0.35);
      if (st % 4 === 0) celesta(b, mtof(ch.root + 24 + tones[(st >> 2) % 3]), 1.2, 0.025, st % 8 ? 0.4 : -0.4);
    }
    const d = c.L.drums;
    if (d) {
      if (st % 4 === 0) kick(d, 0.34);
      if (st === 4 || st === 12) snare(d, 0.12);
      if (st % 4 === 2) hat(d, 0.03, true, 0.3);
      if (st === 0 && (bar === 0 || bar === 8)) crash(d, 0.05);
    }
    const l = c.L.lead;
    if (l) {
      const ev = ZION_M.get(c.step);
      if (ev) {
        flute(l, ev.f, ev.beats * c.beat * 0.95, 0.05);
        celesta(l, ev.f, Math.max(1.2, ev.beats * c.beat * 1.4), 0.05);
      }
    }
  },
};

const TRACKS: Record<Exclude<MusicTrack, 'none'>, TrackDef> = {
  title: TITLE,
  shop: SHOP,
  game: GAME,
  boss: BOSS,
  wilderness: WILDERNESS,
  sea: SEA,
  sinai: SINAI,
  zion: ZION,
};

// -------------------------------------------------------------- the player

interface LayerState {
  dry: GainNode;
  wet: GainNode;
  synth: Synth;
  level: number;
  /** When a muted layer has faded out and can stop scheduling notes. */
  silentAt: number;
}

class TrackPlayer {
  private readonly dry: GainNode;
  private readonly wet: GainNode;
  private readonly layers: Record<string, LayerState> = {};
  private step: number;
  private loop = 0;
  private nextTime: number;
  private endAt = Infinity;
  /** Told the audio-clock time of every melody note scheduled while the track is current. */
  onMelody: ((t: number, grace: boolean) => void) | null = null;

  constructor(
    private readonly ctx: BaseAudioContext,
    shared: Shared,
    dest: Dest,
    readonly def: TrackDef,
  ) {
    const now = ctx.currentTime;
    this.dry = ctx.createGain();
    this.wet = ctx.createGain();
    for (const g of [this.dry, this.wet]) {
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(1, now + FADE);
    }
    this.dry.connect(dest.dry);
    if (dest.wet) this.wet.connect(dest.wet);
    for (const name of def.layers) {
      const ld = ctx.createGain();
      const lw = ctx.createGain();
      ld.connect(this.dry);
      lw.connect(this.wet);
      this.layers[name] = { dry: ld, wet: lw, synth: new Synth(ctx, shared, { dry: ld, wet: lw }), level: 1, silentAt: Infinity };
    }
    this.step = def.start ?? 0;
    this.nextTime = now + 0.06;
  }

  private get stepDur(): number {
    return 60 / this.def.bpm / this.def.spb;
  }

  setLevels(levels: Record<string, number>, immediate: boolean): void {
    const now = this.ctx.currentTime;
    for (const key of Object.keys(levels)) {
      const L = this.layers[key];
      const v = clamp(levels[key], 0, 1);
      if (!L || (L.level === v && !immediate)) continue;
      L.level = v;
      for (const g of [L.dry, L.wet]) {
        if (immediate) {
          g.gain.cancelScheduledValues(now);
          g.gain.setValueAtTime(v, now);
        } else {
          g.gain.setTargetAtTime(v, now, 0.35);
        }
      }
      L.silentAt = v > 0 ? Infinity : immediate ? now : now + 2.5;
    }
  }

  fadeOut(): void {
    const now = this.ctx.currentTime;
    for (const g of [this.dry, this.wet]) {
      g.gain.cancelScheduledValues(now);
      g.gain.setValueAtTime(Math.max(0.0001, g.gain.value), now);
      g.gain.linearRampToValueAtTime(0.0001, now + FADE);
    }
    this.endAt = now + FADE + 0.1;
  }

  /** Schedules due steps. Returns false once the track has finished fading out. */
  tick(now: number, horizon: number, play: boolean): boolean {
    if (now >= this.endAt) {
      this.dispose();
      return false;
    }
    const sd = this.stepDur;
    if (this.nextTime < now - 0.1) this.nextTime = now + 0.02; // timer was throttled: skip ahead
    while (this.nextTime < horizon) {
      if (play && this.nextTime < this.endAt) this.fire(now, sd);
      this.step++;
      if (this.step >= this.def.steps) {
        this.step = 0;
        this.loop++;
      }
      this.nextTime += sd;
    }
    return true;
  }

  private fire(now: number, sd: number): void {
    const L: Record<string, Synth | null> = {};
    for (const key of Object.keys(this.layers)) {
      const l = this.layers[key];
      if (l.level > 0.001 || now < l.silentAt) {
        l.synth.t0 = this.nextTime;
        L[key] = l.synth;
      } else {
        L[key] = null;
      }
    }
    try {
      this.def.onStep({ t: this.nextTime, sd, beat: sd * this.def.spb, step: this.step, loop: this.loop, L });
      const mel = this.onMelody && this.def.melody?.(this.step);
      if (mel) this.onMelody!(this.nextTime, mel === 'grace');
    } catch {
      /* never let a bad note kill the scheduler */
    }
  }

  dispose(): void {
    const nodes: AudioNode[] = [this.dry, this.wet];
    for (const key of Object.keys(this.layers)) nodes.push(this.layers[key].dry, this.layers[key].wet);
    disconnectAll(nodes);
  }
}

export class MusicPlayer {
  private players: TrackPlayer[] = [];
  private current: TrackPlayer | null = null;
  private currentName: MusicTrack = 'none';
  private timer: ReturnType<typeof setInterval> | null = null;
  private intensity = 0;
  /** Melody notes of the current track, the last few (and the ones scheduled ahead). */
  private onsets: MelodyOnset[] = [];
  private onsetN = 0;
  /** When false, steps keep advancing silently (so re-enabling continues mid-song). */
  enabled = true;

  constructor(
    private readonly ctx: BaseAudioContext,
    private readonly shared: Shared,
    private readonly dest: Dest,
  ) {}

  play(name: MusicTrack): void {
    if (name === this.currentName) return;
    this.currentName = name;
    if (this.current) {
      this.current.onMelody = null;
      this.current.fadeOut();
      this.current = null;
    }
    this.onsets = [];
    if (name !== 'none') {
      const def = TRACKS[name];
      const p = new TrackPlayer(this.ctx, this.shared, this.dest, def);
      if (def.levels) p.setLevels(def.levels(this.intensity), true);
      p.onMelody = (t, grace) => {
        this.onsets.push({ n: this.onsetN++, t, skip: grace });
        if (this.onsets.length > 24) this.onsets.shift();
      };
      this.players.push(p);
      this.current = p;
    }
    if (this.timer === null && this.players.length) {
      this.timer = setInterval(() => this.tick(), TICK_MS);
    }
    this.tick();
  }

  /** Melody notes heard lately or coming up (only while the music plays). */
  melodyOnsets(): readonly MelodyOnset[] {
    return this.onsets;
  }

  setIntensity(level: number): void {
    this.intensity = clamp(level, 0, 1);
    const c = this.current;
    if (c && c.def.levels) c.setLevels(c.def.levels(this.intensity), false);
  }

  private tick(): void {
    try {
      if (this.ctx.state !== 'running') return;
      const now = this.ctx.currentTime;
      const horizon = now + LOOKAHEAD;
      this.players = this.players.filter((p) => p.tick(now, horizon, this.enabled));
      if (!this.players.length && this.timer !== null) {
        clearInterval(this.timer);
        this.timer = null;
      }
    } catch {
      /* ignore */
    }
  }
}
