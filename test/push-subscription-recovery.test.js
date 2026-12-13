// Push-relay delivery fixes (2026-10-06). The Cloudflare dashboard showed the relay's live
// subscriptions falling from about 30 to 17 in a month (24 KV deletes, 19 rejections from Apple's
// push service) while the relay itself reported no errors: devices were dropping out, not the
// server. Four changes, each pinned below:
//   1. sw.js re-registers a subscription the browser replaced on its own (pushsubscriptionchange).
//   2. App.jsx no longer switches the relay off when Cloudflare is merely unreachable.
//   3. The worker's push TTL outlives Android Doze but not the gap to the next wake-up.
//   4. The worker logs outcomes by push-service host and status — never anything per device.
//
// SOURCE-READING, for the same reason as notification-deep-link.test.js: a service worker and a
// Cloudflare Worker cannot be run from node here, and the claims are about wiring.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const strip = src => src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/[^\n]*/g, '$1');

const SW = strip(read('src/sw.js'));
const APP = strip(read('src/App.jsx'));
const RELAY_CLIENT = strip(read('src/pushRelay.js'));
const WORKER = strip(read('push-relay/src/worker.js'));
const WRANGLER = read('push-relay/wrangler.toml');

function functionBody(src, name) {
  const start = src.indexOf(`function ${name}(`);
  assert.ok(start >= 0, `${name} not found`);
  const open = src.indexOf('{', start);
  let depth = 0;
  for (let i = open; i < src.length; i++) {
    if (src[i] === '{') depth++;
    else if (src[i] === '}' && --depth === 0) return src.slice(open, i + 1);
  }
  throw new Error(`unbalanced braces in ${name}`);
}

test('sw.js handles pushsubscriptionchange and waits for the re-registration', () => {
  // Negative control: deleting the addEventListener block fails this.
  assert.match(SW, /addEventListener\(\s*['"]pushsubscriptionchange['"]\s*,\s*\(e\)\s*=>\s*\{\s*e\.waitUntil\(\s*reRegisterPushSubscription\(/,
    'without waitUntil the worker can be killed before the relay hears about the new subscription');
});

test('the re-registration sends the new subscription to the relay and drops the old endpoint', () => {
  const body = functionBody(SW, 'reRegisterPushSubscription');
  assert.match(body, /registerWithRelay\(\s*subscription\s*\)/);
  assert.match(body, /unregisterFromRelay\(\s*oldSubscription\.endpoint\s*\)/);
  // A replacement made inside the worker must use the relay's own key, or every push to it fails.
  assert.match(body, /pushManager\.subscribe\(\s*pushSubscribeOptions\(\)\s*\)/);
});

test('the re-registration respects the switch and an un-onboarded device', () => {
  const body = functionBody(SW, 'reRegisterPushSubscription');
  // Negative control: removing `|| profile.notifSettings?.pushRelay === false` fails this — a
  // device whose owner turned the relay off must not be signed back up by the browser.
  assert.match(body, /if\s*\(\s*!profile\s*\|\|\s*profile\.notifSettings\?\.pushRelay\s*===\s*false\s*\)\s*return/);
});

test('pushRelay.js is the single source of the subscribe options and the relay calls', () => {
  assert.match(RELAY_CLIENT, /export\s*\{[^}]*pushSubscribeOptions[^}]*registerWithRelay[^}]*unregisterFromRelay[^}]*\}/);
  assert.match(SW, /import\s*\{[^}]*pushSubscribeOptions[^}]*\}\s*from\s*['"]\.\/pushRelay\.js['"]/);
  // Exactly one place builds the subscribe options and one place POSTs /subscribe.
  assert.equal((RELAY_CLIENT.match(/userVisibleOnly/g) || []).length, 1);
  assert.equal((RELAY_CLIENT.match(/\/subscribe`/g) || []).length, 1);
});

test('App.jsx keeps the relay switched on when Cloudflare is only unreachable', () => {
  // Negative control: removing 'relay-unreachable' from the list fails this.
  const effect = APP.slice(APP.indexOf('await subscribeToPushRelay()'));
  const cond = effect.slice(0, effect.indexOf('saveAll('));
  assert.match(cond, /\[\s*'not-configured'\s*,\s*'unsupported'\s*,\s*'relay-unreachable'\s*\]\.includes\(\s*result\.reason\s*\)/,
    'a blocked or flaky connection must not turn her push setting off for good');
});

function cronMinutesOfDay() {
  const line = WRANGLER.match(/^crons\s*=\s*\[([^\]]*)\]/m);
  assert.ok(line, 'crons line not found in wrangler.toml');
  return [...line[1].matchAll(/"(\d+)\s+(\d+)\s+\*\s+\*\s+\*"/g)]
    .map(m => Number(m[2]) * 60 + Number(m[1])).sort((a, b) => a - b);
}

test('push TTL is longer than an hour and shorter than the shortest gap between wake-ups', () => {
  const m = WORKER.match(/const PUSH_TTL_SECONDS\s*=\s*([\d\s*]+);/);
  assert.ok(m, 'PUSH_TTL_SECONDS not found');
  const ttl = m[1].split('*').reduce((p, x) => p * Number(x.trim()), 1);
  assert.match(WORKER, /ttl:\s*PUSH_TTL_SECONDS/, 'the constant must be what the push actually uses');
  const mins = cronMinutesOfDay();
  assert.ok(mins.length >= 2, 'expected several daily wake-ups');
  const gaps = mins.map((v, i) => ((mins[(i + 1) % mins.length] - v + 1440) % 1440) * 60);
  // Negative control: setting PUSH_TTL_SECONDS back to 3600 fails the first assertion.
  assert.ok(ttl > 3600, `TTL ${ttl}s: an hour is shorter than Android Doze can hold a push`);
  assert.ok(ttl <= Math.min(...gaps), `TTL ${ttl}s outlives the ${Math.min(...gaps)}s gap to the next wake-up`);
});

test('the worker logs outcomes by host and status only, and Workers Logs is on', () => {
  assert.match(functionBody(WORKER, 'pushServiceHost'), /new URL\(.*\)\.host;/,
    'the endpoint path is the device token; only the host may be logged');
  const logs = [...WORKER.matchAll(/console\.log\(([^\n]*)\)/g)].map(x => x[1]);
  assert.equal(logs.length, 1, 'one log line per broadcast');
  assert.doesNotMatch(logs[0], /endpoint|keys|sub\b|value|key\b/);
  assert.match(WRANGLER, /^\[observability\]\s*\nenabled\s*=\s*true/m);
});
