// Android backup and device-transfer guards (added 2026-10-28, competitor review).
//
// On Android 12+ `android:allowBackup="false"` stops cloud backup but, on some devices, NOT a
// phone-to-phone transfer (developer.android.com/identity/data/autobackup). Only
// `android:dataExtractionRules` stops that. Impo, a direct competitor, leaves backup on by default;
// the review found Dashtan's then Capacitor wrapper had allowBackup="false" and no extraction rules.
// android-native/ already had the rules; this pins them. (The wrapper was removed 2026-10-29: the
// native apps replace it.)
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');
const APP_DIR = 'android-native/app/src/main';
const DOMAINS = ['root', 'file', 'database', 'sharedpref', 'external'];

const read = rel => fs.readFileSync(path.join(ROOT, rel), 'utf8');
const stripComments = xml => stripAll(xml, /<!--[\s\S]*?-->/g);

// The application element's attributes, comments removed so a commented-out attribute cannot pass.
function applicationAttrs(manifest) {
  const m = stripComments(manifest).match(/<application\b([^>]*)>/);
  assert.ok(m, 'manifest has an <application> element');
  return Object.fromEntries([...m[1].matchAll(/android:(\w+)="([^"]*)"/g)].map(x => [x[1], x[2]]));
}

// Every domain must be excluded inside the given section of the rules file.
function excludedDomains(rules, section) {
  const body = stripComments(rules).match(new RegExp(`<${section}>([\\s\\S]*?)</${section}>`));
  assert.ok(body, `rules file has a <${section}> section`);
  return new Set([...body[1].matchAll(/<exclude\s+domain="(\w+)"/g)].map(x => x[1]));
}

test('AB1 android-native: backup is off and extraction rules are declared', () => {
    const attrs = applicationAttrs(read(`${APP_DIR}/AndroidManifest.xml`));
    assert.equal(attrs.allowBackup, 'false', 'allowBackup must be false');
    assert.equal(attrs.dataExtractionRules, '@xml/data_extraction_rules',
      'Android 12+ needs dataExtractionRules: allowBackup="false" alone does not stop device transfer');
  });

test('AB2 android-native: the rules exclude every domain from cloud backup AND device transfer', () => {
    const rules = read(`${APP_DIR}/res/xml/data_extraction_rules.xml`);
    for (const section of ['cloud-backup', 'device-transfer']) {
      const got = excludedDomains(rules, section);
      const missing = DOMAINS.filter(d => !got.has(d));
      assert.deepEqual(missing, [], `${section} must exclude ${missing.join(', ')}`);
    }
});

// Removes every match, repeating until none is left: one pass can leave a new match behind
// ("<<b>b>" -> "<b>"), so a single replace is not a complete strip.
function stripAll(s, re) { let prev; do { prev = s; s = s.replace(re, ''); } while (s !== prev); return s; }
