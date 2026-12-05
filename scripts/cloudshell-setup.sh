#!/usr/bin/env bash
# ══════════════════════════════════════════════════════════════════════
#  FINITE — one-time Cloud Shell setup.
#
#  Run this once per Cloud Shell machine. It is safe to run again; every
#  step checks before it acts and says what it found.
#
#      cd ~/finite && bash scripts/cloudshell-setup.sh
#
#  What it is really for: the two failures that have already happened.
#
#    1. `firebase deploy --project your-firebase-project` was run from another
#       app's directory. --project sets the TARGET, not the SOURCE — the
#       CLI still reads firebase.json from the current directory. That
#       command meant "take this other app's config and push it into
#       Finite", and only a permissions error stopped it.
#
#    2. gcloud was authenticated as the right person and the Firebase CLI
#       was not, which produces a 403 that reads like a missing role and
#       is not one.
#
#  So this script pins the project to an alias (no --project flags ever
#  again) and checks that BOTH tools agree on who you are.
# ══════════════════════════════════════════════════════════════════════
set -uo pipefail

BOLD=$'\033[1m'; DIM=$'\033[2m'; RED=$'\033[31m'; GREEN=$'\033[32m'; YEL=$'\033[33m'; OFF=$'\033[0m'

say()  { printf '%s\n' "$*"; }
ok()   { printf '%s  ok  %s%s\n' "$GREEN" "$OFF" "$*"; }
warn() { printf '%s  !!  %s%s\n' "$YEL" "$OFF" "$*"; }
bad()  { printf '%s  xx  %s%s\n' "$RED" "$OFF" "$*"; }
hdr()  { printf '\n%s%s%s\n' "$BOLD" "$*" "$OFF"; }

# ── 0. am I in the right repo? ────────────────────────────────────────
hdr "Where am I"
if [ ! -f firebase.json ] || [ ! -d public ]; then
  bad "This is not the Finite repo. cd into it first:"
  say "      cd ~/finite && bash scripts/cloudshell-setup.sh"
  exit 1
fi
PROJECT=$(node -p "JSON.parse(require('fs').readFileSync('.firebaserc','utf8')).projects.default" 2>/dev/null || echo "")
if [ -z "$PROJECT" ] || [ "$PROJECT" = "your-firebase-project" ]; then
  bad "Set .firebaserc projects.default to your Firebase project first."
  exit 1
fi
ok "Finite repo, targeting $PROJECT"

# ── 1. do gcloud and firebase agree on who I am? ──────────────────────
hdr "Identity"
GACCT=$(gcloud config get-value account 2>/dev/null | tail -1)
if [ -z "$GACCT" ] || [ "$GACCT" = "(unset)" ]; then
  bad "gcloud is not authenticated. Run:  gcloud auth login"
  exit 1
fi
ok "gcloud: $GACCT"

FACCT=$(firebase login:list 2>/dev/null | grep -oE '[[:alnum:]._%+-]+@[[:alnum:].-]+\.[[:alpha:]]{2,}' | head -1)
if [ -z "$FACCT" ]; then
  bad "The Firebase CLI is not logged in. This is the 403 you have already seen:"
  say "      it is a SEPARATE credential store from gcloud, so gcloud working"
  say "      tells you nothing about whether firebase will."
  say ""
  say "      firebase login --no-localhost"
  exit 1
fi
if [ "$FACCT" != "$GACCT" ]; then
  bad "gcloud is $GACCT but firebase is $FACCT."
  say "      Two different identities is exactly what produces a 403 that"
  say "      looks like a missing role. Fix with:"
  say ""
  say "      firebase logout && firebase login --no-localhost"
  exit 1
fi
ok "firebase: $FACCT  (same identity)"

# ── 2. can that identity actually see the project? ────────────────────
hdr "Access"
if gcloud projects describe "$PROJECT" >/dev/null 2>&1; then
  ok "can read project $PROJECT"
else
  bad "$GACCT cannot read $PROJECT. Wrong account, or no role on it."
  say "      gcloud projects get-iam-policy $PROJECT \\"
  say "        --flatten='bindings[].members' \\"
  say "        --filter='bindings.members:$GACCT' \\"
  say "        --format='value(bindings.role)'"
  exit 1
fi

# ── 3. pin the alias so --project is never needed again ───────────────
hdr "Project alias"
if firebase use "$PROJECT" >/dev/null 2>&1; then
  ok "firebase use $PROJECT — bare 'firebase deploy' now targets Finite"
else
  warn "could not set the alias; deploys will need --project $PROJECT"
fi

# ── 4. the APIs a functions deploy needs ──────────────────────────────
hdr "APIs"
NEEDED="secretmanager.googleapis.com cloudfunctions.googleapis.com cloudbuild.googleapis.com artifactregistry.googleapis.com eventarc.googleapis.com run.googleapis.com pubsub.googleapis.com"
ENABLED=$(gcloud services list --enabled --project "$PROJECT" --format='value(config.name)' 2>/dev/null)
MISSING=""
for api in $NEEDED; do
  case "$ENABLED" in *"$api"*) ok "$api" ;; *) MISSING="$MISSING $api" ;; esac
done
if [ -n "$MISSING" ]; then
  warn "enabling:$MISSING"
  # shellcheck disable=SC2086
  if gcloud services enable $MISSING --project "$PROJECT"; then
    ok "enabled"
  else
    bad "could not enable them. That is a role problem, not a CLI problem —"
    say "      $GACCT needs roles/serviceusage.serviceUsageAdmin (Editor or"
    say "      Owner includes it) on $PROJECT."
    exit 1
  fi
fi

# ── 5. the one secret ─────────────────────────────────────────────────
hdr "RESEND_API_KEY"
if gcloud secrets describe RESEND_API_KEY --project "$PROJECT" >/dev/null 2>&1; then
  ok "already set — the welcome email can deploy"
else
  warn "not set. The welcome email cannot send without it."
  say ""
  say "      firebase functions:secrets:set RESEND_API_KEY"
  say ""
  say "      ${DIM}It prompts for the value and stores it in Secret Manager."
  say "      It is never written to this repo.${OFF}"
fi

# ── 6. deps for the test suite ────────────────────────────────────────
hdr "Test dependencies"
if [ -d node_modules ]; then
  ok "node_modules present"
else
  warn "installing (npm ci)…"
  npm ci --no-audit --no-fund >/dev/null 2>&1 && ok "installed" || warn "npm ci failed — the browser suite will be skipped on deploy"
fi

hdr "Ready"
say "  Deploy with:   ${BOLD}bash scripts/deploy.sh${OFF}"
say "  ${DIM}It pulls, runs the tests, and refuses to deploy if they fail.${OFF}"
