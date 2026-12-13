// A FICTIONAL suggested-doctors list, for tests only. The published source ships an empty
// DEFAULT_FA_DOCTORS (src/defaultDoctors.js), so the seeding, dedupe and badge paths would be
// untested without a list to exercise them. These names and numbers are invented: no entry here
// is, or may be replaced with, a real practitioner.
//
// `withFixtureDoctors` is an esbuild plugin: bundling src/defaultDoctors.js through it swaps the
// empty constant for this fixture. It throws if the anchor is missing, so a refactor of that line
// fails the tests instead of silently testing an empty list.
const fs = require('node:fs');

const SEEDED_AT = Date.UTC(2026, 8, 12);
const FIXTURE_DOCTORS = [
  { id: 'safe-doc-01', name: 'دکتر نمونهٔ یک (متخصص زنان و زایمان)', phone: '۰۲۱-۵۵۵۵۰۱۰۱', address: 'شهر نمونه، خیابان یک', createdAt: SEEDED_AT },
  { id: 'safe-doc-02', name: 'دکتر نمونهٔ دو (متخصص زنان و زایمان)', phone: '۰۲۱-۵۵۵۵۰۲۰۲ / ۰۲۱-۵۵۵۵۰۲۰۳', address: 'شهر نمونه، خیابان دو', createdAt: SEEDED_AT },
  { id: 'safe-doc-03', name: 'دکتر نمونهٔ سه (ماما)', phone: '۰۵۱-۵۵۵۵۰۳۰۳', address: 'شهر نمونه، خیابان سه', createdAt: SEEDED_AT },
];

const ANCHOR = 'export const DEFAULT_FA_DOCTORS = Object.freeze([]);';

const withFixtureDoctors = {
  name: 'fixture-suggested-doctors',
  setup(build) {
    build.onLoad({ filter: /[\\/]src[\\/]defaultDoctors\.js$/ }, async (args) => {
      const src = fs.readFileSync(args.path, 'utf8');
      if (!src.includes(ANCHOR)) {
        throw new Error(`suggested-doctors fixture: anchor not found in ${args.path}`);
      }
      return { contents: src.replace(ANCHOR, `export const DEFAULT_FA_DOCTORS = Object.freeze(${JSON.stringify(FIXTURE_DOCTORS)});`), loader: 'js' };
    });
  },
};

module.exports = { FIXTURE_DOCTORS, withFixtureDoctors, ANCHOR };
