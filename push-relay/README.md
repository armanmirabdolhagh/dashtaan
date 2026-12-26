# Dashtaan push relay

A minimal Cloudflare Worker that wakes Dashtaan's service worker in the background so reminders
can arrive even when the app is fully closed. It stores nothing but opaque push-subscription
tokens — see `src/worker.js`'s header comment for the full design.

This is a **separate deployment** from the Dashtaan app itself. Surge (where the app is hosted)
can't run this — it's static-only. This lives on Cloudflare's free tier instead.

## One-time setup

You'll need a free Cloudflare account and Node installed.

```bash
cd push-relay
npm install
npx wrangler login          # opens a browser to authorize the CLI against your CF account
```

### 1. Create the KV namespace

```bash
npx wrangler kv namespace create SUBSCRIPTIONS
```

This prints something like:

```
kv_namespaces = [
  { binding = "SUBSCRIPTIONS", id = "a1b2c3d4..." }
]
```

Copy that `id` into `wrangler.toml`, replacing `REPLACE_WITH_YOUR_KV_NAMESPACE_ID`.

### 2. Set the secrets

Two values that must NOT be committed to git — `wrangler secret put` stores them encrypted on
Cloudflare's side, not in this repo.

**VAPID key pair.** Generate your own pair:

```bash
npx @pushforge/builder vapid
```

Store the **private** half (the JWK line) as a Worker secret, and put the **public** half in the
app's `src/pushRelay.js` (`VAPID_PUBLIC_KEY`). They must be the same pair: a mismatch fails
silently in some browsers. The public key currently in `src/pushRelay.js`
(`BIftCmpYAE…`) belongs to the official deployment; a self-hosted relay needs its own.

```bash
npx wrangler secret put VAPID_PRIVATE_KEY
# paste the private-key JSON line when prompted, then Enter
```

**Never commit a private key.** It belongs only in Cloudflare's secret store.

**Admin secret** — protects the manual test-trigger endpoint from strangers:

```bash
npx wrangler secret put ADMIN_SECRET
# paste a random string, e.g. the output of: openssl rand -hex 24
```

### 3. Deploy

```bash
npx wrangler deploy
```

This prints your Worker's URL, something like `https://dashtan-push-relay.<your-subdomain>.workers.dev`.
Copy it into `src/pushRelay.js`'s `PUSH_RELAY_URL` constant in the main app, then rebuild and
redeploy the app itself.

## Verifying it actually works — do this before trusting it

**`/subscribe` accepts only push-service endpoints** (`fcm.googleapis.com`, `web.push.apple.com`,
`*.push.services.mozilla.com`, `*.notify.windows.com`), with length caps;
`test/push-relay-subscribe.test.js` in the main repo holds it.

**Since 2026-12-23 `/subscribe` is rate-limited** (30 a minute per address, `[[ratelimits]]` in `wrangler.toml`). It needs wrangler
4.36 or newer and a **redeploy**. The address is only the limiter's key; the relay does not store it. Until the redeploy the old worker runs.

I can't test real push delivery from a sandboxed coding environment — it needs a real browser, a
real device, and your real Cloudflare account, none of which I have access to. Here's how to
confirm it yourself, end to end, in about two minutes:

1. Deploy everything above.
2. On your phone (or any Chrome/Edge/Firefox), open the installed Dashtaan PWA, go to Settings →
   تنظیم اعلان‌ها, and turn on the push-relay toggle. Grant the notification permission if
   asked. This subscribes your device and registers it with the Worker.
3. From your computer, trigger an immediate push (don't wait for the daily cron):
   ```bash
   curl -X POST https://<your-worker-url>/send-test \
     -H "X-Admin-Secret: <the ADMIN_SECRET you set above>"
   ```
4. Within a few seconds, a notification should appear on your phone — even if you've closed the
   app and the screen is off. If it does, delivery works end to end. If it doesn't, check:
   - `npx wrangler tail` (in this directory) while re-running the curl, to see the Worker's own
     logs and whether it thinks the send succeeded.
   - That you actually completed step 2 (no subscription stored = nothing to send to).
   - That the VAPID public key in `src/pushRelay.js` matches the private key you set as a secret
     — a mismatch fails silently from the push service's side in some browsers.

The `/send-test` response body reports `{sent, pruned, errors}` counts across every stored
subscription (useful once more than one device is subscribed) — `pruned` means the push service
told the Worker that subscription is dead (browser data cleared, etc.) and it was removed
automatically.

## Ongoing operation

Nothing to maintain day to day — the cron trigger in `wrangler.toml` (`0 5 * * *`, UTC) fires
automatically once deployed. `npx wrangler tail` shows live logs if you ever want to check it's
still running. Free tier limits (Workers requests, KV reads/writes) are far beyond what a
personal-scale subscriber count will ever approach.
