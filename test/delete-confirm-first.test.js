'use strict';
/* F-003 -- closing a Google account: proving it is you is step one, with its
   own button, and the final Delete press never opens a window. Drives the
   real methods lifted from public/index.html and public/cloud/sync.js with a
   synthetic account; nothing here reaches Firebase. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const HTML = fs.readFileSync(path.join(__dirname, '../public/index.html'), 'utf8');
const SYNC = fs.readFileSync(path.join(__dirname, '../public/cloud/sync.js'), 'utf8');

function braceEnd(src, open) {
  let k = open, d = 0;
  for (; k < src.length; k++) {
    if (src[k] === '{') d++;
    else if (src[k] === '}' && --d === 0) break;
  }
  return k;
}
function pageMethod(name) {
  const re = new RegExp('\\n[ \\t]*(async )?' + name + '\\(([^)]*)\\)\\{');
  const m = re.exec(HTML);
  if (!m) throw new Error('missing method ' + name);
  const open = m.index + m[0].length - 1;
  return (m[1] ? 'async ' : '') + 'function ' + name + '(' + m[2] + ')' + HTML.slice(open, braceEnd(HTML, open) + 1);
}
function syncMethod(name) {
  const re = new RegExp('async ' + name + '\\(([^)]*)\\)\\s*\\{');
  const m = re.exec(SYNC);
  if (!m) throw new Error('missing sync method ' + name);
  const open = m.index + m[0].length - 1;
  return 'async function ' + name + '(' + m[1] + ')' + SYNC.slice(open, braceEnd(SYNC, open) + 1);
}

function dialog(opts) {
  opts = opts || {};
  const names = ['closeDeleteAccount', 'confirmDeleteAccount', 'verifyDeleteIdentity', 'clearDeviceKeys'];
  const body = names.map(pageMethod).join('\n') + '\nreturn {' + names.join(',') + '};';
  const cleared = [];
  const FS = { clear: (id) => cleared.push(id) };
  const defaultState = () => ({ route: 'landing', deleteAccountOpen: false });
  // eslint-disable-next-line no-new-func
  const fns = new Function('FS', 'defaultState', body)(FS, defaultState);
  const calls = { confirmIdentity: 0, delete: [] };
  const sync = {
    user: { uid: 'synthetic-owner' },
    async confirmIdentity() { calls.confirmIdentity++; return opts.verify || { ok: true }; },
    async deleteAccountAndCloudData(step, o) { calls.delete.push({ opts: o }); return opts.del || { ok: true }; }
  };
  const c = {
    _sync: sync,
    state: Object.assign({ identity: 'synthetic-owner', deleteAccountOpen: true, deleteAccountConfirm: 'DELETE', deleteAccountBusy: false,
      deleteAccountStep: '', deleteAccountMessage: '',
      deleteAccountVerified: false, deleteAccountVerifiedAt: 0, deleteAccountVerifying: false }, opts.state || {}),
    setState(p, cb) { Object.assign(this.state, p); if (cb) cb(); },
    syncHash() {}
  };
  names.forEach((n) => { c[n] = fns[n].bind(c); });
  return { c, calls, cleared };
}

test('Google account: Delete does nothing until Confirm it’s you has been pressed', async () => {
  const { c, calls } = dialog();
  await c.confirmDeleteAccount();
  assert.equal(calls.delete.length, 0);
  assert.match(c.state.deleteAccountMessage, /^Nothing was deleted\. Press Confirm it’s you first/);
});

test('step one proves it, step two deletes and opens nothing', async () => {
  const { c, calls, cleared } = dialog();
  await c.verifyDeleteIdentity();
  assert.equal(calls.confirmIdentity, 1);
  assert.equal(c.state.deleteAccountVerified, true);
  assert.equal(c.state.deleteAccountMessage, '');
  await c.confirmDeleteAccount();
  assert.equal(calls.delete.length, 1);
  assert.deepEqual(calls.delete[0].opts, { noPopup: true });
  assert.equal(c.state.route, 'intro');
  assert.match(c.state.toast, /^Everything was deleted/);
  assert.ok(cleared.includes('synthetic-owner'));
});

test('a lapsed confirmation deletes nothing and asks again', async () => {
  const { c, calls } = dialog({ state: { deleteAccountVerified: true, deleteAccountVerifiedAt: Date.now() - 5 * 60 * 1000 } });
  await c.confirmDeleteAccount();
  assert.equal(calls.delete.length, 0);
  assert.equal(c.state.deleteAccountVerified, false);
  assert.match(c.state.deleteAccountMessage, /^Nothing was deleted\. That confirmation has lapsed/);
});

test('closing the Google window says nothing was deleted and leaves Delete disarmed', async () => {
  const { c, calls } = dialog({ verify: { ok: false, reason: 'reauth-cancelled' } });
  await c.verifyDeleteIdentity();
  assert.equal(c.state.deleteAccountVerified, false);
  assert.equal(c.state.deleteAccountVerifying, false);
  assert.match(c.state.deleteAccountMessage, /^Nothing was deleted\. The Google window closed/);
  await c.confirmDeleteAccount();
  assert.equal(calls.delete.length, 0);
});

test('a blocked pop-up is named as such', async () => {
  const { c } = dialog({ verify: { ok: false, reason: 'reauth-popup-blocked' } });
  await c.verifyDeleteIdentity();
  assert.match(c.state.deleteAccountMessage, /^Nothing was deleted\. Your browser blocked the Google window/);
});

test('if the server still wants proof, nothing opens: the dialog asks for step one again', async () => {
  const { c, calls } = dialog({ del: { ok: false, reason: 'reauth-needed', dataRemoved: false } });
  await c.verifyDeleteIdentity();
  await c.confirmDeleteAccount();
  assert.equal(calls.delete.length, 1);
  assert.equal(c.state.deleteAccountVerified, false);
  assert.equal(c.state.deleteAccountBusy, false);
  assert.match(c.state.deleteAccountMessage, /^Nothing was deleted\. Google needs you to confirm it’s you again/);
});

test('there is no password branch: production admits Google accounts only, so none is ever asked for', () => {
  /* The page: no password state, field, handler or reason. */
  for (const s of ['deleteAccountNeedsPassword', 'deleteAccountPassword', 'fnt-del-pw', "'bad-password'", "'need-password'",
    'authPassword', 'authEmail', 'resetPassword', 'forgotPassword', 'submitAuth', 'signUp(', 'signIn(']) {
    assert.equal(HTML.indexOf(s), -1, s + ' is still in index.html');
  }
  assert.equal(HTML.match(/type="password"/g), null, 'no password input is rendered anywhere');
  /* The sync layer: no email/password sign-in, sign-up, reset or re-auth. */
  for (const s of ['signInWithEmailAndPassword', 'createUserWithEmailAndPassword', 'sendPasswordResetEmail',
    'reauthenticateWithCredential', 'EmailAuthProvider', "'need-password'", "'bad-password'"]) {
    assert.equal(SYNC.indexOf(s), -1, s + ' is still in sync.js');
  }
  /* And the Delete press passes no password along — only the no-window flag. */
  assert.match(pageMethod('confirmDeleteAccount'), /deleteAccountAndCloudData\(\s*step=>[^,]+,\s*\{noPopup:true\}\s*\)/);
  assert.match(syncMethod('deleteAccountAndCloudData'), /^async function deleteAccountAndCloudData\(onStep, opts\)/);
});

test('closing the dialog forgets the confirmation', () => {
  const { c } = dialog({ state: { deleteAccountVerified: true, deleteAccountVerifiedAt: Date.now() } });
  c.closeDeleteAccount();
  assert.equal(c.state.deleteAccountOpen, false);
  assert.equal(c.state.deleteAccountVerified, false);
});

/* ------------------------------------------------------------ sync.js */
function login(uid, authAgoMs) {
  const popups = [];
  // eslint-disable-next-line no-new-func
  const fn = new Function('return ' + syncMethod('_ensureFreshLogin'))();
  const self = {
    _fb: { authMod: {
      reauthenticateWithPopup: async () => { popups.push(uid); },
      GoogleAuthProvider: function () {}
    } },
    user: { uid, providerData: [{ providerId: 'google.com' }],
      getIdTokenResult: async () => ({ authTime: new Date(Date.now() - authAgoMs).toUTCString() }) }
  };
  return { run: (opts) => fn.call(self, () => {}, opts), self, popups };
}

test('with noPopup the Google window is never opened; a stale login is refused, not prompted', async () => {
  const L = login('synthetic-owner', 60 * 60 * 1000);
  const r = await L.run({ noPopup: true });
  assert.deepEqual(r, { ok: false, reason: 'reauth-needed' });
  assert.equal(L.popups.length, 0);
});

test('a confirmation from step one carries to the Delete press for the same account only', async () => {
  const L = login('synthetic-owner', 60 * 60 * 1000);
  assert.deepEqual(await L.run(), { ok: true });
  assert.equal(L.popups.length, 1);
  assert.deepEqual(await L.run({ noPopup: true }), { ok: true });
  assert.equal(L.popups.length, 1);
  L.self.user.uid = 'someone-else';
  assert.equal((await L.run({ noPopup: true })).ok, false);
});

test('identity is still proved before the first delete, and the page asks for no window at the end', () => {
  const body = SYNC.slice(SYNC.indexOf('async deleteAccountAndCloudData'));
  assert.ok(body.indexOf('_ensureFreshLogin(step, opts)') > -1);
  assert.ok(body.indexOf('_ensureFreshLogin') < body.indexOf('deleteDoc'));
  const fl = syncMethod('_ensureFreshLogin');
  assert.ok(fl.indexOf('opts.noPopup') > -1 && fl.indexOf('opts.noPopup') < fl.indexOf('reauthenticateWithPopup('));
  assert.match(pageMethod('confirmDeleteAccount'), /\{noPopup:true\}/);
});

test('the dialog puts Confirm it’s you before the word and the Delete button, and Delete stays disarmed until then', () => {
  const v = HTML.indexOf('id="fnt-del-verify"');
  assert.ok(v > -1 && v < HTML.indexOf('id="fnt-del-confirm"') && v < HTML.indexOf('id="fnt-del-go"'));
  assert.match(HTML, /\|\| !st\.deleteAccountVerified,\s*deleteAccountBtnLabel:/);
  assert.ok(HTML.indexOf('That is the last step — nothing is deleted before it.') === -1, 'the old after-the-press warning is gone');
});
