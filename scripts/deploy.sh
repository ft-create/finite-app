#!/usr/bin/env bash
# ══════════════════════════════════════════════════════════════════════
#  FINITE — deploy from Cloud Shell.
#
#      cd ~/finite && bash scripts/deploy.sh
#
#  Pulls, tests, and only then deploys. The order is the point: this repo
#  has shipped a service worker that cached itself for an hour, a module
#  that was never loaded, and a profile rule that would have refused every
#  deletion. Each of those was caught by a test, and none of them looked
#  wrong on the way past.
#
#      bash scripts/deploy.sh onEmailEvent     # hosting, rules, then ONLY
#                                              # the named function(s)
#
#  The normal way in is scripts/release.sh (owner, 2026-12-01: local-only
#  releases), which runs the full gate first and then calls this script with
#  FINITE_TESTS_DONE=1 and FINITE_RELEASE_HEAD=<sha>: the tests here are
#  skipped, and the deploy refuses if HEAD has moved since that gate ran.
#
#  Functions are deployed BY NAME, never wholesale (owner rule): the list
#  below is every export of functions/index.js, and
#  functions/test/deploy-by-name.test.js fails if the two ever differ.
#  test/deploy-by-name.test.cjs fails if any file in the repo deploys
#  functions without naming each one.
#
#  It refuses rather than guesses:
#    · not the Finite repo, or .firebaserc retargeted     → stop
#    · uncommitted changes                                → stop
#    · any test failing                                   → stop
#    · RESEND_API_KEY missing                             → deploy the rest,
#                                                           say what was left
#
#  That last one is deliberate. A missing secret is an unfinished setup
#  step, not a broken build, and it must never hold back a privacy-rules
#  change.
# ══════════════════════════════════════════════════════════════════════
set -uo pipefail

PROJECT=""
# Every Cloud Function, by name. Keep in step with functions/index.js.
FUNCTIONS=(
  receiveDenWork
  sendWelcomeEmail
  onEmailEvent
  onAccessRequestedEmail
  onAccessApprovedEmail
  onFocusSessionWritten
  onIronCadePreferencesWritten
  pullIronCadeMinutesDaily
)
BOLD=$'\033[1m'; DIM=$'\033[2m'; RED=$'\033[31m'; GREEN=$'\033[32m'; YEL=$'\033[33m'; OFF=$'\033[0m'
say()  { printf '%s\n' "$*"; }
ok()   { printf '%s  ok  %s%s\n' "$GREEN" "$OFF" "$*"; }
warn() { printf '%s  !!  %s%s\n' "$YEL" "$OFF" "$*"; }
bad()  { printf '%s  xx  %s%s\n' "$RED" "$OFF" "$*"; }
hdr()  { printf '\n%s%s%s\n' "$BOLD" "$*" "$OFF"; }

# ── guard: right repo, right target ───────────────────────────────────
hdr "Target"
if [ ! -f firebase.json ] || [ ! -d public ]; then
  bad "Not the Finite repo. --project would not save you here: the CLI reads"
  say "     firebase.json from the CURRENT directory, so deploying from the"
  say "     wrong folder pushes another app's config into Finite."
  exit 1
fi
TARGET=$(node -p "JSON.parse(require('fs').readFileSync('.firebaserc','utf8')).projects.default")
if [ -z "$TARGET" ] || [ "$TARGET" = "your-firebase-project" ]; then
  bad "Set .firebaserc projects.default to your Firebase project before deploying."
  bad "The app runs on this machine with no project. See README.md."
  exit 1
fi
PROJECT="$TARGET"
ok "$PROJECT"

# ── pull ──────────────────────────────────────────────────────────────
hdr "Sync with GitHub"
if [ -n "$(git status --porcelain)" ]; then
  bad "Uncommitted changes here. Commit or stash them first —"
  git status --short | sed 's/^/       /'
  exit 1
fi
git pull --rebase --autostash || { bad "pull failed"; exit 1; }
ok "at $(git rev-parse --short HEAD) — $(git log -1 --format=%s | cut -c1-56)"
if [ -n "${FINITE_RELEASE_HEAD:-}" ] && [ "$(git rev-parse HEAD)" != "$FINITE_RELEASE_HEAD" ]; then
  bad "HEAD moved since the release gate ran (${FINITE_RELEASE_HEAD:0:7} → $(git rev-parse --short HEAD)). Run scripts/release.sh again."
  exit 1
fi

# ── test ──────────────────────────────────────────────────────────────
hdr "Tests"
FAILED=0
if [ "${FINITE_TESTS_DONE:-}" = "1" ]; then
  ok "every gate already passed in scripts/release.sh at this commit"
else
for t in hosting-headers welcome-email measure life-tables health-guardrails atlas-platform; do
  if node "test/$t.test.js" >/tmp/finite-$t.log 2>&1; then
    ok "$t  $(tail -2 /tmp/finite-$t.log | head -1 | tr -s ' ')"
  else
    bad "$t failed"; tail -12 "/tmp/finite-$t.log" | sed 's/^/       /'; FAILED=1
  fi
done

if [ -d node_modules/playwright ] || [ -d node_modules/playwright-core ]; then
  if node test/prerequisites.test.js >/tmp/finite-browser.log 2>&1; then
    ok "browser suite  $(grep -oE '[0-9]+ passed, [0-9]+ failed' /tmp/finite-browser.log | tail -1)"
  else
    bad "browser suite failed"; grep -E '^\s+FAIL' /tmp/finite-browser.log | head -10 | sed 's/^/       /'; FAILED=1
  fi
else
  warn "playwright not installed — browser suite skipped (npm ci to enable)"
fi

# The functions' own suite (the IronCade bridge, the cost ceiling and this
# script's by-name list). It needs functions/node_modules.
if npm --prefix functions ci --no-audit --no-fund >/tmp/finite-fn-install.log 2>&1 \
   && node --test functions/test/*.test.js >/tmp/finite-fn.log 2>&1; then
  ok "functions  $(grep -E '^# pass' /tmp/finite-fn.log | tr -s ' ')"
else
  bad "functions suite failed"; tail -20 /tmp/finite-fn.log /tmp/finite-fn-install.log 2>/dev/null | sed 's/^/       /'; FAILED=1
fi

if [ "$FAILED" -ne 0 ]; then
  hdr "Not deploying"
  echo "  Something on the site is broken. Nothing was pushed."
  exit 1
fi
fi

# ── deploy ────────────────────────────────────────────────────────────
hdr "Hosting and Firestore rules"
firebase deploy --only hosting,firestore:rules --project "$PROJECT" --non-interactive || {
  bad "hosting/rules deploy failed"; exit 1; }
ok "live"

hdr "Cloud Functions, by name"
# Arguments narrow the deploy to those functions; none means every name in
# FUNCTIONS. A name that is not in the list is refused, not guessed.
WANT=("$@")
[ ${#WANT[@]} -eq 0 ] && WANT=("${FUNCTIONS[@]}")
ONLY=""
for f in "${WANT[@]}"; do
  case " ${FUNCTIONS[*]} " in
    *" $f "*) ONLY="${ONLY:+$ONLY,}functions:$f" ;;
    *) bad "Unknown function '$f' — known: ${FUNCTIONS[*]}"; exit 1 ;;
  esac
done
if gcloud secrets describe RESEND_API_KEY --project "$PROJECT" >/dev/null 2>&1; then
  say "  --only $ONLY"
  firebase deploy --only "$ONLY" --project "$PROJECT" --non-interactive && ok "deployed" || {
    bad "functions deploy failed — hosting and rules are already live"; exit 1; }
else
  warn "RESEND_API_KEY is not set, so the function was skipped."
  echo "       Nothing is broken; the email just has no key to send with."
  echo ""
  echo "       firebase functions:secrets:set RESEND_API_KEY"
  echo "       bash scripts/deploy.sh"
fi

hdr "Done"
echo "  Deployed project: $PROJECT"
