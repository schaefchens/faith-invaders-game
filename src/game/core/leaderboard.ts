/**
 * The online highscore list: talks to scores.php (server/api, deployed with the site).
 *
 * Nothing is sent unless the player asks: opening the list reads it, "Submit" at Game Over enters
 * a score with the name typed there. The player is known by their online identity (a public player
 * ID and a secret recovery code, see OnlinePlayer and cloud.ts), kept in the save (SaveData.player).
 */
import type { BoardMode, OnlinePlayer } from '../../../native/protocol';
import { leaderboardUrl } from './bridge';

export const NAME_MIN = 2;
export const NAME_MAX = 16;
// the same rule as scores.php: letters (with accents), digits, and . _ ' - and spaces in between
const NAME_RE = /^[\p{L}\p{N}][\p{L}\p{M}\p{N} ._'-]*$/u;

export interface BoardEntry {
  rank: number;
  name: string;
  score: number;
  wave: number;
  /** The player's own entry. */
  me?: boolean;
  /** A Fresh Hardcore run (from nothing). */
  fresh?: boolean;
}

export interface Board {
  mode: BoardMode;
  /** Only Fresh runs (Hardcore list). */
  freshOnly: boolean;
  total: number;
  top: BoardEntry[];
  /** The player's own entry, also when it isn't in `top`. */
  me: BoardEntry | null;
}

export interface SubmitResult {
  /** The score is the player's new best in this list (else the old best stays). */
  improved: boolean;
  rank: number;
  total: number;
  best: { score: number; wave: number };
}

/**
 * name: not allowed · slow: too many tries · key: wrong player ID or code (or the ID is someone
 * else's) · taken: the ID exists already · conflict: another device backed up since · offline: no answer
 */
export type LeaderboardError = 'name' | 'slow' | 'key' | 'taken' | 'conflict' | 'offline';
const CODES: readonly string[] = ['name', 'slow', 'key', 'taken', 'conflict'];

export class LeaderboardFailure extends Error {
  constructor(readonly code: LeaderboardError) {
    super(code);
  }
}

/** The name as it will be shown, or null when the list won't take it (length, characters). */
export function cleanName(raw: string): string | null {
  const name = raw.replace(/\s+/g, ' ').trim();
  const len = Array.from(name).length;
  if (len < NAME_MIN || len > NAME_MAX || !NAME_RE.test(name)) return null;
  return name;
}

/** Player IDs and recovery codes: Crockford base32, no I L O U (nothing to mistake when typing). */
const ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
export const ID_LEN = 8;
export const CODE_LEN = 12;

function randomCode(n: number): string {
  const a = new Uint8Array(n);
  crypto.getRandomValues(a);
  return Array.from(a, (b) => ALPHABET[b & 31]).join(''); // 256 is a multiple of 32: no bias
}

/** A new identity: a player ID (unique once the server accepts it) and a recovery code. */
export function newPlayer(name = ''): OnlinePlayer {
  return { id: randomCode(ID_LEN), key: randomCode(CODE_LEN), name };
}

/** What the player typed, as an ID or code: upper case, no spaces or dashes, O→0, I/L→1. */
export function normalizeCode(raw: string): string {
  return raw
    .toUpperCase()
    .replace(/[\s-]+/g, '')
    .replace(/O/g, '0')
    .replace(/[IL]/g, '1');
}

/** True for a well-formed ID (n = ID_LEN) or code (n = CODE_LEN), normalized. */
export function isCode(v: string, n: number): boolean {
  return v.length === n && Array.from(v).every((c) => ALPHABET.includes(c));
}

/** In groups of four, for reading and writing down: 7K3M-Q9TD. */
export function formatCode(v: string): string {
  return v.replace(/(.{4})(?=.)/g, '$1-');
}

const TIMEOUT_MS = 10000;
/** A list read is reused this long (opening and closing the screen doesn't ask the server again). */
const CACHE_MS = 30000;
const cache = new Map<string, { at: number; board: Board }>();

export async function request(url: string, init?: RequestInit): Promise<Record<string, unknown>> {
  const ctl = typeof AbortController === 'function' ? new AbortController() : null;
  const timer = ctl ? setTimeout(() => ctl.abort(), TIMEOUT_MS) : undefined;
  let res: Response;
  try {
    res = await fetch(url, { ...init, cache: 'no-store', signal: ctl?.signal });
  } catch {
    throw new LeaderboardFailure('offline');
  } finally {
    clearTimeout(timer);
  }
  let body: Record<string, unknown> | null = null;
  try {
    body = (await res.json()) as Record<string, unknown>;
  } catch {
    /* not JSON: no API there */
  }
  if (body && body.ok === true) return body;
  const err = body?.error;
  throw new LeaderboardFailure(typeof err === 'string' && CODES.includes(err) ? (err as LeaderboardError) : 'offline');
}

export function api(): string {
  const url = leaderboardUrl();
  if (!url) throw new LeaderboardFailure('offline');
  return url;
}

const int = (v: unknown): number => (typeof v === 'number' && isFinite(v) ? Math.floor(v) : 0);

function entry(v: unknown): BoardEntry | null {
  if (!v || typeof v !== 'object') return null;
  const r = v as Record<string, unknown>;
  if (typeof r.name !== 'string') return null;
  return { rank: int(r.rank), name: r.name, score: int(r.score), wave: int(r.wave), me: r.me === true, fresh: r.fresh === true };
}

/**
 * The list of a mode, best first (the top `limit`), and the player's own entry. `freshOnly`: only
 * Fresh runs (Hardcore). `reload`: ask the server even when a recent read is at hand.
 */
export async function fetchBoard(
  mode: BoardMode,
  playerId?: string,
  opts: { reload?: boolean; limit?: number; freshOnly?: boolean } = {},
): Promise<Board> {
  const freshOnly = mode === 'hardcore' && opts.freshOnly === true;
  const q = new URLSearchParams({ mode, limit: String(opts.limit ?? 50) });
  if (freshOnly) q.set('fresh', '1');
  if (playerId) q.set('pid', playerId);
  const url = `${api()}?${q.toString()}`;
  const hit = cache.get(url);
  if (!opts.reload && hit && Date.now() - hit.at < CACHE_MS) return hit.board;
  const body = await request(url);
  const top = Array.isArray(body.top) ? body.top.map(entry).filter((e): e is BoardEntry => !!e) : [];
  const board: Board = { mode, freshOnly, total: int(body.total), top, me: entry(body.me) };
  cache.set(url, { at: Date.now(), board });
  return board;
}

/**
 * Enters a score; the list keeps the player's best per mode, with the name sent last. A Fresh run
 * (Hardcore) counts for the Hardcore list and for the Fresh runs; the answer is about the latter.
 */
export async function submitScore(
  player: OnlinePlayer,
  mode: BoardMode,
  score: number,
  wave: number,
  fresh = false,
): Promise<SubmitResult> {
  const entry: Record<string, unknown> = { pid: player.id, key: player.key, name: player.name, mode, score: Math.floor(score), wave: Math.floor(wave) };
  if (fresh && mode === 'hardcore') entry.fresh = true;
  // a JSON string body goes out as text/plain: a "simple" request, no CORS preflight
  const body = await request(api(), { method: 'POST', body: JSON.stringify(entry) });
  cache.clear();
  const best = (body.best ?? {}) as Record<string, unknown>;
  return { improved: body.improved === true, rank: int(body.rank), total: int(body.total), best: { score: int(best.score), wave: int(best.wave) } };
}

/** Removes the player's entries from every list (the player ID and the backup stay). */
export async function removeEntry(player: OnlinePlayer): Promise<void> {
  await request(api(), { method: 'POST', body: JSON.stringify({ action: 'unlist', pid: player.id, key: player.key }) });
  cache.clear();
}
