// Android home-screen widgets: a period word reaches the home screen only with the detail she turned
// on (2026-11-14; the Android parity audit "Android widgets"). Source-reading, because the widgets
// are Kotlin and XML that no JS test can render; anchors are checked to match before each assertion.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const RES = path.join(__dirname, '..', 'android-native', 'app', 'src', 'main', 'res');
const KT = path.join(__dirname, '..', 'android-native', 'app', 'src', 'main', 'java', 'com', 'dashtan',
  'nativeapp', 'notifications', 'NativeAndroidCapabilities.kt');
const read = p => fs.readFileSync(p, 'utf8');

// The body of one Kotlin class, up to the next top-level declaration.
function classBody(src, name) {
  const at = src.indexOf(`class ${name}`);
  assert.ok(at >= 0, `class ${name} not found`);
  const next = src.slice(at + 1).search(/\n(?:\/\*\*|class |abstract class |object )/);
  return next < 0 ? src.slice(at) : src.slice(at, at + 1 + next);
}

test('the discreet widget has no period word anywhere: layout and provider', () => {
  assert.doesNotMatch(read(path.join(RES, 'layout', 'widget_quicklog.xml')), /widget_log_period|widget\.log\.period/);
  assert.doesNotMatch(classBody(read(KT), 'QuickLogWidgetProvider'), /widget_log_period|widget\.log\.period/);
});

test('the detailed widget starts neutral: its layout\'s initial button text is the neutral one', () => {
  const xml = read(path.join(RES, 'layout', 'widget_cycle.xml'));
  assert.match(xml, /android:id="@\+id\/widget_button"/);
  assert.doesNotMatch(xml, /widget_log_period/);
  assert.match(xml, /@string\/widget_log_neutral/);
});

test('the detailed widget names a period only on its detail-on branch', () => {
  const body = classBody(read(KT), 'CycleWidgetProvider');
  assert.match(body, /val detailOn = NativeWidgetStore\.detailFreshFor\(context, today\)/);
  const uses = body.split('\n').filter(l => l.includes('widget.log.period'));
  assert.ok(uses.length > 0, 'the period button still exists for the opted-in widget');
  for (const l of uses) {
    assert.match(l, /if \(detailOn\) "widget\.log\.period" else "widget\.log\.button"/, l.trim());
  }
});

test('the discreet widget declares the height its layout needs (two cells, 110dp)', () => {
  const info = read(path.join(RES, 'xml', 'widget_quicklog_info.xml'));
  const h = Number((info.match(/android:minHeight="(\d+)dp"/) || [])[1]);
  assert.ok(h >= 110, `minHeight ${h}dp clips the 48dp button under its title`);
});

// The mascot widget (2026-12-02): on the home screen, a pose that followed her data would become a
// record of it, so neither its provider nor its pure model may read anything but the clock and the date.
test('the mascot widget draws from the clock and the date only', () => {
  const body = classBody(read(KT), 'MascotWidgetProvider');
  for (const banned of [/\bline1\b/, /\bline2\b/, /detailFreshFor/, /NativeWidgetStore\.detail\b/, /NativeWidgetStore\.loggedOn/]) {
    assert.doesNotMatch(body, banned, `MascotWidgetProvider reads ${banned}`);
  }
  const model = read(path.join(__dirname, '..', 'android-native', 'app', 'src', 'main', 'java', 'com', 'dashtan',
    'nativeapp', 'core', 'NarengiWidget.kt'));
  const code = model.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
  for (const banned of [/DayEntry/, /CycleEngine/, /\bdays\b/, /Narengi\.state\(/, /Narengi\.display\(/]) {
    assert.doesNotMatch(code, banned, `NarengiWidget.kt uses ${banned}`);
  }
  assert.doesNotMatch(read(path.join(RES, 'layout', 'widget_mascot.xml')), /widget_log_period/);
});

// 2026-12-02: the snapshot's old loggedToday was true only on days a FLOW was logged, so the «✓ امروز
// ثبت شده» it drove marked her bleeding days on every widget. It is gone; nothing may bring it back.
test('no widget state is kept, or drawn, from whether a flow was logged today', () => {
  const NW = path.join(path.dirname(KT), 'NotificationsAndWidgets.kt');
  const strip = s => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
  for (const [name, src] of [['NativeAndroidCapabilities.kt', read(KT)], ['NotificationsAndWidgets.kt', read(NW)]]) {
    assert.doesNotMatch(strip(src), /loggedToday|KEY_LOGGED|fun loggedOn\(|widget_logged/, name);
  }
  assert.doesNotMatch(stripAll(read(path.join(RES, 'values', 'strings.xml')), /<!--[\s\S]*?-->/g), /widget_logged/);
});

test('every widget text is in Vazirmatn', () => {
  for (const f of ['widget_quicklog.xml', 'widget_cycle.xml', 'widget_mascot.xml']) {
    const xml = read(path.join(RES, 'layout', f));
    const views = [...xml.matchAll(/<TextView\b[\s\S]*?\/>/g)].map(m => m[0]);
    assert.ok(views.length > 0, f);
    for (const v of views) assert.match(v, /android:fontFamily="@font\/vazirmatn_\w+"/, `${f}: ${v.slice(0, 80)}`);
  }
});

// Removes every match, repeating until none is left: one pass can leave a new match behind
// ("<<b>b>" -> "<b>"), so a single replace is not a complete strip.
function stripAll(s, re) { let prev; do { prev = s; s = s.replace(re, ''); } while (s !== prev); return s; }
