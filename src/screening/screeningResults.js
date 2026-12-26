// Saved screening results — the ONLY thing the Screening tab ever writes (added 2026-12-16).
//
// WHY THIS EXISTS. Until this date the tab was stateless on purpose (see Screening.jsx's header).
// A user took the anxiety test, came back days later to compare, and found nothing: she had never
// read the banner saying nothing is kept. The maintainers' decision: results can be saved, but ONLY when she
// taps save. Nothing here runs on its own — no auto-save, no "last result" kept in memory across
// visits, no notification about a result. The tap is the consent.
//
// WHAT A RECORD HOLDS, AND WHAT IT NEVER HOLDS. `{id, toolId, date, totalScore, band}` and nothing
// else. Never her answers: not one item, not a flagged list, not the self-harm answer to PHQ-9 item 9.
// `makeScreeningResult` BUILDS its record from named fields rather than copying its input, so a
// caller that hands it `values` or a whole result object still cannot get an item into storage.
// `id` is not health data; it exists so one record can be undone or deleted.
//
//   totalScore  the number the result screen itself shows her, or null where it shows none.
//               breast shows NO count on purpose (a low count must not read as reassurance), so it
//               saves none; thyroid shows two counts, perinatal two separate screens, cervical an
//               eligibility step — none is "a score", so all save null. Inventing one here would
//               put a number in her history that she never saw on screen.
//   band        a key from SCREENING_BAND_KEYS, only for tools whose result screen shows a short band
//               TITLE we can show again next to it. Tools without one save null. cervical is the
//               case worth naming: its steps encode «pregnant» and «never sexually active», and a
//               saved step would be a record of exactly that, so it saves no band at all.
//
// THE SANITIZER IS TOTAL. It never throws and never drops the list for one bad record: an unknown
// toolId or a malformed record is dropped alone; an unknown band (a newer build's ladder) drops
// only the band and keeps the record. A backup from a later build therefore loses detail, not
// history — the cross-version hazard EXPORT_SCHEMA.md describes for contraception does not apply.
import { genRecordId, MAX_ARCHIVE_RECORDS } from '../engine.js';

// Every tool the app can score in any locale. Kept here rather than in Screening.jsx so a plain
// node test (and backupProfile.js) can read it without esbuild; Screening.jsx re-exports it as
// TOOLS_READY.
export const SCREENING_RESULT_TOOL_IDS = Object.freeze(['phq9', 'gad7', 'iof', 'breast', 'cvd',
  'thyroid', 'uterine', 'perinatal', 'endo', 'hmb', 'isi', 'findrisc', 'threeiq', 'psst', 'cervical']);

// Band keys IN THE TOOL'S OWN ORDER: the index is the position in cfg.bands (phq9, gad7, findrisc)
// or in __perTool.branches (isi, endo, hmb, threeiq, psst), which is how Screening.jsx both picks
// the band and finds its title again. test/screening-results.test.js checks every list's length
// against the extracted data in every locale, so a re-extraction that adds a band fails a test
// instead of shifting every saved key by one.
export const SCREENING_BAND_KEYS = Object.freeze({
  phq9: Object.freeze(['minimal', 'mild', 'moderate', 'moderatelySevere', 'severe']),
  gad7: Object.freeze(['minimal', 'mild', 'moderate', 'severe']),
  findrisc: Object.freeze(['low', 'slightlyElevated', 'moderate', 'high', 'veryHigh']),
  isi: Object.freeze(['none', 'subthreshold', 'moderate', 'severe']),
  endo: Object.freeze(['high', 'moderate', 'low']),
  hmb: Object.freeze(['high', 'moderate', 'low', 'symptomsOnly']),
  threeiq: Object.freeze(['none', 'stress', 'urge', 'mixed', 'atypical']),
  psst: Object.freeze(['pmdd', 'moderatePms', 'mild']),
});

// Generous ceiling for any score this tab can show (the largest max is FINDRISC's 26). A value
// above it is not a score, it is a corrupted record.
const MAX_SCORE = 999;
const ISO = /^\d{4}-\d{2}-\d{2}$/;

function cleanScore(v) {
  if (v === null || v === undefined) return null;
  return (Number.isInteger(v) && v >= 0 && v <= MAX_SCORE) ? v : undefined; // undefined = malformed
}

function cleanBand(toolId, v) {
  const keys = SCREENING_BAND_KEYS[toolId];
  return (keys && typeof v === 'string' && keys.includes(v)) ? v : null;
}

function sanitizeOne(r) {
  if (!r || typeof r !== 'object' || Array.isArray(r)) return null;
  if (!SCREENING_RESULT_TOOL_IDS.includes(r.toolId)) return null;
  if (typeof r.date !== 'string' || !ISO.test(r.date)) return null;
  if (typeof r.id !== 'string' || !r.id || r.id.length > 64) return null;
  const totalScore = cleanScore(r.totalScore);
  if (totalScore === undefined) return null;
  // Built field by field: anything else on the input — `items`, `values`, `answers` — is gone.
  return { id: r.id, toolId: r.toolId, date: r.date, totalScore, band: cleanBand(r.toolId, r.band) };
}

/** Total: never throws, never drops the whole list for one bad record. Dedupes by id; caps length. */
export function sanitizeScreeningResults(list) {
  if (!Array.isArray(list)) return [];
  const out = [];
  const seen = new Set();
  for (const r of list) {
    let clean = null;
    try { clean = sanitizeOne(r); } catch { clean = null; }
    if (clean && !seen.has(clean.id)) { seen.add(clean.id); out.push(clean); }
  }
  return out.slice(-MAX_ARCHIVE_RECORDS);
}

/** The one way a record is made. Returns null rather than a half-valid record. */
export function makeScreeningResult({ toolId, date, totalScore = null, band = null } = {}) {
  return sanitizeOne({ id: genRecordId(), toolId, date, totalScore, band });
}

/** Her saved results for one tool, newest first (same-day ties keep the later save first). */
export function resultsForTool(results, toolId) {
  const list = Array.isArray(results) ? results : [];
  return list.map((r, i) => ({ r, i }))
    .filter(x => x.r && x.r.toolId === toolId)
    .sort((x, y) => (x.r.date === y.r.date ? y.i - x.i : (x.r.date < y.r.date ? 1 : -1)))
    .map(x => x.r);
}

// Merge-import (2026-12-16): the UNION of what is on the device and what is in the file.
// Two records are the same result when {toolId, date, totalScore, band} match — the id is not
// compared, because a backup restored on another phone and saved again carries different ids for
// the same result. LOCAL WINS: every on-device record is kept, as is, in its order; a file record
// is added only when no local (or earlier file) record already says the same thing. If the cap
// would be crossed, file records are what is left out — never a local one.
export function mergeScreeningResults(local, incoming) {
  const mine = sanitizeScreeningResults(local);
  const theirs = sanitizeScreeningResults(incoming);
  const sig = r => [r.toolId, r.date, r.totalScore, r.band].join('|');
  const seenSig = new Set(mine.map(sig));
  const seenId = new Set(mine.map(r => r.id));
  const added = [];
  for (const r of theirs) {
    const s = sig(r);
    if (seenSig.has(s)) continue;
    seenSig.add(s);
    // Same id, different content: keep the file's result under a fresh id rather than lose it.
    const rec = seenId.has(r.id) ? { ...r, id: genRecordId() } : r;
    seenId.add(rec.id);
    added.push(rec);
  }
  const room = Math.max(0, MAX_ARCHIVE_RECORDS - mine.length);
  return room > 0 ? [...mine, ...added.slice(Math.max(0, added.length - room))] : mine;
}
