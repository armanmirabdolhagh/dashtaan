// Screening — «غربالگری», the website's self-check tools rendered natively (rebuilt 2026-08-30).
//
// CORRECTION. The first version of this tab was wrong: it was a hub over the app's OWN sections
// (PBAC, DRSP, MRS, the self-checks). the maintainers: use the website's screening, not the app's sections.
// The website has 16 validated instruments — PHQ-9, GAD-7, FINDRISC, PSST, ISI, 3IQ, IOF, 4Ds,
// HMB, MRS and the yes/no risk checklists — and those are what belongs here.
//
// CONTENT FROM THE WEBSITE, ARCHITECTURE FROM THE APP, exactly as the Wiki tab does. The tool
// definitions are extracted verbatim by scripts/extract-screening.cjs (16 tools, 144 questions,
// per locale) and rendered with the app's own components; nothing here is raw HTML.
//
// ---- NOTHING IS SAVED UNLESS SHE TAPS SAVE (2026-12-16; stateless before that) ---------------
// Until 2026-12-16 nothing this tab produced was written anywhere, and the banner said so. A user
// took the anxiety test, came back days later to compare, and found it gone — she had never read
// the banner. The maintainers' decision: a result MAY be saved, only when she taps «ذخیره», never
// automatically. What is saved is `{toolId, date, totalScore, band}` — NEVER her answers, and above
// all never PHQ-9 item 9 — built by screening/screeningResults.js, whose header says why each field
// is what it is. The answers themselves are still stateless exactly as before: they live in this
// component's state and are gone when the quiz closes.
//
// The archive is App.jsx's `screeningResults` (five-place saveAll, wipeAll, both backups,
// replace-only on import). This component receives the DISPLAY copy (`results`, [] under decoy)
// and two actions that are null under decoy — so under decoy there is no saved line, no history,
// no count and no save button, and the actions refuse in App.jsx as well (decoyRef).
//
// ---- WHY TOOLS ARRIVE A FEW AT A TIME --------------------------------------------------------
// The 16 tools share their question DATA but not their interpretation: the website has fifteen
// separate result builders, each with its own clinical copy and thresholds. Porting those is
// clinical work, not rendering work — a wrong verdict here is a wrong screening result for a real
// person — so they come over a few at a time, each verified against the source rather than
// machine-translated in a batch. A tool the app cannot score correctly is NOT listed, because a
// picker entry that opens onto nothing is worse than an absent one.
//
// Shipped so far: phq9, gad7 (likert, scored from data on the tool); iof, breast, cvd (yes/no,
// whose result shape is expressible as data); thyroid, uterine, perinatal, endo, hmb (explicit
// per-tool functions, because their logic genuinely differs); isi (a scored tool sharing that
// same branched layout); findrisc (weighted, and the first to ship in BOTH locales — its band
// copy was already complete in each); threeiq (a TYPE classifier, not a severity ladder); psst
// (a conjunction across three item groups); cervical (a priority override chain).
//
// All 15 scoreable instruments are now ported in Persian. mrs is the sixteenth and is deliberately
// NOT here: the app already has its own MRS (MrsSettings.jsx, engine.js's MRS_ITEMS, the persisted
// mrsAssessments archive), so a second stateless copy would be two instruments sharing one name. mrs is deliberately NOT ported: the app already has its own
// MRS (MrsSettings.jsx, engine.js's MRS_ITEMS, the persisted mrsAssessments archive), and a second
// stateless copy with different wording would be two instruments wearing one name.
import React, { useEffect, useRef, useState } from 'react';
import { t } from '../i18n.js';
import { toLocaleDigits, fmtDate } from '../format.js';
import { getLocale, baseLanguage } from '../locale-core.js';
import { IcoChevronLeft, IcoClock, IcoDrop, IcoHeart, IcoInfo, IcoMoon, IcoTrash } from '../icons.jsx';
// Pure, no-React helpers — see the file's own header for why they live apart from this component
// (importable directly by a plain node:test file, and by scripts, with no esbuild/jsdom needed).
import { SCREEN_GROUP_TOOLS, isScreeningWithheld, toolCard } from '../screening/screeningMeta.js';
import { ExperimentalBadge } from '../ExperimentalBadge.jsx';
import { showsTranslationBadge } from '../translationReview.js';
import { SCREENING_RESULT_TOOL_IDS, SCREENING_BAND_KEYS, resultsForTool } from '../screening/screeningResults.js';

// Tools whose scoring comes entirely from data ON the tool (max/cutoff/bands) — the likert family.
const LIKERT_READY = ['phq9', 'gad7'];

// Weighted tools score by POINTS carried on each option rather than by the option's position, and
// band straight off cfg.bands — no cutoff, no separate copy. Listed explicitly rather than derived
// from `type === 'weighted'` so a future weighted instrument cannot list itself before anyone has
// read its result builder.
const WEIGHTED_READY = ['findrisc'];

// READINESS IS PER LOCALE (2026-09-01, product decision). Some result copy exists only in Persian:
// the website's Arabic builders diverge structurally from the Persian ones — buildPerinatalResult
// has five paragraphs in Arabic and seven in Persian — so a shared mapping would put an anxiety
// sentence under a depression heading for an Arabic reader. Rather than block Persian on that, a
// tool is listed when the LOADED locale actually has copy for it. An Arabic reader simply sees
// fewer tools, the same "visibly incomplete beats confidently wrong" call the wiki makes for its
// untranslated articles.
//
// Derived from the bundle rather than hard-coded, so a tool cannot be listed without its copy.
function readyToolsFor(mod) {
  const ids = [];
  for (const id of Object.keys(mod.SCREENING_TOOLS || {})) {
    const hasPerTool = !!(mod.PER_TOOL_RESULT && mod.PER_TOOL_RESULT[id]);
    const hasYesNo = !!(mod.YESNO_RESULT && mod.YESNO_RESULT[id]);
    if (hasPerTool || hasYesNo || LIKERT_READY.includes(id) || WEIGHTED_READY.includes(id)) ids.push(id);
  }
  return ids;
}

// Kept for the tests, which assert the app never lists a tool it cannot score. It is the union of
// what any locale can render, not a per-user list.
// The list itself lives in screeningResults.js (2026-12-16) so the saved-results sanitizer and this
// tab can never disagree about which tools exist.
const TOOLS_READY = [...SCREENING_RESULT_TOOL_IDS];

// Picker categories (2026-09-01, UI redesign — a deliberate product decision). The flat 15-row list read as one
// undifferentiated wall of text (real screenshot); grouping it under three headings gives it scan
// structure without touching any scoring logic. This is an APP-side navigation decision, not
// something carried from the website's own content, so it lives app-side (screeningMeta.js
// SCREEN_GROUP_TOOLS, shared with the native apps) rather than in the extracted screening.*.js data — same reasoning DAY_TAB_META groups DayEditor's tabs independently of the
// engine fields those tabs render.
//
// `id` and `tools` must never be read as clinical claims: this is a picker sort, not a diagnosis
// taxonomy — threeiq (urinary incontinence) sits under "reproductive" because it's a pelvic-floor
// screen, not because incontinence and, say, cervical cancer share a mechanism.
//
// ORDER MATTERS for one existing test only: ui-smoke's end-to-end vector clicks the FIRST rendered
// row and expects a zero-scoring likert result, which only phq9/gad7 give — so `mind` stays first
// and phq9 stays first within it. test/screening-groups.test.js pins that every TOOLS_READY id
// appears in exactly one group (so a future 16th ready tool can't silently go unlisted here).
const GROUP_ICONS = { mind: IcoMoon, reproductive: IcoDrop, general: IcoHeart };
const SCREEN_GROUPS = SCREEN_GROUP_TOOLS.map(g => ({ ...g, icon: GROUP_ICONS[g.id] }));

// Which yes/no tools have a result shape expressible as DATA. The other five do not: thyroid
// filters by question group, perinatal and endo branch on specific items, uterine has its own
// structure and hmb is combinatorial with next-step lists. Encoding that as a mini-DSL is how a
// screening tool starts giving a subtly wrong verdict, so they are ported individually or not at
// all — and until then they are not listed. See scripts/extract-screening.cjs.

// Yes/no tools have NO `bands` at all, so this must not reach into cfg.bands.length — that threw
// and blanked the whole app the moment a yes/no tool was opened. Caught by the end-to-end vector,
// not by review: every band-related field is optional across this tool set.
function bandFor(cfg, total) {
  const bands = cfg.bands || [];
  return bands.find(b => total <= b.max) || bands[bands.length - 1] || null;
}

// Mirrors the website's questionOptions(): a question may carry its own scale, otherwise a yes/no
// tool uses the shared YESNO scale and everything else uses the tool's own. Yes/no tools have NO
// cfg.options at all, so reading only that renders a question with no answers — caught before it
// shipped, by checking the extracted data rather than assuming.
function optionsFor(cfg, q) {
  if (q && typeof q === 'object' && q.options) return q.options;
  return cfg.type === 'yesno' ? (cfg.__yesnoScale || []) : (cfg.options || []);
}

function questionText(q) {
  return typeof q === 'string' ? q : (q.text || q.q || '');
}

// Progress row + bar — the two things the website's own quiz screen has that the first app pass
// left out (the design reference screenshot). Rendered OUTSIDE <legend> (a step-back control and a
// progress bar aren't part of the question's own heading) rather than nested where .qz-q-num used
// to sit, so the fieldset's accessible structure stays exactly what it was — only the chrome
// around it grew. The reference also showed a numbered badge + checkbox per option; tried once
// (2026-09-01) and reverted the same day — a deliberate product decision, and the right one: it split every option
// into a text end (right, where RTL reading starts) and a control end (far left), so scanning a
// list of options meant reading across a gap whose width changed with every label's length, worse
// the shorter the label. Options go back to the app's own established selection idiom instead —
// the whole card is the control, same as .symp-chip/.flow-btn/.drsp-seg-btn elsewhere — so there
// is nothing to align against RTL reading order in the first place.
function Question({ cfg, index, value, onPick, selfHarmOpen, onContinue, onPrev }) {
  const opts = optionsFor(cfg, cfg.questions[index]);
  const total = cfg.questions.length;
  return (
    <>
      <div className="qz-progress">
        <div className="qz-progress-row">
          <span className="qz-q-num">{t('screening.quiz.progress', { n: index + 1, total })}</span>
          {index > 0 && (
            <button type="button" className="qz-prev-btn" onClick={onPrev}>{t('screening.quiz.previous')}</button>
          )}
        </div>
        <div className="qz-progress-track" aria-hidden="true">
          <div className="qz-progress-fill" style={{ width: `${Math.round((index / total) * 100)}%` }} />
        </div>
      </div>
      {/* Sticky timeframe anchor (2026-09-02, SCREENING_UI_AND_COPY_SPEC.md §4) — only 8 of the 15
          ready tools have one; see TIMEFRAME's own comment in screeningMeta.js for which and why.
          Rendered ABOVE the question, same position every step, so the recall window stays in
          view across all N questions rather than being stated once on the intro screen and
          forgotten by question 4 — the actual problem this box exists to solve. */}
      {cfg.__timeframe && (
        <div className="qz-timeframe-box">
          <span className="qz-timeframe-label">{t('screening.quiz.timeframeLabel')}</span>{' '}
          {cfg.__timeframe}
        </div>
      )}
      <fieldset className="qz-step">
        <legend className="qz-q">{questionText(cfg.questions[index])}</legend>
        <div className="qz-options">
          {opts.map((opt, oi) => {
            const label = typeof opt === 'string' ? opt : opt.label;
            const selected = value === oi;
            return (
            <button key={oi} type="button"
              className={'qz-option' + (selected ? ' selected' : '')}
              aria-pressed={selected}
              onClick={() => onPick(oi)}>{label}</button>);
          })}
        </div>
        {/* Only while nothing is selected yet on this step — once she's picked and the 120ms
            advance is already in flight, restating "tap to advance" reads as nagging, not help. */}
        {value == null && <p className="qz-tap-hint">{t('screening.quiz.tapHint')}</p>}
        {/* The website pauses auto-advance here and shows a support note. Reproduced deliberately:
            skipping straight past a positive answer to the self-harm item — because every other
            question auto-advances — would step over the single most important thing this instrument
            can surface. She continues manually, after the note has had time to be read. */}
        {selfHarmOpen && (
          <div className="qz-support-note" role="note">
            <p style={{ margin: 0, lineHeight: 1.9 }}>{cfg.__selfHarmNote}</p>
            <button type="button" className="btn btn-sm" style={{ width: 'auto', marginTop: 10 }}
              onClick={onContinue}>{t('screening.quiz.continue')}</button>
          </div>
        )}
      </fieldset>
    </>
  );
}

// Yes/no instruments: the website's own `isYes` is index 0 of a two-option scale.
function flaggedOf(cfg, values) {
  // isYes() on the website is `optionIndex === 0` — every yes/no question puts «بله» first.
  return cfg.questions.filter((q, i) => values[i] === 0).map(questionText);
}

function FlaggedList({ items }) {
  if (!items.length) return null;
  return <ul className="qz-flagged-list">{items.map((x, i) => <li key={i}>{x}</li>)}</ul>;
}

// countBands' band — by how many she flagged, with one exception (2026-12-22): diabetes and high blood
// pressure are major risk factors on their own (ESC 2021), so either one alone never reads as low risk.
// It takes the middle band with `majorMsg`, a sentence written for one factor. Which questions are major
// is marked in the DATA (group 'major'), never by position.
function countBandFor(rule, flaggedCount, hasMajor) {
  const { bands, majorMsg } = rule;
  const at = bands.findIndex(b => flaggedCount <= b.max);
  const band = bands[at] || bands[bands.length - 1];
  if (at !== 0 || !hasMajor) return band;
  return { ...bands[1], msg: majorMsg || bands[1].msg };
}

// Result for the two data-expressible yes/no shapes. Every sentence here is the website's, carried
// in YESNO_RESULT — none of it is written in the app.
function YesNoResult({ cfg, values }) {
  const rule = cfg.__yesno;
  const flagged = flaggedOf(cfg, values);
  const n = flagged.length;

  if (rule.shape === 'countBands') {
    const band = countBandFor(rule, n, flaggedInGroup(cfg, values, 'major').length > 0);
    return (
      <>
        <div className={'qz-band qz-band-' + band.cls}>
          {t('screening.result.riskFactorCount', { n, total: cfg.questions.length })}
        </div>
        <FlaggedList items={flagged} />
        <p className="note" style={{ lineHeight: 1.9 }}>{band.msg}</p>
        {rule.extra && <p className="note" style={{ lineHeight: 1.9 }}>{rule.extra}</p>}
      </>
    );
  }

  // anyYes — any positive answer is one flat signal, not a graded score.
  if (!n) {
    return (
      <>
        <div className="qz-band qz-band-low">
          {rule.emptyBandLabel || t('screening.result.yesCount', { n: 0 })}
        </div>
        <p className="note" style={{ lineHeight: 1.9 }}>{rule.emptyMsg}</p>
      </>
    );
  }
  // IOF: every woman over 40 answers yes to the age question, so age alone never suggests a scan. Any other
  // yes, beside it or instead of it, still does.
  const ageOnly = n === 1 && flaggedInGroup(cfg, values, 'age').length === 1;
  const flaggedMsg = (ageOnly && rule.ageOnlyMsg) || rule.flaggedMsg;
  return (
    <>
      {rule.overrideNote
        // breast: any single sign warrants a visit regardless of how many — the website shows this
        // INSTEAD of a count, deliberately, so a low count cannot read as reassurance.
        ? <div className="qz-support-note" role="note">{rule.overrideNote}</div>
        : <div className="qz-band qz-band-mild">{t('screening.result.yesCount', { n })}</div>}
      <FlaggedList items={flagged} />
      {flaggedMsg && <p className="note" style={{ lineHeight: 1.9 }}>{flaggedMsg}</p>}
    </>
  );
}

// Flagged items restricted to one question GROUP — the website's listFlagged(cfg, values, group).
function flaggedInGroup(cfg, values, group) {
  return cfg.questions
    .filter((q, i) => values[i] === 0 && q && typeof q === 'object' && q.group === group)
    .map(questionText);
}

// thyroid — an unscored PATTERN check, not a validated score: it counts hypo- and hyper- symptoms
// separately and lists whichever group dominates at >=4. Ported as an explicit function because
// that logic is genuinely per-tool; only the copy comes from the extract. Since 2026-12-22 the copy no longer
// says which thyroid problem the list "looks like": symptom counts cannot show that, a TSH test can.
function ThyroidResult({ cfg, values }) {
  const r = cfg.__perTool;
  const hypo = flaggedInGroup(cfg, values, 'hypo');
  const hyper = flaggedInGroup(cfg, values, 'hyper');
  // The website's own threshold and tone: 'mild' rather than 'moderate' even when a pattern shows,
  // because this is a prompt to get a TSH test, not a finding.
  const band = (hypo.length >= 4 || hyper.length >= 4) ? 'mild' : 'low';
  const hypoWins = hypo.length >= 4 && hypo.length >= hyper.length;
  const hyperWins = !hypoWins && hyper.length >= 4;
  return (
    <>
      <div className={'qz-band qz-band-' + band}>
        {toLocaleDigits(hypo.length)} {r.hypoLabel} {toLocaleDigits(hyper.length)} {r.hyperLabel}
      </div>
      {hypoWins && <><FlaggedList items={hypo} /><p className="note" style={{ lineHeight: 1.9 }}>{r.hypoMsg}</p></>}
      {hyperWins && <><FlaggedList items={hyper} /><p className="note" style={{ lineHeight: 1.9 }}>{r.hyperMsg}</p></>}
      {!hypoWins && !hyperWins && <p className="note" style={{ lineHeight: 1.9 }}>{r.noneMsg}</p>}
    </>
  );
}

// uterine — two OVERRIDE groups plus a risk-factor list.
//
// The two overrides are deliberately different in tone and that difference must survive: any
// postmenopausal bleeding is a same-priority flag no matter what else was answered and is never
// softened by a low risk count, whereas intermenstrual spotting in a still-cycling woman is usually
// benign (this app's own engine recognises ovulation spotting) and gets a calmer note. Collapsing
// them into one message would either alarm the second user or under-warn the first.
function UterineResult({ cfg, values }) {
  const r = cfg.__perTool;
  const meno = flaggedInGroup(cfg, values, 'override_menopause').length > 0;
  const inter = flaggedInGroup(cfg, values, 'override_intermenstrual').length > 0;
  const risk = cfg.questions
    .filter((q, i) => values[i] === 0 && q && typeof q === 'object'
      && q.group !== 'override_menopause' && q.group !== 'override_intermenstrual')
    .map(questionText);
  return (
    <>
      {meno
        ? <div className="qz-support-note" role="note">{r.menoOverride}</div>
        : inter && <div className="qz-support-note" role="note">{r.intermenstrualNote}</div>}
      {risk.length > 0 && (
        <>
          <div className="qz-band qz-band-mild">{toLocaleDigits(risk.length)} {r.riskLabel}</div>
          <FlaggedList items={risk} />
          <p className="note" style={{ lineHeight: 1.9 }}>{r.riskMsg}</p>
        </>
      )}
      {!risk.length && !meno && !inter && (
        <>
          <div className="qz-band qz-band-low">{r.emptyLabel}</div>
          <p className="note" style={{ lineHeight: 1.9 }}>{r.emptyMsg}</p>
        </>
      )}
    </>
  );
}

// perinatal — TWO screens in one result, deliberately: a Whooley depression screen (items 0-1,
// yes/no) and a GAD-2 anxiety score (items 3-4, a 0-3 scale each, summed out of 6). Item 2 asks
// whether she wants help and only ADDS a clause; it never changes the verdict.
//
// The two are reported separately because they can disagree — postpartum anxiety is roughly as
// common as postpartum depression and routinely gets less attention, which is the website's own
// stated reason for showing both. Merging them into one score would hide exactly that case.
const GAD2_CUTOFF = 3;
function perinatalFlags(values) {
  const depYes = values[0] === 0 || values[1] === 0;      // isYes
  const anxietyScore = (values[3] || 0) + (values[4] || 0);
  return { depYes, anxietyScore, anxietyFlag: anxietyScore >= GAD2_CUTOFF };
}
function PerinatalResult({ cfg, values }) {
  const r = cfg.__perTool;
  const { depYes, anxietyScore, anxietyFlag } = perinatalFlags(values);
  const helpWanted = values[2] === 0;
  return (
    <>
      <div className={'qz-band qz-band-' + (depYes ? 'moderate' : 'low')}>
        {r.depLabel} {depYes ? r.depPositive : r.depNegative}
      </div>
      <p className="note" style={{ lineHeight: 1.9 }}>
        {depYes
          ? [r.depYesMsg, helpWanted ? r.helpWantedClause : '', r.phq9Suggestion].filter(Boolean).join(' ')
          : r.depNoMsg}
      </p>
      <div className={'qz-band qz-band-' + (anxietyFlag ? 'moderate' : 'low')} style={{ marginTop: 'var(--md)' }}>
        {r.anxLabel} {toLocaleDigits(anxietyScore)} {r.anxOfSix}
      </div>
      <p className="note" style={{ lineHeight: 1.9 }}>{anxietyFlag ? r.anxHighMsg : r.anxLowMsg}</p>
      {!depYes && !anxietyFlag && <p className="note" style={{ lineHeight: 1.9 }}>{r.bothClearMsg}</p>}
    </>
  );
}

// endo, hmb and isi share ONE result LAYOUT — band title, lead, optionally the answers she
// flagged, then a next-steps roadmap — but their branch RULES are different clinical judgements
// and stay separate functions below. Sharing the markup while keeping the rules apart is the
// point: a shared classifier would be a mini-DSL, which is how a screening tool starts giving a
// subtly wrong band.
//
// TWO THINGS VARY, and both are read from the extracted data rather than special-cased by id:
//
//   * THE FLAGGED LIST IS OPTIONAL, and this is a correctness guard, not cosmetics. flaggedOf()
//     means "index 0 was chosen", which on a yes/no tool is «بله». On isi the questions are
//     GRADED and index 0 is «اصلاً» — the best possible answer — so running it there would list
//     every symptom she does NOT have under a heading saying these are her reported symptoms.
//     The website marks the difference structurally (isi's builder renders no flagged list at
//     all), so the extractor carries an empty flaggedHeading and that is what gates it here.
//   * THE BAND LINE carries a score for scored tools and only a title for yes/no ones, matching
//     each builder on the website.
//
// THE BRANCH IS SELECTED BY POSITION, NOT BY BAND CLASS, and that is a correctness requirement
// rather than a style choice. A class is a COLOUR and branches may legitimately share one: 3iq has
// two 'moderate' outcomes — stress incontinence and urge incontinence — whose treatment advice has
// nothing in common. Matching on the class would have handed one woman the other's plan, with a
// correctly-coloured band and a plausible page. Each rule below therefore names its own outcomes.
// endo only: two sentences that must fit what she reported (2026-12-22). The high band's lead opens with severe
// period pain, which three other yeses can reach without; and bloating with no pain at all is not «a pain that
// must not be ignored». A branch without these fields (every other tool) always shows its own lead.
const ENDO_PERIOD_PAIN = 0;
const ENDO_BLOATING = 5;
function branchLead(branch, values) {
  const yes = i => values[i] === 0;
  if (branch.leadNoPeriodPain && !yes(ENDO_PERIOD_PAIN)) return branch.leadNoPeriodPain;
  const onlyBloating = yes(ENDO_BLOATING) && values.filter(v => v === 0).length === 1;
  if (branch.leadBloatingOnly && onlyBloating) return branch.leadBloatingOnly;
  return branch.lead;
}

function BranchedResult({ cfg, values, at, showScore }) {
  const r = cfg.__perTool;
  const flagged = r.flaggedHeading ? flaggedOf(cfg, values) : [];
  const branch = r.branches[at] || r.branches[r.branches.length - 1];
  const total = values.reduce((n, v) => n + (v || 0), 0);
  return (
    <>
      <div className={'qz-band qz-band-' + branch.cls}>
        {showScore
          ? t('screening.result.score', { total, max: cfg.max, band: branch.title })
          : branch.title}
      </div>
      <p className="note" style={{ lineHeight: 1.9 }}>{branchLead(branch, values)}</p>
      {flagged.length > 0 && (
        <div style={{ marginTop: 'var(--sm)' }}>
          <div className="qz-subhead">{r.flaggedHeading}</div>
          <FlaggedList items={flagged} />
        </div>
      )}
      <div style={{ marginTop: 'var(--md)' }}>
        <div className="qz-subhead">{r.stepsHeading}</div>
        <FlaggedList items={branch.steps} />
      </div>
    </>
  );
}

// endo / 4Ds — the band is NOT a simple count: the website's "classic triad" is severe
// dysmenorrhoea (item 0) PLUS at least one of deep dyspareunia, dyschezia or dysuria, and that
// combination reaches the high band even when the total is only two. Reducing it to count >= 3
// would silently demote exactly the pattern the instrument exists to catch.
const ENDO_BRANCH = { high: 0, moderate: 1, low: 2 };
function endoBand(values, flaggedCount) {
  const yes = i => values[i] === 0;
  const classicTriad = yes(0) && (yes(1) || yes(2) || yes(3));
  if (classicTriad || flaggedCount >= 3) return ENDO_BRANCH.high;
  return flaggedCount >= 1 ? ENDO_BRANCH.moderate : ENDO_BRANCH.low;
}

// hmb — heavy flow is items 1-3 (any), prolonged duration item 4, life impact item 5, anaemia
// symptoms item 6. The HIGH band needs heavy flow AND anaemia symptoms together, which is the
// combination meaning blood loss has already cost her iron stores. Heavy flow alone reaches moderate.
//
// ITEM 6 ALONE HAS ITS OWN RESULT (2026-12-26, the maintainers). It used to read as low, which told a woman with
// severe fatigue or breathlessness that nothing pointed to low iron. Not moderate either: its title says
// her bleeding may be heavy, and she reported none. FIGO 2023: ferritin testing is for every woman of
// reproductive age, and low iron has causes other than heavy periods. LAST in the list on purpose: saved
// results store a key by position, so an insertion would rename every "low" already on her phone.
//
// ITEM 5 WAS UNSCORED UNTIL 2026-09-01, on the website and therefore here. Researched and fixed in
// both, together, so the two can never give one woman different answers:
//
//   * NICE NG88 DEFINES heavy menstrual bleeding as blood loss "which interferes with a woman's
//     physical, social, emotional and/or material quality of life", and says the objective >80 mL
//     threshold now belongs to physiological research because volume tracks neither a woman's
//     perception of it nor its impact on her life. ACOG asks "do you miss school because of your
//     period?" among its own screening questions. Under that definition item 5 is not a
//     supporting detail, it is close to the criterion — so it reaches moderate alone, as duration
//     already did.
//   * The change touches exactly ONE response pattern: item 5 yes, everything else no. Any other
//     yes beside it already reached moderate via count >= 2. That pattern landed in the LOW band,
//     which says «حجم خونریزی در محدودهٔ طبیعی» and that her pattern shows no sign of abnormally
//     heavy bleeding — a false reassurance to precisely the woman the definition is about.
//   * MONOTONIC BY CONSTRUCTION: it only adds a route to moderate. No answer set that reached a
//     band before reaches a lower one now, so nobody who was being warned stops being warned.
//   * NOT routed to high, deliberately. That band's title and next-steps are about iron-deficiency
//     anaemia, so sending a woman with no anaemia symptoms there would make the page assert
//     something untrue about her — and would need the band's reviewed-pending copy rewritten.
//
// Item 2 (double protection, waking at night) STAYS in heavyFlow, and an earlier note of mine
// calling that an inconsistency was wrong. NICE cites it as a quality-of-life example, but it is
// also a genuine volume marker — needing two products means the flow exceeds one product's
// capacity. Moving it out would shrink heavyFlow and make the high band HARDER to reach, i.e.
// lose sensitivity to fix a taxonomy quibble.
//
// What is well supported, unchanged: items 1 and 3 (changing more often than hourly, clots larger
// than ~1 inch) are two of the three clinical features that best predict measured loss > 80 mL,
// the third being low ferritin — which item 6 stands in for symptomatically (Warner et al. 2004).
// Item 4 at > 7 days matches ACOG's referral trigger, though FIGO treats prolonged bleeding
// (> 8 days) as a parameter separate from volume.
//
// `count >= 2` is now effectively unreachable — every item except 6 has its own path, so any pair
// containing one of them already fired. Left in place: it mirrors the website line for line, and
// removing live-looking logic to tidy up is how a rule quietly changes.
const HMB_BRANCH = { high: 0, moderate: 1, low: 2, symptomsOnly: 3 };
function hmbBand(cfg, values) {
  const flaggedCount = flaggedOf(cfg, values).length;
  const yes = i => values[i] === 0;
  const heavyFlow = yes(0) || yes(1) || yes(2);
  const longDuration = yes(3);
  const lifeImpact = yes(4);
  const anaemia = yes(5);
  if (heavyFlow && anaemia) return HMB_BRANCH.high;
  if (heavyFlow || longDuration || lifeImpact || flaggedCount >= 2) return HMB_BRANCH.moderate;
  return anaemia ? HMB_BRANCH.symptomsOnly : HMB_BRANCH.low;
}

// isi — a plain banded sum, but the bands are the instrument's own published cutoffs (0-7, 8-14,
// 15-21, 22-28) rather than anything the app chose, so they are written out here where they can be
// read against the source instead of being inferred from the extracted band list.
const ISI_BRANCH = { none: 0, subthreshold: 1, moderate: 2, severe: 3 };
function isiBand(total) {
  if (total <= 7) return ISI_BRANCH.none;
  if (total <= 14) return ISI_BRANCH.subthreshold;
  if (total <= 21) return ISI_BRANCH.moderate;
  return ISI_BRANCH.severe;
}

// findrisc — the ONE place in this tab where the score is not the sum of the option indices.
// Every option carries its own `points`, and the two totals are far apart: answering the highest
// option to all eight questions is 13 by index and 26 by points, which is the difference between
// the middle band and the top one. The generic path would render a confident, wrong risk level.
function weightedScore(cfg, values) {
  return cfg.questions.reduce((sum, q, qi) => {
    const opt = q.options[values[qi]];
    return sum + ((opt && opt.points) || 0);
  }, 0);
}

// Both the band label and its paragraph are the website's, straight off cfg.bands — nothing here
// is written in the app. Note the last two bands share cls 'high' with different labels («بالا»
// and «خیلی‌بالا»), so the class is a colour, not an identity.
function WeightedResult({ cfg, values }) {
  const score = weightedScore(cfg, values);
  const band = bandFor(cfg, score);
  return (
    <>
      <div className={'qz-band qz-band-' + (band ? band.cls : 'low')}>
        {t('screening.result.scoreRisk', { total: score, max: cfg.max, band: band ? band.label : '' })}
      </div>
      {band && band.msg && <p className="note" style={{ lineHeight: 1.9 }}>{band.msg}</p>}
    </>
  );
}

// 3IQ — the instrument classifies the TYPE of incontinence, not its severity, so its five outcomes
// are not a ladder and two of them share a band colour. Item 3 ("which happens more often") is the
// discriminator; item 2 ("in what situations") is consulted only when item 3 is answered «هیچ‌کدام
// از موارد بالا», which is the website's own fallback and the published 3IQ logic.
//
// The atypical branch is the one worth not losing: leakage that matches neither pattern — in sleep,
// or continuous — is what the questionnaire cannot type, and it routes to investigation rather than
// to pelvic-floor exercises.
const THREEIQ_BRANCH = { none: 0, stress: 1, urge: 2, mixed: 3, atypical: 4 };
function threeIqBranch(values) {
  if (values[0] !== 0) return THREEIQ_BRANCH.none;         // item 1 «بله» is index 0
  const situations = values[1];
  const morePart = values[2];
  // DELIBERATE DASHTAN DEVIATION (labelled 2026-09-04, research pass 17 of 2026-09-04): the
  // published 3IQ classifies on Q3 alone — an unclassifiable Q3 answer ("none of the above") is
  // itself the "other"/atypical result. This falls back to Q2 (`situations`) to try to still
  // classify her. It is a sensible salvage, not part of the validated algorithm; without this
  // comment it reads as the instrument itself.
  const matches = kind => morePart === kind || (morePart === 3 && situations === kind);
  if (matches(0)) return THREEIQ_BRANCH.stress;
  if (matches(1)) return THREEIQ_BRANCH.urge;
  if (matches(2)) return THREEIQ_BRANCH.mixed;
  return THREEIQ_BRANCH.atypical;
}

// PSST — the only rule here that is a CONJUNCTION across three separate item groups rather than a
// count or a threshold, and it is written out in full because that is what makes it checkable
// against the instrument.
//
// The scale is «اصلاً یا خیلی ناچیز» / «خفیف» / «متوسط» / «شدید», so >= MODERATE is 2-or-3 and
// SEVERE is exactly 3.
//
//   PMDD           ≥1 SEVERE core mood symptom (items 1-4)
//                  AND ≥5 moderate-or-severe symptoms (items 1-14)
//                  AND ≥1 SEVERE functional impairment (items 15-19)
//   Moderate/severe PMS   the same three conditions at moderate-or-severe instead of severe
//   otherwise      mild or none
//
// ALL THREE CONDITIONS MUST HOLD. Loosening any one of them to an OR would promote ordinary
// premenstrual symptoms to a PMDD pattern, which is a psychiatric diagnosis this app must never
// hand out — the tab says «الگوی مطابق با», a pattern consistent with, and the copy stays that way.
const PSST_BRANCH = { pmdd: 0, moderatePms: 1, mild: 2 };
const PSST_CORE_MOOD = [0, 4];      // items 1-4
const PSST_ALL_SYMPTOMS = [0, 14];  // items 1-14
const PSST_FUNCTIONAL = [14, 19];   // items 15-19
const PSST_MODERATE = 2;
const PSST_SEVERE = 3;
function psstBranch(values) {
  const group = ([from, to]) => values.slice(from, to);
  const core = group(PSST_CORE_MOOD);
  const functional = group(PSST_FUNCTIONAL);
  const moderateCount = group(PSST_ALL_SYMPTOMS).filter(v => v >= PSST_MODERATE).length;

  if (core.some(v => v === PSST_SEVERE) && moderateCount >= 5
      && functional.some(v => v === PSST_SEVERE)) return PSST_BRANCH.pmdd;
  if (core.some(v => v >= PSST_MODERATE) && moderateCount >= 5
      && functional.some(v => v >= PSST_MODERATE)) return PSST_BRANCH.moderatePms;
  return PSST_BRANCH.mild;
}

// Two results carry a raised risk of self-harm that their own questions never ask about: a positive after-birth
// screen (Whooley + GAD-2) and a PMDD pattern on PSST. The app cannot detect it there, so it says so (2026-12-23, S8).
function needsSelfHarmReminder(cfg, values) {
  if (cfg.id === 'psst') return psstBranch(values) === PSST_BRANCH.pmdd;
  if (cfg.id !== 'perinatal') return false;
  const { depYes, anxietyFlag } = perinatalFlags(values);
  return depYes || anxietyFlag;
}

// cervical — an ELIGIBILITY chain, and the only tool here whose answer is "should you be tested,
// and when" rather than a severity. Its outcomes are evaluated STRICTLY IN ORDER and each one
// is a hard override on everything below it, exactly as the website's builder documents. Reordering
// them is not a refactor: a pregnant woman over 30 must reach the deferral, not the "you are
// probably due" advice she would meet one line later.
//
// READS ANSWERS BY POSITION. Until 2026-12-23 the Urdu and Pashto files asked different questions in another order,
// and this read «not pregnant» as «my cervix was removed». A new language must ask these six, in this order.
// The age options are read by position too, so a language may set its own country's ages: French uses
// under 25 / 25-29 / 30-65 / over 65 (HAS, INCa; the maintainers 2026-12-24). The names below keep the original ages.
const CERVICAL_STEP = {
  hysterectomyExempt: 0,   // cervix removed for a benign reason — no screening at any age
  neverSexuallyActive: 1,
  pregnant: 2,             // DEFERRED, not exempt — unlike step 0
  under21: 3,
  immunocompromised: 4,    // earlier start and shorter intervals
  over59NeverTested: 5,    // stopping does not apply to her: ask about a test (2026-12-22)
  over59TestedLongAgo: 6,  // may have stopped correctly, so never told she is overdue
  over59: 7,               // may stop after three consecutive negatives
  age21to29: 8,
  dueForTest: 9,
  upToDate: 10,
};
const CERVICAL_AGE = { under21: 0, from21to29: 1, over59: 3 };
const CERVICAL_LAST_TEST = { never: 0, over3YearsAgo: 3 };
function cervicalBranch(values) {
  const yes = i => values[i] === 0;
  const age = values[0];
  const lastTest = values[4];
  if (yes(2)) return CERVICAL_STEP.hysterectomyExempt;
  if (!yes(1)) return CERVICAL_STEP.neverSexuallyActive;
  if (yes(3)) return CERVICAL_STEP.pregnant;
  if (age === CERVICAL_AGE.under21) return CERVICAL_STEP.under21;
  if (yes(5)) return CERVICAL_STEP.immunocompromised;
  const neverTested = lastTest === CERVICAL_LAST_TEST.never;
  const testedLongAgo = lastTest === CERVICAL_LAST_TEST.over3YearsAgo;
  if (age === CERVICAL_AGE.over59) {
    if (neverTested) return CERVICAL_STEP.over59NeverTested;
    return testedLongAgo ? CERVICAL_STEP.over59TestedLongAgo : CERVICAL_STEP.over59;
  }
  if (age === CERVICAL_AGE.from21to29) return CERVICAL_STEP.age21to29;
  if (neverTested || testedLongAgo) return CERVICAL_STEP.dueForTest;
  return CERVICAL_STEP.upToDate;
}

// (2026-09-30: in the PERSIAN tool the two under-30 steps carry the band too, because Iran's national
// guidance starts routine screening at 30 — "no test needed now" is literally what they say there.)
// THE BAND IS CONDITIONAL, and that is content rather than styling. It reads «نیازی به تستِ الان
// نیست», so only the three outcomes that actually mean that carry one; putting it on every step
// would head the "you are probably due for a smear" advice with "no test needed now".
function CervicalResult({ cfg, values }) {
  const r = cfg.__perTool;
  const step = r.chain[cervicalBranch(values)] || r.chain[r.chain.length - 1];
  return (
    <>
      {step.cls && <div className={'qz-band qz-band-' + step.cls}>{r.bandLabel}</div>}
      <p className="note" style={{ lineHeight: 1.9 }}>{step.msg}</p>
    </>
  );
}

// ---- WHAT A SAVED RESULT CARRIES (2026-12-16) ------------------------------------------------
// `summarizeResult` is the ONLY bridge between her answers and storage, and it returns two scalars.
// It reuses the very selectors the result screen renders with (bandFor, weightedScore, isiBand,
// endoBand, hmbBand, threeIqBranch, psstBranch), so the saved band is the band she was shown, not a
// second classification of the same answers.
//
// totalScore is the number the screen itself showed, or null: the likert sum, ISI's sum, FINDRISC's
// POINTS (not the index sum — see weightedScore), and the yes-count on the two yes/no tools that
// print a count (cvd's «n از m», iof's «n مورد»). breast prints no count on purpose, and thyroid,
// uterine, perinatal and cervical print no single score, so they save null rather than a number she
// never saw. band is a key only where the screen shows a band TITLE we can show again.
function summarizeResult(cfg, values) {
  const id = cfg.id;
  const keys = SCREENING_BAND_KEYS[id] || [];
  const key = i => (i >= 0 && keys[i]) || null;
  const total = values.reduce((n, v) => n + (v || 0), 0);
  const bandIndex = score => (cfg.bands || []).indexOf(bandFor(cfg, score));
  if (LIKERT_READY.includes(id)) return { totalScore: total, band: key(bandIndex(total)) };
  if (WEIGHTED_READY.includes(id)) {
    const score = weightedScore(cfg, values);
    return { totalScore: score, band: key(bandIndex(score)) };
  }
  if (id === 'isi') return { totalScore: total, band: key(isiBand(total)) };
  if (id === 'endo') return { totalScore: null, band: key(endoBand(values, flaggedOf(cfg, values).length)) };
  if (id === 'hmb') return { totalScore: null, band: key(hmbBand(cfg, values)) };
  if (id === 'threeiq') return { totalScore: null, band: key(threeIqBranch(values)) };
  if (id === 'psst') return { totalScore: null, band: key(psstBranch(values)) };
  const rule = cfg.__yesno;
  if (rule && (rule.shape === 'countBands' || !rule.overrideNote)) {
    return { totalScore: flaggedOf(cfg, values).length, band: null };
  }
  return { totalScore: null, band: null };
}

// What a saved score is "out of": the instrument's own max, or the question count for a yes-count.
function scoreMax(cfg) {
  return cfg.max != null ? cfg.max : cfg.questions.length;
}

// The band's own title from the LOADED locale's tool data — never a string of the app's own.
function bandTitle(cfg, band) {
  const i = (SCREENING_BAND_KEYS[cfg.id] || []).indexOf(band);
  if (i < 0) return null;
  const branch = cfg.__perTool && cfg.__perTool.branches && cfg.__perTool.branches[i];
  if (branch) return branch.title || null;
  const b = (cfg.bands || [])[i];
  return (b && b.label) || null;
}

// The save control under a result. Nothing happens until she taps; after the tap a quiet line says
// it is kept on this phone, with an undo that removes exactly that record. Absent when onSave is
// null — which is what App.jsx passes under decoy.
function SaveResultControl({ cfg, values, onSave, onUndo }) {
  const [savedId, setSavedId] = useState(null);
  if (!onSave) return null;
  // Nothing to compare next time — no score and no titled band (breast, thyroid, uterine, perinatal,
  // cervical: their screens are composite) — means no button at all (2026-12-16).
  const summary = summarizeResult(cfg, values);
  if (summary.totalScore == null && !bandTitle(cfg, summary.band)) return null;
  if (savedId) {
    return (
      <div className="qz-save qz-save-done" role="status" style={{ display: 'flex', alignItems: 'center', gap: 'var(--sm)', flexWrap: 'wrap', margin: 'var(--md) 0' }}>
        <span className="note" style={{ margin: 0 }}>{t('screening.save.done')}</span>
        <button type="button" className="btn btn-ghost btn-sm qz-save-undo" style={{ width: 'auto' }}
          onClick={() => { if (onUndo) onUndo(savedId); setSavedId(null); }}>
          {t('screening.save.undo')}
        </button>
      </div>
    );
  }
  return (
    <div className="qz-save" style={{ margin: 'var(--md) 0' }}>
      <button type="button" className="btn btn-quiet qz-save-btn"
        onClick={() => { const id = onSave(cfg.id, summary); if (id) setSavedId(id); }}>
        {t('screening.save.button')}
      </button>
      <p className="note" style={{ marginTop: 6, marginBottom: 0, lineHeight: 1.9 }}>{t('screening.save.explain')}</p>
    </div>
  );
}

// One saved result as a line. Score and band are each optional, so four COMPLETE keys rather than a
// sentence glued together from parts.
function savedSummaryText(cfg, r, calSystem, prefix) {
  const date = fmtDate(r.date, calSystem, { withYear: true });
  const title = r.band ? bandTitle(cfg, r.band) : null;
  const hasScore = typeof r.totalScore === 'number';
  if (prefix) {
    if (hasScore && title) return t('screening.saved.last.scoreBand', { date, score: r.totalScore, max: scoreMax(cfg), band: title });
    if (hasScore) return t('screening.saved.last.score', { date, score: r.totalScore, max: scoreMax(cfg) });
    if (title) return t('screening.saved.last.band', { date, band: title });
    return t('screening.saved.last.dateOnly', { date });
  }
  if (hasScore && title) return t('screening.saved.item.scoreBand', { score: r.totalScore, max: scoreMax(cfg), band: title });
  if (hasScore) return t('screening.saved.item.score', { score: r.totalScore, max: scoreMax(cfg) });
  return title || '';
}

// Her saved results for one tool, each deletable. Reached from the tool's card; never rendered when
// the list is empty, and the card link is absent under decoy because `results` is [] there.
function SavedHistory({ cfg, results, calSystem, onDelete, onRestore, onClose }) {
  const list = resultsForTool(results, cfg.id);
  // After a delete: the same quiet line + undo as after a save, until she undoes, deletes another,
  // or leaves the page. No confirm dialog (2026-12-16).
  const [deletedId, setDeletedId] = useState(null);
  return (
    <div className="tab-content">
      <button type="button" className="btn btn-ghost btn-sm qz-back-btn" style={{ marginBottom: 'var(--md)' }}
        onClick={onClose}>{t('screening.quiz.back')}</button>
      <div className="screen-page-head">
        <div className="screen-eyebrow">{t('screening.history.title')}</div>
        <div className="screen-title" role="heading" aria-level="1">{cfg.__card ? cfg.__card.title : cfg.title}</div>
        <p className="note" style={{ marginTop: 6, marginBottom: 0, lineHeight: 1.9 }}>{t('screening.history.note')}</p>
      </div>
      {deletedId && (
        <div className="qz-save qz-save-done screen-saved-deleted" role="status" style={{ display: 'flex', alignItems: 'center', gap: 'var(--sm)', flexWrap: 'wrap', margin: 'var(--md) 0' }}>
          <span className="note" style={{ margin: 0 }}>{t('screening.history.deleted')}</span>
          {onRestore && (
            <button type="button" className="btn btn-ghost btn-sm screen-saved-undo" style={{ width: 'auto' }}
              onClick={() => { onRestore(deletedId); setDeletedId(null); }}>
              {t('screening.save.undo')}
            </button>
          )}
        </div>
      )}
      {list.length === 0
        ? <p className="note">{t('screening.history.empty')}</p>
        : (
          <ul className="bc-history screen-saved-list">
            {list.map(r => {
              const date = fmtDate(r.date, calSystem, { withYear: true });
              const line = savedSummaryText(cfg, r, calSystem, false);
              return (
                <li key={r.id} className="bc-history-item">
                  <div className="bc-history-main">
                    <div className="bc-history-head">
                      <span className="bc-history-date">{date}</span>
                      {line && <span className="bc-history-result">{line}</span>}
                    </div>
                  </div>
                  {onDelete && (
                    <button type="button" className="alert-dismiss" aria-label={t('screening.history.deleteAria', { date })}
                      onClick={() => { if (onDelete(r.id)) setDeletedId(r.id); }}>
                      <IcoTrash size={16} aria-hidden="true" />
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        )}
    </div>
  );
}

// GAD-7 at 8-9 (`nearCutoff` on the tool): just under its cutoff of 10, "lower range" reads as all clear.
// The cutoff itself stays 10, and 8-9 is never called a disorder (Plummer 2016). PHQ-9 has no nearCutoff.
function likertMessage(cfg, total) {
  const { aboveCutoff, nearCutoff, belowCutoff } = cfg.__result;
  if (total >= cfg.cutoff) return aboveCutoff;
  return cfg.nearCutoff != null && total >= cfg.nearCutoff && nearCutoff ? nearCutoff : belowCutoff;
}

function Result({ cfg, values, onRestart, onClose, onOpenBreastCheck, onSave, onUndo }) {
  const total = values.reduce((n, v) => n + (v || 0), 0);
  const band = bandFor(cfg, total);
  const selfHarmPositive = cfg.selfHarmIndex != null && values[cfg.selfHarmIndex] > 0;
  return (
    <div className="qz-result">
      {cfg.id === 'endo'
        ? <BranchedResult cfg={cfg} values={values} at={endoBand(values, flaggedOf(cfg, values).length)} />
        : cfg.id === 'hmb'
        ? <BranchedResult cfg={cfg} values={values} at={hmbBand(cfg, values)} />
        : cfg.id === 'threeiq'
        ? <BranchedResult cfg={cfg} values={values} at={threeIqBranch(values)} />
        : cfg.id === 'psst'
        ? <BranchedResult cfg={cfg} values={values} at={psstBranch(values)} />
        : cfg.id === 'cervical' ? <CervicalResult cfg={cfg} values={values} />
        : WEIGHTED_READY.includes(cfg.id)
        ? <WeightedResult cfg={cfg} values={values} />
        : cfg.id === 'isi'
        ? <BranchedResult cfg={cfg} values={values} at={isiBand(total)} showScore />
        : cfg.id === 'perinatal' ? <PerinatalResult cfg={cfg} values={values} />
        : cfg.id === 'thyroid' ? <ThyroidResult cfg={cfg} values={values} />
        : cfg.id === 'uterine' ? <UterineResult cfg={cfg} values={values} />
        : cfg.__yesno
        ? <YesNoResult cfg={cfg} values={values} />
        : <div className={'qz-band qz-band-' + (band ? band.cls : 'low')}>
            {t('screening.result.score', { total, max: cfg.max, band: band ? band.label : '' })}
          </div>}
      {/* VERBATIM from the website's buildLikert4Result — see extract-screening.cjs. A first pass
          paraphrased this and the maintainers caught it: rewording a screening result is a clinical edit,
          not a style choice, so the copy travels with the data instead of living in the app's
          message bundle. */}
      {LIKERT_READY.includes(cfg.id) && (
        <p className="note" style={{ lineHeight: 1.9 }}>
          {likertMessage(cfg, total)}
        </p>
      )}
      {/* Repeated at the result, not only mid-quiz: a positive self-harm answer is the one thing
          that must not be summarised away by a score she may read as reassuring. */}
      {selfHarmPositive && (
        <div className="qz-support-note" role="note">
          <p style={{ margin: 0, lineHeight: 1.9 }}>{cfg.__selfHarmNote}</p>
        </div>
      )}
      {needsSelfHarmReminder(cfg, values) && (
        <div className="qz-support-note" role="note">
          <p style={{ margin: 0, lineHeight: 1.9 }}>{t('screening.result.selfHarmNotAsked')}</p>
        </div>
      )}
      {/* On every after-birth result, a clear one included: postpartum psychosis is not what the tool screens for. */}
      {cfg.id === 'perinatal' && (
        <p className="note" style={{ lineHeight: 1.9 }}>{t('screening.result.afterBirthConfusion')}</p>
      )}
      {/* App-side, not website copy (2026-09-26): the breast checklist's own result tells her to
          check herself monthly, and the app has the guide and the reminder for exactly that. The
          label is a message key, so the generated tool data stays untouched. */}
      {cfg.id === 'breast' && onOpenBreastCheck && (
        <button type="button" className="btn btn-quiet qz-breast-guide" onClick={onOpenBreastCheck}>
          {t('screening.breast.openGuide')}
        </button>
      )}
      <SaveResultControl cfg={cfg} values={values} onSave={onSave} onUndo={onUndo} />
      <div style={{ display: 'flex', gap: 'var(--sm)', flexWrap: 'wrap' }}>
        <button type="button" className="btn btn-ghost btn-sm" style={{ width: 'auto' }} onClick={onRestart}>
          {t('screening.result.restart')}
        </button>
        <button type="button" className="btn btn-ghost btn-sm" style={{ width: 'auto' }} onClick={onClose}>
          {t('screening.result.backToList')}
        </button>
      </div>
    </div>
  );
}

function Quiz({ cfg, onClose, onOpenBreastCheck, onSave, onUndo }) {
  const [values, setValues] = useState(() => new Array(cfg.questions.length).fill(null));
  const [step, setStep] = useState(0);
  const [selfHarmOpen, setSelfHarmOpen] = useState(false);
  const done = step >= cfg.questions.length;
  // Cleared on unmount so a pending advance can never setState after the quiz has been closed —
  // closing right after tapping the last option on a step is the exact window this guards.
  const advanceTimer = useRef(null);
  useEffect(() => () => { if (advanceTimer.current) clearTimeout(advanceTimer.current); }, []);

  const pick = oi => {
    setValues(v => { const n = [...v]; n[step] = oi; return n; });
    if (cfg.selfHarmIndex === step && oi > 0) { setSelfHarmOpen(true); return; }  // wait for her
    setSelfHarmOpen(false);
    // Gentle pause (SCREENING_UI_AND_COPY_SPEC.md §1.2) so .qz-option's own selected-state
    // transform has a moment to be seen before the view changes to the next question, rather than
    // an instant cut that can read as the tap not having registered.
    advanceTimer.current = setTimeout(() => setStep(s => s + 1), 120);
  };
  // A step back never touches `values` — the previous answer is still there and re-renders
  // pre-selected. It also clears any pending self-harm pause, matching onContinue's own reset:
  // leaving that step by any route should never leave a stale pause behind on the step before it.
  const prev = () => {
    // A rapid tap-then-back within the 120ms advance window must not let the pending advance fire
    // afterward and silently undo the step-back.
    if (advanceTimer.current) { clearTimeout(advanceTimer.current); advanceTimer.current = null; }
    setSelfHarmOpen(false);
    setStep(s => Math.max(0, s - 1));
  };

  return (
    <div className="tab-content">
      {/* qz-back-btn: .btn's display:flex resolves to a BLOCK flex container, so width:auto here
          was stretching this button to fill .tab-content's full width and centering its text —
          every other .btn-ghost.btn-sm in the codebase sits inside an existing flex row (Result's
          own restart/back-to-list pair, a few rows down, does), which is what actually made
          width:auto behave as "shrink to content" there. This is the one spot that doesn't have
          that wrapper, so it gets its own override instead. */}
      <button type="button" className="btn btn-ghost btn-sm qz-back-btn" style={{ marginBottom: 'var(--md)' }}
        onClick={onClose}>{t('screening.quiz.back')}</button>
      {/* Full instrument identification (eyebrow + formal name + lead instructions) only on the
          FIRST question — she has read it once by question 2, and from there the QUESTION itself
          should dominate the screen, not its own chrome. Same reasoning on the result screen: the
          band/lead/next-steps are the content now, not the instrument's opening framing. See the
          CSS comment on .screen-page-head/.qz-compact-head for the .cycle-headline-block/.eyebrow
          misuse this replaced. */}
      {step === 0 && !done ? (
        <>
          <div className="screen-page-head">
            {cfg.eyebrow && <div className="screen-eyebrow">{cfg.eyebrow}</div>}
            <div className="screen-title" role="heading" aria-level="1">{cfg.title}</div>
            <p className="note" style={{ marginTop: 6, marginBottom: 0, lineHeight: 1.9 }}>{cfg.lead}</p>
          </div>
          {/* First question only, never on the result: translationReview.js says why. */}
          {showsTranslationBadge() && <ExperimentalBadge/>}
        </>
      ) : (
        <div className="qz-compact-head" role="heading" aria-level="1">{cfg.title}</div>
      )}
      {done
        ? <Result cfg={cfg} values={values} onClose={onClose} onOpenBreastCheck={onOpenBreastCheck}
            onSave={onSave} onUndo={onUndo}
            onRestart={() => { setValues(new Array(cfg.questions.length).fill(null)); setStep(0); setSelfHarmOpen(false); }} />
        : <Question cfg={cfg} index={step} value={values[step]} onPick={pick}
            selfHarmOpen={selfHarmOpen}
            onContinue={() => { setSelfHarmOpen(false); setStep(s => s + 1); }}
            onPrev={prev} />}
    </div>
  );
}

// results: the DISPLAY copy of App.jsx's screeningResults ([] under decoy). onSaveResult /
// onDeleteResult: null under decoy, and each refuses in App.jsx too.
function Screening({ locale, onOpenBreastCheck, results, calSystem, onSaveResult, onDeleteResult, onRestoreResult }) {
  const [tools, setTools] = useState(null);
  const [failed, setFailed] = useState(false);
  const [openId, setOpenId] = useState(null);
  const [historyId, setHistoryId] = useState(null);
  const saved = Array.isArray(results) ? results : [];
  const [filter, setFilter] = useState('all');
  const lang = baseLanguage(locale || getLocale());

  const withheld = isScreeningWithheld(lang);

  useEffect(() => {
    if (withheld) return undefined;
    let alive = true;
    const load = lang === 'ar'
      ? import('../screening/screening.ar.js')
      : lang === 'ur'
        ? import('../screening/screening.ur.js')
        : lang === 'ps'
          ? import('../screening/screening.ps.js')
          : lang === 'en'
            ? import('../screening/screening.en.js')
            : lang === 'es'
              ? import('../screening/screening.es.js')
              : lang === 'fr'
                ? import('../screening/screening.fr.js')
                : lang === 'hy'
                  ? import('../screening/screening.hy.js')
                  : import('../screening/screening.fa.js');
    load.then(m => {
      if (!alive) return;
      // The self-harm note travels with the tool so the quiz never has to reach back into the
      // module for it — one less place for a locale mismatch to hide.
      const withNote = {};
      for (const id of readyToolsFor(m)) {
        if (!m.SCREENING_TOOLS[id]) continue;
        const card = toolCard(id, lang, m);
        withNote[id] = {
          ...m.SCREENING_TOOLS[id],
          __selfHarmNote: m.SELF_HARM_NOTE,
          __result: m.LIKERT4_RESULT,
          __yesno: (m.YESNO_RESULT && m.YESNO_RESULT[id]) || null,
          __yesnoScale: m.YESNO_SCALE || [],
          __perTool: (m.PER_TOOL_RESULT && m.PER_TOOL_RESULT[id]) || null,
          __perToolShape: !!(m.PER_TOOL_RESULT && m.PER_TOOL_RESULT[id]),
          id,
          // Title, line, badge, minutes and timeframe: screeningMeta.js toolCard (its comment says
          // why the Persian overrides are gated on lang === 'fa').
          __card: { title: card.title, desc: card.desc },
          __code: card.code,
          __minutes: card.minutes,
          __timeframe: card.timeframe,
        };
      }
      setTools(withNote);
    }).catch(() => { if (alive) setFailed(true); });
    return () => { alive = false; };
  }, [lang, withheld]);

  // Said in words rather than shown as an empty list, which would read as a broken page.
  if (withheld) {
    return (
      <div className="tab-content">
        <div className="screen-page-head">
          <div className="screen-title" role="heading" aria-level="1">{t('screening.page.title')}</div>
          <p className="note" style={{ marginTop: 6, lineHeight: 1.9 }}>{t('screening.page.withheldNote')}</p>
        </div>
      </div>
    );
  }
  if (failed) return <div className="tab-content"><p className="note">{t('screening.page.loadError')}</p></div>;
  if (!tools) return <div className="tab-content"><p className="note">{t('screening.page.loading')}</p></div>;
  if (openId && tools[openId]) {
    return <Quiz cfg={tools[openId]} onClose={() => setOpenId(null)} onOpenBreastCheck={onOpenBreastCheck}
      onSave={onSaveResult || null} onUndo={onDeleteResult || null} />;
  }
  if (historyId && tools[historyId]) {
    return <SavedHistory cfg={tools[historyId]} results={saved} calSystem={calSystem}
      onDelete={onDeleteResult || null} onRestore={onRestoreResult || null} onClose={() => setHistoryId(null)} />;
  }

  // Counts drive both the filter chips and the "all" total — computed from what actually loaded
  // for this locale (readyToolsFor), never from the hard-coded TOOLS_READY union, so an Arabic
  // reader with fewer ready tools sees chip counts that match what they can actually open.
  const groupCounts = SCREEN_GROUPS.map(group => group.tools.filter(id => tools[id]).length);
  const totalCount = groupCounts.reduce((a, b) => a + b, 0);
  const visibleGroups = filter === 'all' ? SCREEN_GROUPS : SCREEN_GROUPS.filter(g => g.id === filter);

  return (
    <div className="tab-content">
      <div className="screen-page-head">
        <div className="screen-title" role="heading" aria-level="1">{t('screening.page.title')}</div>
        <p className="note" style={{ marginTop: 6, marginBottom: 0, lineHeight: 1.9 }}>{t('screening.page.intro')}</p>
      </div>

      {/* Reuses App.jsx's own .storage-banner.is-info idiom rather than inventing a new "green"
          tint — this design system has no positive/success token (only --signal for alert and
          --violet for info), and introducing one for a single banner would be the same
          inconsistency the last redesign pass deliberately avoided on .qz-option's fill color.
          Promoted from a plain <p className="note"> at the bottom of the page (still true, just
          easy to miss after scrolling past 15 rows) to a permanent banner at the top — the claim
          itself is unchanged and already verified true: nothing in this tab calls store.set or
          touches localStorage (see the file's own header comment). */}
      <div className="storage-banner is-info" role="status" style={{ marginBottom: 'var(--md)' }}>
        <span className="storage-banner-icon" aria-hidden="true"><IcoInfo size={16}/></span>
        {/* Which sentence is TRUE depends on whether saving is possible in this view: under decoy
            there is no save button, so the old "nothing is saved" line is the accurate one. */}
        <span className="storage-banner-text">{t(onSaveResult ? 'screening.page.savedOnTapNote' : 'screening.page.statelessNote')}</span>
      </div>

      {/* Filter labels reuse SCREEN_GROUPS' own titleKey rather than minting near-duplicate
          wording ("خلق و خواب" vs the group heading's "روان و خواب") — two spellings for the same
          category is exactly the drift INTENT_OPTIONS was unified to stop, per AGENTS.md. Only
          "همه" (all) is new copy, since no existing key covers the unfiltered state. */}
      <div className="screen-filter-strip" role="tablist" aria-label={t('screening.filter.all', { count: totalCount })}>
        <button type="button" role="tab" aria-selected={filter === 'all'}
          className={'screen-filter-chip' + (filter === 'all' ? ' active' : '')}
          onClick={() => setFilter('all')}>
          {t('screening.filter.all', { count: totalCount })}
        </button>
        {SCREEN_GROUPS.map((group, i) => groupCounts[i] > 0 && (
          <button type="button" role="tab" aria-selected={filter === group.id} key={group.id}
            className={'screen-filter-chip' + (filter === group.id ? ' active' : '')}
            onClick={() => setFilter(group.id)}>
            {t(group.titleKey)} ({toLocaleDigits(groupCounts[i])})
          </button>
        ))}
      </div>

      {visibleGroups.map(group => {
        const ids = group.tools.filter(id => tools[id]);
        if (!ids.length) return null;
        const GroupIcon = group.icon;
        return (
          <div className="screen-group" key={group.id}>
            <div className="screen-group-head">
              <span className="screen-group-icon" aria-hidden="true"><GroupIcon size={15}/></span>
              <span className="screen-group-title">{t(group.titleKey)}</span>
            </div>
            {/* The row IS the card — one element, both classes: "screen-row" carries the new
                --r-card visual (see its own CSS comment for why this isn't literally .data-row),
                "screen-row-head" is kept as a stable hook for the existing ui-smoke vectors that
                query `.screen-row-head` directly. Reuses the group's own icon per row rather than
                one bespoke icon per tool — see SCREEN_GROUPS' comment on why a picker sort isn't
                the place to invent 15 more clinically-loaded icons. */}
            {ids.map(id => {
              // Her last SAVED result for this tool (2026-12-16) — never a result she did not save.
              const mine = resultsForTool(saved, id);
              return (
                <React.Fragment key={id}>
                  <button type="button" className="screen-row screen-row-head" onClick={() => setOpenId(id)}>
                    <span className="screen-row-icon" aria-hidden="true"><GroupIcon size={16}/></span>
                    <span className="screen-row-text">
                      <span className="screen-row-title">{tools[id].__card.title}</span>
                      <span className="screen-row-desc">{tools[id].__card.desc}</span>
                      <span className="screen-tool-meta">
                        {tools[id].__code && <span className="screen-tool-badge">{tools[id].__code}</span>}
                        <span className="screen-tool-badge">{t('screening.tool.meta.questions', { n: tools[id].questions.length })}</span>
                        <span className="screen-tool-badge badge-time"><IcoClock size={12} aria-hidden="true"/>{t('screening.tool.meta.minutes', { n: tools[id].__minutes })}</span>
                      </span>
                      {mine.length > 0 && (
                        <span className="screen-row-status screen-saved-last">{savedSummaryText(tools[id], mine[0], calSystem, true)}</span>
                      )}
                    </span>
                    <IcoChevronLeft size={16} aria-hidden="true" className="screen-row-chev" />
                  </button>
                  {mine.length > 0 && (
                    <button type="button" className="btn btn-ghost btn-sm screen-saved-open"
                      style={{ width: 'auto', marginTop: -4, marginBottom: 10 }} onClick={() => setHistoryId(id)}>
                      {t('screening.history.open', { n: mine.length })}
                    </button>
                  )}
                </React.Fragment>
              );
            })}
          </div>
        );
      })}

      <p className="note" style={{ lineHeight: 1.9 }}>{t('screening.page.footer')}</p>
    </div>
  );
}

export { Screening, Result, TOOLS_READY, LIKERT_READY, readyToolsFor, SCREEN_GROUPS, summarizeResult, bandTitle };
