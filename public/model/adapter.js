/**
 * Stable adapter contract for a future validated population model.
 * The interface must not render a result unless low, central and high are all finite.
 *
 * Loadable three ways on purpose — a plain <script> for the browser component,
 * require() for the Cloud Functions and the test suite, and import() for
 * anything that wants it as a module. One copy of the contract, no drift.
 */
(function (root, factory) {
  var api = factory();
  root.FiniteModel = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function normalizeModelResult(result) {
    var rangeKeys = ['referenceRange', 'currentScenarioRange'];
    if (!result || ['sample', 'validated'].indexOf(result.mode) === -1) {
      return { ok: false, error: 'Model result is unavailable.' };
    }
    for (var i = 0; i < rangeKeys.length; i++) {
      var key = rangeKeys[i];
      var range = result[key];
      if (!range || !['low', 'central', 'high'].every(function (k) { return Number.isFinite(range[k]); })) {
        return { ok: false, error: 'Model result is missing ' + key + '.' };
      }
      if (!(range.low <= range.central && range.central <= range.high)) {
        return { ok: false, error: key + ' is internally inconsistent.' };
      }
    }
    return {
      ok: true,
      value: {
        mode: result.mode,
        modelName: result.modelName || '',
        modelVersion: result.modelVersion || '',
        calculatedAt: result.calculatedAt || new Date().toISOString(),
        referenceRange: result.referenceRange,
        currentScenarioRange: result.currentScenarioRange,
        includedFactors: Array.isArray(result.includedFactors) ? result.includedFactors : [],
        omittedFactors: Array.isArray(result.omittedFactors) ? result.omittedFactors : [],
        limitations: Array.isArray(result.limitations) ? result.limitations : []
      }
    };
  }

  /* The scenario cards were rendered straight from a literal array in
     index.html, which meant the contract above was documentation rather
     than enforcement — nothing checked that low <= central <= high before
     a number reached a human. This routes them through the same gate a
     future server-side model will pass, so the day a validated model is
     connected the UI does not change at all.

     A scenario that fails validation is dropped and reported, never
     rendered with a plausible-looking wrong number (§44). */
  function validateScenarios(scenarios, referenceRange) {
    var ok = [];
    var rejected = [];
    (scenarios || []).forEach(function (s) {
      var check = normalizeModelResult({
        mode: 'sample',
        referenceRange: referenceRange,
        currentScenarioRange: { low: s.low, central: s.central, high: s.high },
        limitations: ['Demonstration fixture only.', 'Not derived from the user-entered information.']
      });
      if (check.ok) ok.push(s); else rejected.push({ id: s.id, error: check.error });
    });
    return { scenarios: ok, rejected: rejected };
  }

  return { normalizeModelResult: normalizeModelResult, validateScenarios: validateScenarios };
});
