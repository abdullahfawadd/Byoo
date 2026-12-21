import test from 'node:test';
import assert from 'node:assert/strict';
import { googleAttempt } from '../src/lib/google-return';

test('Android return uses a saved verifier after app restart and rejects stale or unrelated links', () => {
  const state = 'a'.repeat(64), verifier = 'b'.repeat(64), code = 'C'.repeat(43);
  const saved = JSON.stringify({state, verifier, started: 50, returnTo: '/pool/demo'});
  assert.deepEqual(googleAttempt(saved, code, state, 100), {code, verifier, returnTo:'/pool/demo'});
  assert.throws(() => googleAttempt(null, code, state, 100));
  assert.throws(() => googleAttempt(saved, code, state, 600051));
  assert.throws(() => googleAttempt(saved, code, verifier, 100));
  assert.throws(() => googleAttempt(saved, [code], state, 100));
});
