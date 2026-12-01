/**
 * Low-level WebAudio synthesis primitives shared by the SFX and the music player.
 * Every primitive builds a tiny node graph, schedules it and disconnects it
 * again once its source has ended.
 */

export interface Dest {
  dry: AudioNode;
  wet: AudioNode | null;
}

export interface Shared {
  /** 2 s of mono white noise, reused by every noise voice. */
  noise: AudioBuffer;
}

export interface FilterOpts {
  type: BiquadFilterType;
  freq: number;
  freqEnd?: number;
  /** Duration of the cutoff glide (defaults to the voice duration). */
  glide?: number;
  q?: number;
}

interface VoiceBase {
  /** Offset in seconds relative to `synth.t0`. */
  at?: number;
  /** Total duration in seconds. */
  dur: number;
  gain?: number;
  attack?: number;
  /** Sustain-style envelope (flat until `release` before the end) instead of an exponential decay. */
  hold?: boolean;
  release?: number;
  pan?: number;
  /** Reverb send amount 0..1. */
  wet?: number;
  filter?: FilterOpts;
}

export interface ToneOpts extends VoiceBase {
  type?: OscillatorType;
  freq: number;
  freqEnd?: number;
  glide?: number;
  glideLinear?: boolean;
  detune?: number;
  /** Vibrato (depth in cents). */
  vibrato?: { rate: number; depth: number };
}

export interface NoiseOpts extends VoiceBase {
  /** Noise playback rate (lower = darker/rumblier). */
  rate?: number;
  /** Amplitude tremolo (flutter). */
  tremolo?: { rate: number; depth: number };
}

export interface FmOpts extends VoiceBase {
  type?: OscillatorType;
  freq: number;
  freqEnd?: number;
  glide?: number;
  /** Modulator / carrier frequency ratio. */
  ratio?: number;
  /** Modulation index at the start (multiplied by the carrier frequency). */
  index?: number;
  /** Modulation index at the end of `indexDecay`. */
  indexEnd?: number;
  indexDecay?: number;
}

export interface PadOpts extends VoiceBase {
  type?: OscillatorType;
  /** Detune spread in cents for the two oscillators per note. */
  detune?: number;
  cutoff?: number;
  cutoffEnd?: number;
  /** Formant ("ah") filtering for a choir-like colour. */
  vowel?: boolean;
  /** Chorus vibrato on all oscillators (cents). */
  chorus?: number;
  /** Amplitude tremolo. */
  tremolo?: { rate: number; depth: number };
}

const NOTE_INDEX: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

/** 'C#4' / 'Bb3' / 'D5' -> MIDI note number. */
export function midi(name: string): number {
  const m = /^([A-G])([#b]?)(-?\d)$/.exec(name);
  if (!m) return 69;
  const acc = m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0;
  return NOTE_INDEX[m[1]] + acc + (parseInt(m[3], 10) + 1) * 12;
}

export function mtof(m: number): number {
  return 440 * Math.pow(2, (m - 69) / 12);
}

export function hz(name: string): number {
  return mtof(midi(name));
}

export function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

export function disconnectAll(nodes: AudioNode[]): void {
  for (const n of nodes) {
    try {
      n.disconnect();
    } catch {
      /* already disconnected */
    }
  }
}

export function createShared(ctx: BaseAudioContext): Shared {
  const len = Math.floor(ctx.sampleRate * 2);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  return { noise: buf };
}

/** Stereo noise impulse response with an exponential, progressively darker tail. */
export function createImpulse(ctx: BaseAudioContext, seconds = 2.2): AudioBuffer {
  const rate = ctx.sampleRate;
  const len = Math.max(1, Math.floor(rate * seconds));
  const buf = ctx.createBuffer(2, len, rate);
  const k = Math.log(1000) / seconds; // -60 dB at the end
  const pre = Math.max(1, Math.floor(rate * 0.012));
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch);
    let y = 0;
    for (let i = 0; i < len; i++) {
      const frac = i / len;
      const c = 0.85 - 0.72 * frac;
      y += c * (Math.random() * 2 - 1 - y);
      const fadeIn = i < pre ? i / pre : 1;
      d[i] = y * Math.exp((-k * i) / rate) * fadeIn;
    }
  }
  return buf;
}

export class Synth {
  /** Base time; voice `at` offsets are relative to it. */
  t0 = 0;
  /** Global frequency multiplier (used by SFX `pitch`). */
  pitch = 1;
  /** Global gain multiplier (used by SFX `volume`). */
  vol = 1;
  /** Global pan offset. */
  pan = 0;

  constructor(
    readonly ctx: BaseAudioContext,
    readonly shared: Shared,
    public dest: Dest,
  ) {}

  // ---------------------------------------------------------------- helpers

  private start(at: number | undefined): number {
    return Math.max(this.ctx.currentTime, this.t0 + (at ?? 0));
  }

  private env(g: GainNode, t: number, peak: number, o: VoiceBase, dur: number): void {
    const p = g.gain;
    const pk = Math.max(0.0002, peak);
    const attack = clamp(o.attack ?? 0.004, 0.001, dur * 0.6);
    p.setValueAtTime(0.0001, t);
    p.linearRampToValueAtTime(pk, t + attack);
    if (o.hold) {
      const release = clamp(o.release ?? 0.05, 0.005, dur);
      const rs = Math.max(t + attack, t + dur - release);
      p.setValueAtTime(pk, rs);
      p.linearRampToValueAtTime(0.0001, t + dur);
    } else {
      p.exponentialRampToValueAtTime(0.0001, t + dur);
    }
  }

  private makeFilter(fo: FilterOpts, t: number, dur: number, scale = this.pitch): BiquadFilterNode {
    const f = this.ctx.createBiquadFilter();
    f.type = fo.type;
    f.Q.value = fo.q ?? 0.7;
    f.frequency.setValueAtTime(clamp(fo.freq * scale, 20, 20000), t);
    if (fo.freqEnd !== undefined) {
      f.frequency.exponentialRampToValueAtTime(clamp(fo.freqEnd * scale, 20, 20000), t + (fo.glide ?? dur));
    }
    return f;
  }

  private route(node: AudioNode, pan: number, wet: number, nodes: AudioNode[]): void {
    let last = node;
    const pn = clamp(pan + this.pan, -1, 1);
    const ctx = this.ctx as BaseAudioContext & { createStereoPanner?: () => StereoPannerNode };
    if (Math.abs(pn) > 0.01 && typeof ctx.createStereoPanner === 'function') {
      const p = ctx.createStereoPanner();
      p.pan.value = pn;
      last.connect(p);
      last = p;
      nodes.push(p);
    }
    last.connect(this.dest.dry);
    if (wet > 0 && this.dest.wet) {
      const w = this.ctx.createGain();
      w.gain.value = wet;
      last.connect(w);
      w.connect(this.dest.wet);
      nodes.push(w);
    }
  }

  private glide(param: AudioParam, from: number, to: number | undefined, t: number, dur: number, linear = false): void {
    param.setValueAtTime(from, t);
    if (to === undefined) return;
    if (linear) param.linearRampToValueAtTime(to, t + dur);
    else param.exponentialRampToValueAtTime(Math.max(0.01, to), t + dur);
  }

  // ------------------------------------------------------------- primitives

  /** Single oscillator voice. Returns the absolute end time. */
  tone(o: ToneOpts): number {
    const ctx = this.ctx;
    const t = this.start(o.at);
    const dur = Math.max(0.01, o.dur);
    const nodes: AudioNode[] = [];
    const osc = ctx.createOscillator();
    osc.type = o.type ?? 'sine';
    const f0 = o.freq * this.pitch;
    this.glide(osc.frequency, f0, o.freqEnd !== undefined ? o.freqEnd * this.pitch : undefined, t, o.glide ?? dur, o.glideLinear);
    if (o.detune) osc.detune.setValueAtTime(o.detune, t);
    nodes.push(osc);
    let last: AudioNode = osc;
    let lfo: OscillatorNode | null = null;
    if (o.vibrato) {
      lfo = ctx.createOscillator();
      lfo.frequency.value = o.vibrato.rate;
      const lg = ctx.createGain();
      lg.gain.value = o.vibrato.depth;
      lfo.connect(lg);
      lg.connect(osc.detune);
      nodes.push(lfo, lg);
    }
    if (o.filter) {
      const f = this.makeFilter(o.filter, t, dur);
      last.connect(f);
      last = f;
      nodes.push(f);
    }
    const g = ctx.createGain();
    this.env(g, t, (o.gain ?? 0.2) * this.vol, o, dur);
    last.connect(g);
    nodes.push(g);
    this.route(g, o.pan ?? 0, o.wet ?? 0, nodes);
    osc.start(t);
    osc.stop(t + dur + 0.03);
    if (lfo) {
      lfo.start(t);
      lfo.stop(t + dur + 0.03);
    }
    osc.onended = () => disconnectAll(nodes);
    return t + dur;
  }

  /** Filtered white noise voice. */
  noise(o: NoiseOpts): number {
    const ctx = this.ctx;
    const t = this.start(o.at);
    const dur = Math.max(0.01, o.dur);
    const nodes: AudioNode[] = [];
    const src = ctx.createBufferSource();
    src.buffer = this.shared.noise;
    src.loop = true;
    if (o.rate) src.playbackRate.value = o.rate;
    nodes.push(src);
    let last: AudioNode = src;
    if (o.filter) {
      const f = this.makeFilter(o.filter, t, dur);
      last.connect(f);
      last = f;
      nodes.push(f);
    }
    let lfo: OscillatorNode | null = null;
    if (o.tremolo) {
      const trem = ctx.createGain();
      trem.gain.value = 1 - o.tremolo.depth * 0.5;
      lfo = ctx.createOscillator();
      lfo.frequency.value = o.tremolo.rate;
      const lg = ctx.createGain();
      lg.gain.value = o.tremolo.depth * 0.5;
      lfo.connect(lg);
      lg.connect(trem.gain);
      last.connect(trem);
      last = trem;
      nodes.push(trem, lfo, lg);
    }
    const g = ctx.createGain();
    this.env(g, t, (o.gain ?? 0.2) * this.vol, o, dur);
    last.connect(g);
    nodes.push(g);
    this.route(g, o.pan ?? 0, o.wet ?? 0, nodes);
    const offset = Math.random() * Math.max(0, this.shared.noise.duration - 0.05);
    src.start(t, offset);
    src.stop(t + dur + 0.03);
    if (lfo) {
      lfo.start(t);
      lfo.stop(t + dur + 0.03);
    }
    src.onended = () => disconnectAll(nodes);
    return t + dur;
  }

  /** Two-operator FM voice — bells, chimes, metallic clanks, zaps. */
  fm(o: FmOpts): number {
    const ctx = this.ctx;
    const t = this.start(o.at);
    const dur = Math.max(0.01, o.dur);
    const nodes: AudioNode[] = [];
    const ratio = o.ratio ?? 3.5;
    const index = o.index ?? 1;
    const f0 = o.freq * this.pitch;
    const f1 = o.freqEnd !== undefined ? o.freqEnd * this.pitch : undefined;
    const glideDur = o.glide ?? dur;

    const car = ctx.createOscillator();
    car.type = o.type ?? 'sine';
    this.glide(car.frequency, f0, f1, t, glideDur);
    const mod = ctx.createOscillator();
    mod.type = 'sine';
    this.glide(mod.frequency, f0 * ratio, f1 !== undefined ? f1 * ratio : undefined, t, glideDur);
    const mg = ctx.createGain();
    mg.gain.setValueAtTime(Math.max(0.01, f0 * index), t);
    mg.gain.exponentialRampToValueAtTime(Math.max(0.01, f0 * (o.indexEnd ?? index * 0.05)), t + (o.indexDecay ?? dur * 0.7));
    mod.connect(mg);
    mg.connect(car.frequency);
    nodes.push(car, mod, mg);

    let last: AudioNode = car;
    if (o.filter) {
      const f = this.makeFilter(o.filter, t, dur);
      last.connect(f);
      last = f;
      nodes.push(f);
    }
    const g = ctx.createGain();
    this.env(g, t, (o.gain ?? 0.15) * this.vol, o, dur);
    last.connect(g);
    nodes.push(g);
    this.route(g, o.pan ?? 0, o.wet ?? 0, nodes);
    car.start(t);
    mod.start(t);
    car.stop(t + dur + 0.03);
    mod.stop(t + dur + 0.03);
    car.onended = () => disconnectAll(nodes);
    return t + dur;
  }

  /** A bell / celesta ping (FM preset). */
  bell(freq: number, o: Omit<FmOpts, 'freq'>): number {
    return this.fm({ ratio: 3.5, index: 1.4, indexEnd: 0.04, attack: 0.002, ...o, freq });
  }

  /** Chord pad: two detuned oscillators per note, shared filter + envelope. */
  pad(freqs: number[], o: PadOpts): number {
    const ctx = this.ctx;
    const t = this.start(o.at);
    const dur = Math.max(0.05, o.dur);
    const nodes: AudioNode[] = [];
    const oscs: OscillatorNode[] = [];
    const mix = ctx.createGain();
    mix.gain.value = 1 / Math.sqrt(Math.max(1, freqs.length * 2));
    nodes.push(mix);

    let lfo: OscillatorNode | null = null;
    let lfoGain: GainNode | null = null;
    if (o.chorus) {
      lfo = ctx.createOscillator();
      lfo.frequency.value = 4.3;
      lfoGain = ctx.createGain();
      lfoGain.gain.value = o.chorus;
      lfo.connect(lfoGain);
      nodes.push(lfo, lfoGain);
    }
    const spread = o.detune ?? 7;
    for (const fr of freqs) {
      for (const d of [-spread, spread]) {
        const osc = ctx.createOscillator();
        osc.type = o.type ?? 'sawtooth';
        osc.frequency.setValueAtTime(fr * this.pitch, t);
        osc.detune.setValueAtTime(d, t);
        if (lfoGain) lfoGain.connect(osc.detune);
        osc.connect(mix);
        oscs.push(osc);
        nodes.push(osc);
      }
    }

    let last: AudioNode;
    const cutoff = o.cutoff ?? 1800;
    if (o.vowel) {
      // "ah"-like formants plus a little low-passed body
      const out = ctx.createGain();
      out.gain.value = 1;
      const forms: [number, number, number][] = [
        [730, 5, 1.0],
        [1090, 6, 0.6],
        [2440, 8, 0.25],
      ];
      for (const [fq, q, lvl] of forms) {
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.value = fq;
        bp.Q.value = q;
        const lg = ctx.createGain();
        lg.gain.value = lvl * 2.2;
        mix.connect(bp);
        bp.connect(lg);
        lg.connect(out);
        nodes.push(bp, lg);
      }
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = cutoff * 0.5;
      const lpg = ctx.createGain();
      lpg.gain.value = 0.5;
      mix.connect(lp);
      lp.connect(lpg);
      lpg.connect(out);
      nodes.push(lp, lpg, out);
      last = out;
    } else {
      const f = this.makeFilter(
        { type: 'lowpass', freq: cutoff, freqEnd: o.cutoffEnd, q: o.filter?.q ?? 0.6 },
        t,
        dur,
        1,
      );
      mix.connect(f);
      nodes.push(f);
      last = f;
    }

    let trem: OscillatorNode | null = null;
    if (o.tremolo) {
      const tg = ctx.createGain();
      tg.gain.value = 1 - o.tremolo.depth * 0.5;
      trem = ctx.createOscillator();
      trem.frequency.value = o.tremolo.rate;
      const tl = ctx.createGain();
      tl.gain.value = o.tremolo.depth * 0.5;
      trem.connect(tl);
      tl.connect(tg.gain);
      last.connect(tg);
      last = tg;
      nodes.push(tg, trem, tl);
    }

    const g = ctx.createGain();
    this.env(g, t, (o.gain ?? 0.1) * this.vol, { hold: true, release: 0.4, ...o }, dur);
    last.connect(g);
    nodes.push(g);
    this.route(g, o.pan ?? 0, o.wet ?? 0, nodes);

    const end = t + dur + 0.03;
    for (const osc of oscs) {
      osc.start(t);
      osc.stop(end);
    }
    if (lfo) {
      lfo.start(t);
      lfo.stop(end);
    }
    if (trem) {
      trem.start(t);
      trem.stop(end);
    }
    const lastOsc = oscs[oscs.length - 1];
    if (lastOsc) lastOsc.onended = () => disconnectAll(nodes);
    return t + dur;
  }
}
