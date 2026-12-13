/**
 * twin-storage.js
 * 
 * Persistence layer for the Digital Twin feature.
 * Built on top of the existing IndexedDB 'vault' store via storage.js.
 * All twin state is stored under a single 'twin' key.
 */

import { store } from './storage.js';

const TWIN_KEY = 'twin';
const MAX_HISTORY_LENGTH = 90;

/**
 * Returns a fresh, default Digital Twin state.
 * 
 * @returns {Object} The default twin state object
 */
export function defaultTwinState() {
  return {
    // physiologicalProfile was REMOVED 2026-09-22 along with updateTwinProfile, its only writer.
    // It held cycleRegularity, avgCycleLength and avgPeriodLength — three numbers copied out of
    // analyze() that nothing ever read back. Its four band baselines had gone earlier the same day;
    // this is the remainder of the same field. Full note in digital-twin.js.

    // supplementHistory was REMOVED 2026-09-22 with the supplement tracker it served. It retained a
    // 90-entry buffer whose only read was find(e => e.date === today) — three months of what she
    // swallowed, kept to restore one day's checkboxes, on a device that may be examined.
    
    // User's chosen wellness priorities (set in onboarding or settings)
    priorities: {         // each is 1-5 importance, null = not set
      sleep: null,
      movement: null,
      nutrition: null,
      stress: null,
      cycle: null,
    },
    
    // Twin engine version for future migrations
    _v: 1,

    // biometricsHistory was REMOVED 2026-09-22 — a 14-day HRV/RHR ring buffer with no reader and
    // no writer anywhere outside this file, for a wearable that is not implemented. It is the
    // `vitalityHistory` shape exactly, and it survived the pass that deleted `vitalityHistory`,
    // which is the reason this comment is here rather than a silent deletion: the class of bug is
    // "a persisted field nothing consumes", and grepping for the READER is the check that catches
    // it. Do not re-add a buffer before the thing that fills it.

    // Lab values she copies from her own results. Read ONLY by computeOvarianHorizon, which uses
    // `amh` and `fsh` as two of the corroborating signals it requires several of.
    //
    // apoB / hbA1c / hsCrp were REMOVED 2026-09-22 (a deliberate product decision). Cardiovascular, metabolic and
    // inflammatory markers travelled here with the ovarian horizon and were never separately
    // decided. Nothing read them: the app could not interpret them, so the feature was a place to
    // type a number, with a clinical veneer it had not earned. Under this app's threat model that
    // is not neutral — it is sensitive health data persisted on a device that may be examined, in
    // exchange for no output.
    //
    // `estradiol` is LEFT IN PLACE and should not be read as endorsed. It is the same shape as what
    // was just deleted — a slot with no input row and no reader — and it survives only because this
    // removal was scoped to three markers. It is an open item: it needs either an
    // input row and a reader in computeOvarianHorizon, or the same deletion. Do not cite "it is in
    // the horizon's family" as a reason to keep a field nothing uses; that is the argument this
    // very comment block exists to refuse.
    clinicalLabs: {
      amh: null,       // ng/mL (ovarian reserve — read by computeOvarianHorizon)
      fsh: null,       // IU/L  (STRAW+10 signal — read by computeOvarianHorizon)
      estradiol: null, // pg/mL (ovarian function)
    },

    // `fasting` was REMOVED 2026-09-22 (a deliberate product decision), on safety grounds rather than tidiness.
    // The widget computed a 14-16 hour target and offered a start button with NO life-stage gate at
    // all — it read analyzeResult.cycleStage into a local and never used it — so a pregnant,
    // postpartum, breastfeeding or adolescent user was handed a fasting prompt. This app suppresses
    // a symptom FORECAST for developmentally-normal users; it cannot ship a fasting instruction to
    // the same cohort. Do not reintroduce this without a clinician.

    // Empathy Mode
    graceModeActive: false,
    advancedPoolEnabled: false, // 2026-09-21: opt-in flag for purchase/equipment/high-intensity actions

    // `boneDefense` was REMOVED 2026-09-22. It carried a `weekStartDate` that NOTHING ever wrote,
    // and logSession only ever incremented, so a counter labelled "this week: n / 2" climbed
    // forever and no mis-tap could be undone. It measured how many times the button had been
    // pressed since install and called that a weekly target.
  };
}

/**
 * Sanitizes any raw state object, ensuring it exactly matches
 * the expected structure of a twin state. Unknown fields are dropped.
 * Missing fields are populated with defaults.
 * History arrays are capped at MAX_HISTORY_LENGTH items.
 * 
 * @param {any} raw - The raw state to sanitize
 * @returns {Object} A perfectly valid, sanitized twin state object
 */
export function sanitizeTwinState(raw) {
  const defaults = defaultTwinState();
  if (!raw || typeof raw !== 'object') {
    return defaults;
  }

  // Validate and cap vitality history

  // Validate and cap action history
  let actionHistory = Array.isArray(raw.actionHistory) ? raw.actionHistory : [];
  actionHistory = actionHistory.filter(entry =>
    entry && typeof entry === 'object' && typeof entry.date === 'string' && Array.isArray(entry.actions)
  // The inner items used to pass through unchecked — only `Array.isArray(entry.actions)` was
  // tested, so anything at all could sit inside a restored backup's actions array. Sanitised
  // properly from 2026-09-21, when `hour` was added and gave the array a value worth validating.
  ).map(entry => ({
    date: entry.date,
    actions: entry.actions
      .filter(act => act && typeof act === 'object' && typeof act.id === 'string')
      .map(act => {
        const clean = { id: act.id, completed: act.completed === true };
        // hour is OPTIONAL and absent on every entry written before 2026-09-21. Absent means "not
        // known", which computeHourAffinity treats as no evidence rather than as hour 0 — writing
        // a default here would invent a midnight completion for every historical action.
        if (Number.isInteger(act.hour) && act.hour >= 0 && act.hour <= 23) clean.hour = act.hour;
        return clean;
      }),
  }));
  if (actionHistory.length > MAX_HISTORY_LENGTH) {
    // Keep most recent (end of array)
    actionHistory = actionHistory.slice(-MAX_HISTORY_LENGTH);
  }

  // Ensure priorities is a valid object
  const rawPrio = raw.priorities || {};
  const sanitizePrio = (val) => {
    if (typeof val === 'number' && val >= 1 && val <= 5) return val;
    return null;
  };
  const priorities = {
    sleep: sanitizePrio(rawPrio.sleep),
    movement: sanitizePrio(rawPrio.movement),
    nutrition: sanitizePrio(rawPrio.nutrition),
    stress: sanitizePrio(rawPrio.stress),
    cycle: sanitizePrio(rawPrio.cycle),
  };

  // Ensure clinicalLabs is a valid object
  const rawLabs = raw.clinicalLabs || {};
  const clinicalLabs = {
    amh: typeof rawLabs.amh === 'number' ? rawLabs.amh : defaults.clinicalLabs.amh,
    fsh: typeof rawLabs.fsh === 'number' ? rawLabs.fsh : defaults.clinicalLabs.fsh,
    estradiol: typeof rawLabs.estradiol === 'number' ? rawLabs.estradiol : defaults.clinicalLabs.estradiol,
  };

  // Rest mode (Grace Mode) lost its only switch 2026-11-19 (unused). A stored `true` is read
  // as off, or it would keep silencing the habit reminder with no way to turn it back.
  const graceModeActive = false;
  const advancedPoolEnabled = typeof raw.advancedPoolEnabled === 'boolean' ? raw.advancedPoolEnabled : defaults.advancedPoolEnabled;

  return {
    actionHistory,
    priorities,
    clinicalLabs,
    graceModeActive,
    advancedPoolEnabled,
    _v: defaults._v,
  };
}

/**
 * Migrates a raw state object to the current version.
 * 
 * @param {Object} raw - The raw, potentially older-version state
 * @returns {Object} A fully migrated and sanitized state object
 */
export function migrateTwinState(raw) {
  // If we had v2, v3, etc., we would progressively migrate raw here
  // based on raw._v. Since we are at v1, we just pass to sanitize.
  //
  // Removing a field needs no migration step by construction: sanitizeTwinState BUILDS the result
  // rather than editing the input, so any key it no longer names is absent from the output and a
  // state written by an older build is cleaned on the first read. The cost is the other direction,
  // and it is real: a backup holding apoB / hbA1c / hsCrp / biometricsHistory loses those values on
  // import, permanently. That is the intended outcome of the 2026-09-22 removal — they had no
  // reader — but it is a one-way door and is recorded as one.
  return sanitizeTwinState(raw);
}

/**
 * Reads the full twin state from the vault.
 * Missing or corrupt data is automatically handled via sanitization.
 * 
 * @returns {Promise<Object>} The twin state object
 */
export async function getTwinState() {
  try {
    const raw = await store.get(TWIN_KEY);
    return migrateTwinState(raw);
  } catch (err) {
    console.error('Failed to read twin state from vault', err);
    return defaultTwinState();
  }
}

/**
 * Persists the twin state to the vault.
 * The state is always sanitized before writing to ensure integrity.
 * 
 * @param {Object} state - The state object to save
 * @returns {Promise<void>}
 */
export async function setTwinState(state) {
  try {
    const cleanState = sanitizeTwinState(state);
    await store.set(cleanState, TWIN_KEY);
  } catch (err) {
    console.error('Failed to write twin state to vault', err);
  }
}
