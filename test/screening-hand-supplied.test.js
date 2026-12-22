// Hand-supplied Arabic screening results (added 2026-12-21).
//
// The result copy for seven tools (psst, hmb, perinatal, cervical, endo, isi, threeiq) exists in
// Arabic ONLY in src/screening/screening.ar.js: the owner supplied it on 2026-09-13 (f27ae32b),
// and scripts/extract-screening.cjs maps these tools from the PERSIAN website builder only. Until
// 2026-12-21 the extractor rewrote the Arabic file from scratch, so a routine re-run deleted 248
// lines of Arabic results, postpartum included. Screening.jsx's readyToolsFor() lists a tool only
// when the loaded locale has its PER_TOOL_RESULT block, so the seven tools would have VANISHED from
// the Arabic picker. No test caught it.
//
// What this file pins:
//   1. the Arabic file HAS a block for each of the seven, every string filled, in Arabic, not a
//      copy of the Persian;
//   2. each block has the same SHAPE as the Persian one (branch classes in order, cervical's chain,
//      perinatal's fields), so a Persian change that adds or drops a branch fails here until the
//      Arabic is updated by hand, instead of shipping a missing or misplaced branch;
//   3. re-running the extractor on the real website files keeps all seven, unchanged. It runs in a
//      throwaway copy of the repo, never on src/. It is negative-controlled: the same run with
//      carry-over switched off must lose them, or the check proves nothing. Skipped where website/
//      is absent (it is not in git).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const ROOT = path.join(__dirname, '..');
const HAND_SUPPLIED = ['psst', 'hmb', 'perinatal', 'cervical', 'endo', 'isi', 'threeiq'];

// Reads the generated file's PER_TOOL_RESULT without importing it, so a sandbox copy can be read the
// same way as the real one.
function perToolOf(file) {
  const src = fs.readFileSync(file, 'utf8');
  const m = /export const PER_TOOL_RESULT = ([\s\S]*?);\nexport const /.exec(src);
  assert.ok(m, `${file}: PER_TOOL_RESULT not found`);
  return JSON.parse(m[1]);
}
const AR = perToolOf(path.join(ROOT, 'src', 'screening', 'screening.ar.js'));
const FA = perToolOf(path.join(ROOT, 'src', 'screening', 'screening.fa.js'));

// Every string leaf, with its path, for the "filled and not Persian" checks.
function leaves(v, at = '') {
  if (typeof v === 'string') return [[at, v]];
  if (Array.isArray(v)) return v.flatMap((x, i) => leaves(x, `${at}[${i}]`));
  if (v && typeof v === 'object') return Object.entries(v).flatMap(([k, x]) => leaves(x, `${at}.${k}`));
  return [];
}
// The shape a reader's screen depends on: which branches exist, in which order, with which class.
function shape(block) {
  if (block.branches) {
    return {
      branches: block.branches.map(b => ({ cls: b.cls, hasTitle: !!b.title, hasLead: !!b.lead, hasSteps: b.steps.length > 0 })),
      hasFlaggedHeading: !!block.flaggedHeading,
      hasStepsHeading: !!block.stepsHeading,
    };
  }
  // Cervical: the chain's LENGTH, not its band classes. Screening.jsx picks a branch by position,
  // so a missing or extra branch would put the wrong advice on screen. The classes legitimately
  // differ: since 2026-09-30 (2e0417ee) Persian follows Iranian guidance (start at 30), which marks
  // two more branches «not needed now», while the other locales keep the international guidance.
  if (block.chain) return { chainLength: block.chain.length, hasBandLabel: !!block.bandLabel };
  return { keys: Object.keys(block).sort() };
}

test('Arabic has result copy for all seven hand-supplied tools, so none drops out of the picker', () => {
  for (const id of HAND_SUPPLIED) assert.ok(AR[id], `screening.ar.js has no PER_TOOL_RESULT.${id}`);
});

test('every hand-supplied Arabic string is filled, and none is left in Persian', () => {
  // Letters Persian has and Arabic does not: a string carrying one was not translated.
  const persianOnly = /[پچژگ]/;
  for (const id of HAND_SUPPLIED) {
    const faLeaves = new Map(leaves(FA[id]));
    const faStrings = new Set(faLeaves.values());
    for (const [at, s] of leaves(AR[id])) {
      // Empty only where Persian is empty too: psst and isi have no flagged list, so no heading.
      if (faLeaves.get(at) !== '') assert.ok(s.trim(), `${id}${at} is empty`);
      assert.ok(!persianOnly.test(s), `${id}${at} contains Persian-only letters: ${s.slice(0, 60)}`);
      // Short fixed tokens (a band label word) may legitimately coincide; a sentence may not.
      if (s.length > 20) assert.ok(!faStrings.has(s), `${id}${at} is identical to the Persian copy`);
    }
  }
});

test('each hand-supplied Arabic block has the same shape as its Persian block', () => {
  for (const id of HAND_SUPPLIED) {
    assert.ok(FA[id], `screening.fa.js has no PER_TOOL_RESULT.${id}`);
    assert.deepEqual(shape(AR[id]), shape(FA[id]),
      `${id}: the Arabic result no longer matches the Persian one's branches — update the Arabic by hand`);
  }
});

// ── the extractor itself ────────────────────────────────────────────────────────────────────
const WEBSITE = path.join(ROOT, 'website');
const haveWebsite = ['assets/screening-tools.js', 'assets/screening-tools-ar.js']
  .every(f => fs.existsSync(path.join(WEBSITE, f)));

// A throwaway repo with just what the extractor reads, so the real src/ is never written.
function sandbox({ disableCarryOver = false } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dashtan-extract-screening-'));
  const copy = (rel, to = rel) => {
    const dst = path.join(dir, to);
    fs.mkdirSync(path.dirname(dst), { recursive: true });
    fs.copyFileSync(path.join(ROOT, rel), dst);
  };
  for (const f of ['assets/screening-tools.js', 'assets/screening-tools-ar.js', 'fa/screening.html', 'ar/screening.html']) {
    if (fs.existsSync(path.join(WEBSITE, f))) copy(path.join('website', f));
  }
  copy('src/screening/screening.fa.js');
  copy('src/screening/screening.ar.js');
  let script = fs.readFileSync(path.join(ROOT, 'scripts', 'extract-screening.cjs'), 'utf8');
  if (disableCarryOver) {
    const anchor = "const carried = locale === 'fa' ? {} : existingPerTool(locale);";
    assert.equal(script.split(anchor).length, 2, 'negative control: carry-over anchor not found exactly once');
    script = script.replace(anchor, 'const carried = {};');
  }
  fs.mkdirSync(path.join(dir, 'scripts'));
  fs.writeFileSync(path.join(dir, 'scripts', 'extract-screening.cjs'), script);
  let status = 0;
  try {
    execFileSync(process.execPath, [path.join(dir, 'scripts', 'extract-screening.cjs')], { stdio: 'pipe' });
  } catch (e) { status = e.status; }
  const out = perToolOf(path.join(dir, 'src', 'screening', 'screening.ar.js'));
  fs.rmSync(dir, { recursive: true, force: true });
  return { status, out };
}

test('re-running the extractor keeps the hand-supplied Arabic results, unchanged', { skip: !haveWebsite && 'website/ not present' }, () => {
  const { status, out } = sandbox();
  assert.equal(status, 0, 'extractor exited non-zero');
  for (const id of HAND_SUPPLIED) {
    assert.deepEqual(out[id], AR[id], `re-running the extractor changed or dropped Arabic ${id}`);
  }
});

test('negative control: with carry-over off, the extractor does drop them', { skip: !haveWebsite && 'website/ not present' }, () => {
  const { out } = sandbox({ disableCarryOver: true });
  const kept = HAND_SUPPLIED.filter(id => out[id]);
  assert.deepEqual(kept, [], 'the website now maps these tools in Arabic itself — this guard needs revisiting');
});
