// The product's Latin-script name is «Dashtaan», with a double a. Every
// English, Spanish and French string said «Dashtan» until then. This guard covers the copy the
// app owns. Code comments, paths (ios-native/Dashtan) and identifiers are not copy and are not scanned.
//
// The wiki and screening data were renamed at their source (website/, then re-extracted) the same day.
// website/ itself is not in git, so it is not scanned here; its deployed address dashtan.surge.sh
// stays as it is.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');
const OLD = /(?<![/\w.-])Dashtan(?![/\w])/;
const files = (dir, re) => fs.existsSync(path.join(ROOT, dir))
  ? fs.readdirSync(path.join(ROOT, dir)).filter(f => re.test(f)).map(f => path.join(dir, f)) : [];
const SOURCES = [
  ...files('src/messages', /\.json$/),
  ...files('src/quotes', /\.json$/),
  ...files('src', /^content\.[a-z]+\.js$/),
  ...files('android-native/app/src/main/assets/i18n', /\.json$/),
  ...files('ios-native/Dashtan/Resources/i18n', /\.json$/),
  ...files('src/wiki', /^wiki\.[a-z]+\.js$/),
  ...files('src/screening', /^screening\.[a-z]+\.js$/),
  ...files('android-native/app/src/main/assets/content', /\.json$/),
  ...files('ios-native/Dashtan/Resources/content', /\.json$/),
  'test/fixtures/native-parity/screening-golden.json',
  'test/fixtures/native-parity/notif-golden.json',
  ...['en', 'es', 'fr', 'ar', 'ur', 'ps', 'hy'].map(l => `android-native/app/src/main/res/values-${l}/strings.xml`),
];
const COMMENT = /^\s*(\/\/|\*|\/\*|<!--)/;

test('the app\'s own copy spells the name «Dashtaan», never «Dashtan»', () => {
  assert.ok(SOURCES.length > 20, `sanity: the scan found only ${SOURCES.length} files`);
  const bad = [];
  for (const rel of SOURCES) {
    const p = path.join(ROOT, rel);
    if (!fs.existsSync(p)) continue;
    fs.readFileSync(p, 'utf8').split('\n').forEach((line, i) => {
      if (!COMMENT.test(line) && OLD.test(line)) bad.push(`${rel}:${i + 1}`);
    });
  }
  assert.deepEqual(bad, [], 'Latin-script name must be «Dashtaan»:\n' + bad.join('\n'));
});
