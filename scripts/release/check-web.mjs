import assert from 'node:assert/strict';

const [market, operations] = process.argv.slice(2);
assert.ok(market && operations, 'Pass the consumer and operations deployment origins');
async function json(origin, path) {
  const url = new URL('/api/v1/' + path, origin);
  const res = await fetch(url, { signal: AbortSignal.timeout(120_000) });
  assert.equal(res.status, 200, url + ' returned ' + res.status);
  return res.json();
}
const [catalog, pools, ready] = await Promise.all([
  json(market, 'catalog/products'), json(market, 'pools/nearby?sector=G-9'), json(operations, 'health/ready'),
]);
assert.ok(catalog.some(product => product.sku === 'RICE-5KG'), 'Expected the Islamabad rice fixture');
assert.ok(Array.isArray(pools), 'Expected a nearby pool list');
assert.equal(ready.database, 'up');
assert.equal(ready.redis, 'up');
const privateRoute = await fetch(new URL('/api/v1/admin/dashboard', operations), { signal: AbortSignal.timeout(40_000) });
assert.equal(privateRoute.status, 401, 'Unauthenticated operations requests must be rejected');
console.log(`Hosted smoke passed: ${catalog.length} catalog products, ${pools.length} nearby pools returned, database and Redis up, dashboard access protected.`);
