// Registers locale-bundle loaders for node tests.
//
// `i18n.js` deliberately declares NO loaders of its own (see its BUNDLE_LOADERS comment): the app
// registers `import()` ones in main.jsx and the service worker registers `fetch` ones in sw.js,
// because any dynamic import reachable from sw.js gets inlined into it by vite-plugin-pwa. Node
// tests are a third environment and need their own, or `ensureBundle` resolves false and every
// assertion about a non-Persian string quietly reads the Persian fallback instead — a test agreeing
// with a bug rather than catching one, which is exactly what happened when the bundles first went
// lazy.
//
// `import()` here, same as the app: node resolves the ESM modules directly and the JSON they wrap
// comes with them.
async function registerTestBundleLoaders(i18n) {
  i18n.registerBundleLoader('ar', () => import('../src/messages.ar.js').then(m => m.MESSAGES_AR));
  i18n.registerBundleLoader('ur', () => import('../src/messages.ur.js').then(m => m.MESSAGES_UR));
  i18n.registerBundleLoader('ps', () => import('../src/messages.ps.js').then(m => m.MESSAGES_PS));
  i18n.registerBundleLoader('en', () => import('../src/messages.en.js').then(m => m.MESSAGES_EN));
  i18n.registerBundleLoader('es', () => import('../src/messages.es.js').then(m => m.MESSAGES_ES));
  i18n.registerBundleLoader('fr', () => import('../src/messages.fr.js').then(m => m.MESSAGES_FR));
  i18n.registerBundleLoader('hy', () => import('../src/messages.hy.js').then(m => m.MESSAGES_HY));
}

module.exports = { registerTestBundleLoaders };
