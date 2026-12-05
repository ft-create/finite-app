/* FINITE — module manifest registry (§91, §126, §157).
 *
 * The Atlas reads this, not a hardcoded list in the router. Each module
 * declares what it is, what personal data it may touch, and how mature it
 * is — CORE / NEW / BETA — so experimental surfaces are never presented
 * with the authority of mature ones.
 *
 * `route` is the flat route string the current single-page architecture
 * uses; when modules gain their own bundles this field becomes the
 * loading boundary without the manifests changing shape.
 */
(function (global) {
  'use strict';

  var MODULES = [
    {
      id: 'time',
      title: 'Time',
      question: 'A lifetime in view',
      subtitle: 'See your life as time.',
      route: 'overview',
      maturity: 'CORE',
      personalDataTypes: ['dates', 'reflections'],
      sourceIds: ['nchs-life-tables-2023'],
      version: '2.0'
    },
    {
      id: 'scale',
      title: 'Scale',
      question: 'Atoms to galaxies',
      subtitle: 'Zoom from yourself to the universe — and inward again.',
      route: 'scale',
      maturity: 'NEW',
      personalDataTypes: ['height (optional)'],
      sourceIds: ['scale-reference-v1'],
      version: '1.0'
    },
    {
      id: 'money',
      title: 'Money',
      question: 'Dollars to trillions',
      subtitle: 'See the difference between one dollar and a trillion.',
      route: 'money',
      maturity: 'NEW',
      personalDataTypes: ['none stored — amounts you type stay on the page'],
      sourceIds: ['bep-note-dimensions'],
      version: '1.0'
    },
    {
      id: 'health',
      title: 'Health',
      question: 'What shapes health',
      subtitle: 'What published research says about movement, sleep, food, tobacco, alcohol and body size, with sources and limits.',
      route: 'influences',
      maturity: 'BETA',
      personalDataTypes: ['health influences (private by default)'],
      sourceIds: ['finite-evidence-registry'],
      version: '1.0'
    }
  ];

  /* §157 — represented in the architecture from the beginning, shipped
     later. These render as one quiet line, never as clickable empty pages. */
  var ROADMAP = ['Attention', 'Body', 'Movement', 'People', 'Sleep', 'History'];

  global.FiniteModules = {
    version: '1.0',
    list: MODULES,
    roadmap: ROADMAP,
    byId: function (id) {
      for (var i = 0; i < MODULES.length; i++) if (MODULES[i].id === id) return MODULES[i];
      return null;
    },
    byRoute: function (route) {
      for (var i = 0; i < MODULES.length; i++) if (MODULES[i].route === route) return MODULES[i];
      return null;
    }
  };
})(typeof window !== 'undefined' ? window : globalThis);

/* CommonJS bridge so the node test suites exercise the same object the page loads. */
if (typeof module !== 'undefined' && module.exports) module.exports = (typeof window !== 'undefined' ? window : globalThis).FiniteModules;
