/* Dashtan push relay — a deliberately "dumb" Cloudflare Worker.
   =============================================================================================
   WHAT THIS SERVER KNOWS: an opaque per-device push-subscription token (endpoint URL + two
   crypto keys, issued by the browser/OS's own push service — Google FCM, Mozilla autopush,
   Apple's webpush gateway). Nothing else. No account, no email, no cycle dates, no symptoms, no
   predictions, no idea which alert (if any) is about to fire.

   WHAT IT DOES: once a day (see wrangler.toml's cron trigger), it sends every stored subscription
   an empty/generic wake-up push. Dashtan's service worker (sw.js's 'push' handler) ignores
   whatever payload arrives and instead runs the exact same on-device check
   (runBackgroundNotifCheck, shared with the Periodic-Background-Sync path) against the phone's
   own local IndexedDB — reads the real cycle data, decides what if anything to show, and shows it
   locally. This server never learns the outcome. For the full design and the
   privacy trade-off this was weighed against (a small, real one — see that entry — not zero, but
   far short of "cycle data on a server").

   WHY IT EXISTS AT ALL: Periodic Background Sync (already shipped, zero-server) only covers
   Chrome/Edge on Android. Real Web Push additionally reaches Firefox and installed-PWA iOS
   Safari (16.4+), and is server-triggered rather than browser-opportunistic — genuinely more
   reliable delivery for the browsers it covers. It does NOT help during an Iran-style national
   internet blackout: push delivery's last hop is always through the browser vendor's own foreign
   infrastructure (FCM/Mozilla/Apple), regardless of where this relay is hosted, so this is purely
   a normal-times reliability layer, not a censorship-resilience one.
   ============================================================================================= */
import { buildPushHTTPRequest } from '@pushforge/builder';

// Fixed, non-descriptive fallback payload — sent purely as defense-in-depth in case a client's
// service worker somehow ignores the "always run the local check instead" wiring. Matches the
// exact generic text notifications.js's wrap() already shows when hideContent is on (the
// default), so even this fallback reveals nothing about what triggered it.
const GENERIC_PAYLOAD = {
  title: 'دشتان',
  body: 'یک یادآوری تازه برات داریم؛ برای دیدنش برنامه رو باز کن.'
};

const JSON_HEADERS = { 'content-type': 'application/json; charset=utf-8' };
const PUSH_TTL_SECONDS = 5 * 60 * 60;

function corsHeaders(request, env) {
  const origin = request.headers.get('Origin');
  const allowed = (env.ALLOWED_ORIGINS || '').split(',').map(s => s.trim()).filter(Boolean);
  if (!origin || !allowed.includes(origin)) return {};
  return {
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, X-Admin-Secret',
    'Vary': 'Origin'
  };
}

function json(body, status, extraHeaders) {
  return new Response(JSON.stringify(body), { status, headers: { ...JSON_HEADERS, ...(extraHeaders || {}) } });
}

// Subscriptions are keyed by a hash of their own endpoint, not a server-issued ID — a device only
// ever needs to prove "this is MY subscription" by presenting the same endpoint it registered
// with, so /unsubscribe needs no separate credential.
async function keyFor(endpoint) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(endpoint));
  return [...new Uint8Array(digest)].map(b => b.toString(16).padStart(2, '0')).join('');
}

// The push services a browser's subscription can point at (2026-11-14). Before this the relay stored
// ANY https URL and POSTed to every one of them on each daily run: anyone could register a third
// party's URL (the relay as a request amplifier), or fill the KV namespace and its write quota with
// junk until real subscriptions failed to save. Exact host, or a subdomain of the listed suffix.
const PUSH_SERVICE_HOSTS = ['fcm.googleapis.com', 'web.push.apple.com'];
const PUSH_SERVICE_SUFFIXES = ['.push.services.mozilla.com', '.notify.windows.com'];
const MAX_ENDPOINT_LENGTH = 2048;
const MAX_KEY_LENGTH = 256;

function isPushServiceEndpoint(endpoint) {
  let url;
  try { url = new URL(endpoint); } catch { return false; }
  if (url.protocol !== 'https:' || url.username || url.password || url.port) return false;
  const host = url.hostname.toLowerCase();
  return PUSH_SERVICE_HOSTS.includes(host) || PUSH_SERVICE_SUFFIXES.some(s => host.endsWith(s));
}

function isValidSubscription(sub) {
  return !!sub && typeof sub.endpoint === 'string' && sub.endpoint.length <= MAX_ENDPOINT_LENGTH &&
    isPushServiceEndpoint(sub.endpoint) &&
    !!sub.keys && typeof sub.keys.p256dh === 'string' && typeof sub.keys.auth === 'string' &&
    sub.keys.p256dh.length <= MAX_KEY_LENGTH && sub.keys.auth.length <= MAX_KEY_LENGTH;
}

// Sign-ups per network address and minute (2026-12-23, fix list P13; wrangler.toml's SUBSCRIBE_LIMITER). The host list
// above stopped foreign URLs, but well-formed made-up ones could still fill the store and its daily write quota until
// real sign-ups failed. Generous on purpose: mobile networks and VPNs put many women behind one address, and the app
// tries again on its next open. The address is only a counter key inside Cloudflare; it is never stored or logged here.
// Without the binding (local runs, an older deploy) sign-ups work as before.
async function isSignUpAllowed(request, env) {
  if (!env.SUBSCRIBE_LIMITER) return true;
  const { success } = await env.SUBSCRIBE_LIMITER.limit({ key: request.headers.get('CF-Connecting-IP') || 'unknown' });
  return success;
}

async function handleSubscribe(request, env, cors) {
  if (!(await isSignUpAllowed(request, env))) return json({ error: 'too many sign-ups' }, 429, cors);
  let sub;
  try { sub = await request.json(); } catch { return json({ error: 'invalid JSON' }, 400, cors); }
  if (!isValidSubscription(sub)) return json({ error: 'invalid subscription shape' }, 400, cors);
  const key = await keyFor(sub.endpoint);
  const record = JSON.stringify({ endpoint: sub.endpoint, keys: sub.keys });
  // The app signs up again on every open; an unchanged record must not spend the daily write quota.
  if (await env.SUBSCRIPTIONS.get(key) !== record) await env.SUBSCRIPTIONS.put(key, record);
  return json({ ok: true }, 201, cors);
}

async function handleUnsubscribe(request, env, cors) {
  let body;
  try { body = await request.json(); } catch { return json({ error: 'invalid JSON' }, 400, cors); }
  if (!body || typeof body.endpoint !== 'string') return json({ error: 'missing endpoint' }, 400, cors);
  await env.SUBSCRIPTIONS.delete(await keyFor(body.endpoint));
  return json({ ok: true }, 200, cors);
}

// Sends the wake-up push to one stored subscription. Returns { outcome, status }: outcome is
// 'sent', 'pruned' (subscription is dead — the push service returned 404/410, so the browser has
// discarded it; we should too), or 'error' (transient failure — leave the KV entry alone, try
// again next cron run); status is the push service's HTTP status, for broadcastAll's log line.
async function pushOne(env, key, subJson, payloadOverride) {
  let sub;
  try { sub = JSON.parse(subJson); } catch { return { outcome: 'pruned', status: 'corrupt' }; } // corrupt entry — drop it
  try {
    const { endpoint, headers, body } = await buildPushHTTPRequest({
      privateJWK: JSON.parse(env.VAPID_PRIVATE_KEY),
      subscription: sub,
      message: {
        payload: payloadOverride || GENERIC_PAYLOAD,
        adminContact: env.VAPID_SUBJECT,
        // ttl (2026-10-06, was 3600): Android's Doze can hold a normal-urgency push past an hour,
        // and an expired push is silently dropped. Five hours still lands before the next wake-up
        // replaces it (the cron gaps are ~5.5 h and ~12.5 h). Urgency stays 'normal': FCM may
        // deprioritize a sender whose high-priority pushes show no notification, and most of ours
        // show none by design.
        options: { ttl: PUSH_TTL_SECONDS, urgency: 'normal' }
      }
    });
    const res = await fetch(endpoint, { method: 'POST', headers, body });
    if (res.status === 404 || res.status === 410) { await env.SUBSCRIPTIONS.delete(key); return { outcome: 'pruned', status: res.status }; }
    return { outcome: res.ok ? 'sent' : 'error', status: res.status };
  } catch {
    return { outcome: 'error', status: 'exception' };
  }
}

// The push service's host only (web.push.apple.com, fcm.googleapis.com…), never the endpoint's
// path, which is the per-device token.
function pushServiceHost(subJson) {
  try { return new URL(JSON.parse(subJson).endpoint).host; } catch { return 'unknown'; }
}

async function broadcastAll(env, payloadOverride) {
  let sent = 0, pruned = 0, errors = 0, cursor;
  // Counts per "host status" (e.g. "web.push.apple.com 410"), logged once per broadcast so the
  // Cloudflare dashboard's Logs show WHY subscriptions die — added 2026-10-06, when the metrics
  // showed 4xx from Apple but not which. Hosts and status codes only: nothing per device.
  const byHostStatus = {};
  do {
    const page = await env.SUBSCRIPTIONS.list({ cursor });
    for (const { name: key } of page.keys) {
      const value = await env.SUBSCRIPTIONS.get(key);
      if (!value) continue;
      const { outcome, status } = await pushOne(env, key, value, payloadOverride);
      if (outcome === 'sent') sent++; else if (outcome === 'pruned') pruned++; else errors++;
      const bucket = `${pushServiceHost(value)} ${status}`;
      byHostStatus[bucket] = (byHostStatus[bucket] || 0) + 1;
    }
    cursor = page.list_complete ? undefined : page.cursor;
  } while (cursor);
  console.log(JSON.stringify({ broadcast: { sent, pruned, errors, byHostStatus } }));
  return { sent, pruned, errors };
}

// Raw-diagnostic payload for /send-test?raw=1 — see sw.js's push handler comment for why this
// exists: it lets the maintainers isolate "can this phone show a push notification at all" from "does this
// phone currently have anything due" (the latter is also gated by a once-per-day dedupe, so a
// repeat test on the same day can legitimately show nothing even when everything works). The
// `_dashtanRawTest` marker is the ONLY thing sw.js's push handler ever reads from a push payload —
// every other push (daily cron, plain /send-test) still carries GENERIC_PAYLOAD, which the client
// deliberately ignores. This does not change what real subscribers ever receive.
const RAW_TEST_PAYLOAD = {
  title: 'دشتان (تست)',
  body: 'اگه این رو می‌بینی، اتصال کار می‌کنه ✅',
  _dashtanRawTest: true
};

function isAdmin(request, env) {
  return !!env.ADMIN_SECRET && request.headers.get('X-Admin-Secret') === env.ADMIN_SECRET;
}

export default {
  async fetch(request, env) {
    const { pathname } = new URL(request.url);
    const cors = corsHeaders(request, env);

    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });

    if (request.method === 'POST' && pathname === '/subscribe') return handleSubscribe(request, env, cors);
    if (request.method === 'POST' && pathname === '/unsubscribe') return handleUnsubscribe(request, env, cors);
    // Manual trigger for verification — see push-relay/README.md's test procedure. Not exposed
    // to the app itself; you call this yourself (curl) with the admin secret to confirm a real
    // notification actually arrives before trusting the daily cron.
    if (request.method === 'POST' && pathname === '/send-test') {
      if (!isAdmin(request, env)) return json({ error: 'unauthorized' }, 401, cors);
      const raw = new URL(request.url).searchParams.get('raw') === '1';
      const result = await broadcastAll(env, raw ? RAW_TEST_PAYLOAD : undefined);
      return json(result, 200, cors);
    }
    if (request.method === 'GET' && pathname === '/health') {
      return json({ ok: true }, 200, cors);
    }
    return json({ error: 'not found' }, 404, cors);
  },

  // Cron Trigger (wrangler.toml's [triggers]). Runs on the browser-independent daily schedule —
  // no server-side knowledge of any individual's predicted dates; every subscriber gets the same
  // blind wake-up ping, and each device decides locally whether anything is actually worth
  // showing.
  async scheduled(event, env, ctx) {
    ctx.waitUntil(broadcastAll(env));
  }
};
