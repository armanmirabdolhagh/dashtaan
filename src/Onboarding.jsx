// Onboarding — the profile builder (PROFILE_ONBOARDING_SPEC.md §7).
//
// Moved out of components.jsx (which was already ~3,700 lines) on 2026-08-16 and rewritten from a
// fixed 6-step wizard into a BRANCHING flow. The old flow asked every user the same questions in
// the same order, which meant a pregnant user answered "when was your last period / how long is
// your cycle / are you regular" — three questions with no meaningful answer and no downstream
// effect — and then had to find PostpartumSettings on her own. She now answers one.
//
// This is NOT "shorten onboarding". It gets LONGER for some users (a woman using FAM to avoid
// pregnancy answers 8 questions, up from 3-6) and much shorter for others. The goal is that every
// question she sees is one that is actually about her.
//
// The question list, its predicates, and the draft→saveAll translation all live in
// profileControls.js — pure, no JSX, unit-tested directly. This file is rendering only. That split
// is deliberate: the branching is the part that can be wrong in ways a smoke test won't catch.
//
// ALL PERSIAN COPY IN THIS FILE IS NOT-YET-NATIVE-SPEAKER-REVIEWED except where a comment says a
// string is reused verbatim from already-reviewed copy — see ../AGENTS.md's clinical-copy list.
import React, { useEffect, useRef, useState } from 'react';
import { monthNames, jalali, pad, toLocaleDigits, todayISO } from './format.js';
import { JalaliPicker, PickerColumn, SelectableCard } from './pickers.jsx';
import { LIFE_STAGE_OPTIONS, buildProfileWrites, contraceptionCopyFor, contraceptionOptionsFor, derivedTrackingGoal, intentOptionsFor, intentSubKeyFor, nextQuestionId, questionsFor, seedDaysFromOnboarding, toggleIntent, usesHormonalMethod, welcomePingKey } from './onboardingFlow.js';
import { availableLocales, t } from './i18n.js';
import { FIRST_RUN_LANGUAGE_WORD, LANGUAGE_LABELS } from './languageNames.js';
import { T } from './T.jsx';
import { typingCalFor } from './calendarDefault.js';

// Year+month picker for Q1a. Written here rather than as a JalaliPicker variant on purpose:
// JalaliPicker's contract is a full 'YYYY-MM-DD' Gregorian ISO date over a hardcoded three-year
// range ([ty-1, ty, ty+1]) with a mount effect that self-initialises to TODAY when empty. All three
// of those are wrong for a menarche month — the range needs ~15 years back, the granularity is
// month, and "no answer yet" has to stay distinguishable from "this month". Retrofitting three
// variant flags onto a component four other screens depend on is a worse trade than 30 lines here.
//
// 2026-11-29: like the date screens, an empty value shows «—» rather than this month — her first pick
// fills the other field from today, so "this month" is still one tap and "not answered" stays
// distinguishable — and nothing after this month is offered or emitted. Onboarding passes
// yearsBack={4}: she chose «کمتر از سه سال از اولین پریودم», and one extra year allows for not
// remembering exactly; fifteen years back offered dates that contradict her own answer.
function MonthPicker({ value, onChange, calSystem, yearsBack = 15 }) {
  const greg = calSystem === 'gregorian';
  const now = new Date();
  const [ty, tm] = greg
    ? [now.getFullYear(), now.getMonth() + 1]
    : jalali.g2j(now.getFullYear(), now.getMonth() + 1, now.getDate());
  // `value` is Gregorian 'YYYY-MM'; convert into the display calendar for the selects.
  const [vy, vm] = value
    ? (greg
      ? value.split('-').map(Number)
      : jalali.g2j(+value.slice(0, 4), +value.slice(5, 7), 1).slice(0, 2))
    : [ty, tm];
  const months = monthNames(greg ? 'gregorian' : 'jalali');
  const fmtN = n => greg ? n : toLocaleDigits(n);
  const afterThisMonth = (y, m) => y > ty || (y === ty && m > tm);
  const emit = (y, m) => {
    if (afterThisMonth(y, m)) { y = ty; m = tm; }
    if (greg) { onChange(`${y}-${pad(m)}`); return; }
    const [gy, gm] = jalali.j2g(y, m, 1);
    onChange(`${gy}-${pad(gm)}`);
  };
  const years = Array.from({ length: yearsBack + 1 }, (_, i) => ty - i);
  const empty = !value;
  const blank = empty ? <option value="" disabled>—</option> : null;
  return (
    // Follows the page direction (2026-12-26): month at the start side, as JalaliPicker puts the day there.
    <div style={{ display: 'flex', gap: 8, justifyContent: 'center' }}>
      <PickerColumn label={t('jalaliPicker.label.month')} style={{ flex: 1 }}>
        <select className="field" style={{ padding: '12px 8px', fontSize: 16, textAlign: 'center', appearance: 'none' }}
          value={empty ? '' : vm} onChange={e => emit(vy, +e.target.value)} aria-label={t('jalaliPicker.aria.month')}>
          {blank}{months.map((m, i) => <option key={i + 1} value={i + 1} disabled={afterThisMonth(vy, i + 1)}>{m}</option>)}
        </select>
      </PickerColumn>
      <PickerColumn label={t('jalaliPicker.label.year')} style={{ width: 100 }}>
        <select className="field" style={{ padding: '12px 8px', textAlign: 'center', appearance: 'none' }}
          value={empty ? '' : vy} onChange={e => emit(+e.target.value, vm)} aria-label={t('jalaliPicker.aria.year')}>
          {blank}{years.map(y => <option key={y} value={y}>{fmtN(y)}</option>)}
        </select>
      </PickerColumn>
    </div>
  );
}

// شمسی/میلادی — how she TYPES the date, never the app-wide calendar (buildProfileWrites does not write
// calSystem). On all three date screens since 2026-11-29: the menarche month and the birth date come
// BEFORE the last-period screen, which used to be the only one with the toggle.
function CalToggle({ value, onChange }) {
  return (
    <div className="seg-toggle" style={{ maxWidth: 200, margin: '0 auto 14px' }}>
      <button type="button" className={value === 'jalali' ? 'on' : ''} onClick={() => onChange('jalali')}>{t('onboarding.lastPeriod.jalaliToggle')}</button>
      <button type="button" className={value === 'gregorian' ? 'on' : ''} onClick={() => onChange('gregorian')}>{t('onboarding.lastPeriod.gregorianToggle')}</button>
    </div>
  );
}

function Stepper({ value, onChange, min, max, unit }) {
  const btn = {
    width: 44, height: 44, border: '1px solid var(--line)', borderRadius: 8, background: 'var(--surface-2)',
    color: 'var(--text)', fontSize: 18, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center',
  };
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 10, justifyContent: 'center', marginBottom: 20 }}>
      <button type="button" style={btn} onClick={() => onChange(Math.max(min, value - 1))} aria-label={t('onboarding.stepper.decreaseAriaLabel')}>−</button>
      <span style={{ fontSize: 28, fontWeight: 500, minWidth: 60, textAlign: 'center' }} className="num">{toLocaleDigits(value)}</span>
      <span style={{ fontSize: 14, color: 'var(--text-dim)' }}>{unit ?? t('onboarding.stepper.days', { count: value })}</span>
      <button type="button" style={btn} onClick={() => onChange(Math.min(max, value + 1))} aria-label={t('onboarding.stepper.increaseAriaLabel')}>+</button>
    </div>
  );
}

const skipLink = {
  fontSize: 12, color: 'var(--text-dim)', background: 'none', border: 'none',
  cursor: 'pointer', fontFamily: 'var(--fa)', textDecoration: 'underline', padding: '10px 8px',
};

// The contraception answers live in onboardingFlow.js (contraceptionOptionsFor) since 2026-11-29: a
// menarche girl is asked about medication, with her own list, and the native ports share both.

// The intent options themselves live in profileControls.js — «پروفایل من» asks the identical
// question and must not carry a second set of labels for it. See that list's own comment.
//
// §5 axis C. Directionality still matters and is baked into those labels: «می‌خوام دقیق بدونم کی
// تخمک‌گذاری دارم» is deliberately NOT an option — it is the mechanism, not the goal. Someone
// conceiving and someone avoiding both want it, and they map to opposite trackingGoal values with
// opposite safety semantics. Ask the goal.

const ONBOARDING_HISTORY_KEY = 'onboardingStep';

// `installBanner` is drawn by this component, not beside it, because on the goals question the button
// is fixed to the bottom of the screen, where the banner sits too: there the banner steps aside.
function Onboarding({ onComplete, locale = null, onLocaleChange = null, installBanner = null }) {
  const today = todayISO();
  const [draft, setDraft] = useState({
    lifeStage: null, menarcheApprox: null, intents: [], effort: null,
    contraceptionMethod: undefined, lastDate: '', lastPeriodSkipped: false, periodLen: 5, cycleLen: 28, cycleStage: null, cycleLengthAnswered: false,
    postpartumSince: null, postpartumBreastfeeding: false,
    preventConfirmed: false, preventAnswered: false, trackingGoal: 'track', obCal: typingCalFor(locale),
  });
  // A language picked on the first question brings its calendar to the date pickers too (calendarDefault.js).
  const shownLocaleRef = useRef(locale);
  useEffect(() => {
    if (shownLocaleRef.current === locale) return;
    shownLocaleRef.current = locale;
    setDraft(d => ({ ...d, obCal: typingCalFor(locale) }));
  }, [locale]);
  const [currentId, setCurrentId] = useState('lifeStage');
  const finishedRef = useRef(false);

  const visible = questionsFor(draft);
  const pos = Math.max(0, visible.findIndex(q => q.id === currentId));

  const patch = p => setDraft(d => ({ ...d, ...p }));

  const finish = d => {
    // Consume the one history entry this flow pushed (see the effect below), so the first
    // back-press in the app proper does something instead of silently popping a leftover entry.
    finishedRef.current = true;
    if (window.history.state && window.history.state[ONBOARDING_HISTORY_KEY]) window.history.back();
    onComplete({
      seedDays: seedDaysFromOnboarding(d, today),
      writes: buildProfileWrites(d, today),
      // Which welcome to show; App.jsx swaps it for «profileUpdated» on a re-run over real history.
      welcomeKey: welcomePingKey(d, today, false),
    });
  };

  // Advance by ID, not by index: the visible list is recomputed from the draft on every answer, so
  // an index would silently point at a different question the moment an answer adds or removes one.
  // The step itself is nextQuestionId() in profileControls.js — this component holds NO branching
  // logic of its own, so a test can replay the real flow rather than a re-implementation of it.
  const advance = (nextDraft) => {
    const d = nextDraft || draft;
    const next = nextQuestionId(d, currentId);
    if (next) setCurrentId(next); else finish(d);
  };
  const goNext = () => advance(null);
  const goBack = () => { if (pos > 0) setCurrentId(visible[pos - 1].id); };

  // The phone's back button steps back one question, same as the on-screen button (it used to do
  // nothing: onboarding pushed no history). ONE guard entry, not one per question: it is pushed
  // whenever she is past the first question and none is on top, and each back-press consumes it;
  // if she is still past the first question afterwards, the effect re-arms it. On the first
  // question there is no entry, so back leaves the app like any first screen. A per-question stack
  // would instead leave a trail of dead entries behind a finished or restarted flow.
  const goBackRef = useRef(null);
  useEffect(() => { goBackRef.current = pos > 0 ? goBack : null; });   // latest goBack, for onPop
  useEffect(() => {
    if (pos > 0 && !(window.history.state && window.history.state[ONBOARDING_HISTORY_KEY])) {
      window.history.pushState({ [ONBOARDING_HISTORY_KEY]: true }, '');
    }
  }, [pos]);
  useEffect(() => {
    const onPop = () => { if (!finishedRef.current && goBackRef.current) goBackRef.current(); };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  // A single-select answer records AND advances, so one question is one tap rather than two.
  // Deliberately NOT on the last question: tapping «باردارم» would otherwise finish the entire
  // flow instantly and drop her into the app with no confirmation and no chance to correct a
  // mis-tap. Every path ends the same way instead — an explicit «شروع کنیم».
  const pick = p => {
    const d = { ...draft, ...p };
    setDraft(d);
    const next = nextQuestionId(d, currentId);
    if (next) setCurrentId(next);
  };

  // The two date screens need a date she actually picked: their pickers start empty (startEmpty)
  // and allow nothing after today (maxToday), so a present date is a chosen one.
  const canAdvance =
    currentId === 'lifeStage' ? !!draft.lifeStage
    : currentId === 'lastPeriod' ? !!draft.lastDate
    : currentId === 'postpartumDetails' ? !!draft.postpartumSince
    // The safety gate decides prevent mode, so «بعدی» never stands in for an answer: one of the two
    // cards must be tapped (2026-11-29; «نه» used to arrive pre-selected).
    : currentId === 'preventGate' ? !!draft.preventAnswered
    : true;

  const Q = {
    lifeStage: () => (
      <>
        <QTitle><T id="onboarding.lifeStage.title" values={{br: <br/>}}/></QTitle>
        <QSub>{t('onboarding.lifeStage.sub')}</QSub>
        <QCards>
          {LIFE_STAGE_OPTIONS.map(o => (
            <SelectableCard key={o.id} selected={draft.lifeStage === o.id} title={t(o.labelKey)} sub={o.subKey ? t(o.subKey) : null}
              onClick={() => pick({ lifeStage: o.id })}/>
          ))}
        </QCards>
      </>
    ),

    menarcheMonth: () => (
      <>
        <QTitle>{t('onboarding.menarcheMonth.title')}</QTitle>
        {/* §11.1: this is not curiosity. developmentallyNormal widens the "normal" irregularity
            band from 24-38 to 21-45 days, and without this month the clock for that window starts
            at INSTALL, not at menarche — so a girl already 22 months in would keep the widened
            band for another 1.5 years, with real signals suppressed the whole time. */}
        <QSub>{t('onboarding.menarcheMonth.sub')}</QSub>
        <CalToggle value={draft.obCal} onChange={v => patch({ obCal: v })}/>
        <div style={{ marginBottom: 20 }}>
          <MonthPicker value={draft.menarcheApprox} onChange={v => patch({ menarcheApprox: v })} calSystem={draft.obCal} yearsBack={4}/>
        </div>
        <QSkip onClick={() => pick({ menarcheApprox: null })}>{t('onboarding.menarcheMonth.skip')}</QSkip>
      </>
    ),

    postpartumDetails: () => (
      <>
        <QTitle>{t('onboarding.postpartumDetails.title')}</QTitle>
        <QSub>{t('onboarding.postpartumDetails.sub')}</QSub>
        <CalToggle value={draft.obCal} onChange={v => patch({ obCal: v })}/>
        <div style={{ marginBottom: 16 }}>
          <JalaliPicker valueIso={draft.postpartumSince || ''} onChangeIso={v => patch({ postpartumSince: v })} calSystem={draft.obCal} startEmpty maxToday/>
        </div>
        <label className="notif-row" style={{ border: 0, cursor: 'pointer', textAlign: 'start' }}>
          <div className="notif-info">
            {/* Settings' own strings, reused verbatim (2026-11-29). The field is EXCLUSIVE
                breastfeeding — analyze() reads it as one of LAM's three conditions — and this
                screen asked «الان شیر می‌دی؟», so a mother who also gives formula answered yes and
                could be told «شرایط روش آمنوره شیردهی (LAM) در حال حاضر برقراره». */}
            <div className="notif-label">{t('postpartumSettings.breastfeeding.label')}</div>
            <div className="notif-desc">{t('postpartumSettings.breastfeeding.desc')}</div>
          </div>
          <span className="toggle">
            <input type="checkbox" checked={!!draft.postpartumBreastfeeding}
              onChange={e => patch({ postpartumBreastfeeding: e.target.checked })}/>
            <div className="toggle-track"/><div className="toggle-thumb"/>
          </span>
        </label>
      </>
    ),

    contraception: () => (
      <>
        <QTitle>{t(contraceptionCopyFor(draft.lifeStage).titleKey)}</QTitle>
        <QSub>{t(contraceptionCopyFor(draft.lifeStage).subKey)}</QSub>
        <QCards>
          {contraceptionOptionsFor(draft.lifeStage).map(o => (
            <SelectableCard key={o.id || 'none'} selected={draft.contraceptionMethod === o.id} title={t(o.titleKey)}
              onClick={() => pick({ contraceptionMethod: o.id })}/>
          ))}
        </QCards>
      </>
    ),

    lastPeriod: () => (
      <>
        <QTitle>{t('onboarding.lastPeriod.title')}</QTitle>
        <QSub>{t('onboarding.lastPeriod.sub')}</QSub>
        <CalToggle value={draft.obCal} onChange={v => patch({ obCal: v })}/>
        <div style={{ marginBottom: 20 }}>
          <JalaliPicker valueIso={draft.lastDate} onChangeIso={v => patch({ lastDate: v, lastPeriodSkipped: false })} calSystem={draft.obCal} startEmpty maxToday/>
        </div>
        {/* A real skip (2026-11-29). It used to save «14 days ago» with an invented heavy period
            and never told her which date. Now nothing is seeded: the app opens on Calendar's
            «اولین روز پریودت رو ثبت کن» and predicts from the first day she logs. This is also
            the way through for a girl before her first period and a woman whose periods stopped. */}
        <button className="btn btn-ghost" onClick={() => pick({ lastDate: '', lastPeriodSkipped: true })}>
          {t('onboarding.lastPeriod.skipButton')}
        </button>
      </>
    ),

    periodLength: () => (
      <>
        <QTitle>{t('onboarding.periodLength.title')}</QTitle>
        <QSub>{t('onboarding.periodLength.sub')}</QSub>
        <Stepper value={draft.periodLen} onChange={v => patch({ periodLen: v })} min={1} max={14}/>
        <QSkip onClick={() => pick({ periodLen: 5 })}>{t('onboarding.periodLength.skip')}</QSkip>
      </>
    ),

    cycleLength: () => (
      <>
        <QTitle>{t('onboarding.cycleLength.title')}</QTitle>
        {/* Changed from the shipped flow's «سیکل‌های تو معمولاً چطور سپری می‌شن؟» (منظم/نامنظم),
            which asked her to make a clinical self-assessment. This asks a fact she can answer.
            The engine's own measurement overrides whatever she says after three intervals anyway. */}
        <QSub>{t('onboarding.cycleLength.sub')}</QSub>
        <QCards>
          {/* Nothing is selected until she taps (2026-11-29). «نمی‌دونم» used to show selected on
              arrival (its test was `cycleLen === 28`, the default), and lost its tick once she had
              touched the number. cycleLengthAnswered is screen state only; «بعدی» without a tap is
              still «نمی‌دونم», as before. */}
          <SelectableCard selected={draft.cycleStage === 'regular'} title={t('onboarding.cycleLength.knowTitle')}
            sub={t('onboarding.cycleLength.knowSub')} onClick={() => patch({ cycleStage: 'regular', cycleLengthAnswered: true })}/>
          {draft.cycleStage === 'regular' && (
            <Stepper value={draft.cycleLen} onChange={v => patch({ cycleLen: v })} min={21} max={45}/>
          )}
          <SelectableCard selected={draft.cycleStage === 'irregular'} title={t('onboarding.cycleLength.irregularTitle')}
            sub={t('onboarding.cycleLength.irregularSub')} onClick={() => pick({ cycleStage: 'irregular', cycleLengthAnswered: true })}/>
          <SelectableCard selected={!!draft.cycleLengthAnswered && draft.cycleStage === null} title={t('onboarding.cycleLength.unknownTitle')}
            sub={t('onboarding.cycleLength.unknownSub')} onClick={() => pick({ cycleStage: null, cycleLengthAnswered: true })}/>
        </QCards>
      </>
    ),

    intent: () => (
      <>
        <QTitle>{t('onboarding.intent.title')}</QTitle>
        <QSub>{t('onboarding.intent.sub')}</QSub>
        <QCards>
          {intentOptionsFor(draft.lifeStage).map(o => (
            <SelectableCard key={o.id} multi selected={draft.intents.includes(o.id)} title={t(o.labelKey)} sub={t(intentSubKeyFor(o, draft.lifeStage))}
              onClick={() => patch({ intents: toggleIntent(draft.intents, o.id) })}/>
          ))}
        </QCards>
      </>
    ),

    // §11.5 — mandatory, and must not be optimised away. «نگرانم باردار بشم» is a far weaker
    // statement than "I am using this app as my contraception". The warning text below is the SAME
    // statement ProfileSettings.jsx's trackingGoal confirm() uses (that file appends its own
    // trailing question and is not yet migrated to t() — reuse the same key once it is).
    preventGate: () => (
      <>
        <QTitle>{t('onboarding.preventGate.title')}</QTitle>
        <div style={{ fontSize: 13, color: 'var(--text)', background: 'var(--signal-soft)', border: '1px dashed var(--signal-line)',
          borderRadius: 8, padding: 12, textAlign: 'start', lineHeight: 1.9, marginBottom: 18 }}>
          {t('onboarding.preventGate.famWarning')}
        </div>
        {/* The screen showed a warning and two answers without ever asking the question (2026-11-29). */}
        <QSub>{t('onboarding.preventGate.question')}</QSub>
        <QCards>
          <SelectableCard selected={!!draft.preventAnswered && draft.preventConfirmed} title={t('onboarding.preventGate.confirmTitle')}
            onClick={() => pick({ preventConfirmed: true, preventAnswered: true, trackingGoal: 'prevent' })}/>
          <SelectableCard selected={!!draft.preventAnswered && !draft.preventConfirmed} title={t('onboarding.preventGate.declineTitle')}
            sub={t('onboarding.preventGate.declineSub')} onClick={() => pick({ preventConfirmed: false, preventAnswered: true, trackingGoal: 'track' })}/>
        </QCards>
      </>
    ),

    // On a hormonal method the daily-temping question has no honest answer: the engine does not use
    // BBT or mucus for ovulation while one is set, and the fast log no longer asks for them
    // (rankLogControls, 2026-11-29). She is told that instead of being asked to commit to it.
    effort: () => usesHormonalMethod(draft) ? (
      <>
        <QTitle>{t('onboarding.effort.hormonalTitle')}</QTitle>
        <QSub>{t('onboarding.effort.hormonalNote')}</QSub>
      </>
    ) : (
      <>
        {/* An information screen since 2026-11-29 (see the effort entry in onboardingFlow.js): what
            she will be asked every morning, and that a missed day is fine — no commitment to make. */}
        <QTitle>{t('onboarding.effort.infoTitle')}</QTitle>
        <QSub>{t('onboarding.effort.sub')}</QSub>
        <div className="note" style={{ textAlign: 'start', lineHeight: 1.9 }}>{t('onboarding.effort.infoNote')}</div>
        {/* Reused verbatim from the shipped flow's prevent-mode precaution box. Shown to every
            prevent user now: it was hidden for «آره، انجامش می‌دم», a promise nothing held her to. */}
        {derivedTrackingGoal(draft) === 'prevent' && (
          <div style={{ fontSize: 12, color: 'var(--oxide)', background: 'var(--signal-soft)', padding: 10, borderRadius: 8,
            border: '1px dashed var(--signal-line)', textAlign: 'start', lineHeight: 1.6, marginTop: 12 }}>
            <T id="onboarding.effort.precautionBox" values={{bold: <b>{t('onboarding.effort.precautionBox.bold')}</b>}}/>
          </div>
        )}
      </>
    ),

    // Informational, not a persisted toggle — see MRS_OFFER_IS_INFORMATIONAL in profileControls.js.
    // §1's actual complaint about MRS is that a perimenopausal user only finds it if she already
    // knows to look; telling her here is the fix, and it invents no state that nothing reads.
    mrsOffer: () => (
      <>
        <QTitle>{t('onboarding.mrsOffer.title')}</QTitle>
        <QSub>
          {t('onboarding.mrsOffer.sub')}
        </QSub>
        <div className="note" style={{ textAlign: 'start', lineHeight: 1.9 }}>
          {t('onboarding.mrsOffer.note')}
        </div>
      </>
    ),
  };

  const ctaFixed = currentId === 'intent';
  return (
    <>
    {!ctaFixed && installBanner}
    <section className="card" style={{ marginTop: 32 }}>
      {/* Back sits at the top, where she looks for it — it used to be a 12px
          underlined link under the footer note, easy to miss entirely. */}
      {pos > 0 && (
        <button type="button" className="btn-sm btn btn-ghost onboarding-back" onClick={goBack}>
          {t('onboarding.footer.backButton')}
        </button>
      )}
      {/* The language switch sits where Back sits on later screens: the first question only. */}
      {pos === 0 && onLocaleChange && <LanguageSwitch locale={locale} onChange={onLocaleChange}/>}
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8, marginBottom: 24 }}>
        <div style={{ display: 'flex', justifyContent: 'center', gap: 6 }}>
          {visible.map((q, i) => (
            <span key={q.id} style={{
              width: i === pos ? 26 : 9, height: 9, borderRadius: i === pos ? 4 : '50%',
              background: i <= pos ? 'var(--signal)' : 'var(--line-strong)',
              transition: 'all .2s', display: 'inline-block',
            }}/>
          ))}
        </div>
        {/* The denominator is honest: it is recomputed from the draft on every answer, so it can go
            DOWN when she says she's pregnant. That is the feature, not a glitch. */}
        <div className="num" style={{ fontSize: 12, color: 'var(--text-dim)' }}>{toLocaleDigits(pos + 1)} / {toLocaleDigits(visible.length)}</div>
      </div>

      <div style={{ textAlign: 'center', padding: '10px 4px 4px' }}>
        {(Q[currentId] || Q.lifeStage)()}

        <div style={{ height: 20 }}/>

        {/* The goals list is longer than a phone screen and takes several answers, so nothing moves
            her on by itself: its button stays in sight while she scrolls (2026-12-25). */}
        <div className={ctaFixed ? 'onboarding-cta-fixed' : undefined}>
          <button className="btn btn-signal" disabled={!canAdvance} onClick={goNext}>
            {pos + 1 >= visible.length ? t('onboarding.footer.startButton') : t('onboarding.footer.nextButton')}
          </button>
        </div>

        <div style={{ fontSize: 11, color: 'var(--text-dim)', marginTop: 14, lineHeight: 1.7 }}>
          {t('onboarding.footer.note')}
        </div>

      </div>
    </section>
    </>
  );
}

// The interface language, on the first question only (2026-12-13). A native <select>, not a row of
// chips: Settings learned that seven mixed-script chips wrap raggedly and that one stray tap flips
// the whole interface, often RTL→LTR, in front of someone who may not read the result. A select
// needs a deliberate second tap, and its options name each language in ITSELF (languageNames.js).
// The label reuses Settings' own «زبان» key, so this adds no copy to review — except in Persian,
// where it reads «Language» (languageNames.js FIRST_RUN_LANGUAGE_WORD). Controlled by the
// caller's locale, which moves only once the picked bundle has loaded — no frame of fallback text.
function LanguageSwitch({ locale, onChange }) {
  const codes = availableLocales();
  if (codes.length < 2) return null;
  const current = codes.includes(locale) ? locale : codes[0];
  return (
    <label className="onboarding-lang">
      {current === 'fa'
        ? <span className="onboarding-lang-label" lang="en" dir="ltr">{FIRST_RUN_LANGUAGE_WORD}</span>
        : <span className="onboarding-lang-label">{t('settings.language.label')}</span>}
      <select className="onboarding-lang-select" value={current}
        onChange={e => { if (e.target.value !== current) onChange(e.target.value); }}>
        {codes.map(code => <option key={code} value={code} lang={code}>{LANGUAGE_LABELS[code] || code}</option>)}
      </select>
    </label>
  );
}

function QTitle({ children }) { return <div style={{ fontSize: 20, fontWeight: 500, marginBottom: 8, lineHeight: 1.4 }}>{children}</div>; }
function QSub({ children }) { return <div style={{ fontSize: 14, color: 'var(--text-dim)', lineHeight: 1.8, marginBottom: 24 }}>{children}</div>; }
function QCards({ children }) { return <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginBottom: 8 }}>{children}</div>; }
function QSkip({ onClick, children }) { return <div><button style={skipLink} onClick={onClick}>{children}</button></div>; }

export { Onboarding, MonthPicker };
