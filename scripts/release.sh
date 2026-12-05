#!/usr/bin/env bash
# ══════════════════════════════════════════════════════════════════════
#  FINITE — release from this Mac or from the free Cloud Shell.
#
#      cd ~/finite && bash scripts/release.sh                 # everything
#      bash scripts/release.sh onEmailEvent                   # hosting, rules,
#                                                             # then ONLY that function
#      bash scripts/release.sh --dry-run                      # every gate, no deploy
#      bash scripts/release.sh --no-rules                     # skip the rules emulator
#                                                             # (needs Java); say why
#
#  Tests and deploys run locally. GitHub Actions do not run on push;
#  .github/workflows/
#  deploy.yml stays as a manual backup that costs nothing unless someone
#  starts it. This script is the gate that workflow used to run, in the
#  same order, followed by the repo's existing deploy path, scripts/
#  deploy.sh (hosting, Firestore rules, then every Cloud Function BY NAME,
#  never wholesale).
#
#  It refuses rather than guesses:
#    · not the Finite repo, or .firebaserc retargeted     → stop
#    · uncommitted changes, or not on main                → stop
#    · any test failing                                   → stop
#    · a critical or high npm advisory (moderate and low
#      only warn; owner 2026-12-02)                       → stop
#    · HEAD moved between the tests and the deploy        → stop
#
#  The last successful release is tagged `finite-release` (and the tag is
#  pushed), so the service-worker VERSION check compares against what is
#  actually live, not against whatever the previous commit happened to be.
# ══════════════════════════════════════════════════════════════════════
set -uo pipefail

PROJECT=""
BOLD=$'\033[1m'; DIM=$'\033[2m'; RED=$'\033[31m'; GREEN=$'\033[32m'; YEL=$'\033[33m'; OFF=$'\033[0m'
say()  { printf '%s\n' "$*"; }
ok()   { printf '%s  ok  %s%s\n' "$GREEN" "$OFF" "$*"; }
warn() { printf '%s  !!  %s%s\n' "$YEL" "$OFF" "$*"; }
bad()  { printf '%s  xx  %s%s\n' "$RED" "$OFF" "$*"; }
hdr()  { printf '\n%s%s%s\n' "$BOLD" "$*" "$OFF"; }
stop() { bad "$*"; hdr "Not releasing"; say "  Nothing was deployed."; exit 1; }

DRY=0; RULES=1; FUNCS=()
for a in "$@"; do
  case "$a" in
    --dry-run)  DRY=1 ;;
    --no-rules) RULES=0 ;;
    --help|-h)  sed -n '2,30p' "$0" | sed 's/^# \{0,2\}//'; exit 0 ;;
    -*)         stop "Unknown option '$a' (see --help)" ;;
    *)          FUNCS+=("$a") ;;
  esac
done
LOG=/tmp/finite-release.log; : >"$LOG"
unset FINITE_AUDIT_TEST_FIXTURE   # test-only override of the advisory gate; never in a real release
run() {   # run <label> <command...>: stream to the log, show the tail on failure
  local label="$1"; shift
  if "$@" >>"$LOG" 2>&1; then ok "$label"; else
    bad "$label failed"; tail -25 "$LOG" | sed 's/^/       /'; say "  ${DIM}full log: $LOG${OFF}"; return 1; fi
}

# ── 1. right repo, right target ───────────────────────────────────────
hdr "Target"
cd "$(dirname "$0")/.." || exit 1
[ -f firebase.json ] && [ -d public ] || stop "Not the Finite repo (run from the repo: bash scripts/release.sh)"
TARGET=$(node -p "JSON.parse(require('fs').readFileSync('.firebaserc','utf8')).projects.default")
[ -n "$TARGET" ] && [ "$TARGET" != "your-firebase-project" ] || stop "Set .firebaserc projects.default to your Firebase project. The app runs locally with no project."
PROJECT="$TARGET"
ok "$PROJECT"
[ "$DRY" -eq 1 ] && warn "dry run: every gate runs, nothing deploys"

# ── 2. ship exactly what GitHub has ───────────────────────────────────
hdr "Sync with GitHub"
[ -z "$(git status --porcelain)" ] || { git status --short | sed 's/^/       /'; stop "Uncommitted changes. Commit (through GitHub) or stash them first"; }
BRANCH=$(git rev-parse --abbrev-ref HEAD)
[ "$BRANCH" = "main" ] || stop "On '$BRANCH', not main. Releases ship main"
git fetch -q origin main --tags || stop "fetch failed"
git pull -q --rebase origin main || stop "pull failed"
HEAD_SHA=$(git rev-parse HEAD)
ok "main at $(git rev-parse --short HEAD) — $(git log -1 --format=%s | cut -c1-56)"

# ── 3. the gate, in the order the workflow ran it ─────────────────────
hdr "Gate"
FAILED=0
if BASE=$(git rev-parse -q --verify refs/tags/finite-release^{commit} 2>/dev/null); then
  say "  ${DIM}service worker compared against the last release $(git rev-parse --short "$BASE")${OFF}"
else
  BASE=HEAD~1; warn "no finite-release tag yet — comparing the service worker against HEAD~1"
fi
run "service worker VERSION moves with the shell" node test/sw-version-moves.mjs "$BASE" || FAILED=1

say "  ${DIM}node $(node -v)${OFF}"
run "functions deps (npm ci)"  npm --prefix functions ci --no-audit --no-fund || FAILED=1
run "functions tests"          npm run -s test:functions || FAILED=1
run "test deps (npm ci)"       npm ci --no-audit --no-fund || FAILED=1
# >>> advisory gate (test/advisory-gate.test.cjs runs this block against fixtures)
# Owner, 2026-12-02 (the owner): a critical or high advisory in either tree
# (root and functions/) blocks the release; moderate, low and info ones
# let it through with a printed warning per advisory and a summary line.
# If npm audit cannot run at all (offline, registry down) the release
# stops too: an audit that did not happen is not a pass.
# scripts/check-advisories.cjs decides; `npm run test:audit` runs it.
AUDIT_OUT=$(npm run -s test:audit 2>&1); AUDIT_RC=$?
printf '%s\n' "$AUDIT_OUT" >>"$LOG"
if [ "$AUDIT_RC" -eq 0 ]; then
  ok "dependency advisories (npm audit, both trees): nothing critical or high"
  while IFS= read -r line; do
    case "$line" in warning:*) warn "$line" ;; summary:*) say "       ${DIM}${line}${OFF}" ;; esac
  done <<<"$AUDIT_OUT"
else
  bad "dependency advisories (npm audit, both trees) failed"
  printf '%s\n' "$AUDIT_OUT" | sed 's/^/       /'
  FAILED=1
fi
# <<< advisory gate
run "chromium for the browser suite" npx playwright install chromium || FAILED=1
run "approval lifecycle and interface" node --test test/access-*.test.cjs || FAILED=1
run "unit, browser, contrast and page-weight suites (npm test)" npm test || FAILED=1
if [ "$RULES" -eq 1 ]; then
  if command -v java >/dev/null 2>&1; then
    run "Firestore rules (emulator)" npx --yes firebase-tools@13 emulators:exec --only firestore --project finite-rules-test "node test/rules.test.js && node --test security/access-approval.test.mjs" || FAILED=1
  else
    stop "Java is not installed, and the Firestore rules suite needs it. Install Java (brew install openjdk) or run with --no-rules and say why on the card"
  fi
else
  warn "rules emulator skipped (--no-rules) — the rules ship untested this time"
fi
[ "$FAILED" -eq 0 ] || stop "A gate failed. Fix it, merge through GitHub, release again"
[ "$(git rev-parse HEAD)" = "$HEAD_SHA" ] || stop "HEAD moved while the tests ran"

# ── 4. deploy, through the existing path ──────────────────────────────
hdr "Deploy"
if [ "$DRY" -eq 1 ]; then
  say "  would run:  FINITE_TESTS_DONE=1 FINITE_RELEASE_HEAD=$HEAD_SHA bash scripts/deploy.sh ${FUNCS[*]:-}"
  say "  would tag:  git tag -f finite-release $HEAD_SHA && git push -f origin finite-release"
  hdr "Dry run done"; exit 0
fi
FINITE_TESTS_DONE=1 FINITE_RELEASE_HEAD="$HEAD_SHA" bash scripts/deploy.sh "${FUNCS[@]}" || exit 1

# ── 5. remember what is live ──────────────────────────────────────────
hdr "Record"
git tag -f finite-release "$HEAD_SHA" >/dev/null && ok "tagged finite-release at $(git rev-parse --short "$HEAD_SHA")"
git push -q -f origin finite-release 2>>"$LOG" && ok "tag pushed" || warn "could not push the tag (see $LOG); the next release compares against HEAD~1"
say ""
say "  Now open the site you configured, on a computer and on a phone."
