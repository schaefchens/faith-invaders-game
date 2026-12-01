#!/usr/bin/env node
/**
 * Builds the game into ONE self-contained HTML file (JS, CSS and font inlined):
 *   dist/faith-invaders.html   – open in any browser / embed in an iframe
 *   native/gameHtml.ts         – the same HTML as a string for the React Native WebView
 *   dist/web/                  – the installable PWA (index.html + manifest + service worker + icons),
 *                                what `npm run deploy` uploads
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

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const r = (...p) => path.join(root, ...p);
const args = new Set(process.argv.slice(2));
const watch = args.has('--watch');
const serve = args.has('--serve');
// --debug-html: one dev build with the window.__fi debug handle, for scripted screenshots (scripts/store-assets.mjs)
const debugHtml = args.has('--debug-html');
const pkg = JSON.parse(fs.readFileSync(r('package.json'), 'utf8'));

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

/** Files the service worker caches for offline play (relative to the web root). */
const PWA_SHELL = ['./', 'index.html', 'manifest.webmanifest', 'favicon.svg', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/icon-maskable-512.png', 'icons/apple-touch-icon.png'];

async function assemble(js, { dev, pwa = false }) {
  const cssSrc = fs.readFileSync(r('src/game/styles.css'), 'utf8');
  const css = (await esbuild.transform(cssSrc, { loader: 'css', minify: !dev, target: TARGETS })).code;
  let html = fs.readFileSync(r('src/game/index.html'), 'utf8');
  // function replacers: never interpret `$` patterns inside the bundle
  html = html.replace('/*__CSS__*/', () => fontFace() + css);
  html = html.replace('/*__JS__*/', () => js.replace(/<\/script/gi, '<\\/script'));
  html = html.replace('<!--__PWA_HEAD__-->', () => (pwa ? PWA_HEAD : ''));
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
  return hash;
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
  define: { __VERSION__: JSON.stringify(pkg.version), __BUILD__: JSON.stringify(BUILD), __DEV__: String(dev) },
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
  const web = await assemble(res.outputFiles[0].text, { dev: false, pwa: true });
  const hash = writeWeb(web);
  console.log(`✓ dist/web/ (PWA, cache ${pkg.version}-${hash})`);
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
