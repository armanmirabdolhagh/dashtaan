// Which translations carry the «آزمایشی» badge on reference content (2026-12-21, follow-up to
// sections K and L of the 2026-12-10 clinical pre-review; a deliberate product decision).
//
// The Urdu and Pashto wiki articles and clinical guides were translated without a native-speaker or
// clinician review. Until they have one, each opened article and each CONTENT-built reference guide
// (BBT, irregular cycle, pain relief, emergency contraception, birth-control comparison) shows the
// existing ExperimentalBadge (ExperimentalBadge.jsx) at its top. No new copy: the badge's keys
// already exist in every locale. Since 2026-12-23 each questionnaire carries it too, on its FIRST question.
//
// NEVER on: a questionnaire's result (it holds "see a doctor" and the self-harm note), the danger-sign check (its signs or outcomes), the pregnancy / postpartum / pregnancy-end
// warning cards, the fever/TSS guide (red flags plus "seek care"; removed 2026-12-21), the three
// tiered self-checks, or any feed alert. Those are what she must act on, and "experimental" above them
// invites her to discount them; they are not routed through this module at all.
//
// UR_PS_REVIEWED_ARTICLES is an ALLOWLIST: an article id listed here drops the badge once BOTH a
// native speaker and a clinician have reviewed that article in Urdu and Pashto. Empty means nothing is
// reviewed. Record each addition in the clinical-copy review list.
//
// Armenian joined 2026-12-23 with its guides, and its wiki on 2026-12-24.
//
// Pure and React-free; scripts/native-content.mjs copies both lists into the native apps
// (content/translationReview.json), so all three platforms read one source.
import { getLocale, baseLanguage } from './locale-core.js';

export const UNREVIEWED_TRANSLATION_LOCALES = ['ur', 'ps', 'hy'];
export const UR_PS_REVIEWED_ARTICLES = [];

/** Whether reference content shown in `locale` carries the «آزمایشی» badge. With an `articleId`,
 *  an article on the reviewed allowlist does not. */
export function showsTranslationBadge(articleId = null, locale = getLocale()) {
  if (!UNREVIEWED_TRANSLATION_LOCALES.includes(baseLanguage(locale))) return false;
  return !(articleId != null && UR_PS_REVIEWED_ARTICLES.includes(articleId));
}
