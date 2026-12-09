#!/usr/bin/env bash
#
# Deploy the Faith Invaders PWA (dist/web) to the web space configured in .env.
#
# dist/web includes the highscore API (server/api → api/: scores.php, its word list and .htaccess
# files). Its database (api/data/scores.sqlite) is created on the server by scores.php; the upload
# never deletes or overwrites it.
#
# Upload order matters for a live site: icons, manifest and the .htaccess first,
# then index.html, and sw.js LAST — a client that picks up the new service worker
# must find the new page already in place when it caches the app shell.
#
# Usage: scripts/deploy.sh [options]
#
#   --skip-build    upload the existing dist/web as-is
#   --dry-run       build (unless --skip-build) and print the plan; upload nothing
#   --verify-only   run the post-deploy HTTP checks and exit
#   --no-verify     upload only, skip the HTTP checks
#   --url URL       check this URL instead of SITE_BASE_URL (e.g. http:// while
#                   the site's TLS certificate is still being issued)
#   --apk           upload the APK even if it looks unchanged
#   -h, --help      this text
#
# Default: build, upload, then verify.
#
# The Android APK (the newest app/build/faith-invaders-<version>-<code>.apk, named by the build in
# dist/apk.txt) goes up as /faith-invaders.apk, before the page that links to it, and only when it
# changed (~70 MB): .deploy/apk-uploaded remembers the checksum of the last one uploaded.
#
# Needs: sshpass, sftp, curl  (brew install sshpass)
# Reads: .env  — SITE_BASE_URL, SFTP_HOST, SFTP_PORT, SFTP_USER, SFTP_PASSWORD,
#                SFTP_REMOTE_ROOT  (see .env.example; never commit .env)

set -euo pipefail

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$REPO_ROOT"

DIST="dist/web"
ENV_FILE=".env"

# Uploaded after everything else, in this order.
ENTRY_FILES=(index.html sw.js)

die()  { printf '\033[31merror:\033[0m %s\n' "$*" >&2; exit 1; }
info() { printf '\033[34m==>\033[0m %s\n' "$*"; }
ok()   { printf '  \033[32m✓\033[0m %s\n' "$*"; }
bad()  { printf '  \033[31m✗\033[0m %s\n' "$*"; }
warn() { printf '  \033[33m!\033[0m %s\n' "$*"; }

# shellcheck source=scripts/lib/sftp.sh
. "$REPO_ROOT/scripts/lib/sftp.sh"

DO_BUILD=1 DRY_RUN=0 VERIFY_ONLY=0 NO_VERIFY=0 URL_OVERRIDE="" FORCE_APK=0
APK_REMOTE="faith-invaders.apk"
APK_MARK=".deploy/apk-uploaded"
APK_FILE="" APK_SUM=""

while [ $# -gt 0 ]; do
  case "$1" in
    --skip-build)  DO_BUILD=0 ;;
    --dry-run)     DRY_RUN=1 ;;
    --verify-only) VERIFY_ONLY=1 ;;
    --no-verify)   NO_VERIFY=1 ;;
    --url)         shift; URL_OVERRIDE="${1:-}"; [ -n "$URL_OVERRIDE" ] || die "--url needs a value" ;;
    --apk)         FORCE_APK=1 ;;
    -h|--help)     sed -n '2,29p' "$0" | sed 's/^#\{1,2\} \{0,1\}//'; exit 0 ;;
    *)             die "unknown option: $1 (try --help)" ;;
  esac
  shift
done

in_list() {
  local needle="$1"; shift
  local item
  for item in "$@"; do [ "$item" = "$needle" ] && return 0; done
  return 1
}

emit()       { printf '%s\n' "$*" >> "$BATCH"; }
emit_mkdir() { emit "-mkdir \"$1\""; }                 # leading "-": ignore "already exists"
emit_put()   { emit "put \"$1\" \"$2\""; PLANNED=$((PLANNED + 1)); }

# --- build -------------------------------------------------------------------

build() {
  info "Building"
  npm run build --silent
  [ -f "$DIST/index.html" ] || die "build produced no $DIST/index.html"
  [ -f "$DIST/sw.js" ] || die "build produced no $DIST/sw.js"
}

# --- plan --------------------------------------------------------------------

plan() {
  info "Planning upload ← $DIST"
  [ -d "$DIST" ] || die "$DIST not found — run without --skip-build"

  [ -n "$REMOTE_ROOT" ] && emit_mkdir "$REMOTE_ROOT"
  local d f

  # The APK first (big, rarely changes), so it is in place before the page offers it.
  if [ -s dist/apk.txt ]; then
    APK_FILE="$REPO_ROOT/$(head -n1 dist/apk.txt)"
    [ -f "$APK_FILE" ] || die "dist/apk.txt names $APK_FILE, which doesn't exist — rebuild"
    APK_SUM=$(shasum -a 256 "$APK_FILE" | cut -d' ' -f1)
    if [ "$FORCE_APK" -eq 1 ] || [ "$(cat "$APK_MARK" 2>/dev/null)" != "$APK_SUM" ]; then
      ok "APK $(basename "$APK_FILE") ($(du -h "$APK_FILE" | cut -f1)) → /$APK_REMOTE"
      emit_put "$APK_FILE" "$REMOTE_ROOT/$APK_REMOTE"
    else
      ok "APK unchanged ($(basename "$APK_FILE")), not uploaded again"
      APK_SUM=""
    fi
  else
    warn "no APK named in dist/apk.txt: the site offers no APK download"
  fi

  while IFS= read -r d; do
    emit_mkdir "$REMOTE_ROOT/${d#./}"
  done < <(cd "$DIST" && find . -mindepth 1 -type d | sort)

  # Pass 1: everything except the entry points.
  while IFS= read -r f; do
    f="${f#./}"
    in_list "$f" "${ENTRY_FILES[@]}" && continue
    emit_put "$REPO_ROOT/$DIST/$f" "$REMOTE_ROOT/$f"
  done < <(cd "$DIST" && find . -mindepth 1 -type f | sort)

  emit_put "$REPO_ROOT/deploy/htaccess" "$REMOTE_ROOT/.htaccess"

  # Pass 2: the entry points, once everything they reference is in place.
  for f in "${ENTRY_FILES[@]}"; do
    emit_put "$REPO_ROOT/$DIST/$f" "$REMOTE_ROOT/$f"
  done
}

# --- upload ------------------------------------------------------------------

upload() {
  local err status=0
  err=$(mktemp)
  run_sftp "$BATCH" > /dev/null 2>"$err" || status=$?
  # `-mkdir` on an existing directory reports "Failure" and is ignored — that is
  # the idempotent path. Anything else on stderr is worth seeing.
  grep -v -e 'remote mkdir .*: Failure' -e "^Warning: Permanently added" "$err" >&2 || true
  rm -f "$err"
  [ "$status" -eq 0 ] || die "sftp upload failed (exit $status)"
}

# --- verify ------------------------------------------------------------------

# Gentle on purpose: every resource is fetched once, with a short pause between
# requests — shared hosts throttle (or temporarily block) bursts of connections.
verify() {
  info "Verifying $SITE_BASE_URL"
  local failed=0 tmp
  tmp=$(mktemp -d)

  # fetch PATH -> sets STATUS, CTYPE, ENCODING, CURL_RC; body in $tmp/body
  fetch() {
    local out
    CURL_RC=0
    out=$(curl -sS --max-time 20 --connect-timeout 12 -H 'Accept-Encoding: gzip' --compressed \
            -D "$tmp/headers" -o "$tmp/body" -w '%{http_code}|%{content_type}' \
            "$SITE_BASE_URL$1" 2>/dev/null) || CURL_RC=$?
    STATUS="${out%%|*}"; STATUS="${STATUS:-000}"
    CTYPE="${out#*|}"
    ENCODING=$(grep -i '^content-encoding:' "$tmp/headers" 2>/dev/null | tr -d '\r' | awk '{print $2}' || true)
    sleep 0.4
  }
  expect() { # status label
    if [ "$STATUS" = "$1" ]; then ok "$2 ($STATUS)"; else bad "$2 ($STATUS, expected $1)"; failed=$((failed + 1)); fi
  }

  # No HTTP answer at all: say why, and don't keep knocking on a server that blocks us.
  unreachable() {
    local host="${SITE_BASE_URL#*://}"; host="${host%%/*}"
    case "$CURL_RC" in
      6)  bad "cannot resolve $host — DNS for the (sub)domain not set up yet?" ;;
      35|51|58|60)
          bad "TLS certificate is not valid for $host"
          printf '      activate Let%ss Encrypt for the subdomain in the hosting panel;\n' "'"
          printf '      meanwhile check over http:  bash scripts/deploy.sh --verify-only --url http://%s\n' "$host" ;;
      7|28)
          bad "cannot connect to $host (curl $CURL_RC)"
          printf '      the web server is down, or your IP is temporarily blocked by the host\n'
          printf '      (too many requests). The upload itself is done — re-check later:  npm run deploy:verify\n' ;;
      *)  bad "no HTTP answer from $host (curl exit $CURL_RC)" ;;
    esac
    rm -rf "$tmp"
    die "site not reachable — nothing could be verified"
  }

  fetch /
  [ "$STATUS" = 000 ] && unreachable
  expect 200 "game loads (/)"
  if [ "$STATUS" = 200 ]; then
    # a file test, not a pipe: grep -q exits early and pipefail would report that as failure
    if grep -q 'rel="manifest"' "$tmp/body"; then ok "index.html links the manifest"
    else bad "index.html has no manifest link — wrong file deployed?"; failed=$((failed + 1)); fi
    if [ "$ENCODING" = gzip ]; then ok "index.html served gzipped"
    else warn "index.html not gzipped (mod_deflate off?) — works, just a bigger download"; fi
  fi

  fetch /sw.js
  expect 200 "service worker (/sw.js)"
  if [ "$STATUS" = 200 ] && [ -f "$DIST/sw.js" ]; then
    local want have
    want=$(grep -o "faith-invaders-[0-9A-Za-z.-]*" "$DIST/sw.js" | head -n1 || true)
    have=$(grep -o "faith-invaders-[0-9A-Za-z.-]*" "$tmp/body" | head -n1 || true)
    if [ -n "$want" ] && [ "$want" = "$have" ]; then ok "service worker is this build ($want)"
    else bad "service worker cache '$have' ≠ local build '$want'"; failed=$((failed + 1)); fi
  fi

  fetch /manifest.webmanifest
  expect 200 "PWA manifest"
  if [ "$STATUS" = 200 ]; then
    if python3 -c 'import json,sys; d=json.load(open(sys.argv[1])); sys.exit(0 if d.get("name") and d.get("icons") else 1)' "$tmp/body" 2>/dev/null; then
      ok "manifest parses (${CTYPE:-no content-type})"
    else bad "manifest is not valid JSON"; failed=$((failed + 1)); fi
  fi

  fetch /icons/icon-512.png
  expect 200 "app icon"

  # the APK: headers only (HEAD), never the ~70 MB download
  if [ -s dist/apk.txt ]; then
    local head_status head_len want_len
    head_status=$(curl -sSI --max-time 20 --connect-timeout 12 -o "$tmp/apk-head" -w '%{http_code}' "$SITE_BASE_URL/$APK_REMOTE" 2>/dev/null || true)
    sleep 0.4
    head_len=$(grep -i '^content-length:' "$tmp/apk-head" 2>/dev/null | tr -d '\r' | awk '{print $2}' | tail -n1 || true)
    want_len=$(wc -c < "$REPO_ROOT/$(head -n1 dist/apk.txt)" | tr -d ' ')
    if [ "$head_status" = 200 ] && [ "$head_len" = "$want_len" ]; then ok "APK (/$APK_REMOTE) is this build ($want_len bytes)"
    elif [ "$head_status" = 200 ]; then bad "APK on the server has $head_len bytes, local $want_len — upload again with --apk"; failed=$((failed + 1))
    else bad "APK (/$APK_REMOTE) ($head_status)"; failed=$((failed + 1)); fi
    fetch /app-version.json
    expect 200 "app update check (/app-version.json)"
  fi

  # one page is enough: both privacy pages are uploaded together
  if [ -f "$DIST/privacy.html" ]; then
    fetch /privacy.html
    expect 200 "privacy notice (/privacy.html)"
  fi

  # the highscore API answers (its first call creates the database on the server)
  if [ -f "$DIST/api/scores.php" ]; then
    fetch "/api/scores.php?limit=1"
    expect 200 "highscore API (/api/scores.php)"
    if [ "$STATUS" = 200 ]; then
      if grep -q '"ok":true' "$tmp/body"; then ok "highscore API answers with a list"
      else bad "highscore API gave no list — PHP or SQLite (pdo_sqlite) missing?"; failed=$((failed + 1)); fi
    elif [ "$STATUS" = 503 ]; then
      warn "503: the API can't open its database — is api/data/ writable for PHP?"
    fi
  fi

  # Must NOT be reachable.
  local p
  local private=(/.htaccess /.env)
  [ -f "$DIST/api/scores.php" ] && private+=(/api/data/scores.sqlite)
  for p in "${private[@]}"; do
    fetch "$p"
    if [ "$STATUS" = 200 ]; then bad "$p is publicly readable!"; failed=$((failed + 1))
    elif [ "$STATUS" = 000 ]; then warn "$p could not be checked (no answer)"
    else ok "$p not served ($STATUS)"; fi
  done

  rm -rf "$tmp"
  [ "$failed" -eq 0 ] || die "$failed check(s) failed"
  info "All checks passed — $SITE_BASE_URL"
}

# --- main --------------------------------------------------------------------

require_tools sshpass sftp curl python3
load_credentials "$ENV_FILE"
[ -n "$URL_OVERRIDE" ] && SITE_BASE_URL="${URL_OVERRIDE%/}"

if [ "$VERIFY_ONLY" -eq 1 ]; then verify; exit 0; fi

[ "$DO_BUILD" -eq 1 ] && build

BATCH=$(mktemp); PLANNED=0
trap 'rm -f "$BATCH"' EXIT
plan
[ "$PLANNED" -gt 0 ] || die "nothing to upload"

if [ "$DRY_RUN" -eq 1 ]; then
  info "Dry run — $PLANNED file(s) would be uploaded to $SFTP_HOST:${REMOTE_ROOT:-/}"
  sed -e 's|'"$REPO_ROOT"'/||g' "$BATCH" | sed 's/^/  /'
  info "Dry run complete; nothing was uploaded"
  exit 0
fi

info "Uploading $PLANNED file(s) to $SFTP_HOST:${REMOTE_ROOT:-/}"
upload
ok "upload complete"
if [ -n "$APK_SUM" ]; then
  mkdir -p "$(dirname "$APK_MARK")"
  printf '%s\n' "$APK_SUM" > "$APK_MARK"
fi

if [ "$NO_VERIFY" -eq 1 ]; then info "Skipped the HTTP checks (--no-verify)"; exit 0; fi
verify
