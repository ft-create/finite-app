/* FINITE — MONEY magnitude dataset (§21–30, §83, §112, §131).
 *
 * The module's purpose is to make monetary magnitude comprehensible —
 * the distance between a million, a billion and a trillion — not to
 * report the state of the world economy. Accordingly:
 *
 *  · Every figure here is ARITHMETIC on disclosed assumptions, never an
 *    economic statistic. The one physical constant (the thickness of a
 *    US banknote) carries its source.
 *  · There are NO world totals in this file, and worldTotals() refuses
 *    by design: dynamic global aggregates (debt, GDP, money supply) may
 *    only ever ship through a sourced, dated, versioned dataset (§83) —
 *    never hardcoded into copy that silently goes stale.
 *  · Stock versus flow is taught, permanently (§112).
 */
(function (global) {
  'use strict';

  /* US banknote thickness: 0.0043 in = 0.10922 mm, per the Bureau of
     Engraving and Printing's published note dimensions. */
  var BILL = {
    thicknessM: 0.00010922,
    denomination: 100,
    assumption: 'Stacks assume US $100 bills at the published note thickness of 0.0043 in (0.10922 mm), stacked flat with no gaps.',
    source: {
      org: 'US Bureau of Engraving and Printing',
      dataset: 'US currency note dimensions',
      url: 'https://www.bep.gov/currency/how-money-is-made'
    }
  };

  // Exact groups of dollars, with a named unit whenever we regroup.
  var STORIES = [
    'Start with one dollar. One block represents $1.',
    'Ten dollars: ten of the $1 blocks you started with.',
    'One hundred dollars: ten groups of ten dollars.',
    'One thousand dollars: a thousand $1 blocks. Ten along each edge.',
    'Now count in thousands. Each block holds the whole $1,000 group from before.',
    'One hundred thousand dollars: one hundred blocks worth $1,000 each.',
    'One million dollars: one thousand thousands. A million is built from 1,000 blocks of $1,000.',
    'Now count in millions. Each block holds the whole $1 million group from before.',
    'One hundred million dollars: one hundred blocks worth $1 million each.',
    'One billion dollars: one thousand millions. The word changes; the thousandfold gap matters.',
    'Now count in billions. Each block holds the whole $1 billion group from before.',
    'One hundred billion dollars: one hundred blocks worth $1 billion each.',
    'One trillion dollars: one thousand billions, or one million millions.'
  ];
  var RUNGS = STORIES.map(function (framing, index) { return { value: Math.pow(10, index), framing: framing }; });

  function blockModel(index) {
    index = Math.max(0, Math.min(12, Math.round(Number(index) || 0)));
    var unitExponent = index === 0 ? 0 : Math.floor((index - 1) / 3) * 3;
    var unit = Math.pow(10, unitExponent), amount = Math.pow(10, index);
    return { index: index, amount: amount, unit: unit, count: amount / unit,
      regrouped: index > 3 && index % 3 === 1, previous: index ? amount / 10 : null };
  }

  function stackHeightM(amount) {
    if (!isFinite(amount) || amount <= 0) return null;
    return (amount / BILL.denomination) * BILL.thicknessM;
  }

  /* Counting one number per second, no sleep: pure arithmetic, labelled
     as such where displayed. */
  function secondsToCount(amount) {
    if (!isFinite(amount) || amount <= 0) return null;
    return amount; /* one per second */
  }

  function yearsToAccumulate(amount, perYear) {
    if (!isFinite(amount) || !isFinite(perYear) || amount <= 0 || perYear <= 0) return null;
    return amount / perYear;
  }

  /* §112 — the permanent conceptual distinctions, as teachable copy. */
  var CONCEPTS = {
    stock: {
      title: 'Stock',
      def: 'An amount that exists at one moment.',
      examples: ['Net worth', 'Debt outstanding', 'Money supply', 'Market capitalization']
    },
    flow: {
      title: 'Flow',
      def: 'An amount that occurs over a period.',
      examples: ['Income per year', 'Spending per month', 'GDP per year']
    },
    rule: 'Name the period before comparing a stock with a flow. "Debt versus GDP" is a ratio, not two piles.',
    distinctions: [
      'Debt is not the opposite of money supply.',
      'GDP is not a pile of money.',
      'Market capitalization is not cash.',
      'Wealth is not income.'
    ]
  };

  global.FiniteMoney = {
    datasetVersion: '1.1',
    reviewed: '2026-09',
    bill: BILL,
    rungs: RUNGS,
    blockModel: blockModel,
    stackHeightM: stackHeightM,
    secondsToCount: secondsToCount,
    yearsToAccumulate: yearsToAccumulate,
    concepts: CONCEPTS,
    /* Named refusal, same pattern as FiniteLifeTables: the honest answer
       is an error object, not a stale number. */
    worldTotals: function () {
      return {
        error: 'unavailable',
        why: 'World totals change and differ by definition. Finite shows them only from a sourced, dated dataset, which this release does not ship.'
      };
    }
  };
})(typeof window !== 'undefined' ? window : globalThis);

/* CommonJS bridge so the node test suites exercise the same object the page loads. */
if (typeof module !== 'undefined' && module.exports) module.exports = (typeof window !== 'undefined' ? window : globalThis).FiniteMoney;
