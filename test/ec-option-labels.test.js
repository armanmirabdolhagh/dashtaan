// The emergency-pill options show the drug NAME with its DOSE on the line under it (2026-11-19,
// the maintainers). That needs the two as separate keys in every locale: a dose folded back into the name
// key («لوونورژسترل (۲ قرص)») makes the PWA and Android show it twice, and one left out of a locale
// shows a raw key. Source-reading on purpose: the bundles are data, not code under test.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');
const IDS = ['lng', 'upa'];

function faValue(key) {
  const src = fs.readFileSync(path.join(ROOT, 'src/messages.fa.js'), 'utf8');
  const m = src.match(new RegExp(`'${escapeRe(key)}': '([^']*)'`));
  return m && m[1];
}

test('every locale has an EC name key without the dose and a separate dose key', () => {
  const bundles = { fa: k => faValue(k) };
  for (const f of fs.readdirSync(path.join(ROOT, 'src/messages')).filter(f => f.endsWith('.json'))) {
    const d = JSON.parse(fs.readFileSync(path.join(ROOT, 'src/messages', f), 'utf8'));
    bundles[f.replace('.json', '')] = k => d[k];
  }
  assert.ok(Object.keys(bundles).length > 1, 'fixture guard: the locale bundles were found');
  for (const [locale, get] of Object.entries(bundles)) {
    for (const id of IDS) {
      const name = get(`dayEditor.ec.type.${id}`);
      const dose = get(`dayEditor.ec.dose.${id}`);
      assert.ok(name, `${locale}: name key for ${id}`);
      assert.ok(dose, `${locale}: dose key for ${id}`);
      assert.equal(/[()]/.test(name), false, `${locale}: the dose is folded back into the ${id} name: «${name}»`);
    }
  }
});

test('the PWA renders the dose key, and the native catalog carries it as subKey', () => {
  const src = fs.readFileSync(path.join(ROOT, 'src/components.jsx'), 'utf8');
  for (const id of IDS) assert.ok(src.includes(`['${id}','dayEditor.ec.type.${id}','dayEditor.ec.dose.${id}']`), `${id} row has its dose key`);
  assert.ok(src.includes('<span className="sex-opt-lines"><span>{t(labelKey)}</span><span>{t(doseKey)}</span></span>'),
    'the EC option draws the name and the dose as two lines');
  const cat = JSON.parse(fs.readFileSync(path.join(ROOT, 'android-native/app/src/main/assets/catalogs.json'), 'utf8'));
  assert.deepEqual(cat.emergencyContraceptionTypes.map(t => t.subKey), IDS.map(id => `dayEditor.ec.dose.${id}`));
});

// Escapes every regex metacharacter, so a key or selector is matched literally.
function escapeRe(s) { return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }
