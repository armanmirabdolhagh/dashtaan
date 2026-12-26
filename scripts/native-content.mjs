// Wiki articles and their search synonyms, the wiki-search golden, screening instruments, the daily-quote pool and the breast self-check guide, as data for the native apps. Both are GENERATED in the
// PWA from the website (scripts/extract-wiki.cjs, scripts/extract-screening.cjs); this copies the
// same data, per locale, into android-native assets/ and ios-native Resources/. Run after either
// extractor:  node scripts/native-content.mjs   (test/native-parity-golden.test.js catches a stale copy)
// Wiki illustrations (src/wiki/wikiIllustrations.jsx) are SVG with text, which neither native vector
// format renders: scripts/native-wiki-illustrations.mjs draws them to images instead.
import { LOCALES } from './native-i18n.mjs';

export const TARGET_DIRS = ['android-native/app/src/main/assets/content', 'ios-native/Dashtan/Resources/content'];
export const WIKI_SEARCH_GOLDEN = 'test/fixtures/native-parity/wiki-search-golden.json';
const stable = v => JSON.stringify(v) + '\n';

// Search synonyms exist per locale only where real-question evidence exists (Persian today).
const SYNONYM_LOCALES = ['fa'];
// Edge cases every port must agree on besides the real searches: fillers only, a two-letter word,
// ZWNJ against a typed space, Arabic letters, and a phrase that must not match inside another word.
const SEARCH_EDGE_CASES = {
  fa: ['تنبلی تخمدان توروخدا بیاین چیکار', 'توروخدا بیاین', 'یه', 'لکه‌بینی قهوه‌ای', 'چرخهٔ پريود', 'ال دی', 'ترشح پنیری'],
  en: ['ab', 'Hot flashes'],
};
const GOLDEN_TOP = 10;

// The golden searches all three apps replay (wikiSearch.js, WikiSearch.kt, WikiSearch.swift): the
// ranked ids, not just the winner, so a port that drifts in ranking fails too.
async function buildSearchGolden(wikiByLocale) {
  const { readFileSync } = await import('node:fs');
  const { buildSearchIndex, searchWiki } = await import('../src/wiki/wikiSearch.js');
  const queries = JSON.parse(readFileSync(new URL('../test/fixtures/wiki-search-queries.json', import.meta.url), 'utf8'));
  const golden = {};
  for (const l of Object.keys(SEARCH_EDGE_CASES)) {
    const synonyms = SYNONYM_LOCALES.includes(l) ? (await import(`../src/wiki/wiki.synonyms.${l}.js`)).WIKI_SYNONYMS : [];
    const index = buildSearchIndex(wikiByLocale[l]);
    golden[l] = [...queries[l].map(([q]) => q), ...SEARCH_EDGE_CASES[l]].map(q => {
      const ranked = searchWiki(index, q, synonyms);
      return { q, ranked: ranked && ranked.slice(0, GOLDEN_TOP).map(a => a.id) };
    });
  }
  return JSON.stringify(golden, null, 1) + '\n';
}

export async function buildFiles() {
  const { WIKI_GROUPS } = await import('../src/wiki/wiki.groups.js');
  const { SCREEN_GROUP_TOOLS, isScreeningWithheld, toolCard } = await import('../src/screening/screeningMeta.js');
  const files = {};
  const per = {};
  const wikiByLocale = {};
  for (const l of LOCALES) {
    const wiki = await import(`../src/wiki/wiki.${l}.js`);
    wikiByLocale[l] = wiki.WIKI_ARTICLES;
    if (SYNONYM_LOCALES.includes(l)) per[`wiki.synonyms.${l}.json`] = stable((await import(`../src/wiki/wiki.synonyms.${l}.js`)).WIKI_SYNONYMS);
    const scr = await import(`../src/screening/screening.${l}.js`);
    per[`wiki.${l}.json`] = stable(wiki.WIKI_ARTICLES);
    // The daily-quote pool (content.<l>.js DAILY_QUOTES, moved verbatim): the daily-quote push and
    // nothing else reads it, the same projection scripts/build-sw-quotes.cjs makes for sw.js.
    const content = await import(`../src/content.${l}.js`);
    per[`quotes.${l}.json`] = stable(content[`CONTENT_${l.toUpperCase()}`].DAILY_QUOTES);
    // The safety note the privacy page ends with (SafetyNoteCard), moved verbatim. Load-bearing for the
    // safety boundary: never edited here, only copied.
    per[`safety.${l}.json`] = stable(content[`CONTENT_${l.toUpperCase()}`].SAFETY_NOTE);
    // The breast self-check guide (breastCheck/breastGuide.<l>.js), moved verbatim. Clinical copy under
    // review (the clinical-copy review list): never edited here, only copied. Its illustrations are not
    // copied, for the same reason as the wiki's.
    const bc = await import(`../src/breastCheck/breastGuide.${l}.js`);
    per[`breastGuide.${l}.json`] = stable(bc.BREAST_GUIDE);
    // The irregular-cycle guide under the full analysis (content.<l>.js IRREGULAR_CYCLE_GUIDE), moved
    // verbatim. Clinician-reviewed prose: never edited here, only copied.
    per[`irregularGuide.${l}.json`] = stable(content[`CONTENT_${l.toUpperCase()}`].IRREGULAR_CYCLE_GUIDE);
    // The day sheet's guides and self-checks (content.<l>.js, the ones the DayEditor tabs show), moved
    // verbatim. Clinical prose under review: never edited here, only copied. Tier colours stay the CSS
    // token names; each app maps them to its own palette.
    const c = content[`CONTENT_${l.toUpperCase()}`];
    per[`dayGuides.${l}.json`] = stable({
      dischargeSelfCheck: c.DISCHARGE_SELF_CHECK, painSelfCheck: c.PAIN_SELF_CHECK, bleedSelfCheck: c.BLEED_SELF_CHECK,
      bbtGuide: c.BBT_GUIDE, feverTssGuide: c.FEVER_TSS_GUIDE, painReliefGuide: c.PAIN_RELIEF_GUIDE,
      emergencyContraceptionGuide: c.EMERGENCY_CONTRACEPTION_GUIDE, birthControlComparisonGuide: c.BIRTH_CONTROL_COMPARISON_GUIDE,
    });
    // The picker list (screeningMeta.js): its groups and each tool's card — title, line, code badge,
    // minutes, timeframe — by the same toolCard rule the PWA renders with. Which tools are READY stays
    // each app's own (ScreeningModel.readyTools, golden-tested).
    per[`screeningList.${l}.json`] = stable({
      groups: SCREEN_GROUP_TOOLS,
      cards: Object.fromEntries(Object.keys(scr.SCREENING_TOOLS).map(id => [id, toolCard(id, l, scr)])),
    });
    per[`screening.${l}.json`] = stable({
      tools: scr.SCREENING_TOOLS, cards: scr.SCREENING_CARDS, selfHarmNote: scr.SELF_HARM_NOTE,
      likert4Result: scr.LIKERT4_RESULT, yesNoResult: scr.YESNO_RESULT, yesNoScale: scr.YESNO_SCALE,
      perToolResult: scr.PER_TOOL_RESULT, withheld: isScreeningWithheld(l),
    });
  }
  // Only the languages the native apps ship: Armenian (2026-12-24) is on the web only.
  per['wiki.groups.json'] = stable(WIKI_GROUPS.map(({ ids, title }) => ({ ids, title: Object.fromEntries(Object.entries(title).filter(([language]) => LOCALES.includes(language))) })));
  // Which articles a girl in her first years of periods sees (src/wiki/wikiAudience.js, an
  // allowlist): one list for all three apps.
  const audience = await import('../src/wiki/wikiAudience.js');
  per['wiki.audience.json'] = stable({ adolescentLifeStages: audience.ADOLESCENT_LIFE_STAGES, teenVisible: audience.TEEN_VISIBLE_ARTICLES });
  // Which translations carry the «آزمایشی» badge on wiki articles and clinical guides, and which
  // articles have been reviewed out of it (src/translationReview.js): one list for all three apps.
  const review = await import('../src/translationReview.js');
  per['translationReview.json'] = stable({ locales: review.UNREVIEWED_TRANSLATION_LOCALES, reviewedArticles: review.UR_PS_REVIEWED_ARTICLES });
  // The danger-sign check (src/dangerCheck.js): each path's signs in the order shown, each with its
  // level (read back through dangerOutcome, so the table cannot drift from the rule) and the values
  // its sentence names; and the Calendar warning cards' own lists, which the cards read from the same
  // module. The apps port only the rule "the highest level ticked wins".
  const danger = await import('../src/dangerCheck.js');
  per['dangerCheck.json'] = stable({
    emergencyNumber: danger.EMERGENCY_NUMBER, emergencyNumberLocales: danger.EMERGENCY_NUMBER_LOCALES, levels: danger.DANGER_LEVELS,
    cards: { pregnancy: danger.PREGNANCY_WARNING_KEYS, afterBirth: danger.POSTPARTUM_WARNING_KEYS, pregnancyEnded: danger.PREGNANCY_END_RED_FLAG_KEYS },
    paths: danger.DANGER_CHECK_PATHS.map(id => ({ id, signs: danger.dangerSigns(id).map(key => ({
      key, level: danger.dangerOutcome(id, [key]).level, values: danger.DANGER_SIGN_VALUES[key] || null })) })),
  });
  // The suggested doctors (defaultDoctors.js DEFAULT_FA_DOCTORS), Persian only: seeded once into her
  // doctor list, marked «پیشنهادی» by their id prefix. Someone else's recommendation, never a vetting.
  const { DEFAULT_FA_DOCTORS } = await import('../src/defaultDoctors.js');
  per['defaultDoctors.json'] = stable(DEFAULT_FA_DOCTORS);
  for (const dir of TARGET_DIRS) for (const [name, text] of Object.entries(per)) files[`${dir}/${name}`] = text;
  files[WIKI_SEARCH_GOLDEN] = await buildSearchGolden(wikiByLocale);
  return files;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const { writeFileSync, mkdirSync } = await import('node:fs');
  for (const [rel, text] of Object.entries(await buildFiles())) {
    const url = new URL(rel, new URL('..', import.meta.url));
    mkdirSync(new URL('.', url), { recursive: true });
    writeFileSync(url, text);
  }
  console.log('wrote native wiki + screening content');
}
