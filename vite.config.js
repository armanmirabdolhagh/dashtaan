import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'
import { fileURLToPath } from 'node:url'

// https://vite.dev/config/
// Strips the full Persian message bundle from the SERVICE-WORKER build only.
//
// `i18n.js` statically imports `messages.fa.js` because Persian is the synchronous t() fallback and
// has to be in memory before the first render. `sw.js` reaches i18n.js through notifications.js, so
// the worker inherited all 292 kB and re-parsed it on every push and every periodic background sync.
//
// Removing that import outright was measured and rejected: 68 of the 115 test files depend on the
// Persian fallback existing for free, and the app genuinely needs it eagerly. This plugin is the
// narrow alternative — vite-plugin-pwa runs a SEPARATE vite build for the service worker and accepts
// plugins for it via `buildPlugins.vite`, so the stub applies there and nowhere else. The app build
// and every test still see the real module.
//
// sw.js then registers the generated `messages.sw.fa.js` subset instead. If this plugin is removed,
// nothing breaks visibly — the worker just silently goes back to carrying 292 kB.
function stripFaBundleFromServiceWorker() {
  const STUB_ID = '\0dashtan:sw-empty-fa-bundle';
  let stubbed = 0;
  let active = false;
  return {
    name: 'dashtan:strip-fa-bundle-from-sw',
    enforce: 'pre',
    // Replaces vite-plugin-pwa's hardcoded `inlineDynamicImports: true` with its supported
    // equivalent, `codeSplitting: false` (2026-09-13).
    //
    // NOT just to silence the deprecation warning. vite-plugin-pwa 1.3.0 — the latest — sets
    // `output.inlineDynamicImports` directly in the service-worker build's inline config
    // (`dist/vite-build-*.js`), and its own types Omit `output` from user `rollupOptions`, so there
    // is no supported way to override it from outside. Rolldown warns on every build today and will
    // eventually REMOVE the option, at which point the injectManifest build breaks outright. Setting
    // the replacement here pre-empts that.
    //
    // The two are the same switch — rolldown's own deprecation notice says so — and the property it
    // controls is load-bearing: the service worker must be ONE file. `codeSplitting: false` is set
    // unconditionally rather than only when the old key is present, so that an upstream release
    // which drops `inlineDynamicImports` without replacing it cannot silently start splitting the
    // worker into chunks.
    config(cfg) {
      const output = cfg?.build?.rollupOptions?.output;
      if (!output || Array.isArray(output)) {
        throw new Error(
          '[dashtan] the service-worker build config no longer has a single ' +
          'build.rollupOptions.output object. vite-plugin-pwa has changed shape — re-check how it ' +
          'keeps the worker to one file before assuming this still works.');
      }
      delete output.inlineDynamicImports;
      output.codeSplitting = false;
    },
    buildStart() {
      active = true;
    },
    resolveId(source) {
      // Deliberately matched on the SPECIFIER ALONE, not on the importer.
      //
      // The first version of this also required `importer` to end in `/src/i18n.js`. It never
      // fired, the build succeeded, and sw.mjs silently grew from 530 kB to 567 kB — it shipped the
      // full bundle AND the subset. Nothing failed; the only symptom was a number in a build log.
      // Matching the specifier is enough: `messages.fa.js` has exactly one importer in the service
      // worker's graph, and the far worse outcome is the one we already had.
      //
      // `messages.sw.fa.js` does NOT match — that path ends in `messages.sw.fa.js`, and this
      // pattern requires a separator immediately before `messages.fa.js`.
      if (/(^|[/\\])messages\.fa\.js$/.test(source)) {
        stubbed += 1;
        return STUB_ID;
      }
      return null;
    },
    load(id) {
      // `undefined`, not `{}`: i18n.js's BUNDLES must end up with NO `fa` key at all, so
      // ensureBundle and t() see it as absent rather than as a present-but-empty bundle.
      if (id === STUB_ID) return 'export const MESSAGES_FA = undefined;\n';
      return null;
    },
    buildEnd(error) {
      if (error) return;
      // FAIL THE BUILD rather than ship two copies. This is the guard that was missing the first
      // time: a stub that quietly does nothing is indistinguishable from a working one except by
      // reading sw.mjs's size, and the whole point of the change is that nobody should have to.
      if (!active) {
        throw new Error(
          '[dashtan] the service-worker fa-stub plugin was never started. vite-plugin-pwa did not ' +
          'pass `buildPlugins.vite` to the service-worker build — check that option name against ' +
          'the installed version before trusting any sw.js size.');
      }
      if (stubbed === 0) {
        throw new Error(
          '[dashtan] the service-worker fa-stub plugin ran but never matched messages.fa.js, so ' +
          'sw.js would ship the FULL 292 kB Persian bundle alongside the generated subset — ' +
          'larger than before the optimisation, with no visible symptom. Fix the matcher in ' +
          'vite.config.js; do not delete this check.');
      }
    },
  };
}

// Serves the generated Persian BOOT SUBSET to i18n.js in the APP build (2026-11-16).
//
// i18n.js statically imports `messages.fa.js` because Persian is the synchronous t() fallback, and
// that put all 74 kB gzip of it on the first-paint critical path: Lighthouse's LCP element on the
// onboarding screen is React-rendered text, so the screen could not paint until every Persian
// string had downloaded, though onboarding uses about 150 of the 2,300+. This resolves that ONE
// import, from that ONE file, to `messages.fa.boot.js` (generated by scripts/build-sw-messages.cjs);
// main.jsx's own `import('./messages.fa.js')` is not from i18n.js, so it still gets the real file,
// as a separate chunk loaded after first paint. Measured on the onboarding screen, devtools
// throttling, three runs each: LCP 3.5–3.6 s before, 3.1–3.2 s after (the PWA web.dev audit).
//
// Same pattern as the service-worker stub above, for the same reason: 68+ test files depend on the
// full Persian fallback existing for free, and they never run this plugin, so they keep it.
// It does NOT apply to the service-worker build, which is a separate vite build with its own plugin
// list (`buildPlugins.vite`, below); there, the stub keeps resolving the import to `undefined`.
//
// Self-check, failing the BUILD because the failure is otherwise silent: never matched means the
// import moved or the matcher broke, and the full bundle is back on the critical path with no
// symptom except a slower first screen. That the full bundle is not STATICALLY reachable from the
// entry by some other import is guardFirstPaint's job, below.
function serveFaBootSubsetToTheApp() {
  const BOOT = fileURLToPath(new URL('./src/messages.fa.boot.js', import.meta.url));
  let served = 0;
  return {
    name: 'dashtan:serve-fa-boot-subset-to-the-app',
    enforce: 'pre',
    resolveId(source, importer) {
      if (!/(^|[/\\])messages\.fa\.js$/.test(source)) return null;
      if (!importer || !/[\\/]src[\\/]i18n\.js$/.test(importer.split('?')[0])) return null;
      served += 1;
      return BOOT;
    },
    buildEnd(error) {
      if (error) return;
      if (served === 0) {
        throw new Error(
          '[dashtan] serveFaBootSubsetToTheApp never matched i18n.js\'s import of messages.fa.js, so ' +
          'the full Persian bundle is back on the first-paint critical path. Fix the matcher in ' +
          'vite.config.js; do not delete this check.');
      }
    },
  };
}

// Fails the BUILD when a module that must not delay the first screen is statically reachable from
// the entry (2026-11-17). Everything first paint needs is fetched before anything renders, so one
// stray static import — a helper pulled out of components.jsx, a constant from engine.js — silently
// puts tens of kB back in front of the onboarding screen, and the only symptom is a slower first
// visit. Measured, and recorded with the reason each module is here: the PWA web.dev audit,
// fourth and fifth passes. If this fires, import from the small module the build log names instead
// (pickers.jsx, installPrompt.jsx, icon-base.jsx, onboardingFlow.js), or move the piece you need
// into one; do not shrink this list to make the build pass.
const NOT_ON_FIRST_PAINT = [
  ['messages.fa.js', 'the full Persian bundle; i18n.js gets the boot subset, main.jsx loads the rest'],
  ['App.jsx', 'Root.jsx draws first-run onboarding without it and loads it beside'],
  ['components.jsx', 'its first-run pieces live in pickers.jsx and installPrompt.jsx'],
  ['engine.js', 'onboarding uses onboardingFlow.js, which does not import it'],
  ['icons.jsx', 'the first screen\'s icons live in icon-base.jsx'],
  ['content.fa.js', 'content loaders are registered when App.jsx arrives (main.jsx)'],
];
function guardFirstPaint() {
  return {
    name: 'dashtan:guard-first-paint',
    generateBundle(_options, bundle) {
      const chunks = Object.values(bundle).filter(c => c.type === 'chunk');
      const byName = new Map(chunks.map(c => [c.fileName, c]));
      const stack = chunks.filter(c => c.isEntry).map(c => c.fileName);
      const seen = new Set();
      while (stack.length) {
        const name = stack.pop();
        if (seen.has(name)) continue;
        seen.add(name);
        const chunk = byName.get(name);
        if (!chunk) continue;
        for (const id of chunk.moduleIds || Object.keys(chunk.modules || {})) {
          const hit = NOT_ON_FIRST_PAINT.find(([file]) => id.split('?')[0].endsWith(`/src/${file}`) || id.split('?')[0].endsWith(`\\src\\${file}`));
          if (hit) {
            throw new Error(
              `[dashtan] src/${hit[0]} is statically reachable from the entry (chunk ${name}), so it ` +
              `delays the first screen. Why it must not be: ${hit[1]}. Find the new static import ` +
              'and point it at the small module instead.');
          }
        }
        stack.push(...chunk.imports);
      }
    },
  };
}

export default defineConfig({
  build: {
    rollupOptions: {
      output: {
        // Groups exist for READABILITY, not for bytes (2026-09-13; a second added 2026-09-26).
        //
        // Rolldown names an automatically-created shared chunk after whichever module it happens to
        // pick, and it picked `icons.jsx`. The result was a build log line reading
        // `assets/icons-*.js  270.03 kB` for a chunk that is react + jsx-runtime + the 292 kB
        // Persian message bundle, and whose namesake `icons.jsx` is 33 kB of SVG containing no
        // Persian at all. That line cost a review pass real time: "the icon set is bloated" is the
        // obvious reading and it is wrong. Counting Persian characters out of `dist/` is what
        // actually found it.
        //
        // Splitting `messages.fa.js` into a chunk named after itself changed NO loading behaviour
        // when it was added. Since 2026-11-16 the chunk is no longer in the entry graph at all —
        // i18n.js gets the boot subset (serveFaBootSubsetToTheApp, above) and main.jsx loads this
        // chunk after first paint — and the name is what lets the build log show that.
        // `codeSplitting`, not `advancedChunks` — rolldown deprecated the latter and warns on
        // every build; the two take the same `groups` shape.
        codeSplitting: {
          groups: [
            { name: 'messages-fa', test: /[\\/]src[\\/]messages\.fa\.js$/ },
            // Second group, same readability reason (2026-09-26). Adding breastCheck/breastCheck.js —
            // imported by the entry AND by lazy chunks — made rolldown regroup the shared modules
            // and name the chunk holding engine.js + date-core.js `breastCheck-*.js` (44 kB, almost
            // none of it breast-check code). Naming the engine after itself keeps the build log
            // honest; the bytes and their loading are unchanged (still modulepreloaded).
            { name: 'date-core', test: /[\\/]src[\\/]date-core\.js$/ },
            { name: 'engine', test: /[\\/]src[\\/]engine\.js$/ },
            // Third group, 2026-09-29 — and unlike the two above, this one is for CACHING, not just the
            // log. react + react-dom + scheduler were ~211 kB inside `index-*.js` (react-dom alone
            // 207 kB, measured from the sourcemap), with React core itself filed under the misnamed
            // `icons-*.js`. That tipped the entry over Vite's 500 kB warning (550.47 kB). Same bytes,
            // same modulepreload, same precache — but the vendor chunk's hash now changes only when
            // React is upgraded, so an app update no longer re-downloads 207 kB of unchanged
            // react-dom to every install. Do NOT answer a future 500 kB warning by raising
            // `chunkSizeWarningLimit`; see the PWA web.dev audit for what the entry holds.
            { name: 'react-vendor', test: /[\\/]node_modules[\\/](react|react-dom|scheduler)[\\/]/ },
          ],
        },
      },
    },
  },
  plugins: [
    serveFaBootSubsetToTheApp(),
    guardFirstPaint(),
    react(),
    VitePWA({
      // Keep Dashtan's own service worker (push/local-notification handlers); the plugin only
      // injects the precache manifest for the content-hashed build output into it.
      strategies: 'injectManifest',
      srcDir: 'src',
      filename: 'sw.js',
      // We register the SW manually in main.jsx, and we ship our own public/manifest.json.
      injectRegister: null,
      manifest: false,
      injectManifest: {
        // Precache the built app shell + hashed JS/CSS + bundled fonts + icons.
        globPatterns: ['**/*.{js,css,html,woff2,png,svg,json}'],
        // ...but NOT the per-locale article, instrument and message data (2026-08-30, extended
        // 2026-09-12). Same rule three times over: a chunk that exists once per locale, of which
        // any one user reads exactly one, must not be precached seven times over for everyone.
        // Precaching is paid by every install on a slow or filtered connection — which is most of
        // this app's users — including the majority who never turn the Wiki or Screening tab on,
        // since both are off by default.
        //
        // ⚠️ The figure this comment used to quote ("from 1732 KiB to 2229 KiB") was measured on
        // 2026-08-30 and was 62% low by 2026-09-12, because six locales landed in between and the
        // message bundles were still eagerly imported. Re-measured on 2026-09-12 against master:
        // master builds 35 entries / 1282 KiB, and this branch had reached 43 entries / 3309 KiB
        // before the three exclusions below and i18n.js's lazy BUNDLE_LOADERS. Treat any number in
        // this comment as of its date, not as current — this one has now been wrong once.
        //
        // The cost of excluding them is honest and small: a locale's wiki/screening/message data is
        // not available offline until she opens it once. After that the runtime rule below keeps it
        // cached, so it works offline from then on — and only the locale she actually reads is ever
        // fetched. Persian is the exception by design: it is the fallback bundle, so its own chunk
        // (`messages-fa-*.js`, which `messages.??-*.js` does not match) IS precached — since
        // 2026-11-16 it loads after first paint, but a returning user offline still needs it.
        // The trailing entry is the service worker's own copy of the message bundles, emitted as
        // JSON assets by sw.js's `?url` imports (see that file). Precaching them would ship all six
        // locales to every install a second time, which is the opposite of what splitting them was
        // for. The SW's loader caches the one locale she uses itself (`src/swJsonLoader.js` —
        // the runtime rule never sees a worker's own fetch, which this comment used to rely on).
        // `**/assets/quotes.??-*.json` (2026-10-06) is the same thing for the worker's daily-quote
        // pools (`scripts/build-sw-quotes.cjs`).
        // `**/assets/pose-*.png` added 2026-09-13: five images, 311 KiB of a 1,908 KiB manifest,
        // for ONE screen (YogaFlow) inside the lazily-loaded Games tab. Became `pose-*.webp` on
        // 2026-10-06 (new illustrations, about a quarter of the bytes); still excluded, because a
        // smaller cost for one screen most users never open is still a cost paid at install.
        //
        // `**/content.??-*.js` added the same day, and it is the SECOND half of that change --
        // recorded because the first half looked complete and was not. Making content.jsx lazy
        // split the six non-Persian prose modules out of `components-*.js` (415.93 -> 216.64 kB,
        // measured), which fixed the FIRST-PAINT cost. It did nothing for the INSTALL cost: the
        // six new chunks simply moved from inside a precached chunk to being six precached
        // chunks, 199.75 kB either way. Code-splitting and precache exclusion are two separate
        // decisions and a chunk boundary is not an exclusion -- exactly the point the wiki and
        // message exclusions above already make, one file at a time.
        // Runtime CacheFirst rules in sw.js keep both offline-available after first use.
        //
        // `**/breastGuide.{ar,ur,ps,en,es,fr}-*.js` added 2026-09-26: the breast self-check guide,
        // one chunk per locale, same rule as the others -- EXCEPT Persian, which is deliberately
        // left IN the precache. It is one ~9 kB chunk, and it means the majority user has the guide
        // offline from install instead of only after she first opens the page online.
        //
        // `**/char-tap.*.js` added 2026-11-23: the Calendar mascot's tap-sequence drawings (she sits on
        // the 3rd tap, goes deadpan on the 4th), one small chunk each. Her DAILY looks (`char.*.js`)
        // stay precached, because she is on the first screen offline too; the tap drawings are a
        // hidden extra, so install time does not pay for them. Until one has loaded once, that tap
        // plays the ordinary jump instead (NarengiMascot.jsx).
        globIgnores: ['**/char-tap.*.js', '**/wiki.??-*.js', '**/screening.??-*.js', '**/messages.??-*.js', '**/assets/{ar,ur,ps,en,es,fr,hy}-*.json', '**/assets/pose-*.webp', '**/assets/quotes.??-*.json', '**/content.??-*.js', '**/breastGuide.{ar,ur,ps,en,es,fr,hy}-*.js'],
        // ⚠️ `buildPlugins` MUST be nested here, inside `injectManifest` — NOT at the VitePWA top
        // level (2026-09-13). vite-plugin-pwa destructures it from `options.injectManifest`, and an
        // unknown key at the top level is silently discarded: no warning, no error, the build
        // succeeds and the plugin below simply never runs. That is exactly what happened, and it is
        // why sw.mjs sat at 567 kB — the full Persian bundle AND the generated subset — through two
        // green builds. The plugin's own "did I fire?" throws cannot catch this case, because a
        // plugin that is never registered never gets to report anything;
        // `test/sw-messages-subset.test.js` asserts this nesting structurally instead.
        buildPlugins: { vite: [stripFaBundleFromServiceWorker()] },
      },
      // Set enabled: true if you want the SW active during `npm run dev` too.
      devOptions: { enabled: false },
    }),
  ],
})
