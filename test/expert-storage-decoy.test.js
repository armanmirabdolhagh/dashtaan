// REPURPOSED 2026-08-30. This file used to test the `expertAssessments` persisted archive —
// sanitizeExpertAssessments, its decoy strip, and its restore path in extractProfileFields. That
// archive was removed: the Bayesian assessment is stateless now, so
// nothing is written, nothing is backed up, and nothing needs stripping.
//
// The file is kept, and inverted, rather than deleted. A removal like this has a specific way of
// silently coming back: someone re-adds a save call, or a well-meaning "restore missing backup
// field" pass notices the gap in extractProfileFields and fills it in. Either would reintroduce a
// persisted clinical record — daily triage results, the exact category the decoy strip exists for
// — with no strip, no sanitizer and no wipe path, because those were all removed too. That is a
// worse state than before the removal, and nothing else in the suite would notice.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const read = f => fs.readFileSync(path.join(__dirname, '..', 'src', f), 'utf8');

test('expertAssessments is not a persisted field anywhere in App.jsx', () => {
  const app = read('App.jsx');
  // Comments are allowed to mention it; code is not. Strip line comments before checking.
  const code = app.split('\n').filter(l => !l.trim().startsWith('//')).join('\n');
  assert.ok(!/expertAssessments/.test(code),
    'expertAssessments must not reappear in saveAll, wipeAll, the load effect or the store payload');
  assert.ok(!/setExpertAssessments/.test(code), 'no state setter should exist for it');
});

test('the sanitizer is gone from engine.js, so a persisted array cannot be quietly revived', () => {
  const engine = read('engine.js');
  assert.ok(!/^function sanitizeExpertAssessments/m.test(engine), 'the function must not be redefined');
  assert.ok(!/^\s*sanitizeExpertAssessments,\s*$/m.test(engine), 'and it must not be re-exported');
});

test('extractProfileFields does not restore expertAssessments from an older backup', () => {
  const { extractProfileFields } = require('../src/backupProfile.js');
  const out = extractProfileFields({
    expertAssessments: [{ id: 'ea_1', date: '2026-08-26', domain: 'vaginitis' }],
    profileName: 'x',
  });
  assert.equal(out.expertAssessments, undefined,
    'an old backup still carrying the array must be ignored, not restored onto a build that has no UI, no strip and no wipe path for it');
  assert.equal(out.profileName, 'x', 'fixture guard: the rest of the extraction still works');
});

test('the assessment modal and its launcher are gone from the Data tab', () => {
  // This vector originally asserted the launcher SURVIVED (archive removed, assessment kept). That
  // was the first, narrower reading of "drop it entirely"; the maintainers corrected it — the visible
  // «دستیار بالینی ارزیابی علائم» section had to go too. Inverted rather than deleted so the
  // stricter rule is the one now pinned.
  const dataTab = read('tabs/DataTab.jsx');
  const code = dataTab.split('\n').filter(l => {
    const st = l.trim();
    return !st.startsWith('//') && !st.startsWith('{/*') && !st.startsWith('*');
  }).join('\n');
  assert.ok(!/ExpertAssistantModal/.test(code), 'the modal must not be imported or mounted');
  assert.ok(!/showExpertModal/.test(code), 'and its open-state must be gone with it');
  assert.ok(!/onSaveAssessment=|onSaveExpertAssessment|onDeleteExpertAssessment/.test(code),
    'no save/delete wiring may return');
});

test('src/expert/ is gone from the source tree, and nothing imports it', () => {
  // The Bayesian assistant was removed from the app entirely on 2026-08-30 — not just its archive.
  // Its clinical value had already been harvested into the engine by the DAG coverage audit
  // (painPatternNote, the discharge axis, dyschezia/dyspareunia, the pelvic-floor trio,
  // clinicalCoOccurrence); what remained was a questionnaire whose priors assume a woman who has
  // already sought care.
  //
  // Guarded because a directory reappearing is easy: a revert, a cherry-pick, or a branch merge
  // brings it back silently, and it would then be unreachable dead weight shipping in the bundle.
  assert.ok(!fs.existsSync(path.join(__dirname, '..', 'src', 'expert')),
    'src/expert/ must stay out of the source tree');
  const roots = ['App.jsx', 'components.jsx', 'deferredPanels.jsx', 'tabs/DataTab.jsx', 'engine.js'];
  for (const f of roots) {
    const code = read(f).split('\n').filter(l => !l.trim().startsWith('//')).join('\n');
    assert.ok(!/from ['"][^'"]*expert\//.test(code), `${f} must not import from expert/`);
  }
});
