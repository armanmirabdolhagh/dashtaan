// Optional push-relay client (added 2026-08-06) — subscribes/unsubscribes against a single relay
// backend (Cloudflare Workers, push-relay/) so reminders can arrive via real Web Push even when
// the app is fully closed, on top of the zero-server Periodic Background Sync path already in
// sw.js. Opt-in, off by default (see NotificationSettings.jsx's pushRelay toggle) — see
// PRIVACY.md's "push relay" section for the full design and the privacy trade-off this was weighed against.
//
// Only ever sends the browser-issued subscription object (endpoint + two public crypto keys) to
// the relay — never any cycle/health data, never anything from `days`/`notifSettings`/profile
// state. The relay can't request more than that; there's nothing else in this module to send.
//
// A second, independent relay (Koyeb + MongoDB Atlas) was attempted 2026-08-17/18 purely as
// redundancy against a Cloudflare-specific outage — abandoned 2026-08-18 when Koyeb cut off free
// signups for new accounts (acquired by Mistral AI), after the two Iranian hosting options tried
// first (ArvanCloud, Liara) both required payment (2026-08-18). The single-relay design below is what's actually deployed and working; the
// missing-afternoon/evening-notification bug that motivated the second relay in the first place
// was a separate Cloudflare cron-frequency issue, fixed in push-relay/wrangler.toml (3x/day cron).

// Fill in after deploying push-relay/ (see that directory's own README).
const PUSH_RELAY_URL = 'https://dashtan-push-relay.arman-basil.workers.dev';
const VAPID_PUBLIC_KEY = 'BIftCmpYAEDBxf-CH3N-lNMw2YpCfd-qhegUzPSwasWxL_iPHeu-MuQqZltyIOpAjvTpXnpZx31MwVZcbw89ESg';

// PushManager.subscribe() requires applicationServerKey as raw bytes, not the base64url string
// form the key is normally shared in. Standard conversion (same as every Web Push tutorial's
// urlBase64ToUint8Array helper) — no crypto happening here, just re-encoding.
function vapidKeyToBytes(base64url) {
  const padding = '='.repeat((4 - (base64url.length % 4)) % 4);
  const base64 = (base64url + padding).replace(/-/g, '+').replace(/_/g, '/');
  const raw = atob(base64);
  return Uint8Array.from([...raw].map(c => c.charCodeAt(0)));
}

// The one subscribe() option set, shared with sw.js's pushsubscriptionchange handler so a
// replacement subscription is created with exactly the key the relay signs with.
function pushSubscribeOptions() {
  return { userVisibleOnly: true, applicationServerKey: vapidKeyToBytes(VAPID_PUBLIC_KEY) };
}

// Registers one subscription with the relay. Returns true on a 2xx. Network errors resolve to
// false rather than throwing: every caller treats "relay unreachable" as "try again later".
async function registerWithRelay(subscription) {
  try {
    const res = await fetch(`${PUSH_RELAY_URL}/subscribe`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(subscription.toJSON())
    });
    return res.ok;
  } catch {
    return false;
  }
}

// Best-effort: the relay also prunes a dead endpoint on its own (404/410 from the push service).
async function unregisterFromRelay(endpoint) {
  await fetch(`${PUSH_RELAY_URL}/unsubscribe`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ endpoint })
  }).catch(() => {});
}

function isPushRelaySupported() {
  return 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
}

// Returns { ok: true } on success, or { ok: false, reason } — reason is a short machine-readable
// tag (not user-facing copy; NotificationSettings.jsx decides what to tell the user), since the
// caller needs to distinguish "permission denied" from "relay unreachable" from "unsupported".
async function subscribeToPushRelay() {
  if (!isPushRelaySupported()) return { ok: false, reason: 'unsupported' };

  if (Notification.permission !== 'granted') {
    const perm = await Notification.requestPermission();
    if (perm !== 'granted') return { ok: false, reason: 'permission-denied' };
  }

  let reg, subscription;
  try {
    reg = await navigator.serviceWorker.ready;
    subscription = await reg.pushManager.getSubscription();
    if (!subscription) {
      subscription = await reg.pushManager.subscribe(pushSubscribeOptions());
    }
  } catch {
    return { ok: false, reason: 'subscribe-failed' };
  }

  if (!(await registerWithRelay(subscription))) return { ok: false, reason: 'relay-unreachable' };
  return { ok: true };
}

async function unsubscribeFromPushRelay() {
  if (!isPushRelaySupported()) return { ok: true }; // nothing to undo
  try {
    const reg = await navigator.serviceWorker.ready;
    const subscription = await reg.pushManager.getSubscription();
    if (!subscription) return { ok: true };
    // Best-effort tell the relay first (so it doesn't keep holding the token) — proceed with the
    // local unsubscribe regardless of whether this succeeds, since local state is what actually
    // matters to the user and the relay will also prune a dead subscription on its own next
    // broadcast.
    await unregisterFromRelay(subscription.endpoint);
    await subscription.unsubscribe();
  } catch { /* nothing more we can do — leave state as-is rather than throw into the UI */ }
  return { ok: true };
}

export { isPushRelaySupported, subscribeToPushRelay, unsubscribeFromPushRelay, pushSubscribeOptions, registerWithRelay, unregisterFromRelay };
