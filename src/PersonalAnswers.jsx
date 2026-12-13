// Answers from her own data (2026-11-01, step 7 of the question-mapping plan).
//
// Each one turns a general wiki answer into "for you", computed on the phone from her own logs; the
// numbers come from engine.js (latenessContext, opkStartDay), the words from here. Every one is
// marked «آزمایشی» and says so in a line: the sentences are unreviewed, see
// the clinical-copy review list. Each renders NOTHING when there is not enough data behind it — an
// empty card would be a claim with nothing under it.
//
// None of these render under decoy: App.jsx builds them only when !isDecoy, and Calendar gates its
// card the same way. A sentence about her own lateness is exactly what must not be on screen then.
import React from 'react';
import { t } from './i18n.js';
import { fmtDate } from './format.js';
import { latenessContext, opkStartDay, OPK_DAYS_BEFORE_PERIOD } from './engine.js';
import { periodDateApplies } from './forecast.js';
import { isAdolescent } from './wiki/wikiAudience.js';
import { DangerCheckLauncher } from './components.jsx';

/** The «آزمایشی» pill: the app's neutral status badge (the Insights confidence pill's low tier),
 *  so it reads as a label, not as a new kind of control. */
export function ExperimentalPill() {
  return <span className="conf-badge conf-low experimental-badge">{t('experimental.badge.label')}</span>;
}

/** The pill plus its one-line meaning. Shared by every experimental surface. */
export function ExperimentalBadge() {
  return (
    <div className="experimental-flag">
      <ExperimentalPill/>
      <span className="experimental-note">{t('experimental.badge.note')}</span>
    </div>
  );
}

function PersonalCard({ title, children, className = '' }) {
  return (
    <section className={'card personal-answer ' + className} aria-label={title}>
      <div className="personal-answer-head">
        <div className="eyebrow" role="heading" aria-level="3">{title}</div>
        <ExperimentalPill/>
      </div>
      <p className="experimental-note personal-answer-disclaimer">{t('experimental.badge.note')}</p>
      <div className="personal-answer-body">{children}</div>
    </section>
  );
}

/** Whether she is a girl in her first years of periods: either her own life stage says so, or the
 *  engine's calendar-only "developmentally normal" window is open. */
export function readsAsAdolescent(a, lifeStage) {
  return isAdolescent(lifeStage) || !!(a && a.developmentallyNormal);
}

/** When Calendar shows LatenessNote (2026-12-05, worklist item 4): only when the headline itself
 *  escalates — the cycle is unusually long (longer than her filtered max + 5), or a confirmed date has
 *  passed. It used to show from one day past her AVERAGE cycle: about every second cycle for an
 *  irregular user, with «تستِ بارداری» on the most-seen screen. The pregnancy-test article keeps the
 *  card unconditionally. Decoy is gated separately, by the caller. Mirrored as WikiMoments.showsLateCard. */
export function lateCardOnCalendar(a) {
  return !!a && (a.unusuallyLongCycle === true || (!a.predictionPending && a.daysToNext < 0));
}

/** "Am I late?" against her own variation. Calendar shows it under the headline (gated by
 *  lateCardOnCalendar); the pregnancy-test article shows it at the top. */
export function LatenessNote({ a, today, lifeStage, onOpenArticle }) {
  // After months without a period the engine's own «no period for 3 months» note (noPeriodNote)
  // speaks instead: "N days past your usual date" stops meaning anything there.
  if (!a || !periodDateApplies(a) || a.noPeriodNote) return null;
  const ctx = latenessContext(a, today);
  if (!ctx) return null;
  const teen = readsAsAdolescent(a, lifeStage);
  return (
    <PersonalCard title={t('personal.late.title')} className="personal-late">
      {/* The facts in one paragraph (three sentences, each its own key), the next step in another. */}
      <p className="note">
        {t('personal.late.daysPast', { count: ctx.daysPast })}
        {' '}
        {ctx.verdict === 'withinUsual' ? t('personal.late.withinUsual', { count: ctx.longestPast })
          : ctx.verdict === 'beyondUsual' ? t('personal.late.beyondUsual')
            : t('personal.late.tooFewCycles')}
      </p>
      <p className="note personal-answer-step">{teen ? t('personal.late.teenNote') : t('personal.late.pregnancyStep')}</p>
      {onOpenArticle && (
        <button type="button" className="btn btn-ghost wiki-moment-link"
          onClick={() => onOpenArticle(teen ? 'puberty-menarche' : 'pregnancy-tests')}>
          {teen ? t('wikiMoment.late.pubertyLink') : t('wikiMoment.late.pregnancyLink')}
        </button>
      )}
    </PersonalCard>
  );
}

/** When to start an ovulation kit, from her own cycle lengths. */
export function OpkStartNote({ a, today, calSystem }) {
  const opk = opkStartDay(a);
  if (!opk) return null;
  // The date is only worth giving while it is still ahead: once this cycle's start day has passed,
  // a date in the past reads as "you missed it", so the cycle day alone is said.
  const upcoming = today && opk.startDate >= today;
  return (
    <PersonalCard title={t('personal.opk.title')} className="personal-opk">
      <p className="note">{upcoming
        ? t('personal.opk.start', { day: opk.startCycleDay, date: fmtDate(opk.startDate, calSystem) })
        : t('personal.opk.startDay', { day: opk.startCycleDay })}</p>
      <p className="note">{opk.basis === 'shortest'
        ? t('personal.opk.basisShortest')
        : t('personal.opk.basisUsual', { offset: OPK_DAYS_BEFORE_PERIOD })}</p>
    </PersonalCard>
  );
}

/** "Is this mood really PMS?" — the daily diary is the only thing that answers it. */
export function DrspPmsNote({ drspEnabled }) {
  return (
    <PersonalCard title={drspEnabled ? t('personal.drsp.titleOn') : t('personal.drsp.titleOff')} className="personal-drsp">
      <p className="note">{drspEnabled ? t('personal.drsp.on') : t('personal.drsp.off')}</p>
    </PersonalCard>
  );
}

/**
 * The per-article "for you" blocks the wiki shows at the top of an opened article. Built by the
 * caller only outside decoy. Keys are article ids; a value of null means "nothing to add".
 */
export function personalNotesFor({ a, today, lifeStage, calSystem, drspEnabled, onStartCheck }) {
  return {
    'pregnancy-tests': <LatenessNote a={a} today={today} lifeStage={lifeStage}/>,
    'conception': <OpkStartNote a={a} today={today} calSystem={calSystem}/>,
    'pms-pmdd-science': <DrspPmsNote drspEnabled={drspEnabled}/>,
    // The three articles a danger sign sends her to start with the check itself.
    'pregnancy-bleeding-postpartum-cycle': onStartCheck ? <DangerCheckLauncher onStart={() => onStartCheck('pregnancy')}/> : null,
    'pregnancy-ended': onStartCheck ? <DangerCheckLauncher onStart={() => onStartCheck('pregnancyEnded')}/> : null,
    'bleeding-volume': onStartCheck ? <DangerCheckLauncher onStart={() => onStartCheck('heavyBleeding')}/> : null,
  };
}
