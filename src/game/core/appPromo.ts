/**
 * "Get the app": the store apps and the Android APK, offered to phone visitors of the website, and
 * the update check of an Android app installed from that APK.
 *
 * - The website build (dist/web) puts what it offers on `window.__FI_APPS` (scripts/build.mjs:
 *   Play / App Store URLs from publisher.config.mjs, the newest APK). The single-file build and the
 *   apps have none of it, so they never show the card.
 * - An app installed from the website's APK passes `GameConfig.app.updateUrl` (the website's
 *   app-version.json, written by the same build). A store install updates through its store.
 */

export interface ApkInfo {
  /** Relative to the website (faith-invaders.apk) or absolute (app-version.json). */
  url: string;
  /** e.g. "1.0.0 (10)" */
  version: string;
  /** Download size in MB. */
  mb: number;
}

export interface WebApps {
  play: string | null;
  appStore: string | null;
  apk: ApkInfo | null;
}

export type MobileOS = 'android' | 'ios';

const OFF_KEY = 'faith-invaders:app-card-off';

/** What the website offers, or null outside the website build. */
export function webApps(): WebApps | null {
  const a = (window as Window & { __FI_APPS?: WebApps }).__FI_APPS;
  return a && typeof a === 'object' ? a : null;
}

export function mobileOS(): MobileOS | null {
  const ua = navigator.userAgent || '';
  if (/Android/i.test(ua)) return 'android';
  if (/iPad|iPhone|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)) return 'ios';
  return null;
}

/** The player chose "Don't show this again". */
export function appCardOff(): boolean {
  try {
    return localStorage.getItem(OFF_KEY) === '1';
  } catch {
    return false;
  }
}

export function setAppCardOff(): void {
  try {
    localStorage.setItem(OFF_KEY, '1');
  } catch {
    /* ignore */
  }
}

/**
 * Asks the website for its APK (app-version.json) and returns it if its build is newer than
 * `build`; null when it isn't, or when the site can't be reached (no network: no question asked).
 */
export async function newerApk(updateUrl: string, build: number): Promise<ApkInfo | null> {
  const ctl = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = setTimeout(() => ctl?.abort(), 8000);
  try {
    const res = await fetch(updateUrl, { cache: 'no-store', signal: ctl?.signal });
    if (!res.ok) return null;
    const j = (await res.json()) as { android?: { version?: string; versionCode?: number; url?: string; mb?: number } };
    const a = j.android;
    if (!a || typeof a.versionCode !== 'number' || typeof a.url !== 'string' || a.versionCode <= build) return null;
    const url = new URL(a.url, updateUrl).href;
    if (!/^https:/i.test(url)) return null;
    return { url, version: `${a.version ?? ''} (${a.versionCode})`.trim(), mb: Number(a.mb) || 0 };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}
