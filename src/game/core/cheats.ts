/**
 * Cheat mode, for testing: opened by tapping the title screen along with the title melody,
 * CHEAT_TAPS taps in a row, one on each note. While it is on, the save is locked (see
 * SaveStore.lock): nothing is gained for real.
 */

/** Taps in a row, one per melody note, that open cheat mode. */
export const CHEAT_TAPS = 7;
/** Talents while the "rich" cheat is on. */
export const CHEAT_RICH = 99_999;
/** Highest wave a run can start at. */
export const CHEAT_MAX_WAVE = 200;

export interface CheatOptions {
  rich: boolean;
  invincible: boolean;
  /** "Clear wave" in the pause menu. */
  skip: boolean;
  /** Runs start at this wave. */
  startWave: number;
}

export const NO_CHEATS: Readonly<CheatOptions> = { rich: false, invincible: false, skip: false, startWave: 1 };

/** A melody note of the playing track: running number and audio-clock time. */
export interface MelodyOnset {
  n: number;
  t: number;
  /** A short ornament note (two of them often share one sung syllable): a tap may skip it. */
  skip?: boolean;
}

/**
 * Taps are matched by rhythm, not by the exact moment: every tap must sit the same distance
 * from its note (give or take MAX_SPREAD / 2). That shared offset may be anything from a little
 * early to clearly late, so audio output latency (Bluetooth!) and a touchpad's tap-to-click delay
 * don't matter.
 */
const MIN_OFFSET = -0.3;
const MAX_OFFSET = 0.6;
/** Seconds the taps' offsets to their notes may differ from each other, at most. */
const MAX_SPREAD = 0.24;

/**
 * Counts taps that follow the melody note by note, in rhythm. Short ornament notes may be tapped
 * or skipped (people tap along with the syllables); any other note must not be skipped.
 */
export class TapAlong {
  /** Audio-clock times of the latest taps. */
  private taps: number[] = [];

  constructor(private readonly needed: number) {}

  /** A tap at audio-clock time `heard`. Returns the taps in a row so far (see check). */
  tap(heard: number, onsets: readonly MelodyOnset[]): number {
    this.taps.push(heard);
    if (this.taps.length > this.needed) this.taps.shift();
    return this.check(onsets);
  }

  /**
   * How many of the latest taps follow consecutive melody notes in rhythm; `needed` once
   * complete (then it starts over). Call again a moment after a tap: a tap ahead of its note
   * only matches once the note has been scheduled.
   */
  check(onsets: readonly MelodyOnset[]): number {
    const taps = this.taps;
    if (!taps.length) return 0;
    const last = taps[taps.length - 1];
    let best = 0;
    // try every note as the latest tap's, then walk back tap by tap: each earlier tap belongs to
    // the note before, or to an earlier one when only ornament notes lie in between
    for (let k = 0; k < onsets.length; k++) {
      const d0 = last - onsets[k].t;
      if (d0 < MIN_OFFSET || d0 > MAX_OFFSET) continue;
      let lo = d0;
      let hi = d0;
      let idx = k;
      let m = 1;
      while (m < taps.length) {
        const tap = taps[taps.length - 1 - m];
        let found = -1;
        let foundD = 0;
        let bestFit = Infinity;
        for (let j = idx - 1; j >= 0 && onsets[j].n === onsets[idx].n - (idx - j); j--) {
          const d = tap - onsets[j].t;
          const nlo = Math.min(lo, d);
          const nhi = Math.max(hi, d);
          const fit = Math.abs(d - (lo + hi) / 2);
          if (nhi - nlo <= MAX_SPREAD && nlo >= MIN_OFFSET && nhi <= MAX_OFFSET && fit < bestFit) {
            bestFit = fit;
            found = j;
            foundD = d;
          }
          if (!onsets[j].skip) break; // a main note can't be skipped
        }
        if (found < 0) break;
        lo = Math.min(lo, foundD);
        hi = Math.max(hi, foundD);
        idx = found;
        m++;
      }
      best = Math.max(best, m);
    }
    if (best >= this.needed) {
      this.reset();
      return this.needed;
    }
    return best;
  }

  reset(): void {
    this.taps = [];
  }
}
