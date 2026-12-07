import type {
  GameConfig,
  GameToHostMessage,
  HapticStyle,
  HostToGameMessage,
} from '../../../native/protocol';

declare const __VERSION__: string;
declare const __BUILD__: string;
declare const __PRIVACY_URL__: { en: string; de: string } | null;
declare const __LEADERBOARD_URL__: string | null;
declare const __SUPPORT_EMAIL__: string | null;
export const VERSION: string = typeof __VERSION__ !== 'undefined' ? __VERSION__ : 'dev';
/** Build time (UTC), shown on the title screen. */
export const BUILD: string = typeof __BUILD__ !== 'undefined' ? __BUILD__ : '';

interface RNWebViewGlobal {
  postMessage(data: string): void;
}

type W = Window & {
  ReactNativeWebView?: RNWebViewGlobal;
  __FAITH_INVADERS_CONFIG__?: GameConfig;
  FaithInvaders?: { receive(msg: HostToGameMessage): void; version: string };
};

const w = window as W;

export const config: GameConfig = w.__FAITH_INVADERS_CONFIG__ ?? {};

// Web embedding conveniences: ?lang=de / ?lang=en, ?autostart=1, ?mode=arcade
try {
  const q = new URLSearchParams(window.location.search);
  const lang = q.get('lang');
  if (!config.locale && (lang === 'en' || lang === 'de')) config.locale = lang;
  const mode = q.get('mode');
  if (!config.mode && (mode === 'arcade' || mode === 'standard')) config.mode = mode;
  if (!config.mode && (q.get('arcade') === '1' || q.get('arcade') === '')) config.mode = 'arcade';
  const auto = q.get('autostart');
  if (config.autoStart === undefined && auto !== null) config.autoStart = auto === '' || auto === '1' || auto === 'true';
} catch {
  /* ignore */
}

const isRN = (): boolean =>
  config.bridge === 'react-native' || (config.bridge !== 'web' && !!w.ReactNativeWebView);

const inIframe = ((): boolean => {
  try {
    return window.parent !== window;
  } catch {
    return true;
  }
})();

type Handler = (msg: HostToGameMessage) => void;
const handlers: Handler[] = [];

export function onHostMessage(h: Handler): void {
  handlers.push(h);
}

function dispatch(msg: unknown): void {
  if (!msg || typeof msg !== 'object' || typeof (msg as { type?: unknown }).type !== 'string') return;
  for (const h of handlers) {
    try {
      h(msg as HostToGameMessage);
    } catch (e) {
      console.error(e);
    }
  }
}

w.FaithInvaders = { receive: dispatch, version: VERSION };

// Web embedding (iframe): parent can postMessage({ target: 'faith-invaders', type: 'pause' }).
window.addEventListener('message', (ev: MessageEvent) => {
  let data: unknown = ev.data;
  if (typeof data === 'string') {
    try {
      data = JSON.parse(data);
    } catch {
      return;
    }
  }
  if (data && typeof data === 'object' && (data as { target?: unknown }).target === 'faith-invaders') {
    dispatch(data);
  }
});

/** The privacy notice for this locale: the host's `privacyUrl`, else the built-in one (or none). */
export function privacyUrl(locale: 'en' | 'de'): string | null {
  if (config.privacyUrl !== undefined) return config.privacyUrl || null;
  const builtIn = typeof __PRIVACY_URL__ !== 'undefined' ? __PRIVACY_URL__ : null;
  return builtIn ? builtIn[locale] : null;
}

/** The online highscore list's API: the host's `leaderboardUrl`, else the built-in one (or none). */
export function leaderboardUrl(): string | null {
  if (config.leaderboardUrl !== undefined) return config.leaderboardUrl || null;
  return typeof __LEADERBOARD_URL__ !== 'undefined' ? __LEADERBOARD_URL__ : null;
}

/** Where players report an offensive name in the highscore list (publisher.config.mjs). */
export function supportEmail(): string | null {
  return typeof __SUPPORT_EMAIL__ !== 'undefined' ? __SUPPORT_EMAIL__ : null;
}

/** Opens a link outside the game: the React Native host opens it, browsers get a new tab. */
export function openUrl(url: string): void {
  if (!/^(https?:|mailto:)/i.test(url)) return;
  if (isRN()) {
    send({ type: 'openUrl', url });
    return;
  }
  try {
    window.open(url, '_blank', 'noopener');
  } catch {
    /* ignore */
  }
}

export function send(msg: GameToHostMessage): void {
  try {
    if (isRN() && w.ReactNativeWebView) {
      w.ReactNativeWebView.postMessage(JSON.stringify(msg));
    } else if (inIframe) {
      window.parent.postMessage({ source: 'faith-invaders', ...msg }, '*');
    }
  } catch {
    /* ignore */
  }
}

// ---------------------------------------------------------------------------
// Haptics
// ---------------------------------------------------------------------------

let hapticsOn = true;
export function setHapticsEnabled(on: boolean): void {
  hapticsOn = on;
}

const MIN_GAP: Record<HapticStyle, number> = {
  selection: 45,
  light: 60,
  medium: 110,
  heavy: 140,
  success: 250,
  warning: 300,
  error: 300,
};
const lastAt: Partial<Record<HapticStyle, number>> = {};
let lastAny = 0;

const WEB_PATTERN: Record<HapticStyle, number | number[]> = {
  selection: 6,
  light: 12,
  medium: 22,
  heavy: 38,
  success: [16, 50, 22],
  warning: [28, 40, 28],
  error: [45, 35, 45, 35, 70],
};

export function haptic(style: HapticStyle): void {
  if (!hapticsOn) return;
  const now = performance.now();
  if (now - (lastAt[style] ?? 0) < MIN_GAP[style]) return;
  // Light ticks should never crowd out stronger feedback.
  if ((style === 'selection' || style === 'light') && now - lastAny < 30) return;
  lastAt[style] = now;
  lastAny = now;
  if (isRN()) {
    send({ type: 'haptic', style });
  } else if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
    try {
      navigator.vibrate(WEB_PATTERN[style]);
    } catch {
      /* ignore */
    }
  }
}
