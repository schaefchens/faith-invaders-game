#!/bin/sh
# Frees disk space: removes what builds, dev runs and installs left behind – all of it made again by
# them. Nothing outside the project is touched.
#
#   sh scripts/clean.sh              the web build (dist/web), the dev build and Expo's caches
#   sh scripts/clean.sh --all        also every node_modules (here, in example/ and app/) and app/'s Gradle cache
#   sh scripts/clean.sh -n [...]     lists what would go, with sizes, and removes nothing
#   sh scripts/clean.sh --force ...  runs even while processes are running out of the project
#
# Kept always: .env (deploy credentials), .deploy/ (the server's host key), the shipped builds
# dist/faith-invaders.html and native/gameHtml.ts, and src/pwa/icons.
#
# In a git repository only paths git ignores are removed. Outside one (this project is not under
# git yet), only the fixed list of generated paths below is.
#
# After a cleanup: `npm install` (and in example/ and app/, with --all), then `npm run build`.
set -eu
cd "$(dirname "$0")/.."
root=$(pwd)

dry=0 all=0 force=0
for arg in "$@"; do
  case $arg in
    -n | --dry-run) dry=1 ;;
    --all) all=1 ;;
    --force) force=1 ;;
    -h | --help) awk 'NR > 1 && /^#/ { sub(/^# ?/, ""); print; next } NR > 1 { exit }' "$0"; exit 0 ;;
    *) echo "usage: sh scripts/clean.sh [-n] [--all] [--force]" >&2; exit 1 ;;
  esac
done

# Builds: the PWA and the dev server's build, and what Expo makes for the example and store apps.
# (app/build/ holds the finished APK/AAB/archives and app/credentials/ the signing key: never touched.)
builds='dist/web dist/faith-invaders.dev.html example/dist example/.expo example/ios example/android app/.expo app/ios app/android .expo'
leftovers='coverage test-results playwright-report'
deps='node_modules example/node_modules app/node_modules app/.gradle-home'

# Refuse while something runs out of the project: a dev server, a build, a deploy.
if [ $force = 0 ] && [ $dry = 0 ]; then
  busy=$(ps -axo pid=,command= | grep -F "$root/" | grep -v -e 'grep -F' -e '/clean.sh' || true)
  if [ -n "$busy" ]; then
    echo "Processes are running out of this project (the dev server, a build, a deploy?):" >&2
    echo "$busy" | cut -c1-160 | head -10 >&2
    echo "Stop them first, or run with --force." >&2
    exit 2
  fi
fi

in_git=0
git rev-parse --is-inside-work-tree > /dev/null 2>&1 && in_git=1

total=0
remove() { # path, shown as
  kb=$(du -sk "$1" 2> /dev/null | cut -f1)
  total=$((total + ${kb:-0}))
  printf '%9.1f MB  %s\n' "$(echo "${kb:-0} / 1024" | bc -l)" "$2"
  [ $dry = 1 ] && return
  chmod -R u+w "$1" 2> /dev/null || true
  rm -rf "$1"
}

# In git: never what git keeps, nor what it would – only what it ignores, and nothing git tracks inside it.
remove_generated() { # path
  [ -e "$1" ] || return 0
  if [ $in_git = 1 ]; then
    if ! git check-ignore -q "$1" 2> /dev/null || [ -n "$(git ls-files -- "$1" | head -1)" ]; then
      echo "kept, not ignored by git: $1" >&2
      return 0
    fi
  fi
  remove "$1" "$1"
}

patterns="$builds $leftovers"
[ $all = 1 ] && patterns="$patterns $deps"
for pattern in $patterns; do
  for path in $pattern; do remove_generated "$path"; done
done

# Compiler caches anywhere (TypeScript's build info).
newline='
'
found=$(find . \( -name .git -o -name node_modules \) -prune -o -name '*.tsbuildinfo' -print)
IFS=$newline
for path in $found; do remove_generated "${path#./}"; done
unset IFS

verb=$([ $dry = 1 ] && echo "would free" || echo "freed")
printf '%s %.1f GB\n' "$verb" "$(echo "$total / 1048576" | bc -l)"
