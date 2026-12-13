// Which wiki articles a girl in her first years of periods sees (2026-11-01, product decision).
//
// WHY. Until this file, nothing gated the encyclopedia by age, although the question-mapping plan
// said "under 18, the sexual articles stay hidden as they are today" — they never were. A user who
// picks the «اولین پریودم» life stage and ticks «literacy» even got the wiki tab added for her
// (profileControls.js promoteWikiTab, removed with the tab 2026-11-03), with every article in it. Asked on 2026-11-01, the maintainers chose
// to hide the adult articles for her.
//
// HOW IT FAILS CLOSED. The gate is an ALLOWLIST: for an adolescent, only articles named in
// TEEN_VISIBLE_ARTICLES show. A new article is hidden from her until someone classifies it, and
// test/wiki-audience.test.js fails until it is in exactly one of the two lists — the same "classify
// every new field" rule as DECOY_FIELD_REVIEW.
//
// WHAT "ADULT" MEANS HERE. Sexual activity and sexual response: how sex works, sex practices,
// pleasure, sexual pain, partner dynamics. Body, cycle, puberty, hygiene, pregnancy, contraception
// and STI-safety articles stay visible: those are protective health information, and hiding the
// contraception or pregnancy-test answer from a teenager who needs it is its own harm. Moving an
// article between the lists is a content decision for the maintainers, not a code fix.
//
// WHO COUNTS AS AN ADOLESCENT. Only the profile's own life stage, 'menarche' — not an age, which
// Dashtan never asks for. Under decoy the DECOY_PROFILE's life stage applies, like everywhere else.
export const ADOLESCENT_LIFE_STAGES = ['menarche'];

export const TEEN_VISIBLE_ARTICLES = [
  'cycle-fundamentals', 'bleeding-volume', 'vaginal-microbiome', 'pms-pmdd-science', 'cycle-exercise',
  'pcos', 'endometriosis', 'myths', 'irregular-periods-spotting', 'menstrual-hygiene-materials',
  'puberty-menarche', 'parents-puberty-guide', 'first-gynecologist-visit',
  'underwear-buying-guide', 'underwear-hot-climate', 'fabric-identification',
  'contraception', 'contraception-side-effects', 'contraception-mechanism', 'missed-pill', 'safety',
  'pregnancy-tests', 'conception', 'pregnancy-ended', 'pregnancy-bleeding-postpartum-cycle',
  'postpartum-recovery', 'menopause', 'partner-period-care',
];

export const ADULT_ONLY_ARTICLES = [
  'anatomy', 'first-time', 'orgasm', 'masturbation', 'pelvic-pain', 'libido', 'orgasm-neuroscience',
  'anal-safety', 'female-ejaculation', 'toy-safety', 'cycle-sex-comfort', 'clitoris-penis-homology',
  'healthy-sexual-dynamics', 'boundaries-neuroscience', 'touch-feedback', 'aftercare-science',
  'desire-discrepancy', 'inhibition-triggers', 'freeze-grounding',
];

export function isAdolescent(lifeStage) {
  return ADOLESCENT_LIFE_STAGES.includes(lifeStage);
}

/** The articles this reader sees. Everyone but an adolescent sees all of them. */
export function articlesForReader(articles, lifeStage) {
  if (!Array.isArray(articles)) return [];
  if (!isAdolescent(lifeStage)) return articles;
  const allowed = new Set(TEEN_VISIBLE_ARTICLES);
  return articles.filter(a => allowed.has(a.id));
}
