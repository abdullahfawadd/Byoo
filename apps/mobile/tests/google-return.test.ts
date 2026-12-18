import assert from 'node:assert/strict';
import test from 'node:test';
import { redirectSystemPath } from '../src/app/+native-intent';
import { googleCode } from '../src/lib/google-return';

const state = 'f'.repeat(64);
const code = 'a'.repeat(41) + '-_';
const path = 'byoo://google-return?code=' + code + '&state=' + state;

test('only the active browser session consumes a Google return', () => {
  assert.equal(redirectSystemPath({ path, initial: false }), null);
  assert.equal(redirectSystemPath({ path, initial: true }), '/onboarding');
  assert.equal(googleCode(path, state), code);
  const other = 'byoo://pool/123';
  assert.equal(redirectSystemPath({ path: other, initial: false }), other);
});

test('rejects wrong state, malformed code, other targets and ambiguous parameters', () => {
  assert.throws(() => googleCode(path, '0'.repeat(64)));
  for (const bad of [path.replace(code, 'short'), path.replace('byoo:', 'https:'),
    path.replace('return?', 'return.evil?'), path + '&state=' + state, path + '#fragment']) {
    assert.throws(() => googleCode(bad, state));
  }
});
