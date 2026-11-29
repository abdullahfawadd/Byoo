import assert from 'node:assert/strict';

const [api, ml, consumer, admin] = process.argv.slice(2);
assert.ok(api && ml && consumer && admin,
  'Usage: node scripts/release/smoke.mjs API_URL ML_URL CONSUMER_URL ADMIN_URL');

async function get(base, path, type) {
  const url = new URL(path, base);
  const response = await fetch(url, { signal: AbortSignal.timeout(90000) });
  assert.equal(response.status, 200, `${url} returned ${response.status}`);
  assert.ok(response.headers.get('content-type')?.includes(type), `${url} did not return ${type}`);
  return type === 'text/html' ? response.text() : response.json();
}

const [ready, model] = await Promise.all([
  get(api, '/v1/health/ready', 'application/json'),
  get(ml, '/health/ready', 'application/json')
]);
assert.equal(ready.database, 'up');
assert.equal(ready.redis, 'up');
assert.equal(model.status, 'ready');
assert.ok(model.modelVersion);
for (const site of [consumer, admin]) {
  const [page, catalogue] = await Promise.all([
    get(site, '/', 'text/html'),
    get(site, '/api/v1/catalog/products', 'application/json')
  ]);
  assert.match(page, /byoo/i);
  assert.ok(Array.isArray(catalogue) && catalogue.length > 0, `Empty catalog through ${site}`);
}
console.log(`API, database, Redis, model ${model.modelVersion}, both websites and both catalog proxies passed.`);
