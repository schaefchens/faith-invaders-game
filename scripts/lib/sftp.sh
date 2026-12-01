#!/usr/bin/env bash
# Shared SFTP plumbing for scripts/deploy.sh (same approach as ../bible-quiz-game).
#
# The target may be an SFTP-only account (no shell): every remote operation has
# to be expressible as an sftp batch command — no tar, no rsync, no atomic mv.

# --- credentials -------------------------------------------------------------

# Parsed rather than sourced on purpose: passwords legitimately contain shell
# metacharacters, so `. .env` could be a syntax error (or worse, run code).
load_credentials() {
  local env_file="$1"
  [ -f "$env_file" ] || die "missing $env_file (see .env.example)"

  SITE_BASE_URL=$(read_env_value "$env_file" SITE_BASE_URL)
  SFTP_HOST=$(read_env_value "$env_file" SFTP_HOST)
  SFTP_PORT=$(read_env_value "$env_file" SFTP_PORT)
  SFTP_USER=$(read_env_value "$env_file" SFTP_USER)
  SFTP_PASSWORD=$(read_env_value "$env_file" SFTP_PASSWORD)
  SFTP_REMOTE_ROOT=$(read_env_value "$env_file" SFTP_REMOTE_ROOT)

  [ -n "$SITE_BASE_URL" ] || die "SITE_BASE_URL not set in $env_file"
  [ -n "$SFTP_HOST" ]     || die "SFTP_HOST not set in $env_file"
  [ -n "$SFTP_USER" ]     || die "SFTP_USER not set in $env_file"
  [ -n "$SFTP_PASSWORD" ] || die "SFTP_PASSWORD not set in $env_file"
  SFTP_PORT="${SFTP_PORT:-22}"
  SITE_BASE_URL="${SITE_BASE_URL%/}"
  # remote paths are "$REMOTE_ROOT/<file>"; "/" (or empty) means the account's root
  REMOTE_ROOT="${SFTP_REMOTE_ROOT%/}"
}

read_env_value() {
  local file="$1" key="$2" value
  value=$(sed -n "s/^[[:space:]]*${key}[[:space:]]*=//p" "$file" | head -n1)
  # strip a trailing CR (file edited on Windows) and optional quotes
  value="${value%$'\r'}"
  value="${value#\"}"; value="${value%\"}"
  value="${value#\'}"; value="${value%\'}"
  printf '%s' "$value"
}

# --- running batches ---------------------------------------------------------

# Two non-obvious requirements:
#   * The batch must be a FILE, not `-b -`: sftp reading commands from stdin
#     competes with sshpass for the same stream and auth silently fails.
#   * `-o BatchMode=no` is mandatory: `sftp -b` implies BatchMode=yes, which
#     disables password auth, and ssh then reports "Permission denied".
#
# The password goes through the environment (sshpass -e), so it never shows up
# in the process list. The host key is remembered in a project-local file
# (.deploy/known_hosts, gitignored) instead of ~/.ssh/known_hosts.
run_sftp() {
  local batch="$1"
  mkdir -p "$REPO_ROOT/.deploy"
  SSHPASS="$SFTP_PASSWORD" sshpass -e sftp \
      -P "$SFTP_PORT" \
      -o UserKnownHostsFile="$REPO_ROOT/.deploy/known_hosts" \
      -o StrictHostKeyChecking=accept-new \
      -o PubkeyAuthentication=no \
      -o PreferredAuthentications=password \
      -o BatchMode=no \
      -o ConnectTimeout=20 \
      -b "$batch" "$SFTP_USER@$SFTP_HOST"
}

require_tools() {
  local missing=()
  for t in "$@"; do command -v "$t" >/dev/null 2>&1 || missing+=("$t"); done
  if [ ${#missing[@]} -gt 0 ]; then
    die "missing required tool(s): ${missing[*]}
  install with: brew install ${missing[*]}"
  fi
}
