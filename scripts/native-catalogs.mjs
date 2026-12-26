// The PWA's UI catalogs, as data for the native apps (android-native assets/, ios-native Resources/).
// Symptoms and their day-sheet groups, energy levels, mucus types, flow levels, LH results,
// temperature disturbances, discharge character, day-sheet rows, contraception methods, emergency
// contraception types, life stages and intents — ids and LABEL KEYS only; the words come from the
// i18n bundles (scripts/native-i18n.mjs). Edit the PWA catalog, then:  node scripts/native-catalogs.mjs
// test/native-parity-golden.test.js fails npm test when a copy is stale. Every label key is checked
// against the Persian bundle here, so a renamed key fails the generator instead of shipping a raw key.
import esbuild from 'esbuild';
import { MESSAGES_FA } from '../src/messages.fa.js';
import { iconAssetName } from './native-icons.mjs';
import { LOCALES as NATIVE_LOCALES } from './native-i18n.mjs';

// The web app can offer a language the native apps do not ship yet (Armenian, 2026-12-23): their pickers list only theirs.
const onlyNativeLanguages = byLanguage => Object.fromEntries(Object.entries(byLanguage).filter(([language]) => NATIVE_LOCALES.includes(language)));

const ROOT = new URL('..', import.meta.url).pathname;
export const TARGETS = ['android-native/app/src/main/assets/catalogs.json', 'ios-native/Dashtan/Resources/catalogs.json'];

async function loadPwa() {
  const entry = `
    import * as S from './src/symptoms.jsx';
    import * as P from './src/profileControls.js';
    import * as E from './src/engine.js';
    import { DISTURBANCES, SYMPTOM_CLUSTER_NOTES, SYMPTOM_METABOLIC_NOTE, SYMPTOM_CONTEXT } from './src/content.jsx';
    import { DRSP_ID_TO_N, DRSP_ITEMS, DRSP_SCALE, DRSP_DOMAIN_ORDER, DRSP_DOMAIN_LABEL_KEYS } from './src/drsp.jsx';
    import { CONTRACEPTION_METHODS, EMERGENCY_CONTRACEPTION_TYPES, DAY_TAB_META } from './src/components.jsx';
    import { ACTION_CATALOG } from './src/daily-actions.js';
    import { HELP_SCREENS } from './src/HelpGuideModal.jsx';
    import * as Icons from './src/icons.jsx';
    import { LANGUAGE_LABELS, LANGUAGE_NAME_KEYS } from './src/tabs/Settings.jsx';
    globalThis.__cat = { LANGUAGE_LABELS, LANGUAGE_NAME_KEYS, S, P, E, DISTURBANCES, DRSP_ID_TO_N, DRSP_ITEMS, DRSP_SCALE, DRSP_DOMAIN_ORDER, DRSP_DOMAIN_LABEL_KEYS, CONTRACEPTION_METHODS, EMERGENCY_CONTRACEPTION_TYPES, DAY_TAB_META, ACTION_CATALOG, HELP_SCREENS, SYMPTOM_CLUSTER_NOTES, SYMPTOM_METABOLIC_NOTE, SYMPTOM_CONTEXT, Icons };`;
  const out = await esbuild.build({ stdin: { contents: entry, resolveDir: ROOT, loader: 'jsx' }, bundle: true, write: false,
    format: 'esm', platform: 'node', jsx: 'automatic', loader: { '.png': 'dataurl', '.webp': 'dataurl', '.svg': 'dataurl', '.mp3': 'dataurl', '.opus': 'dataurl', '.m4a': 'dataurl' }, logLevel: 'silent' });
  await import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64'));
  return globalThis.__cat;
}

/** A help screen's icon component -> its generated asset name; fails loudly if icons.jsx does not export it. */
function helpIconName(Icons, screen) {
  const name = Object.keys(Icons).find(k => k.startsWith('Ico') && Icons[k] === screen.icon);
  if (!name) throw new Error(`help screen ${screen.id}: its icon is not an icons.jsx export`);
  return iconAssetName(name);
}

const pick = (xs, keys) => xs.map(x => Object.fromEntries(keys.filter(k => x[k] != null).map(k => [k, x[k]])));

export async function buildCatalogs() {
  const { LANGUAGE_LABELS, LANGUAGE_NAME_KEYS, S, P, E, DISTURBANCES, DRSP_ID_TO_N, DRSP_ITEMS, DRSP_SCALE, DRSP_DOMAIN_ORDER, DRSP_DOMAIN_LABEL_KEYS, CONTRACEPTION_METHODS, EMERGENCY_CONTRACEPTION_TYPES, DAY_TAB_META, ACTION_CATALOG, HELP_SCREENS, SYMPTOM_CLUSTER_NOTES, SYMPTOM_METABOLIC_NOTE, SYMPTOM_CONTEXT, Icons } = await loadPwa();
  const symptomEntry = ['id', 'labelKey', 'descKey'];
  const cat = {
    symptoms: {
      all: pick(S.SYMPTOMS, symptomEntry),
      period: pick(S.SYMPTOMS_PERIOD, symptomEntry),
      pms: pick(S.SYMPTOMS_PMS, symptomEntry),
      postPeriod: pick(S.SYMPTOMS_POSTPERIOD, symptomEntry),
      sheetGroups: S.SYMPTOM_SHEET_GROUPS,
      defaultEnabled: S.DEFAULT_ENABLED_SYMPTOMS,
      vaginalIds: E.VAGINAL_SYMPTOM_IDS,
      // symptom id -> DRSP item number: a DRSP rating >= 2 lights the matching chip (poolSymptoms).
      drspIdToN: DRSP_ID_TO_N,
      // legacy stored id -> canonical id (engine.js SYMPTOM_CANON); toggling a chip clears its aliases.
      canon: E.SYMPTOM_CANON,
    },
    energyLevels: S.ENERGY_LEVELS.map(({ v, labelKey }) => ({ v, labelKey })),
    mucusTypes: pick(S.MUCUS_TYPES, ['id', 'labelKey', 'descKey']),
    // FlowPicker / LhPicker carry their options inline; the ids are the sanitizer's own sets and the
    // keys follow those components' literal key names, checked below.
    flowLevels: ['spotting', 'light', 'medium', 'heavy'].map((v, i) => ({ v, level: i + 1, labelKey: `flow.label.${v}` })),
    lhResults: ['negative', 'positive', 'peak'].map(v => ({ v, labelKey: `lhPicker.result.${v}` })),
    disturbances: DISTURBANCES.map(({ id, labelKey }) => ({ id, labelKey })),
    discharge: {
      consistency: E.DISCHARGE_CONSISTENCY_IDS.map(id => ({ id, labelKey: `discharge.consistency.${id}` })),
      odor: E.DISCHARGE_ODOR_IDS.map(id => ({ id, labelKey: `discharge.odor.${id}` })),
    },
    dayRows: P.DAY_TAB_IDS.map(id => ({ id, labelKey: DAY_TAB_META[id].labelKey })),
    contraceptionMethods: CONTRACEPTION_METHODS.map(([id, labelKey]) => ({ id, labelKey })),
    emergencyContraceptionTypes: EMERGENCY_CONTRACEPTION_TYPES.map(([id, labelKey, subKey]) => ({ id, labelKey, subKey })),
    lifeStages: pick(P.LIFE_STAGE_OPTIONS, ['id', 'labelKey', 'subKey']),
    // The daily DRSP card (drsp.jsx): every item in screen and display order, and the 1..6 scale.
    drspItems: [...DRSP_ITEMS].sort((a, b) => a.screen - b.screen || a.order - b.order)
      .map(({ n, screen, order, labelKey, promptKey, core, domain, scored }) => ({ n, screen, order, labelKey, promptKey, core: !!core, domain: domain || null, scored: scored !== false })),
    // The report's DRSP tables and the visit questions' domain precedence (drsp.jsx).
    drspDomainOrder: DRSP_DOMAIN_ORDER,
    // DRSP_ITEMS' own order, which the report's daily grid groups by (differs from the card's screen order).
    drspSourceOrder: DRSP_ITEMS.map(i => i.n),
    drspDomainLabelKeys: DRSP_DOMAIN_LABEL_KEYS,
    drspScale: DRSP_SCALE.map(({ v, labelKey, glossKey }) => ({ v, labelKey, glossKey })),
    intents: pick(P.INTENT_OPTIONS, ['id', 'labelKey', 'subKey']),
    // daily-actions.js: action id -> title key, for the habit-nudge push («{habit} هر وقت دلت خواست…»).
    actionTitleKeys: Object.fromEntries(ACTION_CATALOG.map(a => [a.id, a.titleKey])),
    // daily-actions.js ACTION_CATALOG, for the Calendar's «پیشنهادهای امروز» (DailyHabit.jsx). Absent
    // fields stay absent: a missing `safety` must reach isActionWithheld as missing (fail closed).
    dailyActions: ACTION_CATALOG.map(a => ({
      id: a.id, safety: a.safety ?? null, category: a.category, phases: a.phases || [], energyMin: a.energyMin,
      priority: a.priority, targetSymptoms: a.targetSymptoms || [], avoidWhenSymptoms: a.avoidWhenSymptoms || [],
      graceCompatible: a.graceCompatible !== false, pool: a.pool || 'core', overlap: a.overlap ?? null,
      titleKey: a.titleKey, descKey: a.descKey,
    })),
    // content.jsx: the full-analysis page's cluster notes (two or more of a cluster's symptoms have a
    // cycle pattern) and the per-symptom explainer behind «چرا؟».
    symptomClusterNotes: SYMPTOM_CLUSTER_NOTES.map(({ key, labelKey, textKey, symptomIds }) => ({ key, labelKey, textKey, symptomIds })),
    symptomMetabolicNoteKeys: SYMPTOM_METABOLIC_NOTE,
    // content.jsx SYMPTOM_CONTEXT: the day sheet's «… طبیعیه؟» card under the symptom pills.
    symptomContext: SYMPTOM_CONTEXT,
    // HelpGuideModal.jsx HELP_SCREENS: each screen's guided-tour steps (keys only; the selectors are DOM).
    // `icon` is the screen's icon as a generated asset name (dicon_<icon>), found by identity among icons.jsx's exports.
    helpScreens: HELP_SCREENS.map(h => ({ id: h.id, labelKey: h.labelKey, subKey: h.subKey, icon: helpIconName(Icons, h),
      steps: h.steps.map(st => ({ titleKey: st.titleKey, descKey: st.descKey, tipKey: st.tipKey })) })),
    // tabs/Settings.jsx: each language named in ITSELF (un-keyed on purpose), plus the key that names
    // it in the current interface language (the picker's quiet second line).
    languageLabels: onlyNativeLanguages(LANGUAGE_LABELS),
    languageNameKeys: onlyNativeLanguages(LANGUAGE_NAME_KEYS),
  };
  // Every key the catalogs name must exist in the source bundle, or a native chip renders a raw key.
  const missing = [];
  JSON.stringify(cat, (k, v) => { if (/Key$/.test(k) && typeof v === 'string' && !(v in MESSAGES_FA)) missing.push(v); return v; });
  if (missing.length) throw new Error('catalog label keys missing from messages.fa.js: ' + missing.join(', '));
  return JSON.stringify(cat, null, 1) + '\n';
}

export async function buildFiles() {
  const text = await buildCatalogs();
  return Object.fromEntries(TARGETS.map(t => [t, text]));
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const { writeFileSync, mkdirSync } = await import('node:fs');
  for (const [rel, text] of Object.entries(await buildFiles())) {
    const url = new URL(rel, new URL('..', import.meta.url));
    mkdirSync(new URL('.', url), { recursive: true });
    writeFileSync(url, text);
  }
  console.log('wrote', TARGETS.join(', '));
}
