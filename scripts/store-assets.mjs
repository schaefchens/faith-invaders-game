#!/usr/bin/env node
/**
 * Generates the App Store / Google Play listing assets into store/:
 *
 *   store/icons/            App Store icon 1024×1024 (opaque RGB), Google Play icon 512×512
 *   store/feature-graphic/  Google Play feature graphic 1024×500 (en, de)
 *   store/screenshots/      iPhone 6.9" (1290×2796), iPad 13" (2064×2752), Android phone (1080×1920),
 *                           7 scenes × en/de — the real game, staged and captured in headless Chromium,
 *                           framed with a headline
 *   store/texts/            en.md, de.md — ready-to-paste listing texts, checked against store limits
 *
 * Source of all wording: store/texts.json.  Run:  npm run store
 * Needs a Chromium: CHROME_PATH, the Playwright cache (~/Library/Caches/ms-playwright), or Chrome/Brave.
 */
import { Resvg } from '@resvg/resvg-js';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import zlib from 'node:zlib';
import { chromium } from 'playwright-core';
import { svg as iconSvg } from './gen-icons.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const r = (...p) => path.join(ROOT, ...p);
const STORE = r('store');
const TEXTS = JSON.parse(fs.readFileSync(path.join(STORE, 'texts.json'), 'utf8'));
const LANGS = ['en', 'de'];
const only = process.argv.slice(2); // optional filters: device, language and/or scene prefix, e.g. `npm run store -- iphone en 05`

// ---------------------------------------------------------------------------
// texts: validate limits, write ready-to-paste pages
// ---------------------------------------------------------------------------

const LIMITS = {
  appStore: { name: 30, subtitle: 30, promotionalText: 170, keywords: 100, whatsNew: 4000, description: 4000 },
  googlePlay: { title: 30, shortDescription: 80, fullDescription: 4000 },
};
const LABEL = {
  name: 'App name',
  subtitle: 'Subtitle',
  promotionalText: 'Promotional text',
  keywords: 'Keywords',
  whatsNew: "What's New",
  description: 'Description',
  title: 'Title',
  shortDescription: 'Short description',
  fullDescription: 'Full description',
};

function writeTexts() {
  const problems = [];
  fs.mkdirSync(path.join(STORE, 'texts'), { recursive: true });
  for (const lang of LANGS) {
    const as = TEXTS.appStore[lang];
    const gp = { ...TEXTS.googlePlay[lang], fullDescription: as.description };
    const block = (store, key, value) => {
      const n = [...value].length;
      const max = LIMITS[store][key];
      if (n > max) problems.push(`${lang} ${store}.${key}: ${n} > ${max}`);
      return `### ${LABEL[key]}  \n<sub>${n} / ${max} characters</sub>\n\n\`\`\`text\n${value}\n\`\`\`\n`;
    };
    const md = [
      `# Store listing — ${lang === 'en' ? 'English' : 'Deutsch'}`,
      '',
      '> Generated from `store/texts.json` by `npm run store` — edit the JSON, not this file.',
      '',
      '## Apple App Store',
      '',
      ...Object.keys(LIMITS.appStore).map((k) => block('appStore', k, as[k])),
      '## Google Play',
      '',
      ...Object.keys(LIMITS.googlePlay).map((k) => block('googlePlay', k, gp[k])),
      '## Screenshot captions',
      '',
      ...TEXTS.screenshots.map((s) => `- **${s.id}** — ${s[lang].title} · _${s[lang].sub}_`),
      '',
    ].join('\n');
    fs.writeFileSync(path.join(STORE, 'texts', `${lang}.md`), md);
  }
  if (problems.length) throw new Error(`store texts exceed limits:\n  ${problems.join('\n  ')}`);
  console.log('✓ store/texts/en.md, de.md (all fields within limits)');
}

// ---------------------------------------------------------------------------
// icons (opaque RGB PNG — App Store Connect rejects icons with an alpha channel)
// ---------------------------------------------------------------------------

const CRC = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();
function crc32(buf) {
  let c = 0xffffffff;
  for (const b of buf) c = CRC[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function pngChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}
function encodeRgbPng(w, h, rgba) {
  const raw = Buffer.alloc((w * 3 + 1) * h);
  for (let y = 0; y < h; y++) {
    raw[y * (w * 3 + 1)] = 0;
    for (let x = 0; x < w; x++) {
      const s = (y * w + x) * 4;
      const d = y * (w * 3 + 1) + 1 + x * 3;
      raw[d] = rgba[s];
      raw[d + 1] = rgba[s + 1];
      raw[d + 2] = rgba[s + 2];
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // colour type: RGB
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', zlib.deflateSync(raw, { level: 9 })),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

function writeIcons() {
  const dir = path.join(STORE, 'icons');
  fs.mkdirSync(dir, { recursive: true });
  const square = iconSvg({ half: 32, rounded: false }); // full bleed; the stores round it themselves
  for (const [name, size] of [
    ['app-store-icon-1024.png', 1024],
    ['play-store-icon-512.png', 512],
  ]) {
    const img = new Resvg(square, { fitTo: { mode: 'width', value: size } }).render();
    fs.writeFileSync(path.join(dir, name), encodeRgbPng(img.width, img.height, img.pixels));
  }
  console.log('✓ store/icons/app-store-icon-1024.png, play-store-icon-512.png');
}

// ---------------------------------------------------------------------------
// browser
// ---------------------------------------------------------------------------

function findChromium() {
  const candidates = [];
  if (process.env.CHROME_PATH) candidates.push(process.env.CHROME_PATH);
  try {
    candidates.push(chromium.executablePath());
  } catch {
    /* no bundled browser for this version */
  }
  const cache = path.join(os.homedir(), 'Library/Caches/ms-playwright');
  if (fs.existsSync(cache)) {
    const builds = fs
      .readdirSync(cache)
      .filter((d) => /^chromium-\d+$/.test(d))
      .sort((a, b) => Number(b.split('-')[1]) - Number(a.split('-')[1]));
    for (const b of builds) {
      for (const rel of [
        'chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing',
        'chrome-mac/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing',
        'chrome-mac/Chromium.app/Contents/MacOS/Chromium',
        'chrome-linux/chrome',
      ]) {
        candidates.push(path.join(cache, b, rel));
      }
    }
  }
  candidates.push(
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/Applications/Brave Browser.app/Contents/MacOS/Brave Browser',
    '/Applications/Chromium.app/Contents/MacOS/Chromium',
  );
  const found = candidates.find((p) => p && fs.existsSync(p));
  if (!found) throw new Error('No Chromium found. Set CHROME_PATH or run: npx playwright-core install chromium');
  return found;
}

// ---------------------------------------------------------------------------
// screenshots
// ---------------------------------------------------------------------------

const DEVICES = {
  iphone: { dir: 'ios-iphone-6.9in', out: [1290, 2796], view: [430, 932], dsf: 2.5, frame: 'phone', insets: { top: 47, bottom: 34 } },
  ipad: { dir: 'ios-ipad-13in', out: [2064, 2752], view: [820, 1180], dsf: 2, frame: 'tablet', insets: { top: 24, bottom: 20 } },
  android: { dir: 'android-phone', out: [1080, 1920], view: [412, 915], dsf: 2, frame: 'phone', insets: { top: 24, bottom: 16 } },
};

/** A plausible mid-game save, so HUD and Armory look lived-in. */
const SAVE = {
  v: 1,
  talents: 340,
  lifetimeTalents: 1240,
  highScore: 48230,
  bestWave: 14,
  upgrades: { trumpets: 3, sword: 2, oil: 2, sandals: 2, shield: 2, armor: 1, crook: 1 },
  weapons: { owned: ['bolt', 'scatter', 'laser'], equipped: 'bolt' },
  settings: { sound: true, music: true, haptics: true },
  stats: { gamesPlayed: 23, redeemed: 4100 },
  tutorialDone: true,
};

// Scene setups run inside the page (no closures — they are serialized).
const SCENES = {
  '01-gameplay': async () => {
    const fi = window.__fi, g = fi.game, p = g.player;
    const sleep = (ms) => new Promise((res) => setTimeout(res, ms));
    g.startRun();
    g.wave = 2;
    g.nextWave();
    const calm = () => Object.assign(g, { enemyFireT: 99, diveT: 99, calfT: 99, mannaT: 99, scrollT: 99 });
    calm();
    await sleep(4300);
    calm();
    g.banner = null;
    p.x = 135; // the gap between the first two Rocks of Refuge
    p.vx = 0;
    p.invuln = 0;
    p.weapon = p.equipped = 'laser';
    p.beam = { t: 0.3, dur: 3, dps: 2.5, w: 18 };
    g.darts.push({ kind: 'dart', x: 96, y: 262, vx: 0, vy: 140, r: 4, t: 0, alive: true });
    g.darts.push({ kind: 'dart', x: 262, y: 300, vx: -18, vy: 140, r: 4, t: 0, alive: true });
    g.pickups.push({ kind: 'manna', x: 296, y: 236, vx: 0, vy: 60, t: 1, ph: 0, alive: true, vacuum: false });
    g.pickups.push({ kind: 'gold', x: 62, y: 330, vx: 0, vy: 80, t: 1, ph: 1, alive: true, vacuum: false });
    g.score = 3480;
    g.mult = 3;
    g.combo = 18;
    await sleep(260);
    g.paused = true;
    await sleep(80);
  },
  '02-goliath': async () => {
    const fi = window.__fi, g = fi.game, p = g.player;
    const sleep = (ms) => new Promise((res) => setTimeout(res, ms));
    g.startRun();
    g.wave = 4;
    g.nextWave();
    await sleep(4400);
    g.enemyFireT = 99;
    g.banner = null;
    const b = g.boss;
    b.hp = b.maxHp * 0.62;
    p.x = Math.max(40, Math.min(320, b.x + 14));
    p.vx = 0;
    p.invuln = 0;
    for (let i = 0; i < 3; i++) {
      g.shots.push({ kind: 'bolt', x: p.x + (i - 1) * 5, y: p.y - 70 - i * 75, vx: 0, vy: -560, r: 3.5, dmg: 1, pool: 0, life: 0, t: 0, target: null, hit: null, counted: false, alive: true });
    }
    for (const [x, vx] of [[b.x - 70, -60], [b.x - 20, -20], [b.x + 40, 30]]) {
      g.darts.push({ kind: 'dart', x, y: b.y + 110, vx, vy: 150, r: 4, t: 0, alive: true });
    }
    g.score = 9120;
    await sleep(120);
    g.paused = true;
    await sleep(80);
  },
  '03-quiz': async () => {
    const fi = window.__fi, g = fi.game;
    const sleep = (ms) => new Promise((res) => setTimeout(res, ms));
    g.startRun();
    await sleep(2300);
    g.scrollCaught = true;
    for (const e of g.enemies) if (e.alive) g.redeemEnemy(e, true);
    for (let i = 0; i < 90 && g.phase !== 'quiz'; i++) await sleep(100);
    await sleep(1300);
  },
  '04-chapters': async () => {
    const fi = window.__fi, g = fi.game, p = g.player;
    const sleep = (ms) => new Promise((res) => setTimeout(res, ms));
    g.startRun();
    g.wave = 10;
    g.nextWave(); // wave 11 opens chapter III · The Red Sea
    if (g.banner) g.banner.hint = undefined;
    Object.assign(g, { enemyFireT: 99, diveT: 99, scrollT: 99 });
    g.score = 24310;
    p.invuln = 0;
    await sleep(2350);
    g.paused = true;
    await sleep(80);
  },
  '05-refuge': async () => {
    const fi = window.__fi, g = fi.game, p = g.player;
    const sleep = (ms) => new Promise((res) => setTimeout(res, ms));
    g.startRun();
    g.wave = 15;
    g.nextWave(); // wave 16 · Mount Sinai
    g.banner = null;
    const calm = () => Object.assign(g, { enemyFireT: 99, diveT: 99, calfT: 99, mannaT: 99, scrollT: 99 });
    calm();
    await sleep(3000);
    calm();
    const rock = g.bunkers.list[1];
    p.x = rock.x;
    p.vx = 0;
    p.invuln = 0;
    const b = g.enemies.filter((e) => e.alive && e.type === 'brimstone').sort((a, c) => Math.abs(a.x - 180) - Math.abs(c.x - 180))[0];
    g.score = 38410;
    g.redeemEnemy(b, true);
    g.darts.push({ kind: 'dart', x: 70, y: 280, vx: 0, vy: 150, r: 4, t: 0, alive: true });
    await sleep(520);
    g.bg.flashT = 0; // lightning over Sinai
    await sleep(70);
    g.paused = true;
    await sleep(60);
  },
  '06-armory': async () => {
    const fi = window.__fi, g = fi.game;
    const sleep = (ms) => new Promise((res) => setTimeout(res, ms));
    g.ui.showArmory('title');
    await sleep(700);
  },
  '07-title': async () => {
    const fi = window.__fi, g = fi.game;
    const sleep = (ms) => new Promise((res) => setTimeout(res, ms));
    g.toTitle();
    await sleep(1500);
  },
};

let FONT_B64 = '';
function cinzel() {
  if (!FONT_B64) {
    FONT_B64 = fs.readFileSync(r('node_modules/@fontsource/cinzel/files/cinzel-latin-700-normal.woff2')).toString('base64');
  }
  return `@font-face{font-family:Cinzel;font-weight:700;src:url(data:font/woff2;base64,${FONT_B64}) format("woff2")}`;
}

/** Night sky with stars, nebulae and a golden glow — drawn by a seeded script, so re-runs match. */
function skyScript(W, H, glowX, glowY) {
  return `<canvas id="sky" width="${W}" height="${H}" style="position:absolute;inset:0"></canvas>
<script>(()=>{const c=document.getElementById('sky').getContext('2d');let s=1234567;const rnd=()=>((s=(s*16807)%2147483647)/2147483647);
const g=c.createLinearGradient(0,0,0,${H});g.addColorStop(0,'#070a20');g.addColorStop(0.55,'#120c33');g.addColorStop(1,'#1d0d2e');c.fillStyle=g;c.fillRect(0,0,${W},${H});
const blob=(x,y,r,col)=>{const b=c.createRadialGradient(x,y,0,x,y,r);b.addColorStop(0,col);b.addColorStop(1,'rgba(0,0,0,0)');c.fillStyle=b;c.fillRect(0,0,${W},${H});};
blob(${W * 0.15},${H * 0.18},${W * 0.7},'rgba(110,60,200,0.30)');blob(${W * 0.9},${H * 0.45},${W * 0.6},'rgba(40,90,200,0.22)');blob(${W * 0.3},${H * 0.85},${W * 0.7},'rgba(160,50,140,0.18)');
blob(${glowX},${glowY},${W * 0.55},'rgba(255,200,110,0.20)');
const n=Math.round(${W * H}/5200);for(let i=0;i<n;i++){const x=rnd()*${W},y=rnd()*${H},z=rnd();c.globalAlpha=0.25+z*0.7;c.fillStyle='#fff';const sz=z>0.97?${W / 400}:z>0.8?${W / 900}:${W / 1600};c.beginPath();c.arc(x,y,sz,0,6.283);c.fill();}
c.globalAlpha=1;})();</script>`;
}

function compositeHtml({ W, H, img, title, sub, aspect, kind }) {
  const hSize = Math.round(Math.min(W * 0.074, H * 0.036));
  const sSize = Math.round(hSize * 0.47);
  const capTop = Math.round(H * 0.05);
  const capH = Math.round(hSize * 2.35 + sSize * 2.9);
  const devTop = capTop + capH + Math.round(H * 0.018);
  const bottom = Math.round(H * 0.04);
  let fh = H - devTop - bottom;
  let fw = Math.round(fh * aspect);
  if (fw > W * 0.86) {
    fw = Math.round(W * 0.86);
    fh = Math.round(fw / aspect);
  }
  const radius = Math.round(fw * (kind === 'tablet' ? 0.04 : 0.1));
  const bezel = Math.round(fw * (kind === 'tablet' ? 0.02 : 0.026));
  return `<!doctype html><html><head><meta charset="utf-8"><style>${cinzel()}
html,body{margin:0;width:${W}px;height:${H}px;overflow:hidden;background:#05060f}
.cap{position:absolute;left:0;right:0;top:${capTop}px;height:${capH}px;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;padding:0 ${Math.round(W * 0.07)}px}
h1{margin:0;text-wrap:balance;font:700 ${hSize}px/1.1 Cinzel,Georgia,serif;letter-spacing:.02em;background:linear-gradient(180deg,#fffbea 0%,#f7d98a 55%,#c4861f 100%);-webkit-background-clip:text;background-clip:text;color:transparent;filter:drop-shadow(0 0 ${Math.round(hSize * 0.25)}px rgba(255,200,100,.35))}
p{margin:${Math.round(sSize * 0.6)}px 0 0;text-wrap:balance;font:italic ${sSize}px/1.35 Georgia,'Times New Roman',serif;color:rgba(255,244,220,.88)}
.dev{position:absolute;left:50%;top:${devTop}px;width:${fw}px;height:${fh}px;transform:translateX(-50%);border-radius:${radius}px;overflow:hidden;background:#000;
box-shadow:0 0 0 ${bezel}px #0d0e14,0 0 0 ${bezel + Math.max(2, Math.round(bezel * 0.12))}px rgba(232,196,106,.6),0 ${Math.round(H * 0.012)}px ${Math.round(H * 0.04)}px rgba(0,0,0,.65),0 0 ${Math.round(W * 0.08)}px rgba(255,200,100,.18)}
.dev img{display:block;width:100%;height:100%}
</style></head><body>${skyScript(W, H, W / 2, devTop + fh * 0.35)}
<div class="cap"><h1>${title}</h1><p>${sub}</p></div>
<div class="dev"><img src="data:image/png;base64,${img.toString('base64')}"></div>
</body></html>`;
}

function featureHtml({ img, lang }) {
  const t = TEXTS.featureGraphic[lang];
  const icon = Buffer.from(iconSvg({ half: 30, rounded: true })).toString('base64');
  return `<!doctype html><html><head><meta charset="utf-8"><style>${cinzel()}
html,body{margin:0;width:1024px;height:500px;overflow:hidden;background:#05060f}
.shot{position:absolute;right:-10px;top:0;width:600px;height:500px;overflow:hidden;-webkit-mask-image:linear-gradient(90deg,transparent 0,#000 38%);mask-image:linear-gradient(90deg,transparent 0,#000 38%)}
.shot img{position:absolute;left:0;top:-150px;width:600px}
.txt{position:absolute;left:56px;top:0;height:500px;width:560px;display:flex;flex-direction:column;justify-content:center}
.icon{width:104px;height:104px;margin-bottom:18px;filter:drop-shadow(0 0 22px rgba(255,210,120,.45))}
h1{margin:0;font:700 66px/1 Cinzel,Georgia,serif;letter-spacing:.04em;background:linear-gradient(180deg,#fffbea 0%,#f7d98a 55%,#c4861f 100%);-webkit-background-clip:text;background-clip:text;color:transparent;filter:drop-shadow(0 0 14px rgba(255,200,100,.35))}
h1 span{display:block;font-size:48px;letter-spacing:.11em;margin-top:4px}
.tag{margin:18px 0 0;font:italic 27px/1.3 Georgia,serif;color:rgba(255,244,220,.9)}
.sub{margin:10px 0 0;font:700 15px/1 Cinzel,Georgia,serif;letter-spacing:.24em;color:#e8c46a;text-transform:uppercase}
</style></head><body>${skyScript(1024, 500, 330, 250)}
<div class="shot"><img src="data:image/png;base64,${img.toString('base64')}"></div>
<div class="txt"><img class="icon" src="data:image/svg+xml;base64,${icon}"><h1>FAITH<span>INVADERS</span></h1><p class="tag">“${t.tagline}”</p><p class="sub">${t.sub}</p></div>
</body></html>`;
}

async function writeScreenshots(browser) {
  const gameUrl = pathToFileURL(r('dist/faith-invaders.debug.html')).href;
  const devices = Object.entries(DEVICES).filter(([k]) => !only.some((o) => o in DEVICES) || only.includes(k));
  const langs = LANGS.filter((l) => !only.some((o) => LANGS.includes(o)) || only.includes(l));
  const isScene = (o) => /^\d/.test(o) && TEXTS.screenshots.some((s) => s.id.startsWith(o));
  const shots = TEXTS.screenshots.filter((s) => !only.some(isScene) || only.some((o) => isScene(o) && s.id.startsWith(o)));
  const featureShots = {};
  for (const lang of langs) {
    for (const [devName, dev] of devices) {
      const outDir = path.join(STORE, 'screenshots', dev.dir, lang);
      fs.mkdirSync(outDir, { recursive: true });
      const gameCtx = await browser.newContext({ viewport: { width: dev.view[0], height: dev.view[1] }, deviceScaleFactor: dev.dsf });
      const compCtx = await browser.newContext({ viewport: { width: dev.out[0], height: dev.out[1] }, deviceScaleFactor: 1 });
      for (const shot of shots) {
        const page = await gameCtx.newPage();
        await page.addInitScript((cfg) => {
          window.__FAITH_INVADERS_CONFIG__ = cfg;
        }, { locale: lang, save: SAVE, insets: dev.insets, bridge: 'web' });
        await page.goto(gameUrl);
        await page.waitForFunction(() => !!window.__fi);
        await page.evaluate(() => document.fonts.ready);
        await page.waitForTimeout(300);
        await page.evaluate(SCENES[shot.id]);
        const raw = await page.screenshot({ type: 'png' });
        await page.close();
        if (shot.id === '01-gameplay' && devName === 'iphone') featureShots[lang] = raw;
        const cp = await compCtx.newPage();
        await cp.setContent(compositeHtml({ W: dev.out[0], H: dev.out[1], img: raw, title: shot[lang].title, sub: shot[lang].sub, aspect: dev.view[0] / dev.view[1], kind: dev.frame }), { waitUntil: 'load' });
        await cp.evaluate(() => document.fonts.ready);
        const file = path.join(outDir, `${shot.id}.jpg`);
        fs.writeFileSync(file, await cp.screenshot({ type: 'jpeg', quality: 90 }));
        await cp.close();
        console.log(`✓ ${path.relative(ROOT, file)}`);
      }
      await gameCtx.close();
      await compCtx.close();
    }
  }
  return featureShots;
}

async function writeFeatureGraphics(browser, shots) {
  const dir = path.join(STORE, 'feature-graphic');
  fs.mkdirSync(dir, { recursive: true });
  const ctx = await browser.newContext({ viewport: { width: 1024, height: 500 }, deviceScaleFactor: 1 });
  for (const lang of Object.keys(shots)) {
    const page = await ctx.newPage();
    await page.setContent(featureHtml({ img: shots[lang], lang }), { waitUntil: 'load' });
    await page.evaluate(() => document.fonts.ready);
    const file = path.join(dir, `play-feature-graphic-1024x500-${lang}.jpg`);
    fs.writeFileSync(file, await page.screenshot({ type: 'jpeg', quality: 92 }));
    await page.close();
    console.log(`✓ ${path.relative(ROOT, file)}`);
  }
  await ctx.close();
}

// ---------------------------------------------------------------------------

writeTexts();
writeIcons();
execFileSync(process.execPath, [r('scripts/build.mjs'), '--debug-html'], { stdio: 'inherit' });
const executablePath = findChromium();
console.log(`▶ rendering with ${executablePath.replace(os.homedir(), '~')}`);
const browser = await chromium.launch({ executablePath, headless: true, args: ['--allow-file-access-from-files'] });
try {
  const shots = await writeScreenshots(browser);
  await writeFeatureGraphics(browser, shots);
} finally {
  await browser.close();
}
