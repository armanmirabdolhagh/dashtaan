// importers.js joins imported notes with the ACTIVE language's punctuation, not Persian's.
// Until 2026-11-29 the My Calendar importer hardcoded «؛ » between notes and «، » between medicines,
// so an English, Spanish or French user got Persian punctuation inside her own notes.
const test = require('node:test');
const assert = require('node:assert/strict');
const esbuild = require('esbuild');

let M;
test('load modules', async () => {
  const entry = `
    import { parseMyCalendar } from '../src/importers.js';
    import { registerBundle } from '../src/i18n.js';
    import { setLocale, getLocale } from '../src/locale-core.js';
    import { MESSAGES_EN } from '../src/messages.en.js';
    import { MESSAGES_FR } from '../src/messages.fr.js';
    globalThis.__IS = { parseMyCalendar, registerBundle, setLocale, getLocale, MESSAGES_EN, MESSAGES_FR };
  `;
  const out = await esbuild.build({
    stdin: { contents: entry, resolveDir: process.cwd() + '/test', loader: 'js' },
    bundle: true, write: false, format: 'esm', platform: 'node', jsx: 'automatic',
    loader: { '.jsx': 'jsx', '.png': 'dataurl', '.webp': 'dataurl', '.json': 'json' },
  });
  await import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64'));
  M = globalThis.__IS;
  M.registerBundle('en', M.MESSAGES_EN);
  M.registerBundle('fr', M.MESSAGES_FR);
});

// Two unmapped symptoms (each appended to the note) and two medicines (a list inside one note).
const FILE = [
  '1\tFeb 9, 2026\tSymptoms: +Zzzunknownone,Zzzunknowntwo',
  '2\tFeb 9, 2026\tMedicine: Ibuprofen, Iron',
].join('\n');

function notesIn(locale) {
  const original = M.getLocale();
  try {
    M.setLocale(locale);
    return M.parseMyCalendar(FILE).days['2026-02-09'].notes;
  } finally {
    M.setLocale(original); // module state is shared across the file: never leak it
  }
}

test('English: «; » between notes and «, » between medicines, no Persian punctuation', () => {
  const notes = notesIn('en');
  assert.doesNotMatch(notes, /[؛،]/, notes);
  assert.match(notes, /Zzzunknownone; Zzzunknowntwo; /, notes);
  assert.match(notes, /Ibuprofen, Iron/, notes);
});

test('French: « ; » between notes, as French typography spaces it', () => {
  const notes = notesIn('fr');
  assert.doesNotMatch(notes, /[؛،]/, notes);
  assert.match(notes, /Zzzunknownone ; Zzzunknowntwo ; /, notes);
});

test('Persian is unchanged: «؛ » between notes and «، » between medicines', () => {
  const notes = notesIn('fa');
  assert.match(notes, /Zzzunknownone؛ Zzzunknowntwo؛ /, notes);
  assert.match(notes, /Ibuprofen، Iron/, notes);
});
