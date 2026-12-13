// Fast log — one card at the top of the Calendar tab holding TODAY's inputs only
// (PROFILE_ONBOARDING_SPEC.md §8).
//
// This is the "acceleration" half of the spec's two mechanisms, and it is worth being clear about
// who it is NOT for. A minimal user gains almost nothing here: tapping a calendar day and tapping
// flow is already two taps. What she gains from this whole feature is SUBTRACTION — fewer
// questions, fewer tabs. A symptothermal user avoiding pregnancy, who genuinely must log BBT and
// mucus every single morning, gains almost everything from acceleration. Both fall out of the same
// profile; neither replaces the other.
//
// WHAT IT SHOWS IS DECIDED ELSEWHERE. rankLogControls() in profileControls.js is the whole
// decision — profile × phase, capped at three — and it is unit-tested over a cartesian product of
// life stage, phase, intents, effort, goal and decoy. This file is the id→component table and
// nothing more. DayEditor is untouched and remains the full surface, reached by tapping any day.
//
// SHAPE (2026-10-11): A PANEL AT THE TOP OF TODAY'S DAY SHEET, AND NOTHING ELSE.
//
// History, short: an always-open card above the grid, then a collapsed card behind a «+», then a
// pill in the headline that opened its own bottom sheet, then (once the day editor moved into a
// sheet) a pill that opened the DAY sheet with these controls on top. the maintainers removed the headline
// pill and the panel's «باز کردن ثبت کامل روز» link the same evening: the panel now lives only in
// today's day sheet — tap today's date — and the full day editor is directly under it, so a link
// to "the full log" pointed at something already on screen.
//
// THE EMPTY STATE IS STILL ABSENCE (§8): with nothing to offer, FastLogPanel renders nothing and
// today's sheet is just the day editor. Do not pad it to keep it on screen.
//
// The cost, recorded rather than glossed: with no pill, nothing on the headline says "today has
// something to log"; a symptothermal user reaches BBT by tapping today. That was the choice.
//
// Deliberately does NOT call haptic(): App.jsx already fires haptics inside onLog/onSymptom
// (~lines 440-459), so every control routed through them gets one for free and adding another here
// would double-fire.
//
// PERSIAN COPY HERE IS NOT-YET-NATIVE-SPEAKER-REVIEWED — see ../AGENTS.md's clinical-copy list.
import React from 'react';
import { BBTField, EnergyPicker, FlowPicker, LhPicker, MucusPicker, PainCard, PbacCard, SexControl } from './components.jsx';
import { DEFAULT_ENABLED_SYMPTOMS, SYMPTOMS, poolSymptoms } from './symptoms.jsx';
import { t } from './i18n.js';
import { dayTabForControl, fastLogCap, needsProfileSetup, rankLogControls, symptothermalGoalLabel, topSymptomIds } from './profileControls.js';

// Values are keys, not labels (2026-08-24 i18n pass) — renamed with the _KEYS suffix so a caller
// can't read this as a display string directly, same TITLE_KEYS/DAY_TAB_META precedent used
// elsewhere. Resolved via t() at each Block call site below.
const CONTROL_LABEL_KEYS = {
  missedDose: 'fastLog.controlLabel.missedDose',
  flow: 'fastLog.controlLabel.flow',
  pbac: 'fastLog.controlLabel.pbac',
  bbt: 'fastLog.controlLabel.bbt',
  mucus: 'fastLog.controlLabel.mucus',
  lh: 'fastLog.controlLabel.lh',
  sex: 'fastLog.controlLabel.sex',
  symptoms: 'fastLog.controlLabel.symptoms',
  drsp: 'fastLog.controlLabel.drsp',
  // Added 2026-09-07 (task 29). `energy` reuses the existing DayEditor tab label ('dayTab.label.
  // energy') rather than minting a second word for the same field — the day-quality scalar this
  // control writes IS that tab's field, so the fast log and DayEditor should name it identically.
  pain: 'fastLog.controlLabel.pain',
  energy: 'dayTab.label.energy',
};

// Compact symptom chips — deliberately NOT GranularSymptomGrid, which shows eight chips minimum
// plus its own progressive-disclosure toggle and a context sheet on second tap. That is the right
// design for the day editor and the wrong one for a three-control card. Level 2 on first tap
// matches GranularSymptomGrid's own behaviour so the two never disagree about what one tap means.
function QuickSymptoms({ ids, levels, onSymptom, iso }) {
  if (!ids.length) return null;
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
      {ids.map(id => {
        const meta = SYMPTOMS.find(s => s.id === id);
        if (!meta) return null;
        const on = (levels?.[id] || 0) > 0;
        return (
          <button key={id} type="button" className={'symp-chip' + (on ? ' active' : '')}
            aria-pressed={on} onClick={() => onSymptom(iso, id, on ? 0 : 2)}>
            {t(meta.labelKey)}
          </button>
        );
      })}
    </div>
  );
}

function Block({ label, children }) {
  return (
    <div className="quicklog-row">
      <div className="quicklog-row-label">{label}</div>
      {children}
    </div>
  );
}

// Which controls the fast log offers today. ONE definition, read by both the pill (to decide whether
// it exists at all, and its count) and the panel (to render them), so the two can never disagree.
// §12.4 (decided 2026-08-18): the cap scales with how many intents she flagged, 2–4.
function fastLogControls({ profile, a, entry, drspEnabled, isDecoy, today }) {
  return rankLogControls({ profile, a, entry, drspEnabled, isDecoy, today }).slice(0, fastLogCap(profile));
}

// THE CONTROLS, rendered at the top of the day sheet when the sheet is on today (2026-10-11 — merged
// into the day sheet; it used to open a second, separate sheet of its own, so there were two
// look-alike sheets that behaved differently).
//
// Two ways out, and each says which kind it is:
//   - onOpenTab(tab): the full version of a control lives in the day editor directly BELOW this
//     panel, in the same sheet, so "going there" switches that editor's tab and scrolls to it. The
//     sheet stays open — there is nothing to close.
//   - onOpenProfile(): leaves the sheet entirely. The caller closes the sheet BEFORE navigating, so
//     «پروفایل من» can never open underneath it.
function FastLogPanel({
  profile, a, today, entry, isDecoy, drspEnabled, enabledSymptoms,
  setupSeen = false, onUsed = null,
  onLog: logDay, onSymptom: logSymptom, onMissedDoseToggle: toggleMissedDose, onOpenTab, onOpenProfile,
}) {
  const controls = fastLogControls({ profile, a, entry, drspEnabled, isDecoy, today });
  if (!controls.length) return null;

  // poolSymptoms(), not entry.sympLevels directly: it canonicalises ids (symptom ids have aliases)
  // and folds in the derived DRSP→chip highlight, so a chip here can't disagree with the same chip
  // in DayEditor about whether it is on.
  const symptomLevels = poolSymptoms(entry).levels;
  const setupNeeded = needsProfileSetup(profile) && !!onOpenProfile && !setupSeen;
  // The setup note is read once: her first log through ANY control here retires it for good
  // (the maintainers 2026-11-26, «show it until she first uses the quick log»). Every control writes through
  // these three, so wrapping them here covers controls added later too.
  const markUsed = fn => (...args) => { if (setupNeeded && onUsed) onUsed(); return fn(...args); };
  const onLog = markUsed(logDay);
  const onSymptom = markUsed(logSymptom);
  const onMissedDoseToggle = markUsed(toggleMissedDose);
  const goalLabel = symptothermalGoalLabel(controls, a?.trackingGoal);

  const render = id => {
    switch (id) {
      case 'missedDose':
        return (
          <button type="button" className={'symp-chip' + (a?.missedDoseManuallyActive ? ' active' : '')}
            style={{ width: '100%', justifyContent: 'center' }}
            aria-pressed={!!a?.missedDoseManuallyActive} onClick={onMissedDoseToggle}>
            {a?.missedDoseManuallyActive ? t('fastLog.missedDose.cancelButton') : t('fastLog.missedDose.forgotButton')}
          </button>
        );
      case 'flow':
        return <FlowPicker value={entry?.flow ?? null} onChange={v => onLog(today, { flow: entry?.flow === v ? null : v })}/>;
      case 'pbac':
        return <PbacCard pbac={entry?.pbac} episode={null} onSave={patch => onLog(today, patch)}/>;
      case 'bbt':
        return (
          <div className="quicklog-bbt">
            <BBTField value={entry?.bbt ?? null} onChange={v => onLog(today, { bbt: v })}/>
            <span className="ql-unit">{t('fastLog.bbt.unitHint')}</span>
          </div>
        );
      case 'mucus':
        // `iso` is REQUIRED here — it is the effect dep that re-derives the collapsed state on a
        // day change. Omit it and the picker stays stuck open (documented bug at its definition).
        return <MucusPicker value={entry?.mucus ?? null} onChange={v => onLog(today, { mucus: v })} iso={today} collapsedDefault/>;
      case 'lh':
        return <LhPicker value={entry?.lh ?? null} onChange={v => onLog(today, { lh: v })} compact/>;
      case 'sex':
        return <SexControl data={entry} iso={today} onLog={onLog}
          onScrollToEc={() => onOpenTab(dayTabForControl('sex'))}/>;
      case 'symptoms':
        return <QuickSymptoms iso={today} levels={symptomLevels} onSymptom={onSymptom}
          ids={topSymptomIds(a, enabledSymptoms || DEFAULT_ENABLED_SYMPTOMS)}/>;
      case 'drsp':
        return (
          <>
            <button type="button" className="btn btn-ghost" style={{ width: '100%' }}
              onClick={() => onOpenTab(dayTabForControl('drsp'))}>
              {t('fastLog.drsp.goToFormButton')}
            </button>
            {profile?.drspPromptSince && (
              <p className="quicklog-note">
                {t('fastLog.drsp.autoStartNote')}
              </p>
            )}
          </>
        );
      // Added 2026-09-07 (task 29 — adolescent minimum-viable default). PainCard is reused
      // directly, exactly the way PbacCard/BBTField/MucusPicker/LhPicker already are: it carries
      // its own internal title in addition to this Block's row label (PbacCard already does the
      // same, see the fastLog.controlLabel comment above) rather than a stripped-down duplicate.
      case 'pain':
        return <PainCard iso={today} data={entry} onLog={onLog}/>;
      // The same EnergyPicker as the day sheet's energy row (components.jsx), so the field shows one
      // control wherever she logs it; a re-tap clears, as there.
      case 'energy':
        return <EnergyPicker value={entry?.energy ?? null} onChange={v => onLog(today, { energy: entry?.energy === v ? null : v })}/>;
      default:
        return null;
    }
  };

  return (
    <section className="quicklog-panel" aria-label={t('fastLog.pill.title')}>
      <div className="quicklog-head">
        <h3 className="quicklog-title">{t('fastLog.pill.title')}</h3>
        <span className="quicklog-saves">{t('fastLog.sheet.saveOnTapNote')}</span>
      </div>

      {controls.map(id => <Block key={id} label={t(CONTROL_LABEL_KEYS[id])}>{render(id)}</Block>)}

      {/* Legacy-user footer (2026-08-16). Shown until her first log through this panel
          (seenTours.fastLogSetup, 2026-11-26); «پروفایل من» stays reachable from Settings and the
          notification centre's profile card. Only for users who predate the profile object —
          needsProfileSetup() is `profile == null`, which is also what keeps this off under
          decoy; see its comment. Placed at the BOTTOM on purpose: she came here to log
          something, and a setup prompt above the controls would make a daily action wait on an
          explanation she may have already read.

          The goal sentence is the honest part. Everything else here traces to something she
          really chose, but BBT and mucus are a genuine daily obligation she acquired by picking
          one word in an old settings screen, long before onboarding asked about daily temping.
          Naming the source beats both showing them mutely and withholding the two inputs her own
          stated goal depends on.

          NOT-YET-NATIVE-SPEAKER-REVIEWED — see the clinical-copy review list. */}
      {setupNeeded && (
        <div className="quicklog-setup">
          <div className="quicklog-setup-title">{t('fastLog.setup.title')}</div>
          <p className="quicklog-setup-text">
            {t('fastLog.setup.text')}
            {goalLabel ? t('fastLog.setup.goalSuffix', { goal: goalLabel }) : ''}
          </p>
          <button type="button" className="btn btn-ghost" style={{ width: '100%' }} onClick={onOpenProfile}>
            {t('fastLog.setup.button')}
          </button>
        </div>
      )}
    </section>
  );
}

export { FastLogPanel };
