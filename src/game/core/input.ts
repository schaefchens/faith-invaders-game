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

/**
 * One hand: a single stick under the thumb, drawn like a bow. Slide sideways to move, pull down to
 * shoot. The stick sits where the thumb comes down; when the thumb lifts, it goes back to rest on
 * that side of the panel.
 */
export class BowStick {
  /** The stick's centre in CSS px (where the thumb came down, moved along as described in setBow). */
  cx = 0;
  cy = 0;
  /** Has a place yet (the first frame puts it straight at its rest). */
  placed = false;
  /** Rests on the left (the thumb last came down on the left half). Right-handed is the default. */
  left = false;
  /** Knob offset from the centre in CSS px (for drawing). */
  knobX = 0;
  knobY = 0;
  /** The thumb's last position (to tell a sideways slide from a pull). */
  lastX = 0;
  lastY = 0;
}

const DEADZONE = 0.07;
/** One hand: pull the stick this far down (CSS px) to draw the bow, which shoots… */
const PULL = 22;
/** …a little further while it is pushed sideways (per px), so a thumb sweeping in an arc doesn't shoot… */
const PULL_SIDE = 0.3;
/** …come back up to within this much to let go (lifting the thumb lets go too)… */
const PULL_OFF = 8;
/** …and a deeper pull drags the centre down along, so letting go is never far. */
const PULL_MAX = 56;

/** Stick deflection -1..1 → move value: deadzone, then a gentle response curve. */
function stickCurve(d: number): number {
  const a = Math.abs(d);
  return a < DEADZONE ? 0 : Math.sign(d) * Math.pow((a - DEADZONE) / (1 - DEADZONE), 1.25);
}
/**
 * Both sticks tapped within this many ms (each from rest) fire the special. Two thumbs tapped on
 * purpose land well inside it; ordinary play (thumbs landing one after the other, a fire tap just
 * after starting to steer) mostly falls outside.
 */
const SPECIAL_WINDOW = 100;

export class Input {
  readonly move = new MoveStick();
  readonly fire = new FireStick();
  readonly bow = new BowStick();
  /** Only gameplay listens to the sticks. */
  enabled = false;
  /** A special can fire right now. Only then do both sticks tapped at once count as the gesture. */
  specialReady: () => boolean = () => false;
  /** The point is on the special's icon in the panel: a tap there fires it (both control modes). */
  specialAt: (x: number, y: number) => boolean = () => false;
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
  private oneHandOn = false;

  constructor(
    private readonly el: HTMLElement,
    private readonly layout: () => Layout,
  ) {}

  /**
   * One-hand controls (a setting): one stick drives both moving and shooting. It fills in the same
   * move value and fire presses / releases as the two sticks, so the game doesn't know the difference.
   */
  get oneHand(): boolean {
    return this.oneHandOn;
  }

  set oneHand(on: boolean) {
    if (on === this.oneHandOn) return;
    this.releaseAll();
    this.oneHandOn = on;
  }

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
    if (this.oneHandOn && !this.move.active) this.restBow(dt);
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

  /** One hand, thumb up: the stick glides back to its rest (the keyboard still nudges its knob). */
  private restBow(dt: number): void {
    const L = this.layout();
    const b = this.bow;
    const rest = b.left ? L.move : L.fire;
    if (!b.placed) {
      b.cx = rest.cx;
      b.cy = rest.cy;
      b.placed = true;
    }
    const k = Math.min(1, dt * 14);
    b.cx += (rest.cx - b.cx) * k;
    b.cy += (rest.cy - b.cy) * k;
    const target = (this.keyRight ? 1 : 0) - (this.keyLeft ? 1 : 0);
    const r = L.fire.r;
    b.knobX += (target * r * 0.6 - b.knobX) * Math.min(1, dt * 18);
    b.knobY += ((this.keyFire ? r * 0.4 : 0) - b.knobY) * Math.min(1, dt * 18);
  }

  /**
   * One hand: the thumb is at (x, y). Sideways it steers like the move stick, measured from the
   * centre; past full deflection the centre follows, so turning round is quick. Pulled down far
   * enough, the bow is drawn: a fire press (one shot), and held, it charges. Coming back up near the
   * centre, or lifting the thumb, lets go (the power shot). Until the bow is drawn the centre
   * follows the thumb up, and down along mostly sideways slides, so only a deliberate pull shoots.
   */
  private setBow(x: number, y: number): void {
    const b = this.bow;
    const r = this.layout().fire.r;
    const R = r * 0.85;
    const mdx = x - b.lastX;
    const mdy = y - b.lastY;
    b.lastX = x;
    b.lastY = y;
    if (x - b.cx > R) b.cx = x - R;
    else if (x - b.cx < -R) b.cx = x + R;
    const dx = x - b.cx;
    this.move.value = stickCurve(dx / R);
    if (!this.fire.down) {
      if (y < b.cy) b.cy = y;
      else if (mdy > 0 && Math.abs(mdx) > 2 * mdy) b.cy = Math.min(y, b.cy + mdy);
      if (y - b.cy > PULL + PULL_SIDE * Math.abs(dx)) {
        this.fire.down = true;
        this.fire.pressAnim = 0;
        this.presses++;
      }
    } else {
      if (y - b.cy > PULL_MAX) b.cy = y - PULL_MAX;
      if (y - b.cy < PULL_OFF) {
        this.fire.down = false;
        this.releases++;
      }
    }
    b.knobX = clamp(dx, -r * 0.62, r * 0.62);
    b.knobY = clamp(y - b.cy, 0, r * 0.62);
  }

  private setMove(x: number, y: number): void {
    const L = this.layout().move;
    const dx = (x - L.cx) / (L.r * 0.85);
    this.move.value = stickCurve(clamp(dx, -1, 1));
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
    if (this.specialReady() && this.specialAt(x, y)) {
      this.specials++;
      return;
    }
    if (this.oneHandOn) {
      // One stick, wherever the thumb comes down: anywhere in the lower half of the screen (some
      // players hold the phone lower and reach higher) or in the panel (landscape: the side margins
      // reach higher). A second finger is ignored.
      const inZone = y >= L.ch / 2 || inRect(L.move.zone, x, y) || inRect(L.fire.zone, x, y);
      if (this.move.active || !inZone) return;
      const b = this.bow;
      this.move.active = true;
      this.move.pointerId = e.pointerId;
      b.cx = b.lastX = x;
      b.cy = b.lastY = y;
      b.placed = true;
      b.left = x < L.cw / 2;
      this.setBow(x, y);
    } else if (!this.move.active && inRect(L.move.zone, x, y)) {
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
      if (this.oneHandOn) this.setBow(e.clientX, e.clientY);
      else this.setMove(e.clientX, e.clientY);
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
      if (this.oneHandOn && this.fire.down) {
        // one hand: lifting the thumb lets go of the bow
        this.fire.down = false;
        this.releases++;
      }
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
