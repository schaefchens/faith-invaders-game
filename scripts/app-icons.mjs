#!/usr/bin/env node
/**
 * Renders the store app's icons into app/assets/ from the Dove artwork (scripts/gen-icons.mjs):
 *   icon.png           1024×1024 opaque RGB — iOS app icon (App Store Connect rejects alpha)
 *   adaptive-icon.png  1024×1024 opaque RGB — Android adaptive icon foreground; the Dove sits inside
 *                      the 66 % safe zone, since launchers crop the layer to circles, squircles …
 *   splash-icon.png    512×512 with transparency — the Dove on the splash screen
 *
 *   npm run app:icons
 */
import { Resvg } from '@resvg/resvg-js';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { svg } from './gen-icons.mjs';
import { encodeRgbPng } from './lib/png.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'app', 'assets');
fs.mkdirSync(OUT, { recursive: true });

function render(svgText, size) {
  return new Resvg(svgText, { fitTo: { mode: 'width', value: size }, background: 'rgba(0,0,0,0)' }).render();
}

const icon = render(svg({ half: 32, rounded: false }), 1024);
fs.writeFileSync(path.join(OUT, 'icon.png'), encodeRgbPng(icon.width, icon.height, icon.pixels));

const adaptive = render(svg({ half: 46, rounded: false }), 1024);
fs.writeFileSync(path.join(OUT, 'adaptive-icon.png'), encodeRgbPng(adaptive.width, adaptive.height, adaptive.pixels));

const splash = render(svg({ half: 26, rounded: false, background: false }), 512);
fs.writeFileSync(path.join(OUT, 'splash-icon.png'), splash.asPng());

console.log('✓ app/assets/icon.png, adaptive-icon.png, splash-icon.png');
