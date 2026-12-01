/**
 * PWA updates.
 *
 * The service worker (src/pwa/sw.js) installs a new version with skipWaiting + clients.claim and
 * serves the page network-first — so a FRESH start always gets the newest build. What this module
 * adds is for pages that stay open (an installed app resumed from the background, a long-lived tab):
 *
 *  - it asks the browser to look for a new sw.js when the game comes back to the foreground and
 *    every 30 minutes, at most once per 10 minutes (one small request — gentle on the server);
 *  - when a new version has taken control (`controllerchange`), it tells the game, which reloads
 *    right away on the title screen or offers an "update" button otherwise (never mid-run).
 *
 * The very first install also fires `controllerchange` — that one is ignored.
 */

const CHECK_EVERY_MS = 30 * 60 * 1000;
const MIN_GAP_MS = 10 * 60 * 1000;

export function initPwaUpdates(onUpdateReady: () => void): void {
  if (!('serviceWorker' in navigator)) return;
  const sw = navigator.serviceWorker;
  const hadController = !!sw.controller; // false on the very first visit
  let notified = false;
  sw.addEventListener('controllerchange', () => {
    if (!hadController || notified) return;
    notified = true;
    onUpdateReady();
  });

  let lastCheck = Date.now();
  const check = (): void => {
    if (Date.now() - lastCheck < MIN_GAP_MS) return;
    lastCheck = Date.now();
    sw.getRegistration()
      .then((reg) => reg?.update())
      .catch(() => {
        /* offline or no registration — try again later */
      });
  };
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) check();
  });
  setInterval(check, CHECK_EVERY_MS);
}
