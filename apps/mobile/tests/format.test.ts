import assert from 'node:assert/strict';
import test from 'node:test';
import { gridCount, money, normalizeEmail, remaining, riceExample } from '../src/lib/format';
import { resolveApiBase } from '../src/lib/endpoint';
import { restoreStep } from '../src/lib/onboarding-steps';

test('normalizes email identifiers and rejects invalid addresses before requesting a code', () => {
  assert.equal(normalizeEmail('  Shopper+POOL@Example.PK  '), 'shopper+pool@example.pk');
  for (const value of ['', 'no-domain', 'a@@sample.pk', 'buyer@sample', 'two people@example.pk', 'x'.repeat(250) + '@example.pk']) {
    assert.equal(normalizeEmail(value), null);
  }
});
test('restores earlier onboarding progress, including a saved phone sign-in', () => {
  assert.equal(restoreStep('phone'), 'email');
  for (const step of ['email', 'otp', 'hub', 'location', 'ready']) assert.equal(restoreStep(step), step);
  assert.equal(restoreStep(undefined), 'welcome');
});
test('rice calculator charges the fee once per order', () => {
  assert.equal(riceExample(2).netSavings, 68000);
  assert.equal(money(riceExample(2).platformFee), 'Rs 40');
});
test('40-dot illustration scales correctly and clamps overflow', () => {
  assert.deepEqual([gridCount(0, 40), gridCount(20, 40), gridCount(40, 40), gridCount(100, 60)], [0,20,40,40]);
});
test('countdown closes correctly', () => {
  assert.equal(remaining('2026-01-01T00:00:00Z', Date.parse('2026-01-01T01:00:00Z')), 'Closed');
  assert.equal(remaining('2026-01-01T01:02:00Z', Date.parse('2026-01-01T00:00:00Z')), '1h 2m');
});
test('release builds accept a hosted HTTPS API and reject local or malformed settings', () => {
  assert.equal(resolveApiBase('https://API.example.com/v1/', false), 'https://api.example.com/v1');
  for (const value of [undefined, 'https://localhost', 'http://192.168.1.10:4000', 'ftp://example.com', 'https://u:p@example.com', 'https://example.com:99999', 'https://example.com/path', 'https://example.com/?token=1']) {
    assert.equal(resolveApiBase(value, false), null);
  }
});
test('local Expo development defaults to Android emulator networking', () => {
  assert.equal(resolveApiBase(undefined, true), 'http://10.0.2.2:4000/v1');
  assert.equal(resolveApiBase('http://192.168.1.10:4000/v1/', true), 'http://192.168.1.10:4000/v1');
});
