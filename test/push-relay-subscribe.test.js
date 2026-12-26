// The push relay stores only subscriptions that point at a real push service (2026-11-14). Before,
// /subscribe accepted any https URL and the daily run POSTed to each one: anyone could register a
// third party's URL, or fill the KV namespace and its write quota until real subscriptions failed.
// The worker is bundled with its push library stubbed, so the test needs nothing from push-relay/.
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const esbuild = require('esbuild');

let worker;
test('load the relay worker', async () => {
  const out = await esbuild.build({
    entryPoints: [path.join(__dirname, '..', 'push-relay', 'src', 'worker.js')],
    bundle: true, write: false, format: 'esm', platform: 'neutral', logLevel: 'silent',
    plugins: [{ name: 'stub-pushforge', setup(b) {
      b.onResolve({ filter: /^@pushforge\/builder$/ }, () => ({ path: 'stub', namespace: 'stub' }));
      b.onLoad({ filter: /.*/, namespace: 'stub' }, () => ({ contents: 'export async function buildPushHTTPRequest(){ throw new Error("not in this test"); }' }));
    } }],
  });
  worker = (await import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64'))).default;
});

const env = () => { const kv = new Map(); return { kv, SUBSCRIPTIONS: { put: async (k, v) => kv.set(k, v), get: async k => kv.get(k), delete: async k => kv.delete(k) } }; };
const subscribe = (e, endpoint, keys = { p256dh: 'p', auth: 'a' }) =>
  worker.fetch(new Request('https://relay.test/subscribe', { method: 'POST', body: JSON.stringify({ endpoint, keys }) }), e);

test('subscriptions from the browsers\' push services are stored', async () => {
  const e = env();
  for (const ep of ['https://fcm.googleapis.com/fcm/send/x', 'https://updates.push.services.mozilla.com/wpush/v2/x',
    'https://web.push.apple.com/x', 'https://wns2-par02p.notify.windows.com/w/?token=x']) {
    assert.equal((await subscribe(e, ep)).status, 201, ep);
  }
  assert.equal(e.kv.size, 4);
});

test('any other endpoint is refused and nothing is stored', async () => {
  const e = env();
  for (const ep of ['https://example.com/x', 'https://fcm.googleapis.com.attacker.net/x', 'https://attackerfcm.googleapis.com/x',
    'http://fcm.googleapis.com/x', 'https://fcm.googleapis.com:8443/x', 'https://u:p@fcm.googleapis.com/x',
    'https://fcm.googleapis.com/' + 'x'.repeat(3000)]) {
    assert.equal((await subscribe(e, ep)).status, 400, ep.slice(0, 80));
  }
  assert.equal((await subscribe(e, 'https://fcm.googleapis.com/x', { p256dh: 'p'.repeat(1000), auth: 'a' })).status, 400, 'oversized key');
  assert.equal(e.kv.size, 0);
});

// 2026-12-23 (fix list P13). Negative control: drop the isSignUpAllowed line in handleSubscribe and the 429 line fails.
test('sign-ups over the limit are refused and nothing is stored; without the limiter they work as before', async () => {
  const e = env();
  const seen = [];
  e.SUBSCRIBE_LIMITER = { limit: async ({ key }) => { seen.push(key); return { success: seen.length <= 2 }; } };
  const send = n => worker.fetch(new Request('https://relay.test/subscribe', { method: 'POST', headers: { 'CF-Connecting-IP': '203.0.113.9' },
    body: JSON.stringify({ endpoint: `https://fcm.googleapis.com/fcm/send/${n}`, keys: { p256dh: 'p', auth: 'a' } }) }), e);
  assert.deepEqual([(await send(1)).status, (await send(2)).status, (await send(3)).status], [201, 201, 429]);
  assert.equal(e.kv.size, 2);
  assert.deepEqual([...new Set(seen)], ['203.0.113.9']);
  assert.ok(![...e.kv.values()].join().includes('203.0.113.9'), 'the address is never stored');
});

test('signing up again with the same subscription writes nothing', async () => {
  const e = env();
  let writes = 0;
  const put = e.SUBSCRIPTIONS.put;
  e.SUBSCRIPTIONS.put = async (...a) => { writes++; return put(...a); };
  for (let i = 0; i < 3; i++) assert.equal((await subscribe(e, 'https://fcm.googleapis.com/x')).status, 201);
  assert.equal(writes, 1);
  await subscribe(e, 'https://fcm.googleapis.com/x', { p256dh: 'new', auth: 'a' });
  assert.equal(writes, 2, 'changed keys are saved');
});
