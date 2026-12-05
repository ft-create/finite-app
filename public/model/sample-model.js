/**
 * Demonstration-only visual fixture.
 * These values are intentionally not calculated from a user's health information.
 * Replace this module with a documented, validated adapter before production use.
 *
 * `mode` stays 'sample' regardless of whether a user is signed in. Connecting a
 * database is not the same event as validating a model (§4), and nothing in the
 * cloud layer is permitted to flip this constant.
 */
(function (root, factory) {
  var api = factory();
  root.FiniteSampleModel = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var sampleModel = Object.freeze({
    mode: 'sample',
    modelName: '',
    modelVersion: '',
    calculatedAt: '',
    referenceRange: Object.freeze({ low: 77.9, central: 81.8, high: 86.4 }),
    currentScenarioRange: Object.freeze({ low: 75.4, central: 79.6, high: 84.2 }),
    includedFactors: Object.freeze([]),
    omittedFactors: Object.freeze([]),
    limitations: Object.freeze([
      'Demonstration fixture only.',
      'Not derived from the user-entered information.',
      'Not suitable for clinical, actuarial, insurance or personal decision-making.'
    ])
  });

  return { sampleModel: sampleModel };
});
