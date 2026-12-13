// `enabledTabs` survives a backup/restore (added 2026-09-12).
//
// The gap this closes: `enabledTabs` was persisted from the day the optional-tab pool shipped, but
// was in NEITHER export payload (plaintext v2, encrypted v3) and not in extractProfileFields — both
// payloads were byte-identical to master. Restoring on a new phone silently reverted her tab layout
// to DEFAULT_ENABLED_TABS with no warning, the same class of failure as the six profile fields that
// shipped missing from backups on 2026-08-06.
//
// Worse than the data loss: engine.js's sanitizeEnabledTabs comment described a guard on a path
// that did not exist — "a backup written by a build that had `screening` cannot enable a tab this
// build does not have" — while no backup carried the field at all. These vectors are what make that
// sentence true rather than decorative.
const test = require('node:test');
const assert = require('node:assert/strict');
const esbuild = require('esbuild');
const { closeEsbuildSockets } = require('./test-harness-leak-fixes.cjs');

test.after(closeEsbuildSockets);

let M;
async function load() {
  if (M) return M;
  const entry = `
    import { extractProfileFields } from '../src/backupProfile.js';
    import { DEFAULT_ENABLED_TABS, OPTIONAL_TAB_IDS, MAX_OPTIONAL_TABS } from '../src/engine.js';
    globalThis.__m = { extractProfileFields, DEFAULT_ENABLED_TABS, OPTIONAL_TAB_IDS, MAX_OPTIONAL_TABS };
  `;
  const out = await esbuild.build({
    stdin: { contents: entry, resolveDir: process.cwd() + '/test', loader: 'js' },
    bundle: true, write: false, format: 'esm', platform: 'node', jsx: 'automatic',
    loader: { '.jsx': 'jsx', '.png': 'dataurl', '.webp': 'dataurl' },
  });
  await import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64'));
  M = globalThis.__m;
  return M;
}

test('extractProfileFields carries enabledTabs through a restore', async () => {
  const { extractProfileFields } = await load();
  // Negative control: deleting the enabledTabs line from extractProfileFields makes this undefined
  // and fails here — which is exactly the state the field shipped in.
  assert.deepEqual(extractProfileFields({ enabledTabs: ['screening'] }).enabledTabs, ['screening']);
});

test('a backup with no enabledTabs key leaves the device value alone', async () => {
  const { extractProfileFields } = await load();
  // `undefined` is the contract this whole module runs on (see its header): it tells saveAll to
  // keep what the device already has. A backup written before 2026-09-12 genuinely lacks the key,
  // and must not reset her tabs to the default on restore — an older file is not a statement that
  // she wants the defaults back.
  assert.equal('enabledTabs' in extractProfileFields({}), true,
    'the key is always present in the returned object — its VALUE is what signals "absent"');
  assert.equal(extractProfileFields({}).enabledTabs, undefined);
});

test('a restored tab this build cannot render is dropped, not enabled', async () => {
  const { extractProfileFields, OPTIONAL_TAB_IDS } = await load();
  // THE SENTENCE THAT HAD NO IMPLEMENTATION. sanitizeEnabledTabs has always claimed a backup
  // cannot enable a tab this build lacks; until the field reached the payload there was no backup
  // that could try. Now there is, so the claim is load-bearing and gets a vector.
  // 'wiki' is now one of those ids too: a backup from before 2026-11-03 restores without it.
  const restored = extractProfileFields({ enabledTabs: ['screening', 'wiki', 'timeMachine', 42, null] }).enabledTabs;
  assert.deepEqual(restored, ['screening'], 'unknown ids (the removed wiki tab included) and non-strings are dropped');
  for (const id of restored) assert.ok(OPTIONAL_TAB_IDS.includes(id));
});

test('an explicit empty array restores as a real choice, not as the default', async () => {
  const { extractProfileFields, DEFAULT_ENABLED_TABS } = await load();
  // She turned every optional tab off. That is a decision, and it is a DIFFERENT state from never
  // having set the field — which is why sanitizeEnabledTabs distinguishes null/undefined from [].
  // Collapsing the two would hand her back the Games tab she deliberately removed.
  assert.deepEqual(extractProfileFields({ enabledTabs: [] }).enabledTabs, []);
  assert.notDeepEqual([], [...DEFAULT_ENABLED_TABS], 'sanity: the default is non-empty, so these really are different states');
});

test('the cap survives a restore — an oversized backup cannot widen the nav bar', async () => {
  const { extractProfileFields, MAX_OPTIONAL_TABS } = await load();
  const restored = extractProfileFields({ enabledTabs: ['games', 'screening', 'games', 'someFutureTab', 'screening'] }).enabledTabs;
  assert.ok(restored.length <= MAX_OPTIONAL_TABS,
    'a hand-edited or future-build backup must not be able to exceed the two-slot pool');
});
