// The life-stage safety gate on the micro-habit catalog (2026-09-22).
//
// WHY IT EXISTS. These actions lived on an opt-in tab and are moving to the Calendar, which every
// user sees. The catalog tells her to drink ginger, peppermint, chamomile, turmeric, green tea and
// ashwagandha, to take creatine and urolithin A, and to do HIIT, heavy resistance and axial bone
// loading. Widening the audience from "people who opted in" to "everyone" without a gate would
// have been strictly worse than leaving the tab alone, and the pregnancy contraindications on the
// cultural teas have been on this repo's open list since the per-locale pass.
//
// The classes describe what an action ASKS HER TO DO, not a clinical judgement about her body.
// See SAFETY_CLASSES in daily-actions.js.

const test = require('node:test');
const assert = require('node:assert/strict');

let mod;
async function load() {
  if (!mod) mod = await import('../src/daily-actions.js');
  return mod;
}

test('control: the catalog and the gate both loaded', async () => {
  const { ACTION_CATALOG, isActionWithheld, SAFETY_CLASSES } = await load();
  assert.ok(ACTION_CATALOG.length > 20, 'the catalog did not load — every vector below is inert');
  assert.equal(typeof isActionWithheld, 'function');
  assert.deepEqual(SAFETY_CLASSES, ['everyday', 'ingest', 'exertion']);
});

test('every catalog entry declares a safety class explicitly', async () => {
  const { ACTION_CATALOG, SAFETY_CLASSES } = await load();
  const untagged = ACTION_CATALOG.filter(a => !SAFETY_CLASSES.includes(a.safety)).map(a => a.id);
  assert.deepEqual(untagged, [],
    `these actions declare no safety class: ${untagged.join(', ')}. The fail-closed default would ` +
    'withhold them from every sensitive cohort, which is the safe outcome but a silent one — a new ' +
    'action should be classified deliberately, not disappear for pregnant users because someone ' +
    'forgot a line.');
});

test('the things that carry a contraindication are the things that are classified', async () => {
  const { ACTION_CATALOG } = await load();
  const cls = Object.fromEntries(ACTION_CATALOG.map(a => [a.id, a.safety]));
  // Spot-checks with a named reason each, so a reclassification has to argue with something.
  assert.equal(cls.cultural_relax_tea, 'ingest', 'chamomile OR ASHWAGANDHA — the copy names both');
  assert.equal(cls.cultural_cramp_tea, 'ingest', 'ginger or peppermint tea');
  assert.equal(cls.anti_inflammatory, 'ingest', 'turmeric, ginger, or green tea');
  assert.equal(cls.herbal_tea, 'ingest', 'chamomile, mint, or ginger');
  assert.equal(cls.creatine_boost, 'ingest', 'a supplement');
  assert.equal(cls.urolithin_a, 'ingest', 'a supplement');
  assert.equal(cls.hiit_training, 'exertion');
  assert.equal(cls.heavy_resistance, 'exertion');
  assert.equal(cls.bone_axial_session, 'exertion', 'deliberate skeletal loading');
  // And the other side: ordinary food and ordinary movement must NOT drift into a restricted class,
  // or a pregnant user ends up with an empty list and the feature silently stops existing for her.
  assert.equal(cls.deep_breathing, 'everyday');
  assert.equal(cls.gentle_stretch, 'everyday');
  assert.equal(cls.walk_20min, 'everyday');
  assert.equal(cls.cultural_iron_meal, 'everyday', 'lentils, beans or spinach is food, not an herb');
  assert.equal(cls.morning_water, 'everyday');
});

test('isActionWithheld: the four audiences get what their class says and nothing more', async () => {
  const { isActionWithheld } = await load();
  const ingest = { id: 'x', safety: 'ingest' };
  const exertion = { id: 'y', safety: 'exertion' };
  const everyday = { id: 'z', safety: 'everyday' };

  for (const aud of ['pregnant', 'postpartum', 'breastfeeding', 'adolescent']) {
    assert.equal(isActionWithheld(ingest, [aud]), true, `ingest must be withheld from ${aud}`);
    assert.equal(isActionWithheld(everyday, [aud]), false, `everyday must reach ${aud}`);
  }
  assert.equal(isActionWithheld(exertion, ['pregnant']), true);
  assert.equal(isActionWithheld(exertion, ['postpartum']), true);
  // Deliberate: neither nursing nor being fifteen is a reason to withhold exercise. If this ever
  // flips, it is the app editorialising about her body rather than about its own suggestions.
  assert.equal(isActionWithheld(exertion, ['breastfeeding']), false);
  assert.equal(isActionWithheld(exertion, ['adolescent']), false);
  // An ordinary user is restricted from nothing.
  assert.equal(isActionWithheld(ingest, []), false);
  assert.equal(isActionWithheld(ingest, undefined), false);
});

test('the gate FAILS CLOSED on an action with no class, or a class nobody recognises', async () => {
  const { isActionWithheld } = await load();
  for (const bad of [{ id: 'new' }, { id: 'n', safety: 'gentle' }, { id: 'n', safety: null }, null]) {
    assert.equal(isActionWithheld(bad, ['pregnant']), true,
      `an unclassified action reached a pregnant user: ${JSON.stringify(bad)}. Forgetting must ` +
      'produce silence, not exposure — same shape as hasMissableDose()\'s whitelist.');
  }
});

test('selectDailyActions withholds, and it is a FILTER not a weight', async () => {
  const { selectDailyActions, ACTION_CATALOG, SAFETY_WITHHELD_FROM } = await load();
  const base = { phase: 'luteal', energy: 3, today: '2026-09-22', cycleDay: 20 };

  // Control: without restrictions the catalog can and does surface restricted classes. Without
  // this, the vector below could pass because nothing ever picks them anyway.
  const restrictedIds = ACTION_CATALOG.filter(a => a.safety !== 'everyday').map(a => a.id);
  assert.ok(restrictedIds.length > 0, 'control: nothing in the catalog is restricted at all');

  // A pregnant user, every day of a year: not one withheld action may appear.
  const withheldForPregnant = new Set(
    ACTION_CATALOG.filter(a => SAFETY_WITHHELD_FROM[a.safety].includes('pregnant')).map(a => a.id));
  assert.ok(withheldForPregnant.size > 0, 'control: nothing is withheld from pregnancy');

  let offered = 0;
  for (let d = 1; d <= 365; d++) {
    const today = `2026-${String(Math.floor((d - 1) / 31) + 1).padStart(2, '0')}-${String(((d - 1) % 28) + 1).padStart(2, '0')}`;
    for (const phase of ['menstrual', 'follicular', 'ovulation', 'luteal']) {
      for (const energy of [1, 3, 5]) {
        const picks = selectDailyActions({
          ...base, today, phase, energy,
          advancedPoolEnabled: true,          // the worst case: the opt-in pool is on too
          restrictedAudiences: ['pregnant'],
        });
        offered += picks.length;
        for (const p of picks) {
          assert.ok(!withheldForPregnant.has(p.id),
            `${p.id} (${p.safety}) was offered to a pregnant user on ${today}/${phase}/energy ${energy}`);
        }
      }
    }
  }
  assert.ok(offered > 0, 'control: the selector returned nothing at all, so nothing was tested');
});

test('an unrestricted user still gets the full catalog — the gate must not quietly narrow everyone', async () => {
  const { selectDailyActions } = await load();
  const seen = new Set();
  for (let d = 1; d <= 28; d++) {
    for (const phase of ['menstrual', 'follicular', 'ovulation', 'luteal']) {
      const picks = selectDailyActions({
        phase, energy: 4, today: `2026-03-${String(d).padStart(2, '0')}`, cycleDay: d,
        advancedPoolEnabled: true, restrictedAudiences: [],
      });
      for (const p of picks) seen.add(p.safety);
    }
  }
  assert.ok(seen.has('ingest') || seen.has('exertion'),
    'no restricted-class action surfaced for an unrestricted user across a full cycle — the gate ' +
    'is firing on someone it should not, or the classes no longer match the catalog');
});

// ---------------------------------------------------------------------------------------------
// The wiring. A unit test of isActionWithheld cannot detect that nothing passes it an audience —
// this repo has shipped exactly that twice (targetSymptoms, and the FSH input). So drive the real
// entry point the UI calls and assert the restriction survives the whole path.

test('getTodayActions derives the audiences and they reach the selector', async () => {
  const { getTodayActions } = await import('../src/digital-twin.js');
  const { ACTION_CATALOG, SAFETY_WITHHELD_FROM } = await load();
  const twinState = { actionHistory: [], priorities: {}, advancedPoolEnabled: true };
  const days = { '2026-09-22': { energy: 4 } };

  const cases = [
    ['pregnantActive', 'pregnant'],
    ['postpartumActive', 'postpartum'],
    ['breastfeeding', 'breastfeeding'],
    ['developmentallyNormal', 'adolescent'],
  ];
  for (const [flag, audience] of cases) {
    const withheld = new Set(
      ACTION_CATALOG.filter(a => SAFETY_WITHHELD_FROM[a.safety].includes(audience)).map(a => a.id));
    assert.ok(withheld.size > 0, `control: nothing is withheld from ${audience}`);
    let total = 0;
    for (let d = 1; d <= 28; d++) {
      const today = `2026-09-${String(d).padStart(2, '0')}`;
      const picks = getTodayActions({
        twinState,
        analyzeResult: { phase: 'luteal', cycleDay: d, [flag]: true },
        days: { [today]: { energy: 4 } },
        today,
      });
      total += picks.length;
      for (const p of picks) {
        assert.ok(!withheld.has(p.id),
          `${flag}: ${p.id} (${p.safety}) reached a ${audience} user through getTodayActions on ${today}`);
      }
    }
    assert.ok(total > 0, `control: getTodayActions returned nothing for ${audience}`);
  }
  void days;
});

test('the engine reports breastfeeding, or the audience above can never fire', async () => {
  // breastfeeding is the one audience with no pre-existing analyze() output; it was added as an
  // additive field in the same commit. If it disappears, getTodayActions goes on reading
  // a.breastfeeding, finds undefined, and the herbal gate silently stops applying to nursing users
  // while every other vector here still passes.
  const { loadEngine } = require('./extract-engine.js');
  const engine = loadEngine();
  const days = {};
  let start = '2026-01-01';
  for (let c = 0; c < 4; c++) {
    for (let i = 0; i < 4; i++) days[engine.addISO(start, i)] = { flow: 'medium' };
    start = engine.addISO(start, 28);
  }
  engine.setToday('2026-05-01');
  const nursing = engine.analyze(days, 'track', 'regular', false, { since: '2026-04-01', breastfeeding: true });
  assert.equal(nursing.breastfeeding, true, 'analyze() no longer reports breastfeeding');
  const not = engine.analyze(days, 'track', 'regular', false, { since: '2026-04-01', breastfeeding: false });
  assert.equal(not.breastfeeding, false);
  const none = engine.analyze(days, 'track', 'regular');
  assert.equal(none.breastfeeding, false, 'no postpartum record must read as not breastfeeding');
});

// Symptom contraindication (2026-09-24): painful sex or vulval burning logged recently removes the
// squeeze (Kegel) actions — an over-tight pelvic floor needs relaxing, not strengthening — and the
// relaxation-breathing action is boosted instead. Swept across days/phases/energies like the
// pregnancy vector above, because a daily pick that happens to miss the action proves nothing.
test('pelvic tension: Kegel actions are never offered while dyspareunia or vaginal burning is recent', async () => {
  const { selectDailyActions, ACTION_CATALOG, PELVIC_TENSION_SYMPTOMS } = await load();
  const squeeze = new Set(ACTION_CATALOG.filter(a => (a.avoidWhenSymptoms || []).length).map(a => a.id));
  assert.deepEqual([...squeeze].sort(), ['pelvic_floor_quick_tap', 'pelvic_kegel_endurance']);
  let offeredWithout = 0;
  for (let d = 1; d <= 365; d++) {
    const today = new Date(Date.UTC(2026, 0, d)).toISOString().slice(0, 10);
    for (const phase of ['menstrual', 'follicular', 'ovulation', 'luteal', 'lateLuteal']) {
      for (const energy of [1, 3, 5]) {
        const args = { phase, energy, today, priorities: ['movement'], cycleDay: 5 };
        const withTension = selectDailyActions({ ...args, recentSymptoms: [PELVIC_TENSION_SYMPTOMS[0]] });
        for (const p of withTension) assert.ok(!squeeze.has(p.id), `${p.id} offered with dyspareunia on ${today}/${phase}`);
        offeredWithout += selectDailyActions(args).filter(p => squeeze.has(p.id)).length;
      }
    }
  }
  assert.ok(offeredWithout > 0, 'negative control: without the symptom the squeeze actions do get offered');
});

test('pelvic tension: the real caller (getTodayActions) feeds symptoms from the last 60 days, not just today', async () => {
  const { getTodayActions, recentSymptomIds } = await import('../src/digital-twin.js');
  const days = { '2026-03-01': { symptoms: ['dyspareunia'] } };
  assert.deepEqual(recentSymptomIds(days, '2026-03-20'), ['dyspareunia']);
  assert.deepEqual(recentSymptomIds(days, '2026-05-01'), [], 'outside the window it no longer applies');
  const squeeze = ['pelvic_kegel_endurance', 'pelvic_floor_quick_tap'];
  let offeredWithout = 0;
  for (let d = 2; d <= 58; d++) {
    const today = api_iso(d);
    for (const phase of ['menstrual', 'follicular', 'ovulation', 'luteal', 'lateLuteal']) {
      for (const energy of [1, 3, 5]) {
        const args = { twinState: { priorities: { movement: 5 } }, analyzeResult: { phase, cycleDay: 5 }, today };
        const picks = getTodayActions({ ...args, days: { ...days, [today]: { energy } } });
        for (const p of picks) assert.ok(!squeeze.includes(p.id), `${p.id} on ${today}`);
        offeredWithout += getTodayActions({ ...args, days: { [today]: { energy } } }).filter(p => squeeze.includes(p.id)).length;
      }
    }
  }
  assert.ok(offeredWithout > 0, 'negative control: with no pelvic-tension symptom logged, the squeeze actions do get offered');
});
function api_iso(n) { return new Date(Date.UTC(2026, 2, n)).toISOString().slice(0, 10); }

// User report (2026-11-18): «اون پیشنهاد ورزش … رو یجور دیگه‌ای کن که اگه ضعف عضلانی داره بهش نشون
// ندین». With no energy logged, energy defaults to 3, so a day with only «سستی پا» or «سرگیجه» logged
// still drew zone-2, bone-loading and strength sessions. The vector logs NO energy on purpose.
test('logged leg weakness or dizziness withholds every exertion action for the pain window', async () => {
  const { getTodayActions, weaknessLoggedRecently, WEAKNESS_SYMPTOMS } = await import('../src/digital-twin.js');
  const { ACTION_CATALOG } = await load();
  const twinState = { actionHistory: [], priorities: {}, advancedPoolEnabled: true };
  const exertion = new Set(ACTION_CATALOG.filter(a => a.safety === 'exertion').map(a => a.id));
  const run = (days, today, d) => getTodayActions({ twinState, analyzeResult: { phase: 'follicular', cycleDay: d }, days, today });

  // Control: without the symptom, the same days DO surface exertion actions.
  let controlExertion = 0;
  for (let d = 1; d <= 28; d++) {
    const today = `2026-11-${String(d).padStart(2, '0')}`;
    controlExertion += run({ [today]: { symptoms: ['headache'] } }, today, d).filter(p => exertion.has(p.id)).length;
  }
  assert.ok(controlExertion > 0, 'control: exertion actions never surface at default energy — every vector below is inert');

  for (const sym of WEAKNESS_SYMPTOMS) {
    let total = 0;
    for (let d = 3; d <= 28; d++) {
      const today = `2026-11-${String(d).padStart(2, '0')}`;
      const logged = `2026-11-${String(d - 2).padStart(2, '0')}`; // two days ago: still inside the window
      const picks = run({ [logged]: { symptoms: [sym] } }, today, d);
      total += picks.length;
      for (const p of picks) assert.ok(!exertion.has(p.id), `${sym}: ${p.id} offered on ${today}`);
    }
    assert.ok(total > 0, `control: ${sym} emptied the whole list, not just exertion`);
  }
  // Window edge: three days ago no longer counts, same as pain.
  assert.equal(weaknessLoggedRecently({ '2026-11-15': { symptoms: ['leg_weakness'] } }, '2026-11-18'), false);
  assert.equal(weaknessLoggedRecently({ '2026-11-16': { pmsSymptoms: ['dizziness'] } }, '2026-11-18'), true);
});
