import React, { useState, useEffect, useRef } from 'react';
import { addISO, diff, fmtDate, getLocale, toLocaleDigits } from './format.js';
import { IcoChevronDown } from './icons.jsx';
import { t } from './i18n.js';
import { T } from './T.jsx';
import { haptic, useFocusTrap } from './lib.js';
import { PHASE_EXPLANATIONS, irregularCycleGuide } from './content.jsx';
import { isolateLatinDeep } from './bidi.js';
import { GuideCard, buildDoctorQuestions } from './components.jsx';

// deferredPanels — UI that ONLY the lazy tabs render (Insights, DataTab, Settings).
//
// WHY THIS FILE EXISTS (2026-08-18). Every tab except Calendar is already React.lazy'd, but these
// lived in components.jsx, which Calendar.jsx and FastLog.jsx import EAGERLY. A module is only as
// lazy as its most eager importer — so the cycle/mood charts, the backup crypto nobody runs until
// the Data tab opens, and the app-lock settings form were all shipping in the first-paint chunk.
// Moving them here, imported only from lazy tabs, moves them into those tabs' own chunks.
//
// THE RULE FOR ANYTHING ADDED HERE: it must not be reachable from App.jsx, Calendar.jsx,
// FastLog.jsx, Onboarding.jsx or ProfileSettings.jsx. Those five are eager, and a single edge from
// any of them silently undoes the split for EVERYTHING in this file, not just the symbol imported.
//
// Three candidates were pulled back OUT of this file for exactly that reason, and they are the
// reason the rule is written down rather than assumed — the reachability is INDIRECT in every case:
//   • PbacScoreBar   — rendered by PbacCard, which FastLog.jsx imports.
//   • BBTChart       — rendered by MedicalReport, which App.jsx imports.
//   • pickChartCycle — called by MedicalReport, same path.
// None of the three is imported by an eager module BY NAME; `npm run check` is what caught them.
// Check reachability, not the import list.
//
// points the safe direction (deferred -> eager), so it cannot drag anything into first paint.

import { LockSettings } from './LockSettings.jsx';

// useInstallPrompt / InstallBanner / InstallSettingsRow (redesigned 2026-08-12 to follow
// web.dev's "Patterns for promoting PWA installation" — https://web.dev/articles/promote-install).
// Two of its best practices this redesign is built around:
//   1. "Only show the promotion after the beforeinstallprompt event has fired." The previous
//      version guessed after a fixed timeout and showed a generic message even to browsers that
//      may never truly support installation — the opposite of that rule. There is now no timer
//      and no guess: `installable` only ever becomes true from the real event.
//   2. Combine an unobtrusive, always-there entry point ("Navigation menu" pattern in that
//      article — Settings is Dashtan's closest equivalent, and users who open it have already
//      signaled engagement) with the dismissible top banner, rather than relying on the banner
//      alone. `InstallSettingsRow` is that permanent entry point; `InstallBanner` is the banner,
//      now gated strictly to a real signal (the fired event, or iOS — see its own comment).
// Split into a hook + two presentational pieces (was one `InstallPrompt` component) so the state
// survives App.jsx rendering it from two different, mutually-exclusive early-return branches
// (pre-onboarding vs. main app) — see the 2026-08-12 fix note in App.jsx where the hook is called.

// InstallSettingsRow — the permanent, low-key entry point (web.dev's "Navigation menu" pattern:
// non-disruptive, and a user who opened Settings has already signaled engagement). Unlike
// InstallBanner this is never auto-shown/dismissible; it's just always there, one row among many,
// and adapts to whatever is actually true right now instead of guessing. Rendered from
// tabs/Settings.jsx's Card 1.
// Rendered only while the app is NOT installed — Settings hides the whole card once it is.
function InstallSettingsRow({platform,installable,onInstall}){
  const[showIosSteps,setShowIosSteps]=useState(false);
  if(installable){
    return (
      <div className="notif-row" style={{border:0}}>
        <div className="notif-info"><div className="notif-label">{t('installRow.row.label')}</div><div className="notif-desc">{t('installRow.row.installableDesc')}</div></div>
        <button className="btn-sm btn btn-signal" onClick={onInstall}>{t('installRow.row.installButton')}</button>
      </div>
    );
  }
  if(platform==='ios-safari'){
    return (
      <div>
        <div className="notif-row settings-row-link" style={{border:0}} onClick={()=>setShowIosSteps(s=>!s)}
          role="button" tabIndex={0} aria-expanded={showIosSteps}
          onKeyDown={e=>{ if(e.key==='Enter'||e.key===' '){ e.preventDefault(); setShowIosSteps(s=>!s); } }}>
          <div className="notif-info"><div className="notif-label">{t('installRow.row.label')}</div><div className="notif-desc">{t('installRow.row.iosSafariDesc')}</div></div>
          <IcoChevronDown size={20} aria-hidden="true" style={{transform:showIosSteps?'rotate(180deg)':'none',transition:'transform .15s'}}/>
        </div>
        {showIosSteps && (
          <div style={{padding:'0 2px 14px',fontSize:13,color:'var(--text-dim)',lineHeight:1.8}}>
            <T id="installRow.row.iosSafariSteps" values={{
              shareIcon: <b>{t('installRow.row.iosSafariSteps.shareIcon')}</b>,
              addToHome: <b>{t('installRow.row.iosSafariSteps.addToHome')}</b>,
            }}/>
          </div>
        )}
      </div>
    );
  }
  if(platform==='ios-other'){
    return (
      <div className="notif-row" style={{border:0}}>
        <div className="notif-info"><div className="notif-label">{t('installRow.row.label')}</div><div className="notif-desc">{t('installRow.row.iosOtherDesc')}</div></div>
      </div>
    );
  }
  // 'standard' platform, event hasn't fired (yet, or ever — Firefox and desktop Safari never
  // fire it at all). Deliberately conditional wording, not a claim the browser definitely
  // supports this — the row still needs to exist so this browser class isn't silent everywhere,
  // same underlying gap the previous timeout-based banner was trying (badly) to cover.
  return (
    <div className="notif-row" style={{border:0}}>
      <div className="notif-info"><div className="notif-label">{t('installRow.row.label')}</div><div className="notif-desc">{t('installRow.row.standardDesc')}</div></div>
    </div>
  );
}

// DailyFeed (the Today-tab feed renderer) was removed 2026-07-11 — the feed now renders inside
// the notification center (src/NotifCenter.jsx), derived via notifItemsForToday in feed.js.


async function deriveKeyPBKDF2(passphrase, salt){
  const enc=new TextEncoder();
  const keyMaterial=await crypto.subtle.importKey('raw',enc.encode(passphrase),{name:'PBKDF2'},false,['deriveKey']);
  return crypto.subtle.deriveKey({name:'PBKDF2',salt:salt,iterations:600000,hash:'SHA-256'},keyMaterial,{name:'AES-GCM',length:256},false,['encrypt','decrypt']);
}


async function encryptBackup(data, passphrase){
  const enc=new TextEncoder();
  const salt=crypto.getRandomValues(new Uint8Array(16));
  const iv=crypto.getRandomValues(new Uint8Array(12));
  const key=await deriveKeyPBKDF2(passphrase,salt);
  const ciphertext=await crypto.subtle.encrypt({name:'AES-GCM',iv},key,enc.encode(JSON.stringify(data)));
  const buf=new Uint8Array(salt.length+iv.length+ciphertext.byteLength);
  buf.set(salt,0);buf.set(iv,salt.length);buf.set(new Uint8Array(ciphertext),salt.length+iv.length);
  // Chunked base64: spreading a large Uint8Array into String.fromCharCode(...buf)
  // overflows the call stack (RangeError) on heavy users' backups.
  let bin='';
  for(let i=0;i<buf.length;i+=0x8000){ bin+=String.fromCharCode.apply(null,buf.subarray(i,i+0x8000)); }
  return btoa(bin);
}


async function decryptBackup(b64, passphrase){
  const bytes=Uint8Array.from(atob(b64),c=>c.charCodeAt(0));
  const salt=bytes.slice(0,16);const iv=bytes.slice(16,28);const ct=bytes.slice(28);
  const key=await deriveKeyPBKDF2(passphrase,salt);
  const pt=await crypto.subtle.decrypt({name:'AES-GCM',iv},key,ct);
  return JSON.parse(new TextDecoder().decode(pt));
}

// Shared "3 questions for the doctor" prioritization logic — used both by generateMedicalBrief
// (whole logged history, DataTab's "سوالات پیشنهادی برای ویزیت") and generateYearMedicalBrief
// (a single calendar year, Insights' per-year "گزارش پزشک" cards) so the two surfaces reason about
// severe pain / prolonged bleeding / irregularity / unexplained spotting / hot flashes / recurring
// premenstrual spotting identically — only the *scope* of the data they're handed differs. `days`
// and `cycleHistory`/`bleedEpisodes` should already be pre-filtered to whatever window the caller
// wants questions about; `intervals` is that same cycleHistory's cycle-length list (passed
// separately since callers already compute it for their own facts rows).
// `ovulationPatternNote`/`hotFlashNote`/`spottingPatternNote`/`perimenopauseEarlySignal`/
// `perimenopauseLateSignal` are engine-wide signals with no per-year equivalent computed by
// analyze() today, so year-scoped callers pass null for them (Priorities 4, 6, 7, and 9 simply
// don't fire, rather than misattributing a whole-history signal to one year) — see
// generateYearMedicalBrief's call site.

function generateMedicalBrief(a, days, today, calSystem, { includeSex = false } = {}){
  // Require at least 1 period with flow data logged.
  if(!a.hasData||a.periodsCount<1)return null;

  // ── Facts (~5 rows, skip a row if its data is absent) ────────────────────
  const facts=[];
  const starts=a.starts||[];
  const lastStart=starts[starts.length-1];
  if(lastStart){
    facts.push({label:t('medicalBrief.fact.lastPeriod'), value:fmtDate(lastStart, calSystem, {withYear:true})});
    facts.push({label:t('medicalBrief.fact.currentCycleDayLabel'), value:t('medicalBrief.fact.currentCycleDayValue', {days: diff(lastStart, today)+1, count: diff(lastStart, today)+1})});
  }
  const intervals=(a.cycleHistory||[]).map(c=>c.cycleLen).filter(Boolean);
  {
    let val=t('medicalBrief.fact.cycleLengthValue', {avg: a.cycleLength, count: a.cycleLength});
    if(intervals.length>=2){
      const mn=Math.min(...intervals), mx=Math.max(...intervals);
      val+=t('medicalBrief.fact.cycleLengthRangeSuffix', {min: mn, max: mx});
    }
    facts.push({label:t('medicalBrief.fact.cycleLength'), value:val});
  }
  facts.push({label:t('medicalBrief.fact.periodLength'), value:t('medicalBrief.fact.periodLengthValue', {avg: a.periodLength, count: a.periodLength})});
  facts.push({label:t('medicalBrief.fact.loggedCycles'), value:toLocaleDigits((a.cycleHistory||[]).filter(c=>c.cycleLen).length)});

  const questions=buildDoctorQuestions({
    days, cycleHistory:a.cycles||[], intervals, bleedEpisodes:a.bleedEpisodes,
    isHighlyIrregular:a.isHighlyIrregular, irregularityReasons:a.irregularityReasons, cycleLengthBand:a.cycleLengthBand, developmentallyNormal:a.developmentallyNormal,
    minCycle:a.minCycle, maxCycle:a.maxCycle,
    ovulationPatternNote:a.ovulationPatternNote, hotFlashNote:a.hotFlashNote,
    spottingPatternNote:a.spottingPatternNote, vaginalSymptomNote:a.vaginalSymptomNote,
    painPatternNote:a.painPatternNote, avgLuteal:a.avgLuteal,
    drspItems:a.drspItems,
    perimenopauseEarlySignal:a.perimenopauseEarlySignal, perimenopauseLateSignal:a.perimenopauseLateSignal,
    // Priority 5's coverage gate + contraception suppression (added 2026-08-17 with its dead-code fix)
    ovulatoryCycles:a.ovulatoryCycles, contraception:a.contraception,
    // Priority 2b's menarche-proximity variant (added 2026-09-06, index task 12) — whole-history
    // like pbacMenorrhagiaSignal itself, so it's read straight off `a` the same way.
    pbacMenorrhagiaNearMenarche:a.pbacMenorrhagiaNearMenarche,
    // Priorities 1b/2c (added 2026-09-24). includeSex is the report's own sex switch — see
    // buildDoctorQuestions' Priority 2c comment.
    noPeriodNote:a.noPeriodNote, postcoitalBleedNote:a.postcoitalBleedNote, includeSex,
    offPeriodPainNote:a.offPeriodPainNote, heavyFlowNote:a.heavyFlowNote
  });

  return {facts, questions, generated:today};
}

// Per-year variant of generateMedicalBrief — same fact rows + same buildDoctorQuestions priority
// logic (severe pain / prolonged bleeding / irregularity / unexplained spotting), but every input
// is first scoped down to just the periods that started in `year` (per the active calSystem),
// instead of the whole logged history. Used by Insights' "گزارش‌های سالانه" cards so the questions
// shown for e.g. 1402 are actually derived from 1402's data, not the user's entire history repeated
// under every year. `ovulationPatternNote`/`hotFlashNote` (Priorities 4/6) have no per-year
// equivalent in engine.js's analyze() output, so they're omitted here rather than reusing the
// whole-history flag under a single year's report. `drspItems` (Priority 8) follows the same
// precedent, explicitly: DRSP spans are whole-history by construction and need >=2 evaluated spans
// per item, so year-scoping them would either under-report (most years won't clear that bar) or
// misattribute a whole-history pattern to whichever year the report happens to cover. Passing null
// makes the priority simply not fire, per DRSP_ITEM_LEVEL_SPEC.md §7.5 point 2. `spottingPatternNote`
// (Priority 7, added 2026-07-29) is the same shape as ovulationPatternNote/hotFlashNote — tallies
// qualifying cycles across the WHOLE history, ≥2 required to fire — so it follows them here too.
// `vaginalSymptomNote` (Priority 7b, added 2026-08-17) is omitted for the same reason, and one more
// specific to it: its no-cycle-anchor branch counts calendar months inside a rolling 365-day
// lookback, which has no meaning at all once the inputs are clipped to a single report year.

function generateYearMedicalBrief(a, days, year, yearOf, calSystem, today){
  // One row per period with its own cycle (engine `cycles`, 2026-10-05). a.cycleHistory dropped her
  // first period, so the summary said «۱ دوره» and named the second as the first.
  const cycleHistory=(a.cycles||[]).filter(c=>yearOf(c.start)===year);
  if(!cycleHistory.length)return null;
  const periods=cycleHistory.filter(c=>c.periodLen!=null);
  const firstStart=(periods[0]||cycleHistory[0]).start;
  const lastStart=(periods[periods.length-1]||cycleHistory[cycleHistory.length-1]).start;
  const intervals=cycleHistory.map(c=>c.cycleLen).filter(Boolean);
  const lens=periods.filter(c=>!c.bleedOngoing).map(c=>c.periodLen);
  const bleedEpisodes=(a.bleedEpisodes||[]).filter(e=>yearOf(e.start)===year);

  const facts=[
    {label:t('medicalBrief.year.factLoggedCycles', {year}), value:toLocaleDigits(periods.length)},
    {label:t('medicalBrief.year.factAvgPeriodLength'), value:lens.length?t('medicalBrief.year.valueDaysOrDash', {avg: Math.round(lens.reduce((s,v)=>s+v,0)/lens.length), count: Math.round(lens.reduce((s,v)=>s+v,0)/lens.length)}):'—'},
    {label:t('medicalBrief.year.factAvgCycleLength'), value:intervals.length?t('medicalBrief.year.valueDaysOrDash', {avg: Math.round(intervals.reduce((s,v)=>s+v,0)/intervals.length), count: Math.round(intervals.reduce((s,v)=>s+v,0)/intervals.length)}):'—'},
    {label:t('medicalBrief.year.factFirstPeriod'), value:fmtDate(firstStart,calSystem,{withYear:true})},
    {label:t('medicalBrief.year.factLastPeriod'), value:fmtDate(lastStart,calSystem,{withYear:true})},
  ];

  const yearDayIsos=new Set();
  cycleHistory.forEach(c=>{ if(typeof c.periodLen==='number'){ for(let d=0;d<c.periodLen;d++) yearDayIsos.add(addISO(c.start,d)); } });
  const yearDays={};
  yearDayIsos.forEach(iso=>{ if(days[iso]) yearDays[iso]=days[iso]; });
  // Pain isn't only logged on flow days, so also fold in any explicitly-logged pain day whose
  // ISO date falls in this calendar year (matches how the whole-history brief sees every logged
  // pain day, not just ones inside a bleed run).
  Object.keys(days).forEach(iso=>{ if(days[iso]?.pain && yearOf(iso)===year) yearDays[iso]=days[iso]; });

  const minCycle=intervals.length?Math.min(...intervals):a.cycleLength;
  const maxCycle=intervals.length?Math.max(...intervals):a.cycleLength;
  // Irregularity is judged against the same band engine.js's isHighlyIrregular now uses (fixed
  // 2026-07-23, see engine.js): FIGO adult 24–38d by default, ACOG/AAP's wider 21–45d only when
  // a.developmentallyNormal (cycleStage==='new'). Before that fix this comment claimed parity with
  // the whole-history brief but was aspirational — the whole-history brief actually used a flat
  // [21,45] band for every user via engine.js's a.isHighlyIrregular. Also previously missing the
  // adolescent exception entirely, which this fix adds. Year-scoping the *sample* doesn't change
  // which band applies — developmentallyNormal is a property of the user's own reported cycle
  // stage, not of any single year's data.
  const irregularLo = a.developmentallyNormal ? 21 : 24;
  const irregularHi = a.developmentallyNormal ? 45 : 38;
  const isHighlyIrregular=intervals.length>=2 && (minCycle<irregularLo||maxCycle>irregularHi);

  const questions=buildDoctorQuestions({
    days:yearDays, cycleHistory, intervals, bleedEpisodes,
    isHighlyIrregular, developmentallyNormal:a.developmentallyNormal,
    minCycle, maxCycle,
    // painPatternNote is engine-wide like the notes beside it — analyze() computes no per-year
    // equivalent, so null suppresses the priority here rather than attributing a whole-history
    // pain pattern to one year.
    ovulationPatternNote:null, hotFlashNote:null, spottingPatternNote:null, painPatternNote:null, drspItems:null,
    perimenopauseEarlySignal:null, perimenopauseLateSignal:null,
    // Priority 5's coverage gate is engine-wide, with no per-year equivalent computed by analyze()
    // — passing null suppresses the priority here rather than misattributing a whole-history
    // ovulation-coverage figure to one year, exactly as the engine-wide notes above already do.
    // No regression: this priority was dead code before 2026-08-17 and never appeared in any
    // year report either.
    ovulatoryCycles:null, contraception:null,
    // pbacMenorrhagiaNearMenarche (index task 12) is whole-history like drspItems/ovulatoryCycles
    // above — analyze() computes no per-year equivalent, so null keeps the plain (non-near-menarche)
    // Priority 2b wording here rather than misattributing a whole-history proximity flag to one year.
    pbacMenorrhagiaNearMenarche:null
  });

  const avgLenTxt=lens.length?toLocaleDigits(Math.round(lens.reduce((s,v)=>s+v,0)/lens.length)):'—';
  const avgClTxt=intervals.length?toLocaleDigits(Math.round(intervals.reduce((s,v)=>s+v,0)/intervals.length)):'—';
  const summary=t('medicalBrief.year.summary', {
    year, count: periods.length, avgLen: avgLenTxt, avgCl: avgClTxt,
    firstDate: fmtDate(firstStart,calSystem,{withYear:true}),
    lastDate: fmtDate(lastStart,calSystem,{withYear:true}),
  });

  return {facts, questions, generated:today, summary};
}


// usualSymptoms: display labels of her own usual premenstrual symptoms (Insights computes them
// through notifications.js's usualPmsSymptomIds, the one gate). Shown only under the PMS explanation.
function PhaseChip({phase,usualSymptoms=[]}){
  const labelKeys={menstrual:'phaseChip.label.menstrual',follicular:'phaseChip.label.follicular',ovulation:'phaseChip.label.ovulation',pms:'phaseChip.label.pms',luteal:'phaseChip.label.luteal'};
  const [open,setOpen]=useState(false);
  const [pos,setPos]=useState({top:0});
  const btnRef=useRef();
  const wrapRef=useRef();

  const toggle=()=>{
    if(!open&&btnRef.current){
      const r=btnRef.current.getBoundingClientRect();
      setPos({top:r.bottom+8});
    }
    setOpen(o=>!o);
  };

  useEffect(()=>{
    if(!open)return;
    const h=e=>{if(wrapRef.current&&!wrapRef.current.contains(e.target))setOpen(false);};
    document.addEventListener('mousedown',h);
    return()=>document.removeEventListener('mousedown',h);
  },[open]);

  return (
    <div className="phase-wrap" ref={wrapRef}>
      <span className={`phase-chip phase-${phase}`}>{labelKeys[phase]?t(labelKeys[phase]):phase}</span>
      <button ref={btnRef} className="phase-info-btn" aria-label={t('phaseChip.info.ariaLabel')} onClick={toggle}>{getLocale()==='en'?'?':'\u061F'}</button>
      {open&&PHASE_EXPLANATIONS[phase]&&(
        <div className="phase-tooltip" style={{top:pos.top}}>
          <b>{t(PHASE_EXPLANATIONS[phase].titleKey)}</b> — {t(PHASE_EXPLANATIONS[phase].textKey)}
          {phase==='pms'&&usualSymptoms.length>0&&(
            <span className="phase-tooltip-usual">{t('phaseChip.usualSymptoms.line',{symptoms:usualSymptoms.join(t('phaseChip.usualSymptoms.separator'))})}</span>
          )}
        </div>
      )}
    </div>
  );
}

// Share-sheet message generator — lets a user tell a partner or friend how they're doing right now
// without typing it themselves. Opt-in, no send history stored — nothing here persists who got
// what. Share-first (fewer taps, can target the exact contact directly) with copy-to-clipboard as
// a secondary/fallback action, same reasoning as the VisitBrief drawer just above.
// 2026-07-14 placement decision: this used to be tucked one tap behind the phase-explanation "؟"
// tooltip specifically because the app's threat model includes users being tracked/controlled by
// the person a "partner" message would go to (see AGENTS.md's original 2026-07-09 note for the
// full reasoning). Moved to a standing icon button next to the Insights page title, matching the
// the design reference's header icon, per explicit user decision, after weighing that tradeoff
// directly: the icon's mere presence discloses nothing on its own (it's unlabeled and generic,
// same as every other bare header icon in this app), and unlike the rest of the app's
// coercion-resistant design (decoy mode, hidden lock-screen notification content), the actual
// risk surface here is the message TEXT once composed/sent — which is plain, freely-editable text
// the user fully controls, not something this UI placement decision meaningfully gates. A
// determined coercive reader with device access has strictly better ways to extract the same
// info (screenshots, the exported backup file) than finding this icon, so hiding the trigger
// behind an extra tap didn't do meaningful protective work — it just made a legitimate feature
// harder to discover.
// 2026-08-09 placement decision (further reduces friction in the same direction as the note
// above, not a reversal of it): moved again, from an Insights-page icon that opened this as a
// popup drawer, to a permanent inline section at the bottom of the Calendar tab (Calendar.jsx),
// per explicit user decision matching where the design reference actually shows this card living
// — inline on a page, not in a modal. Insights.jsx's `showShare`/`cycle-share-btn` trigger was
// removed outright rather than kept as a second entry point (explicit user choice, weighed
// against the alternative of duplicate access points to the same feature). Since this component
// now has exactly one caller and is never dismissed, the drawer-overlay/drawer/handle/onClose
// chrome it used to render itself in came out — it's just a plain card now, styled by the
// .share-* rules below (index.css). If this placement is ever revisited, re-read this note plus
// both notes above it first.

// Irregular-cycle guide — see content.jsx IRREGULAR_CYCLE_GUIDE for sourcing/rationale.
//
// Task 30 (2026-09-07, the 2026-09-04 adolescent design review item 5 / the 2026-09-04 adolescent psychology review
// §4.2): stage-aware branch, not just a stage-aware appendix. Before this, a `developmentallyNormal`
// reader saw `adultRange` ("24-38 days is normal") FIRST, then `adolescentNote` appended right after
// it ("no, 21-45 is normal for you") — a direct contradiction on the same card — and then the adult
// `flagPoints`/`closing`, which use the same 24/38-day and <8-periods-a-year thresholds `adultRange`
// just stated, i.e. exactly what `adolescentNote` had just told her was NOT a flag for her. That is
// the "irregular reads as a verdict" failure both research docs name. Now: `adultRange` is skipped
// entirely for her (not shown alongside `adolescentNote`, which becomes the primary range statement),
// and `flagPoints`/`closing` are replaced wholesale by `adolescentFlagPoints`/`adolescentClosing` —
// content that folds in the other adolescent-specific findings this tier shipped (the 3-year
// developmental window from task 27, the menarche-proximity heavy-bleeding flag from task 12, the
// pain discriminators from task 11) into ONE place she can read on her own initiative, framed in the
// register §4.2 names: "this is common, and common things can still be worth asking about" — never a
// dismissal, never a diagnosis. Non-adolescent readers (`developmentallyNormal` false/undefined) are
// byte-identical to before this change.
function IrregularCycleGuide({developmentallyNormal}){
  const g = isolateLatinDeep(irregularCycleGuide());
  const flagPoints = developmentallyNormal ? g.adolescentFlagPoints : g.flagPoints;
  const closing = developmentallyNormal ? g.adolescentClosing : g.closing;
  return (
    <GuideCard header={`${g.title} ${t('irregularCycleGuide.trigger.suffix')}`} title={g.title} experimental>
      <div style={{ fontSize: 12, color: 'var(--text-dim)', lineHeight: 1.7, marginBottom: 10 }}>{g.intro}</div>
      {developmentallyNormal
        ? <div style={{ fontSize: 12, color: 'var(--text-dim)', lineHeight: 1.7, marginBottom: 10 }}>{g.adolescentNote}</div>
        : <div style={{ fontSize: 12, color: 'var(--text)', lineHeight: 1.7, marginBottom: 6 }}>{g.adultRange}</div>}
      <div style={{ fontSize: 13, fontWeight: 500, color: 'var(--text)', marginBottom: 6 }}>{t('irregularCycleGuide.flagPoints.heading')}</div>
      <ul style={{ margin: '0 0 10px', paddingRight: 18, display: 'flex', flexDirection: 'column', gap: 6 }}>
        {flagPoints.map((p, i) => <li key={i} style={{ fontSize: 12, color: 'var(--text-dim)', lineHeight: 1.7 }}>{p}</li>)}
      </ul>
      <div style={{ fontSize: 12, color: 'var(--warning)', lineHeight: 1.7 }}>{closing}</div>
    </GuideCard>
  );
}

// Fever + period (TSS red-flag) guide — see content.jsx FEVER_TSS_GUIDE for sourcing/rationale.

// Doctor visit brief drawer — renders 5 fact rows + up to 3 prioritized questions, generated by
// either generateMedicalBrief() (DataTab's whole-history brief) or generateYearMedicalBrief()
// (Insights' per-year brief). Includes a clipboard copy button. No file is written. `fullReportTab`
// tells the pointer note below where the full "گزارش پزشکی (PDF)" section actually lives, since
// this same drawer is opened from two different tabs — DataTab (where that section really is "همین
// صفحه") and Insights (where it's a different tab, «تب داده‌ها»). Defaults to 'همین صفحه' so
// DataTab's existing call site doesn't need to change.
function VisitBrief({ brief, onClose, fullReportTab=t('visitBrief.panel.defaultReportTabLabel') }) {
  const trap = useFocusTrap(true, onClose);
  const copyText = () => {
    const lines = [t('visitBrief.copy.header', {date: brief.generated}), ''];
    brief.facts.forEach(f => lines.push(f.label+': '+f.value));
    lines.push('', t('visitBrief.copy.questionsHeader'));
    brief.questions.forEach((item, i) => {
      lines.push(toLocaleDigits(i+1)+'. '+item.q);
      if(item.ev) lines.push(t('visitBrief.copy.evidence', {ev: item.ev}));
    });
    const text = lines.join('\n');
    const done = () => haptic();
    if(navigator.clipboard && navigator.clipboard.writeText){
      navigator.clipboard.writeText(text).then(done).catch(() => {
        try{
          const ta=document.createElement('textarea');
          ta.value=text; document.body.appendChild(ta); ta.select();
          document.execCommand('copy'); document.body.removeChild(ta);
          done();
        }catch {}
      });
    } else {
      try{
        const ta=document.createElement('textarea');
        ta.value=text; document.body.appendChild(ta); ta.select();
        document.execCommand('copy'); document.body.removeChild(ta);
        done();
      }catch {}
    }
  };
  return (
    <div className="drawer-overlay" role="dialog" aria-modal="true" aria-label={t('visitBrief.dialog.title')} onClick={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="drawer" ref={trap}>
        <div className="drawer-handle" />
        <div className="drawer-inner">
          <div className="drawer-title">{t('visitBrief.dialog.title')}</div>
          {brief.facts.map((f, i) => (
            <div key={i} className="kv"><span className="k">{f.label}</span><span>{f.value}</span></div>
          ))}
          <div style={{ height: 16 }} />
          <div style={{ fontWeight: 600, marginBottom: 8 }}>{t('visitBrief.panel.questionsHeading')}</div>
          {brief.questions.map((item, i) => (
            <div key={i} style={{ marginBottom: 12 }}>
              <div style={{ fontWeight: 600, fontSize: 13 }}>{toLocaleDigits(i+1)}. {item.q}</div>
              {item.ev && <div style={{ fontSize: 12, color: 'var(--text-dim)', marginTop: 4 }}>{t('visitBrief.panel.evidence', {ev: item.ev})}</div>}
            </div>
          ))}
          <div style={{ height: 8 }} />
          <p style={{ fontSize: 12, color: 'var(--text-dim)', lineHeight: 1.7 }}>
            {t('visitBrief.panel.pointerNote', {reportTab: fullReportTab})}
          </p>
          <div style={{ height: 8 }} />
          <div style={{ display: 'flex', gap: 8 }}>
            <button className="btn btn-ghost" onClick={copyText}>{t('visitBrief.actions.copyButton')}</button>
            <button className="btn btn-quiet" onClick={onClose}>{t('visitBrief.actions.closeButton')}</button>
          </div>
        </div>
      </div>
    </div>
  );
}

// Reproductive-coercion-context safety note — see content.jsx SAFETY_NOTE for the extensive
// sourcing/caution comment (this is the most sensitive content in the app; deliberately no
// hotline/resource name or number). Always-visible (not collapsed like the other guide cards)
// inside the privacy page specifically, since someone reading the privacy policy under duress is
// exactly the reader this note is for — hiding it behind a tap adds friction for the person who
// most needs to see it quickly.

export { PhaseChip, IrregularCycleGuide, generateYearMedicalBrief, encryptBackup, decryptBackup, deriveKeyPBKDF2, generateMedicalBrief, LockSettings, VisitBrief, InstallSettingsRow };
