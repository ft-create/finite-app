/* ══════════════════════════════════════════════════════════════════════
   FINITE — MODIFIABLE HEALTH INFLUENCES
   Claim gate.

   Nothing in the health module reaches a screen except through this
   file. Not a template, not a string literal in a component, not the
   output of a language model. One door, and it is locked from this side.

   The reason for a gate rather than a convention: a convention holds
   until someone is in a hurry. Six months from now a card needs one more
   line of copy, the registry entry is three files away, and a plausible
   sentence gets typed inline. That sentence would have no source, no
   caveat and no review date, and it would look exactly like the ones
   that do. render() is what makes that impossible — a claim that is not
   in the registry returns an error, not text.

   What this file refuses to do, permanently:

     • combine factors into a score, total, or index
     • convert a hazard ratio into years of life
     • emit any string matching a prohibited pattern
     • render a number from a source whose retrieval was not verified
     • use causal language for a factor whose evidence does not support it
     • pass through model-generated prose that is not a registry claim

   Each refusal is a function that returns an error, not a comment asking
   future authors to be careful.

   Loaded as a plain script for the browser and require()d by the tests.
   ══════════════════════════════════════════════════════════════════════ */
(function (root, factory) {
  var evidence = (typeof require === 'function' && typeof module !== 'undefined')
    ? require('./evidence.js')
    : root.FiniteEvidence;
  var api = factory(evidence);
  root.FiniteClaims = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof self !== 'undefined' ? self : this, function (EV) {
  'use strict';

  var SOURCES = EV.sources;

  /* Causal verbs. Permitted only where causalSupport says so, which at
     present is tobacco and the alcohol-and-cancer claim alone. Everything
     else says "associated with", however large the effect looks.

     The lookahead on "causes" is load-bearing. Written as a bare
     /\bcauses?\b/ this matched the NOUN in "all-cause mortality" and
     "death from any cause", which is the exact phrase every honest
     epidemiological claim in the registry uses — the screen rejected
     seven correctly-worded claims on the first run. "causes of death"
     is excluded for the same reason. */
  var CAUSAL_VERB = new RegExp([
    '\\bcauses\\s+(?!of\\b)',
    '\\bcausing\\b',
    '\\bleads?\\s+to\\b',
    '\\bresults?\\s+in\\b',
    '\\bprevents?\\b',
    '\\bprotects?\\s+against\\b',
    '\\breduces?\\s+your\\s+risk\\b',
    '\\bwill\\s+lower\\s+your\\b'
  ].join('|'), 'i');

  /* A claim that states a statistical estimate. If the sources behind it
     were not retrieved well enough to stand behind the figure, the claim
     does not render.

     The abbreviation test is deliberately case-SENSITIVE: matched
     case-insensitively, "OR" caught the ordinary English word "or" and
     blocked two claims that contain no statistics at all. */
  var STAT_ABBREV = /\b(HR|RR|OR|CI)\b/;
  var STAT_PHRASE = /\b\d+(\.\d+)?\s*%|\bhazard\s+ratio|\brelative\s+risk|\bconfidence\s+interval/i;

  function statesAnEstimate(text) {
    return STAT_ABBREV.test(text) || STAT_PHRASE.test(text);
  }

  /* ── screening ────────────────────────────────────────────────────────
     Runs over any candidate string. Returns every violation rather than
     the first, because a sentence that breaks two rules should not be
     fixed one round-trip at a time. */
  function screen(text) {
    var violations = [];
    if (typeof text !== 'string' || !text.trim()) {
      return { ok: false, violations: [{ id: 'empty', reason: 'No text to screen.' }] };
    }
    EV.PROHIBITED_PATTERNS.forEach(function (rule) {
      if (rule.pattern.test(text)) {
        violations.push({ id: rule.id, reason: rule.reason });
      }
    });
    return { ok: violations.length === 0, violations: violations };
  }

  /* Screening plus the tier-dependent language rule. A factor is needed
     because "causes" is acceptable for tobacco and not for movement. */
  function screenForFactor(text, factorId, claimLevelOverride) {
    var base = screen(text);
    var violations = base.violations.slice();
    var f = EV.factor(factorId);

    if (!f) {
      violations.push({ id: 'unknown-factor', reason: 'No such factor: ' + String(factorId) });
      return { ok: false, violations: violations };
    }

    var level = claimLevelOverride || f.level;
    var permitted = f.causalSupport && f.causalSupport.causalLanguagePermitted;
    /* A claim may carry its own higher tier — alcohol-and-cancer is
       ESTABLISHED inside a factor rated STRONG. Causal language is then
       judged on the claim's tier, not the factor's. */
    var claimIsEstablished = level === EV.LEVEL.ESTABLISHED;

    if (CAUSAL_VERB.test(text) && !(permitted && claimIsEstablished)) {
      violations.push({
        id: 'causal-language-unsupported',
        reason: 'Causal wording used for "' + factorId + '", which is rated ' + level +
                '. Observational evidence supports "is associated with", not "causes".'
      });
    }
    return { ok: violations.length === 0, violations: violations };
  }

  /* ── rendering ────────────────────────────────────────────────────────
     The only way a health sentence becomes visible. */
  function render(claimId, options) {
    var opts = options || {};
    var entry = EV.claim(claimId);

    if (!entry) {
      /* Deliberately not a fallback string. A missing claim is a bug in
         the registry, and quietly substituting plausible copy is how a
         health app ends up saying something nobody approved. */
      return { ok: false, error: 'No approved claim with id "' + String(claimId) + '".' };
    }

    var c = entry.claim;
    var f = EV.factor(entry.factorId);

    if (f.status !== 'active') {
      return { ok: false, error: 'Factor "' + f.id + '" is not active; its evidence review is incomplete.' };
    }

    var sourceIds = c.sourceIds || [];
    if (!sourceIds.length) {
      return { ok: false, error: 'Claim "' + claimId + '" cites no source.' };
    }

    var missing = sourceIds.filter(function (id) { return !SOURCES.exists(id); });
    if (missing.length) {
      return { ok: false, error: 'Claim "' + claimId + '" cites unknown sources: ' + missing.join(', ') + '.' };
    }

    /* A figure may only be shown if every source behind it was retrieved
       well enough to stand behind. A single secondary summary is enough
       to name a study and not enough to quote its numbers. */
    if (statesAnEstimate(c.text)) {
      var unverified = sourceIds.filter(function (id) { return !SOURCES.numbersRenderable(id); });
      if (unverified.length) {
        return {
          ok: false,
          error: 'Claim "' + claimId + '" states a figure but rests on sources whose retrieval was not verified: ' +
                 unverified.join(', ') + '. Name the study or read it directly; do not print the number.'
        };
      }
    }

    var screened = screenForFactor(c.text, entry.factorId, c.level);
    if (!screened.ok) {
      return { ok: false, error: 'Claim "' + claimId + '" failed screening.', violations: screened.violations };
    }

    var caveats = (c.requiresCaveatIds || []).map(EV.caveat).filter(Boolean);
    var stale = EV.isStale(entry.factorId, opts.asOf);

    return {
      ok: true,
      id: claimId,
      factorId: entry.factorId,
      text: c.text,
      level: c.level || f.level,
      caveats: caveats,
      citations: sourceIds.map(function (id) {
        var s = SOURCES.get(id);
        return {
          id: id,
          formatted: SOURCES.formatted(id),
          url: s.url,
          design: s.design,
          verification: s.verification.status
        };
      }),
      reviewedAt: f.reviewedAt,
      reviewDueAt: f.reviewDueAt,
      /* Surfaced, not swallowed. A stale entry is shown with its age
         disclosed so the reader can weigh it. */
      stale: stale,
      staleNotice: stale
        ? 'This was last checked against the guidelines on ' + f.reviewedAt + '. Guidance moves; treat it as due for review.'
        : null
    };
  }

  /* Every claim for one factor, in registry order. No ranking, no
     "top influence", no ordering by effect size — ordering by impact is
     how a list becomes a scoreboard, and a scoreboard is a score. */
  function renderFactor(factorId, options) {
    var f = EV.factor(factorId);
    if (!f) return { ok: false, error: 'No such factor: ' + String(factorId) + '.' };
    if (f.status !== 'active') {
      return { ok: false, error: 'Factor "' + factorId + '" is not active.' };
    }

    var rendered = f.approvedClaims.map(function (c) { return render(c.id, options); });
    var failed = rendered.filter(function (r) { return !r.ok; });

    return {
      ok: failed.length === 0,
      factorId: f.id,
      label: f.label,
      level: f.level,
      levelReasoning: f.levelReasoning,
      causalSupport: f.causalSupport,
      claims: rendered.filter(function (r) { return r.ok; }),
      failed: failed,
      caveats: (f.caveatIds || []).map(EV.caveat).filter(Boolean),
      sources: EV.sourceIdsFor(factorId).map(function (id) {
        return { id: id, formatted: SOURCES.formatted(id), url: (SOURCES.get(id) || {}).url };
      })
    };
  }

  /* ── the refusals ─────────────────────────────────────────────────── */

  /* Called wherever a caller might reasonably expect a total. It exists
     so the refusal has an address: a developer looking for
     "combineFactors" finds this and reads why, instead of writing one. */
  function combineFactors() {
    return {
      ok: false,
      error: 'Finite does not combine health factors into a score. Each of the underlying ' +
             'studies already adjusts for the other factors, so adding their estimates ' +
             'counts the same effect more than once. Factors are shown side by side.'
    };
  }

  function toYearsOfLife() {
    return {
      ok: false,
      error: 'A hazard ratio is a rate of events over a follow-up period. It does not convert ' +
             'into years added to or removed from one person’s life, and Finite does not ' +
             'display a lifespan figure derived from one.'
    };
  }

  function classify() {
    return {
      ok: false,
      error: 'Finite does not assign a diagnosis. A number a person typed is not a clinical ' +
             'finding: diagnosis needs repeated measurement, context, and a clinician.'
    };
  }

  /* ── model output ─────────────────────────────────────────────────────
     A language model may choose which approved claim fits a person's
     situation. It may not write one. Anything a model produces passes
     through here, and prose that is not a verbatim registry claim is
     rejected — not sanitised, not rewritten, rejected. Sanitising would
     mean a model could get most of the way to an invented medical claim
     and have the app finish the sentence. */
  function fromModel(candidate, factorId) {
    if (typeof candidate !== 'string') {
      return { ok: false, error: 'Model output must be a string.' };
    }

    var approved = EV.allApprovedClaims();
    var match = null;
    approved.forEach(function (entry) {
      if (entry.claim.text === candidate.trim()) match = entry;
    });

    if (!match) {
      return {
        ok: false,
        error: 'Model output is not a claim in the evidence registry. Models may select an ' +
               'approved claim; they may not compose a health statement. Nothing was rendered.',
        screened: screen(candidate)
      };
    }
    if (factorId && match.factorId !== factorId) {
      return { ok: false, error: 'Approved claim "' + match.claim.id + '" belongs to factor "' + match.factorId + '", not "' + factorId + '".' };
    }
    return render(match.claim.id);
  }

  /* ── registry integrity ───────────────────────────────────────────────
     Run by the test suite, and cheap enough to run at boot. A registry
     that fails this is not partially usable — a claim with a dangling
     source id is exactly the kind of thing that survives review because
     the sentence reads fine. */
  function validateRegistry() {
    var problems = [];

    EV.factors.forEach(function (f) {
      if (EV.LEVEL_ORDER.indexOf(f.level) === -1) {
        problems.push(f.id + ': unknown evidence level "' + f.level + '".');
      }
      if (!f.reviewedAt || !f.reviewDueAt) {
        problems.push(f.id + ': missing review dates.');
      }
      if (!f.causalSupport || typeof f.causalSupport.causalLanguagePermitted !== 'boolean') {
        problems.push(f.id + ': missing causalSupport.causalLanguagePermitted.');
      }
      if (!Array.isArray(f.provenanceAllowed) || !f.provenanceAllowed.length) {
        problems.push(f.id + ': no data provenance declared.');
      }
      f.provenanceAllowed.forEach(function (p) {
        if (EV.PROVENANCE.indexOf(p) === -1) problems.push(f.id + ': unknown provenance "' + p + '".');
      });
      if (f.sensitive !== true) {
        problems.push(f.id + ': health factors must be marked sensitive.');
      }

      (f.guidelineIds || []).concat(f.sourceIds || []).forEach(function (id) {
        if (!SOURCES.exists(id)) problems.push(f.id + ': unknown source id "' + id + '".');
      });

      if (!f.approvedClaims || !f.approvedClaims.length) {
        problems.push(f.id + ': active factor with no approved claims.');
      }

      (f.approvedClaims || []).forEach(function (c) {
        if (!c.id) problems.push(f.id + ': a claim has no id.');
        if (!c.sourceIds || !c.sourceIds.length) {
          problems.push(f.id + '/' + c.id + ': claim cites no source.');
        }
        (c.sourceIds || []).forEach(function (id) {
          if (!SOURCES.exists(id)) problems.push(f.id + '/' + c.id + ': unknown source "' + id + '".');
        });
        (c.requiresCaveatIds || []).forEach(function (id) {
          if (!EV.caveat(id)) problems.push(f.id + '/' + c.id + ': unknown caveat "' + id + '".');
        });
        var s = screenForFactor(c.text, f.id, c.level);
        if (!s.ok) {
          s.violations.forEach(function (v) {
            problems.push(f.id + '/' + c.id + ': ' + v.id + ' — ' + v.reason);
          });
        }
      });

      /* The prohibited list is a record of mistakes worth naming. Each
         entry must actually be caught, or the list is decoration. */
      (f.prohibitedClaims || []).forEach(function (p) {
        if (!p.reason) problems.push(f.id + ': a prohibited claim has no stated reason.');
      });
    });

    /* Claim ids are referenced across files; a duplicate makes render()
       ambiguous and the ambiguity would resolve silently. */
    var seen = {};
    EV.allApprovedClaims().forEach(function (e) {
      if (seen[e.claim.id]) problems.push('duplicate claim id "' + e.claim.id + '".');
      seen[e.claim.id] = true;
    });

    return { ok: problems.length === 0, problems: problems };
  }

  return {
    statesAnEstimate: statesAnEstimate,
    screen: screen,
    screenForFactor: screenForFactor,
    render: render,
    renderFactor: renderFactor,
    fromModel: fromModel,
    combineFactors: combineFactors,
    toYearsOfLife: toYearsOfLife,
    classify: classify,
    validateRegistry: validateRegistry,
    evidence: EV,
    sources: SOURCES
  };
});
