import assert from 'node:assert/strict';
import test from 'node:test';
import { gridCount, money, normalizePhone, remaining, reviewOrigin, riceExample } from '../src/lib/format';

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
test('review build accepts a LAN or HTTPS API origin without credentials', () => {
  assert.equal(reviewOrigin('http://192.168.1.10:4000/v1/'), 'http://192.168.1.10:4000');
  assert.equal(reviewOrigin('https://api.example.com'), 'https://api.example.com');
  for (const value of ['ftp://example.com', 'http://u:p@example.com', 'http://example.com:99999', 'https://example.com/path']) {
    assert.throws(() => reviewOrigin(value), /Byoo API origin/);
  }
});
