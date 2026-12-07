/**
 * Player ID and backup: the player's progress, kept on the server (scores.php) so the player ID
 * and recovery code bring it back on another device or after reinstalling.
 *
 * Opt-in: nothing is backed up until the player creates a player ID (or turns backups on for the
 * one made when entering a score). Then backups go out by themselves at Game Over, back on the
 * title screen and when the app goes to the background: only when something changed, and at most
 * every BACKUP_GAP_MS. A backup is the save without the identity (the recovery code never leaves
 * the device in it) and without the device's settings (sound, vibration, …).
 *
 * Two devices with one ID: each backup names the revision it builds on; if another device backed
 * up since, the server says "conflict" and automatic backups wait until the player picks which
 * progress to keep (restore the other device's, or back up this one over it).
 */
import type { OnlinePlayer, SaveData } from '../../../native/protocol';
import { leaderboardUrl } from './bridge';
import { LeaderboardFailure, api, newPlayer, request } from './leaderboard';
import type { SaveStore } from './save';

const BACKUP_GAP_MS = 20000;

/** What a backup holds: the save without the identity and the device's settings. */
export function backupPayload(d: SaveData): Omit<SaveData, 'player' | 'settings'> {
  const { player: _player, settings: _settings, ...rest } = d;
  return rest;
}

/** A short fingerprint (FNV-1a) of the backed-up progress: unchanged progress isn't sent again. */
function fingerprint(s: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16);
}

/** Claims a new player ID on the server (another one if it happens to be taken). */
export async function registerPlayer(name = ''): Promise<OnlinePlayer> {
  for (let i = 0; i < 3; i++) {
    const p = newPlayer(name);
    try {
      await request(api(), { method: 'POST', body: JSON.stringify({ action: 'register', pid: p.id, key: p.key }) });
      return { ...p, registered: true };
    } catch (e) {
      if (!(e instanceof LeaderboardFailure) || e.code !== 'taken') throw e;
    }
  }
  throw new LeaderboardFailure('offline');
}

export interface Backup {
  /** The backed-up progress; null when the ID has none (only highscore entries). */
  data: SaveData | null;
  name: string;
  rev: number;
  /** When it was backed up (ms since 1970); 0 without a backup. */
  updated: number;
}

/** The backup of a player ID (error `key`: wrong ID or code). */
export async function fetchBackup(id: string, code: string): Promise<Backup> {
  const body = await request(api(), { method: 'POST', body: JSON.stringify({ action: 'restore', pid: id, key: code }) });
  const data = body.data && typeof body.data === 'object' ? (body.data as SaveData) : null;
  return {
    data,
    name: typeof body.name === 'string' ? body.name : '',
    rev: typeof body.rev === 'number' ? body.rev : 0,
    updated: typeof body.updated === 'number' ? body.updated * 1000 : 0,
  };
}

/** Deletes the player on the server: ID, backup and highscore entries. */
export async function forgetPlayer(p: OnlinePlayer): Promise<void> {
  await request(api(), { method: 'POST', body: JSON.stringify({ action: 'forget', pid: p.id, key: p.key }) });
}

export type BackupResult = 'ok' | 'skip' | 'conflict' | 'error';

/** Sends backups when they are due (see the top of this file). */
export class CloudSync {
  private busy = false;
  private lastAt = 0;

  constructor(private readonly save: SaveStore) {}

  /** Backups can happen at all: a list server, a player ID, not in cheat mode. */
  get available(): boolean {
    return !!leaderboardUrl() && !this.save.locked;
  }

  /**
   * Backs up if due. `now`: the player asked (no wait, even unchanged); `overwrite`: replace another
   * device's newer backup (after a conflict); `keepalive`: the page may be closing.
   */
  async backup(opts: { now?: boolean; overwrite?: boolean; keepalive?: boolean } = {}): Promise<BackupResult> {
    const p = this.save.data.player;
    if (!this.available || !p || this.busy) return 'skip';
    if (!opts.now && (!p.backup || p.conflict)) return 'skip';
    const data = backupPayload(this.save.real); // the player's save, also during a Fresh run
    const json = JSON.stringify(data);
    const hash = fingerprint(json);
    if (!opts.now && (hash === p.hash || Date.now() - this.lastAt < BACKUP_GAP_MS)) return 'skip';
    this.busy = true;
    this.lastAt = Date.now();
    try {
      const body = await request(api(), {
        method: 'POST',
        keepalive: opts.keepalive === true,
        body: JSON.stringify({ action: 'backup', pid: p.id, key: p.key, data, base: p.rev ?? 0, force: opts.overwrite === true }),
      });
      const cur = this.save.data.player;
      if (cur && cur.id === p.id) {
        cur.rev = typeof body.rev === 'number' ? body.rev : (cur.rev ?? 0) + 1;
        cur.backedUpAt = Date.now();
        cur.hash = hash;
        cur.conflict = false;
        cur.registered = true;
        this.save.commit();
      }
      return 'ok';
    } catch (e) {
      if (e instanceof LeaderboardFailure && e.code === 'conflict') {
        const cur = this.save.data.player;
        if (cur && cur.id === p.id) {
          cur.conflict = true;
          this.save.commit();
        }
        return 'conflict';
      }
      return 'error';
    } finally {
      this.busy = false;
    }
  }

  /** After a restore: what the server holds is what the device holds (nothing to send). */
  markSynced(): void {
    const p = this.save.data.player;
    if (!p) return;
    p.hash = fingerprint(JSON.stringify(backupPayload(this.save.real)));
    this.lastAt = Date.now();
  }
}
