/**
 * Loads publisher.config.mjs, fills in the {website} / {name} / {email} placeholders and reports
 * what is still missing. Used by scripts/build.mjs and scripts/store-assets.mjs.
 */
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

export async function loadPublisher() {
  // cache-bust so `--watch` builds pick up edits
  const url = `${pathToFileURL(path.join(ROOT, 'publisher.config.mjs')).href}?t=${Date.now()}`;
  const raw = (await import(url)).default;
  const name = (raw.publisher?.name ?? '').trim();
  const email = (raw.publisher?.email ?? '').trim();
  const website = (raw.website ?? '').trim().replace(/\/+$/, '');
  const fill = (v) =>
    typeof v === 'string'
      ? v.replaceAll('{website}', website).replaceAll('{name}', name).replaceAll('{email}', email)
      : Array.isArray(v)
        ? v.map(fill)
        : v && typeof v === 'object'
          ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, fill(x)]))
          : v;
  const pub = fill(raw);
  pub.website = website;
  pub.publisher = { name, email, address: (raw.publisher?.address ?? []).map((l) => String(l).trim()).filter(Boolean) };

  const todo = [];
  if (!name) todo.push('publisher.name');
  if (!email) todo.push('publisher.email');
  if (!pub.publisher.address.length) todo.push('publisher.address');
  if (!website) todo.push('website');
  if (!pub.googlePlay?.targetAudience) todo.push('googlePlay.targetAudience');
  // the privacy notice must say who is responsible and how to reach them
  pub.privacyReady = !!(name && email && website);
  pub.todo = todo;
  return pub;
}
