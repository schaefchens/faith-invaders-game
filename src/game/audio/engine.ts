/**
 * AudioEngine — the game's single entry point for sound.
 *
 * Graph:
 *   sfx voices   -> sfxDry ----------------------------> master -> compressor -> out
 *                -> sfxWet ------------------> reverb ->
 *   music voices -> musDry -> duckDry ----------------->
 *                -> musWet -> duckWet ------> reverb
 *
 * Every public method is a safe no-op before `unlock()`, when the relevant
 * channel is disabled, or when WebAudio is unavailable. Nothing ever throws.
 */
import { SFX } from './sfx';
import type { SfxName } from './sfx';
import { MusicPlayer } from './music';
import type { MusicTrack } from './music';
import { Synth, clamp, createImpulse, createShared, disconnectAll } from './synth';
import type { Shared } from './synth';
import type { MelodyOnset } from '../core/cheats';

export interface PlayOpts {
  /** Frequency multiplier (1 = unchanged). */
  pitch?: number;
  /** Stereo position -1..1. */
  pan?: number;
  /** Gain multiplier 0..1. */
  volume?: number;
}

const SFX_LEVEL = 0.8;
const MUSIC_LEVEL = 0.45;
const MAX_VOICES = 24;
const DUCK_LEVEL = 0.3;

interface Graph {
  ctx: AudioContext;
  shared: Shared;
  sfxDry: GainNode;
  sfxWet: GainNode;
  musDry: GainNode;
  musWet: GainNode;
  duckDry: GainNode;
  duckWet: GainNode;
  sfx: Synth;
  music: MusicPlayer;
}

interface Sustain {
  env: GainNode;
  sources: AudioScheduledSourceNode[];
  nodes: AudioNode[];
}

interface ChargeVoice extends Sustain {
  oscs: OscillatorNode[];
  filter: BiquadFilterNode;
  lfo: OscillatorNode;
  lfoGain: GainNode;
}

type AudioCtor = new (opts?: AudioContextOptions) => AudioContext;

const nowMs = (): number => (typeof performance !== 'undefined' ? performance.now() : Date.now());

export class AudioEngine {
  private g: Graph | null = null;
  private failed = false;
  private primed = false;
  private sfxOn = true;
  private musicOn = true;
  private userSuspended = false;
  private unlockAt = -1e9;
  private wantTrack: MusicTrack = 'none';
  private intensity = 0;
  private lastPlay: Partial<Record<SfxName, number>> = {};
  private voiceEnds: number[] = [];
  private duckUntil = 0;
  private charge: ChargeVoice | null = null;
  private beam: Sustain | null = null;

  /** True once an AudioContext exists and has been started by a user gesture. */
  get unlocked(): boolean {
    const g = this.g;
    if (!g) return false;
    return g.ctx.state === 'running' || this.userSuspended;
  }

  // ---------------------------------------------------------------- lifecycle

  /** Call from a user gesture (touchstart / pointerdown / keydown). */
  unlock(): void {
    try {
      if (!this.g) this.init();
      const g = this.g;
      if (!g) return;
      const ctx = g.ctx;
      if (!this.userSuspended && ctx.state !== 'running') {
        this.unlockAt = nowMs();
        ctx.resume().catch(() => undefined);
      }
      if (!this.primed) {
        // iOS: playing a buffer inside the gesture fully unlocks output.
        this.primed = true;
        const buf = ctx.createBuffer(1, 1, ctx.sampleRate);
        const src = ctx.createBufferSource();
        src.buffer = buf;
        src.connect(ctx.destination);
        src.onended = () => disconnectAll([src]);
        src.start(0);
      }
    } catch {
      /* ignore */
    }
  }

  suspend(): void {
    try {
      this.userSuspended = true;
      this.stopCharge(0.02);
      this.stopBeam(0.02);
      this.g?.ctx.suspend().catch(() => undefined);
    } catch {
      /* ignore */
    }
  }

  resume(): void {
    try {
      this.userSuspended = false;
      const g = this.g;
      if (g && g.ctx.state !== 'running') g.ctx.resume().catch(() => undefined);
    } catch {
      /* ignore */
    }
  }

  setSfxEnabled(on: boolean): void {
    try {
      this.sfxOn = on;
      const g = this.g;
      if (g) {
        const t = g.ctx.currentTime;
        const v = on ? SFX_LEVEL : 0;
        g.sfxDry.gain.setTargetAtTime(v, t, 0.03);
        g.sfxWet.gain.setTargetAtTime(v, t, 0.03);
      }
      if (!on) {
        this.stopCharge(0.05);
        this.stopBeam(0.05);
      }
    } catch {
      /* ignore */
    }
  }

  setMusicEnabled(on: boolean): void {
    try {
      this.musicOn = on;
      const g = this.g;
      if (!g) return;
      const t = g.ctx.currentTime;
      const v = on ? MUSIC_LEVEL : 0;
      g.musDry.gain.setTargetAtTime(v, t, 0.12);
      g.musWet.gain.setTargetAtTime(v, t, 0.12);
      g.music.enabled = on;
    } catch {
      /* ignore */
    }
  }

  // --------------------------------------------------------------------- sfx

  play(name: SfxName, opts?: PlayOpts): void {
    try {
      const g = this.live();
      if (!g || !this.sfxOn) return;
      const def = SFX[name];
      if (!def) return;
      const ms = nowMs();
      if (def.throttle) {
        const last = this.lastPlay[name];
        if (last !== undefined && ms - last < def.throttle) return;
      }
      const t = g.ctx.currentTime;
      if (this.voiceEnds.length) this.voiceEnds = this.voiceEnds.filter((e) => e > t);
      if (!def.priority && this.voiceEnds.length >= MAX_VOICES) return;
      this.lastPlay[name] = ms;

      const s = g.sfx;
      s.t0 = t + 0.005;
      s.pitch = clamp(opts?.pitch ?? 1, 0.25, 4);
      s.vol = clamp(opts?.volume ?? 1, 0, 1.5);
      s.pan = clamp(opts?.pan ?? 0, -1, 1);
      const end = def.fn(s);
      s.pitch = 1;
      s.vol = 1;
      s.pan = 0;
      this.voiceEnds.push(Number.isFinite(end) ? end : t + 0.5);
      if (def.duck) this.duck(def.duck);
    } catch {
      /* ignore */
    }
  }

  /** Rising shimmering hum while the fire button is held. */
  chargeStart(): void {
    try {
      const g = this.live();
      if (!g || !this.sfxOn) return;
      this.stopCharge(0.02);
      const ctx = g.ctx;
      const t = ctx.currentTime;
      const nodes: AudioNode[] = [];

      const mk = (type: OscillatorType, f: number): OscillatorNode => {
        const o = ctx.createOscillator();
        o.type = type;
        o.frequency.value = f;
        nodes.push(o);
        return o;
      };
      const o1 = mk('sawtooth', 170);
      const o2 = mk('sine', 341);
      const o3 = mk('triangle', 511);

      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 450;
      filter.Q.value = 4;
      const o3g = ctx.createGain();
      o3g.gain.value = 0.4;
      const trem = ctx.createGain();
      trem.gain.value = 0.85;
      const lfo = mk('sine', 6);
      const lfoGain = ctx.createGain();
      lfoGain.gain.value = 0.1;
      const env = ctx.createGain();
      env.gain.setValueAtTime(0.0001, t);
      env.gain.setTargetAtTime(0.045, t, 0.04);
      const send = ctx.createGain();
      send.gain.value = 0.3;
      nodes.push(filter, o3g, trem, lfoGain, env, send);

      o1.connect(filter);
      o2.connect(filter);
      o3.connect(o3g);
      o3g.connect(filter);
      lfo.connect(lfoGain);
      lfoGain.connect(trem.gain);
      filter.connect(trem);
      trem.connect(env);
      env.connect(g.sfxDry);
      env.connect(send);
      send.connect(g.sfxWet);

      const sources = [o1, o2, o3, lfo];
      for (const s of sources) s.start(t);
      this.charge = { env, sources, nodes, oscs: [o1, o2, o3], filter, lfo, lfoGain };
    } catch {
      /* ignore */
    }
  }

  /** level 0..1 — pitch, brightness, loudness and shimmer follow it. */
  chargeUpdate(level: number): void {
    try {
      const c = this.charge;
      const g = this.g;
      if (!c || !g) return;
      const l = clamp(Number.isFinite(level) ? level : 0, 0, 1);
      const t = g.ctx.currentTime;
      const f = 170 * Math.pow(2, l * 1.7);
      const mult = [1, 2.004, 3.006];
      c.oscs.forEach((o, i) => o.frequency.setTargetAtTime(f * mult[i], t, 0.04));
      c.filter.frequency.setTargetAtTime(450 + l * 4200, t, 0.05);
      c.env.gain.setTargetAtTime(0.045 + l * 0.065, t, 0.06);
      c.lfo.frequency.setTargetAtTime(5 + l * 12, t, 0.1);
      c.lfoGain.gain.setTargetAtTime(0.1 + l * 0.25, t, 0.1);
    } catch {
      /* ignore */
    }
  }

  chargeStop(): void {
    this.stopCharge(0.07);
  }

  /** Sustained bright choir-like drone for the charged Ray of Glory. */
  beamStart(): void {
    try {
      const g = this.live();
      if (!g || !this.sfxOn || this.beam) return;
      const ctx = g.ctx;
      const t = ctx.currentTime;
      const nodes: AudioNode[] = [];
      const sources: AudioScheduledSourceNode[] = [];

      const mix = ctx.createGain();
      mix.gain.value = 0.22;
      const vib = ctx.createOscillator();
      vib.frequency.value = 5.5;
      const vibGain = ctx.createGain();
      vibGain.gain.value = 9;
      vib.connect(vibGain);
      sources.push(vib);
      nodes.push(mix, vib, vibGain);

      for (const f of [440, 554.37, 659.25, 880]) {
        const o = ctx.createOscillator();
        o.type = 'sawtooth';
        o.frequency.value = f;
        o.detune.value = (Math.random() - 0.5) * 14;
        vibGain.connect(o.detune);
        o.connect(mix);
        sources.push(o);
        nodes.push(o);
      }
      const sub = ctx.createOscillator();
      sub.type = 'sine';
      sub.frequency.value = 220;
      const subGain = ctx.createGain();
      subGain.gain.value = 0.5;
      sub.connect(subGain);
      sources.push(sub);
      nodes.push(sub, subGain);

      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 2400;
      filter.Q.value = 1.5;
      const fl = ctx.createOscillator();
      fl.frequency.value = 0.8;
      const flGain = ctx.createGain();
      flGain.gain.value = 900;
      fl.connect(flGain);
      flGain.connect(filter.frequency);
      sources.push(fl);
      nodes.push(filter, fl, flGain);

      const sizzle = ctx.createBufferSource();
      sizzle.buffer = g.shared.noise;
      sizzle.loop = true;
      const sizzleBp = ctx.createBiquadFilter();
      sizzleBp.type = 'bandpass';
      sizzleBp.frequency.value = 6000;
      sizzleBp.Q.value = 0.8;
      const sizzleGain = ctx.createGain();
      sizzleGain.gain.value = 0.18;
      sizzle.connect(sizzleBp);
      sizzleBp.connect(sizzleGain);
      sources.push(sizzle);
      nodes.push(sizzle, sizzleBp, sizzleGain);

      const env = ctx.createGain();
      env.gain.setValueAtTime(0.0001, t);
      env.gain.setTargetAtTime(0.09, t, 0.03);
      const send = ctx.createGain();
      send.gain.value = 0.35;
      nodes.push(env, send);

      mix.connect(filter);
      subGain.connect(filter);
      filter.connect(env);
      sizzleGain.connect(env);
      env.connect(g.sfxDry);
      env.connect(send);
      send.connect(g.sfxWet);

      for (const s of sources) s.start(t);
      this.beam = { env, sources, nodes };
    } catch {
      /* ignore */
    }
  }

  beamStop(): void {
    this.stopBeam(0.18);
  }

  // ------------------------------------------------------------------- music

  playMusic(track: MusicTrack): void {
    try {
      this.wantTrack = track;
      this.g?.music.play(track);
    } catch {
      /* ignore */
    }
  }

  setIntensity(level: number): void {
    try {
      this.intensity = clamp(Number.isFinite(level) ? level : 0, 0, 1);
      this.g?.music.setIntensity(this.intensity);
    } catch {
      /* ignore */
    }
  }

  /** Melody notes of the playing track (audio-clock times), for tapping along. Empty when silent. */
  melodyOnsets(): readonly MelodyOnset[] {
    const g = this.live();
    return g && this.musicOn ? g.music.melodyOnsets() : [];
  }

  /**
   * The audio-clock time the listener was hearing at `perfMs` (a performance.now() time, such as
   * an event's timeStamp), or null without running audio.
   */
  heardTime(perfMs: number): number | null {
    const g = this.live();
    if (!g || g.ctx.state !== 'running') return null;
    const ctx = g.ctx as AudioContext;
    const now = nowMs();
    if (!Number.isFinite(perfMs) || Math.abs(now - perfMs) > 5000) perfMs = now; // old epoch-based timestamps
    const latency = (ctx.outputLatency || 0) + (ctx.baseLatency || 0);
    const rough = ctx.currentTime - latency - (now - perfMs) / 1000;
    try {
      const ts = ctx.getOutputTimestamp?.();
      if (ts && ts.contextTime && ts.performanceTime) {
        const t = ts.contextTime + (perfMs - ts.performanceTime) / 1000;
        if (Math.abs(t - rough) < 0.3) return t;
      }
    } catch {
      /* fall back to the rough estimate */
    }
    return rough;
  }

  /** Briefly lowers the music (for stingers / big moments). */
  duck(seconds: number): void {
    try {
      const g = this.g;
      if (!g) return;
      const now = g.ctx.currentTime;
      const end = Math.max(now + Math.max(0.1, seconds), this.duckUntil);
      this.duckUntil = end;
      for (const d of [g.duckDry, g.duckWet]) {
        const p = d.gain;
        p.cancelScheduledValues(now);
        p.setValueAtTime(Math.max(0.0001, p.value), now);
        p.linearRampToValueAtTime(DUCK_LEVEL, now + 0.08);
        p.setValueAtTime(DUCK_LEVEL, end);
        p.linearRampToValueAtTime(1, end + 0.6);
      }
    } catch {
      /* ignore */
    }
  }

  // ----------------------------------------------------------------- private

  private init(): void {
    if (this.g || this.failed) return;
    if (typeof window === 'undefined') {
      this.failed = true;
      return;
    }
    const w = window as unknown as { AudioContext?: AudioCtor; webkitAudioContext?: AudioCtor };
    const AC = w.AudioContext || w.webkitAudioContext;
    if (!AC) {
      this.failed = true;
      return;
    }
    let ctx: AudioContext;
    try {
      ctx = new AC({ latencyHint: 'interactive' });
    } catch {
      try {
        ctx = new AC();
      } catch {
        this.failed = true;
        return;
      }
    }

    const gain = (v: number, to: AudioNode): GainNode => {
      const n = ctx.createGain();
      n.gain.value = v;
      n.connect(to);
      return n;
    };

    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14;
    comp.knee.value = 10;
    comp.ratio.value = 3.5;
    comp.attack.value = 0.004;
    comp.release.value = 0.22;
    comp.connect(ctx.destination);
    const master = gain(0.9, comp);

    const revOut = gain(0.75, master);
    const conv = ctx.createConvolver();
    conv.buffer = createImpulse(ctx, 2.2);
    conv.connect(revOut);
    const revIn = gain(1, conv);

    const sfxLevel = this.sfxOn ? SFX_LEVEL : 0;
    const musLevel = this.musicOn ? MUSIC_LEVEL : 0;
    const sfxDry = gain(sfxLevel, master);
    const sfxWet = gain(sfxLevel, revIn);
    const duckDry = gain(1, master);
    const duckWet = gain(1, revIn);
    const musDry = gain(musLevel, duckDry);
    const musWet = gain(musLevel, duckWet);

    const shared = createShared(ctx);
    const sfx = new Synth(ctx, shared, { dry: sfxDry, wet: sfxWet });
    const music = new MusicPlayer(ctx, shared, { dry: musDry, wet: musWet });
    music.enabled = this.musicOn;
    music.setIntensity(this.intensity);

    this.g = { ctx, shared, sfxDry, sfxWet, musDry, musWet, duckDry, duckWet, sfx, music };
    if (this.wantTrack !== 'none') music.play(this.wantTrack);
  }

  /** The graph, if sound may be produced right now. */
  private live(): Graph | null {
    const g = this.g;
    if (!g || this.userSuspended) return null;
    const st = g.ctx.state;
    if (st === 'running') return g;
    // Allow a short grace period right after unlock() while resume() is pending.
    if (st === 'suspended' && nowMs() - this.unlockAt < 400) return g;
    return null;
  }

  private stopSustain(v: Sustain, release: number): void {
    const g = this.g;
    if (!g) return;
    const t = g.ctx.currentTime;
    try {
      const p = v.env.gain;
      p.cancelScheduledValues(t);
      p.setValueAtTime(Math.max(0.0001, p.value), t);
      p.linearRampToValueAtTime(0.0001, t + release);
    } catch {
      /* ignore */
    }
    for (const s of v.sources) {
      try {
        s.stop(t + release + 0.05);
      } catch {
        /* ignore */
      }
    }
    const first = v.sources[0];
    if (first) first.onended = () => disconnectAll(v.nodes);
    else disconnectAll(v.nodes);
  }

  private stopCharge(release: number): void {
    try {
      if (!this.charge) return;
      const c = this.charge;
      this.charge = null;
      this.stopSustain(c, release);
    } catch {
      /* ignore */
    }
  }

  private stopBeam(release: number): void {
    try {
      if (!this.beam) return;
      const b = this.beam;
      this.beam = null;
      this.stopSustain(b, release);
    } catch {
      /* ignore */
    }
  }
}
