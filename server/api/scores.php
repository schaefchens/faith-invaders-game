<?php
/**
 * Faith Invaders online: the highscore lists and the progress backup, a small JSON API over SQLite.
 *
 * A player is known by a player ID (public, unique, 8 characters) and a recovery code (secret,
 * 12 characters), both from the alphabet 0-9 A-Z without I L O U. The game makes them on the
 * player's device; the server keeps the ID unique and stores only a hash of the code.
 *
 *   GET  scores.php?mode=standard&limit=50&pid=…
 *        The top list of a mode, best first: standard (normal play), arcade, hardcore. With `pid`
 *        the player's own entry is marked (`me: true`) and returned as `me` even outside the list.
 *        `fresh: true` marks an entry from a Fresh Hardcore run (from nothing); with mode=hardcore,
 *        `fresh=1` lists only those (each player's best Fresh run).
 *        → { ok, mode, fresh, total, top: [{ rank, name, score, wave, me?, fresh? }], me: {…} | null }
 *
 *   POST scores.php with a JSON body {"action", "pid", "key", …} (`key` is the recovery code):
 *     submit    {name, score, wave, mode, fresh?}  Enters a score (the default action). One entry per
 *               player and mode: the best score stays, the name is updated. An unknown ID is
 *               registered. `fresh` (Hardcore only): a Fresh run, for the Hardcore list and the Fresh
 *               runs; the answer is then about the Fresh runs.
 *               → { ok, improved, rank, total, best: { score, wave } }
 *     unlist    Removes the player's highscore entries (all modes); ID and backup stay. → { ok }
 *     register  Claims a new player ID. → { ok } or error taken (the ID exists: make another)
 *     backup    {data, base, force?}  Stores the player's progress (a SaveData object without its
 *               identity). `base` is the revision this device last backed up or restored: if another
 *               device backed up since, the answer is error conflict (unless `force`).
 *               → { ok, rev, updated }
 *     restore   → { ok, name, data: SaveData | null, rev, updated }  (wrong ID or code: error key)
 *     forget    Deletes the player: ID, backup and highscore entries. → { ok }
 *
 * POST bodies are JSON sent as text/plain (a "simple" CORS request: no preflight). Errors answer
 * { ok: false, error } with: bad (malformed request), name (name not allowed), key (wrong ID or
 * code), taken, conflict, slow (too many requests, try later), storage (database unavailable).
 *
 * Deployed with the site by scripts/deploy.sh (server/api → <site>/api/). The database is created
 * on first use in api/data/ (denied to the web by its .htaccess); deploys never touch it.
 * Names and words in blocklist.php are refused; listed names are also removed from the list.
 */
declare(strict_types=1);

const NAME_MIN = 2;
const NAME_MAX = 16;
const LIMIT_DEFAULT = 50;
const LIMIT_MAX = 100;
const WAVE_MAX = 9999;
/** Plausibility: more points than this per wave reached can't come from the game. */
const SCORE_PER_WAVE_MAX = 400000;
/** Requests per IP address within LIMIT_WINDOW seconds, by kind. */
const LIMITS = ['post' => 8, 'backup' => 30, 'restore' => 10];
const LIMIT_WINDOW = 600;
/** New players per hour across everyone: a flood of fake entries stops here. */
const NEW_PLAYERS_PER_HOUR = 300;
/** Rate-limit records (a keyed hash of the IP address, never the address) are deleted after this. */
const HITS_KEEP = 3600;
/** A backup no device has written for this long is deleted (two years). */
const BACKUP_KEEP = 2 * 365 * 86400;
/** Largest backup accepted (bytes of JSON). */
const BACKUP_MAX = 32768;
const MODES = ['standard', 'arcade', 'hardcore'];
/** The Fresh runs are kept as a list of their own (each player's best), shown on the Hardcore tab. */
const FRESH_LIST = 'fresh';
/** Player IDs (8) and recovery codes (12): Crockford base32, no I L O U. */
const ID_RE = '/^[0-9A-HJKMNP-TV-Z]{8}$/';
const CODE_RE = '/^[0-9A-HJKMNP-TV-Z]{12}$/';
/** The first version's random hex IDs and keys, still accepted for the highscore list. */
const LEGACY_ID_RE = '/^[0-9a-f]{16}$/';
const LEGACY_CODE_RE = '/^[0-9a-f]{32}$/';

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');
header('Access-Control-Allow-Origin: *');
header('Access-Control-Allow-Methods: GET, POST, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type');
header('Access-Control-Max-Age: 86400');

/** @return never */
function out(int $status, array $body)
{
    http_response_code($status);
    echo json_encode($body, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

/** @return never */
function fail(int $status, string $error)
{
    out($status, ['ok' => false, 'error' => $error]);
}

function open_db(): PDO
{
    $dir = __DIR__ . '/data';
    if (!is_dir($dir) && !@mkdir($dir, 0750, true) && !is_dir($dir)) {
        throw new RuntimeException('cannot create ' . $dir);
    }
    // normally uploaded by the deploy; written here too so the database is never served
    if (!is_file($dir . '/.htaccess')) {
        @file_put_contents($dir . '/.htaccess', "Require all denied\n");
    }
    $db = new PDO('sqlite:' . $dir . '/scores.sqlite', null, null, [
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
        PDO::ATTR_TIMEOUT => 5,
    ]);
    $db->exec('PRAGMA busy_timeout = 5000');
    $db->exec('CREATE TABLE IF NOT EXISTS players (
        pid TEXT PRIMARY KEY,
        key_hash TEXT NOT NULL,
        name TEXT NOT NULL,
        name_norm TEXT NOT NULL,
        created INTEGER NOT NULL,
        updated INTEGER NOT NULL
    )');
    $db->exec('CREATE TABLE IF NOT EXISTS scores (
        pid TEXT NOT NULL,
        mode TEXT NOT NULL,
        score INTEGER NOT NULL,
        wave INTEGER NOT NULL,
        at INTEGER NOT NULL,
        PRIMARY KEY (pid, mode)
    )');
    $db->exec('CREATE INDEX IF NOT EXISTS scores_rank ON scores (mode, score DESC, wave DESC, at ASC)');
    // the entry's best came from a Fresh Hardcore run (added after the first version)
    $cols = array_column($db->query('PRAGMA table_info(scores)')->fetchAll(), 'name');
    if (!in_array('fresh', $cols, true)) {
        $db->exec('ALTER TABLE scores ADD COLUMN fresh INTEGER NOT NULL DEFAULT 0');
    }
    $db->exec('CREATE TABLE IF NOT EXISTS saves (
        pid TEXT PRIMARY KEY,
        data TEXT NOT NULL,
        rev INTEGER NOT NULL,
        updated INTEGER NOT NULL
    )');
    $db->exec('DROP TABLE IF EXISTS hits'); // the first version's rate limit, without kinds
    $db->exec('CREATE TABLE IF NOT EXISTS throttle (ip TEXT NOT NULL, kind TEXT NOT NULL, at INTEGER NOT NULL)');
    $db->exec('CREATE INDEX IF NOT EXISTS throttle_ip ON throttle (ip, kind, at)');
    $db->exec('CREATE TABLE IF NOT EXISTS meta (k TEXT PRIMARY KEY, v TEXT NOT NULL)');
    return $db;
}

/** ['words' => [...], 'names' => [...]], both normalized (see norm). */
function blocklist(): array
{
    static $list = null;
    if ($list === null) {
        $raw = is_file(__DIR__ . '/blocklist.php') ? (include __DIR__ . '/blocklist.php') : [];
        $words = array_values(array_filter(array_map('norm', (array) ($raw['words'] ?? []))));
        $names = array_values(array_filter(array_map('norm', (array) ($raw['names'] ?? []))));
        $list = ['words' => $words, 'names' => array_values(array_unique($names))];
    }
    return $list;
}

/** Lower case, look-alike digits as letters, letters only: what the blocklist is matched against. */
function norm($s): string
{
    $s = (string) $s;
    $s = function_exists('mb_strtolower') ? mb_strtolower($s, 'UTF-8') : strtolower($s);
    $s = strtr($s, ['0' => 'o', '1' => 'i', '3' => 'e', '4' => 'a', '5' => 's', '7' => 't', '8' => 'b', '@' => 'a', '$' => 's', 'ß' => 'ss']);
    $s = preg_replace('/[^\p{L}]+/u', '', $s);
    return $s === null ? '' : $s;
}

function name_length(string $s): int
{
    return (int) preg_match_all('/./us', $s);
}

/** The name as shown, or null when it isn't allowed. */
function clean_name($raw): ?string
{
    if (!is_string($raw)) {
        return null;
    }
    if (class_exists('Normalizer')) {
        $n = Normalizer::normalize($raw, Normalizer::FORM_C);
        if (is_string($n)) {
            $raw = $n;
        }
    }
    $name = preg_replace('/\s+/u', ' ', trim($raw)); // null on invalid UTF-8
    if ($name === null) {
        return null;
    }
    $len = name_length($name);
    if ($len < NAME_MIN || $len > NAME_MAX) {
        return null;
    }
    // letters (with accents), digits, and . _ ' - and single spaces in between
    if (!preg_match("/^[\\p{L}\\p{N}][\\p{L}\\p{M}\\p{N} ._'\\-]*$/u", $name)) {
        return null;
    }
    $n = norm($name);
    $list = blocklist();
    if (in_array($n, $list['names'], true)) {
        return null;
    }
    foreach ($list['words'] as $w) {
        if ($w !== '' && strpos($n, $w) !== false) {
            return null;
        }
    }
    return $name;
}

/** SQL condition hiding entries whose names were blocked after they were entered. */
function visible_sql(string $alias): array
{
    $names = blocklist()['names'];
    if (!$names) {
        return ['1', []];
    }
    return [$alias . '.name_norm NOT IN (' . implode(',', array_fill(0, count($names), '?')) . ')', $names];
}

function meta(PDO $db, string $k): ?string
{
    $st = $db->prepare('SELECT v FROM meta WHERE k = ?');
    $st->execute([$k]);
    $v = $st->fetchColumn();
    return $v === false ? null : (string) $v;
}

/** A keyed hash of the client's IP address: enough to count its requests, useless to identify it. */
function ip_hash(PDO $db): string
{
    $salt = meta($db, 'ip_salt');
    if ($salt === null) {
        $salt = bin2hex(random_bytes(32));
        $db->prepare('INSERT OR IGNORE INTO meta (k, v) VALUES (?, ?)')->execute(['ip_salt', $salt]);
        $salt = meta($db, 'ip_salt') ?? $salt;
    }
    return substr(hash_hmac('sha256', (string) ($_SERVER['REMOTE_ADDR'] ?? ''), $salt), 0, 32);
}

/** Counts this request against the client's limit for its kind; true when it is over. */
function rate_limited(PDO $db, string $kind): bool
{
    $now = time();
    $db->prepare('DELETE FROM throttle WHERE at < ?')->execute([$now - HITS_KEEP]);
    $ip = ip_hash($db);
    $st = $db->prepare('SELECT COUNT(*) FROM throttle WHERE ip = ? AND kind = ? AND at >= ?');
    $st->execute([$ip, $kind, $now - LIMIT_WINDOW]);
    if ((int) $st->fetchColumn() >= LIMITS[$kind]) {
        return true;
    }
    $db->prepare('INSERT INTO throttle (ip, kind, at) VALUES (?, ?, ?)')->execute([$ip, $kind, $now]);
    return false;
}

/** Rank (1 = best) and number of entries of a score in a mode. */
function rank_of(PDO $db, string $mode, int $score, int $wave, int $at): array
{
    [$vis, $visArgs] = visible_sql('p');
    $st = $db->prepare(
        "SELECT COUNT(*) FROM scores s JOIN players p ON p.pid = s.pid
         WHERE s.mode = ? AND $vis AND (s.score > ? OR (s.score = ? AND (s.wave > ? OR (s.wave = ? AND s.at < ?))))"
    );
    $st->execute(array_merge([$mode], $visArgs, [$score, $score, $wave, $wave, $at]));
    $ahead = (int) $st->fetchColumn();
    return [$ahead + 1, total($db, $mode)];
}

/** Keeps the player's best in a list: [improved, best {score, wave, at}]. */
function enter_score(PDO $db, string $pid, string $list, int $score, int $wave, bool $fresh, int $now): array
{
    $st = $db->prepare('SELECT score, wave, at FROM scores WHERE pid = ? AND mode = ?');
    $st->execute([$pid, $list]);
    $best = $st->fetch();
    $improved = !$best || $score > (int) $best['score'] || ($score === (int) $best['score'] && $wave > (int) $best['wave']);
    if ($improved) {
        $db->prepare('INSERT OR REPLACE INTO scores (pid, mode, score, wave, at, fresh) VALUES (?, ?, ?, ?, ?, ?)')
            ->execute([$pid, $list, $score, $wave, $now, $fresh ? 1 : 0]);
        $best = ['score' => $score, 'wave' => $wave, 'at' => $now];
    }
    return [$improved, $best];
}

function total(PDO $db, string $mode): int
{
    [$vis, $visArgs] = visible_sql('p');
    $st = $db->prepare("SELECT COUNT(*) FROM scores s JOIN players p ON p.pid = s.pid WHERE s.mode = ? AND $vis");
    $st->execute(array_merge([$mode], $visArgs));
    return (int) $st->fetchColumn();
}

function valid_pid($v, bool $legacy = true): bool
{
    return is_string($v) && (preg_match(ID_RE, $v) === 1 || ($legacy && preg_match(LEGACY_ID_RE, $v) === 1));
}

function valid_code($v, bool $legacy = true): bool
{
    return is_string($v) && (preg_match(CODE_RE, $v) === 1 || ($legacy && preg_match(LEGACY_CODE_RE, $v) === 1));
}

function int_field($v): ?int
{
    if (is_int($v)) {
        return $v;
    }
    if (is_float($v) && floor($v) === $v && abs($v) < 2147483647) {
        return (int) $v;
    }
    return null;
}

/** The stored hash of the player's code: null for an unknown ID. */
function key_hash_of(PDO $db, string $pid): ?string
{
    $st = $db->prepare('SELECT key_hash FROM players WHERE pid = ?');
    $st->execute([$pid]);
    $v = $st->fetchColumn();
    return $v === false ? null : (string) $v;
}

/** Room for one more new player this hour? */
function may_register(PDO $db, int $now): bool
{
    $st = $db->prepare('SELECT COUNT(*) FROM players WHERE created >= ?');
    $st->execute([$now - 3600]);
    return (int) $st->fetchColumn() < NEW_PLAYERS_PER_HOUR;
}

/** Backups nobody wrote for BACKUP_KEEP, and players left with nothing, are deleted. */
function prune(PDO $db, int $now): void
{
    $db->prepare('DELETE FROM saves WHERE updated < ?')->execute([$now - BACKUP_KEEP]);
    $db->prepare(
        'DELETE FROM players WHERE updated < ? AND pid NOT IN (SELECT pid FROM scores) AND pid NOT IN (SELECT pid FROM saves)'
    )->execute([$now - BACKUP_KEEP]);
}

// ---------------------------------------------------------------------------

$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
if ($method === 'OPTIONS') {
    http_response_code(204);
    exit;
}
if ($method !== 'GET' && $method !== 'POST') {
    fail(405, 'bad');
}

try {
    $db = open_db();
} catch (Throwable $e) {
    error_log('faith-invaders scores: ' . $e->getMessage());
    fail(503, 'storage');
}

try {
    if ($method === 'GET') {
        $mode = in_array($_GET['mode'] ?? 'standard', MODES, true) ? ($_GET['mode'] ?? 'standard') : 'standard';
        $freshOnly = $mode === 'hardcore' && ($_GET['fresh'] ?? '') === '1';
        $list = $freshOnly ? FRESH_LIST : $mode;
        $limit = (int) ($_GET['limit'] ?? LIMIT_DEFAULT);
        $limit = max(1, min(LIMIT_MAX, $limit ?: LIMIT_DEFAULT));
        $pid = valid_pid($_GET['pid'] ?? null) ? $_GET['pid'] : null;
        $entry = static function (array $row, int $rank): array {
            $e = ['rank' => $rank, 'name' => $row['name'], 'score' => (int) $row['score'], 'wave' => (int) $row['wave']];
            if ((int) $row['fresh'] === 1) {
                $e['fresh'] = true;
            }
            return $e;
        };

        [$vis, $visArgs] = visible_sql('p');
        $st = $db->prepare(
            "SELECT s.pid, p.name, s.score, s.wave, s.fresh FROM scores s JOIN players p ON p.pid = s.pid
             WHERE s.mode = ? AND $vis ORDER BY s.score DESC, s.wave DESC, s.at ASC LIMIT $limit"
        );
        $st->execute(array_merge([$list], $visArgs));
        $top = [];
        $rank = 0;
        foreach ($st->fetchAll() as $row) {
            $e = $entry($row, ++$rank);
            if ($pid !== null && $row['pid'] === $pid) {
                $e['me'] = true;
            }
            $top[] = $e;
        }

        $me = null;
        if ($pid !== null) {
            $st = $db->prepare(
                "SELECT p.name, s.score, s.wave, s.at, s.fresh FROM scores s JOIN players p ON p.pid = s.pid
                 WHERE s.pid = ? AND s.mode = ? AND $vis"
            );
            $st->execute(array_merge([$pid, $list], $visArgs));
            $row = $st->fetch();
            if ($row) {
                [$r] = rank_of($db, $list, (int) $row['score'], (int) $row['wave'], (int) $row['at']);
                $me = $entry($row, $r);
            }
        }
        out(200, ['ok' => true, 'mode' => $mode, 'fresh' => $freshOnly, 'total' => total($db, $list), 'top' => $top, 'me' => $me]);
    }

    // POST
    $body = json_decode((string) file_get_contents('php://input', false, null, 0, BACKUP_MAX + 4096), true);
    if (!is_array($body)) {
        fail(400, 'bad');
    }
    $action = $body['action'] ?? 'submit';
    if ($action === 'delete') {
        $action = 'unlist'; // the first version's name for it
    }
    $pid = $body['pid'] ?? null;
    $key = $body['key'] ?? null;
    // new IDs (register, backup, restore) use the current format only
    $legacy = $action === 'submit' || $action === 'unlist' || $action === 'forget';
    if (!valid_pid($pid, $legacy) || !valid_code($key, $legacy)) {
        fail(400, 'bad');
    }
    $keyHash = hash('sha256', $key);
    $now = time();

    if ($action === 'restore') {
        if (rate_limited($db, 'restore')) {
            fail(429, 'slow');
        }
        $stored = key_hash_of($db, $pid);
        if ($stored === null || !hash_equals($stored, $keyHash)) {
            fail(403, 'key'); // the same answer for an unknown ID and a wrong code
        }
        $st = $db->prepare('SELECT name FROM players WHERE pid = ?');
        $st->execute([$pid]);
        $name = (string) $st->fetchColumn();
        $st = $db->prepare('SELECT data, rev, updated FROM saves WHERE pid = ?');
        $st->execute([$pid]);
        $save = $st->fetch();
        out(200, [
            'ok' => true,
            'name' => $name,
            'data' => $save ? json_decode($save['data'], true) : null,
            'rev' => $save ? (int) $save['rev'] : 0,
            'updated' => $save ? (int) $save['updated'] : 0,
        ]);
    }

    if ($action === 'backup') {
        if (rate_limited($db, 'backup')) {
            fail(429, 'slow');
        }
        $data = $body['data'] ?? null;
        $base = int_field($body['base'] ?? 0);
        if (!is_array($data) || ($data['v'] ?? null) !== 1 || $base === null) {
            fail(400, 'bad');
        }
        unset($data['player']); // the identity (with its code) is never part of a backup
        $json = json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
        if (!is_string($json) || strlen($json) > BACKUP_MAX) {
            fail(400, 'bad');
        }
        $stored = key_hash_of($db, $pid);
        if ($stored === null || !hash_equals($stored, $keyHash)) {
            fail(403, 'key');
        }
        $db->beginTransaction();
        $st = $db->prepare('SELECT rev, updated FROM saves WHERE pid = ?');
        $st->execute([$pid]);
        $cur = $st->fetch();
        if ($cur && (int) $cur['rev'] !== $base && ($body['force'] ?? false) !== true) {
            $db->rollBack();
            out(409, ['ok' => false, 'error' => 'conflict', 'rev' => (int) $cur['rev'], 'updated' => (int) $cur['updated']]);
        }
        $rev = ($cur ? (int) $cur['rev'] : 0) + 1;
        $db->prepare('INSERT OR REPLACE INTO saves (pid, data, rev, updated) VALUES (?, ?, ?, ?)')->execute([$pid, $json, $rev, $now]);
        $db->prepare('UPDATE players SET updated = ? WHERE pid = ?')->execute([$now, $pid]);
        $db->commit();
        out(200, ['ok' => true, 'rev' => $rev, 'updated' => $now]);
    }

    if ($action === 'register') {
        if (rate_limited($db, 'post')) {
            fail(429, 'slow');
        }
        prune($db, $now);
        if (key_hash_of($db, $pid) !== null) {
            fail(409, 'taken');
        }
        if (!may_register($db, $now)) {
            fail(429, 'slow');
        }
        $db->prepare('INSERT INTO players (pid, key_hash, name, name_norm, created, updated) VALUES (?, ?, ?, ?, ?, ?)')
            ->execute([$pid, $keyHash, '', '', $now, $now]);
        out(200, ['ok' => true]);
    }

    if ($action === 'unlist' || $action === 'forget') {
        if (rate_limited($db, 'post')) {
            fail(429, 'slow');
        }
        $stored = key_hash_of($db, $pid);
        if ($stored !== null && !hash_equals($stored, $keyHash)) {
            fail(403, 'key');
        }
        $db->beginTransaction();
        $db->prepare('DELETE FROM scores WHERE pid = ?')->execute([$pid]);
        if ($action === 'forget') {
            $db->prepare('DELETE FROM saves WHERE pid = ?')->execute([$pid]);
            $db->prepare('DELETE FROM players WHERE pid = ?')->execute([$pid]);
        }
        $db->commit();
        out(200, ['ok' => true]);
    }

    if ($action !== 'submit') {
        fail(400, 'bad');
    }

    $mode = $body['mode'] ?? 'standard';
    $score = int_field($body['score'] ?? null);
    $wave = int_field($body['wave'] ?? null);
    $fresh = ($body['fresh'] ?? false) === true;
    if (!in_array($mode, MODES, true) || $score === null || $wave === null || ($fresh && $mode !== 'hardcore')) {
        fail(400, 'bad');
    }
    if ($wave < 1 || $wave > WAVE_MAX || $score < 1 || $score > SCORE_PER_WAVE_MAX * $wave) {
        fail(400, 'bad');
    }
    $name = clean_name($body['name'] ?? null);
    if ($name === null) {
        fail(400, 'name');
    }
    if (rate_limited($db, 'post')) {
        fail(429, 'slow');
    }

    $db->beginTransaction();
    $stored = key_hash_of($db, $pid);
    if ($stored === null) {
        if (!may_register($db, $now)) {
            $db->rollBack();
            fail(429, 'slow');
        }
        $db->prepare('INSERT INTO players (pid, key_hash, name, name_norm, created, updated) VALUES (?, ?, ?, ?, ?, ?)')
            ->execute([$pid, $keyHash, $name, norm($name), $now, $now]);
    } elseif (!hash_equals($stored, $keyHash)) {
        $db->rollBack();
        fail(403, 'key');
    } else {
        $db->prepare('UPDATE players SET name = ?, name_norm = ?, updated = ? WHERE pid = ?')
            ->execute([$name, norm($name), $now, $pid]);
    }

    // a Fresh run counts for the Hardcore list (marked, if it is the player's best there) and for the
    // Fresh runs; the answer is about the list the run was played for
    [$improved, $best] = enter_score($db, $pid, $mode, $score, $wave, $fresh, $now);
    $list = $mode;
    if ($fresh) {
        [$improved, $best] = enter_score($db, $pid, FRESH_LIST, $score, $wave, true, $now);
        $list = FRESH_LIST;
    }
    // names put on the blocklist later are removed from the lists for good with the next submission
    $names = blocklist()['names'];
    if ($names) {
        $in = implode(',', array_fill(0, count($names), '?'));
        $db->prepare("DELETE FROM scores WHERE pid IN (SELECT pid FROM players WHERE name_norm IN ($in))")->execute($names);
        $db->prepare("UPDATE players SET name = '', name_norm = '' WHERE name_norm IN ($in)")->execute($names);
    }
    $db->commit();

    [$rank, $total] = rank_of($db, $list, (int) $best['score'], (int) $best['wave'], (int) $best['at']);
    out(200, [
        'ok' => true,
        'improved' => $improved,
        'rank' => $rank,
        'total' => $total,
        'best' => ['score' => (int) $best['score'], 'wave' => (int) $best['wave']],
    ]);
} catch (Throwable $e) {
    if (isset($db) && $db->inTransaction()) {
        $db->rollBack();
    }
    error_log('faith-invaders scores: ' . $e->getMessage());
    fail(503, 'storage');
}
