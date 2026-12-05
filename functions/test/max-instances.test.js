/* The cost ceiling: every deployed function carries maxInstances.

   Without a ceiling a write storm, or a trigger that ends up reacting to
   its own write, scales a function until the bill notices. index.js sets
   setGlobalOptions({ maxInstances }) before any module defines a function
   (a v2 function copies the global options into its deploy manifest when
   it is defined), and the one v1 function sets the same ceiling through
   runWith. This reads the manifest each export would deploy with.

       node --test functions/test/max-instances.test.js            */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

/* Loading the v1 auth trigger needs a project id; nothing is contacted. */
process.env.GCLOUD_PROJECT = process.env.GCLOUD_PROJECT || 'demo-finite-test';
const CEILING = 10;

test('every exported function declares or inherits a small maxInstances', () => {
  const fns = require('../index.js');
  const names = Object.keys(fns);
  assert.ok(names.length >= 7, 'expected the seven Finite functions, got ' + names.join(','));
  for (const name of names) {
    const ep = fns[name] && fns[name].__endpoint;
    assert.ok(ep, name + ' has no deploy manifest');
    assert.equal(typeof ep.maxInstances, 'number', name + ' has no maxInstances');
    assert.ok(ep.maxInstances >= 1 && ep.maxInstances <= CEILING, name + ' maxInstances ' + ep.maxInstances + ' is outside 1..' + CEILING);
  }
});

test('setGlobalOptions runs before any function module is required', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', 'index.js'), 'utf8');
  const g = src.indexOf('setGlobalOptions(');
  assert.ok(g > 0, 'index.js must call setGlobalOptions');
  for (const m of ["require('./welcome-email')", "require('./email-events')", "require('./access-email')", "require('./ironcade-bridge')"]) {
    const at = src.indexOf(m);
    assert.ok(at > g, m + ' is required before setGlobalOptions, so its functions would deploy without the ceiling');
  }
});
