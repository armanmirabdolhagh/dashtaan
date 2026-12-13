// Tests for src/profileControls.js — the pure module behind the branching onboarding, DayEditor's
// tab order and the Calendar fast log (PROFILE_ONBOARDING_SPEC.md §7/§8/§9).
//
// The whole reason this logic lives outside the components is that it is the part that can be
// wrong in ways a render smoke test cannot catch: a predicate that throws on a half-filled draft,
// a path that asks a pregnant user about her cycle length, a tab order that silently loses a tab.
// So these tests assert INVARIANTS (set-equality, totality, caps) rather than snapshots.
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const pc = require(path.join(__dirname, '..', 'src', 'profileControls.js'));
const { PROFILE_INTENTS, setToday, todayISO } = require(path.join(__dirname, '..', 'src', 'engine.js'));
const { t } = require(path.join(__dirname, '..', 'src', 'i18n.js'));

const ids = qs => qs.map(q => q.id);

// --- the question list itself ------------------------------------------------------------------

test('ONBOARDING_QUESTIONS: every shouldAsk is TOTAL — neither an empty draft nor a full one throws', () => {
  // shouldAsk is called with partially-filled drafts constantly; that is the design. A predicate
  // that assumes a field is present would crash mid-onboarding on a user who took a shorter path.
  const full = {
    lifeStage: 'reproductive', menarcheApprox: '2015-04', intents: ['avoid', 'symptoms'],
    effort: 'full', contraceptionMethod: 'copperIud', lastDate: '2026-06-01', periodLen: 5,
    cycleLen: 28, cycleStage: 'regular', postpartumSince: null, postpartumBreastfeeding: false,
    preventConfirmed: true, trackingGoal: 'prevent',
  };
  for (const q of pc.ONBOARDING_QUESTIONS) {
    assert.doesNotThrow(() => q.shouldAsk({}), `${q.id} threw on an empty draft`);
    assert.doesNotThrow(() => q.shouldAsk(full), `${q.id} threw on a full draft`);
    assert.equal(typeof q.shouldAsk({}), 'boolean', `${q.id} must return a boolean`);
  }
  assert.doesNotThrow(() => pc.questionsFor(undefined));
  assert.doesNotThrow(() => pc.questionsFor(null));
});

test('ONBOARDING_QUESTIONS: ids are unique, so advancing by id can never be ambiguous', () => {
  const all = ids(pc.ONBOARDING_QUESTIONS);
  assert.equal(new Set(all).size, all.length);
});

test('questionsFor: a pregnant user answers exactly ONE question — the spec\'s headline case', () => {
  // §7: the shipped flow asked her "when was your last period / how long is your cycle / are you
  // regular" — three questions with no meaningful answer and no downstream effect — and then left
  // her to find PostpartumSettings on her own.
  assert.deepEqual(ids(pc.questionsFor({ lifeStage: 'pregnant' })), ['lifeStage']);
});

test('questionsFor: each life stage asks the questions that apply to it, and no others', () => {
  assert.deepEqual(ids(pc.questionsFor({ lifeStage: 'postpartum' })),
    ['lifeStage', 'postpartumDetails', 'contraception', 'intent'],
    'no last-period/period-length/cycle-length: predictions are suspended, so all three are pure friction');

  assert.deepEqual(ids(pc.questionsFor({ lifeStage: 'menarche' })),
    ['lifeStage', 'menarcheMonth', 'contraception', 'lastPeriod', 'periodLength', 'intent'],
    'cycleLength is skipped: asking a girl in the developmental window to report a rhythm that may not exist yet');

  assert.deepEqual(ids(pc.questionsFor({ lifeStage: 'reproductive' })),
    ['lifeStage', 'contraception', 'lastPeriod', 'periodLength', 'cycleLength', 'intent']);

  assert.ok(ids(pc.questionsFor({ lifeStage: 'perimenopause' })).includes('mrsOffer'));
  assert.ok(!ids(pc.questionsFor({ lifeStage: 'reproductive' })).includes('mrsOffer'));
});

test('questionsFor: the safety gate and the effort question appear only when they are load-bearing', () => {
  const worried = { lifeStage: 'reproductive', intents: ['avoid'] };
  assert.ok(ids(pc.questionsFor(worried)).includes('preventGate'));
  // effort is gated on trackingGoal, which the safety gate sets — NOT on the intent tick. Ticking
  // «نگرانم باردار بشم» must not by itself pull her into the symptothermal commitment screen.
  assert.ok(!ids(pc.questionsFor(worried)).includes('effort'));
  assert.ok(ids(pc.questionsFor({ ...worried, preventConfirmed: true })).includes('effort'));
  // No `trackingGoal` fed in — the goal is DERIVED from the ticks. Feeding it was how the conceive
  // bug hid: the predicate read a draft field only the prevent gate ever wrote, so this passed while
  // a conceiving user was never asked the question at all. See the replay test below.
  assert.ok(ids(pc.questionsFor({ lifeStage: 'reproductive', intents: ['conceive'] })).includes('effort'));
  assert.ok(!ids(pc.questionsFor({ lifeStage: 'reproductive', intents: ['literacy'] })).includes('preventGate'));
});

test('questionsFor: path lengths — the real ones, which differ from the spec\'s own table in two places', () => {
  // Recorded rather than fudged. The spec's §7 table says Postpartum 2 (its own Q2 predicate makes
  // it 4, and §7's prose argues for exactly that: a breastfeeding postpartum woman on a
  // progestin-only pill is common) and Conceiving 8 / Avoiding 9 (one more than the predicates
  // produce, because the spec's numbering skips Q8 entirely).
  const len = d => pc.questionsFor(d).length;
  assert.equal(len({ lifeStage: 'pregnant' }), 1);
  assert.equal(len({ lifeStage: 'postpartum' }), 4);
  assert.equal(len({ lifeStage: 'reproductive' }), 6);
  assert.equal(len({ lifeStage: 'menarche' }), 6);
  assert.equal(len({ lifeStage: 'perimenopause' }), 7);
  assert.equal(len({ lifeStage: 'reproductive', intents: ['conceive'] }), 7);
  assert.equal(len({ lifeStage: 'reproductive', intents: ['avoid'], preventConfirmed: true }), 8);
});

// --- replaying the ACTUAL flow ------------------------------------------------------------------
// Everything above tests predicates against drafts built by hand. That is not the same thing as
// testing the flow, and the gap between them is where a real bug lived: `effort`'s predicate read a
// `draft.trackingGoal` that only the prevent-gate screen ever wrote, so ticking «می‌خوام باردار بشم»
// left it at 'track' and the symptothermal question was never asked. A conceiving user silently
// ended up on effort:'minimal' with no BBT or mucus in her fast log. Every hand-built test passed,
// because they all fed `trackingGoal` in themselves.
//
// This replays onboarding through nextQuestionId() — the SAME function Onboarding.jsx calls, which
// is why that component now holds no branching of its own. A re-implementation here would just
// recreate the gap somewhere else.
function replay(answers) {
  let draft = {
    lifeStage: null, menarcheApprox: null, intents: [], effort: null,
    contraceptionMethod: undefined, lastDate: '', periodLen: 5, cycleLen: 28, cycleStage: null,
    postpartumSince: null, postpartumBreastfeeding: false,
    preventConfirmed: false, trackingGoal: 'track', obCal: 'jalali',
  };
  const asked = [];
  let id = 'lifeStage';
  for (let guard = 0; id && guard < 25; guard++) {
    asked.push(id);
    const answer = answers[id];
    if (answer) draft = { ...draft, ...(typeof answer === 'function' ? answer(draft) : answer) };
    id = pc.nextQuestionId(draft, id);
  }
  return { asked, draft, writes: pc.buildProfileWrites(draft, '2026-08-16') };
}

const BASE = {
  lifeStage: { lifeStage: 'reproductive' }, contraception: { contraceptionMethod: null },
  lastPeriod: { lastDate: '2026-08-02' }, periodLength: { periodLen: 5 },
  cycleLength: { cycleStage: 'regular', cycleLen: 28 },
};

test('replay: ticking «می‌خوام باردار بشم» DOES reach the symptothermal question and the fast log', () => {
  const r = replay({ ...BASE,
    intent: d => ({ intents: pc.toggleIntent(d.intents, 'conceive') }),
    effort: { effort: 'full' },
  });
  assert.ok(r.asked.includes('effort'),
    'a conceiving user must be asked whether she will temp daily — this is the whole reason her path is longer');
  assert.equal(r.writes.trackingGoal, 'conceive');
  assert.equal(r.writes.profile.effort, 'full');
  // The point of asking: her fast log must actually carry the two inputs that matter for conceiving.
  const luteal = pc.rankLogControls({ profile: r.writes.profile,
    a: { phase: 'luteal', trackingGoal: r.writes.trackingGoal }, today: '2026-08-16' });
  assert.deepEqual(luteal, ['bbt', 'mucus']);
});

test('replay: the avoid path still routes through the safety gate before the effort question', () => {
  const r = replay({ ...BASE,
    intent: d => ({ intents: pc.toggleIntent(d.intents, 'avoid') }),
    preventGate: { preventConfirmed: true },
    effort: { effort: 'full' },
  });
  assert.deepEqual(r.asked, ['lifeStage', 'contraception', 'lastPeriod', 'periodLength', 'cycleLength', 'intent', 'preventGate', 'effort']);
  assert.ok(r.asked.indexOf('preventGate') < r.asked.indexOf('effort'), '§11.5: the gate is never skipped or reordered past');
  assert.equal(r.writes.trackingGoal, 'prevent');
});

test('replay: declining the safety gate keeps her on track mode and skips the daily-temping ask', () => {
  const r = replay({ ...BASE,
    intent: d => ({ intents: pc.toggleIntent(d.intents, 'avoid') }),
    preventGate: { preventConfirmed: false },
  });
  assert.ok(!r.asked.includes('effort'), 'she said she was worried, not that she is relying on the app');
  assert.equal(r.writes.trackingGoal, 'track');
  assert.equal(r.writes.profile.effort, 'minimal');
});

test('replay: every intent that is not deliberately inert changes something downstream', () => {
  // The general form of the bug: an answer that changes nothing. This test used to cover only four
  // of the eight intents, and «پیگیری پزشکی» — one of the four it skipped — turned out to be
  // referenced NOWHERE in the logic. She could answer it and nothing anywhere behaved differently.
  // Now it iterates the real INTENT_OPTIONS list, so a newly added intent is covered the day it
  // ships and an existing one cannot quietly become decorative.
  //
  // Downstream means the fast log OR the DayEditor tab order — 'clinical' legitimately affects the
  // second and not the first, and demanding the first of every intent would have forced a fake
  // fast-log entry rather than the real effect.
  const EXTRA = {
    conceive: { effort: { effort: 'full' } },
    avoid: { preventGate: { preventConfirmed: true }, effort: { effort: 'full' } },
  };
  const baselineProfile = replay({ ...BASE, intent: d => ({ intents: pc.toggleIntent(d.intents, 'literacy') }) }).writes;
  const shape = w => JSON.stringify([
    ['menstrual', 'follicular', 'ovulation', 'luteal', 'pms'].map(phase => pc.rankLogControls({
      profile: w.profile, a: { phase, trackingGoal: w.trackingGoal, fertileStart: '2026-08-17' },
      entry: null, drspEnabled: false, isDecoy: false, today: '2026-08-16',
    })),
    pc.orderDayTabs(w.profile),
  ]);
  const baseline = shape(baselineProfile);
  for (const { id } of pc.INTENT_OPTIONS) {
    const r = replay({ ...BASE, ...(EXTRA[id] || {}), intent: d => ({ intents: pc.toggleIntent(d.intents, id) }) });
    if (pc.INERT_INTENTS.includes(id)) continue; // documented no-ops — see INERT_INTENTS
    assert.notEqual(shape(r.writes), baseline,
      `«${id}» changes nothing about the fast log OR the tab order — it is a decorative question. ` +
      `Either give it an effect or add it to INERT_INTENTS with a reason.`);
  }
  // And the two inert ones are inert ON PURPOSE, not by omission: literacy is the baseline itself,
  // undecided is answered later by §10's drift proposal.
  assert.deepEqual(pc.INERT_INTENTS, ['literacy', 'undecided']);
});

// --- literacy writes no tabs (2026-11-03) -------------------------------------------------------
// From 2026-09-06 (index task 28) literacy added the wiki tab for a menarche user. The tab was removed
// 2026-11-03 and the maintainers chose that the choice does nothing extra for her instead; the wiki is one tap
// away for everyone through the Insights search box.
const BASE_MENARCHE = {
  lifeStage: { lifeStage: 'menarche' }, menarcheMonth: { menarcheApprox: '2024-05' },
  contraception: { contraceptionMethod: null },
  lastPeriod: { lastDate: '2026-08-02' }, periodLength: { periodLen: 5 },
};

test('buildProfileWrites: literacy writes no enabledTabs for anyone, a menarche user included', () => {
  assert.equal(pc.promoteWikiTab, undefined, 'the promotion helper is gone with the tab');
  for (const base of [BASE_MENARCHE, BASE]) {
    const r = replay({ ...base, intent: d => ({ intents: pc.toggleIntent(d.intents, 'literacy') }) });
    assert.equal(r.writes.enabledTabs, undefined,
      'no enabledTabs write at all: the key must be absent so saveAll leaves her tabs alone');
  }
});

test('INTENT_OPTIONS: one shared list, every option complete, ids matching the profile schema', () => {
  // The settings page briefly carried its own shortened labels for the same eight answers, and the
  // short set lost distinctions the long one made — «علائم قبل از پریود» vs «الگو داشتن علائم»
  // became near-synonyms for two options that turn on different features.
  // PROFILE_INTENTS lives in engine.js (it is sanitizeProfile's whitelist); the options live here.
  // Cross-module on purpose: an option with no schema entry is silently dropped on save, and a
  // schema entry with no option is an intent nothing can ever set.
  assert.deepEqual(pc.INTENT_OPTIONS.map(o => o.id).sort(), [...PROFILE_INTENTS].sort(),
    'the rendered options and the persisted schema must be the same set');
  for (const o of pc.INTENT_OPTIONS) {
    const label = t(o.labelKey);
    const sub = t(o.subKey);
    assert.ok(label && label.length > 4, `${o.id} needs a real label`);
    assert.ok(sub && sub.length > 4, `${o.id} needs a sub saying what the app will do`);
  }
  const labels = pc.INTENT_OPTIONS.map(o => t(o.labelKey));
  assert.equal(new Set(labels).size, labels.length, 'no two options may share a label');
});

test('replay: the fast log alone still differs per intent for the ones that drive it', () => {
  // Narrower than the test above and kept separate: these four are specifically about what appears
  // in «ثبت سریع», which is §8's promise and the thing the maintainers checks by eye.
  const PHASES = ['menstrual', 'follicular', 'ovulation', 'luteal', 'pms'];
  const logFor = (writes) => PHASES.map(phase => pc.rankLogControls({
    profile: writes.profile,
    a: { phase, trackingGoal: writes.trackingGoal, fertileStart: '2026-08-17' },
    entry: null, drspEnabled: false, isDecoy: false, today: '2026-08-16',
  }).join('+')).join('|');

  const baseline = logFor(replay({ ...BASE, intent: d => ({ intents: pc.toggleIntent(d.intents, 'literacy') }) }).writes);
  // Sanity: the baseline must not be empty in every phase, or "differs from baseline" is trivially
  // satisfiable and this test proves nothing. (It did, briefly, when logFor was handed the whole
  // replay result instead of .writes — every profile came through as undefined and all five paths
  // produced an identical empty string.)
  assert.ok(baseline.replace(/[|]/g, '').length > 0, 'baseline must actually contain a control');
  for (const [intent, extra] of [['symptoms', {}], ['bleeding', {}], ['conceive', { effort: { effort: 'full' } }],
                                 ['avoid', { preventGate: { preventConfirmed: true }, effort: { effort: 'full' } }]]) {
    const r = replay({ ...BASE, ...extra, intent: d => ({ intents: pc.toggleIntent(d.intents, intent) }) });
    assert.notEqual(logFor(r.writes), baseline, `«${intent}» changes nothing about the fast log — the question is decorative`);
  }
});

// --- intent exclusivity (§12.5) -----------------------------------------------------------------

// --- Stale answers after «برگرد» (2026-11-29) ---------------------------------------------------
// The screens keep an answer when she goes back and changes an earlier one, so that going forward
// again restores it. Nothing may SAVE an answer to a question her final path no longer asks. Each
// vector below is a real path that did, before answeredDraft().
const STALE_BASE = {
  lifeStage: 'reproductive', menarcheApprox: null, intents: [], effort: null,
  contraceptionMethod: undefined, lastDate: '2026-11-15', periodLen: 5, cycleLen: 28, cycleStage: null,
  postpartumSince: null, postpartumBreastfeeding: false, preventConfirmed: false, trackingGoal: 'track',
};

test('stale answers: unticking «شناختن روزهای پرخطر» after confirming the safety gate does NOT save prevent mode', () => {
  // She confirmed the gate, went back to the intent screen and unticked the box. The gate (and the
  // effort question after it) left her path, but preventConfirmed stayed true in the draft, and
  // derivedTrackingGoal reads it first: she was saved in FAM prevent mode having taken it back.
  const draft = { ...STALE_BASE, intents: [], preventConfirmed: true, trackingGoal: 'prevent', effort: 'full' };
  assert.ok(!pc.questionsFor(draft).some(q => q.id === 'preventGate'), 'precondition: the gate is off her path');
  const w = pc.buildProfileWrites(draft, '2026-11-29');
  assert.equal(w.trackingGoal, 'track', 'an unasked safety gate cannot put her in prevent mode');
  assert.equal(w.profile.effort, 'minimal', 'nor record an answer to the effort question she was no longer asked');
  // Control: the same answers WITH the box still ticked keep prevent mode — the gate is honoured.
  assert.equal(pc.buildProfileWrites({ ...draft, intents: ['avoid'] }, '2026-11-29').trackingGoal, 'prevent');
});

test('stale answers: switching to «باردارم» after the adult questions saves none of them', () => {
  const draft = { ...STALE_BASE, lifeStage: 'pregnant', contraceptionMethod: 'shortActing',
    cycleStage: 'regular', cycleLen: 30, intents: ['symptoms'] };
  assert.deepEqual(pc.questionsFor(draft).map(q => q.id), ['lifeStage']);
  // A stale «شناختن روزهای پرخطر» tick must not put the safety gate on her path either: tapping
  // «باردارم» advanced straight to it.
  const withAvoid = { ...draft, intents: ['avoid'], preventConfirmed: true };
  assert.deepEqual(pc.questionsFor(withAvoid).map(q => q.id), ['lifeStage']);
  assert.equal(pc.nextQuestionId(withAvoid, 'lifeStage'), null);
  assert.equal(pc.buildProfileWrites(withAvoid, '2026-11-29').trackingGoal, 'track');
  const w = pc.buildProfileWrites(draft, '2026-11-29');
  assert.equal(w.contraception, null, 'no contraception she was never asked about');
  assert.deepEqual(w.profile.intents, []);
  assert.equal(w.drspEnabled, undefined, 'DRSP must not switch on from an intent screen she never saw');
  assert.equal(w.cycleStage, null);
  assert.deepEqual(pc.seedDaysFromOnboarding(draft, '2026-11-29'), {}, 'no seeded period: she was not asked for one');
  // Control: the same draft as an adult keeps every answer.
  const adult = pc.buildProfileWrites({ ...draft, lifeStage: 'reproductive' }, '2026-11-29');
  assert.equal(adult.contraception.method, 'shortActing');
  assert.equal(adult.drspEnabled, true);
});

test('stale answers: an adult who first picked menarche does not keep menarcheApprox', () => {
  // menarcheApprox widens the engine's irregularity band (figoVarBand), so a leftover one hides
  // real irregularity for an adult.
  const draft = { ...STALE_BASE, menarcheApprox: '2025-06' };
  assert.equal(pc.buildProfileWrites(draft, '2026-11-29').profile.menarcheApprox, null);
  assert.equal(pc.buildProfileWrites({ ...draft, lifeStage: 'menarche' }, '2026-11-29').profile.menarcheApprox, '2025-06', 'control');
});

test('stale answers: a cycle length answered as an adult adds no seeded prior period for a menarche user', () => {
  const draft = { ...STALE_BASE, lifeStage: 'menarche', cycleStage: 'regular', cycleLen: 30 };
  const seed = pc.seedDaysFromOnboarding(draft, '2026-11-29');
  assert.ok(!seed['2026-10-16'], 'the prior start comes only from a cycle-length answer she was asked for');
  assert.ok(pc.seedDaysFromOnboarding({ ...draft, lifeStage: 'reproductive' }, '2026-11-29')['2026-10-16'], 'control');
});

test('answeredDraft covers every question that writes an answer', () => {
  // A new question that writes a draft field must also say what that field resets to, or its
  // stale answer is saved. lifeStage is always asked; mrsOffer writes nothing.
  const ids = pc.ONBOARDING_QUESTIONS.map(q => q.id).filter(id => id !== 'lifeStage' && id !== 'mrsOffer');
  assert.deepEqual([...pc.ANSWER_RESETTING_QUESTIONS].sort(), [...ids].sort());
});

test('answeredDraft leaves every answer on her path untouched', () => {
  // Over the full golden matrix of answer sets: whatever is still asked keeps its answer, so the
  // fix can only ever remove a stale answer, never a live one.
  for (const lifeStage of pc.LIFE_STAGE_OPTIONS.map(o => o.id)) {
    for (const intents of [[], ['avoid'], ['conceive'], ['symptoms', 'bleeding']]) {
      // A menarche girl is not offered conceive/avoid (intentOptionsFor); that drop has its own test.
      if (lifeStage === 'menarche' && (intents.includes('avoid') || intents.includes('conceive'))) continue;
      for (const preventConfirmed of intents.includes('avoid') ? [false, true] : [false]) {
        const draft = { ...STALE_BASE, lifeStage, intents, preventConfirmed, effort: 'full',
          menarcheApprox: lifeStage === 'menarche' ? '2025-06' : null,
          postpartumSince: lifeStage === 'postpartum' ? '2026-09-01' : null,
          contraceptionMethod: 'shortActing', cycleStage: lifeStage === 'menarche' ? null : 'regular' };
        const asked = pc.questionsFor(draft).map(q => q.id);
        const kept = pc.answeredDraft(draft);
        assert.deepEqual(pc.questionsFor(kept).map(q => q.id), asked, `${lifeStage}/${intents}: idempotent`);
        for (const [id, field] of [['menarcheMonth', 'menarcheApprox'], ['postpartumDetails', 'postpartumSince'],
          ['contraception', 'contraceptionMethod'], ['lastPeriod', 'lastDate'], ['cycleLength', 'cycleStage'],
          ['intent', 'intents'], ['preventGate', 'preventConfirmed'], ['effort', 'effort']]) {
          if (asked.includes(id)) assert.deepEqual(kept[field], draft[field], `${lifeStage}/${intents}: ${field} kept`);
        }
      }
    }
  }
});

// --- Batch A (2026-11-29): skip, honest seed, explicit gate, hormonal methods ---------------------
test('skip: «یادم نیست» seeds nothing, drops the period-length question, and says so on finishing', () => {
  const draft = { ...STALE_BASE, lastDate: '', lastPeriodSkipped: true };
  const ids = pc.questionsFor(draft).map(q => q.id);
  assert.ok(ids.includes('lastPeriod') && !ids.includes('periodLength'), 'period length only seeds a dated period');
  assert.ok(ids.includes('cycleLength'), 'cycle length still tells the engine whether she is irregular');
  assert.deepEqual(pc.seedDaysFromOnboarding(draft, '2026-11-29'), {}, 'no invented date');
  assert.equal(pc.welcomePingKey(draft, '2026-11-29', false), 'app.ping.profileWelcomeNoPeriod',
    '«your first prediction is ready» would be false');
  // Control: not skipped, the question is back.
  assert.ok(pc.questionsFor({ ...draft, lastPeriodSkipped: false }).some(q => q.id === 'periodLength'));
});

test('welcomePingKey: «first prediction ready» only when a period was seeded', () => {
  const T = '2026-11-29';
  assert.equal(pc.welcomePingKey({ ...STALE_BASE }, T, false), 'app.ping.profileWelcome');
  assert.equal(pc.welcomePingKey({ ...STALE_BASE, lifeStage: 'pregnant' }, T, false), 'app.ping.profileWelcomePlain');
  assert.equal(pc.welcomePingKey({ ...STALE_BASE, lifeStage: 'postpartum', postpartumSince: '2026-10-01' }, T, false), 'app.ping.profileWelcomePlain');
  assert.equal(pc.welcomePingKey({ ...STALE_BASE }, T, true), 'app.ping.profileUpdated', 'a re-run over real history');
});

test('seed: every seeded day is plain medium with no invented field, and the prior period is whole', () => {
  // Before 2026-11-29 a 7-day answer seeded medium, heavy×3, light×3 plus cramp:0 / empty symptom
  // lists: three "heavy" days she never logged (enough for half of heavyFlowNote), and zeros that
  // counted as "logged, no symptoms". The prior start was a single day.
  const draft = { ...STALE_BASE, lastDate: '2026-11-10', periodLen: 7, cycleStage: 'regular', cycleLen: 30 };
  const seed = pc.seedDaysFromOnboarding(draft, '2026-11-29');
  for (const [iso, e] of Object.entries(seed)) assert.deepEqual(e, { flow: 'medium' }, iso);
  const dates = Object.keys(seed).sort();
  assert.equal(dates.length, 14, 'two whole 7-day periods');
  assert.equal(dates[0], '2026-10-11', 'the prior period starts one cycle length earlier');
  assert.ok(seed['2026-10-17'] && !seed['2026-10-18'], 'and lasts as long as the one she described');
  // Still never a day after today.
  const late = pc.seedDaysFromOnboarding({ ...draft, lastDate: '2026-11-27' }, '2026-11-29');
  assert.ok(!late['2026-11-30']);
});

test('seed: the seeded period can no longer fire heavyFlowNote on its own data', () => {
  const api = require(path.join(__dirname, '..', 'src', 'engine.js'));
  const days = pc.seedDaysFromOnboarding({ ...STALE_BASE, lastDate: '2026-09-01', periodLen: 7, cycleStage: 'regular', cycleLen: 30 }, '2026-11-29');
  // One real period she logged herself, heavy for three days.
  ['medium', 'heavy', 'heavy', 'heavy', 'light', 'light'].forEach((flow, i) => { days[api.addISO('2026-10-01', i)] = { flow }; });
  api.setToday('2026-10-20');
  try {
    assert.equal(api.analyze(days, 'track', 'regular').heavyFlowNote, null,
      'one heavy period of hers plus seeded data is not "repeated heavy periods"');
  } finally { api.setToday(null); }
});

test('hormonal methods: the onboarding list is engine.js\'s list, and copper is not on it', () => {
  const api = require(path.join(__dirname, '..', 'src', 'engine.js'));
  assert.deepEqual([...pc.HORMONAL_ONBOARDING_METHODS].sort(), [...api.HORMONAL_CONTRACEPTION_METHODS].sort());
  assert.equal(pc.usesHormonalMethod({ ...STALE_BASE, contraceptionMethod: 'shortActing' }), true);
  assert.equal(pc.usesHormonalMethod({ ...STALE_BASE, contraceptionMethod: 'copperIud' }), false);
  assert.equal(pc.usesHormonalMethod({ ...STALE_BASE, lifeStage: 'pregnant', contraceptionMethod: 'larc' }), false,
    'a stale answer is not a method she has');
});

test('rankLogControls: no BBT / mucus / LH prompts on a hormonal method; copper IUD keeps them', () => {
  const profile = { lifeStage: 'reproductive', intents: ['conceive'] };
  const on = a => pc.rankLogControls({ profile, a, today: '2026-06-18' });
  assert.deepEqual(on({ phase: 'luteal', trackingGoal: 'conceive', contraception: true }), [],
    'the engine discards BBT on hormonal days: a daily prompt for it is a chore with no use');
  assert.deepEqual(on({ phase: 'ovulation', trackingGoal: 'prevent', contraception: true }), ['sex'],
    'sex stays near the window (missed doses, EC)');
  // Copper IUD: a.contraception is false (hormonal-only), her ovulation is intact.
  assert.deepEqual(on({ phase: 'luteal', trackingGoal: 'conceive', contraception: false, contraceptionActive: true, contraceptionMethod: 'copperIud' }), ['bbt', 'mucus']);
  // Control: the same day without a method.
  assert.deepEqual(on({ phase: 'ovulation', trackingGoal: 'prevent' }), ['bbt', 'mucus', 'lh', 'sex']);
});

test('safety gate: its answer is reset with it when the gate leaves her path', () => {
  const kept = pc.answeredDraft({ ...STALE_BASE, intents: [], preventConfirmed: false, preventAnswered: true });
  assert.equal(kept.preventAnswered, false, 'back on the gate later, it must be answered again');
  const onPath = pc.answeredDraft({ ...STALE_BASE, intents: ['avoid'], preventConfirmed: false, preventAnswered: true });
  assert.equal(onPath.preventAnswered, true, 'control');
});

// --- Batch B (2026-11-29): menarche girls -----------------------------------------------------------
test('menarche: the intent screen does not offer conceive or avoid; every other stage gets the full list', () => {
  const ids = stage => pc.intentOptionsFor(stage).map(o => o.id);
  assert.ok(!ids('menarche').includes('conceive') && !ids('menarche').includes('avoid'));
  assert.ok(ids('menarche').includes('symptoms') && ids('menarche').includes('bleeding'), 'only those two go');
  for (const stage of ['reproductive', 'perimenopause', 'postpartum', 'undisclosed', null]) {
    assert.deepEqual(ids(stage), pc.INTENT_OPTIONS.map(o => o.id), `${stage}: unfiltered`);
  }
});

test('menarche: a stale conceive/avoid tick from an earlier answer is never saved, and the gate leaves her path', () => {
  // She answered as an adult, ticked both, confirmed the gate, then went back and picked menarche.
  const draft = { ...STALE_BASE, lifeStage: 'menarche', intents: ['avoid', 'symptoms'], preventConfirmed: true, preventAnswered: true };
  assert.ok(!pc.questionsFor(draft).some(q => q.id === 'preventGate' || q.id === 'effort'));
  const w = pc.buildProfileWrites(draft, '2026-11-29');
  assert.deepEqual(w.profile.intents, ['symptoms']);
  assert.equal(w.trackingGoal, 'track');
  assert.equal(pc.buildProfileWrites({ ...STALE_BASE, lifeStage: 'menarche', intents: ['conceive'] }, '2026-11-29').trackingGoal, 'track');
  // Control: the same answers as an adult keep prevent mode.
  assert.equal(pc.buildProfileWrites({ ...draft, lifeStage: 'reproductive' }, '2026-11-29').trackingGoal, 'prevent');
});

test('menarche: the contraception question asks about medication, with no copper IUD', () => {
  const teen = pc.contraceptionOptionsFor('menarche'), adult = pc.contraceptionOptionsFor('reproductive');
  assert.deepEqual(teen.map(o => o.id), ['shortActing', 'larc', 'injectable', null]);
  assert.deepEqual(adult.map(o => o.id), ['shortActing', 'larc', 'injectable', 'copperIud', null]);
  assert.equal(teen[0].titleKey, 'onboarding.contraceptionOption.shortActingMenarche');
  assert.equal(pc.contraceptionCopyFor('menarche').titleKey, 'onboarding.contraception.titleMenarche');
  assert.equal(pc.contraceptionCopyFor('reproductive').titleKey, 'onboarding.contraception.title');
  // Every id she can pick is one the engine knows, so the medication framing changes nothing downstream.
  const w = pc.buildProfileWrites({ ...STALE_BASE, lifeStage: 'menarche', contraceptionMethod: 'shortActing' }, '2026-11-29');
  assert.equal(w.contraception.method, 'shortActing');
  // A stale copper IUD from an adult answer is dropped.
  assert.equal(pc.buildProfileWrites({ ...STALE_BASE, lifeStage: 'menarche', contraceptionMethod: 'copperIud' }, '2026-11-29').contraception, null);
});

// --- Batches C/D (2026-11-29) -------------------------------------------------------------------------
test('intentSubKeyFor: a card promises the DRSP form exactly when onboarding will switch it on', () => {
  // The sub is the app's promise about what the answer does. For every stage that sees the intent
  // screen, the DRSP-naming sub must appear iff buildProfileWrites actually enables DRSP.
  const DRSP_SUBS = ['intentOption.symptoms.sub', 'intentOption.patterns.sub'];
  for (const lifeStage of pc.LIFE_STAGE_OPTIONS.map(o => o.id)) {
    if (!pc.questionsFor({ lifeStage }).some(q => q.id === 'intent')) continue;
    for (const o of pc.intentOptionsFor(lifeStage)) {
      const key = pc.intentSubKeyFor(o, lifeStage);
      const enables = 'drspEnabled' in pc.buildProfileWrites({ lifeStage, intents: [o.id] }, '2026-11-29');
      assert.equal(DRSP_SUBS.includes(key), enables, `${lifeStage}/${o.id}: sub ${key} vs drspEnabled ${enables}`);
    }
  }
  assert.equal(pc.intentSubKeyFor({ id: 'symptoms', subKey: 'intentOption.symptoms.sub' }, 'menarche'), 'intentOption.symptoms.subNoDrsp');
  assert.equal(pc.intentSubKeyFor({ id: 'clinical', subKey: 'intentOption.clinical.sub' }, 'menarche'), 'intentOption.clinical.sub');
});

test('cycle-length screen state is reset with the question', () => {
  const kept = pc.answeredDraft({ ...STALE_BASE, lifeStage: 'pregnant', cycleLengthAnswered: true });
  assert.equal(kept.cycleLengthAnswered, false);
});

test('toggleIntent: «شناختن روزهای پرخطر» and «می‌خوام باردار بشم» cancel each other (2026-11-29)', () => {
  assert.deepEqual(pc.toggleIntent(['avoid'], 'conceive'), ['conceive']);
  assert.deepEqual(pc.toggleIntent(['conceive'], 'avoid'), ['avoid']);
  assert.deepEqual(pc.toggleIntent(['symptoms', 'avoid', 'bleeding'], 'conceive'), ['symptoms', 'bleeding', 'conceive'],
    'only the opposite goal is cleared; every other answer stays');
  assert.deepEqual(pc.toggleIntent(['conceive', 'symptoms'], 'conceive'), ['symptoms'], 'unticking is still just unticking');
});

test('toggleIntent: «فقط می‌خوام بدنم رو بهتر بشناسم» and «الان مطمئن نیستم» are both exclusive', () => {
  assert.deepEqual(pc.toggleIntent(['symptoms', 'bleeding'], 'literacy'), ['literacy'],
    'picking a "nothing specific applies" answer clears the specific ones');
  assert.deepEqual(pc.toggleIntent(['symptoms'], 'undecided'), ['undecided']);
  assert.deepEqual(pc.toggleIntent(['literacy'], 'avoid'), ['avoid'],
    'and picking a specific one clears them, rather than leaving a self-contradictory pair');
  assert.deepEqual(pc.toggleIntent(['symptoms'], 'bleeding'), ['symptoms', 'bleeding'],
    'ordinary intents still combine freely');
  assert.deepEqual(pc.toggleIntent(['symptoms', 'bleeding'], 'symptoms'), ['bleeding'], 'toggles off');
  assert.deepEqual(pc.toggleIntent(undefined, 'avoid'), ['avoid']);
});

// --- buildProfileWrites -------------------------------------------------------------------------

test('buildProfileWrites: NEVER emits calSystem — the onboarding date picker must not set the app-wide calendar', () => {
  // App.jsx has carried this note since the original flow: the شمسی/میلادی toggle on the date
  // picker is only how she TYPED the date. A mechanical answer→write mapping would undo it, which
  // is exactly why the mapping is pinned here instead of trusted to a comment.
  const w = pc.buildProfileWrites({ lifeStage: 'reproductive', obCal: 'gregorian', lastDate: '2026-06-01' }, '2026-06-17');
  assert.ok(!('calSystem' in w));
});

test('buildProfileWrites: ticking «نگرانم باردار بشم» alone does NOT reach trackingGoal=prevent — only the safety gate does', () => {
  // §11.5. The checkbox is a much weaker statement than "I am using this app as my contraception";
  // mapping it silently would over-claim what she said AND bypass the FAM warning copy.
  const worried = pc.buildProfileWrites({ lifeStage: 'reproductive', intents: ['avoid'] }, '2026-06-17');
  assert.equal(worried.trackingGoal, 'track');
  const confirmed = pc.buildProfileWrites({ lifeStage: 'reproductive', intents: ['avoid'], preventConfirmed: true }, '2026-06-17');
  assert.equal(confirmed.trackingGoal, 'prevent');
});

test('buildProfileWrites: writes the EXISTING top-level fields, which stay authoritative (§13)', () => {
  const w = pc.buildProfileWrites({
    lifeStage: 'perimenopause', intents: ['symptoms', 'clinical'], cycleStage: 'irregular',
    contraceptionMethod: 'copperIud', menarcheApprox: '1988-05',
  }, '2026-06-17');
  // menarcheApprox is asked only on the menarche path (2026-11-29, answeredDraft): a perimenopausal
  // draft carrying one is a stale answer, and saving it would widen her irregularity band.
  assert.equal(w.perimenopauseFlag, true);
  assert.equal(w.cycleStage, 'irregular');
  assert.deepEqual(w.contraception, { method: 'copperIud', since: '2026-06-17', stoppedAt: null });
  assert.equal(w.pregnantSince, null);
  assert.equal(w.onboarded, true);
  assert.equal(w.profile.lifeStage, 'perimenopause');
  assert.equal(w.profile.menarcheApprox, null);
  assert.equal(w.profile.completedAt, '2026-06-17');
});

test('buildProfileWrites: pregnant sets pregnantSince to today and leaves everything cycle-shaped alone', () => {
  const w = pc.buildProfileWrites({ lifeStage: 'pregnant' }, '2026-06-17');
  assert.equal(w.pregnantSince, '2026-06-17');
  assert.equal(w.postpartumSince, null);
  assert.equal(w.trackingGoal, 'track');
  assert.equal(w.cycleStage, null);
  assert.equal(w.contraception, null);
});

test('buildProfileWrites: menarche forces cycleStage="new" so the engine applies the developmental band', () => {
  const w = pc.buildProfileWrites({ lifeStage: 'menarche', menarcheApprox: '2025-09', cycleStage: 'regular' }, '2026-06-17');
  assert.equal(w.cycleStage, 'new', 'the life-stage answer wins over a stale cycleStage in the draft');
});

test('buildProfileWrites: never writes enabledSymptoms, and only ever writes drspEnabled TRUE', () => {
  // enabledSymptoms: null ALREADY means the default set, so writing the defaults explicitly would
  // only freeze them against a future change to that list (§4 wants detection to narrow it later).
  const symptomatic = pc.buildProfileWrites({ lifeStage: 'reproductive', intents: ['symptoms'] }, '2026-06-17');
  assert.ok(!('enabledSymptoms' in symptomatic));

  // drspEnabled reversed 2026-08-16 (was: "promotes DRSP, does not switch it on"). See
  // DRSP_AUTO_INTENTS for the reversal and the objection that lost.
  assert.equal(symptomatic.drspEnabled, true);
  assert.equal(symptomatic.profile.drspPromptSince, '2026-06-17', 'and the two-cycle clock starts');
  // `lifeStage` added to this fixture 2026-09-06: the auto-enable is gated on it now, and a draft
  // without one fails CLOSED, so the bare `{intents:['patterns']}` this used to pass stopped
  // exercising the assertion it was making.
  assert.equal(pc.buildProfileWrites({ lifeStage: 'reproductive', intents: ['patterns'] }, '2026-06-17').drspEnabled, true,
    'the chip whose own sub line promises the DRSP form must not be the one that withholds it');

  // The KEY must be absent, not `false`, for everyone else. saveAll treats undefined as "leave the
  // device's value alone"; writing false would mean re-running onboarding silently revokes a form
  // she has been filling in for weeks.
  const other = pc.buildProfileWrites({ lifeStage: 'reproductive', intents: ['bleeding'] }, '2026-06-17');
  assert.ok(!('drspEnabled' in other), 'absent, so it can never turn DRSP off');
  assert.equal(other.profile.drspPromptSince, null);
  assert.ok(!('drspEnabled' in pc.buildProfileWrites({}, '2026-06-17')));
});

test('buildProfileWrites: DRSP does NOT auto-enable at menarche, whatever she ticks (task 25)', () => {
  // The sharpest safety item in the 2026-09-04 index, and it was one missing condition. Until
  // 2026-09-06 the auto-enable read INTENT only — while the very next line of buildProfileWrites
  // read `d.lifeStage` to choose a cycleStage. The code knew and did not use it.
  //
  // Concretely: a 13-year-old ticks «علائم قبل از پریود اذیتم می‌کنه» — what a girl with bad cramps
  // ticks — and a daily form switches on asking her to rate «ناامیدی» (hopelessness), «احساس گناه»
  // (guilt), rejection sensitivity and anxiety. AGENTS.md classes DRSP as a psychiatric record and
  // the decoy strip removes it for that reason. The recorded objection to auto-enabling was argued
  // about ADULTS; nobody decided it for adolescents.
  for (const intent of ['symptoms', 'patterns']) {
    const w = pc.buildProfileWrites({ lifeStage: 'menarche', intents: [intent] }, '2026-06-17');
    assert.ok(!('drspEnabled' in w),
      `menarche + '${intent}' must not auto-enable daily hopelessness/guilt ratings`);
    assert.equal(w.profile.drspPromptSince, null, 'and the prompt clock must not start either');
  }
  // She can still turn it on herself from the Settings row — demoted, not removed, per §9.
});

test('buildProfileWrites: the DRSP life-stage gate is an ALLOWLIST — unknown stages fail closed', () => {
  // A blocklist (`lifeStage !== 'menarche'`) would auto-enable every future life stage by default
  // and exclude it only if someone remembered. engine.js's `hasMissableDose()` made exactly this
  // switch for exactly this reason. For a psychiatric record the safe default is OFF.
  const off = ['menarche', 'undisclosed', undefined, null, 'somethingNew'];
  for (const stage of off) {
    const w = pc.buildProfileWrites({ lifeStage: stage, intents: ['symptoms'] }, '2026-06-17');
    assert.ok(!('drspEnabled' in w), `stage ${JSON.stringify(stage)} must fail closed`);
  }
  // `undisclosed` is deliberately in that list: it is what a girl who does not want to say picks,
  // and it is DECOY_PROFILE's own value. The cost — an adult who chose it must use the Settings
  // toggle — is the behaviour every user had before 2026-08-16.
  const on = ['reproductive', 'perimenopause', 'pregnant', 'postpartum'];
  for (const stage of on) {
    assert.equal(pc.intentWantsDrsp(['symptoms'], stage), true, `stage ${stage} must still auto-enable for adults`);
  }
  // Through onboarding, the three stages that reach the intent screen. A pregnant user is not asked
  // her intents there (2026-11-29: answeredDraft drops intents she was not asked), so her route to
  // the auto-start is «پروفایل من», which calls intentWantsDrsp directly.
  for (const stage of ['reproductive', 'perimenopause', 'postpartum']) {
    const w = pc.buildProfileWrites({ lifeStage: stage, intents: ['symptoms'] }, '2026-06-17');
    assert.equal(w.drspEnabled, true, `onboarding, stage ${stage}`);
  }
  assert.ok(!('drspEnabled' in pc.buildProfileWrites({ lifeStage: 'pregnant', intents: ['symptoms'] }, '2026-06-17')),
    'onboarding never asked a pregnant user her intents, so it cannot act on any');
});

test('drspPromptWindowOpen: three period starts close it — two complete cycles, counted by bleeding', () => {
  const p = { drspPromptSince: '2026-03-10' };
  const h = starts => ({ cycleHistory: starts.map(start => ({ start, periodLen: 5, cycleLen: 28 })) });

  assert.equal(pc.drspPromptWindowOpen(p, h([])), true, 'nothing logged yet — she owes two cycles');
  assert.equal(pc.drspPromptWindowOpen(p, h(['2026-04-01'])), true);
  assert.equal(pc.drspPromptWindowOpen(p, h(['2026-04-01', '2026-04-29'])), true, 'one complete cycle');
  assert.equal(pc.drspPromptWindowOpen(p, h(['2026-04-01', '2026-04-29', '2026-05-27'])), false,
    'three starts = two complete cycles between them = the engine has what it needs');

  // Starts from BEFORE she opted in must not count toward the window — otherwise a user with
  // history closes it the instant she ticks the intent and is never prompted once.
  assert.equal(pc.drspPromptWindowOpen(p, h(['2026-01-01', '2026-01-29', '2026-02-26'])), true);

  // A manual opt-in has no anchor and is never boxed: she went looking for the setting.
  assert.equal(pc.drspPromptWindowOpen({ drspPromptSince: null }, h(['a', 'b', 'c', 'd'])), true);
  assert.equal(pc.drspPromptWindowOpen(null, null), true);
  assert.equal(pc.drspPromptWindowOpen({ drspPromptSince: '2026-03-10' }, {}), true, 'no history, no crash');
});

test('rankLogControls: the DRSP prompt expires for the auto-started cohort, never for a manual opt-in', () => {
  const done = ['2026-04-01', '2026-04-29', '2026-05-27'].map(start => ({ start, periodLen: 5, cycleLen: 28 }));
  const call = profile => pc.rankLogControls({
    profile, a: { phase: 'follicular', trackingGoal: 'track', cycleHistory: done },
    entry: null, drspEnabled: true, isDecoy: false, today: '2026-06-18',
  });
  assert.deepEqual(call({ lifeStage: 'reproductive', intents: ['symptoms'], drspPromptSince: null }), ['drsp'],
    'she enabled it herself; the prompt is hers to keep');
  assert.deepEqual(call({ lifeStage: 'reproductive', intents: ['symptoms'], drspPromptSince: '2026-03-10' }), [],
    'auto-started and two cycles collected — stop asking daily');
  // Closing the PROMPT must not disable the feature: the form is still in the day editor. This is
  // the "demote, never hide" rule applied to a nudge rather than a tab.
  assert.equal(pc.dayTabForControl('drsp'), 'energy');
});

test('buildProfileWrites: tolerates a completely empty draft', () => {
  assert.doesNotThrow(() => pc.buildProfileWrites({}, '2026-06-17'));
  assert.doesNotThrow(() => pc.buildProfileWrites(undefined, '2026-06-17'));
  assert.equal(pc.buildProfileWrites({}, '2026-06-17').profile.lifeStage, 'undisclosed');
});

test('seedDaysFromOnboarding: seeds the period she reported, clipped at today, plus a prior start when she gave a cycle length', () => {
  const seed = pc.seedDaysFromOnboarding({ lastDate: '2026-06-01', periodLen: 5, cycleStage: 'regular', cycleLen: 28 }, '2026-06-17');
  // The prior start is a whole period of the length she gave (2026-11-29), not a single day.
  assert.deepEqual(Object.keys(seed).sort(), ['2026-05-04', '2026-05-05', '2026-05-06', '2026-05-07', '2026-05-08',
    '2026-06-01', '2026-06-02', '2026-06-03', '2026-06-04', '2026-06-05']);
  assert.equal(seed['2026-06-01'].flow, 'medium');
  // Future days are never seeded — a period reported as starting yesterday must not write flow
  // onto days that haven't happened.
  const clipped = pc.seedDaysFromOnboarding({ lastDate: '2026-06-16', periodLen: 5 }, '2026-06-17');
  assert.deepEqual(Object.keys(clipped).sort(), ['2026-06-16', '2026-06-17']);
  assert.deepEqual(pc.seedDaysFromOnboarding({ lastDate: '' }, '2026-06-17'), {});
});

// --- orderDayTabs (§9: demote, never hide) --------------------------------------------------------

test('orderDayTabs: the returned order is ALWAYS a permutation of every tab id — "demote, never hide" as an executable invariant', () => {
  // Hard-hiding a tab recreates the exact "I can't do X unless Y" bug class this codebase has a
  // dedicated skill for chasing, and strands any user whose situation changed before her profile did.
  const stages = [...pc.ONBOARDING_QUESTIONS.map(() => null), 'pregnant', 'postpartum', 'menarche', 'reproductive', 'perimenopause', 'undisclosed', undefined];
  const intentSets = [[], ['bleeding'], ['symptoms'], ['avoid'], ['conceive'], ['symptoms', 'bleeding', 'clinical']];
  const efforts = ['minimal', 'moderate', 'full', undefined];
  const expected = [...pc.DAY_TAB_IDS].sort();
  for (const lifeStage of stages) for (const intents of intentSets) for (const effort of efforts) {
    const { order, defaultTab } = pc.orderDayTabs({ lifeStage, intents, effort });
    assert.deepEqual([...order].sort(), expected, `lost or duplicated a tab for ${lifeStage}/${intents}/${effort}`);
    assert.ok(order.includes(defaultTab), 'the default tab must be one of the tabs');
  }
});

test('orderDayTabs: with no profile at all it returns today\'s exact layout, so nothing changes for an existing user', () => {
  assert.deepEqual(pc.orderDayTabs(null).order, pc.DAY_TAB_IDS);
  assert.deepEqual(pc.orderDayTabs({}).order, pc.DAY_TAB_IDS);
  // 'bleed' is the app's shipped default tab and stays that way until a profile signal moves it —
  // the strip ORDER and the DEFAULT are two separate decisions.
  assert.equal(pc.orderDayTabs(null).defaultTab, 'bleed');
  // And no demotion at all without a profile signal. A blanket primaryCount would have made
  // «علائم و درد» and «رابطه جنسی» vanish behind «بیشتر» for every user who onboarded before this
  // shipped — the harm §9's rule exists to prevent, arriving via the mechanism meant to honour it.
  assert.equal(pc.orderDayTabs(null).primaryCount, pc.DAY_TAB_IDS.length);
  assert.equal(pc.orderDayTabs({ intents: [], effort: 'minimal' }).primaryCount, pc.DAY_TAB_IDS.length);
  assert.equal(pc.orderDayTabs({ intents: ['bleeding'] }).primaryCount, pc.PRIMARY_DAY_TABS,
    'but a real signal does demote — otherwise the feature does nothing');
});

test('orderDayTabs: the profile actually moves things — symptothermal leads with clinical, heavy bleeding leads with bleed', () => {
  assert.equal(pc.orderDayTabs({ intents: ['conceive'] }).defaultTab, 'clinical');
  assert.equal(pc.orderDayTabs({ intents: ['avoid'] }).defaultTab, 'clinical');
  assert.equal(pc.orderDayTabs({ intents: ['bleeding'] }).defaultTab, 'bleed');
  assert.equal(pc.orderDayTabs({ intents: ['symptoms'] }).defaultTab, 'symptoms');
  // Pregnancy/postpartum suspend predictions and make fertility inputs meaningless, so the
  // clinical/discharge/sex trio drops behind everything she might actually still log.
  const pp = pc.orderDayTabs({ lifeStage: 'postpartum', intents: [] });
  assert.equal(pp.defaultTab, 'bleed');
  assert.ok(pp.order.indexOf('sex') > pp.order.indexOf('energy'));
  assert.ok(pp.order.indexOf('discharge') >= pc.PRIMARY_DAY_TABS, 'demoted behind «بیشتر», not removed');
  assert.ok(pp.order.indexOf('sex') >= pc.PRIMARY_DAY_TABS);
});

// --- orderDayTabs forecast pin (2026-09-14) -------------------------------------------------------

test('orderDayTabs: a predicted bleeding or fertile day pins its tab into the first two slots, whatever the profile says', () => {
  // The point of the pin: the profile is what she told us months ago, the forecast is what is
  // happening to her today. A user whose only stated intent is «علائم» still needs «خونریزی» in
  // front of her on the day the calendar says she is bleeding.
  const symptomsOnly = { lifeStage: 'reproductive', intents: ['symptoms'] };
  const baseline = pc.orderDayTabs(symptomsOnly).order;
  // Since 2026-10-11 bleeding is never further back than second on any day (BLEED_MAX_INDEX), so
  // what the bleeding pin adds is the FIRST slot.
  assert.equal(baseline.indexOf('bleed'), pc.BLEED_MAX_INDEX,
    'baseline must hold bleed at its floor, not in front, or this vector proves nothing');
  assert.ok(baseline.indexOf('discharge') >= pc.FORECAST_PINNED_SLOTS,
    'baseline must actually bury discharge, or this vector proves nothing');

  const bleeding = pc.orderDayTabs(symptomsOnly, { forecast: { bleeding: true } }).order;
  assert.equal(bleeding.indexOf('bleed'), 0, 'on a bleeding day «خونریزی» comes first');

  const fertile = pc.orderDayTabs(symptomsOnly, { forecast: { fertile: true } }).order;
  assert.ok(fertile.indexOf('discharge') < pc.FORECAST_PINNED_SLOTS);

  // A day that is legitimately BOTH — short cycles reach that overlap, which is why Calendar.jsx
  // paints the fertile window as an independent overlay rather than letting period suppress it.
  const both = pc.orderDayTabs(symptomsOnly, { forecast: { bleeding: true, fertile: true } }).order;
  assert.ok(both.indexOf('bleed') < pc.FORECAST_PINNED_SLOTS);
  assert.ok(both.indexOf('discharge') < pc.FORECAST_PINNED_SLOTS);
  assert.ok(both.indexOf('bleed') < both.indexOf('discharge'),
    'on a day that is both, bleeding is the more urgent of the two');
});

test('orderDayTabs: the pin is a no-op when the tab is already in the first two slots', () => {
  // It guarantees a POSITION, it does not reshuffle. A conceive profile already leads with
  // clinical then discharge; a fertile day must not demote clinical to make a point.
  const conceive = { lifeStage: 'reproductive', intents: ['conceive'] };
  // Her profile already leads with clinical then discharge, so the fertile pin keeps exactly those
  // two in front (bleeding's floor steps back to third on a fertile day rather than splitting them).
  assert.deepEqual(pc.orderDayTabs(conceive, { forecast: { fertile: true } }).order.slice(0, 2),
    ['clinical', 'discharge']);
  const bleedingIntent = { lifeStage: 'reproductive', intents: ['bleeding'] };
  assert.deepEqual(pc.orderDayTabs(bleedingIntent, { forecast: { bleeding: true } }).order,
    pc.orderDayTabs(bleedingIntent).order);
});

test('orderDayTabs: the pin cannot trigger demotion, change the default tab, or lose a tab', () => {
  // Containment, the same three ways hasContraception needed it (see hasSignal's comment). The pin
  // runs on the finished order and never touches `score`, so:
  //   - primaryCount is unchanged: a user with no profile signal still sees all six tabs.
  //   - defaultTab is unchanged: which panel is OPEN when the editor appears is a separate
  //     decision from strip order, and the forecast is deliberately not allowed to make it.
  //   - the order stays a permutation: "demote, never hide" still holds.
  const expected = [...pc.DAY_TAB_IDS].sort();
  const forecasts = [undefined, {}, { bleeding: true }, { fertile: true },
                     { bleeding: true, fertile: true }];
  const profiles = [null, {}, { intents: [] }, { intents: ['symptoms'] }, { intents: ['bleeding'] },
                    { intents: ['conceive'] }, { intents: ['avoid'] }, { intents: ['clinical'] },
                    { lifeStage: 'pregnant', intents: [] }, { lifeStage: 'postpartum', intents: [] },
                    { lifeStage: 'menarche', intents: ['literacy'] }];
  for (const profile of profiles) for (const forecast of forecasts) for (const hasContraception of [false, true]) {
    const withPin = pc.orderDayTabs(profile, { forecast, hasContraception });
    const without = pc.orderDayTabs(profile, { hasContraception });
    assert.deepEqual([...withPin.order].sort(), expected, 'lost or duplicated a tab');
    assert.equal(withPin.primaryCount, without.primaryCount, 'the pin must not cause demotion');
    assert.equal(withPin.defaultTab, without.defaultTab, 'the pin must not move the landing tab');
  }
});

test('orderDayTabs: pregnancy and postpartum need no special case — the forecast has nothing to say there', () => {
  // Predictions are suspended in both states, so forecastWindows() returns empty sets and `fertile`
  // is never true for these users. `bleeding` still can be, from REAL logged flow, and promoting
  // «خونریزی» for a postpartum woman who is actually bleeding is correct — that branch already
  // scores bleed highest, so the pin is a no-op there rather than an override of it.
  for (const lifeStage of ['pregnant', 'postpartum']) {
    const p = { lifeStage, intents: [] };
    const pinned = pc.orderDayTabs(p, { forecast: { bleeding: true } });
    assert.equal(pinned.order[0], 'bleed');
    assert.deepEqual(pinned.order, pc.orderDayTabs(p).order, 'nothing moved');
    assert.ok(pinned.order.indexOf('discharge') >= pc.PRIMARY_DAY_TABS,
      'fertility inputs stay demoted while predictions are suspended');
  }
});

test('orderDayTabs: «خونریزی» is never further back than second, on any day, for any profile (2026-10-11)', () => {
  // the maintainers' report: a conceive/avoid + symptoms profile, the day after her period, saw bleeding
  // fifth of six — temperature, symptoms, discharge, sex, then bleeding. That exact profile first.
  const reported = { lifeStage: 'reproductive', intents: ['avoid', 'symptoms'] };
  const r = pc.orderDayTabs(reported, { hasContraception: true });
  assert.equal(r.order[0], 'clinical', 'the floor must not take the first slot from temperature');
  assert.equal(r.order[1], 'bleed');
  assert.equal(r.defaultTab, 'clinical', 'the floor moves the strip, never the landing tab');

  const profiles = [null, {}, { intents: [] }, { intents: ['symptoms'] }, { intents: ['bleeding'] },
    { intents: ['conceive'] }, { intents: ['avoid', 'symptoms'] }, { intents: ['clinical'] },
    { intents: ['conceive', 'symptoms', 'clinical'] }, { lifeStage: 'pregnant', intents: [] },
    { lifeStage: 'postpartum', intents: [] }, { lifeStage: 'menarche', intents: ['literacy'] }];
  const forecasts = [undefined, {}, { bleeding: true }, { fertile: true }, { bleeding: true, fertile: true },
    { pms: true }, { pms: true, bleeding: true }];
  for (const profile of profiles) for (const forecast of forecasts) for (const hasContraception of [false, true]) {
    const { order, primaryCount } = pc.orderDayTabs(profile, { forecast, hasContraception });
    const fertileOnly = !!(forecast && forecast.fertile && !forecast.bleeding);
    const pmsOnly = !!(forecast && forecast.pms && !forecast.bleeding);
    // Fertile days: the pin owns two slots. PMS days: their own fixed order, temperature first when
    // the profile ranks it, then symptoms, then bleeding.
    const max = (fertileOnly || pmsOnly) ? 2 : pc.BLEED_MAX_INDEX;
    const where = `${JSON.stringify(profile)} / ${JSON.stringify(forecast)} / contraception=${hasContraception}`;
    assert.ok(order.indexOf('bleed') <= max, `bleed at ${order.indexOf('bleed')} for ${where}: ${order}`);
    assert.ok(order.indexOf('bleed') < primaryCount, `bleed behind «بیشتر» for ${where}`);
  }
});

test('profile.effort influences NOTHING — it is a record of what she said, not a capability gate', () => {
  // Changed 2026-08-16 on a deliberate product decision. The dial had two problems: 'minimal' and 'moderate' were
  // behaviourally identical (every read tested `=== 'full'`), and gating BBT/mucus on a
  // pre-use mood report contradicts §4's "detect, never ask" — adherence is on that list by name.
  // What she wants (trackingGoal / intents) decides what is offered; whether she keeps it up is
  // measured afterwards. This test is the tripwire against re-introducing the gate.
  const withEffort = e => ({ lifeStage: 'reproductive', intents: ['conceive'], effort: e });
  const rankWith = e => pc.rankLogControls({
    profile: withEffort(e),
    a: { phase: 'luteal', trackingGoal: 'conceive', fertileStart: '2026-06-20' },
    entry: null, drspEnabled: false, isDecoy: false, today: '2026-06-25',
  });
  const baseline = pc.orderDayTabs(withEffort('full'));
  const rankBaseline = rankWith('full');
  assert.ok(rankBaseline.length, 'sanity: the baseline must be non-empty, or equality proves nothing');
  for (const effort of ['minimal', 'moderate', undefined]) {
    assert.deepEqual(pc.orderDayTabs(withEffort(effort)), baseline, `effort=${effort} changed the tab order`);
    assert.deepEqual(rankWith(effort), rankBaseline, `effort=${effort} changed the fast log`);
  }
});

test('orderDayTabs: an active contraception method pulls the sex tab into the primary strip', () => {
  // The sex tab owns the method picker, the missed-dose toggle and the EC control since
  // 2026-08-16. Without this, a woman on the pill whose stated intent is «علائم» — the pill is for
  // her acne, she never ticked «avoid» — scored sex at -5, sorted it last, and lost a
  // 72-hour-window emergency-contraception control behind «بیشتر» that had been one tap away on
  // the clinical tab the day before. This test IS that cohort.
  const acnePill = { lifeStage: 'reproductive', intents: ['symptoms'] };
  const before = pc.orderDayTabs(acnePill);
  assert.ok(before.order.indexOf('sex') >= before.primaryCount,
    'sanity: with no method she is still demoted, or the assertion below proves nothing');
  const on = pc.orderDayTabs(acnePill, { hasContraception: true });
  assert.ok(on.order.indexOf('sex') < on.primaryCount, 'a woman on a method must reach it without an expander');
  // But it must not outrank the reason she came: heavy bleeding still leads.
  const bleeder = pc.orderDayTabs({ intents: ['bleeding'] }, { hasContraception: true });
  assert.equal(bleeder.defaultTab, 'bleed');
});

test('orderDayTabs: hasContraception alone must not demote tabs it has nothing to do with (IA review 2026-08-22)', () => {
  // Regression guard: hasContraception is live top-level state, unrelated to `profile`, and common
  // for users who never touched onboarding at all. Before this fix it fed the SAME score object the
  // "NO PROFILE SIGNAL => NO DEMOTION" check reads, so a woman with an active method and otherwise
  // zero profile signal — including profile===null, i.e. every pre-2026-08-16 user — got «علائم و
  // درد» and «انرژی» silently demoted behind «بیشتر» too, reproducing the exact harm the no-signal
  // rule (a few lines below) was written to prevent, just reached through a second field that check
  // never accounted for. Verified as a genuine negative control: reverting the `hasSignal`
  // computation to read the contraception-boosted `score` object (i.e. `ranked[0].s > 0` on the
  // final ranked list) makes this test fail with primaryCount===4 for both cases below.
  for (const profile of [null, { intents: [] }]) {
    const r = pc.orderDayTabs(profile, { hasContraception: true });
    assert.equal(r.primaryCount, pc.DAY_TAB_IDS.length,
      `hasContraception alone must not shrink primaryCount for ${JSON.stringify(profile)}`);
    assert.equal(r.order.length, pc.DAY_TAB_IDS.length);
  }
  // Sanity: contraception can still pull sex to the very front of `order` (it's just that with no
  // demotion, being first in `order` doesn't cost anything else visibility).
  assert.equal(pc.orderDayTabs(null, { hasContraception: true }).order[0], 'sex');
  // And a REAL profile signal must still trigger demotion exactly as before, contraception aside.
  assert.equal(pc.orderDayTabs({ intents: ['symptoms'] }, { hasContraception: true }).primaryCount, pc.PRIMARY_DAY_TABS);
  // Postpartum/pregnant's unconditional sex-suppression ("predictions suspended... fertility inputs
  // are meaningless") must survive even with a method active — contraception must not re-raise a
  // score that branch deliberately floored to -10.
  const pp = pc.orderDayTabs({ lifeStage: 'postpartum', intents: [] }, { hasContraception: true });
  assert.ok(pp.order.indexOf('sex') >= pc.PRIMARY_DAY_TABS, 'postpartum must still demote sex even with contraception active');
});

test('orderDayTabs: «رابطه جنسی و پیشگیری» is NEVER the landing tab, however high it scores', () => {
  // Threat model, not taste. Opening every day on the sex tab in front of whoever is standing
  // behind her is a harm the tab ORDER has no business causing — earning a place in the primary
  // strip and being the panel already on screen are two different privileges.
  const cases = [
    [{ intents: ['symptoms'] }, { hasContraception: true }],
    [{ intents: ['avoid'] }, { hasContraception: true }],
    [{ intents: ['conceive'] }, { hasContraception: true }],
    [{ intents: [] }, { hasContraception: true }],
    [{ intents: ['literacy'] }, { hasContraception: true }],
    [{ lifeStage: 'postpartum', intents: [] }, { hasContraception: true }],
  ];
  let sawTopRanked = false;
  for (const [profile, opts] of cases) {
    const r = pc.orderDayTabs(profile, opts);
    if (r.order[0] === 'sex') sawTopRanked = true;
    assert.notEqual(r.defaultTab, 'sex', `landed on the sex tab for ${JSON.stringify(profile)}`);
    assert.ok(r.order.includes(r.defaultTab));
  }
  assert.ok(sawTopRanked, 'sanity: at least one case must actually rank sex first, or this is vacuous');
});

test('orderDayTabs: omitting the options argument behaves exactly as passing no contraception', () => {
  // The second argument was added after the call site existed. If it is ever dropped somewhere,
  // the failure should be "she is demoted", never a throw or a shuffled strip.
  for (const intents of [[], ['symptoms'], ['avoid'], ['bleeding']]) {
    assert.deepEqual(pc.orderDayTabs({ intents }), pc.orderDayTabs({ intents }, { hasContraception: false }));
    assert.deepEqual(pc.orderDayTabs({ intents }), pc.orderDayTabs({ intents }, undefined));
    assert.deepEqual(pc.orderDayTabs({ intents }), pc.orderDayTabs({ intents }, {}));
  }
});

test('dayTabForControl: every fast-log control points at the tab that actually renders its full version', () => {
  // This table is the fast-log sheet's only route back to the full control. A stale entry is a
  // button that navigates somewhere plausible and leaves her hunting — the exact failure the maintainers
  // reported for «رفتن به فرم DRSP». `missedDose` lives inside ContraceptionControl, so it moved
  // to 'sex' when contraception did; nothing in the renderer would have caught that.
  assert.equal(pc.dayTabForControl('missedDose'), 'sex');
  assert.equal(pc.dayTabForControl('sex'), 'sex');
  assert.equal(pc.dayTabForControl('bbt'), 'clinical');
  assert.equal(pc.dayTabForControl('lh'), 'clinical');
  assert.equal(pc.dayTabForControl('mucus'), 'discharge');
  assert.equal(pc.dayTabForControl('drsp'), 'energy');
  for (const id of pc.LOG_CONTROL_IDS) {
    assert.ok(pc.DAY_TAB_IDS.includes(pc.dayTabForControl(id)), `${id} points at a tab that does not exist`);
  }
  assert.equal(pc.dayTabForControl('nonsense'), null);
});

// --- rankLogControls (§8) --------------------------------------------------------------------------

test('rankLogControls: never exceeds the cap, only returns known ids, and tolerates a missing analysis', () => {
  // One loop over the cartesian product rather than a dozen hand-written cases: the point is that
  // NO combination can blow the cap or emit an id the renderer has no component for.
  const stages = ['menarche', 'reproductive', 'perimenopause', 'pregnant', 'postpartum', 'undisclosed', undefined];
  const phases = ['menstrual', 'follicular', 'ovulation', 'luteal', 'pms', undefined];
  const intentSets = [[], ['bleeding'], ['symptoms'], ['avoid', 'symptoms'], ['conceive', 'bleeding', 'symptoms']];
  const goals = ['track', 'prevent', 'conceive'];
  let sawNonEmpty = false;
  for (const lifeStage of stages) for (const phase of phases) for (const intents of intentSets)
  for (const effort of ['minimal', 'full']) for (const trackingGoal of goals) for (const drspEnabled of [false, true]) {
    const got = pc.rankLogControls({
      profile: { lifeStage, intents, effort },
      a: { phase, trackingGoal, contraceptionActive: true, contraceptionMethod: 'shortActing', fertileStart: '2026-06-20' },
      entry: null, drspEnabled, isDecoy: false, today: '2026-06-18',
    });
    assert.ok(Array.isArray(got));
    for (const id of got) assert.ok(pc.LOG_CONTROL_IDS.includes(id), `unknown control id "${id}" — the renderer has no component for it`);
    assert.equal(new Set(got).size, got.length, 'no duplicates');
    assert.ok(got.slice(0, pc.FAST_LOG_MAX).length <= pc.FAST_LOG_MAX);
    if (got.length) sawNonEmpty = true;
  }
  assert.ok(sawNonEmpty, 'sanity: the loop must exercise non-empty cases too, or it proves nothing');
  assert.doesNotThrow(() => pc.rankLogControls({}));
  assert.deepEqual(pc.rankLogControls({}), []);
});

test('rankLogControls: suspended predictions produce NO card at all; a stale pregnant/postpartum STAGE does not (2026-11-29)', () => {
  const base = { entry: { flow: 'medium' }, today: '2026-06-18' };
  const suspended = { phase: 'menstrual', predictionsSuspended: true };
  for (const lifeStage of ['pregnant', 'postpartum', 'reproductive']) {
    assert.deepEqual(pc.rankLogControls({ ...base, a: suspended, profile: { lifeStage, intents: [] } }), [], lifeStage);
  }
  // The engine says she is cycling again (cleared birth date, birth recorded over «باردارم», or
  // three periods back): the stored stage no longer silences her quick log. It did, forever.
  for (const lifeStage of ['pregnant', 'postpartum']) {
    assert.deepEqual(pc.rankLogControls({ ...base, a: { phase: 'menstrual' }, profile: { lifeStage, intents: [] } }), ['flow'], lifeStage);
  }
});

test('profileProposals: a pregnant/postpartum profile whose state is no longer recorded is ASKED, never rewritten (2026-11-29)', () => {
  const T = '2026-11-29';
  const prof = lifeStage => ({ lifeStage, intents: [], completedAt: '2026-01-01', lastReviewedAt: '2026-01-01', version: 1 });
  const ids = (p, a) => pc.profileProposals(p, a, T).map(x => x.id);
  // She cleared the birth date; she recorded the birth over a «باردارم» profile.
  assert.deepEqual(ids(prof('postpartum'), { hasData: true, postpartumSince: null }), ['profileDriftStageEnded']);
  assert.deepEqual(ids(prof('pregnant'), { hasData: true, pregnantSince: null, postpartumSince: '2026-09-01' }), ['profileDriftStageEnded']);
  const card = pc.profileProposals(prof('postpartum'), { postpartumSince: null }, T)[0];
  assert.ok(card.text.includes('«به‌تازگی زایمان کردم»'), 'names the stage her profile still shows');
  assert.equal(card.action, 'openProfileSettings');
  assert.ok(pc.PROFILE_PROPOSAL_ACTIONS.includes(card.action), 'a handled action: no dead button');
  // Controls: the state is still recorded, so nothing is asked (yet).
  assert.deepEqual(ids(prof('postpartum'), { postpartumSince: '2026-09-01' }), []);
  assert.deepEqual(ids(prof('pregnant'), { pregnantSince: '2026-06-01' }), []);
});

test('profileProposals: «بلوغ» is asked about once its own three years are over, never rewritten (2026-11-30)', () => {
  const T = '2026-11-30';
  const old = '2025-01-01';  // lastReviewedAt outside the 30-day quiet period
  const ids = p => pc.profileProposals({ intents: [], version: 1, lastReviewedAt: old, ...p }, { hasData: true }, T).map(x => x.id);
  // The case that was stuck forever: five years past menarche, still «بلوغ», nothing asked.
  assert.deepEqual(ids({ lifeStage: 'menarche', menarcheApprox: '2021-11', completedAt: '2022-01-01' }), ['profileDriftMenarche']);
  // The month of first period is anchored on its 1st.
  assert.deepEqual(ids({ lifeStage: 'menarche', menarcheApprox: '2023-11', completedAt: '2023-12-01' }), ['profileDriftMenarche']);
  assert.deepEqual(ids({ lifeStage: 'menarche', menarcheApprox: '2024-11', completedAt: '2024-12-01' }), []);
  // Boundary: 1096 days asks, 1095 (exactly three years here) does not.
  assert.deepEqual(ids({ lifeStage: 'menarche', completedAt: '2023-11-30', lastReviewedAt: '2023-11-30' }), ['profileDriftMenarche']);
  assert.deepEqual(ids({ lifeStage: 'menarche', completedAt: '2023-12-01', lastReviewedAt: '2023-12-01' }), []);
  // The month wins over completedAt even when completedAt is older.
  assert.deepEqual(ids({ lifeStage: 'menarche', menarcheApprox: '2025-06', completedAt: '2020-01-01' }), []);
  // No month: the LATER of completedAt and lastReviewedAt — a stage chosen later in «پروفایل من» can
  // never be asked about early.
  assert.deepEqual(ids({ lifeStage: 'menarche', completedAt: '2022-01-01', lastReviewedAt: '2023-11-29' }), ['profileDriftMenarche']);
  assert.deepEqual(ids({ lifeStage: 'menarche', completedAt: '2020-01-01', lastReviewedAt: '2024-06-01' }), []);
  assert.deepEqual(ids({ lifeStage: 'menarche', menarcheApprox: 'junk', completedAt: '2020-01-01', lastReviewedAt: '2020-01-01' }), ['profileDriftMenarche']);
  // Nothing to anchor on: nothing asked. Another stage with an old month: nothing asked.
  assert.deepEqual(ids({ lifeStage: 'menarche', lastReviewedAt: undefined }), []);
  assert.deepEqual(ids({ lifeStage: 'reproductive', menarcheApprox: '2015-01', completedAt: '2016-01-01' }), []);
  // The quiet period still applies.
  assert.deepEqual(ids({ lifeStage: 'menarche', menarcheApprox: '2015-01', lastReviewedAt: '2026-11-15' }), []);
  const card = pc.profileProposals({ lifeStage: 'menarche', menarcheApprox: '2015-01', intents: [], lastReviewedAt: old }, {}, T)[0];
  assert.ok(card.text.includes('«کمتر از سه سال از اولین پریودم می‌گذره»'), 'names the stage her profile still shows');
  assert.ok(pc.PROFILE_PROPOSAL_ACTIONS.includes(card.action), 'a handled action: no dead button');
});

test('profileProposals: «still pregnant?» now reaches a pregnant user who never logged any bleeding (2026-11-29)', () => {
  // The engine's no-data stub had no pregnantSince, so the 10-month check (and the 365-day
  // postpartum one, which bounds the breastfeeding branch) never fired for the users who log nothing.
  const api = require(path.join(__dirname, '..', 'src', 'engine.js'));
  api.setToday('2026-11-29');
  try {
    const prof = lifeStage => ({ lifeStage, intents: [], completedAt: '2025-01-01', lastReviewedAt: '2025-01-01', version: 1 });
    const preg = api.analyze({}, 'track', null, false, null, '2026-01-01');
    assert.deepEqual(pc.profileProposals(prof('pregnant'), preg, '2026-11-29').map(x => x.id), ['profileDriftPregnant']);
    const pp = api.analyze({}, 'track', null, false, { since: '2025-10-01', breastfeeding: true, history: [] });
    assert.deepEqual(pc.profileProposals(prof('postpartum'), pp, '2026-11-29').map(x => x.id), ['profileDriftPostpartum']);
    // A brand-new pregnant user is not asked anything.
    const fresh = api.analyze({}, 'track', null, false, null, '2026-11-01');
    assert.deepEqual(pc.profileProposals(prof('pregnant'), fresh, '2026-11-29').map(x => x.id), []);
  } finally { api.setToday(null); }
});

test('rankLogControls: the empty state is a real answer — a minimal user on a follicular Tuesday has nothing to log', () => {
  // §8: "ship the empty state deliberately; don't fill it." Every competing tracker's quick-add
  // exists to maximise taps; for these users minimising time-in-app is the product position.
  assert.deepEqual(pc.rankLogControls({
    profile: { lifeStage: 'reproductive', intents: ['literacy'], effort: 'minimal' },
    a: { phase: 'follicular', trackingGoal: 'track' }, entry: null, drspEnabled: false, today: '2026-06-18',
  }), []);
});

test('rankLogControls: under decoy the card collapses to flow-only and can never offer sex or drsp', () => {
  // §11.3. sex and drsp are exactly the two fields applyDecoyStrip removes from day entries, so
  // offering them here would both re-expose the categories and write data the decoy view hides.
  const maximal = {
    profile: { lifeStage: 'reproductive', intents: ['avoid', 'symptoms', 'bleeding'], effort: 'full' },
    a: { phase: 'ovulation', trackingGoal: 'prevent', fertileStart: '2026-06-17' },
    entry: { flow: 'medium' }, drspEnabled: true, today: '2026-06-18',
  };
  const open = pc.rankLogControls({ ...maximal, isDecoy: false });
  assert.ok(open.includes('sex') && open.includes('drsp'), 'sanity: the same input DOES offer them when not under decoy');
  assert.deepEqual(pc.rankLogControls({ ...maximal, isDecoy: true }), ['flow']);
  assert.deepEqual(pc.rankLogControls({ ...maximal, a: { phase: 'follicular' }, entry: null, isDecoy: true }), []);
});

test('rankLogControls: profile × PHASE, not profile alone — the same user gets different controls on different days', () => {
  const profile = { lifeStage: 'reproductive', intents: ['symptoms', 'bleeding'], effort: 'minimal' };
  const on = (phase, entry) => pc.rankLogControls({ profile, a: { phase, trackingGoal: 'track' }, entry, drspEnabled: false, today: '2026-06-18' });
  assert.deepEqual(on('menstrual', null), ['flow', 'pbac', 'pain'], 'bleeding intent adds the PBAC counter, but only while bleeding; the symptoms intent adds period pain');
  assert.deepEqual(on('pms', null), ['symptoms', 'flow'], 'the period is due: flow fills a free slot after her own controls; PBAC waits for actual bleeding');
  assert.deepEqual(on('follicular', null), []);
  assert.deepEqual(on('follicular', { flow: 'spotting' }), ['flow', 'pbac', 'pain'], 'off-cycle bleeding still surfaces the flow picker (and pain, for the symptoms intent)');
});

test('rankLogControls: a symptothermal user gets BBT+mucus every day regardless of phase, and LH+sex only near ovulation', () => {
  const profile = { lifeStage: 'reproductive', intents: ['avoid'], effort: 'full' };
  const luteal = pc.rankLogControls({ profile, a: { phase: 'luteal', trackingGoal: 'prevent' }, today: '2026-06-18' });
  assert.deepEqual(luteal, ['bbt', 'mucus']);
  const ovul = pc.rankLogControls({ profile, a: { phase: 'ovulation', trackingGoal: 'prevent' }, today: '2026-06-18' });
  assert.deepEqual(ovul, ['bbt', 'mucus', 'lh', 'sex']);
  assert.equal(ovul.slice(0, pc.FAST_LOG_MAX).length, 3, 'the cap trims it; BBT/mucus are the daily obligations so they lead');
  // Late follicular counts as "near ovulation" — 'follicular-late' in the spec is not a real
  // a.phase value, so it is expressed as the last few days before fertileStart.
  const late = pc.rankLogControls({ profile, a: { phase: 'follicular', trackingGoal: 'prevent', fertileStart: '2026-06-20' }, today: '2026-06-18' });
  assert.ok(late.includes('lh'));
  const early = pc.rankLogControls({ profile, a: { phase: 'follicular', trackingGoal: 'prevent', fertileStart: '2026-06-30' }, today: '2026-06-18' });
  assert.ok(!early.includes('lh'), 'not two weeks out');
});

test('rankLogControls: the daily pill surfaces its missed-dose control; a fit-and-forget method does not', () => {
  const mk = method => pc.rankLogControls({
    profile: { lifeStage: 'reproductive', intents: [], effort: 'minimal' },
    a: { phase: 'follicular', trackingGoal: 'track', contraceptionActive: true, contraceptionMethod: method },
    today: '2026-06-18',
  });
  assert.deepEqual(mk('shortActing'), ['missedDose']);
  assert.deepEqual(mk('injectable'), ['missedDose'], 'DMPA can also be missed — hasMissableDose(), not a shortActing-only check');
  assert.deepEqual(mk('larc'), []);
  assert.deepEqual(mk('copperIud'), []);
});

// --- task 29 (2026-09-07): adolescent minimum-viable default ----------------------------------
// the 2026-09-04 adolescent psychology review: "the adolescent default should be the minimum useful
// set: bleeding, pain, and how the day went. Everything else on request." This REPLACES the
// goal/intent-driven ranking for `lifeStage==='menarche'`, not adds to it — so the tests below
// prove both the minimal set itself AND that a maximal intent list cannot push it any wider.

test('rankLogControls: menarche gets exactly bleeding+pain+dayQuality, never the adult set, however many intents she ticks', () => {
  const maximalIntents = ['avoid', 'conceive', 'symptoms', 'bleeding', 'clinical', 'patterns'];
  const forStage = (lifeStage, phase, entry) => pc.rankLogControls({
    profile: { lifeStage, intents: maximalIntents, effort: 'full' },
    a: { phase, trackingGoal: 'prevent', contraceptionActive: true, contraceptionMethod: 'shortActing', fertileStart: '2026-06-20' },
    entry, drspEnabled: true, isDecoy: false, today: '2026-06-18',
  });
  assert.deepEqual(forStage('menarche', 'menstrual', { flow: 'medium' }), ['flow', 'pain', 'energy'],
    'bleeding day: flow + pain + the one day-quality marker, nothing else, however maximal the intents');
  assert.deepEqual(forStage('menarche', 'pms', null), ['pain', 'energy', 'flow'],
    'premenstrual day: the same three — the period is due, so bleeding is the likeliest thing to log (2026-10-14; was pain + energy)');
  assert.deepEqual(forStage('menarche', 'ovulation', null), [],
    'no BBT/mucus/LH/sex even at ovulation, unlike the adult symptothermal path — and nothing else either, see the quiet-day vector below');
  // Sanity: the exact same maximal-intent profile reaches a much bigger, DIFFERENT set for an adult
  // life stage — proving the menarche branch is a real override, not a coincidence of these intents.
  const adult = forStage('reproductive', 'ovulation', null);
  assert.ok(adult.length > 2 && !adult.includes('pain') && !adult.includes('energy'),
    'sanity: the identical intents/goal reach the full adult set outside menarche, so menarche is what is doing the restricting');
});

test('rankLogControls: menarche minimum-viable default is unconditional on effort/trackingGoal/contraception too', () => {
  const base = { profile: { lifeStage: 'menarche', intents: ['literacy'] }, entry: null, drspEnabled: false, isDecoy: false, today: '2026-06-18' };
  for (const trackingGoal of ['track', 'prevent', 'conceive']) {
    for (const effort of ['minimal', 'full']) {
      const got = pc.rankLogControls({ ...base, profile: { ...base.profile, effort }, a: { phase: 'pms', trackingGoal } });
      assert.deepEqual(got, ['pain', 'energy', 'flow'], `menarche default must not vary with trackingGoal=${trackingGoal}/effort=${effort}`);
    }
  }
});

// ⚠️ ADDED 2026-09-07, and it is the vector the 2026-09-06 version of this branch would fail.
// `pain`/`energy` were unconditional then, so rankLogControls could never return [] for a menarche
// profile — and the fast-log PILL renders exactly when this returns something. A task whose cited
// justification is "every additional daily field is an additional instruction to monitor herself"
// had put a prompt to rate her pain and her mood on screen all thirty days of the month, where §8
// makes the pill's ABSENCE the signal. Phase-gating restores the quiet days.
test('rankLogControls: menarche gets a QUIET fast log outside menses and PMS — the pill\'s absence is the point (§8)', () => {
  const quiet = phase => pc.rankLogControls({
    profile: { lifeStage: 'menarche', intents: ['literacy', 'symptoms'] },
    a: { phase }, entry: null, drspEnabled: true, isDecoy: false, today: '2026-06-18',
  });
  for (const phase of ['follicular', 'ovulation', 'luteal']) {
    assert.deepEqual(quiet(phase), [], `no controls, so no pill, on a ${phase} day with nothing logged`);
  }
  // ...but the day she HAS logged something, the controls stay reachable so she can revise it
  // without being sent to DayEditor mid-edit. This appears because she acted, not because the app
  // decided to ask, which is the distinction the whole gate is about.
  assert.deepEqual(pc.rankLogControls({
    profile: { lifeStage: 'menarche', intents: [] },
    a: { phase: 'luteal' }, entry: { pain: { severity: 2 } }, today: '2026-06-18',
  }), ['pain', 'energy'], 'already logged pain today: the controls come back so the entry is editable from the fast path');
});

test('rankLogControls: decoy still wins over the menarche default — no bleeding-only user can be told apart from a decoy adolescent', () => {
  const menarche = { profile: { lifeStage: 'menarche', intents: ['literacy'] }, a: { phase: 'menstrual' }, entry: { flow: 'medium' }, today: '2026-06-18' };
  assert.deepEqual(pc.rankLogControls({ ...menarche, isDecoy: false }), ['flow', 'pain', 'energy'], 'sanity: not under decoy she gets the minimum-viable set');
  assert.deepEqual(pc.rankLogControls({ ...menarche, isDecoy: true }), ['flow'], 'under decoy the menarche branch never even runs — decoy collapses to flow-only like every other life stage');
});

test('rankLogControls: a literacy-ticking menarche user gets the minimal fast log', () => {
  // This vector used to also assert the task-28 wiki-tab promotion for the same profile; that went
  // with the tab (2026-11-03). The fast-log half stands on its own.
  const profile = { lifeStage: 'menarche', intents: ['literacy'] };
  assert.deepEqual(pc.rankLogControls({ profile, a: { phase: 'pms' }, entry: null, today: '2026-06-18' }), ['pain', 'energy', 'flow']);
});

test('fastLogCap: fixed at FAST_LOG_MAX for menarche regardless of intent count, unlike the adult intent-scaled formula', () => {
  assert.equal(pc.fastLogCap({ lifeStage: 'menarche', intents: [] }), pc.FAST_LOG_MAX, 'zero intents must not shrink her to FAST_LOG_MIN (2), which would truncate the 3-item minimum-viable set');
  assert.equal(pc.fastLogCap({ lifeStage: 'menarche', intents: ['literacy'] }), pc.FAST_LOG_MAX);
  assert.equal(pc.fastLogCap({ lifeStage: 'menarche', intents: ['avoid', 'conceive', 'symptoms', 'clinical'] }), pc.FAST_LOG_MAX,
    'four+ intents must not widen her past FAST_LOG_MAX (FAST_LOG_CEIL) — the adolescent default does not scale up with stated intent, unlike the adult formula');
  // Sanity: the identical intent counts DO move the adult formula, proving menarche is a real
  // override of fastLogCap too, not just of rankLogControls.
  assert.equal(pc.fastLogCap({ lifeStage: 'reproductive', intents: [] }), pc.FAST_LOG_MIN);
  assert.equal(pc.fastLogCap({ lifeStage: 'reproductive', intents: ['avoid', 'conceive', 'symptoms', 'clinical'] }), pc.FAST_LOG_CEIL);
});

test('rankLogControls + fastLogCap together: the menarche fast log never truncates its own 3-item set', () => {
  const got = pc.rankLogControls({
    profile: { lifeStage: 'menarche', intents: [] }, a: { phase: 'menstrual' }, entry: { flow: 'light' }, today: '2026-06-18',
  }).slice(0, pc.fastLogCap({ lifeStage: 'menarche', intents: [] }));
  assert.deepEqual(got, ['flow', 'pain', 'energy'], 'the cap (3) must exactly fit the bleeding-day set (3), not cut it to 2');
});

test('dayTabForControl: pain opens the symptoms tab and energy opens the energy tab (task 29 controls)', () => {
  assert.equal(pc.dayTabForControl('pain'), 'symptoms', 'PainCard renders inside DayEditor\'s symptoms tab, not a tab of its own');
  assert.equal(pc.dayTabForControl('energy'), 'energy');
});

test('dayTabForControl: every fast-log control maps to a DayEditor tab that actually exists', () => {
  // §8: the way out of the fast log opens DayEditor "on the tab matching what was surfaced". The
  // failure mode without this guard is quiet — a new control with no entry returns undefined, the
  // day editor opens on nothing in particular, and the button looks like it half-worked.
  for (const id of pc.LOG_CONTROL_IDS) {
    const tab = pc.dayTabForControl(id);
    assert.ok(tab, `control "${id}" has no DayEditor tab — its "open the full version" link is dead`);
    assert.ok(pc.DAY_TAB_IDS.includes(tab), `control "${id}" maps to "${tab}", which is not a real tab`);
  }
  assert.equal(pc.dayTabForControl('nonsense'), null, 'unknown ids return null rather than undefined');
  // DrspCard lives inside the energy tab, not one of its own — the mapping has to know that, and
  // this is the assertion that fails if DrspCard ever moves.
  assert.equal(pc.dayTabForControl('drsp'), 'energy');
});

test('topSymptomIds: uses what she has ACTUALLY logged, preserves the engine\'s ranking, and falls back when there is no pattern yet', () => {
  // a.symptomPatterns is already sorted by the engine (premenstrual first, then by cycle count).
  // Re-sorting it here would silently override a decision made with far more information.
  //
  // The entries carry `pattern`, because the real engine has never produced one without it. This
  // fixture used bare `{id}` objects and so silently stopped exercising the filter added on
  // 2026-09-05 — it was asserting on a shape the code under test cannot receive.
  const a = { symptomPatterns: [
    { id: 'cramps', pattern: 'premenstrual' }, { id: 'bloating', pattern: 'premenstrual' },
    { id: 'acne', pattern: 'recurring' }, { id: 'fatigue', pattern: 'recurring' },
  ] };
  assert.deepEqual(pc.topSymptomIds(a, ['x', 'y']), ['cramps', 'bloating', 'acne']);
  // Empty is the common case: it needs >=2 completed cycles, so most users see the fallback.
  assert.deepEqual(pc.topSymptomIds({ symptomPatterns: [] }, ['a', 'b', 'c', 'd']), ['a', 'b', 'c']);
  assert.deepEqual(pc.topSymptomIds(null, null), []);
});

test('topSymptomIds: an "insufficient" verdict never promotes a fast-log chip', () => {
  // symptomPatterns gained a third value on 2026-09-05: "she logs this, but there is not enough
  // observation to say whether it is cycle-linked". That is worth SHOWING her on the Insights card
  // and is not a basis for putting the symptom in her top three — promoting a chip is a claim, and
  // this verdict exists precisely to decline making one.
  const mixed = { symptomPatterns: [
    { id: 'cramps', pattern: 'premenstrual' },
    { id: 'nausea', pattern: 'insufficient', baseObserved: 0 },
    { id: 'acne', pattern: 'recurring' },
  ] };
  assert.deepEqual(pc.topSymptomIds(mixed, ['x', 'y']), ['cramps', 'acne']);
  // All-insufficient must reach the caller's fallback, not return an empty strip.
  const none = { symptomPatterns: [{ id: 'nausea', pattern: 'insufficient', baseObserved: 0 }] };
  assert.deepEqual(pc.topSymptomIds(none, ['a', 'b']), ['a', 'b']);
});

// setToday is imported purely to keep this file honest about engine date state if it ever grows a
// date-dependent case; assert it round-trips so an unused-import cleanup doesn't quietly drop it.
test('engine date helpers are reachable from here (guards a future date-dependent case)', () => {
  setToday('2026-06-17');
  assert.equal(todayISO(), '2026-06-17');
  setToday(null);
});

// --- profileProposals (§10: propose, never silently adapt) ---------------------------------------
// Silent adaptation would be smoother, and this app deliberately doesn't do it: its whole
// positioning is honesty about what it knows and doesn't (predictionPending, the soft due-date
// phrasing, "this is not a diagnosis" throughout). An app that quietly rearranges itself
// contradicts that — and a proposal is also the only natural moment in this design for her to
// correct a profile that has drifted.

test('profileProposals: silent by default — a fresh profile, or nothing stale, produces nothing', () => {
  // `null` is NO LONGER silent (see the next test) — that was the bug, not the contract. An empty
  // OBJECT still is: she has been to «پروفایل من», so she has found the page the nudge points at.
  assert.deepEqual(pc.profileProposals({}, {}, '2026-06-17'), []);
  assert.deepEqual(pc.profileProposals({ lifeStage: 'reproductive', intents: ['literacy'] }, { priorCycles: 9 }, '2026-06-17'), []);
});

test('profileProposals: a user who predates the profile object is offered setup — the cohort the gate used to exclude', () => {
  // `if (!p.lifeStage) return out;` shut the whole drift system off for the emptiest profile there
  // is. The system's entire job is "your answers have gone stale"; never having answered is the
  // most stale a profile can be, and it was the only state that could produce nothing.
  const r = pc.profileProposals(null, { priorCycles: 4 }, '2026-06-17');
  assert.equal(r.length, 1, 'exactly one ask — not this stacked on top of a symptom-pattern nudge');
  assert.equal(r[0].id, 'profileMissing');
  assert.equal(r[0].action, 'openProfileSettings');
  assert.ok(pc.PROFILE_PROPOSAL_ACTIONS.includes(r[0].action), 'or App.jsx ships a dead button');

  // It must not stack with the symptom-pattern proposal, which would otherwise fire for the same
  // user (empty intents + real premenstrual patterns) and ask her the same thing twice.
  const withPatterns = pc.profileProposals(null,
    { priorCycles: 4, symptomPatterns: [{ id: 'cramps', pattern: 'premenstrual' }] }, '2026-06-17');
  assert.deepEqual(withPatterns.map(x => x.id), ['profileMissing']);
});

test('needsProfileSetup: decoy-safe by construction — the frozen DECOY_PROFILE is an object, never null', () => {
  // The obvious predicate, `completedAt == null`, would show a "finish your profile" nudge to
  // EVERY user under decoy — DECOY_PROFILE.completedAt is null — and walk someone under coercion
  // into the page listing her life stage and intents. This test is the reason the predicate is
  // written the way it is; it is not a redundant null check.
  const DECOY_PROFILE = { lifeStage: 'undisclosed', menarcheApprox: null, intents: [], effort: 'minimal',
    version: 1, completedAt: null, lastReviewedAt: null };
  assert.equal(pc.needsProfileSetup(DECOY_PROFILE), false, 'the decoy profile must never ask for setup');
  assert.equal(pc.needsProfileSetup(null), true);
  assert.equal(pc.needsProfileSetup(undefined), true);
  assert.equal(pc.needsProfileSetup({}), false, 'she has touched the page; that is enough');
  assert.equal(pc.needsProfileSetup({ lifeStage: 'reproductive', completedAt: null }), false);
  // And the proposal path inherits it, since that is where the coercion risk actually lands.
  assert.deepEqual(pc.profileProposals(DECOY_PROFILE, { priorCycles: 4 }, '2026-06-17'), []);
});

test('symptothermalGoalLabel: names the goal only when BBT or mucus is actually on screen', () => {
  // The one thing a legacy user genuinely did not choose. She picked the word «پیشگیری» in an old
  // settings screen; daily temping is what that turned into years later.
  assert.equal(pc.symptothermalGoalLabel(['bbt', 'mucus'], 'prevent'), 'پیشگیری');
  assert.equal(pc.symptothermalGoalLabel(['mucus'], 'conceive'), 'بارداری');
  assert.equal(pc.symptothermalGoalLabel(['flow', 'symptoms'], 'prevent'), null, 'not on screen, do not explain it');
  assert.equal(pc.symptothermalGoalLabel(['bbt'], 'track'), null, 'no goal to blame');
  assert.equal(pc.symptothermalGoalLabel(['bbt'], undefined), null);
  assert.equal(pc.symptothermalGoalLabel(null, 'prevent'), null);
  // The label must match «پروفایل من»'s own control, or the sheet names her goal one way and the
  // page she is sent to names it another.
  assert.deepEqual(Object.keys(pc.TRACKING_GOAL_LABEL_KEYS).sort(), ['conceive', 'prevent', 'track']);
});

test('profileProposals: a pregnancy flag still set after ~10 months asks rather than assuming', () => {
  const p = { lifeStage: 'pregnant', intents: [] };
  assert.deepEqual(pc.profileProposals(p, { pregnantSince: '2026-03-01' }, '2026-06-17'), [], 'three months in: nothing to ask');
  const late = pc.profileProposals(p, { pregnantSince: '2025-06-01' }, '2026-06-17');
  assert.equal(late.length, 1);
  assert.equal(late[0].id, 'profileDriftPregnant');
  assert.equal(late[0].action, 'openPregnancySettings');
});

test('profileProposals: postpartum offers graduation at 12 months, and undecided is re-asked after 2 cycles', () => {
  const pp = pc.profileProposals({ lifeStage: 'postpartum', intents: [] }, { postpartumSince: '2025-01-01' }, '2026-06-17');
  assert.equal(pp[0].id, 'profileDriftPostpartum');

  const undecided = { lifeStage: 'reproductive', intents: ['undecided'] };
  assert.deepEqual(pc.profileProposals(undecided, { priorCycles: 1 }, '2026-06-17'), [], 'one cycle is too early to re-ask');
  assert.equal(pc.profileProposals(undecided, { priorCycles: 2 }, '2026-06-17')[0].id, 'profileDriftUndecided');
});

test('profileProposals: detection disagreeing with declaration surfaces a PROPOSAL, not a silent rewrite', () => {
  // She never said symptoms mattered, but the engine has found a recurring premenstrual pattern.
  const a = { symptomPatterns: [{ id: 'cramps', pattern: 'premenstrual', cycles: 3 }], priorCycles: 3 };
  const got = pc.profileProposals({ lifeStage: 'reproductive', intents: ['literacy'] }, a, '2026-06-17');
  assert.equal(got.length, 1);
  assert.equal(got[0].id, 'profileDriftSymptoms');
  assert.ok(got[0].text.includes('می‌خوای'), 'the copy must ASK — a statement here would be the silent adaptation this rejects');
  // And it shuts up once she has said so herself.
  assert.deepEqual(pc.profileProposals({ lifeStage: 'reproductive', intents: ['symptoms'] }, a, '2026-06-17'), []);
});

test('profileProposals: a recent lastReviewedAt silences everything — "propose" must not become "nag"', () => {
  // The condition that produced a proposal is usually still true tomorrow, so without a quiet
  // period this feature degrades into asking her the same question every single day.
  const stale = { lifeStage: 'pregnant', intents: [], lastReviewedAt: '2026-06-10' };
  assert.deepEqual(pc.profileProposals(stale, { pregnantSince: '2025-06-01' }, '2026-06-17'), []);
  assert.equal(pc.profileProposals({ ...stale, lastReviewedAt: '2026-01-01' }, { pregnantSince: '2025-06-01' }, '2026-06-17').length, 1);
});

test('profileProposals: every proposal names an action App.jsx actually handles, and is shaped like a feed item', () => {
  // A proposal whose `action` isn't in App.jsx's onAction switch ships a visible button that does
  // nothing. This is the guard for that; PROFILE_PROPOSAL_ACTIONS is the contract between the two.
  const cases = [
    [{ lifeStage: 'pregnant', intents: [] }, { pregnantSince: '2025-01-01' }],
    [{ lifeStage: 'postpartum', intents: [] }, { postpartumSince: '2025-01-01' }],
    [{ lifeStage: 'reproductive', intents: ['undecided'] }, { priorCycles: 4 }],
    [{ lifeStage: 'reproductive', intents: [] }, { symptomPatterns: [{ id: 'cramps', pattern: 'premenstrual' }] }],
  ];
  let n = 0;
  for (const [profile, a] of cases) {
    for (const item of pc.profileProposals(profile, a, '2026-06-17')) {
      n++;
      assert.ok(pc.PROFILE_PROPOSAL_ACTIONS.includes(item.action), `unhandled action "${item.action}" — dead button`);
      for (const k of ['id', 'tone', 'icon', 'title', 'text', 'actionLabel']) {
        assert.ok(item[k], `${item.id} is missing ${k}, which NotifCenter renders`);
      }
    }
  }
  assert.ok(n >= 4, 'sanity: the loop must actually produce proposals, or it proves nothing');
});

// --- §12.4 dynamic fast-log cap (decided 2026-08-18) -------------------------------------------
test('fastLogCap scales with how many intents she flagged, and treats "undecided" as no signal', () => {
  const cap = pc.fastLogCap;
  assert.equal(cap(undefined), pc.FAST_LOG_MIN, 'no profile at all -> smallest card');
  assert.equal(cap({}), pc.FAST_LOG_MIN, 'profile with no intents -> smallest card');
  assert.equal(cap({ intents: ['literacy'] }), pc.FAST_LOG_MIN,
    'literacy is exclusive and means "just the basics" -> smallest card');
  assert.equal(cap({ intents: ['undecided'] }), pc.FAST_LOG_MIN,
    '"not sure yet" is not a request for more controls');
  assert.equal(cap({ intents: ['symptoms', 'undecided'] }), pc.FAST_LOG_MIN,
    'undecided must not be counted as a signalling intent');
  assert.equal(cap({ intents: ['symptoms', 'bleeding'] }), pc.FAST_LOG_MAX);
  assert.equal(cap({ intents: ['symptoms', 'bleeding', 'clinical'] }), pc.FAST_LOG_MAX);
  assert.equal(cap({ intents: ['symptoms', 'bleeding', 'clinical', 'conceive'] }), pc.FAST_LOG_CEIL,
    'four or more things tracked at once -> the widest card');
  assert.ok(pc.FAST_LOG_MIN < pc.FAST_LOG_MAX && pc.FAST_LOG_MAX < pc.FAST_LOG_CEIL,
    'the three bounds must stay ordered');
});

// endPregnancyPatch (added 2026-09-24) — the one writer for every non-delivery end of pregnancy.
test('endPregnancyPatch: the explicit button archives dates only, whatever the length', () => {
  const p = pc.endPregnancyPatch({ pregnantSince: '2026-05-01', pregnancyHistory: [], today: '2026-05-03', explicit: true });
  assert.deepEqual(p, { pregnantSince: null, pregnancyHistory: [{ since: '2026-05-01', endedOn: '2026-05-03' }] });
  assert.deepEqual(Object.keys(p.pregnancyHistory[0]).sort(), ['endedOn', 'since'], 'no outcome field, ever');
});

test('endPregnancyPatch: an implicit exit inside the mis-tap tolerance clears without archiving', () => {
  const short = pc.endPregnancyPatch({ pregnantSince: '2026-05-01', pregnancyHistory: [], today: '2026-05-07' });
  assert.deepEqual(short, { pregnantSince: null });
  const long = pc.endPregnancyPatch({ pregnantSince: '2026-05-01', pregnancyHistory: [{ since: '2025-01-01', endedOn: '2025-02-01' }], today: '2026-05-08' });
  assert.equal(long.pregnancyHistory.length, 2, 'at PREGNANCY_ARCHIVE_MIN_DAYS it archives, appending to the existing list');
});

test('endPregnancyPatch: no recorded pregnancy means nothing to archive', () => {
  assert.deepEqual(pc.endPregnancyPatch({ pregnantSince: null, pregnancyHistory: [], today: '2026-05-08', explicit: true }), { pregnantSince: null });
});

// conceiveSince + fertilityHelpNote (added 2026-09-24).
test('withConceiveSince: stamps on entering conceive, keeps an existing stamp, clears on leaving', () => {
  const p = { lifeStage: 'reproductive' };
  const on = pc.withConceiveSince(p, 'conceive', '2026-01-10');
  assert.equal(on.conceiveSince, '2026-01-10');
  assert.equal(pc.withConceiveSince(on, 'conceive', '2026-05-01'), on, 're-saving the same goal must not reset the clock');
  assert.equal(pc.withConceiveSince(on, 'track', '2026-05-01').conceiveSince, null);
  assert.equal(pc.withConceiveSince(p, 'track', '2026-05-01'), p, 'nothing to change, same object');
  assert.equal(pc.withConceiveSince(null, 'conceive', '2026-05-01'), null);
});

test('fertilityHelpNote: silent before 6 months, appears at 6, and at once for irregular cycles', () => {
  const profile = { conceiveSince: '2026-01-01' };
  const a = { isHighlyIrregular: false, noPeriodNote: null, pregnantActive: false, postpartumActive: false };
  assert.equal(pc.fertilityHelpNote({ profile, trackingGoal: 'conceive', a, today: '2026-06-28' }), null);
  assert.deepEqual(pc.fertilityHelpNote({ profile, trackingGoal: 'conceive', a, today: '2026-07-05' }), { months: 6, variant: 'time' });
  assert.equal(pc.fertilityHelpNote({ profile, trackingGoal: 'conceive', a: { ...a, isHighlyIrregular: true }, today: '2026-01-20' }).variant, 'irregular');
});

test('fertilityHelpNote: silent outside conceive mode, while pregnant, and under decoy (no conceiveSince)', () => {
  const a = { isHighlyIrregular: false, noPeriodNote: null, pregnantActive: false, postpartumActive: false };
  assert.equal(pc.fertilityHelpNote({ profile: { conceiveSince: '2025-01-01' }, trackingGoal: 'track', a, today: '2026-07-05' }), null);
  assert.equal(pc.fertilityHelpNote({ profile: { conceiveSince: '2025-01-01' }, trackingGoal: 'conceive', a: { ...a, pregnantActive: true }, today: '2026-07-05' }), null);
  const { DECOY_PROFILE } = { DECOY_PROFILE: { lifeStage: 'undisclosed', intents: [] } };
  assert.equal(pc.fertilityHelpNote({ profile: DECOY_PROFILE, trackingGoal: 'conceive', a, today: '2026-07-05' }), null);
});

// 2026-09-30: past 12 months with irregular cycles the card says "go now", not "don't wait a year".
// NEGATIVE CONTROL RUN: forcing variant 'irregular' fails this.
test('fertilityHelpNote: irregular cycles past 12 months get the overdue variant', () => {
  const a = { isHighlyIrregular: true, noPeriodNote: null, pregnantActive: false, postpartumActive: false };
  const profile = { conceiveSince: '2025-07-20' };
  assert.equal(pc.fertilityHelpNote({ profile, trackingGoal: 'conceive', a, today: '2026-07-10' }).variant, 'irregular');
  assert.deepEqual(pc.fertilityHelpNote({ profile, trackingGoal: 'conceive', a, today: '2026-09-29' }), { months: 14, variant: 'irregularOverdue' });
});

// Users' report 2026-10-05: in the PMS window «خونریزی» drifted to the fifth tab and «رابطه جنسی»
// could sit ahead of it. On a PMS day the strip opens temperature/clinical, symptoms, bleeding, and
// lands on symptoms, whatever the profile ranks first.
test('orderDayTabs: a PMS day opens symptoms then bleed, temperature first only when the profile ranks it', () => {
  const cases = [
    [null, pc.PMS_DAY_TABS], [{ intents: ['bleeding'] }, pc.PMS_DAY_TABS], [{ intents: ['symptoms'] }, pc.PMS_DAY_TABS],
    [{ intents: ['avoid'] }, pc.PMS_DAY_TABS_WITH_TEMPERATURE], [{ intents: ['conceive'] }, pc.PMS_DAY_TABS_WITH_TEMPERATURE],
    [{ intents: ['clinical'] }, pc.PMS_DAY_TABS_WITH_TEMPERATURE],
  ];
  for (const [profile, front] of cases) {
    const r = pc.orderDayTabs(profile, { hasContraception: true, forecast: { pms: true } });
    assert.deepEqual(r.order.slice(0, front.length), front, JSON.stringify(profile));
    assert.ok(r.order.indexOf('sex') > r.order.indexOf('bleed'), JSON.stringify(profile));
    assert.deepEqual([...r.order].sort(), [...pc.DAY_TAB_IDS].sort());
    assert.equal(r.defaultTab, 'symptoms');
  }
});
test('orderDayTabs: real or predicted bleeding outranks the PMS order', () => {
  const r = pc.orderDayTabs({ intents: ['avoid'] }, { forecast: { pms: true, bleeding: true } });
  assert.notEqual(r.order[0], 'clinical');
  assert.notDeepEqual(r.order.slice(0, 3), pc.PMS_DAY_TABS_WITH_TEMPERATURE);
  assert.ok(r.order.indexOf('bleed') < pc.FORECAST_PINNED_SLOTS);
});

// --- 2026-10-14: flow when the period is due; period pain for adults ---------------------------
// Negative controls (run 2026-10-14): dropping step 7 (`periodDueNow` at the end) fails the
// first test; dropping the noPeriodNote half of periodDueNow fails its line; dropping the pain push
// fails the second test.
test('rankLogControls: flow is offered on PMS/overdue days, never with PBAC, and not once noPeriodNote is up', () => {
  const run = (a, extra = {}) => pc.rankLogControls({ profile: { lifeStage: 'reproductive', intents: ['bleeding'] },
    a: { trackingGoal: 'track', ...a }, entry: null, drspEnabled: false, isDecoy: false, today: '2026-06-18', ...extra });
  assert.deepEqual(run({ phase: 'pms' }), ['flow'], 'due or overdue: the start is the thing to log');
  assert.deepEqual(run({ phase: 'pms', noPeriodNote: { daysSince: 95 } }), [], 'three months without one: no daily reminder that it stopped');
  assert.deepEqual(run({ phase: 'luteal' }), [], 'not due yet: still quiet');
  assert.deepEqual(run({ phase: 'pms' }, { isDecoy: true }), ['flow'], 'decoy follows the same bleeding rule');
  assert.deepEqual(pc.rankLogControls({ profile: null, a: { phase: 'pms' }, today: '2026-06-18' }), ['flow'], 'no profile at all: same');
  // It goes LAST, so the cap trims it before her own controls: a symptoms-only user (cap 2) keeps
  // symptoms + the DRSP link on the PMS days DRSP exists for.
  const symptomsOnly = { lifeStage: 'reproductive', intents: ['symptoms'] };
  const ranked = pc.rankLogControls({ profile: symptomsOnly, a: { phase: 'pms', trackingGoal: 'track' }, drspEnabled: true, today: '2026-06-18' });
  assert.deepEqual(ranked, ['symptoms', 'drsp', 'flow']);
  assert.deepEqual(ranked.slice(0, pc.fastLogCap(symptomsOnly)), ['symptoms', 'drsp']);
});

test('rankLogControls: adults get period pain on bleeding days only with a reason — symptoms intent, a found pain pattern, or pain already logged', () => {
  const run = (intents, a, entry) => pc.rankLogControls({ profile: { lifeStage: 'reproductive', intents },
    a: { phase: 'menstrual', trackingGoal: 'track', ...a }, entry, drspEnabled: false, isDecoy: false, today: '2026-06-18' });
  assert.deepEqual(run(['literacy'], {}, null), ['flow'], 'no reason given: bleeding only, as before');
  assert.deepEqual(run(['symptoms'], {}, null), ['flow', 'pain']);
  assert.deepEqual(run(['literacy'], { painPatternNote: { kind: 'x' } }, null), ['flow', 'pain'], 'the engine found a pattern in her own pain logs');
  assert.deepEqual(run(['literacy'], {}, { flow: 'medium', pain: { severity: 2 } }), ['flow', 'pain'], 'logged today: keep it editable');
  assert.deepEqual(run(['symptoms'], { phase: 'follicular' }, null), [], 'never on a non-bleeding day, so no day gains a prompt');
});
