// Unit tests for daily-actions.js's advanced-pool and Grace Mode filters.
//
// Context:
//   - `pool: 'advanced'` marks purchase/equipment/high-intensity actions
//     (creatine, urolithin A, zone2 cardio, HIIT, heavy resistance) as
//     opt-in only, excluded from the default rotation.
//   - `graceCompatible: false` marks energyMin>=3 actions as excluded
//     whenever Grace Mode is active. Before this fix, `graceModeActive`
//     reached selectDailyActions() but every high-energy action still
//     showed up under Grace Mode — the parameter was accepted and never
//     read. That silent gate is what these tests exist to catch a
//     regression of.
//
// Each restricted/advanced action has its own `phases` eligibility and
// `priority`, so a single-phase sweep isn't enough to prove a filter does
// something — several of these ids only compete for a top-3 slot in
// follicular/ovulation, and some (bone_axial_session, pelvic_kegel_endurance,
// social_connection, biomechanic_hypertrophy_push) have low enough priority
// that they lose to other candidates even when eligible. The tests below
// sweep every phase and enough seed dates to give every id a real chance,
// and the "CAN appear" positive controls only assert that AT LEAST ONE
// restricted id surfaces — proving the flag does something — not that every
// restricted id does, which the priority competition makes unreliable.

const test = require('node:test');
const assert = require('node:assert/strict');

const { selectDailyActions, ACTION_CATALOG } = require('../src/daily-actions.js');

const ADVANCED_IDS = ['creatine_boost', 'urolithin_a', 'zone2_cardio', 'hiit_training', 'heavy_resistance'];
const GRACE_INCOMPATIBLE_IDS = ACTION_CATALOG.filter(a => a.graceCompatible === false).map(a => a.id);

const PHASES = ['menstrual', 'follicular', 'ovulation', 'luteal', 'lateLuteal'];
const SEED_DATES = Array.from({ length: 80 }, (_, i) => `2026-${String((i % 12) + 1).padStart(2, '0')}-${String((i % 27) + 1).padStart(2, '0')}`);

function pickAcrossPhasesAndDays(overrides) {
  const seen = new Set();
  for (const phase of PHASES) {
    for (const today of SEED_DATES) {
      const picks = selectDailyActions({
        phase,
        energy: 5,
        today,
        cycleDay: 20,
        ...overrides,
      });
      for (const a of picks) seen.add(a.id);
    }
  }
  return seen;
}

test('advanced-pool actions never appear when advancedPoolEnabled is omitted (default false)', () => {
  const seen = pickAcrossPhasesAndDays({});
  for (const id of ADVANCED_IDS) {
    assert.equal(seen.has(id), false, `${id} leaked into the default pool`);
  }
});

test('advanced-pool actions never appear when advancedPoolEnabled is explicitly false', () => {
  const seen = pickAcrossPhasesAndDays({ advancedPoolEnabled: false });
  for (const id of ADVANCED_IDS) {
    assert.equal(seen.has(id), false, `${id} leaked into the default pool`);
  }
});

test('advanced-pool actions CAN appear when advancedPoolEnabled is true (positive control — proves the flag does something)', () => {
  const seen = pickAcrossPhasesAndDays({ advancedPoolEnabled: true });
  const anyAdvancedShown = ADVANCED_IDS.some(id => seen.has(id));
  assert.equal(anyAdvancedShown, true, 'no advanced action ever surfaced even with the pool enabled — the flag is dead');
});

test('graceCompatible:false actions never appear when graceModeActive is true, even with the advanced pool on', () => {
  const seen = pickAcrossPhasesAndDays({ graceModeActive: true, advancedPoolEnabled: true });
  for (const id of GRACE_INCOMPATIBLE_IDS) {
    assert.equal(seen.has(id), false, `${id} leaked into Grace Mode's rotation`);
  }
});

test('graceCompatible:false actions CAN appear when graceModeActive is false, with the advanced pool on (positive control — proves the flag does something, not just narrow eligibility)', () => {
  const seen = pickAcrossPhasesAndDays({ graceModeActive: false, advancedPoolEnabled: true });
  const anyGraceRestrictedShown = GRACE_INCOMPATIBLE_IDS.some(id => seen.has(id));
  assert.equal(anyGraceRestrictedShown, true, 'no high-energy action ever surfaced even with Grace Mode off — the filter may be too broad, or these ids are otherwise unreachable');
});

test('at least one action in the catalog is marked pool: "advanced" (guards against the marker being silently removed)', () => {
  const advancedInCatalog = ACTION_CATALOG.filter(a => a.pool === 'advanced').map(a => a.id).sort();
  assert.deepEqual(advancedInCatalog, [...ADVANCED_IDS].sort());
});

test('at least one action in the catalog is marked graceCompatible: false (guards against the marker being silently removed)', () => {
  assert.ok(GRACE_INCOMPATIBLE_IDS.length > 0, 'no action carries graceCompatible: false — Grace Mode filtering has nothing to filter');
});

// Overlap groups (2026-10-14, screenshot: «آماده‌سازی برای خواب — ۳۰ دقیقه قبل از خواب،
// صفحه نمایش رو کنار بذار» and «کاهش صفحه نمایش — امشب یه ساعت زودتر گوشی رو کنار بذار» on the same
// day). Two suggestions asking for the same thing in other words read as the app not listening.
test('overlap: never two actions from the same overlap group on one day', () => {
  let clashesAvoided = 0;
  for (const phase of PHASES) {
    for (const today of SEED_DATES) {
      for (const energy of [1, 3, 5]) {
        for (const priorities of [[], ['sleep'], ['stress'], ['nutrition']]) {
          const picks = selectDailyActions({ phase, energy, today, cycleDay: 20, priorities, advancedPoolEnabled: true });
          const groups = picks.map(a => a.overlap).filter(Boolean);
          assert.equal(new Set(groups).size, groups.length,
            `${today} ${phase} e${energy} [${priorities}]: ${picks.map(a => a.id).join(', ')}`);
          if (picks.length === 3) clashesAvoided++;
        }
      }
    }
  }
  assert.ok(clashesAvoided > 0, 'sanity: the sweep produced full days to check');
});

test('overlap: every group has at least two members (a group of one is a typo)', () => {
  const sizes = {};
  for (const a of ACTION_CATALOG) if (a.overlap) sizes[a.overlap] = (sizes[a.overlap] || 0) + 1;
  assert.ok(Object.keys(sizes).length > 0);
  for (const [group, n] of Object.entries(sizes)) assert.ok(n >= 2, `overlap group ${group} has ${n} member`);
  const screen = ACTION_CATALOG.filter(a => a.overlap === 'screenTime').map(a => a.id).sort();
  assert.deepEqual(screen, ['digital_detox', 'screen_reduction', 'wind_down_routine']);
});
