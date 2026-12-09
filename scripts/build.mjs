#!/usr/bin/env node
/**
 * Builds the game into ONE self-contained HTML file (JS, CSS and font inlined):
 *   dist/faith-invaders.html   – open in any browser / embed in an iframe
 *   native/gameHtml.ts         – the same HTML as a string for the React Native WebView
 *   dist/web/                  – the installable PWA (index.html + manifest + service worker + icons)
 *                                and the privacy notice (privacy.html, datenschutz.html): what `npm run deploy` uploads
 *   store/texts/*.md           – store listing sheets (see store/README.md)
 *
 * Publisher details (privacy notice, copyright, store URLs and ratings) come from publisher.config.mjs.
 *
 *   node scripts/build.mjs                 production build
 *   node scripts/build.mjs --watch --serve dev server with live reload (http://localhost:5173)
 */
import * as esbuild from 'esbuild';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadPublisher } from './lib/publisher.mjs';
import { renderPrivacy } from './lib/privacy.mjs';
import { writeStoreTexts } from './lib/store-texts.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const r = (...p) => path.join(root, ...p);
const args = new Set(process.argv.slice(2));
const watch = args.has('--watch');
const serve = args.has('--serve');
// --debug-html: one dev build with the window.__fi debug handle, for scripted screenshots (scripts/store-assets.mjs)
const debugHtml = args.has('--debug-html');
const pkg = JSON.parse(fs.readFileSync(r('package.json'), 'utf8'));
const pub = await loadPublisher();
// the title screen links the privacy notice once publisher.config.mjs names who is responsible
const PRIVACY_URL = pub.privacyReady ? { en: pub.privacyUrl.en, de: pub.privacyUrl.de } : null;
// the online highscore list (server/api): production builds only, so playing a dev build never
// enters test scores in the real list (pass GameConfig.leaderboardUrl to try it locally)
const LEADERBOARD_URL = pub.leaderboard?.url || null;

const TARGETS = ['es2019', 'safari15', 'chrome80'];
// shown on the title screen so you can tell which build is running (UTC)
const BUILD = new Date().toISOString().slice(0, 16).replace('T', ' ');

function fontFace() {
  const file = r('node_modules/@fontsource/cinzel/files/cinzel-latin-700-normal.woff2');
  if (!fs.existsSync(file)) {
    console.warn('! Cinzel font not found (npm install?) — falling back to system serif');
    return '';
  }
  const b64 = fs.readFileSync(file).toString('base64');
  return `@font-face{font-family:"Cinzel";font-style:normal;font-weight:400 900;font-display:swap;src:url(data:font/woff2;base64,${b64}) format("woff2")}`;
}

// The inline catcher: Chrome fires beforeinstallprompt once, possibly before the game bundle runs;
// it is parked on window.__installPromptEvent for the ?install=1 card (src/game/core/pwaInstall.ts).
const PWA_HEAD = `<script>window.__installPromptEvent=null;addEventListener('beforeinstallprompt',function(e){e.preventDefault();window.__installPromptEvent=e});</script>
<meta name="description" content="Put on the armour of light: a faith-themed arcade shooter.">
<link rel="manifest" href="manifest.webmanifest">
<link rel="icon" href="favicon.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="icons/apple-touch-icon.png">
<meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">
<meta name="apple-mobile-web-app-title" content="Faith Invaders">`;
// Service workers need https (or localhost). Registered after load so it never competes with the game.
const PWA_BODY = `<script>if('serviceWorker'in navigator&&(location.protocol==='https:'||location.hostname==='localhost'||location.hostname==='127.0.0.1')){addEventListener('load',function(){navigator.serviceWorker.register('sw.js').catch(function(){})})}</script>`;

/**
 * The Android APK offered for download on the website (served as /faith-invaders.apk): the newest
 * app/build/faith-invaders-<version>-<versionCode>.apk. scripts/deploy.sh uploads it when it changed
 * (dist/apk.txt names the file); it is not copied into dist/web, so the normal upload stays small.
 */
const APK_NAME = 'faith-invaders.apk';
function newestApk() {
  const dir = r('app/build');
  if (!fs.existsSync(dir)) return null;
  let best = null;
  for (const f of fs.readdirSync(dir)) {
    const m = /^faith-invaders-(.+)-(\d+)\.apk$/.exec(f);
    if (!m) continue;
    const code = Number(m[2]);
    if (!best || code > best.code) best = { file: path.join(dir, f), version: m[1], code };
  }
  if (!best) return null;
  return { ...best, mb: Math.round(fs.statSync(best.file).size / 1048576) };
}

/**
 * The website (dist/web) only: what the "get the app" card offers phone visitors (src/game/core/appPromo.ts).
 * The single-file build and the app itself never show it.
 */
function appPromoHead(apk) {
  const info = {
    play: pub.googlePlay?.url || null,
    appStore: pub.appStore?.url || null,
    apk: apk ? { url: APK_NAME, version: `${apk.version} (${apk.code})`, mb: apk.mb } : null,
  };
  return `<script>window.__FI_APPS=${JSON.stringify(info).replace(/</g, '\\u003c')}</script>`;
}

/** Files the service worker caches for offline play (relative to the web root). */
const PWA_SHELL = ['./', 'index.html', 'manifest.webmanifest', 'favicon.svg', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/icon-maskable-512.png', 'icons/apple-touch-icon.png'];

async function assemble(js, { dev, pwa = false, apps = '' }) {
  const cssSrc = fs.readFileSync(r('src/game/styles.css'), 'utf8');
  const css = (await esbuild.transform(cssSrc, { loader: 'css', minify: !dev, target: TARGETS })).code;
  let html = fs.readFileSync(r('src/game/index.html'), 'utf8');
  // function replacers: never interpret `$` patterns inside the bundle
  html = html.replace('/*__CSS__*/', () => fontFace() + css);
  html = html.replace('/*__JS__*/', () => js.replace(/<\/script/gi, '<\\/script'));
  html = html.replace('<!--__PWA_HEAD__-->', () => (pwa ? PWA_HEAD + apps : ''));
  html = html.replace('<!--__PWA_BODY__-->', () => (pwa ? PWA_BODY : ''));
  if (dev && serve) {
    html = html.replace('</body>', () => `<script>new EventSource('/__reload').onmessage=()=>location.reload()</script></body>`);
  }
  return html;
}

/** dist/web: the installable PWA. */
function writeWeb(html) {
  const out = r('dist/web');
  fs.rmSync(out, { recursive: true, force: true });
  fs.mkdirSync(path.join(out, 'icons'), { recursive: true });
  fs.writeFileSync(path.join(out, 'index.html'), html);
  const manifest = fs.readFileSync(r('src/pwa/manifest.webmanifest'), 'utf8');
  fs.writeFileSync(path.join(out, 'manifest.webmanifest'), manifest);
  const icons = r('src/pwa/icons');
  for (const f of fs.readdirSync(icons)) {
    fs.copyFileSync(path.join(icons, f), f === 'favicon.svg' ? path.join(out, f) : path.join(out, 'icons', f));
  }
  // the cache name changes whenever anything the app consists of changes
  const hash = crypto.createHash('sha256').update(html).update(manifest).update(pkg.version).digest('hex').slice(0, 12);
  const sw = fs
    .readFileSync(r('src/pwa/sw.js'), 'utf8')
    .replace('__CACHE_VERSION__', () => `${pkg.version}-${hash}`)
    .replace('__SHELL__', () => JSON.stringify(PWA_SHELL));
  fs.writeFileSync(path.join(out, 'sw.js'), sw);
  // the highscore API (PHP), next to the game: <site>/api/. Its database is made on the server.
  if (LEADERBOARD_URL) copyDir(r('server/api'), path.join(out, 'api'));
  // privacy notice: static pages next to the game (not part of the offline shell)
  if (pub.privacyReady) {
    for (const lang of ['en', 'de']) {
      const page = renderPrivacy(pub, lang, { fontFaceCss: fontFace() });
      fs.writeFileSync(path.join(out, page.file), page.html);
    }
  }
  return hash;
}

/** Copies a folder (dotfiles too: the API's .htaccess files), skipping databases left by local tests. */
function copyDir(from, to) {
  fs.mkdirSync(to, { recursive: true });
  for (const e of fs.readdirSync(from, { withFileTypes: true })) {
    if (/\.sqlite/.test(e.name)) continue;
    const src = path.join(from, e.name);
    const dst = path.join(to, e.name);
    if (e.isDirectory()) copyDir(src, dst);
    else fs.copyFileSync(src, dst);
  }
}

function reportPublisher() {
  if (pub.privacyReady) console.log('✓ dist/web/privacy.html, datenschutz.html (privacy notice)');
  else console.warn('! privacy notice skipped: set publisher.name and publisher.email in publisher.config.mjs');
  const rest = pub.todo.filter((k) => k !== 'publisher.name' && k !== 'publisher.email');
  if (rest.length) console.warn(`! publisher.config.mjs still open: ${rest.join(', ')}`);
}

function writeNative(html) {
  const LS = String.fromCharCode(0x2028);
  const PS = String.fromCharCode(0x2029);
  const literal = JSON.stringify(html).split(LS).join('\\u2028').split(PS).join('\\u2029');
  const out = `// AUTO-GENERATED by scripts/build.mjs — do not edit by hand.
// Source: src/game. Rebuild with \`npm run build\`.
export const GAME_VERSION = ${JSON.stringify(pkg.version)};
export const GAME_HTML: string = ${literal};
`;
  fs.writeFileSync(r('native/gameHtml.ts'), out);
}

const buildOptions = (dev) => ({
  entryPoints: [r('src/game/main.ts')],
  bundle: true,
  format: 'iife',
  platform: 'browser',
  target: TARGETS,
  minify: !dev,
  sourcemap: dev ? 'inline' : false,
  define: {
    __VERSION__: JSON.stringify(pkg.version),
    __BUILD__: JSON.stringify(BUILD),
    __DEV__: String(dev),
    __PRIVACY_URL__: JSON.stringify(PRIVACY_URL),
    __LEADERBOARD_URL__: JSON.stringify(dev ? null : LEADERBOARD_URL),
    __SUPPORT_EMAIL__: JSON.stringify(pub.publisher.email || null),
  },
  write: false,
  legalComments: 'none',
  logLevel: 'warning',
});

function kb(n) {
  return `${(n / 1024).toFixed(1)} kB`;
}

if (debugHtml) {
  const res = await esbuild.build({ ...buildOptions(true), sourcemap: false });
  const html = await assemble(res.outputFiles[0].text, { dev: true });
  fs.mkdirSync(r('dist'), { recursive: true });
  fs.writeFileSync(r('dist/faith-invaders.debug.html'), html);
  console.log(`✓ dist/faith-invaders.debug.html  ${kb(Buffer.byteLength(html))}`);
} else if (!watch) {
  const res = await esbuild.build(buildOptions(false));
  const html = await assemble(res.outputFiles[0].text, { dev: false });
  fs.mkdirSync(r('dist'), { recursive: true });
  fs.writeFileSync(r('dist/faith-invaders.html'), html);
  writeNative(html);
  console.log(`✓ dist/faith-invaders.html  ${kb(Buffer.byteLength(html))}`);
  console.log('✓ native/gameHtml.ts');
  const apk = newestApk();
  const web = await assemble(res.outputFiles[0].text, { dev: false, pwa: true, apps: appPromoHead(apk) });
  const hash = writeWeb(web);
  console.log(`✓ dist/web/ (PWA, cache ${pkg.version}-${hash})`);
  // for scripts/deploy.sh: the APK the page offers (empty: none)
  fs.writeFileSync(r('dist/apk.txt'), apk ? `${path.relative(root, apk.file)}\n` : '');
  // what an app installed from that APK checks for updates (GameConfig.app.updateUrl)
  const latest = apk ? { version: apk.version, versionCode: apk.code, url: APK_NAME, mb: apk.mb } : null;
  fs.writeFileSync(r('dist/web/app-version.json'), `${JSON.stringify({ android: latest }, null, 2)}\n`);
  console.log(apk ? `✓ dist/apk.txt → ${path.relative(root, apk.file)} (${apk.mb} MB, deployed as /${APK_NAME})` : '! no APK in app/build: the website offers no APK download');
  writeStoreTexts(pub, { quiet: true });
  console.log('✓ store/texts/en.md, de.md');
  reportPublisher();
} else {
  const clients = new Set();
  let latest = '';
  const ctx = await esbuild.context({
    ...buildOptions(true),
    plugins: [
      {
        name: 'assemble',
        setup(b) {
          b.onEnd(async (result) => {
            if (result.errors.length) return;
            latest = await assemble(result.outputFiles[0].text, { dev: true });
            fs.mkdirSync(r('dist'), { recursive: true });
            fs.writeFileSync(r('dist/faith-invaders.dev.html'), latest);
            console.log(`↻ rebuilt ${new Date().toLocaleTimeString()} (${kb(Buffer.byteLength(latest))})`);
            for (const c of clients) c.write('data: reload\n\n');
          });
        },
      },
    ],
  });
  // also rebuild when the CSS / HTML template change
  for (const f of ['src/game/styles.css', 'src/game/index.html']) {
    fs.watchFile(r(f), { interval: 300 }, () => ctx.rebuild().catch(() => {}));
  }
  await ctx.watch();
  if (serve) {
    const port = Number(process.env.PORT) || 5173;
    http
      .createServer((req, res) => {
        if (req.url === '/__reload') {
          res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive' });
          res.write('\n');
          clients.add(res);
          req.on('close', () => clients.delete(res));
          return;
        }
        if (req.url && req.url.startsWith('/pwa/')) {
          // the production PWA from `npm run build`, for testing install / offline on localhost
          const rel = decodeURIComponent(new URL(req.url, 'http://x').pathname.slice('/pwa/'.length)) || 'index.html';
          const file = path.join(r('dist/web'), path.normalize(rel).replace(/^(\.\.[/\\])+/, ''));
          if (!file.startsWith(r('dist/web')) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
            res.writeHead(404, { 'Content-Type': 'text/plain' });
            res.end('not found — run `npm run build` first');
            return;
          }
          const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.svg': 'image/svg+xml' };
          res.writeHead(200, { 'Content-Type': types[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
          res.end(fs.readFileSync(file));
          return;
        }
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
        if (req.url && req.url.startsWith('/phone')) {
          // device preview harness: /phone?w=390&h=844 (or landscape: /phone?w=844&h=390)
          const q = new URL(req.url, 'http://x').searchParams;
          const w = Number(q.get('w')) || 390;
          const h = Number(q.get('h')) || 844;
          // everything except the frame size is passed on to the game (lang, autostart, …)
          const pass = new URLSearchParams(q);
          pass.delete('w');
          pass.delete('h');
          const fwd = pass.toString();
          res.end(`<!doctype html><meta charset="utf-8"><title>Faith Invaders · ${w}×${h}</title>
<body style="margin:0;min-height:100vh;display:grid;place-items:center;background:#1b1d24">
<iframe id="game" src="/${fwd ? `?${fwd}` : ''}" style="width:${w}px;height:${h}px;border:0;border-radius:28px;box-shadow:0 0 0 10px #000,0 30px 80px #000"></iframe></body>`);
          return;
        }
        res.end(latest || '<p>building…</p>');
      })
      .listen(port, () => console.log(`▶ http://localhost:${port}`));
  }
}
