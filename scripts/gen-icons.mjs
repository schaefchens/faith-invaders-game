#!/usr/bin/env node
/**
 * Generates the PWA icons from an SVG drawing of the Dove (same shapes as the in-game sprite).
 * Run: npm run icons   (only needed when the artwork changes — the PNGs are kept in the repo)
 *
 * Outputs (src/pwa/icons/):
 *   icon-192.png, icon-512.png     purpose "any"      – rounded tile
 *   icon-maskable-512.png          purpose "maskable" – full bleed, Dove inside the 80 % safe zone
 *   apple-touch-icon.png           180×180, opaque square (iOS rounds it itself)
 *   favicon.svg                    the rounded tile as a vector favicon
 */
import { Resvg } from '@resvg/resvg-js';
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'src/pwa/icons');

const WING =
  'M3 -4 C9 -8 16 -12 23 -9 L20.5 -4.5 L21.5 -3 L17 -1 L17.5 1 L12.5 1.5 L12.5 3 C9 8 6 7 3 6 Z';

/**
 * @param {{ half: number; rounded: boolean; background?: boolean }} o
 *   half = half the viewBox size (bigger = smaller Dove); background: false → just the Dove and its halo
 */
export function svg({ half, rounded, background = true }) {
  const s = half * 2;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${-half} ${-half} ${s} ${s}">
  <defs>
    <radialGradient id="bg" cx="50%" cy="36%" r="78%">
      <stop offset="0" stop-color="#33226a"/>
      <stop offset="0.55" stop-color="#120d33"/>
      <stop offset="1" stop-color="#05060f"/>
    </radialGradient>
    <radialGradient id="halo" cx="0" cy="0" r="1" gradientUnits="userSpaceOnUse" gradientTransform="translate(0 1) scale(29)">
      <stop offset="0" stop-color="#ffe29a" stop-opacity="0.7"/>
      <stop offset="0.45" stop-color="#ffd27a" stop-opacity="0.25"/>
      <stop offset="1" stop-color="#ffd27a" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="wing" x1="0" y1="-12" x2="0" y2="8" gradientUnits="userSpaceOnUse">
      <stop offset="0" stop-color="#ffffff"/>
      <stop offset="0.55" stop-color="#e8f1ff"/>
      <stop offset="1" stop-color="#a9c6ff"/>
    </linearGradient>
    <linearGradient id="body" x1="-4.6" y1="0" x2="4.6" y2="0" gradientUnits="userSpaceOnUse">
      <stop offset="0" stop-color="#dfe9ff"/>
      <stop offset="0.5" stop-color="#ffffff"/>
      <stop offset="1" stop-color="#c9d9fb"/>
    </linearGradient>
    <linearGradient id="tail" x1="0" y1="9" x2="0" y2="19" gradientUnits="userSpaceOnUse">
      <stop offset="0" stop-color="#ffffff"/>
      <stop offset="1" stop-color="#b9cff7"/>
    </linearGradient>
  </defs>
  ${background ? `<rect x="${-half}" y="${-half}" width="${s}" height="${s}" rx="${rounded ? s * 0.22 : 0}" fill="url(#bg)"/>` : ''}
  <g fill="#ffffff"${background ? '' : ' opacity="0"'}>
    <circle cx="${-half * 0.62}" cy="${-half * 0.55}" r="0.6" opacity="0.8"/>
    <circle cx="${-half * 0.35}" cy="${-half * 0.78}" r="0.45" opacity="0.6"/>
    <circle cx="${half * 0.7}" cy="${half * 0.35}" r="0.5" opacity="0.6"/>
    <circle cx="${-half * 0.72}" cy="${half * 0.42}" r="0.45" opacity="0.5"/>
  </g>
  ${background ? `<path transform="translate(${half * 0.6} ${-half * 0.6}) scale(${half / 32})" d="M0 -5 L0.9 -0.9 L5 0 L0.9 0.9 L0 5 L-0.9 0.9 L-5 0 L-0.9 -0.9 Z" fill="#fff6dc"/>` : ''}
  <circle r="29" cy="1" fill="url(#halo)"/>
  <g transform="translate(0 -1.5)" stroke-linejoin="round">
    <path d="${WING}" fill="url(#wing)" stroke="#d6aa4a" stroke-width="0.6"/>
    <path d="${WING}" transform="scale(-1 1)" fill="url(#wing)" stroke="#d6aa4a" stroke-width="0.6"/>
    <g stroke="#8caae6" stroke-width="0.6" stroke-linecap="round" opacity="0.6">
      <path d="M6 2 L13 -2"/><path d="M9 2.5 L16.4 -3.5"/><path d="M12 3 L19.8 -5"/>
      <path d="M-6 2 L-13 -2"/><path d="M-9 2.5 L-16.4 -3.5"/><path d="M-12 3 L-19.8 -5"/>
    </g>
    <path d="M-3 9 L-7 17 L-3 16 L0 19 L3 16 L7 17 L3 9 Z" fill="url(#tail)" stroke="#d6aa4a" stroke-width="0.55"/>
    <ellipse cx="0" cy="1.5" rx="4.6" ry="10.5" fill="url(#body)"/>
    <circle cx="0" cy="-10" r="4" fill="#ffffff" stroke="#d6aa4a" stroke-width="0.5"/>
    <path d="M-1.6 -13 L0 -16.6 L1.6 -13 Z" fill="#f2b544"/>
    <circle cx="-1.9" cy="-10.6" r="0.75" fill="#2b3a67"/>
    <circle cx="1.9" cy="-10.6" r="0.75" fill="#2b3a67"/>
    <g fill="#f6c453"><rect x="-0.8" y="-0.75" width="1.6" height="5.5"/><rect x="-2" y="0.7" width="4" height="1.6"/></g>
  </g>
</svg>`;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  mkdirSync(OUT, { recursive: true });
  function png(name, size, svgText) {
    const r = new Resvg(svgText, { fitTo: { mode: 'width', value: size }, background: 'rgba(0,0,0,0)' });
    writeFileSync(path.join(OUT, name), r.render().asPng());
    console.log(`✓ ${path.relative(ROOT, path.join(OUT, name))}  ${size}×${size}`);
  }

  const tile = svg({ half: 30, rounded: true });
  png('icon-192.png', 192, tile);
  png('icon-512.png', 512, tile);
  png('icon-maskable-512.png', 512, svg({ half: 38, rounded: false }));
  png('apple-touch-icon.png', 180, svg({ half: 32, rounded: false }));
  writeFileSync(path.join(OUT, 'favicon.svg'), tile);
  console.log(`✓ ${path.relative(ROOT, path.join(OUT, 'favicon.svg'))}`);
}
