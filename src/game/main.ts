import type { Insets } from '../../native/protocol';
import { AudioEngine } from './audio';
import { VERSION, config, onHostMessage, send } from './core/bridge';
import { setLocale } from './core/i18n';
import { Input } from './core/input';
import { computeLayout, type Layout } from './core/layout';
import { SaveStore } from './core/save';
import { Game } from './game';
import { Overlay } from './ui/overlay';
import { INSTALL_REQUESTED, isStandalone } from './core/pwaInstall';
import { appCardOff, mobileOS, newerApk, webApps } from './core/appPromo';
import { initPwaUpdates } from './core/pwaUpdate';

declare const __DEV__: boolean;

let hostInsets: Partial<Insets> = config.insets ?? {};

function envInsets(): Insets {
  const el = document.getElementById('safe');
  if (!el) return { top: 0, right: 0, bottom: 0, left: 0 };
  const cs = getComputedStyle(el);
  const n = (v: string): number => parseFloat(v) || 0;
  return { top: n(cs.paddingTop), right: n(cs.paddingRight), bottom: n(cs.paddingBottom), left: n(cs.paddingLeft) };
}

function currentLayout(): Layout {
  const env = envInsets();
  const safe: Insets = {
    top: Math.max(env.top, hostInsets.top ?? 0),
    right: Math.max(env.right, hostInsets.right ?? 0),
    bottom: Math.max(env.bottom, hostInsets.bottom ?? 0),
    left: Math.max(env.left, hostInsets.left ?? 0),
  };
  const vv = window.visualViewport;
  const cw = Math.round(vv ? vv.width : window.innerWidth) || 360;
  const ch = Math.round(vv ? vv.height : window.innerHeight) || 640;
  const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
  return computeLayout(cw, ch, dpr, safe);
}

function boot(): void {
  setLocale(config.locale);
  const canvas = document.getElementById('game') as HTMLCanvasElement;
  const uiRoot = document.getElementById('ui') as HTMLElement;
  const save = new SaveStore();
  const audio = new AudioEngine();
  let L = currentLayout();
  const input = new Input(canvas, () => L);
  const game = new Game(canvas, save, audio, input);
  const ui = new Overlay(uiRoot, game);
  game.ui = ui;
  game.resize(L);
  ui.layout(L);
  game.applySettings({}, false);

  input.onFirstGesture = () => audio.unlock();
  input.onPauseKey = () => (game.paused ? game.resume() : game.pause());
  input.attach();

  let resizeQueued = false;
  const relayout = (): void => {
    if (resizeQueued) return;
    resizeQueued = true;
    requestAnimationFrame(() => {
      resizeQueued = false;
      const next = currentLayout();
      if (next.cw === L.cw && next.ch === L.ch && next.dpr === L.dpr && JSON.stringify(next.safe) === JSON.stringify(L.safe)) return;
      L = next;
      game.resize(L);
      ui.layout(L);
    });
  };
  window.addEventListener('resize', relayout);
  window.addEventListener('orientationchange', () => setTimeout(relayout, 120));
  window.visualViewport?.addEventListener('resize', relayout);

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      game.pause();
      audio.suspend();
      save.commitIfDirty();
      void game.cloud.backup({ keepalive: true }); // Player ID & backup: the page may not come back
    } else {
      audio.resume();
    }
  });
  window.addEventListener('pagehide', () => save.commitIfDirty());

  onHostMessage((msg) => {
    switch (msg.type) {
      case 'pause':
        game.pause();
        audio.suspend();
        save.commitIfDirty();
        break;
      case 'resume':
        audio.resume();
        break;
      case 'restart':
        game.toTitle();
        break;
      case 'resetProgress':
        game.resetProgress();
        break;
      case 'setSettings':
        game.applySettings(msg.settings);
        if (game.scene === 'title') ui.showTitle();
        break;
      case 'setInsets':
        hostInsets = { ...hostInsets, ...msg.insets };
        relayout();
        break;
      case 'setSave':
        save.replace(msg.data);
        game.applySettings({}, false);
        game.refreshStats();
        if (game.scene === 'title') ui.showTitle();
        break;
    }
  });

  // main loop
  let last = performance.now();
  const frame = (now: number): void => {
    const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
    last = now;
    if (dt > 1 / 45) {
      game.update(dt / 2);
      game.update(dt / 2);
    } else {
      game.update(dt);
    }
    game.render();
    requestAnimationFrame(frame);
  };

  game.toTitle();
  // the joke achievement: for opening the game (it shows with the first touch, when sound may start)
  if (save.earn('start')) save.commit();
  if (config.autoStart) {
    game.startRun(); // as if the player tapped "Play"
    input.focus(); // no button was clicked, so take keyboard focus ourselves
  }
  // PWA updates: reload straight away on the title screen, otherwise offer it (never mid-run)
  const applyUpdate = (): void => {
    save.commitIfDirty();
    window.location.reload();
  };
  ui.onApplyUpdate = applyUpdate;
  initPwaUpdates(() => {
    if (game.scene === 'title' && ui.onTitleScreen) applyUpdate();
    else ui.setUpdateReady();
  });

  // ?install=1: offer the PWA installer (not when already running as the installed app)
  if (INSTALL_REQUESTED && !isStandalone() && config.bridge !== 'react-native') {
    if (game.scene === 'play') game.pause();
    ui.showInstall();
  }
  // phones on the website: "get the app" (store apps, the APK), unless the player turned it off
  const apps = webApps();
  const os = mobileOS();
  if (apps && os && !INSTALL_REQUESTED && !isStandalone() && !config.autoStart && !appCardOff()) ui.showAppCard(os, apps);
  // an Android app installed from the website's APK: offer a newer APK when there is one
  const app = config.app;
  if (app?.updateUrl) {
    void newerApk(app.updateUrl, app.build).then((apk) => {
      if (apk) ui.offerAppUpdate(apk);
    });
  }
  requestAnimationFrame(frame);
  if (typeof __DEV__ !== 'undefined' && __DEV__) {
    (window as unknown as { __fi: unknown }).__fi = { game, save, audio, input };
  }

  // make sure Cinzel is ready for canvas text
  try {
    void document.fonts?.load('700 20px Cinzel');
  } catch {
    /* ignore */
  }
  send({ type: 'ready', version: VERSION });
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
else boot();
