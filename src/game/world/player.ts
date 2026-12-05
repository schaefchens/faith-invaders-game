import type { SpecialId, WeaponId } from '../../../native/protocol';
import { haptic } from '../core/bridge';
import { BUFF_TIME, OVERCHARGE_SAFE, OVERCHARGE_WARN, WAVE_LONG, WORLD_W, chargeCost, type ShipStats, weaponDef } from '../core/balance';
import { approach, clamp, damp, rand, TAU } from '../core/math';
import { S, blitRot } from '../render/sprites';
import type { Game } from '../game';
import { fireCharged, fireTap } from './shots';

export interface Buffs {
  wings: number;
  fire: number;
  loaves: number;
  manna: number;
}

export interface SustainedBeam {
  t: number;
  dur: number;
  dps: number;
  w: number;
  /** Enemies the beam passes through before it stops (Infinity: the whole column). */
  pierce: number;
  /** Ship speed multiplier while it burns. */
  slow: number;
}

const HOLD_TO_CHARGE = 0.2;
const MIN_CHARGE = 0.2;

/** A special that is running (Strong Tower, Samson's Strength, Two by Two). */
export interface ActiveSpecial {
  id: SpecialId;
  t: number;
  dur: number;
}

/**
 * The mirrored Dove of "Two by Two": the same ship on the other side of the field. Firing code
 * reads x / vx from it and everything else (weapon, level, buffs, stats) from the real Dove.
 */
export function mirrorOf(p: Player): Player {
  const m = Object.create(p) as Player;
  m.x = WORLD_W - p.x;
  m.vx = -p.vx;
  return m;
}

export class Player {
  x = WORLD_W / 2;
  y = 400;
  vx = 0;
  bank = 0;
  energy = 100;
  shield = 1;
  lives = 3;
  burst = 1;
  reloadT = 0;
  queuedShot = 0;
  holding = false;
  holdT = 0;
  charging = false;
  charge = 0;
  private chargeSpent = 0;
  private chargeFullNotified = false;
  invuln = 0;
  hitFlash = 0;
  shieldFlash = 0;
  buffs: Buffs = { wings: 0, fire: 0, loaves: 0, manna: 0 };
  weapon: WeaponId = 'bolt';
  equipped: WeaponId = 'bolt';
  beam: SustainedBeam | null = null;
  special: ActiveSpecial | null = null;
  /** Armory upgrade level of a weapon (wired to the save by the game). */
  levelOf: (w: WeaponId) => number = () => 0;
  visible = true;
  private flapT = 0;
  private trailT = 0;
  muzzle = 0;
  /** Seconds left on a picked-up weapon capsule (≥ WAVE_LONG/2 means "until the wave ends / a life is lost"). */
  weaponT = 0;
  weaponMax = 0;
  /** Seconds spent charging (the overcharge clock). */
  chargeHold = 0;
  /** 0..1 during the overcharge warning, 0 otherwise. */
  overheat = 0;
  private warned = false;
  private warnTick = 0;

  constructor(public stats: ShipStats) {}

  resetForRun(stats: ShipStats, equipped: WeaponId, worldH: number): void {
    this.stats = stats;
    this.lives = stats.lives;
    this.equipped = equipped;
    this.weapon = equipped;
    this.x = WORLD_W / 2;
    this.y = worldH - 36;
    this.vx = 0;
    this.buffs = { wings: 0, fire: 0, loaves: 0, manna: 0 };
    this.visible = true;
    this.invuln = 0;
    this.resetForWave(stats);
  }

  resetForWave(stats: ShipStats): void {
    this.stats = stats;
    this.shield = stats.maxShield;
    this.energy = stats.maxEnergy;
    this.burst = this.maxBurst;
    this.reloadT = 0;
    this.cancelCharge();
    this.beam = null;
    this.special = null;
  }

  /** Damage multiplier stat with Samson's Strength applied. */
  get damage(): number {
    return this.stats.damage * (this.special?.id === 'samson' ? 2 : 1);
  }
  get mirrored(): boolean {
    return this.special?.id === 'mirror';
  }
  get tower(): boolean {
    return this.special?.id === 'tower';
  }

  /** Upgrade level of the weapon in hand (a picked-up capsule of an unowned weapon is level 0). */
  /** A picked-up capsule fires at least at the level of the equipped weapon. */
  get weaponLevel(): number {
    const own = this.levelOf(this.weapon);
    return this.weapon === this.equipped ? own : Math.max(own, this.levelOf(this.equipped));
  }
  get maxBurst(): number {
    return this.stats.maxBurst + (this.buffs.fire > 0 ? 2 : 0);
  }
  get reload(): number {
    return this.stats.reload * (this.buffs.fire > 0 ? 0.6 : 1);
  }
  get shotCost(): number {
    return this.stats.shotCost * weaponDef(this.weapon).cost_mul * (this.buffs.fire > 0 ? 0.5 : 1);
  }
  get maxSpeed(): number {
    return this.stats.maxSpeed * (this.buffs.wings > 0 ? 1.45 : 1);
  }
  get accel(): number {
    return this.stats.accel * (this.buffs.wings > 0 ? 1.6 : 1);
  }
  get reloadProgress(): number {
    return this.burst >= this.maxBurst ? 1 : this.reloadT / this.reload;
  }

  cancelCharge(): void {
    this.holding = false;
    this.charging = false;
    this.charge = 0;
    this.chargeSpent = 0;
    this.chargeFullNotified = false;
    this.chargeHold = 0;
    this.overheat = 0;
    this.warned = false;
    this.warnTick = 0;
  }

  update(g: Game, dt: number, controls: boolean): void {
    this.flapT += dt * (2.2 + Math.abs(this.vx) / 60);
    this.invuln = Math.max(0, this.invuln - dt);
    if (this.special) {
      this.special.t -= dt;
      if (this.special.t <= 0) this.special = null;
    }
    this.hitFlash = Math.max(0, this.hitFlash - dt);
    this.shieldFlash = Math.max(0, this.shieldFlash - dt);
    this.muzzle = Math.max(0, this.muzzle - dt);
    for (const k of Object.keys(this.buffs) as (keyof Buffs)[]) {
      if (this.buffs[k] > 0) {
        this.buffs[k] = Math.max(0, this.buffs[k] - dt);
      }
    }
    // a picked-up weapon with a time limit (the laser capsule) runs out
    if (this.weapon !== this.equipped && this.weaponT < WAVE_LONG / 2) {
      this.weaponT -= dt;
      if (this.weaponT <= 0) g.capsuleExpired();
    }

    // --- movement: acceleration follows how far the stick is pushed
    const inp = controls ? g.input.moveValue : 0;
    const maxSp = this.maxSpeed * (this.beam ? this.beam.slow : 1);
    const target = inp * maxSp;
    let a: number;
    if (Math.abs(inp) > 0.01) {
      a = this.accel * (0.3 + 0.7 * Math.abs(inp));
      if (Math.sign(target) !== Math.sign(this.vx) && Math.abs(this.vx) > 5) a *= 1.7;
    } else {
      a = this.accel * 1.3;
    }
    this.vx = approach(this.vx, target, a * dt);
    this.x += this.vx * dt;
    const m = 20;
    if (this.x < m) {
      this.x = m;
      if (this.vx < 0) this.vx = 0;
    } else if (this.x > WORLD_W - m) {
      this.x = WORLD_W - m;
      if (this.vx > 0) this.vx = 0;
    }
    this.bank += (clamp(this.vx / maxSp, -1, 1) - this.bank) * damp(10, dt);

    // --- engine trail
    this.trailT -= dt;
    if (this.visible && this.trailT <= 0) {
      this.trailT = 0.025;
      const gold = this.buffs.fire > 0 || this.buffs.wings > 0;
      g.parts.spawn(this.x + rand(-3, 3), this.y + 18, rand(-10, 10) - this.vx * 0.15, rand(50, 90), gold ? 'gold' : 'white', rand(2.5, 4), rand(0.25, 0.45), 1.5, 0, 0.5);
    }

    // --- weapon resources
    const mb = this.maxBurst;
    if (this.burst < mb) {
      this.reloadT += dt;
      while (this.reloadT >= this.reload && this.burst < mb) {
        this.reloadT -= this.reload;
        this.burst++;
      }
    } else {
      this.reloadT = 0;
      if (this.burst > mb) this.burst = mb;
    }
    const regen = this.stats.energyRegen * (this.buffs.manna > 0 ? 2.2 : 1) * (this.charging ? 0.35 : 1);
    this.energy = Math.min(this.stats.maxEnergy, this.energy + regen * dt);

    if (this.beam) {
      this.beam.t += dt;
      if (this.beam.t >= this.beam.dur) {
        this.beam = null;
        g.audio.beamStop();
      }
    }

    if (!controls) {
      if (this.charging) {
        g.audio.chargeStop();
        this.energy += this.chargeSpent;
      }
      this.cancelCharge();
      g.input.consumePresses();
      g.input.consumeReleases();
      return;
    }

    // --- fire button: tap = shot, hold = charge, release = power shot
    const presses = g.input.consumePresses();
    const releases = g.input.consumeReleases();
    if (presses > 0) {
      this.holding = true;
      this.holdT = 0;
      if (!this.tryFire(g)) this.queuedShot = 0.16;
    }
    if (this.queuedShot > 0) {
      this.queuedShot -= dt;
      if (this.burst >= 1 && this.tryFire(g, true)) this.queuedShot = 0;
    }
    if (this.holding && g.input.fireHeld && !this.beam) {
      this.holdT += dt;
      if (this.holdT > HOLD_TO_CHARGE) this.updateCharge(g, dt);
    }
    if (releases > 0 || (this.holding && !g.input.fireHeld)) {
      this.holding = false;
      if (this.charging) this.releaseCharge(g);
    }
  }

  private updateCharge(g: Game, dt: number): void {
    if (!this.charging) {
      this.charging = true;
      this.charge = 0;
      this.chargeSpent = 0;
      this.chargeFullNotified = false;
      g.audio.chargeStart();
    }
    const full = chargeCost(this.stats.shotCost * weaponDef(this.weapon).cost_mul, this.maxBurst);
    const rate = 1 / (this.stats.chargeTime * (this.buffs.fire > 0 ? 0.7 : 1));
    let dc = Math.min(rate * dt, 1 - this.charge);
    if (dc * full > this.energy) dc = Math.max(0, this.energy / full);
    this.charge += dc;
    this.energy -= dc * full;
    this.chargeSpent += dc * full;
    g.audio.chargeUpdate(this.charge);

    // Overcharge: holding too long blows the ship apart. After a safe spell at full charge comes a
    // one-second warning (shaking, red glow, alarm beeps, vibration pulses) — release in time!
    this.chargeHold += dt;
    const warnAt = this.stats.chargeTime * (this.buffs.fire > 0 ? 0.7 : 1) + OVERCHARGE_SAFE;
    if (this.chargeHold >= warnAt) {
      this.overheat = clamp((this.chargeHold - warnAt) / OVERCHARGE_WARN, 0, 1);
      if (!this.warned) {
        this.warned = true;
        g.overchargeWarning();
      }
      this.warnTick -= dt;
      if (this.warnTick <= 0) {
        this.warnTick = 0.16 - 0.09 * this.overheat;
        g.audio.play('uiTap', { pitch: 1.9 + this.overheat * 0.9, volume: 0.9 });
        haptic('heavy');
      }
      if (this.overheat >= 1) {
        g.overchargeExplode();
        return;
      }
    }

    if (this.charge >= 0.995 && !this.chargeFullNotified) {
      this.chargeFullNotified = true;
      g.audio.play('chargeFull');
      haptic('light');
      g.rings.add(this.x, this.y - 18, 4, 28, 0.35, 'rgba(255,230,160,1)', 2.5);
    }
    // light gathering at the beak
    if (Math.random() < 0.5 + this.charge) {
      const a = rand(0, TAU);
      const r = rand(18, 30);
      const px = this.x + Math.cos(a) * r;
      const py = this.y - 18 + Math.sin(a) * r;
      g.parts.spawn(px, py, (this.x - px) * 4, (this.y - 18 - py) * 4, this.charge >= 0.995 ? 'gold' : 'white', rand(2, 3.5), 0.22, 0);
    }
  }

  private releaseCharge(g: Game): void {
    g.audio.chargeStop();
    if (this.charge >= MIN_CHARGE) {
      const n = g.shots.length;
      fireCharged(g, this, this.charge);
      // the mirrored Dove fires too; a charged Ray is mirrored by updateBeam
      if (this.mirrored && this.weapon !== 'laser') {
        const charge = this.charge;
        g.mirrorFire(() => fireCharged(g, mirrorOf(this), charge));
      }
      this.markMighty(g, n);
      this.burst = 0;
      this.reloadT = 0;
      haptic('heavy');
    } else {
      this.energy = Math.min(this.stats.maxEnergy, this.energy + this.chargeSpent);
    }
    this.charging = false;
    this.charge = 0;
    this.chargeSpent = 0;
    this.chargeHold = 0;
    this.overheat = 0;
    this.warned = false;
    this.warnTick = 0;
  }

  tryFire(g: Game, quiet = false): boolean {
    if (this.beam) return false;
    if (this.burst < 1) return false;
    const cost = this.shotCost;
    if (this.energy < cost) {
      if (!quiet) g.noLight();
      return false;
    }
    this.burst -= 1;
    this.energy -= cost;
    const n = g.shots.length;
    fireTap(g, this);
    if (this.mirrored) g.mirrorFire(() => fireTap(g, mirrorOf(this)));
    this.markMighty(g, n);
    g.firedCount++;
    this.muzzle = 0.08;
    haptic('selection');
    return true;
  }

  /** Shots fired under Samson's Strength look mightier. */
  private markMighty(g: Game, from: number): void {
    if (this.special?.id !== 'samson') return;
    for (let i = from; i < g.shots.length; i++) g.shots[i].mighty = true;
  }

  draw(ctx: CanvasRenderingContext2D, g: Game): void {
    if (!this.visible) return;
    if (this.special) this.drawSpecial(ctx, g);
    if (this.invuln > 0.65 && this.hitFlash <= 0) {
      // blinking while invulnerable; with Flashes off it stays steadily see-through instead
      if (!g.save.data.settings.flashes) ctx.globalAlpha = 0.55;
      else if (Math.floor(this.invuln * 14) % 2 === 0) ctx.globalAlpha = 0.35;
    }
    const frames = this.buffs.wings > 0 || this.buffs.fire > 0 ? S.doveGold : S.dove;
    const ph = (Math.sin(this.flapT * 5) + 1) / 2;
    const f = ph < 0.33 ? 0 : ph < 0.66 ? 1 : 2;
    const tilt = this.bank * 0.22;
    const sx = 1 - Math.abs(this.bank) * 0.12;
    // overcharge warning: the ship shakes harder and harder
    const shake = this.overheat > 0 ? 1 + 3.5 * this.overheat : 0;
    const jx = shake ? rand(-shake, shake) : 0;
    const jy = shake ? rand(-shake, shake) * 0.6 : 0;
    blitRot(ctx, frames[f], this.x + jx, this.y + jy, tilt + (shake ? rand(-0.05, 0.05) * shake : 0), sx, 1);
    ctx.globalAlpha = 1;
    if (this.mirrored && this.special) {
      // Two by Two: the mirrored Dove on the other side, a little translucent
      ctx.globalAlpha = 0.8 * this.specialFade(this.special);
      blitRot(ctx, frames[f], WORLD_W - this.x - jx, this.y + jy, -tilt, sx, 1);
      ctx.globalAlpha = 1;
    }

    // shield: a subtle bubble with one rim segment per charge, so the player always sees what's left
    if (g.scene === 'play') this.drawShield(ctx, g);

    // charge orb at the beak (and at the mirrored Dove's)
    for (const cx of this.mirrored ? [this.x, WORLD_W - this.x] : [this.x]) this.drawBeak(ctx, g, cx);
  }

  private drawBeak(ctx: CanvasRenderingContext2D, g: Game, x: number): void {
    if (this.charging && this.charge > 0.02) {
      ctx.globalCompositeOperation = 'lighter';
      const c = this.charge;
      const full = c >= 0.995;
      const pulse = full ? 1 + 0.15 * Math.sin(g.t * 24) : 1;
      const s = (6 + c * 14) * pulse;
      ctx.globalAlpha = 0.6 + c * 0.4;
      const hot = this.overheat > 0;
      ctx.drawImage(S.glow[hot ? 'red' : full ? 'gold' : 'white'].c, x - s, this.y - 20 - s, s * 2, s * 2);
      if (hot) {
        // pulsing red danger ring around the ship
        ctx.globalAlpha = 0.35 + 0.45 * Math.abs(Math.sin(g.t * (14 + this.overheat * 16)));
        ctx.strokeStyle = '#ff4a5a';
        ctx.lineWidth = 2 + this.overheat * 2;
        ctx.beginPath();
        ctx.arc(x, this.y - 4, 30 + this.overheat * 4, 0, TAU);
        ctx.stroke();
        ctx.globalAlpha = 0.6 + c * 0.4;
      }
      ctx.globalAlpha = c;
      const fs = 0.25 + c * 0.35;
      ctx.save();
      ctx.translate(x, this.y - 20);
      ctx.rotate(g.t * 2);
      ctx.drawImage(S.flare.c, (-S.flare.w * fs) / 2, (-S.flare.h * fs) / 2, S.flare.w * fs, S.flare.h * fs);
      ctx.restore();
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
    }

    if (this.muzzle > 0) {
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = this.muzzle / 0.08;
      const s = 12;
      ctx.drawImage(S.glow.gold.c, x - s, this.y - 22 - s, s * 2, s * 2);
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
    }
  }

  /** 0..1: fades a special's visuals in and out. */
  private specialFade(sp: ActiveSpecial): number {
    return clamp(Math.min((sp.dur - sp.t) / 0.25, sp.t / 0.5), 0, 1);
  }

  /** Behind the Dove: the Strong Tower's dome, Samson's glow, the mirrored Dove's halo. */
  private drawSpecial(ctx: CanvasRenderingContext2D, g: Game): void {
    const sp = this.special;
    if (!sp) return;
    const k = this.specialFade(sp);
    ctx.globalCompositeOperation = 'lighter';
    if (sp.id === 'tower') {
      const R = 34 + 1.5 * Math.sin(g.t * 5);
      ctx.globalAlpha = 0.35 * k;
      ctx.drawImage(S.glow.gold.c, this.x - R * 1.5, this.y - 2 - R * 1.5, R * 3, R * 3);
      ctx.globalAlpha = 0.85 * k;
      ctx.strokeStyle = '#ffe7a8';
      ctx.lineWidth = 2.2;
      ctx.lineCap = 'round';
      // a ring of stones of light, turning slowly
      const n = 10;
      for (let i = 0; i < n; i++) {
        const a0 = g.t * 0.9 + (i / n) * TAU;
        ctx.beginPath();
        ctx.arc(this.x, this.y - 2, R, a0, a0 + (TAU / n) * 0.62);
        ctx.stroke();
      }
      ctx.globalAlpha = 0.18 * k;
      ctx.fillStyle = 'rgb(255,226,150)';
      ctx.beginPath();
      ctx.arc(this.x, this.y - 2, R, 0, TAU);
      ctx.fill();
    } else if (sp.id === 'samson') {
      const s = 30 + 3 * Math.sin(g.t * 6);
      ctx.globalAlpha = 0.55 * k;
      ctx.drawImage(S.glow.orange.c, this.x - s, this.y - 4 - s, s * 2, s * 2);
      ctx.globalAlpha = 0.35 * k;
      ctx.drawImage(S.glow.red.c, this.x - s * 0.7, this.y - 4 - s * 0.7, s * 1.4, s * 1.4);
    } else if (sp.id === 'mirror') {
      const s = 28;
      const mx = WORLD_W - this.x;
      ctx.globalAlpha = 0.45 * k;
      ctx.drawImage(S.glow.cyan.c, mx - s, this.y - 2 - s, s * 2, s * 2);
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  }

  private drawShield(ctx: CanvasRenderingContext2D, g: Game): void {
    const sh = this.shield;
    const max = Math.max(this.stats.maxShield, sh);
    const x = this.x;
    const y = this.y - 1;
    const R = 26.5;
    const flash = this.shieldFlash;
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    if (sh > 0) {
      const pulse = 0.5 + 0.5 * Math.sin(g.t * 3);
      // faint bubble — stronger the more charges are left
      ctx.globalAlpha = Math.min(1, 0.05 + 0.05 * (sh / max) + flash * 1.2);
      ctx.fillStyle = 'rgb(90,160,255)';
      ctx.beginPath();
      ctx.arc(x, y, R, 0, TAU);
      ctx.fill();
      // segmented rim: lit segments = remaining charges
      const gap = max > 1 ? 0.22 : 0.5;
      const seg = (TAU - gap * max) / max;
      for (let i = 0; i < max; i++) {
        const a0 = -Math.PI / 2 + gap / 2 + i * (seg + gap);
        const lit = i < sh;
        ctx.globalAlpha = lit ? Math.min(1, 0.38 + 0.14 * pulse + flash * 2) : 0.07;
        ctx.strokeStyle = flash > 0 ? '#ffffff' : '#8fd0ff';
        ctx.lineWidth = lit ? 1.7 : 1;
        ctx.beginPath();
        ctx.arc(x, y, R, a0, a0 + seg);
        ctx.stroke();
      }
    } else {
      // no shield left: a faint, slowly pulsing broken red ring warns that the next hit counts
      const w = 0.5 + 0.5 * Math.sin(g.t * 4.5);
      ctx.globalAlpha = Math.min(1, 0.1 + 0.1 * w + flash * 2);
      ctx.strokeStyle = flash > 0 ? '#ffffff' : '#ff6b78';
      ctx.lineWidth = 1;
      const dashes = 14;
      const span = TAU / dashes;
      for (let i = 0; i < dashes; i++) {
        const a0 = i * span + g.t * 0.4;
        ctx.beginPath();
        ctx.arc(x, y, R, a0, a0 + span * 0.45);
        ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  }

  /** Standard mode: lasts until the wave ends. Arcade: the classic timed boost. */
  applyBuff(kind: keyof Buffs, arcade: boolean): void {
    this.buffs[kind] = arcade ? BUFF_TIME[kind] : WAVE_LONG;
  }
}
