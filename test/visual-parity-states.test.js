// The visual-parity tool's shared input (scripts/visual-parity.mjs, docs/VISUAL_PARITY.md).
// Cheap checks only: the tool itself needs Chromium and the Android SDK, so it never runs in `npm test`.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');
const KOTLIN = 'android-native/app/src/test/java/com/dashtan/nativeapp/VisualParityCaptureTest.kt';
const tool = () => import('../scripts/visual-parity.mjs');

test('every state in the fixture is valid (ids, dates, dataset, profile, panel, widget, step keys)', async () => {
  const { loadStates } = await tool();
  const states = loadStates();
  assert.ok(states.length > 0);
  // No days is a typo'd dataset, except the one dataset that is empty on purpose (Insights before anything is logged).
  for (const s of states) assert.ok(Object.keys(s.days).length > 0 || s.dataset === 'empty', `${s.id}: no days`);
});

test('a malformed state is refused, not drawn', async () => {
  const { loadStates, STATES_PATH } = await tool();
  const doc = JSON.parse(fs.readFileSync(path.join(ROOT, STATES_PATH), 'utf8'));
  const tmp = path.join(require('node:os').tmpdir(), 'vp-states-bad.json');
  for (const bad of [{ panel: 'nope' }, { date: '2026-12-01' }, { dataset: 'missing' }, { id: doc.states[0].id },
    { screen: 'app', steps: [{ tap: 'no.such.key' }] }, { screen: 'app', steps: [{ tap: 'app.tabs.data', wait: 5 }] },
    { screen: 'app', steps: [{ day: '2026-12-01' }] }, { screen: 'widget', widget: 'nope' },
    { screen: 'app', steps: [{ pick: 'jalaliPicker.aria.day' }] }, { screen: 'app', steps: [{ pick: 'jalaliPicker.aria.day', option: 0 }] },
    { screen: 'app', steps: [{ pick: 'no.such.key', option: 1 }] }, { screen: 'app', steps: [{ tap: 'jalaliPicker.aria.day', option: 1 }] }]) {
    const copy = structuredClone(doc);
    copy.states.push({ ...doc.states[0], id: 'bad-state', ...bad });
    fs.writeFileSync(tmp, JSON.stringify(copy));
    assert.throws(() => loadStates(tmp), /states\.json/, JSON.stringify(bad));
  }
});

test('a calendar step lands on the right month and day in her calendar system', async () => {
  const { calendarPosition } = await tool();
  // 2026-10-03 is 11 Mehr 1405; 2026-09-20 is 29 Shahrivar: one month back.
  assert.deepEqual(calendarPosition({ today: '2026-10-03', calSystem: 'jalali' }, '2026-09-20'), { monthsBack: 1, dayOfMonth: 29 });
  assert.deepEqual(calendarPosition({ today: '2026-10-03', calSystem: 'gregorian' }, '2026-09-20'), { monthsBack: 1, dayOfMonth: 20 });
  assert.deepEqual(calendarPosition({ today: '2026-10-03', calSystem: 'jalali' }, '2026-10-03'), { monthsBack: 0, dayOfMonth: 11 });
});

test('the Android capture reads every field of the resolved states the script hands it', async () => {
  const { androidStates, loadStates } = await tool();
  const src = fs.readFileSync(path.join(ROOT, KOTLIN), 'utf8');
  const gradle = fs.readFileSync(path.join(ROOT, 'android-native/app/build.gradle.kts'), 'utf8');
  assert.ok(src.includes('"dashtan.visualParityStates"') && gradle.includes('"dashtan.visualParityStates"') && gradle.includes('"visualParityStates"'),
    'the resolved-states path must travel -PvisualParityStates -> dashtan.visualParityStates -> the test');
  const keys = new Set(androidStates(loadStates()).flatMap(s => [...Object.keys(s), ...s.steps.flatMap(Object.keys)]));
  for (const k of keys) assert.ok(src.includes(`"${k}"`), `${KOTLIN} never reads "${k}": the two sides would draw different states`);
});

test('the output folder is gitignored', async () => {
  const { OUT_DIR } = await tool();
  const ignore = fs.readFileSync(path.join(ROOT, '.gitignore'), 'utf8').split('\n');
  assert.ok(ignore.includes(OUT_DIR + '/'), `${OUT_DIR}/ missing from .gitignore`);
});

test('every iOS launch argument the script emits is one the DEBUG build reads, with a value it accepts', async () => {
  const { iosLaunch, loadStates, IOS_UNREACHABLE } = await tool();
  const read = f => fs.readFileSync(path.join(ROOT, 'ios-native/Dashtan', f), 'utf8');
  const swift = ['UI/ContentView.swift', 'UI/NativeScreens.swift', 'Core/UITestLaunchHooks.swift'].map(read).join('\n');
  const tabs = /enum TabItem[^{]*\{\s*case ([^\n]+)/.exec(read('UI/ContentView.swift'))[1].split(',').map(x => x.trim());
  const cards = new Set([...read('UI/SettingsScreen.swift').matchAll(/(?:binding\(|s\.open = )"(\w+)"/g)].map(m => m[1]));
  const pages = new Set([...read('UI/ContentView.swift').matchAll(/headerPage == "(\w+)"/g)].map(m => m[1]));
  let reached = 0;
  for (const s of loadStates()) {
    const l = iosLaunch(s);
    if (l.why) { assert.ok(l.why.startsWith(IOS_UNREACHABLE) || l.why.startsWith('skipped'), `${s.id}: ${l.why}`); continue; }
    reached++;
    assert.deepEqual(l.args.slice(0, 2), ['-dashtanToday', s.today], `${s.id}: today must be pinned first`);
    for (let i = 0; i < l.args.length; i++) {
      const a = l.args[i];
      if (!a.startsWith('-dashtan')) continue;
      assert.ok(swift.includes(`"${a}"`), `${s.id}: ${a} is read nowhere in the iOS app`);
      const v = l.args[i + 1];
      if (a === '-dashtanOpenTab') assert.ok(tabs.includes(v), `${s.id}: no tab "${v}"`);
      if (a === '-dashtanSettingsCard') assert.ok(cards.has(v), `${s.id}: no Settings card "${v}"`);
      if (a === '-dashtanOpenPage') assert.ok(v === 'settings' || pages.has(v), `${s.id}: no header page "${v}"`);
    }
  }
  assert.ok(reached > 0, 'no state reaches iOS at all');
});

test('every state iosLaunch cannot reach goes to the XCUITest capture, with every field that test reads', async () => {
  const { iosLaunch, iosXcuiState, loadStates } = await tool();
  const SWIFT = 'ios-native/UITests/VisualParityCaptureTests.swift';
  const src = fs.readFileSync(path.join(ROOT, SWIFT), 'utf8');
  const script = fs.readFileSync(path.join(ROOT, 'scripts/visual-parity.mjs'), 'utf8');
  for (const v of ['DASHTAN_VP_STATES', 'DASHTAN_VP_OUT']) {
    assert.ok(src.includes(`"${v}"`) && script.includes(`TEST_RUNNER_${v}`), `${v} must travel TEST_RUNNER_${v} -> the test`);
  }
  // A first run reaches the app as an EMPTY vault variable: the hook must write nothing for it.
  assert.match(fs.readFileSync(path.join(ROOT, 'ios-native/Dashtan/Core/UITestLaunchHooks.swift'), 'utf8'), /if !doc\.isEmpty/);
  const tapped = loadStates().filter(s => iosLaunch(s).why).map(iosXcuiState);
  assert.ok(tapped.length > 0, 'no state needs XCUITest: then this route is dead code');
  const keys = new Set(tapped.flatMap(s => [...Object.keys(s), ...s.steps.flatMap(Object.keys)]));
  for (const k of keys) assert.ok(src.includes(`"${k}"`), `${SWIFT} never reads "${k}": the iOS side would draw a different state`);
  for (const s of tapped) {
    assert.deepEqual(s.args, ['-dashtanToday', s.args[1]], `${s.id}: only today is pinned; the rest is tapped`);
    for (const st of s.steps) if ('day' in st) assert.ok(Number.isInteger(st.monthsBack) && st.monthsBack >= 0, `${s.id}: ${JSON.stringify(st)}`);
  }
});
