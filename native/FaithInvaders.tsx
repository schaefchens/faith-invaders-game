import React, {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from 'react';
import { AppState, Linking, StyleSheet, View } from 'react-native';
import type { StyleProp, ViewStyle } from 'react-native';
import { WebView } from 'react-native-webview';
import type { WebViewMessageEvent } from 'react-native-webview';

import { GAME_HTML } from './gameHtml';
import { createVibrationHaptics, throttleHaptics } from './haptics';
import type { HapticHandler } from './haptics';
import { API_GLOBAL, CONFIG_GLOBAL } from './protocol';
import type {
  GameConfig,
  GameSettings,
  GameToHostMessage,
  HapticStyle,
  HostToGameMessage,
  Insets,
  Locale,
  SaveData,
  GameMode,
} from './protocol';

/** AsyncStorage-compatible key/value storage. */
export interface FaithInvadersStorage {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
}

export type GameOverInfo = Omit<Extract<GameToHostMessage, { type: 'gameOver' }>, 'type'>;
export type WaveClearInfo = Omit<Extract<GameToHostMessage, { type: 'waveClear' }>, 'type'>;

export interface FaithInvadersProps {
  style?: StyleProp<ViewStyle>;
  /** Background shown behind / before the WebView. Default `#05060f`. */
  backgroundColor?: string;
  /** UI + scripture language. Read at boot; changing it reloads the game. Default `en`. */
  locale?: Locale;
  /** AsyncStorage-compatible storage. When given (and `initialSave` is undefined) progress is loaded/saved automatically. */
  storage?: FaithInvadersStorage;
  /** Storage key used with `storage`. Default `faith-invaders:save:v1`. */
  storageKey?: string;
  /** Explicit save to boot with (takes precedence over `storage` loading). `null` = fresh start. */
  initialSave?: SaveData | null;
  /** Overrides for sound / music / haptics / flashes settings. Changes are forwarded live. */
  settings?: Partial<GameSettings>;
  /** Extra safe-area padding in px (added on top of the WebView's own env(safe-area-inset-*)). Forwarded live. */
  safeAreaInsets?: Partial<Insets>;
  /** Called whenever the game persists progress. */
  onSave?: (save: SaveData) => void;
  onReady?: (version: string) => void;
  onGameStart?: () => void;
  onWaveStart?: (wave: number) => void;
  onWaveClear?: (info: WaveClearInfo) => void;
  onGameOver?: (info: GameOverInfo) => void;
  /**
   * An achievement was earned (ids: see SaveData.achievements), e.g. to mirror it to Game Center or
   * Play Games. The game shows it itself.
   */
  onAchievement?: (id: string, tier: 'bronze' | 'silver' | 'gold' | 'platinum') => void;
  /** Raw access to every message coming from the game. */
  onMessage?: (message: GameToHostMessage) => void;
  /** When provided, the game shows an "Exit" button; tapping it calls this. */
  onExit?: () => void;
  /**
   * Show the "Reset progress" link (with confirmation) on the title screen. Default `true`.
   * Set `false` if your app offers its own reset (call `ref.resetProgress()`).
   */
  showResetButton?: boolean;
  /**
   * Skip the title screen and start playing immediately, as if the player had tapped "Play".
   * Read at boot. Sound starts with the player's first touch. Default `false`.
   */
  autoStart?: boolean;
  /**
   * 'standard' (default): falling pickups last until the end of the wave. 'arcade': classic rules,
   * boosts and capsule weapons persist across waves. Read at boot.
   */
  mode?: GameMode;
  /**
   * Privacy notice linked on the title screen. Default: the game's own notice (EN/DE).
   * Pass your app's policy URL instead, or `null` to hide the link. Read at boot.
   */
  privacyUrl?: string | null;
  /**
   * The online API the game uses (the game's own `scores.php`, see server/api): the highscore list
   * and Player ID & backup. Default: the game's own server. Pass `null` to turn both off: no
   * Highscores button, no name entry at Game Over, no backup, nothing is sent. Read at boot.
   */
  leaderboardUrl?: string | null;
  /**
   * Your app's version, shown on the title screen instead of the game's (e.g. "v1.0.0 (10)"). With
   * `updateUrl` (the website's app-version.json) the game offers a newer APK when there is one: pass
   * it only for an Android app installed from that APK, not from a store. Read at boot.
   */
  app?: GameConfig['app'];
  /**
   * Called when the player taps a link in the game (the privacy notice). Default: `Linking.openURL`.
   * Use it to open an in-app browser instead.
   */
  onOpenUrl?: (url: string) => void;
  /** Master switch for host-side haptics. Default `true`. */
  hapticsEnabled?: boolean;
  /** Custom haptic handler (e.g. `createExpoHaptics(Haptics)`). Defaults to the RN `Vibration` adapter. */
  onHaptic?: (style: HapticStyle) => void;
  /** Pause the game when the app goes to background / inactive. Default `true`. */
  pauseOnBackground?: boolean;
  /** Controlled pause: `true` → pause, `false` → resume (audio; the player continues from the pause menu). */
  paused?: boolean;
  /** Rendered while the save is loading from `storage`. */
  loadingView?: React.ReactNode;
}

export interface FaithInvadersHandle {
  /** Pause gameplay (shows the pause menu) and suspend audio. */
  pause(): void;
  /** Resume audio after a host-side pause. The player continues from the pause menu. */
  resume(): void;
  /** Abort the current run and return to the title screen. */
  restart(): void;
  /**
   * Wipe progress back to starting conditions (talents, upgrades, weapons, best score) and return
   * to the title screen; the next game starts at wave 1. Sound/vibration settings are kept.
   * The fresh save is written to `storage` and reported via `onSave`.
   */
  resetProgress(): void;
  setSettings(settings: Partial<GameSettings>): void;
  postMessage(message: HostToGameMessage): void;
}

/** Imperative methods of the WebView instance that we use. */
interface WebViewInstance {
  injectJavaScript(script: string): void;
}

// react-native-webview types the component as a FunctionComponent without `ref`; the runtime
// component forwards refs to an instance exposing injectJavaScript().
const GameWebView = WebView as unknown as React.ComponentType<
  React.ComponentProps<typeof WebView> & React.RefAttributes<WebViewInstance>
>;

const DEFAULT_STORAGE_KEY = 'faith-invaders:save:v1';
const DEFAULT_BACKGROUND = '#05060f';
const SAVE_DEBOUNCE_MS = 250;
const MAX_QUEUE = 64;

/** Serialises a value for embedding in JS source (safe inside <script> and with U+2028/9). */
function toJsLiteral(value: unknown): string {
  return JSON.stringify(value)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}

function isSaveData(value: unknown): value is SaveData {
  return (
    !!value &&
    typeof value === 'object' &&
    (value as { v?: unknown }).v === 1 &&
    typeof (value as { talents?: unknown }).talents === 'number'
  );
}

function parseGameMessage(raw: string): GameToHostMessage | null {
  try {
    const msg = JSON.parse(raw) as unknown;
    if (msg && typeof msg === 'object' && typeof (msg as { type?: unknown }).type === 'string') {
      return msg as GameToHostMessage;
    }
  } catch {
    // ignore malformed messages
  }
  return null;
}

/**
 * Inlines the config as the first script in <head>. This is the reliable path on both platforms
 * (Android's document-start injection depends on the WebView version); the same assignment is
 * also passed via `injectedJavaScriptBeforeContentLoaded`.
 */
function buildHtml(configScript: string): string {
  const tag = `<script>${configScript}</script>`;
  const headMatch = /<head[^>]*>/i.exec(GAME_HTML);
  if (headMatch) {
    const at = headMatch.index + headMatch[0].length;
    return GAME_HTML.slice(0, at) + tag + GAME_HTML.slice(at);
  }
  return tag + GAME_HTML;
}

interface BootState {
  save: SaveData | null;
  generation: number;
}

export const FaithInvaders = forwardRef<FaithInvadersHandle, FaithInvadersProps>(function FaithInvaders(
  props,
  ref,
) {
  const {
    style,
    backgroundColor = DEFAULT_BACKGROUND,
    locale = 'en',
    storage,
    storageKey = DEFAULT_STORAGE_KEY,
    initialSave,
    settings,
    safeAreaInsets,
    pauseOnBackground = true,
    paused,
    loadingView,
  } = props;

  // Latest props for event handlers without re-creating callbacks.
  const propsRef = useRef(props);
  propsRef.current = props;

  const webViewRef = useRef<WebViewInstance>(null);
  const readyRef = useRef(false);
  const queueRef = useRef<HostToGameMessage[]>([]);
  const latestSaveRef = useRef<SaveData | null>(null);
  const pendingWriteRef = useRef<{ timer: ReturnType<typeof setTimeout> | null; value: string | null }>({
    timer: null,
    value: null,
  });

  // ---- boot / persistence -------------------------------------------------

  const [boot, setBoot] = useState<BootState | null>(() => {
    if (initialSave !== undefined || !storage) {
      const save = isSaveData(initialSave) ? initialSave : null;
      latestSaveRef.current = save;
      return { save, generation: 0 };
    }
    return null; // load from storage first
  });

  useEffect(() => {
    if (boot) return;
    let cancelled = false;
    (async () => {
      let save: SaveData | null = null;
      try {
        const raw = await storage!.getItem(storageKey);
        if (raw) {
          const parsed = JSON.parse(raw) as unknown;
          if (isSaveData(parsed)) save = parsed;
        }
      } catch {
        // corrupt or unavailable storage → fresh start
      }
      if (!cancelled) {
        latestSaveRef.current = save;
        setBoot({ save, generation: 0 });
      }
    })();
    return () => {
      cancelled = true;
    };
    // Load exactly once on mount.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const flushWrite = useCallback(() => {
    const pending = pendingWriteRef.current;
    if (pending.timer) {
      clearTimeout(pending.timer);
      pending.timer = null;
    }
    const value = pending.value;
    pending.value = null;
    const store = propsRef.current.storage;
    if (value == null || !store) return;
    try {
      const key = propsRef.current.storageKey ?? DEFAULT_STORAGE_KEY;
      Promise.resolve(store.setItem(key, value)).catch(() => {});
    } catch {
      // never crash on storage errors
    }
  }, []);

  const scheduleWrite = useCallback(
    (save: SaveData) => {
      if (!propsRef.current.storage) return;
      let value: string;
      try {
        value = JSON.stringify(save);
      } catch {
        return;
      }
      const pending = pendingWriteRef.current;
      pending.value = value;
      if (pending.timer) clearTimeout(pending.timer);
      pending.timer = setTimeout(flushWrite, SAVE_DEBOUNCE_MS);
    },
    [flushWrite],
  );

  useEffect(() => () => flushWrite(), [flushWrite]);

  // ---- host → game --------------------------------------------------------

  const inject = useCallback((message: HostToGameMessage) => {
    const js = `window.${API_GLOBAL} && window.${API_GLOBAL}.receive(${toJsLiteral(message)}); true;`;
    webViewRef.current?.injectJavaScript(js);
  }, []);

  const postMessage = useCallback(
    (message: HostToGameMessage) => {
      if (readyRef.current) {
        inject(message);
        return;
      }
      const queue = queueRef.current;
      queue.push(message);
      if (queue.length > MAX_QUEUE) queue.splice(0, queue.length - MAX_QUEUE);
    },
    [inject],
  );

  useImperativeHandle(
    ref,
    () => ({
      pause: () => postMessage({ type: 'pause' }),
      resume: () => postMessage({ type: 'resume' }),
      restart: () => postMessage({ type: 'restart' }),
      resetProgress: () => postMessage({ type: 'resetProgress' }),
      setSettings: (s) => postMessage({ type: 'setSettings', settings: s }),
      postMessage,
    }),
    [postMessage],
  );

  // ---- boot config ---------------------------------------------------------

  const configScript = useMemo(() => {
    if (!boot) return '';
    const p = propsRef.current;
    const config: GameConfig = {
      locale: p.locale ?? 'en',
      save: boot.save,
      settings: p.settings,
      insets: p.safeAreaInsets,
      showExitButton: typeof p.onExit === 'function',
      showResetButton: p.showResetButton !== false,
      autoStart: p.autoStart === true,
      mode: p.mode === 'arcade' ? 'arcade' : 'standard',
      bridge: 'react-native',
    };
    if (p.privacyUrl !== undefined) config.privacyUrl = p.privacyUrl;
    if (p.leaderboardUrl !== undefined) config.leaderboardUrl = p.leaderboardUrl;
    if (p.app) config.app = p.app;
    return `window.${CONFIG_GLOBAL} = ${toJsLiteral(config)}; true;`;
    // Boot config is captured per (re)boot; later prop changes are sent as messages.
  }, [boot]);

  const html = useMemo(() => (boot ? buildHtml(configScript) : ''), [boot, configScript]);

  // Reboot (fresh config) when the locale changes after the first boot.
  const bootedLocaleRef = useRef(locale);
  useEffect(() => {
    if (!boot || bootedLocaleRef.current === locale) return;
    bootedLocaleRef.current = locale;
    readyRef.current = false;
    queueRef.current = [];
    setBoot((b) => ({ save: latestSaveRef.current, generation: (b?.generation ?? 0) + 1 }));
  }, [locale, boot]);

  // ---- live prop forwarding ------------------------------------------------

  const settingsKey = settings ? JSON.stringify(settings) : '';
  const firstSettings = useRef(true);
  useEffect(() => {
    if (firstSettings.current) {
      firstSettings.current = false; // initial value is part of the boot config
      return;
    }
    if (settings) postMessage({ type: 'setSettings', settings });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [settingsKey, postMessage]);

  const insetsKey = safeAreaInsets ? JSON.stringify(safeAreaInsets) : '';
  const firstInsets = useRef(true);
  useEffect(() => {
    if (firstInsets.current) {
      firstInsets.current = false;
      return;
    }
    if (safeAreaInsets) postMessage({ type: 'setInsets', insets: safeAreaInsets });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [insetsKey, postMessage]);

  const firstPaused = useRef(true);
  useEffect(() => {
    if (firstPaused.current) {
      firstPaused.current = false; // an initial `paused` is applied when the game reports ready
      return;
    }
    if (paused === true) postMessage({ type: 'pause' });
    else if (paused === false) postMessage({ type: 'resume' });
  }, [paused, postMessage]);

  useEffect(() => {
    if (!pauseOnBackground) return;
    let last: string | null | undefined = AppState.currentState;
    const sub = AppState.addEventListener('change', (next) => {
      if (next === last) return;
      if (next === 'active') {
        if (propsRef.current.paused !== true) postMessage({ type: 'resume' });
      } else if (last === 'active') {
        postMessage({ type: 'pause' });
        flushWrite();
      }
      last = next;
    });
    return () => sub.remove();
  }, [pauseOnBackground, postMessage, flushWrite]);

  // ---- haptics -------------------------------------------------------------

  const defaultHaptics = useMemo<HapticHandler>(() => createVibrationHaptics(), []);
  const customHapticRef = useRef<{ source: HapticHandler; wrapped: HapticHandler } | null>(null);
  const handleHaptic = useCallback(
    (style: HapticStyle) => {
      const p = propsRef.current;
      if (p.hapticsEnabled === false) return;
      if (p.onHaptic) {
        if (!customHapticRef.current || customHapticRef.current.source !== p.onHaptic) {
          customHapticRef.current = { source: p.onHaptic, wrapped: throttleHaptics(p.onHaptic) };
        }
        customHapticRef.current.wrapped(style);
      } else {
        defaultHaptics(style);
      }
    },
    [defaultHaptics],
  );

  // ---- game → host ---------------------------------------------------------

  const onWebViewMessage = useCallback(
    (event: WebViewMessageEvent) => {
      const data = event.nativeEvent?.data;
      if (typeof data !== 'string') return;
      const msg = parseGameMessage(data);
      if (!msg) return;
      const p = propsRef.current;
      try {
        switch (msg.type) {
          case 'ready': {
            readyRef.current = true;
            const queued = queueRef.current;
            queueRef.current = [];
            queued.forEach(inject);
            if (p.paused === true) inject({ type: 'pause' });
            p.onReady?.(String(msg.version));
            break;
          }
          case 'haptic':
            handleHaptic(msg.style);
            break;
          case 'save':
            if (isSaveData(msg.data)) {
              latestSaveRef.current = msg.data;
              scheduleWrite(msg.data);
              p.onSave?.(msg.data);
            }
            break;
          case 'gameStart':
            p.onGameStart?.();
            break;
          case 'waveStart':
            p.onWaveStart?.(msg.wave);
            break;
          case 'waveClear':
            p.onWaveClear?.({ wave: msg.wave, score: msg.score });
            break;
          case 'gameOver': {
            const { type: _type, ...info } = msg;
            p.onGameOver?.(info);
            break;
          }
          case 'achievement':
            p.onAchievement?.(msg.id, msg.tier);
            break;
          case 'exit':
            p.onExit?.();
            break;
          case 'openUrl':
            if (typeof msg.url === 'string' && /^(https?:|mailto:)/i.test(msg.url)) {
              if (p.onOpenUrl) p.onOpenUrl(msg.url);
              else Linking.openURL(msg.url).catch(() => {});
            }
            break;
          case 'log':
            if (__DEV__) {
              const fn = msg.level === 'error' ? console.warn : console.log;
              fn(`[FaithInvaders] ${msg.message}`);
            }
            break;
        }
        p.onMessage?.(msg);
      } catch (err) {
        if (__DEV__) console.warn('[FaithInvaders] host handler error', err);
      }
    },
    [handleHaptic, inject, scheduleWrite],
  );

  const reboot = useCallback(() => {
    readyRef.current = false;
    queueRef.current = [];
    setBoot((b) => ({ save: latestSaveRef.current, generation: (b?.generation ?? 0) + 1 }));
  }, []);

  // ---- render --------------------------------------------------------------

  if (!boot) {
    return <View style={[styles.root, { backgroundColor }, style]}>{loadingView ?? null}</View>;
  }

  return (
    <View style={[styles.root, { backgroundColor }, style]}>
      <GameWebView
        key={boot.generation}
        ref={webViewRef}
        style={[styles.webview, { backgroundColor }]}
        containerStyle={{ backgroundColor }}
        source={{ html }}
        originWhitelist={['*']}
        injectedJavaScriptBeforeContentLoaded={configScript}
        onMessage={onWebViewMessage}
        javaScriptEnabled
        domStorageEnabled
        allowsInlineMediaPlayback
        mediaPlaybackRequiresUserAction={false}
        scrollEnabled={false}
        bounces={false}
        overScrollMode="never"
        showsHorizontalScrollIndicator={false}
        showsVerticalScrollIndicator={false}
        setBuiltInZoomControls={false}
        setDisplayZoomControls={false}
        textZoom={100}
        automaticallyAdjustContentInsets={false}
        contentInsetAdjustmentBehavior="never"
        allowsBackForwardNavigationGestures={false}
        allowsLinkPreview={false}
        setSupportMultipleWindows={false}
        androidLayerType="hardware"
        hideKeyboardAccessoryView
        keyboardDisplayRequiresUserAction
        webviewDebuggingEnabled={__DEV__}
        onContentProcessDidTerminate={reboot}
        onRenderProcessGone={reboot}
      />
    </View>
  );
});

const styles = StyleSheet.create({
  root: {
    flex: 1,
    overflow: 'hidden',
  },
  webview: {
    flex: 1,
  },
});

export default FaithInvaders;
