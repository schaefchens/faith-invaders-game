import { inRect, type Layout } from './layout';
import { clamp } from './math';

/** The event happens in a text field (the name entry at Game Over). */
function typing(e: Event): boolean {
  const t = e.target as HTMLElement | null;
  return !!t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable === true);
}

export class MoveStick {
  pointerId = -1;
  active = false;
  /** Processed analog value -1..1 (deadzone + response curve applied). */
  value = 0;
  /** Knob offset from the stick centre in CSS px (for drawing). */
  knobX = 0;
  knobY = 0;
}

export class FireStick {
  pointerId = -1;
  down = false;
  knobX = 0;
  knobY = 0;
  /** Seconds since the last press (for the press animation). */
  pressAnim = 1;
  /** This touch fired a special: it neither shoots nor charges. */
  special = false;
}

const DEADZONE = 0.07;
/**
 * Both sticks tapped within this many ms (each from rest) fire the special. Two thumbs tapped on
 * purpose land well inside it; ordinary play (thumbs landing one after the other, a fire tap just
 * after starting to steer) mostly falls outside.
 */
const SPECIAL_WINDOW = 100;

export class Input {
  readonly move = new MoveStick();
  readonly fire = new FireStick();
  /** Only gameplay listens to the sticks. */
  enabled = false;
  /** A special can fire right now. Only then do both sticks tapped at once count as the gesture. */
  specialReady: () => boolean = () => false;
  onFirstGesture: (() => void) | null = null;
  onPauseKey: (() => void) | null = null;

  private presses = 0;
  private releases = 0;
  private specials = 0;
  /** When each stick was last touched, and whether the other stick was free at that moment. */
  private downAt = { move: -1e9, fire: -1e9 };
  private fromRest = { move: false, fire: false };
  private keyLeft = false;
  private keyRight = false;
  private keyFire = false;

  constructor(
    private readonly el: HTMLElement,
    private readonly layout: () => Layout,
  ) {}

  /** Give the game keyboard focus (pointerdown's preventDefault would otherwise block it). */
  focus(): void {
    try {
      window.focus();
      this.el.focus({ preventScroll: true });
    } catch {
      /* ignore */
    }
  }

  attach(): void {
    const el = this.el;
    // focusable without showing in the tab order, so key presses reach the game after a tap/click
    el.tabIndex = -1;
    el.style.outline = 'none';
    el.addEventListener('pointerdown', this.onDown, { passive: false });
    el.addEventListener('pointermove', this.onMove, { passive: false });
    el.addEventListener('pointerup', this.onUp);
    el.addEventListener('pointercancel', this.onUp);
    el.addEventListener('lostpointercapture', this.onUp);
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', () => this.releaseAll());
    // Block scrolling, zooming and the iOS callout inside WebViews.
    const stop = (e: Event): void => {
      if ((e.target as HTMLElement | null)?.closest?.('.scroll')) return;
      e.preventDefault();
    };
    document.addEventListener('touchmove', stop, { passive: false });
    document.addEventListener('gesturestart', stop as EventListener, { passive: false });
    document.addEventListener('contextmenu', (e) => {
      if (!typing(e)) e.preventDefault(); // a text field keeps its paste menu
    });
    document.addEventListener(
      'pointerdown',
      (e) => {
        this.onFirstGesture?.();
        if (!typing(e)) this.focus(); // a tap into a text field keeps its focus (and keyboard)
      },
      { capture: true, passive: true },
    );
  }

  /** Number of fire presses since the last call. */
  consumePresses(): number {
    const p = this.presses;
    this.presses = 0;
    return p;
  }

  consumeReleases(): number {
    const r = this.releases;
    this.releases = 0;
    return r;
  }

  /** Special gestures since the last call (both sticks tapped at once, or the special key). */
  consumeSpecials(): number {
    const n = this.specials;
    this.specials = 0;
    return n;
  }

  get fireHeld(): boolean {
    return (this.fire.down && !this.fire.special) || this.keyFire;
  }

  get moveValue(): number {
    if (this.move.active) return this.move.value;
    return (this.keyRight ? 1 : 0) - (this.keyLeft ? 1 : 0);
  }

  update(dt: number): void {
    this.fire.pressAnim += dt;
    if (!this.move.active) {
      const target = (this.keyRight ? 1 : 0) - (this.keyLeft ? 1 : 0);
      const L = this.layout();
      this.move.knobX += (target * L.move.r * 0.6 - this.move.knobX) * Math.min(1, dt * 18);
      this.move.knobY += (0 - this.move.knobY) * Math.min(1, dt * 18);
    }
    if (!this.fire.down) {
      this.fire.knobX *= Math.max(0, 1 - dt * 16);
      this.fire.knobY *= Math.max(0, 1 - dt * 16);
    }
  }

  releaseAll(): void {
    if (this.fire.down || this.keyFire) this.releases++;
    this.move.active = false;
    this.move.pointerId = -1;
    this.move.value = 0;
    this.fire.down = false;
    this.fire.pointerId = -1;
    this.fire.special = false;
    this.keyLeft = this.keyRight = this.keyFire = false;
  }

  reset(): void {
    this.releaseAll();
    this.presses = 0;
    this.releases = 0;
    this.specials = 0;
  }

  /**
   * A stick was just touched. If a special is ready, and the other stick is held and was itself
   * touched from rest (both sticks free) a moment ago, the two taps together fire the special.
   * A fire tap that comes second belongs to the special: it neither shoots nor charges. A fire
   * touch that came first has already shot and stays a normal fire touch (hold it and it charges).
   * With no special ready the sticks never swallow a touch.
   */
  private touched(which: 'move' | 'fire', now: number): void {
    const other = which === 'move' ? 'fire' : 'move';
    const otherDown = other === 'move' ? this.move.active : this.fire.down;
    this.downAt[which] = now;
    this.fromRest[which] = !otherDown;
    if (!otherDown || !this.fromRest[other] || now - this.downAt[other] > SPECIAL_WINDOW) return;
    if (!this.specialReady()) return;
    this.specials++;
    this.fromRest.move = this.fromRest.fire = false;
    if (which === 'fire') {
      this.fire.special = true;
      this.presses = Math.max(0, this.presses - 1);
    }
  }

  private setMove(x: number, y: number): void {
    const L = this.layout().move;
    const dx = (x - L.cx) / (L.r * 0.85);
    const d = clamp(dx, -1, 1);
    const a = Math.abs(d);
    this.move.value = a < DEADZONE ? 0 : Math.sign(d) * Math.pow((a - DEADZONE) / (1 - DEADZONE), 1.25);
    this.move.knobX = clamp(x - L.cx, -L.r * 0.62, L.r * 0.62);
    this.move.knobY = clamp((y - L.cy) * 0.3, -L.r * 0.16, L.r * 0.16);
  }

  private setFireKnob(x: number, y: number): void {
    const L = this.layout().fire;
    this.fire.knobX = clamp((x - L.cx) * 0.22, -L.r * 0.18, L.r * 0.18);
    this.fire.knobY = clamp((y - L.cy) * 0.22, -L.r * 0.18, L.r * 0.18);
  }

  private onDown = (e: PointerEvent): void => {
    e.preventDefault();
    if (!this.enabled) return;
    const L = this.layout();
    const x = e.clientX;
    const y = e.clientY;
    if (!this.move.active && inRect(L.move.zone, x, y)) {
      this.move.active = true;
      this.move.pointerId = e.pointerId;
      this.setMove(x, y);
      this.touched('move', e.timeStamp);
    } else if (!this.fire.down && inRect(L.fire.zone, x, y)) {
      this.fire.down = true;
      this.fire.pointerId = e.pointerId;
      this.fire.pressAnim = 0;
      this.fire.special = false;
      this.presses++;
      this.setFireKnob(x, y);
      this.touched('fire', e.timeStamp);
    } else {
      return;
    }
    try {
      this.el.setPointerCapture(e.pointerId);
    } catch {
      /* ignore */
    }
  };

  private onMove = (e: PointerEvent): void => {
    if (e.pointerId === this.move.pointerId && this.move.active) {
      e.preventDefault();
      this.setMove(e.clientX, e.clientY);
    } else if (e.pointerId === this.fire.pointerId && this.fire.down) {
      e.preventDefault();
      this.setFireKnob(e.clientX, e.clientY);
    }
  };

  private onUp = (e: PointerEvent): void => {
    if (e.pointerId === this.move.pointerId) {
      this.move.active = false;
      this.move.pointerId = -1;
      this.move.value = 0;
    }
    if (e.pointerId === this.fire.pointerId) {
      this.fire.down = false;
      this.fire.pointerId = -1;
      if (!this.fire.special) this.releases++;
      this.fire.special = false;
    }
  };

  private onKeyDown = (e: KeyboardEvent): void => {
    if (typing(e)) return; // the name at Game Over: keys are letters, not controls
    const k = e.code;
    if (k === 'KeyP' || k === 'Escape') {
      this.onPauseKey?.();
      return;
    }
    if (!this.enabled) return;
    if (k === 'ArrowLeft' || k === 'KeyA') this.keyLeft = true;
    else if (k === 'ArrowRight' || k === 'KeyD') this.keyRight = true;
    else if (k === 'ShiftLeft' || k === 'ShiftRight' || k === 'KeyE' || k === 'ArrowDown' || k === 'KeyS') {
      if (!e.repeat) this.specials++;
    }
    else if (k === 'Space' || k === 'KeyK' || k === 'KeyJ' || k === 'ArrowUp' || k === 'KeyW') {
      e.preventDefault();
      if (!this.keyFire && !e.repeat) {
        this.keyFire = true;
        this.fire.pressAnim = 0;
        this.presses++;
      }
    } else return;
    e.preventDefault();
  };

  private onKeyUp = (e: KeyboardEvent): void => {
    if (typing(e)) return;
    const k = e.code;
    if (k === 'ArrowLeft' || k === 'KeyA') this.keyLeft = false;
    else if (k === 'ArrowRight' || k === 'KeyD') this.keyRight = false;
    else if (k === 'Space' || k === 'KeyK' || k === 'KeyJ' || k === 'ArrowUp' || k === 'KeyW') {
      if (this.keyFire) {
        this.keyFire = false;
        this.releases++;
      }
    }
  };
}
