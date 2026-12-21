// Android manifest guards for publishing (added 2026-11-05, pre-publish audit).
//
// AP1: the app had no launcher icon (aapt2 badging showed icon=''), so it installed with the
//      system's generic robot. Pins the adaptive icon to the manifest and the files that draw it.
// AP2: the widget providers must be exported (the launcher sends them APPWIDGET_UPDATE), so any
//      installed app could broadcast to them. Their log action let another app queue a period day
//      in her calendar. The tap now goes to WidgetLogReceiver, which is not exported.
// AP3: the store identity. Once an app is published its applicationId can never change, so it is pinned
//      here: app.dashtaan (the dashtaan spelling). The version itself is NOT pinned: every store update
//      raises it (1.0.0 -> 1.0.1 ...), and pinning 1.0.0 failed CI on the 1.0.1 release (2026-12-13).
//      What is pinned is its shape: plain MAJOR.MINOR.PATCH, no "-native" suffix, and a positive
//      versionCode (it must rise with every store upload).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');
const APP_DIR = 'android-native/app/src/main';
const read = rel => fs.readFileSync(path.join(ROOT, rel), 'utf8');
const manifest = () => stripAll(read(`${APP_DIR}/AndroidManifest.xml`), /<!--[\s\S]*?-->/g);

test('AP1 android-native: the app has a launcher icon, and its adaptive files exist', () => {
  const app = manifest().match(/<application\b([^>]*)>/);
  assert.ok(app, 'manifest has an <application> element');
  assert.match(app[1], /android:icon="@mipmap\/ic_launcher"/);
  assert.match(app[1], /android:roundIcon="@mipmap\/ic_launcher_round"/);
  for (const f of ['mipmap-anydpi-v26/ic_launcher.xml', 'mipmap-anydpi-v26/ic_launcher_round.xml',
    'drawable/ic_launcher_foreground.xml', 'drawable/ic_launcher_monochrome.xml']) {
    assert.ok(fs.existsSync(path.join(ROOT, APP_DIR, 'res', f)), `res/${f} exists`);
  }
});

test('AP2 android-native: no exported receiver accepts the widget log action', () => {
  const receivers = [...manifest().matchAll(/<receiver\b([^>]*?)(?:\/>|>([\s\S]*?)<\/receiver>)/g)];
  assert.ok(receivers.length > 0, 'manifest declares receivers');
  for (const [, attrs, body = ''] of receivers) {
    const name = (attrs.match(/android:name="([^"]+)"/) || [])[1];
    const exported = /android:exported="true"/.test(attrs);
    if (exported) assert.doesNotMatch(body, /widget\.ACTION_LOG/, `${name} is exported and must not accept ACTION_LOG`);
    if (name === '.notifications.WidgetLogReceiver') assert.ok(!exported, 'WidgetLogReceiver must not be exported');
  }
  assert.ok(receivers.some(([, a]) => /WidgetLogReceiver/.test(a)), 'WidgetLogReceiver is declared');
  const kt = read(`${APP_DIR}/java/com/dashtan/nativeapp/notifications/NativeAndroidCapabilities.kt`);
  assert.match(kt, /Intent\(context, WidgetLogReceiver::class\.java\)/, 'the widget tap targets WidgetLogReceiver');
});

test('AP3 android-native: the store identity is app.dashtaan, with a plain X.Y.Z version', () => {
  const gradle = read('android-native/app/build.gradle.kts');
  assert.match(gradle, /applicationId = "app\.dashtaan"/);
  assert.match(gradle, /versionName = "\d+\.\d+\.\d+"/, 'versionName is plain MAJOR.MINOR.PATCH, no suffix');
  const code = gradle.match(/versionCode = (\d+)/);
  assert.ok(code, 'versionCode is set');
  assert.ok(Number(code[1]) >= 1, `versionCode ${code[1]} must be a positive integer`);
});

// Removes every match, repeating until none is left: one pass can leave a new match behind
// ("<<b>b>" -> "<b>"), so a single replace is not a complete strip.
function stripAll(s, re) { let prev; do { prev = s; s = s.replace(re, ''); } while (s !== prev); return s; }
