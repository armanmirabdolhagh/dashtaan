import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { StillCharacter } from '../CharacterFigure.jsx';
import { addISO, diff, fmtDate, hijri, isRtl, jalali, toLocaleDigits } from '../format.js';
import { datesInYear } from '../date-core.js';
import { cycleRowsFromStarts, mrsScoreFor } from '../engine.js';
import { IcoBell, IcoBleeding, IcoBolt, IcoChevronLeft, IcoInfo, IcoInsight, IcoOvulation, IcoPms, IcoSearch, IcoTrash } from '../icons.jsx';
import { PbacScoreBar } from '../components.jsx';
import { PhaseChip, VisitBrief, generateYearMedicalBrief } from '../deferredPanels.jsx';
import { CycleAnalysis } from './CycleAnalysis.jsx';
import { symptomLabel } from '../symptoms.jsx';
import { t } from '../i18n.js';
import { MRS_DOMAIN_LABELS } from '../MrsSettings.jsx';
import { fertilityHelpNote } from '../profileControls.js';
import { claimablePhase, currentFertileWindow, fertileTintApplies, measuredIrregularity } from '../forecast.js';
import { isNoteDismissed } from '../noteDismissals.js';
import { askConfirm } from '../ConfirmDialog.jsx';
import { usualPmsSymptomIds } from '../notifications.js';

// One-shot scroll-into-view flag for the Years Reports stack's entrance animation. The section
// sits below the fold, so a mount-time animation would already be over by the time it's seen —
// this fires the reveal only once the section is actually scrolled into view, then disconnects.
// The reveal's travel/duration are fixed CSS values (see `.yr-card` in index.css); an earlier
// version scaled them by measured scroll velocity, but that was ~30 lines of listener + math to
// vary the motion by a few px / a tenth of a second — imperceptible, so it was removed. Falls
// back to "already in view" if IntersectionObserver is unavailable (very old WebViews).
function useScrollReveal(threshold=0.15){
  const ref=useRef(null);
  const [inView,setInView]=useState(false);
  useEffect(()=>{
    if(inView) return;
    const el=ref.current;
    if(!el) return;
    if(typeof IntersectionObserver==='undefined'){setInView(true);return;}
    const obs=new IntersectionObserver(([entry])=>{
      if(entry.isIntersecting){setInView(true);obs.disconnect();}
    },{threshold});
    obs.observe(el);
    return ()=>obs.disconnect();
  },[inView,threshold]);
  return [ref,inView];
}

// One length in a history row, in words (2026-12-25). It was an outline drop for the cycle and a filled
// one for the period, and a third number under the luteal icon that was only cycle minus period: 27 to
// 30 "luteal" days, where the real phase is about two weeks. Nothing measures it per past cycle here.
function HistStat({ label, value }) {
  return <span className="hist-stat">{label} <b>{value}</b></span>;
}

// Plain down-chevron for the history accordion. Deliberately NOT icons.jsx's IcoDown — that
// icon draws a line-into-tray (a download glyph), which read as "tap to download" here instead
// of "tap to expand". A bare chevron has no such collision.
function Chevron({size=16,...p}){
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" {...p}>
      <polyline points="6 9 12 15 18 9"/>
    </svg>
  );
}

// One "file" card, using the reference SVG at its NATURAL aspect ratio (295x181) instead of
// stretched into a short band — the earlier attempt forced the shape into a ~46px-tall strip,
// which squeezed the notch curve (spanning nearly the full 181px source height) into what read
// as a stray diagonal line, and its year label got squashed along with it. Every year — back
// tabs and the front/active one alike — renders this exact same full card; what makes a "back"
// entry look like a thin peeking sliver is purely that a later (frontmost) card overlaps and
// hides most of it, the same way real stacked file folders work. That also makes the year
// labels legible again (they sit inside the un-squeezed raised-tab corner, at real size) and
// keeps every card's notch edge visually continuous with the ones behind it, since they're all
// literally the same shape just offset vertically.
// The source path draws the tab at the top-LEFT; mirrored horizontally (`scaleX(-1)`) so it
// reads on the trailing (right) edge for this RTL/Persian app — label + content are separate
// (unmirrored) layers on top, so only the background silhouette flips, not the text.
const FILE_TAB_PATH="M0.5 166.5V14.5C0.5 6.76801 6.76801 0.5 14.5 0.5H86.4651C91.5821 0.5 96.2914 3.29159 98.7472 7.78062L113.78 35.2589C116.236 39.7479 120.945 42.5395 126.062 42.5395H280.5C288.232 42.5395 294.5 48.8075 294.5 56.5395V166.5C294.5 174.232 288.232 180.5 280.5 180.5H14.5C6.76801 180.5 0.5 174.232 0.5 166.5Z";
function FileCard({year,active,onClick,children}){
  // Back (inactive) cards: no real content, so the SVG can render at its natural aspect ratio
  // (height:auto) — completely undistorted. The active/front card DOES need to fit real content
  // (facts + a button), which is usually taller than the natural aspect, so its SVG instead fills
  // a content-sized wrapper via preserveAspectRatio="none". That still stretches the shape, but
  // only vertically-elongating a card that's already TALLER than natural — a gentle stretch, not
  // the earlier bug's brutal squeeze of a full-height feature into a sliver, so it stays legible.
  const flip = isRtl() ? 'scaleX(-1)' : 'none';
  if(!active){
    return (
      <button type="button" onClick={onClick} aria-label={t('insights.annualReports.viewYearAria', { year: toLocaleDigits(year) })}
        style={{display:'block',width:'100%',position:'relative',border:'none',background:'none',
          padding:0,margin:0,cursor:'pointer',textAlign:'inherit',fontFamily:'inherit'}}>
        <svg viewBox="0 0 295 181" style={{display:'block',width:'100%',height:'auto',transform:flip}} aria-hidden="true">
          <path d={FILE_TAB_PATH} fill="var(--surface)" stroke="var(--line)" strokeWidth={1}/>
        </svg>
        <span style={{position:'absolute',insetInlineStart:16,top:8,zIndex:1,
          fontSize:11,lineHeight:'14px',fontWeight:400,color:'var(--text-dim)',fontFamily:'inherit'}}>
          {toLocaleDigits(year)}
        </span>
      </button>
    );
  }
  return (
    <div style={{position:'relative',minHeight:190}}>
      <svg viewBox="0 0 295 181" preserveAspectRatio="none" aria-hidden="true"
        style={{position:'absolute',inset:0,width:'100%',height:'100%',transform:flip}}>
        <path d={FILE_TAB_PATH} fill="var(--surface)" stroke="var(--text)" strokeWidth={1} vectorEffect="non-scaling-stroke"/>
      </svg>
      <span style={{position:'absolute',insetInlineStart:16,top:18,zIndex:1,
        fontSize:14,lineHeight:'18px',fontWeight:700,color:'var(--text)',fontFamily:'inherit'}}>
        {toLocaleDigits(year)}
      </span>
      <div style={{position:'relative',zIndex:1,padding:'70px 18px 16px'}}>
        {children}
      </div>
    </div>
  );
}

// engine.js's calendar branch: under 4 complete cycles the confidence is 45 or 60 and rises with
// each one, so this is where adding remembered earlier periods actually moves it.
const CONF_FEW_CYCLES = 4;

function Insights({a,days,today,profile,trackingGoal,onTabSwitch,calSystem,drspEnabled,mrsAssessments,onAckCoOccurrence,enabledTabs,rawDays,isDecoy,onDeleteDays,onLogDay,ping,noteDismissedFor,onDismissNote,analysisOpen,onOpenAnalysis,onCloseAnalysis,onOpenWikiSearch=null}){
  // Share-message trigger/drawer — moved off this page entirely on 2026-08-09, to a permanent
  // inline section at the bottom of the Calendar tab (Calendar.jsx). See ShareMessage's own
  // comment in components.jsx for the full placement history before changing this again.
  const [confOpen,setConfOpen]=useState(false); // inline expand for "what does this confidence % mean" — same collapsed-by-default pattern as DischargeSelfCheck
  const fertility=fertilityHelpNote({profile,trackingGoal,a,today});
  // «تأیید و بستن» closes a note until her next period starts — see
  // noteDismissals.js. `closedNow` hides it on the tap itself even where no onDismissNote is wired
  // (a standalone mount in a test); App's persisted map is what keeps it closed across app opens.
  const [closedNow,setClosedNow]=useState({});
  const isClosed=id=>!!closedNow[id]||isNoteDismissed(noteDismissedFor,id,a.lastStart);
  const closeNote=id=>{ setClosedNow(c=>({...c,[id]:true})); if(onDismissNote) onDismissNote(id); };
  // The co-occurrence note is keyed by its AXIS SET, the same key notifications.js re-arms on: two
  // axes becoming three re-opens it this cycle, exactly when the day-0/3/7 alert starts again.
  const coNoteId=a.clinicalCoOccurrence?`coOccurrence:${a.clinicalCoOccurrence.axes.join('+')}`:'coOccurrence';
  // «تحلیل کامل سیکل» (2026-10-16): a page of its own, opened by the red button under the summary
  // tiles. It replaced a collapsed disclosure card. App owns the open flag so the phone back button
  // closes it (openSubPage / popstate); a standalone mount (a test) without those props falls back
  // to local state, same shape as `closedNow` above.
  const [analysisLocal,setAnalysisLocal]=useState(false);
  const analysisControlled=typeof onOpenAnalysis==='function';
  const analysisShown=analysisControlled?!!analysisOpen:analysisLocal;
  // The page opens at its top, and closing it returns her to where the button was rather than to
  // wherever the longer analysis page had been scrolled.
  // The page scrolls on <body> in the installed app (html/body are height:100%) and on the document
  // element elsewhere, so both are read and written; writing a non-scrolling one is a no-op.
  const savedScrollRef=useRef(0);
  const openAnalysis=()=>{ savedScrollRef.current=Math.max(document.scrollingElement?.scrollTop||0, document.body?.scrollTop||0); if(analysisControlled) onOpenAnalysis(); else setAnalysisLocal(true); };
  const closeAnalysis=()=>{ if(analysisControlled&&typeof onCloseAnalysis==='function') onCloseAnalysis(); else setAnalysisLocal(false); };
  const wasShownRef=useRef(analysisShown);
  useLayoutEffect(()=>{
    if(wasShownRef.current===analysisShown) return;
    wasShownRef.current=analysisShown;
    const top=analysisShown?0:savedScrollRef.current;
    [document.scrollingElement, document.body].forEach(el=>{ if(el) el.scrollTop=top; });
  },[analysisShown]);
  const [openHist,setOpenHist]=useState({}); // per-history-row expand state, keyed by h.start
  // Phase 2 (year picker + per-year doctor report) — additive, reuses the existing VisitBrief
  // drawer (in-app, copy-to-clipboard, no file write — same privacy pattern the app's regular
  // "همراه ویزیت" report already follows) instead of introducing a new export path.
  const [selYear,setSelYear]=useState(null);
  const [yearBrief,setYearBrief]=useState(null);
  const [yearBriefOpen,setYearBriefOpen]=useState(false);
  // Called unconditionally here (not inside the "Years Reports" section's conditional render
  // below) — calling a hook inside an `availYears.length>0 && (()=>{...})()` block would skip it
  // entirely whenever that condition is false, violating Rules of Hooks the moment a user with no
  // data yet logs their first period and the condition flips true mid-session.
  const [yrRevealRef,yrRevealed]=useScrollReveal();
  // Cycle-history disclosure (2026-09-20, test-user report). Declared HERE with the other hooks,
  // above the `!a.hasData` early return — a useState beside the list it controls would sit after
  // that return and be skipped on the render where a second period first appears, which is the
  // Rules-of-Hooks trap the comment above already documents for useScrollReveal.
  const [histExpanded,setHistExpanded]=useState(false);

  if(!a.hasData||a.periodsCount<2)return(
    <section className="card">
      {/* She is thinking too: not enough data yet (2026-11-23). Decorative; she never reads her data here. */}
      <div className="insights-empty-row">
        <div className="insights-empty-text">
          <div className="eyebrow" role="heading" aria-level="2"><IcoInsight size={14}/>{t('insights.empty.eyebrow')}</div>
          <div className="empty" style={{paddingBottom:8}}>{t('insights.empty.body')}</div>
        </div>
        <StillCharacter look="thinking" className="insights-empty-figure"/>
      </div>
      <div style={{height:12}}/>
      <button className="btn btn-ghost" onClick={()=>onTabSwitch('calendar')}>{t('insights.empty.goToCalendar')}</button>
    </section>
  );
  if(analysisShown) return <CycleAnalysis a={a} days={days} calSystem={calSystem} drspEnabled={drspEnabled} onBack={closeAnalysis} onLogDay={onLogDay}/>;
  // Cycle history, newest first. The hard .slice(0,6) that used to be here is gone: six rows
  // (each of which can expand into its own symptom+note block) pushed the annual-report section
  // clean off the first screenful, and the sixth-most-recent cycle is not what anyone opens this
  // tab for. Three by default, everything else behind «نمایش بیشتر» — and "everything else" is
  // now genuinely everything, not a second, higher cap: the old 6 silently discarded older
  // cycles with nothing on screen saying so, which is the worse half of the same bug.
  const HIST_COLLAPSED_COUNT=3;
  // Each row carries ITS OWN cycle length (null while running) — see cycleRowsFromStarts.
  const cycleRows=cycleRowsFromStarts(a.starts, a.lens);
  const histAll=cycleRows.map(r=>({start:r.start,len:r.periodLen??'?',cycleLen:r.cycleLen})).reverse();
  const histList=histExpanded?histAll:histAll.slice(0,HIST_COLLAPSED_COUNT);
  const histHidden=histAll.length-histList.length;

  // Year picker + per-year doctor report — groups every logged period by calendar year (in the
  // active calSystem), not just the last 6 shown above.
  // Hijri branch added 2026-09-24: it used to fall through to Jalali, so a Hijri user's year cards
  // read «1405» where her calendar says 1448. The per-year delete uses this same function, so what a
  // card is labelled and what its trashcan removes still cannot disagree.
  const yearOf=iso=>{
    if(calSystem==='gregorian')return +iso.slice(0,4);
    const [gy,gm,gd]=iso.split('-').map(Number);
    if(calSystem==='hijri'){ const h=hijri.g2h(gy,gm,gd); if(h) return h[0]; }
    return jalali.g2j(gy,gm,gd)[0];
  };
  const yearCycles=a.starts.map((s,i)=>({start:s,len:typeof a.lens?.[i]==='number'?a.lens[i]:null,cycleLen:i>0?diff(a.starts[i-1],s):null,year:yearOf(s)}));
  const availYears=[...new Set(yearCycles.map(c=>c.year))].sort((x,y)=>y-x);
  const activeYear=selYear!=null?selYear:availYears[0];
  // Per-year doctor report — reuses the exact same priority logic as the "سه سوال از پزشک" brief
  // in DataTab (severe pain / prolonged bleeding / irregularity / unexplained spotting), scoped to
  // just this calendar year's cycles instead of the whole logged history. See
  // generateYearMedicalBrief in components.jsx.
  function buildYearBrief(year){
    return generateYearMedicalBrief(a, days, year, yearOf, calSystem, today);
  }

  // Per-year delete (decision D4, 2026-09-07 — the maintainers: "a trashcan on the تحلیل section's year
  // files so a user can delete an entire year"). Four decisions are baked in here, each of which
  // could reasonably have gone the other way, so they are stated rather than left to be inferred:
  //
  // 1. IT COUNTS `rawDays`, NOT `days`. Everywhere else in this file reads the decoyed view on
  //    purpose; here that would be a lie in the one place a number has to be exact — `displayDays`
  //    strips fields, never whole days, but relying on that equivalence is precisely the kind of
  //    incidental truth that stops being true. The confirm must name what will ACTUALLY be removed.
  //    `rawDays` falls back to `days` so a caller that does not pass it still counts something real.
  // 2. ABSENT UNDER DECOY, and the real guard is in App.jsx's deleteDays, not here. Two reasons,
  //    and the second is the one that decides it: a delete from the decoy view destroys hidden
  //    fields the person doing it cannot see, unrecoverably; and under coercion this would be a
  //    bulk-destroy button in the hands of whoever holds the phone. Absence is a cost — this app
  //    treats "a blank-looking app is itself a tell" seriously — but one missing icon on a year
  //    card is a far smaller tell than a real year of history being destroyable from the fake one.
  // 3. NO FORCED EXPORT FIRST, deliberately, though it is the obvious "safe" design. A woman
  //    deleting a year is frequently deleting it BECAUSE she does not want it to exist; prompting
  //    her to write it to a file first is the opposite of what she asked for, and under this threat
  //    model an unexpected backup file is its own exposure. The confirm names the exact day count
  //    instead, which is the information she needs to not do it by accident.
  // 4. IRREVERSIBLE AND SAID SO. There is no undo, and the copy says there is no undo. The
  //    tombstones App.jsx writes exist so a later merge-import cannot quietly resurrect the year —
  //    they are not an undo, they are the opposite.
  function deleteYearButton(year){
    if(isDecoy) return null;
    if(typeof onDeleteDays!=='function') return null; // absent prop -> absent control, never a dead button
    const isos=datesInYear(rawDays||days, year, yearOf);
    if(!isos.length) return null;
    const label=t('insights.annualReports.deleteYearAria',{year});
    return (
      <button type="button" className="btn btn-ghost btn-sm year-delete-btn" aria-label={label} title={label}
        style={{width:'auto',padding:'8px 12px',color:'var(--danger, var(--text-dim))'}}
        onClick={async()=>{
          const ok=await askConfirm(t('insights.annualReports.deleteYearConfirm',{year, count:isos.length}),{confirmLabel:label, cancelLabel:t('lockSettings.panel.cancelButton'), danger:true});
          if(!ok) return;
          const n=onDeleteDays(isos);
          // Report what happened rather than what was asked for — 0 is a real answer (the decoy
          // guard refused, or the days moved under us) and must never render as success.
          ping(n>0 ? t('insights.annualReports.deleteYearDone',{year, count:n})
                   : t('insights.annualReports.deleteYearNothing'));
          if(n>0) setSelYear(null); // the deleted year may no longer exist; fall back to the newest
        }}>
        <IcoTrash size={16}/>
      </button>
    );
  }

  // "Your Cycle" summary — the design Figma "Your Cycle" screen. Derives everything from the
  // same `a`/`days` data every other Insights card already uses.
  // 2026-10-02 (gynecologist case review): no ovulation day once her period has been absent ~3
  // months (it read «روز ۱۰۷»), and an unconfirmed one reads «حدود روز …» rather than as measured.
  // No ovulation day on an intact hormonal method (a.contraception): there is no ovulation to
  // estimate (case 18, 2026-10-03).
  // Also none while pregnant or postpartum (case 21), and none that falls inside her own period
  // length (day 6 of a 6-day period, case 24): the calendar estimate cannot be right there (2026-10-04).
  // And none on a late injection (2026-10-06): the fertile window is withdrawn there (case 25), so a
  // day for ovulation is the same claim. ovDay is the ONE ovulation day this tab may show; the
  // summary tile reads it.
  const ovDayRaw = (a.ovulation && !a.noPeriodNote && !a.contraception && !a.predictionsSuspended && !a.injectableLate) ? diff(a.lastStart, a.ovulation) + 1 : null;
  const ovDay = ovDayRaw != null && ovDayRaw > a.periodLength ? ovDayRaw : null;
  const len=a.cycleLength, day=Math.min(a.cycleDay,len+7);
  const pct=v=>Math.max(0,Math.min(100,(v/len)*100));
  const periodW=pct(a.periodLength);
  // Through currentFertileWindow (forecast.js) so the gauge and the calendar grid show the SAME
  // window — including the open-ended one while ovulation is unconfirmed (2026-09-25).
  // 2026-10-08: the gauge draws the LIKELY days solid and a conservative window's unconfirmed tail
  // hatched — the same split the calendar draws solid/dashed.
  const fWin = currentFertileWindow(a) || { start: a.fertileStart, end: a.fertileEnd, estimateEnd: a.fertileEnd, unconfirmed: false };
  // No window at all while the injection is late (forecast.js fertileTintApplies, 2026-12-10, pre-review C3):
  // the gauge and the calendar grid show the same window, and here that is none.
  const fertileTint = fertileTintApplies(a);
  const fStartDay = Math.max(1, diff(a.lastStart, fWin.start) + 1);
  const fEndDay = Math.max(1, diff(a.lastStart, fWin.end) + 1);
  // Solid up to the day before the hatched part starts; for a calendar-basis window that is
  // nothing, and the whole window is hatched (forecast.js currentFertileWindow, `unconfirmedFrom`).
  const wholeUnconfirmed = fWin.unconfirmed && fWin.unconfirmedFrom === fWin.start;
  const fSolidEndDay = fWin.unconfirmed ? Math.max(1, diff(a.lastStart, fWin.unconfirmedFrom)) : fEndDay;
  const fStart = pct(fStartDay);
  const fW = (!fertileTint || wholeUnconfirmed) ? 0 : pct(fSolidEndDay) - fStart;
  const fOpenStart = wholeUnconfirmed ? fStart : pct(fSolidEndDay);
  const fOpenW = (fertileTint && fWin.unconfirmed) ? pct(fEndDay) - fOpenStart : 0;
  const pmsStartDay=len-a.pmsDays;
  const pmsW=pct(len)-pct(pmsStartDay);
  const todayPct=pct(Math.min(day,len));
  const ticks=[1,len]; // first and last day only (2026-10-09, Figma reference)
  const confClass=a.confidence>=80?'conf-high':a.confidence>=60?'conf-mid':'conf-low';
  // Confidence explainer — honest, non-diagnostic paraphrase of the actual branching in
  // engine.js's confidence calc (contraception → calendar-only cap; confirmed thermal
  // shift → highest tier; highly irregular + no confirmed ovulation → lowest tier; otherwise
  // graded by logged cycle-history count and its own variance). Deliberately does NOT expose
  // the raw magic numbers (92/86/74/60/50/45/40/25 etc.) — those are hand-tuned and explicitly
  // documented in AGENTS.md as "NONE validated against real outcomes", so presenting them to a
  // user as if they were calibrated thresholds would overstate the app's own certainty.
  const confReasonKey = a.contraception
    ? 'insights.confidence.hormonal'
    : (a.justStoppedContraception && !a.isOvulationConfirmed)
    // justStoppedContraception (added 2026-08-02): unlike the contraception branch above, this
    // one DOES resolve to the high-confidence branch the moment a real shift is confirmed — see
    // engine.js's confidence calc — so the copy here is deliberately "for now," not "stays capped."
    ? 'insights.confidence.contraStopped'
    : (a.emergencyContraceptionActive && !a.isOvulationConfirmed)
    // emergencyContraceptionActive (added 2026-08-02): same "for now" shape as justStoppedContraception
    // — a confirmed shift resolves this immediately (see engine.js's confidence calc).
    ? 'insights.confidence.emergency'
    : (a.missedDoseActive && a.missedDoseManuallyActive && !a.isOvulationConfirmed)
    // missedDoseActive (added 2026-08-02): same "for now" shape — she hasn't stopped the method
    // (contraceptionState is untouched), so this is deliberately worded as a gap, not a stop.
    ? 'insights.confidence.missedDose'
    : (a.missedDoseActive && !a.missedDoseManuallyActive && !a.isOvulationConfirmed)
    // Injectable's automatic path (added 2026-08-06, see engine.js's INJECTABLE_LATE_THRESHOLD_DAYS):
    // missedDoseActive can now be true from the recorded shot date alone, with nothing manually
    // logged — split out from the branch above because "یادت رفته" (you forgot) would be an
    // unearned, presumptuous claim here; she may not have forgotten anything, the date is just past
    // CDC's no-backup-needed window.
    ? 'insights.confidence.depoOverdue'
    : (a.isOvulationConfirmed && a.mucusCorroboratesShift===true)
    // mucusCorroboratesShift (task 13, added 2026-09-06): the Sensiplan double-check — peak-type
    // mucus agreeing with the BBT-confirmed shift, within its own corroboration window. Split out
    // from the plain isOvulationConfirmed branch below because it is genuinely MORE reassuring
    // (two independent signals agreeing, not just one), not the same claim with extra words.
    ? 'insights.confidence.mucusCorroborates'
    : (a.isOvulationConfirmed && a.mucusCorroboratesShift===false)
    // Disagreement is reported honestly, never as an error or a diagnosis — it can mean the mucus
    // observation was mistimed, or is genuinely informative about the cycle; either way it's a
    // reason to keep logging both signals, not a reason to distrust the shift outright.
    ? 'insights.confidence.mucusDisagrees'
    : a.isOvulationConfirmed
    ? 'insights.confidence.bbtShift'
    : measuredIrregularity(a) // the copy says recent cycles "fluctuated"; a self-report alone did not (2026-12-16)
    ? 'insights.confidence.irregular'
    : 'insights.confidence.default';
  const confReason = t(confReasonKey);
  // «ثبت پریودهای قبلی» (2026-11-24, from Lunavi's "log past periods to improve"): only when the
  // reason she is reading is the plain history one (no method, no confirmed shift, not highly
  // irregular) AND she has fewer than CONF_FEW_CYCLES complete cycles, the band where engine.js's
  // calendar branch scores 45/60 and each earlier cycle she remembers moves it. Keyed on the reason
  // KEY, never on the rendered sentence. Irregular cycles get no button on purpose: that reason is
  // about her body, not missing data, and a button would imply logging fixes it.
  const completedCycleCount = (a.cycleHistory || []).filter(c => c && c.cycleLen != null).length;
  const confAddPastPeriods = confReasonKey === 'insights.confidence.default'
    && completedCycleCount < CONF_FEW_CYCLES && !a.predictionsSuspended && !!onTabSwitch;
  // Shown only when BBT logging could actually move the number (i.e. not already confirmed via
  // a thermal shift, and not on hormonal contraception where BBT won't reveal ovulation anyway)
  // — matches the real branch structure above instead of being a blanket tip everyone sees.
  // `|| a.missedDoseActive` (added 2026-08-02): missedDoseActive is the one case where
  // `a.contraception` is true but BBT logging is still exactly the useful thing — same reasoning
  // as engine.js deliberately NOT suppressing lowAdherence during this window. Without this, the
  // tip would silently disappear for the one contraception-adjacent state where it matters most.
  const confBbtTip = ((!a.contraception || a.missedDoseActive) && !a.isOvulationConfirmed);
  // Period intensity = the TYPICAL per-day flow (mean tier, rounded) across this period's
  // logged days — deliberately NOT the single heaviest day. Clinically, menstrual heaviness
  // is a cumulative/rate property: FIGO volume (5–80mL normal) is summed over the whole
  // period, and the validated self-report instrument (PBAC) scores every day and adds them —
  // there is no clinical method that characterizes a period by its worst single day. Flow
  // naturally peaks in the first ~3 days then tapers (Dasharathy 2012), so a period heavy on
  // day 1–2 and light after is the NORMAL shape, not a "heavy period" — taking the max tier
  // would inflate it into an alarming label. Total burden is already conveyed separately by
  // طول قاعدگی (duration), so this axis is the per-day flow character: the mean of logged
  // tiers, which uses every day and can't be flipped by one outlier day. (Averaging ordinal
  // tiers is a display heuristic, not a volume claim — no mL threshold is invented, matching
  // AGENTS.md's aversion to unvalidated magic numbers.) See docs/MENSTRUAL_SCIENCE_REFERENCES.md.
  const FLOW_LEVEL = { spotting: 1, light: 2, medium: 3, heavy: 4 };
  const FLOW_LABEL = { 1: t('insights.flow.spotting'), 2: t('insights.flow.light'), 3: t('insights.flow.medium'), 4: t('insights.flow.heavy') };
  const flowTiers = [];
  for (let i = 0; i < a.periodLength; i++) {
    const f = days[addISO(a.lastStart, i)]?.flow;
    if (f && FLOW_LEVEL[f]) flowTiers.push(FLOW_LEVEL[f]);
  }
  // Not when her latest bleed is the one that ended a pregnancy: it is not a period (2026-10-04).
  const latestIsPregnancyEnd = (a.pregnancyEndBleedStarts || []).includes(a.lastStart);
  const periodIntensity = flowTiers.length && !latestIsPregnancyEnd
    ? FLOW_LABEL[Math.round(flowTiers.reduce((s, t) => s + t, 0) / flowTiers.length)]
    : '—';

  return(
    <div className="insights-page">
      <div className="cycle-page-title" role="heading" aria-level="1">{t('insights.hero.title')}</div>

      {/* «سؤال داری؟» (2026-11-01, plan step 3, a deliberate product decision of place): the one way into the
          wiki (the tab was removed 2026-11-03; while it existed this box was hidden whenever the tab was
          on, which left a blank gap). Never under decoy (App.jsx passes no opener).
          It must read as a SEARCH FIELD at a glance (2026-11-01: the first version, a grey
          bar with the question inside it, did not): the question is a heading above, the field is
          an empty-looking box with the magnifier at its start, and the placeholder starts with the
          verb and gives a real query that finds the right article first (one example: two were cut off at 390px). It is a
          button, not an input: it opens the wiki page with the caret already in the real box. */}
      {onOpenWikiSearch && (
        <section className="wiki-entry" aria-label={t('wikiEntry.insights.title')}>
          <div className="wiki-entry-title" role="heading" aria-level="2">{t('wikiEntry.insights.title')}</div>
          <button type="button" className="wiki-entry-search" onClick={onOpenWikiSearch}>
            <IcoSearch size={18} aria-hidden="true" className="wiki-entry-icon"/>
            <span className="wiki-entry-placeholder">{t('wikiEntry.insights.placeholder')}</span>
          </button>
        </section>
      )}

      <div className="cycle-chip-row">
        <div className="cycle-chip"><div className="cycle-chip-val num">{t('insights.hero.daysUnit', { count: a.periodLength })}</div><div className="cycle-chip-label">{t('insights.hero.periodLengthLabel')}</div></div>
        <div className="cycle-chip"><div className="cycle-chip-val num">{t('insights.hero.daysUnit', { count: a.cycleLength })}</div><div className="cycle-chip-label">{t('insights.hero.cycleLengthLabel')}</div></div>
      </div>

      <section className="card cycle-card">
        <div className="cycle-card-head">
          {claimablePhase(a) && <PhaseChip phase={claimablePhase(a)} usualSymptoms={usualPmsSymptomIds(a).map(symptomLabel)}/>}
          <button type="button" className={`conf-badge conf-badge-btn ${confClass}`} aria-expanded={confOpen} onClick={()=>setConfOpen(o=>!o)}>
            {t('insights.confidence.badge', { confidence: toLocaleDigits(a.confidence) })} <span className="conf-badge-q">{isRtl()?'\u061F':'?'}</span>
          </button>
        </div>
        {confOpen && (
          <div className="conf-explain">
            <b>{t('insights.confidence.whatIsTitle')}</b> {t('insights.confidence.whatIsBody')}
            <br/>{confReason}
            <br/>{t('insights.confidence.strictNote')}
            {confBbtTip && <><br/>{t('insights.confidence.bbtTip')}</>}
            {confAddPastPeriods && (
              <div className="conf-past-periods">
                <p>{t('insights.confidence.pastPeriods.hint')}</p>
                <button type="button" className="btn btn-ghost btn-sm" style={{width:'auto'}} onClick={()=>onTabSwitch('calendar')}>{t('insights.confidence.pastPeriods.action')}</button>
              </div>
            )}
          </div>
        )}

        <div className="track-wrap">
          <div className="track-row">
            <div className="caret" style={{insetInlineStart:todayPct+'%'}}>
              <span className="caret-num num">{toLocaleDigits(Math.min(day,len))}</span>
              <span className="caret-line"/>
            </div>
            <div className="track">
              <div className="seg seg-period" style={{insetInlineStart:0,width:periodW+'%'}}/>
              <div className="seg seg-pms" style={{insetInlineStart:pct(pmsStartDay)+'%',width:Math.max(0,pmsW)+'%'}}/>
              {fertileTint && <div className="seg seg-fertile" style={{insetInlineStart:fStart+'%',width:Math.max(0,fW)+'%'}}/>}
              {fOpenW>0 && <div className="seg seg-fertile-open" style={{insetInlineStart:fOpenStart+'%',width:fOpenW+'%'}}/>}
            </div>
          </div>
          <div className="ticks">
            {ticks.map((tick,i)=><span key={i} className="tick num" style={{insetInlineStart:pct(tick)+'%'}}>{toLocaleDigits(tick)}</span>)}
          </div>
        </div>

        <div className="legend">
          <span className="legend-dots">
            {/* In the bar's own order, so the key reads along with it. */}
            <span><i className="dot dot-period"/>{t('insights.legend.period')}</span>
            {fertileTint && <span><i className="dot dot-fertile"/>{t('insights.legend.fertile')}</span>}
            {fOpenW>0 && <span><i className="dot dot-fertile-open"/>{t('insights.legend.fertileOpen')}</span>}
            <span><i className="dot dot-pms"/>{t('calendar.legend.pms')}</span>
            <span><i className="dot dot-today"/>{t('insights.legend.today')}</span>
          </span>
        </div>
      </section>

      <div className="cycle-summary-title">{t('insights.summary.title')}</div>
      {/* Label + icon on top, value below (2026-09-27, matched to the Figma reference). */}
      <div className="cycle-tiles">
        {[
          { key: 'intensity', Icon: IcoBleeding, color: 'var(--signal)', label: t('insights.summary.periodIntensityLabel'), value: periodIntensity, numeric: false },
          { key: 'pms', Icon: IcoPms, color: 'var(--pms-color)', label: t('insights.summary.pmsWindowLabel'), value: t('insights.hero.daysUnit', { count: a.pmsDays }), numeric: true },
          { key: 'ovulation', Icon: IcoOvulation, color: 'var(--ovulation)', label: t('insights.summary.ovDayLabel'), value: ovDay==null ? t('insights.summary.ovDayUnknown') : a.isOvulationConfirmed ? t('insights.summary.ovDayVal', { day: toLocaleDigits(ovDay) }) : t('insights.summary.ovDayApprox', { day: ovDay }), numeric: true },
          { key: 'luteal', Icon: IcoBolt, color: 'var(--pms-color)', label: t('insights.summary.lutealPhaseLabel'), value: a.lutealSamples > 0 ? t('insights.hero.daysUnit', { count: a.avgLuteal }) : '—', numeric: true },
        ].map(({ key, Icon, color, label, value, numeric }) => (
          <div className="cycle-tile" key={key}>
            <div className="cycle-tile-head"><Icon size={22} color={color}/><span className="cycle-tile-label">{label}</span></div>
            <div className={numeric ? 'cycle-tile-val num' : 'cycle-tile-val'}>{value}</div>
          </div>
        ))}
      </div>

      <button type="button" className="full-analysis-btn" onClick={openAnalysis}>
        <span>{t('insights.fullAnalysis.title')}</span>
        <IcoChevronLeft size={20} aria-hidden="true" className="full-analysis-chev"/>
      </button>

      {/* Hot-flash gentle note — kept outside the "full analysis" disclosure and visible by
          default: this is a one-time, time-relevant nudge (dismiss once, gone this session),
          not reference material someone would want to dig for. Restyled flat (plain thin
          outline, no colored side-stripe) to match the design minimal language instead of the
          old tinted-border treatment. */}
      {/* Branches on hotFlashNote's value (added 2026-07-30 — see engine.js's routing comment on
          hotFlashNote): 'general' keeps the original possible-POI framing; 'perimenopause' (only
          reachable when the user has self-reported the Settings-drawer perimenopause toggle) gets
          a reframed, less alarming variant, since non-cyclic hot flashes are expected in that life
          stage rather than a possible early-warning sign. Same non-diagnostic bar either way — this
          is a label change on the same note, not a new clinical claim. NOT-YET-NATIVE-SPEAKER/
          CLINICIAN-REVIEWED, same as the 'general' copy already on AGENTS.md's blocked list. */}
      {/* 2026-09-30: not beside the menopausal-transition card, which already names non-cyclic hot
          flushes — the 'general' copy's «common before periods» framing is wrong for that user. */}
      {a.hotFlashNote && !isClosed('hotFlash') && !(a.perimenopauseEarlySignal || a.perimenopauseLateSignal) && (
        <section className="card">
          <div className="eyebrow" role="heading" aria-level="2"><IcoBell size={14}/>{t('insights.hotFlash.title')}</div>
          <p className="note" style={{marginTop:0,marginBottom:14,lineHeight:1.9}}>
            {a.hotFlashNote==='perimenopause'
              ? t('insights.hotFlash.perimenopause')
              : t('insights.hotFlash.general')}
          </p>
          <button className="btn btn-ghost btn-sm note-dismiss-hotFlash" style={{width:'auto'}} onClick={()=>closeNote('hotFlash')}>{t('insights.action.dismiss')}</button>
        </section>
      )}
      {/* clinicalCoOccurrence (added 2026-08-30) — deliberately rendered ABOVE the single-axis
          notes it summarizes, because its entire content is triage priority: the same findings,
          with the fact that they are concurrent made explicit. Below them it would read as a
          fourth minor card, which is precisely the impression it exists to correct.

          IT NAMES NO CONDITION AND NO PROBABILITY, and the axis labels are descriptions of what
          SHE logged rather than clinical terms — «درد مکرر» not «دیسمنوره». That is not a tone
          choice: the moment this card names an etiology it is making the claim the expert
          networks' priors can't support outside a clinic (see engine.js's block comment). The
          strongest thing it may say is that these are worth raising together, and then hand her
          the questions — which is why it routes to the doctor page instead of ending on "see a
          doctor", advice this app's users cannot always act on immediately and which produces
          anxiety with nowhere to put it.

          The axis label map uses LITERAL keys, never `axis.${id}` — a template key is invisible
          to i18n.test.js's static scanner. NOT-YET-CLINICIAN/NATIVE-SPEAKER-REVIEWED. */}
      {a.clinicalCoOccurrence && !isClosed(coNoteId) && (
        <section className="card">
          <div className="eyebrow" role="heading" aria-level="2"><IcoBell size={14}/>{t('insights.coOccurrence.title')}</div>
          <p className="note" style={{marginTop:0,marginBottom:10,lineHeight:1.9}}>
            {t('insights.coOccurrence.body', {count:a.clinicalCoOccurrence.count})}
          </p>
          <ul className="note" style={{marginTop:0,marginBottom:14,lineHeight:1.9,paddingInlineStart:'1.2em'}}>
            {a.clinicalCoOccurrence.axes.map(id=>(
              <li key={id}>{({
                pain:t('insights.coOccurrence.axis.pain'),
                bleedVolume:t('insights.coOccurrence.axis.bleedVolume'),
                bleedPattern:t('insights.coOccurrence.axis.bleedPattern'),
                vulvovaginal:t('insights.coOccurrence.axis.vulvovaginal'),
                ovulation:t('insights.coOccurrence.axis.ovulation'),
              })[id]}</li>
            ))}
          </ul>
          <p className="note" style={{marginTop:0,marginBottom:14,lineHeight:1.9}}>
            {t('insights.coOccurrence.footer')}
          </p>
          <div style={{display:'flex',gap:'var(--sm)',flexWrap:'wrap'}}>
            <button className="btn btn-sm" style={{width:'auto'}} onClick={()=>onTabSwitch('doctor')}>{t('insights.coOccurrence.action')}</button>
            {/* Acknowledging also stops the day-0/3/7 notification — the prop is optional so the
                component still mounts standalone in tests, but in the app it is always passed. */}
            <button className="btn btn-ghost btn-sm" style={{width:'auto'}} onClick={()=>{closeNote(coNoteId);if(onAckCoOccurrence)onAckCoOccurrence();}}>{t('insights.coOccurrence.dismiss')}</button>
          </div>
        </section>
      )}
      {/* Recurring premenstrual-spotting note (added 2026-07-29) — same flat-card treatment as
          hotFlashNote above. Grounded in Heitmann et al. 2014 (Am J Obstet Gynecol): premenstrual
          spotting of >=2 days was strongly associated with histologically confirmed endometriosis
          in an infertility cohort. engine.js's spottingPatternNote requires >=2 qualifying cycles
          before firing (see its own comment) — this is a recurring pattern, not a one-off flag.
          NOT-YET-CLINICIAN/NATIVE-SPEAKER-REVIEWED, same bar as every other card on this page —
          see AGENTS.md's clinical-copy list and matching copy in components.jsx's
          buildDoctorQuestions (Priority 7). */}
      {/* Bleeding after sex (added 2026-09-24). Insights only — never a push, because a lock-screen
          line about sex is itself a disclosure. Null under decoy by construction (the engine reads
          `sex`, which applyDecoyStrip removes). Names no condition: the doctor decides what to check. */}
      {/* When to get fertility help (added 2026-09-24; profileControls.js fertilityHelpNote). Reads
          the DISPLAY profile, so under decoy conceiveSince is null and the card does not exist. */}
      {fertility && !isClosed('fertilityHelp') && (
        <section className="card fertility-help-card">
          <div className="eyebrow" role="heading" aria-level="2"><IcoBell size={14}/>{t('insights.fertilityHelp.title')}</div>
          <p className="note" style={{marginTop:0,marginBottom:8,lineHeight:1.9}}>
            {fertility.variant === 'irregularOverdue'
              ? t('insights.fertilityHelp.irregularOverdue', { months: fertility.months, count: fertility.months })
              : fertility.variant === 'irregular'
              ? t('insights.fertilityHelp.irregular')
              : t('insights.fertilityHelp.time', { months: fertility.months, count: fertility.months })}
          </p>
          <p className="note" style={{marginTop:0,marginBottom:14,lineHeight:1.9}}>{t('insights.fertilityHelp.partners')}</p>
          <button className="btn btn-ghost btn-sm note-dismiss-fertilityHelp" style={{width:'auto'}} onClick={()=>closeNote('fertilityHelp')}>{t('insights.action.dismiss')}</button>
        </section>
      )}
      {/* Pelvic pain away from periods (added 2026-09-24; engine.js offPeriodPainNoteFor). Names no
          condition; says only that non-cyclic pelvic pain is real and worth raising. */}
      {a.offPeriodPainNote && !isClosed('offPeriodPain') && (
        <section className="card off-period-pain-card">
          <div className="eyebrow" role="heading" aria-level="2"><IcoBell size={14}/>{t('insights.offPeriodPain.title')}</div>
          <p className="note" style={{marginTop:0,marginBottom:14,lineHeight:1.9}}>
            {a.offPeriodPainNote.allMonths ? t('insights.offPeriodPain.bodyAll') : t('insights.offPeriodPain.body', { months: a.offPeriodPainNote.months, count: a.offPeriodPainNote.months })}
          </p>
          <button className="btn btn-ghost btn-sm note-dismiss-offPeriodPain" style={{width:'auto'}} onClick={()=>closeNote('offPeriodPain')}>{t('insights.action.dismiss')}</button>
        </section>
      )}
      {/* Repeated heavy periods from the flow level alone (added 2026-09-30; engine.js
          heavyFlowNoteFor). Not shown when the PBAC card already reports heavy bleeding. Names no
          condition; points to a doctor, iron, and the optional PBAC counts. */}
      {a.heavyFlowNote && !a.pbacMenorrhagiaSignal && !isClosed('heavyFlow') && (
        <section className="card heavy-flow-card">
          <div className="eyebrow" role="heading" aria-level="2"><IcoBell size={14}/>{t('insights.heavyFlow.title')}</div>
          <p className="note" style={{marginTop:0,marginBottom:14,lineHeight:1.9}}>
            {t('insights.heavyFlow.body', { periods: a.heavyFlowNote.periods, evaluated: a.heavyFlowNote.evaluated, count: a.heavyFlowNote.evaluated })}
          </p>
          <button className="btn btn-ghost btn-sm note-dismiss-heavyFlow" style={{width:'auto'}} onClick={()=>closeNote('heavyFlow')}>{t('insights.action.dismiss')}</button>
        </section>
      )}
      {a.postcoitalBleedNote && !isClosed('postcoitalBleed') && (
        <section className="card postcoital-card">
          <div className="eyebrow" role="heading" aria-level="2"><IcoBell size={14}/>{t('insights.postcoital.title')}</div>
          <p className="note" style={{marginTop:0,marginBottom:14,lineHeight:1.9}}>
            {t('insights.postcoital.body', { count: a.postcoitalBleedNote.episodes })}
          </p>
          <button className="btn btn-ghost btn-sm note-dismiss-postcoitalBleed" style={{width:'auto'}} onClick={()=>closeNote('postcoitalBleed')}>{t('insights.action.dismiss')}</button>
        </section>
      )}
      {/* The same episodes when they do not follow sex more often than chance (engine.js bleedAroundSexNotesFor, 2026-12-23). */}
      {a.betweenPeriodsBleedNote && !isClosed('betweenPeriodsBleed') && (
        <section className="card between-periods-card">
          <div className="eyebrow" role="heading" aria-level="2"><IcoBell size={14}/>{t('insights.betweenPeriods.title')}</div>
          <p className="note" style={{marginTop:0,marginBottom:14,lineHeight:1.9}}>{t('insights.betweenPeriods.body')}</p>
          <button className="btn btn-ghost btn-sm note-dismiss-betweenPeriodsBleed" style={{width:'auto'}} onClick={()=>closeNote('betweenPeriodsBleed')}>{t('insights.action.dismiss')}</button>
        </section>
      )}
      {a.spottingPatternNote==='recurring-premenstrual-spotting' && !isClosed('premenstrualSpotting') && (
        <section className="card">
          <div className="eyebrow" role="heading" aria-level="2"><IcoBell size={14}/>{t('insights.spotting.title')}</div>
          <p className="note" style={{marginTop:0,marginBottom:14,lineHeight:1.9}}>
            {t('insights.spotting.body')}
          </p>
          <button className="btn btn-ghost btn-sm note-dismiss-premenstrualSpotting" style={{width:'auto'}} onClick={()=>closeNote('premenstrualSpotting')}>{t('insights.action.dismiss')}</button>
        </section>
      )}
      {/* Vaginal-symptom pattern note (added 2026-08-17) — same flat-card, dismiss-once treatment
          as hotFlashNote/spottingPatternNote above, and the same hard non-diagnostic bar: this
          card describes WHEN the symptom clustered and nothing else. It must never name
          candidiasis, bacterial vaginosis, atrophy or dermatitis, however strongly the window
          suggests one — engine.js's vaginalSymptomNote comment carries that reasoning so the copy
          doesn't have to. >=3 cycles (or, in the no-cycle-anchor branch, >=3 calendar months in a
          year) are required before this fires, so by the time a user sees it this is a repeated
          shape, not one coincidence.

          Four branches, and the fourth is not a variant of the third. 'persistent' means "logged in
          every phase of a cycle we could measure"; 'no-cycle-anchor' means "there was no cycle to
          measure at all" (predictionsSuspended — pregnancy/postpartum). Collapsing them would put a
          timing claim in front of a postpartum user that the engine explicitly cannot make.

          Copy corrected during the 2026-08-17 research pass, twice: the post-menstrual variant said
          the balance returns in «چند روز», which understates what Morison et al. (2005) measured —
          BV prevalence is still clearly elevated on cycle days 7-13, so it now says roughly two
          weeks from onset. And the 'persistent' variant used to send the user toward
          «دلایل غیرهورمونی», which is simply wrong: the commonest non-cyclical causes of this trio
          include LOW-oestrogen states (some hormonal methods, breastfeeding, perimenopause). It now
          names both families. See docs/MENSTRUAL_SCIENCE_REFERENCES.md's vulvovaginal addendum.
          NOT-YET-CLINICIAN/NATIVE-SPEAKER-REVIEWED — see AGENTS.md's clinical-copy list. */}
      {a.vaginalSymptomNote && !isClosed('vaginalSymptom') && (
        <section className="card">
          <div className="eyebrow" role="heading" aria-level="2"><IcoBell size={14}/>{t('insights.vaginal.title')}</div>
          <p className="note" style={{marginTop:0,marginBottom:14,lineHeight:1.9}}>
            {a.vaginalSymptomNote.pattern==='post-menstrual'
              ? t('insights.vaginal.postMenstrual', { count: a.vaginalSymptomNote.count })
              : a.vaginalSymptomNote.pattern==='premenstrual'
              ? t('insights.vaginal.premenstrual', { count: a.vaginalSymptomNote.count })
              : a.vaginalSymptomNote.pattern==='no-cycle-anchor'
              ? t('insights.vaginal.noCycleAnchor', { count: a.vaginalSymptomNote.count })
              : t('insights.vaginal.persistent', { count: a.vaginalSymptomNote.count })}
            {a.vaginalSymptomNote.dryMucusContext ? ' ' + t('insights.vaginal.dryMucusContext') : ''}
            {/* 2026-10-02: visit-prep line. Its own complete sentence, not glued into another key. */}
            {' ' + t('insights.vaginal.visitPrepTip')}
          </p>
          <button className="btn btn-ghost btn-sm note-dismiss-vaginalSymptom" style={{width:'auto'}} onClick={()=>closeNote('vaginalSymptom')}>{t('insights.action.dismiss')}</button>
        </section>
      )}
      {/* painPatternNote (added 2026-08-30; discriminator-based redesign 2026-09-06, task 11) — the
          first read this app has ever taken on the structured pain log, which had been collected
          and stored for months with nothing consuming it but MedicalReport's table. Same flat-card,
          dismiss-once treatment as the three notes above.

          THE HARD PART HERE IS NOT THE DETECTION, IT IS THE WORDING. Cyclic pain with menses is
          the most ordinary thing this app could possibly observe — primary dysmenorrhoea is
          near-universal — so the 'cyclic-with-menses' copy must NOT read as a finding, a
          diagnosis, or a reason for alarm. It must never name endometriosis, however suggestive
          the shape — same bar as vaginalSymptomNote's constraint #1, and for the same reason: a
          tracker that names the condition feeds exactly the self-diagnosis failure mode the
          literature documents.

          2026-09-06: the note can now fire on `flags.worsening`/`.lingering`/`.unilateral` alone,
          WITHOUT a moderate-or-worse severity read (`flags.intensity`) — see engine.js's
          painPatternNote comment for why
          gating this note on self-reported intensity alone was the wrong design, particularly for
          adolescents taught to under-rate menstrual pain. The base sentence therefore branches on
          `flags.intensity`: the LowIntensity variant explicitly says the pattern is worth mentioning
          "even if" she usually calls this pain mild — naming the exact bias the redesign exists to
          counter, without ever naming a condition. Worsening/lingering are appended as their own
          short clauses when present, same "separate sentence, not glued onto a stronger claim"
          principle the laterality line already used.

          The laterality line stays a separate, appended sentence rather than woven into the timing
          copy. It is a weaker observation (pain.side is a proxy for the network's unilateral_sharp
          node, which is laterality AND character — severity 1-3 is not "sharp"), it is often
          absent, and gluing a weak claim onto a stronger one makes both read as equally certain.
          NOT-YET-CLINICIAN/NATIVE-SPEAKER-REVIEWED — see AGENTS.md's clinical-copy list. */}
      {a.painPatternNote && !isClosed('painPattern') && (
        <section className="card">
          <div className="eyebrow" role="heading" aria-level="2"><IcoBell size={14}/>{t('insights.painPattern.title')}</div>
          <p className="note" style={{marginTop:0,marginBottom:14,lineHeight:1.9}}>
            {(() => {
              const cyclic = a.painPatternNote.timing==='cyclic-with-menses';
              const flags = a.painPatternNote.flags||{};
              // 2026-09-29: «period pain is very common and not a problem in itself» must not be said to
              // someone whose painkillers don't work or whose pain stops her usual activities — the
              // two discriminators NICE NG73 names for further assessment. That case gets its own text.
              const severeCyclic = cyclic && (flags.reliefFailed || flags.dailyLifeImpact);
              const baseKey = severeCyclic ? 'insights.painPattern.cyclicSevere'
                : flags.intensity
                ? (cyclic ? 'insights.painPattern.cyclic' : 'insights.painPattern.nonCyclic')
                : (cyclic ? 'insights.painPattern.cyclicLowIntensity' : 'insights.painPattern.nonCyclicLowIntensity');
              return <>
                {t(baseKey, {cycles:a.painPatternNote.cycles, count:a.painPatternNote.cycles})}
                {a.painPatternNote.laterality==='unilateral'
                  // Literal keys, never `side.${...}` — a template key is invisible to
                  // i18n.test.js's static scanner, which would blind both the missing-key and
                  // orphan guards. Same rule as symptoms.jsx's labelKey catalogs.
                  ? ' '+t('insights.painPattern.unilateral', {side:a.painPatternNote.side==='left'
                      ? t('insights.painPattern.side.left') : t('insights.painPattern.side.right')})
                  : a.painPatternNote.laterality==='midline'
                  ? ' '+t('insights.painPattern.midline')
                  : ''}
                {flags.worsening ? ' '+t('insights.painPattern.worsening') : ''}
                {flags.lingering ? ' '+t('insights.painPattern.lingering') : ''}
                {flags.reliefFailed ? ' '+t('insights.painPattern.reliefFailed') : ''}
                {flags.dailyLifeImpact ? ' '+t('insights.painPattern.dailyLifeImpact') : ''}
              </>;
            })()}
          </p>
          <button className="btn btn-ghost btn-sm note-dismiss-painPattern" style={{width:'auto'}} onClick={()=>closeNote('painPattern')}>{t('insights.painPattern.dismiss')}</button>
        </section>
      )}
      {/* perimenopauseEarlySignal/perimenopauseLateSignal note (added 2026-08-04) — same flat-card
          treatment as hotFlashNote/spottingPatternNote above. This is the automatic STRAW+10-
          inspired detection deferred on 2026-07-30 (see engine.js's perimenopauseFlag comment) —
          NOT a replacement for the existing self-reported Settings-drawer toggle, which is why the
          copy below points at that toggle rather than silently flipping it. Two independent
          findings, worded separately since they're different evidence (a cycle-length + symptom
          pattern vs. an extended bleed-free gap) — both can be true at once, handled below.
          NOT-YET-CLINICIAN/NATIVE-SPEAKER-REVIEWED, same bar as every other card on this page —
          see AGENTS.md's clinical-copy list and matching copy in components.jsx's
          buildDoctorQuestions. */}
      {(a.perimenopauseEarlySignal || a.perimenopauseLateSignal) && !isClosed('perimenopause') && (
        <section className="card">
          <div className="eyebrow" role="heading" aria-level="2"><IcoBell size={14}/>{t('insights.perimenopause.title')}</div>
          {a.perimenopauseEarlySignal && (
            <p className="note" style={{marginTop:0,marginBottom:a.perimenopauseLateSignal?10:14,lineHeight:1.9}}>
              {t('insights.perimenopause.early')}
            </p>
          )}
          {a.perimenopauseLateSignal && (
            <p className="note" style={{marginTop:0,marginBottom:14,lineHeight:1.9}}>
              {t('insights.perimenopause.late')}
            </p>
          )}
          <p className="note" style={{marginTop:0,marginBottom:14,lineHeight:1.9}}>
            {t('insights.perimenopause.disclaimer')}
          </p>
          <button className="btn btn-ghost btn-sm note-dismiss-perimenopause" style={{width:'auto'}} onClick={()=>closeNote('perimenopause')}>{t('insights.action.dismiss')}</button>
        </section>
      )}
      {a.latestPbacTotal!=null && (()=>{
        const pbacEpisodes=(a.bleedEpisodes||[]).filter(e=>e.classification==='period'&&e.pbacTotal!=null);
        const prevEp=pbacEpisodes.length>1?pbacEpisodes[pbacEpisodes.length-2]:null;
        const delta=prevEp?a.latestPbacTotal-prevEp.pbacTotal:null;
        return (
          <section className="card">
            <div className="eyebrow" role="heading" aria-level="2"><IcoBell size={14}/>{t('insights.pbac.title')}</div>
            <div style={{display:'flex',justifyContent:'space-between',alignItems:'baseline',fontSize:13,color:'var(--text)',marginBottom:8}}>
              <span>{t('insights.pbac.latestScore', { score: toLocaleDigits(a.latestPbacTotal) })}</span>
              {delta!=null && <span style={{fontSize:12,color:'var(--text-dim)'}}>{delta===0?t('insights.pbac.noChange'):delta>0?t('insights.pbac.increase', { delta: toLocaleDigits(delta) }):t('insights.pbac.decrease', { delta: toLocaleDigits(delta) })}</span>}
            </div>
            <PbacScoreBar total={a.latestPbacTotal}/>
            <p className="note" style={{marginTop:12,marginBottom:0,lineHeight:1.9}}>
              {a.pbacMenorrhagiaSignal
                ? t('insights.pbac.menorrhagiaSignal')
                : t('insights.pbac.normalSignal')}
            </p>
            {/* The quality-of-life half, added 2026-09-07 (decision D2). NICE NG88 defines heavy menstrual bleeding as blood loss that
                "interferes with the woman's physical, emotional, social and material quality of
                life" — it moved AWAY from the 80 mL volume threshold that PBAC's >=100 is a proxy
                for. So the score above answers the superseded question, and on its own the
                below-threshold branch («این عدد پایین‌تر از آستانه است») reads to a woman whose
                periods stop her working as "you are fine", which under the current guideline is
                wrong. Rendered under BOTH branches on purpose, not just the reassuring one: the
                definition applies either way, and a woman above threshold whose life is unaffected
                is owed the same full picture as one below it who cannot leave the house.
                D2 was posed as "demote PBAC, promote the hmb screener" and that swap is NOT what
                shipped. PBAC is prospective daily data
                the woman is already producing and the engine can read; the screener is six
                retrospective yes/no items she must go and find, and screening results are
                deliberately never persisted (tabs/Screening.jsx's header), so nothing in the engine
                could ever route through it. Replacing an automatic signal with an opt-in tool would
                have cut who gets reached, not widened it. */}
            <p className="note" style={{marginTop:10,marginBottom:0,lineHeight:1.9}}>
              {t('insights.pbac.qualityOfLife')}
            </p>
            {/* The link is gated on the tab actually being enabled: 'screening' is in the two-slot
                OPTIONAL pool, and App.jsx bounces any optional tab that isn't enabled straight back
                to Calendar — so an ungated button would animate, navigate, and land her somewhere
                else. That is the onGoToClinicalTab lesson (AGENTS.md), and the sentence above is
                written to stand alone without it. */}
            {enabledTabs && enabledTabs.includes('screening') && (
              <button className="btn btn-ghost btn-sm" style={{width:'auto',marginTop:10}} onClick={()=>onTabSwitch&&onTabSwitch('screening')}>
                {t('insights.pbac.screenerLink')}
              </button>
            )}
          </section>
        );
      })()}
      {mrsAssessments && mrsAssessments.length>0 && (()=>{
        const sorted=[...mrsAssessments].sort((x,y)=>x.date<y.date?1:-1); // newest first
        const latest=sorted[0], latestScore=mrsScoreFor(latest.items);
        const prev=sorted[1], prevScore=prev?mrsScoreFor(prev.items):null;
        const delta=prevScore?latestScore.total-prevScore.total:null;
        return (
          <section className="card">
            <div className="eyebrow" role="heading" aria-level="2"><IcoBell size={14}/>{t('insights.mrs.title')}</div>
            <p className="note" style={{marginTop:0,marginBottom:8,lineHeight:1.9}}>
              {t('insights.mrs.latestAssessment', { date: fmtDate(latest.date,calSystem,{withYear:true}), total: toLocaleDigits(latestScore.total) })}
              {delta!=null && (delta===0?t('insights.mrs.noChange'):delta>0?t('insights.mrs.increase', { delta: toLocaleDigits(delta) }):t('insights.mrs.decrease', { delta: toLocaleDigits(delta) }))}
            </p>
            <p className="note" style={{marginTop:0,marginBottom:14,lineHeight:1.9,color:'var(--text-dim)',fontSize:13}}>
              {t(MRS_DOMAIN_LABELS.somatic)} {toLocaleDigits(latestScore.somatic)} · {t(MRS_DOMAIN_LABELS.psychological)} {toLocaleDigits(latestScore.psychological)} · {t(MRS_DOMAIN_LABELS.urogenital)} {toLocaleDigits(latestScore.urogenital)}
            </p>
            <button className="btn btn-ghost btn-sm" style={{width:'auto'}} onClick={()=>onTabSwitch('settings')}>{t('insights.mrs.viewInSettings')}</button>
          </section>
        );
      })()}
      {a.ovulationPatternNote==='possible-anovulatory-pattern' && !isClosed('ovulationPattern') && (
        <section className="card">
          <div className="eyebrow" role="heading" aria-level="2"><IcoBell size={14}/>{t('insights.ovulation.title')}</div>
          <p className="note" style={{marginTop:0,marginBottom:14,lineHeight:1.9}}>
            {t('insights.ovulation.anovulatory')}
          </p>
          <button className="btn btn-ghost btn-sm note-dismiss-ovulationPattern" style={{width:'auto'}} onClick={()=>closeNote('ovulationPattern')}>{t('insights.action.dismiss')}</button>
        </section>
      )}
      {a.ovulationPatternNote==='possible-short-luteal-pattern' && !isClosed('ovulationPattern') && (
        <section className="card">
          <div className="eyebrow" role="heading" aria-level="2"><IcoBell size={14}/>{t('insights.ovulation.title')}</div>
          <p className="note" style={{marginTop:0,marginBottom:14,lineHeight:1.9}}>
            {t('insights.ovulation.shortLuteal', { avg: a.avgLuteal, count: a.avgLuteal })}
          </p>
          <button className="btn btn-ghost btn-sm note-dismiss-ovulationPattern" style={{width:'auto'}} onClick={()=>closeNote('ovulationPattern')}>{t('insights.action.dismiss')}</button>
        </section>
      )}
      {a.ovulationPatternNote==='possible-very-short-highphase' && !isClosed('ovulationPattern') && (
        <section className="card">
          <div className="eyebrow" role="heading" aria-level="2"><IcoBell size={14}/>{t('insights.ovulation.title')}</div>
          <p className="note" style={{marginTop:0,marginBottom:14,lineHeight:1.9}}>
            {t('insights.ovulation.veryShortHighphase')}
          </p>
          <button className="btn btn-ghost btn-sm note-dismiss-ovulationPattern" style={{width:'auto'}} onClick={()=>closeNote('ovulationPattern')}>{t('insights.action.dismiss')}</button>
        </section>
      )}

      {/* Full history list */}
      <section className="card hist-card">
        <div className="eyebrow" role="heading" aria-level="2">{t('insights.history.title')}</div>
        {histList.map((h,i)=>{
          const isOpen=!!openHist[h.start];
          let sympIds=[],noteParts=[];
          if(isOpen && typeof h.len==='number'){
            const seen=new Set();
            for(let d=0;d<h.len;d++){
              const iso=addISO(h.start,d);
              const rec=days[iso];
              if(!rec)continue;
              [...(rec.symptoms||[]),...(rec.pmsSymptoms||[]),...(rec.postSymptoms||[])].forEach(s=>{if(!seen.has(s)){seen.add(s);sympIds.push(s);}});
              if(rec.notes && rec.notes.trim())noteParts.push(rec.notes.trim());
            }
          }
          return(
            <div key={h.start} className="hist-row" style={{borderBottom:i<histList.length-1?'1px solid var(--line)':'none'}}>
              {/* Named by its visible date, state by aria-expanded (2026-10-06). An aria-label of
                  «نمایش جزئیات» used to REPLACE the date, so a screen reader announced every cycle
                  row identically (axe: label-content-name-mismatch, WCAG 2.5.3). */}
              <button type="button" onClick={()=>setOpenHist(o=>({...o,[h.start]:!o[h.start]}))}
                aria-expanded={isOpen}
                className="hist-row-btn">
                <span className="hist-chevron" style={{transform:isOpen?'rotate(180deg)':'none'}}>
                  <Chevron size={16}/>
                </span>
                <span className="hist-title num" style={{flex:1,fontWeight:700}}>{fmtDate(h.start,calSystem,{withYear:true})}</span>
              </button>
              <div className="hist-stats">
                {h.cycleLen!=null && <HistStat label={t('insights.hero.cycleLengthLabel')} value={t('insights.history.days', { count: h.cycleLen })}/>}
                <HistStat label={t('insights.hero.periodLengthLabel')} value={t('insights.history.days', { count: h.len })}/>
              </div>
              {isOpen && (
                <div className="hist-detail">
                  <div className="hist-detail-label">{t('insights.history.symptomsLabel')}</div>
                  {sympIds.length>0 ? (
                    <div className="hist-chips">
                      {sympIds.map(id=>(
                        <span key={id} className="hist-chip">{symptomLabel(id)}</span>
                      ))}
                    </div>
                  ) : (
                    <div className="hist-empty">{t('insights.history.noSymptoms')}</div>
                  )}
                  <div className="hist-detail-label">{t('insights.history.notesLabel')}</div>
                  <div className="hist-note">
                    {noteParts.length>0 ? noteParts.join(' · ') : t('insights.history.noNotes')}
                  </div>
                </div>
              )}
            </div>
          );
        })}
        {(histHidden>0 || histExpanded) && (
          <button type="button" className="btn btn-ghost btn-sm"
            style={{width:'auto',marginTop:12}}
            aria-expanded={histExpanded}
            onClick={()=>setHistExpanded(v=>!v)}>
            {histExpanded?t('insights.history.showLess'):t('insights.history.showMore')}
          </button>
        )}
      </section>

      {/* Phase 2 — "Years Reports" */}
      {availYears.length>0 && (()=>{
        const backTabs=[...availYears].filter(y=>y!==activeYear).sort((x,y)=>x-y);
        const brief=buildYearBrief(activeYear);
        const tabStep=30;
        return (
          <section ref={yrRevealRef} className="yr-section">
            {/* Beside the back folders' tabs, on the far side, when there are any (reference). */}
            <div className={'eyebrow yr-title'+(backTabs.length?' yr-title-inline':'')} role="heading" aria-level="2">{t('insights.annualReports.title')}</div>
            <div className={yrRevealed?'yr-in':undefined} style={{position:'relative',paddingTop:backTabs.length*tabStep}}>
              {backTabs.map((y,idx)=>(
                <div key={y} className="yr-card" style={{position:'absolute',insetInlineStart:0,insetInlineEnd:0,top:idx*tabStep,zIndex:idx+1,'--i':idx}}>
                  <FileCard year={y} active={false} onClick={()=>setSelYear(y)}/>
                </div>
              ))}
              <div className="yr-card" style={{position:'relative',zIndex:backTabs.length+2,'--i':backTabs.length}}>
                <FileCard year={activeYear} active>
                  {brief ? (
                    <>
                      <div className="yr-report-title">{t('insights.annualReports.doctorReport')}</div>
                      <div className="yr-report-body">
                        {brief.summary}
                      </div>
                      <div style={{display:'flex',justifyContent:'flex-end',alignItems:'center',gap:10}}>
                        {deleteYearButton(activeYear)}
                        <button type="button" className="btn btn-signal yr-report-btn"
                          onClick={()=>{setYearBrief(brief);setYearBriefOpen(true);}}>
                          {t('insights.annualReports.viewReport')}
                        </button>
                      </div>
                    </>
                  ) : (
                    // The no-doctor-questions branch still has DAYS behind it (a year card only
                    // exists because a period start fell in it), so the trashcan belongs here too.
                    // Omitting it would make deletability depend on whether the year happened to
                    // generate a clinical question, which is unrelated to what she is asking for.
                    <div>
                      <div style={{fontSize:13,color:'var(--text-dim)'}}>{t('insights.annualReports.noData')}</div>
                      <div style={{display:'flex',justifyContent:'flex-end',marginTop:14}}>{deleteYearButton(activeYear)}</div>
                    </div>
                  )}
                </FileCard>
              </div>
            </div>
          </section>
        );
      })()}

      {/* The safety line: a box with its own title (2026-12-25), because 11px grey text under the last
          card was easy to miss and this is the one sentence here that prevents harm. */}
      <div className="safety-note" role="note">
        <IcoInfo size={20} aria-hidden="true" className="safety-note-icon"/>
        <div><b className="safety-note-title">{t('insights.disclaimer.title')}</b>{' '}<span>{t('insights.disclaimer.body')}</span></div>
      </div>

      {yearBriefOpen && yearBrief && (
        <VisitBrief brief={yearBrief} onClose={()=>setYearBriefOpen(false)} fullReportTab={t('insights.annualReports.dataTabLabel')}/>
      )}
    </div>
  );
}

export { Insights };
