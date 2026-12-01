/**
 * PWA install plumbing for the ?install=1 deep link (same approach as ../bible-quiz-game).
 *
 *  1. Chromium fires `beforeinstallprompt` once, whenever it decides the app is installable —
 *     possibly before this bundle runs. The inline <script> in the PWA's <head> (scripts/build.mjs)
 *     parks it on window.__installPromptEvent; this module adopts it and keeps listening.
 *  2. ?install=1 is latched into sessionStorage at import time, so the intent survives a reload,
 *     and the parameter is then removed from the address bar.
 *  3. prompt() must run on the user-gesture call stack: never await anything before it.
 */

interface InstallEvent extends Event {
  prompt(): Promise<{ outcome: 'accepted' | 'dismissed' } | undefined>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

type W = Window & { __installPromptEvent?: InstallEvent | null };
const w = window as W;

const FLAG = 'faith-invaders:install-requested';

function latch(): boolean {
  let requested = false;
  try {
    const q = new URLSearchParams(window.location.search);
    requested = q.get('install') === '1';
    if (q.has('install')) {
      // tidy the URL so a shared/bookmarked link doesn't keep the flag
      q.delete('install');
      const rest = q.toString();
      history.replaceState(history.state, '', window.location.pathname + (rest ? `?${rest}` : '') + window.location.hash);
    }
  } catch {
    /* malformed query → not requested */
  }
  try {
    if (requested) sessionStorage.setItem(FLAG, '1');
    else requested = sessionStorage.getItem(FLAG) === '1';
  } catch {
    /* no sessionStorage → live without the latch */
  }
  return requested;
}

/** Evaluated once at start-up. */
export const INSTALL_REQUESTED = latch();

export function clearInstallRequest(): void {
  try {
    sessionStorage.removeItem(FLAG);
  } catch {
    /* ignore */
  }
}

let installEvent: InstallEvent | null = w.__installPromptEvent ?? null;
const available = new Set<(e: InstallEvent) => void>();
const installed = new Set<() => void>();

function setEvent(e: InstallEvent | null): void {
  installEvent = e;
  w.__installPromptEvent = e;
  if (e) available.forEach((cb) => cb(e));
}

window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  setEvent(e as InstallEvent);
});

window.addEventListener('appinstalled', () => {
  setEvent(null);
  clearInstallRequest();
  installed.forEach((cb) => cb());
});

export function hasInstallEvent(): boolean {
  return !!installEvent;
}

/** Fires now if the event is already parked. Returns an unsubscribe function. */
export function onInstallAvailable(cb: (e: InstallEvent) => void): () => void {
  available.add(cb);
  if (installEvent) cb(installEvent);
  return () => available.delete(cb);
}

export function onAppInstalled(cb: () => void): () => void {
  installed.add(cb);
  return () => installed.delete(cb);
}

let pending: Promise<'accepted' | 'dismissed' | null> | null = null;

/** Opens the native install dialog. Resolves 'accepted' | 'dismissed' | null (browser refused). */
export function promptInstall(): Promise<'accepted' | 'dismissed' | null> {
  if (pending) return pending;
  const evt = installEvent;
  if (!evt) return Promise.resolve(null);
  pending = (async () => {
    try {
      const result = await evt.prompt();
      const choice = result && result.outcome ? result : await evt.userChoice;
      if (installEvent === evt) setEvent(null); // single use
      return choice?.outcome ?? null;
    } catch (err) {
      // NotAllowedError: needs a user gesture — the event still works from a click.
      // InvalidStateError: already used — drop it.
      if ((err as { name?: string })?.name === 'InvalidStateError' && installEvent === evt) setEvent(null);
      return null;
    } finally {
      pending = null;
    }
  })();
  return pending;
}

export type InstallPlatform = 'ios' | 'firefox' | 'safari' | 'other';

/** Only used to pick which written instructions to show when there is no install API. */
export function detectPlatform(): InstallPlatform {
  const ua = navigator.userAgent || '';
  const isIOS = /iPad|iPhone|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
  if (isIOS) return 'ios';
  if (/Firefox\/|FxiOS\//.test(ua)) return 'firefox';
  if (/Safari\//.test(ua) && !/Chrome|Chromium|Edg\/|OPR\//.test(ua)) return 'safari';
  return 'other';
}

/** Already running as the installed app? Then ?install=1 has nothing to offer. */
export function isStandalone(): boolean {
  return (
    window.matchMedia?.('(display-mode: standalone)')?.matches === true ||
    window.matchMedia?.('(display-mode: fullscreen)')?.matches === true ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true ||
    document.referrer.startsWith('android-app://')
  );
}
