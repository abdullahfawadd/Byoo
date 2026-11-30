import assert from 'node:assert/strict';
import test from 'node:test';
import { gridCount, money, normalizePhone, remaining, riceExample } from '../src/lib/format';
import { resolveApiBase } from '../src/lib/endpoint';

test('normalizes local, pasted and prefixed Pakistan mobile numbers', () => {
  for (const value of ['03001234567', '300 123 4567', '+92 300 1234567']) assert.equal(normalizePhone(value), '+923001234567');
  assert.equal(normalizePhone('0511234567'), null);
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
