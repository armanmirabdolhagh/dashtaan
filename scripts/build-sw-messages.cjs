#!/usr/bin/env node
/* Generates `src/messages.sw.fa.js` — the Persian message keys the SERVICE WORKER can reach.
 *
 * WHY THIS EXISTS. `sw.js` used to carry the whole 292 kB Persian bundle, because `i18n.js`
 * statically imports it as the synchronous t() fallback and sw.js reaches i18n.js through
 * notifications.js. That is 1,862 keys re-parsed on EVERY service-worker startup — every push,
 * every periodic background sync — on the low-end Android phones this app targets, to render a
 * notification that uses about 240 of them.
 *
 * WHY A SUBSET AND NOT A FETCH. The obvious alternative was to `?url`-fetch `messages/fa.json` the
 * way the other six locales already do. Rejected: Persian is the FALLBACK, so a cache miss on a
 * phone that is offline would render raw keys («notif.periodAlert.title») on the lock screen of the
 * majority user. A static subset cannot fail to load. It costs this generator and its guard test;
 * that is the trade.
 *
 * HOW THE KEY SET IS DERIVED, and why it is safe. Walk the module graph from `src/sw.js`, drop the
 * per-locale DATA bundles (`messages.??.js` / `content.??.js` — a bundle's own keys match
 * themselves and would pull in all 1,862), then take EVERY string literal in the remaining CODE
 * modules that is a real key in MESSAGES_FA, plus that key's plural-category variants.
 *
 * That over-includes and never under-includes, which is the direction that matters — an extra key
 * costs bytes, a missing one renders raw text at someone. It is COMPLETE because of a rule this
 * repo already enforces elsewhere: message keys must be static string literals, never templated
 * (`test/i18n.test.js`'s scanner depends on the same property). A key the worker can reach must
 * therefore appear as a literal in one of these files.
 *
 * A hand-written "just the notif.* keys" list was tried first and was already wrong:
 * `content.jsx`'s REGULARITY_LABELS holds its keys under plain names (`irregular:`), not a `*Key`
 * suffix, so a scanner looking for t() calls and `*Key` properties missed four live keys. Hence the
 * blunt rule above.
 *
 * SECOND OUTPUT (2026-11-16): `src/messages.fa.boot.js`, the Persian keys the FIRST-RUN screen can
 * reach before the full bundle has loaded. The app build (not the tests, not the service worker)
 * swaps it in for messages.fa.js wherever i18n.js imports it — vite.config.js's
 * `serveFaBootSubsetToTheApp` — so the 74 kB gzip full bundle leaves the first-paint critical path
 * and loads as its own chunk instead (main.jsx registers the loader). App.jsx holds every onboarded
 * screen on the splash until it has landed, so ONLY the onboarding branch ever renders from this
 * subset. Its key set is derived differently from the worker's, because a whole-module walk from
 * main.jsx reaches App.jsx and components.jsx and would keep two thirds of the bundle:
 *   1. every key literal in App.jsx and main.jsx (App's effects run during onboarding too);
 *   2. everything REACHABLE, binding by binding, from App.jsx's `if(!onboarded) return …` branch
 *      and from ErrorBoundary.jsx's exports — a function's body, then whatever top-level function,
 *      constant or import it names, across files. Unreached functions in the same file are skipped,
 *      which is the whole saving (Onboarding needs JalaliPicker from components.jsx, not the other
 *      hundred components in it);
 *   3. any key passed to t()/tParts() at MODULE scope anywhere in the app's static graph — that
 *      runs at import time, before the full bundle can exist.
 * Same direction of error as the worker's set: it over-includes. An under-include renders a raw key
 * on the onboarding screen until the full bundle lands; test/boot-messages.test.js walks every
 * life-stage branch with only this subset loaded and fails on any.
 *
 * Run: node scripts/build-sw-messages.cjs        (writes BOTH files)
 * Verified by: test/sw-messages-subset.test.js and test/boot-messages.test.js (each regenerates
 * and diffs — neither file can go stale). `--check` / `--check-boot` print one file to stdout.
 */
const fs = require('fs');
const path = require('path');
const { parse } = require('@babel/parser');
const traverse = require('@babel/traverse').default;

const ROOT = path.resolve(__dirname, '..');
const ENTRY = 'src/sw.js';
const OUT = 'src/messages.sw.fa.js';
const APP_ENTRY = 'src/main.jsx';
const BOOT_OUT = 'src/messages.fa.boot.js';
// Files whose every key literal is kept (point 1 of the header).
const BOOT_LITERAL_FILES = ['src/App.jsx', 'src/main.jsx'];
// Files whose every export is a reachability root (point 2).
// Root.jsx (2026-11-17) draws a clean first run's onboarding before App.jsx has loaded, so the
// strings that screen reaches have to be here even if App's own onboarding branch stopped using them.
const BOOT_EXPORT_ROOTS = ['src/ErrorBoundary.jsx', 'src/Root.jsx'];
// The marker i18n.js reads to know Persian is not complete yet. Symbol.for, so the boot file and
// i18n.js agree without either importing the other.
const BOOT_MARKER = 'dashtanFaBootSubset';
// Per-locale data bundles: their own key literals would match themselves. The two GENERATED
// subsets count too (2026-11-16): sw.js imports messages.sw.fa.js, so the walk used to read the
// previous output as code, and every key ever copied into it kept itself alive after its last real
// use was deleted (found when the orphan guard stopped counting the subsets as call sites).
const DATA_BUNDLE = /(?:^|\/)(?:messages|content)\.(?:[a-z]{2}|sw\.fa|fa\.boot)\.js$/;
const PLURAL_CATEGORIES = ['zero', 'one', 'two', 'few', 'many', 'other'];

function resolveImport(fromFile, spec) {
  if (!spec.startsWith('.')) return null;
  const base = path.normalize(path.join(path.dirname(fromFile), spec.split('?')[0]));
  for (const cand of [base, base + '.js', base + '.jsx']) {
    if (fs.existsSync(path.join(ROOT, cand)) && fs.statSync(path.join(ROOT, cand)).isFile()) return cand;
  }
  return null;
}

function parseFile(rel) {
  try {
    return parse(fs.readFileSync(path.join(ROOT, rel), 'utf8'), { sourceType: 'module', plugins: ['jsx'] });
  } catch { return null; }
}

/** Every `.js`/`.jsx` module statically reachable from sw.js. */
function moduleGraph(entry) {
  const seen = new Set();
  const stack = [entry];
  while (stack.length) {
    const file = stack.pop();
    if (seen.has(file) || !/\.(js|jsx)$/.test(file)) continue;
    seen.add(file);
    const ast = parseFile(file);
    if (!ast) continue;
    for (const node of ast.program.body) {
      let spec = null;
      if (node.type === 'ImportDeclaration') spec = node.source.value;
      if ((node.type === 'ExportNamedDeclaration' || node.type === 'ExportAllDeclaration') && node.source) spec = node.source.value;
      if (!spec) continue;
      const resolved = resolveImport(file, spec);
      if (resolved) stack.push(resolved);
    }
  }
  return seen;
}

// A literal is a key if the bundle has it, and it brings its plural-category variants along.
function addKey(keys, messages, value) {
  if (Object.hasOwn(messages, value)) keys.add(value);
  for (const cat of PLURAL_CATEGORIES) {
    if (Object.hasOwn(messages, `${value}.${cat}`)) keys.add(`${value}.${cat}`);
  }
}

function collectKeys(codeModules, messages) {
  const keys = new Set();
  for (const file of codeModules) {
    const ast = parseFile(file);
    if (!ast) continue;
    traverse(ast, { StringLiteral(p) { addKey(keys, messages, p.node.value); } });
  }
  return keys;
}

// ---- Boot subset: binding-level reachability (header, point 2) ----------------------------------

const programs = new Map();
/** The Program path of a file, parsed and scoped once. */
function programOf(file) {
  if (!programs.has(file)) {
    const ast = parseFile(file);
    let program = null;
    if (ast) traverse(ast, { Program(p) { program = p; p.stop(); } });
    programs.set(file, program);
  }
  return programs.get(file);
}

/** exported name -> { local } | { from, imported } for one file. */
function exportsOf(file) {
  const program = programOf(file);
  const map = new Map();
  if (!program) return map;
  for (const node of program.node.body) {
    if (node.type === 'ExportDefaultDeclaration') {
      const d = node.declaration;
      map.set('default', { local: d.id ? d.id.name : (d.type === 'Identifier' ? d.name : null), node: d });
    }
    if (node.type !== 'ExportNamedDeclaration') continue;
    const from = node.source ? resolveImport(file, node.source.value) : null;
    if (node.declaration) {
      const d = node.declaration;
      if (d.id) map.set(d.id.name, { local: d.id.name });
      for (const v of d.declarations || []) if (v.id.type === 'Identifier') map.set(v.id.name, { local: v.id.name });
    }
    for (const sp of node.specifiers || []) {
      const exported = sp.exported.name || sp.exported.value;
      if (from) map.set(exported, { from, imported: sp.local.name });
      else map.set(exported, { local: sp.local.name });
    }
  }
  return map;
}

function reachBoot(messages, roots) {
  const keys = new Set();
  const seen = new Set();
  const queue = [...roots];
  const visitPath = (file, path) => {
    path.traverse({
      StringLiteral(p) { addKey(keys, messages, p.node.value); },
      'Identifier|JSXIdentifier'(p) {
        if (!p.isReferencedIdentifier()) return;
        const binding = p.scope.getBinding(p.node.name);
        if (binding && binding.scope.block.type === 'Program') queue.push({ file, name: p.node.name });
      },
    });
  };
  while (queue.length) {
    const { file, name, path } = queue.shift();
    if (DATA_BUNDLE.test(file) || /(?:^|\/)messages\.fa\.boot\.js$/.test(file)) continue;
    if (path) { visitPath(file, path); continue; }
    const id = `${file}#${name}`;
    if (seen.has(id)) continue;
    seen.add(id);
    const program = programOf(file);
    if (!program) continue;
    const binding = program.scope.getBinding(name);
    if (!binding) {
      // Not a local name: an export re-exported from elsewhere, or an anonymous default.
      const ex = exportsOf(file).get(name);
      if (ex && ex.from) queue.push({ file: ex.from, name: ex.imported });
      continue;
    }
    const decl = binding.path;
    if (decl.isImportSpecifier() || decl.isImportDefaultSpecifier() || decl.isImportNamespaceSpecifier()) {
      const target = resolveImport(file, decl.parent.source.value);
      if (!target) continue;
      if (decl.isImportNamespaceSpecifier()) {
        for (const exported of exportsOf(target).keys()) queue.push({ file: target, name: exported });
      } else {
        const imported = decl.isImportDefaultSpecifier() ? 'default' : (decl.node.imported.name || decl.node.imported.value);
        const ex = exportsOf(target).get(imported);
        if (ex && ex.from) queue.push({ file: ex.from, name: ex.imported });
        else if (ex && ex.local) queue.push({ file: target, name: ex.local });
      }
      continue;
    }
    visitPath(file, decl);
  }
  return keys;
}

/** App.jsx's first-run branch: the one `if(!onboarded) return …`. Exactly one, or the anchor moved. */
function onboardingBranch() {
  const program = programOf('src/App.jsx');
  const found = [];
  program.traverse({
    IfStatement(p) {
      const test = p.node.test;
      if (test.type === 'UnaryExpression' && test.operator === '!' &&
          test.argument.type === 'Identifier' && test.argument.name === 'onboarded' &&
          p.get('consequent').isReturnStatement()) found.push(p.get('consequent'));
    },
  });
  if (found.length !== 1) {
    throw new Error(`expected exactly one \`if(!onboarded) return …\` in src/App.jsx, found ${found.length}. ` +
      'The boot subset is derived from that branch; re-point BOOT roots in this script.');
  }
  return found[0];
}

/** Keys passed to t()/tParts() outside any function — evaluated at import time (header, point 3). */
function moduleScopeKeys(files, messages) {
  const keys = new Set();
  for (const file of files) {
    const program = programOf(file);
    if (!program) continue;
    program.traverse({
      CallExpression(p) {
        const callee = p.node.callee;
        if (callee.type !== 'Identifier' || !['t', 'tParts'].includes(callee.name)) return;
        if (p.getFunctionParent()) return;
        const arg = p.node.arguments[0];
        if (arg && arg.type === 'StringLiteral') addKey(keys, messages, arg.value);
      },
    });
  }
  return keys;
}

function bootKeys(messages) {
  const keys = collectKeys(BOOT_LITERAL_FILES, messages);
  const roots = [{ file: 'src/App.jsx', path: onboardingBranch() }];
  for (const file of BOOT_EXPORT_ROOTS) for (const name of exportsOf(file).keys()) roots.push({ file, name });
  for (const k of reachBoot(messages, roots)) keys.add(k);
  const appCode = [...moduleGraph(APP_ENTRY)].filter(f => !DATA_BUNDLE.test(f));
  for (const k of moduleScopeKeys(appCode, messages)) keys.add(k);
  return keys;
}

function render(subset, stats) {
  const body = Object.keys(subset).sort()
    .map(k => `  ${JSON.stringify(k)}: ${JSON.stringify(subset[k])},`).join('\n');
  return `// GENERATED FILE — DO NOT EDIT BY HAND.
// Run \`node scripts/build-sw-messages.cjs\` to regenerate; \`test/sw-messages-subset.test.js\`
// fails if this file and that script disagree, so an edit here is reverted by CI, not merged.
//
// The Persian message keys reachable from \`src/sw.js\`: ${stats.keys} of ${stats.total} keys in
// messages.fa.js. The service worker registers this instead of the full bundle, which it used to
// carry and re-parse on every push and every periodic background sync. Persian is the t() FALLBACK,
// so this is deliberately a STATIC import and not a fetch — a cache miss on an offline phone would
// otherwise render raw keys on the majority user's lock screen. See the generator's header for the
// full reasoning and for why the key set is derived bluntly rather than hand-listed.
//
// Copy is moved VERBATIM from messages.fa.js. This file introduces no new strings and changes no
// review status; it is a projection of that file, not a second source of truth.

export const SW_MESSAGES_FA = {
${body}
};
`;
}

function renderBoot(subset, stats) {
  const body = Object.keys(subset).sort()
    .map(k => `  ${JSON.stringify(k)}: ${JSON.stringify(subset[k])},`).join('\n');
  return `// GENERATED FILE — DO NOT EDIT BY HAND.
// Run \`node scripts/build-sw-messages.cjs\` to regenerate; \`test/boot-messages.test.js\` fails if
// this file and that script disagree.
//
// The Persian keys the FIRST-RUN (onboarding) screen can reach: ${stats.keys} of ${stats.total} keys in
// messages.fa.js. The APP build serves this in place of messages.fa.js to i18n.js
// (vite.config.js, serveFaBootSubsetToTheApp), so the full bundle is not on the first-paint
// critical path; main.jsx loads it as its own chunk right after. Tests and the service worker never
// see this file. The marker symbol tells i18n.js that Persian is incomplete until that load lands,
// and App.jsx keeps every onboarded screen on the splash until it has.
//
// Copy is moved VERBATIM from messages.fa.js. A projection, not a second source of truth.

export const MESSAGES_FA = Object.defineProperty({
${body}
}, Symbol.for(${JSON.stringify(BOOT_MARKER)}), { value: true });
`;
}

function subsetOf(messages, keys) {
  const subset = {};
  for (const k of [...keys].sort()) subset[k] = messages[k];
  return subset;
}

async function main() {
  const { MESSAGES_FA } = await import('../src/messages.fa.js');
  const total = Object.keys(MESSAGES_FA).length;
  const graph = moduleGraph(ENTRY);
  const code = [...graph].filter(f => !DATA_BUNDLE.test(f)).sort();
  const keys = collectKeys(code, MESSAGES_FA);
  const out = render(subsetOf(MESSAGES_FA, keys), { keys: keys.size, total });
  if (process.argv.includes('--check')) { process.stdout.write(out); return; }
  const boot = bootKeys(MESSAGES_FA);
  const bootOut = renderBoot(subsetOf(MESSAGES_FA, boot), { keys: boot.size, total });
  if (process.argv.includes('--check-boot')) { process.stdout.write(bootOut); return; }
  fs.writeFileSync(path.join(ROOT, OUT), out);
  fs.writeFileSync(path.join(ROOT, BOOT_OUT), bootOut);
  const kb = text => (Buffer.byteLength(text, 'utf8') / 1024).toFixed(1);
  process.stdout.write(`${OUT}: ${keys.size}/${total} keys from ${code.length} code modules (${kb(out)} kB)\n` +
    `${BOOT_OUT}: ${boot.size}/${total} keys (${kb(bootOut)} kB)\n`);
}

main().catch(e => { console.error(e); process.exitCode = 1; });
