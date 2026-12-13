// French locale messages bundle
//
// Audited for 100% placeholder parity with messages.fa.js / messages.en.js
// -----------------------------------------------------------------------------

// ⚠️ THE DATA MOVED TO `./messages/fr.json` ON 2026-09-12. The header above is the review record
// and is the reason this wrapper exists at all: JSON cannot carry a comment, and losing the clinical
// review status of a message bundle to a refactor would be a worse trade than any byte count.
//
// WHY THE SPLIT. `sw.js` reaches this file through `notifications.js`, and vite-plugin-pwa's
// injectManifest build hardcodes `output.inlineDynamicImports: true` — so every `import()` in the
// service worker's graph is inlined and all seven bundles ended up inside sw.js: 1.7 MB, ~9,000
// message keys, parsed on EVERY service-worker startup (every push, every periodic sync) on the
// low-end Android phones this app targets. A `?url` import of a JSON asset is the one thing that
// does not inline, which is why the data is JSON now.
//
// WHO READS WHICH. The app imports THIS module (`main.jsx`'s loaders, via `import()`), so the JSON
// is bundled into a per-locale chunk exactly as before and nothing about the app path changed.
// `sw.js` imports `./messages/fr.json?url` and fetches it, so the service worker carries no
// message data of its own beyond the Persian fallback. Each context downloads one copy; the two
// build outputs are not both shipped to the same client.
//
// Persian is deliberately NOT split: `messages.fa.js` is a static import because it is the
// synchronous `t()` fallback and has to be in memory before the first render.
// `with { type: 'json' }` is REQUIRED, not decorative: node's ESM loader refuses a JSON import
// without the attribute, so omitting it makes this module throw in the test environment while
// working perfectly under Vite — ensureBundle then resolves false and every assertion about a
// non-Persian string silently reads the Persian fallback. Caught exactly that way on 2026-09-12.
import MESSAGES from './messages/fr.json' with { type: 'json' };


export const MESSAGES_FR = MESSAGES;
