import React from 'react';
import { monthNames, weekdayNames, diff, fmtDayHeading, fmtDayNum, toLocaleDigits } from '../format.js';
import { DayEditor, MicroInsight, ShareMessage, chev, PregnancyEndCard, PregnancyWarningCard, PostpartumWarningCard } from '../components.jsx';
import { DailyHabitCard } from '../DailyHabit.jsx';
import { FastLogPanel } from '../FastLog.jsx';
import { DaySheet } from '../DaySheet.jsx';
import { nextPeriodHeadline } from '../cycleHeadline.js';
import { calendarFertileWindow, claimablePhase, fertileCountdownDates, fertileTintApplies, forecastWindows, phaseCardKey } from '../forecast.js';
import { adjacentDays, monthView, stepMonth, toGridWeekdays } from '../calendarMonth.js';
import { t } from '../i18n.js';
import { shortName, greetingKey } from '../nameCopy.js';
import { T } from '../T.jsx';
import { SwipeArea } from '../SwipeArea.jsx';
import { NarengiMascot } from '../NarengiMascot.jsx';
import { OneLineHeadline } from '../OneLineHeadline.jsx';
import { narengiState, narengiVariant, narengiOccasionLook, loggedOn } from '../narengi.js';

// Migrated 2026-08-24 (§4B tenth row) — every literal below resolved via t()/<T>. Clinical/
// pregnancy-postpartum copy stays NOT-YET-NATIVE-SPEAKER/CLINICIAN-REVIEWED per AGENTS.md's
// clinical-copy list, unchanged by this move.

// Pixel-snap the calendar's row height onto .cal-grid-wrap as `--cal-row`. The full rationale
// (two reported rendering bugs, one fractional-geometry cause) is on index.css's --cal-row rule;
// read that before changing anything here.
//
// This is a REF CALLBACK, not a hook, and that is load-bearing: Calendar() returns early for the
// no-data empty state before this point in the tree, so a useEffect here would be a conditional
// hook. React 19 calls the function this returns as the ref's cleanup.
function snapCalendarRowHeight(wrap){
  if(!wrap) return undefined;
  const grid=wrap.querySelector('.cal-grid');
  if(!grid) return undefined;
  // Everything below goes through the element's OWN view rather than a bare global. ui-smoke
  // evaluates the app bundle in a context where `window` exists but `getComputedStyle` and
  // `ResizeObserver` are not in lexical scope, so a bare reference is a ReferenceError that takes
  // down the whole render — which is exactly what it did on 2026-09-21, caught by the suite.
  const view=grid.ownerDocument&&grid.ownerDocument.defaultView;
  if(!view||typeof view.getComputedStyle!=='function') return undefined;
  let last='';
  const apply=()=>{
    const gap=parseFloat(view.getComputedStyle(grid).columnGap)||0;
    const col=(grid.getBoundingClientRect().width-gap*6)/7;
    if(!(col>0)) return;
    const dpr=view.devicePixelRatio||1;
    const snapped=`${Math.floor(col*dpr)/dpr}px`;
    // Writing unconditionally would re-enter the observer below on every frame, since the write
    // resizes the very element being observed.
    if(snapped===last) return;
    last=snapped;
    wrap.style.setProperty('--cal-row',snapped);
  };
  apply();
  if(typeof view.ResizeObserver!=='function') return undefined;
  const ro=new view.ResizeObserver(apply);
  ro.observe(grid);
  return ()=>ro.disconnect();
}

// The legend entries that describe one day, in reading order. fertileOpen is a kind of fertile day, so it replaces it.
function dayStateKeys(day){
  return [
    day.today&&'insights.legend.today',
    day.period&&'calendar.legend.period',
    day.spotting&&'calendar.legend.spotting',
    day.predicted&&'calendar.legend.predicted',
    day.pms&&'calendar.legend.pms',
    day.fertileOpen?'calendar.legend.fertileOpen':day.fertile&&'calendar.legend.fertile',
  ].filter(Boolean);
}

function Calendar({a,profileName,fertileNoteDismissedFor,onDismissFertileNote,days,today,calSystem,profile,vy,vm,vNative,setV,sel,setSel,onLog,onSymptom,ping,trackingGoal,enabledSymptoms,drspEnabled,contraception,onEmergencyContraceptionLog,onMissedDoseToggle,isDecoy,openTab,onTabOpened,onRequestDayTab,onOpenProfile,fastLogSetupSeen=false,onFastLogUsed=null,sheetFull=false,setSheetFull=()=>{},onOpenBell=null,onStartDangerCheck=null}){


  // First-run empty state — moved here from Today.jsx (2026-07-11, Today tab removed).
  // Before any data exists there's nothing meaningful to show on a calendar grid, so this
  // short-circuits with the same one-tap "log today's period" CTA Today.jsx used to show.
  if(!a.hasData){
    return (
      <section className="card">
        <div className="empty">
          <T id="calendar.empty.text" values={{br: <br/>}}/>
        </div>
        <div className="divider"/>
        <button className="btn btn-signal" onClick={()=>{onLog(today,{flow:'medium'});ping&&ping(t('calendar.empty.loggedPing'));}}>
          {t('calendar.empty.logTodayButton')}
        </button>
      </section>
    );
  }

  // Day/next-period header — moved here from Today.jsx (2026-07-11), matching the Figma
  // "DAY PERIOD N · X days until next period" screens, which show this header above the
  // calendar grid rather than on the Today tab. Same overdue/nextLabel logic Today.jsx used.
  // §12/fd38ec7 review: extracted to ../cycleHeadline.js 2026-08-18 so its branches are
  // unit-testable. That module's header carries the three rules this line has to obey.
  const {label:nextLabel, overdue, soft:softDue}=nextPeriodHeadline(a, today);

  // Which month is on screen, for all three calendars — src/calendarMonth.js holds the model and
  // its history (moved out 2026-09-25 so it is testable without mounting the app).
  const view=monthView({calSystem, vy, vm, vNative, today});
  const {total, firstDow, cellIso}=view;
  const useHijri=view.kind==='hijri';
  // Total week-rows this month renders as — needed below so .cal-grid-overlay can declare
  // the SAME number of explicit row tracks as .cal-grid. Without this, an overlay grid that
  // only has pills in (say) row 1 never creates rows 2-5 at all; with only one auto-sized
  // row track and a definite container height (position:absolute;inset:0), that lone track
  // stretches (default align-content:stretch) to fill the ENTIRE grid height — which is
  // exactly the "pill is 6 rows tall" bug found 2026-07-13 while verifying live.
  const totalRows=Math.ceil((firstDow+total)/7);

  // predictionsSuspended (postpartumActive || pregnantActive, added 2026-07-30 / extended
  // 2026-08-01): skip the forecast tinting entirely rather than project it from
  // a.lastStart/a.cycleLength — those still reflect pre-pregnancy history until real postpartum
  // cycling resumes (see the `postpartum`/`pregnantSince` param comments on analyze() in
  // engine.js), so projecting them forward here would paint confident-looking colored dots off
  // stale data. Leaving pred/fert/pmsZone empty renders the grid as plain, un-tinted days — same
  // visual result as "no data yet," which is the honest state here too.
  // The projection itself moved to forecast.js on 2026-09-14, value-for-value unchanged, so
  // DayEditor's tab order can react to the SAME predicted days this grid paints (orderDayTabs'
  // `forecast` option). One definition, two consumers — a second copy would drift.
  const{predictedPeriod:pred, fertile:fert, fertileUnconfirmed:fertUnconfirmed, pms:pmsZone}=forecastWindows(a);
  // The dashed tail of a conservative window (forecast.js currentFertileWindow, 2026-10-08): days
  // that are only "fertile" because ovulation is unconfirmed. The legend item and the explanation
  // below the grid appear only while that tail exists, and the note only while today is inside it
  // or before it — once the window is behind her there is nothing left to confirm.
  // Null while the injection is late (forecast.js fertileTintApplies, 2026-12-10): no legend item, no note.
  const fertWin=calendarFertileWindow(a);
  const showUnconfirmedTail=!!(fertWin&&fertWin.unconfirmed);
  // …and not once she has closed it for this cycle (2026-10-08). The dashed days and the legend item
  // stay: closing the explanation must not make the unconfirmed days look confirmed.
  const showUnconfirmedNote=showUnconfirmedTail&&today<=fertWin.end&&fertileNoteDismissedFor!==a.lastStart;

  // Visual state, precomputed once per day (period > predicted > pms precedence, matching
  // the class-assignment logic below) — used to build contiguous range-pill SPANS in one
  // pass, rather than each cell asking its left/right neighbor "are you the same as me?"
  // during render. The old neighbor-lookup approach put the pill's shape (start/mid/end,
  // three different bordered ::after variants) on the interactive cell element itself,
  // which fought CSS-specificity battles with .today/.predicted/.pms-predicted (see the
  // fixed 2026-07-12 week-boundary bleed bug) every time anything else about .cell changed.
  // Precomputing spans decouples "which days form a run" (pure JS, easy to test/reason
  // about) from "how a run is painted" (one plain overlay div per run, positioned by grid
  // column/row — not layered onto the cell button at all).
  // Spotting is its own state (2026-12-05, worklist item 7): drawn as a period day it contradicted the
  // cycle-day headline beside it and split the fertile-window pill. Real logged data, so it still
  // outranks a predicted period or PMS day, exactly as a period day does.
  const stateOf=(iso)=>{
    const e=days[iso];
    if(e&&e.flow==='spotting')return 'spotting';
    if(e&&e.flow!=null)return 'period';
    if(pred.has(iso))return 'predicted';
    if(pmsZone.has(iso))return 'pms';
    return null;
  };

  // dayMeta[d] = {iso, st, col, row} for every real day in the month. col/row are grid
  // coordinates: col is LOGICAL (0 = inline-start of the row), row is the 0-based week row,
  // both derived once from firstDow so the run-scanning pass below never recomputes them.
  const dayMeta=[];
  for(let d=1;d<=total;d++){
    const iso=cellIso(d);
    const idx=firstDow+d-1;
    dayMeta.push({iso,st:stateOf(iso),col:idx%7,row:(idx/7)|0});
  }

  // Build one span per contiguous same-state run WITHIN a row. A run that carries on in the next
  // week is cut there: `cutStart`/`cutEnd` square off and open that end, so 11 | 12–18 reads as one
  // range over two rows, not as two (2026-12-25). An isolated day keeps its own circular cell; a
  // single day that is one end of a longer run is drawn as a pill, so its cut end can show. Pulled out to a standalone
  // function (2026-08-12, UI-audit follow-up) so the fertile-window overlay below can
  // reuse the exact same scan instead of a second near-identical loop.
  const buildRunSpans=(entries,keyFn)=>{
    const runIdx=new Set(); // dayMeta indices that belong to a drawn run — used to
    // suppress the individual cell's own fill/border below, since the overlay pill paints it.
    const spans=[];
    for(let i=0;i<entries.length;){
      const key=keyFn(entries[i]);
      if(!key){i++;continue;}
      let j=i;
      while(j+1<entries.length&&keyFn(entries[j+1])===key&&entries[j+1].row===entries[i].row)j++;
      const cutStart=i>0&&keyFn(entries[i-1])===key;
      const cutEnd=j+1<entries.length&&keyFn(entries[j+1])===key;
      if(j>i||cutStart||cutEnd){
        spans.push({key,row:entries[i].row,colStart:entries[i].col,colEnd:entries[j].col,cutStart,cutEnd});
        for(let k=i;k<=j;k++)runIdx.add(k);
      }
      i=j+1;
    }
    return{spans,runIdx};
  };
  const{spans:statePills,runIdx:stateRunsInRow}=buildRunSpans(dayMeta,e=>e.st);
  const monthHasSpotting=dayMeta.some(e=>e.st==='spotting');
  const pillSpans=statePills.map(({key,...span})=>({st:key,...span}));
  const cutClass=p=>(p.cutStart?' cut-start':'')+(p.cutEnd?' cut-end':'');

  // Fertile-window overlay (added 2026-08-12, UI-audit follow-up): the audit correctly
  // flagged that a 7-day fertile window used to render as 7 individual bordered circles in a
  // row — visually busier than the period/predicted/pms runs above, which already merge into
  // one pill. Built as its OWN pass rather than folded into stateOf()'s state (period >
  // predicted > pms precedence) because fertile is a genuinely independent overlay — a day can
  // legitimately be both "predicted period" and "fertile" for a very short cycle, and neither
  // should suppress the other the way period/predicted/pms do among themselves.
  // Two keys, so a likely run and an unconfirmed run that touch become two pills — solid, then dashed.
  // Where the window crosses a PMS or predicted-period run, its pill is drawn INSET inside that
  // run's pill (2026-10-08). Drawn at the same size, the two outlines landed on each other and read
  // as one broken shape — the screenshot that started this change.
  const fertileKey=e=>{
    if(!fert.has(e.iso)||e.st==='period')return null;
    const kind=fertUnconfirmed.has(e.iso)?'fertile-open':'fertile';
    return (e.st==='pms'||e.st==='predicted'||e.st==='spotting')?kind+' range-pill-inset':kind;
  };
  const{spans:fertilePills,runIdx:fertileRunsInRow}=buildRunSpans(dayMeta,fertileKey);
  const runsInRow=new Set([...stateRunsInRow,...fertileRunsInRow]);

  const cells=[];
  // The neighbouring months' dates fill the first and last week rows, dimmed and inert (2026-10-11,
  // the design Figma frame). `blank` keeps them out of every selector that means "a day of this month".
  const adj=adjacentDays(view,{vy,vm,calSystem,today});
  adj.lead.forEach((n,i)=>cells.push(<div key={'b'+i} className="cell blank adj" aria-hidden="true"><span className="num">{toLocaleDigits(n)}</span></div>));
  for(let d=1;d<=total;d++){
    const {iso}=dayMeta[d-1];
    const cls=['cell'];
    if(iso===today)cls.push('today');
    const isSpottingDay=days[iso]&&days[iso].flow==='spotting';
    const isPeriodDay=days[iso]&&(days[iso].flow!=null)&&!isSpottingDay;
    if(isPeriodDay)cls.push('period');
    else if(isSpottingDay)cls.push('spotting');
    else if(pred.has(iso))cls.push('predicted');
    if(fert.has(iso)&&!isPeriodDay)cls.push('fertile');
    if(fertUnconfirmed.has(iso)&&!isPeriodDay)cls.push('fertile-open');
    if(pmsZone.has(iso)&&!isPeriodDay&&!isSpottingDay&&!pred.has(iso))cls.push('pms-predicted');
    // Part of a multi-day run (state OR the independent fertile-window overlay) — hand its own
    // fill/border off to the overlay pill instead of painting one itself, so the pill reads as
    // one continuous shape.
    if(runsInRow.has(d-1))cls.push('in-run');
    const d0=days[iso];
    // Narrowed 2026-07-13 per explicit request: this dot used to fire for ANY logged field
    // (symptoms, BBT, LH, mucus, energy, pain) — cluttering the month view with a dot on
    // almost every tracked day. Now it only means "this day has a written note," which is
    // the one thing you can't see from the cell's other state colors/rings at a glance.
    if(d0&&d0.notes)cls.push('has-symptoms');
    if(iso===sel)cls.push('sel');
    // Future dates can't have real logged data yet — keep them visible (predicted/fertile/PMS
    // tints still show, since those are legitimate forecasts) but unclickable, so a mis-tap can't
    // open the day editor and let someone log a period/symptom on a day that hasn't happened.
    const isFuture=iso>today;
    if(isFuture)cls.push('future');
    // What the colours say, for a screen reader (2026-12-23, P16): the legend's own words. Without it a day was read as
    // a bare number, so a blind user could not tell a period day from any other.
    const stateKeys=dayStateKeys({
      period:isPeriodDay, spotting:isSpottingDay, predicted:cls.includes('predicted'), pms:cls.includes('pms-predicted'),
      fertileOpen:cls.includes('fertile-open'), fertile:cls.includes('fertile'), today:iso===today,
    });
    // `d` is 1-based within the rendered month, so it IS the day-of-month in every calendar — the
    // grid starts at the 1st of the Jalali, Gregorian or Hijri month. No per-cell conversion.
    cells.push(<button key={iso} className={cls.join(' ')} disabled={isFuture} aria-disabled={isFuture}
      onClick={()=>{ if(isFuture)return; setSheetFull(false); setSel(iso===sel?null:iso); }}>
      <span className="num">{fmtDayNum(d,d,useHijri?'hijri':calSystem,d)}</span>
      {stateKeys.length>0&&<span className="sr-only">{stateKeys.map(key=>t(key)).join(', ')}</span>}
      {d0&&d0.sex&&d0.sex.happened && <span className="cell-heart" aria-hidden="true">♥</span>}</button>);
  }
  adj.trail.forEach((n,i)=>cells.push(<div key={'t'+i} className="cell blank adj" aria-hidden="true"><span className="num">{toLocaleDigits(n)}</span></div>));

  // Overlay pills: plain divs placed by explicit grid-column/grid-row coordinates, one per
  // multi-day run. Grid track numbers are 1-based and already reading-direction-aware (track
  // 1 is always the inline-start-most column CSS Grid renders, matching col=0 above) — no
  // direction-flipping math needed here, unlike the old ::after inset-inline juggling.
  //
  // 2026-07-13 correction: these MUST render in their own separate grid container
  // (`.cal-grid-overlay`, see JSX below), NOT as siblings of the day cells inside `.cal-grid`
  // itself — rendering cells-before-pills in the same grid (the previous "fix") did NOT
  // actually solve the collision. Per the CSS Grid spec, ALL explicitly-positioned items in a
  // grid are placed in a pre-pass BEFORE auto-placement runs, regardless of DOM order — so an
  // explicitly-placed pill still reserves its target cells and pushes the auto-placed day
  // buttons elsewhere, no matter which one appears first in markup. Confirmed live: a 2-day
  // period run rendered its pill over the month's leading blank cells while the real day-1/
  // day-2 buttons got auto-placement-shifted two tracks over. A second, independent grid
  // (same column template + gap, absolutely positioned on top, containing ONLY pills) has no
  // shared auto-placement cursor with the cells' grid, so there is nothing left to collide.
  const pills=[
    ...pillSpans.map((p,i)=>(
      <div key={'pill'+i} aria-hidden="true" className={`range-pill range-pill-${p.st}${cutClass(p)}`}
        style={{gridRow:p.row+1,gridColumnStart:p.colStart+1,gridColumnEnd:p.colEnd+2}}/>
    )),
    ...fertilePills.map((p,i)=>(
      <div key={'fpill'+i} aria-hidden="true" className={`range-pill range-pill-${p.key}${cutClass(p)}`}
        style={{gridRow:p.row+1,gridColumnStart:p.colStart+1,gridColumnEnd:p.colEnd+2}}/>
    )),
  ];

  // prev/next step the month of the calendar ON SCREEN — see stepMonth in calendarMonth.js.
  const go=dir=>{ const c=stepMonth(view,{vy,vm},dir); setV(c.vy,c.vm,c.native); };
  const prev=()=>{ go(-1); setSel(null); };
  const next=()=>{ go(1); setSel(null); };

  let selJ=null;
  if(sel)selJ=fmtDayHeading(sel,today,calSystem);
  const selEntry=sel?days[sel]:null;
  const selDay=selEntry&&selEntry.flow!=null?selEntry:null;
  const selEpisode=sel?(a.bleedEpisodes||[]).find(e=>sel>=e.start&&sel<=e.end):null;

  // Remaining-days-in-current-phase estimate (added 2026-08-09, the maintainers' request): the headline
  // below only ever showed "day X of cycle" + "N days until next period" — nothing said how much
  // longer the CURRENT phase (most often asked about while bleeding) is expected to keep going.
  // Every one of these is a personalized-average/heuristic estimate, never a guarantee, so each
  // phrasing leads with "معمولاً"/"تقریباً" (usually/roughly) — same honesty bar as `nextLabel`'s
  // own softDue phrasing above. Returns null (renders nothing) whenever the underlying number
  // would be zero/negative or otherwise not meaningful, rather than showing a confusing value.
  // The phase she may be told she is in (claimablePhase, forecast.js; 2026-10-03) drives the
  // remaining-days line, the phase note and the share message below.
  const phase=claimablePhase(a);
  const phaseRemaining=(a.hasData && !a.predictionsSuspended)?(()=>{
    if(phase==='menstrual'){
      const left=a.periodLength-a.cycleDay;
      return left<=0?t('calendar.phaseRemaining.menstrual.done'):t('calendar.phaseRemaining.menstrual.daysLeft',{days:left, count:left});
    }
    if(phase==='follicular'){
      const left=diff(today,fertileCountdownDates(a).start);
      return left>0?t('calendar.phaseRemaining.follicular.startsIn',{days:left, count:left}):null;
    }
    if(phase==='luteal'){
      const left=diff(today,a.pmsStart);
      return left>0?t('calendar.phaseRemaining.luteal.endsIn',{days:left, count:left}):null;
    }
    // No PMS line (removed 2026-11-29, user report): in PMS "time left in this phase" IS the
    // days-to-next-period figure the sub-headline already shows one line up, and its «این علائم»
    // spoke of symptoms she may never have logged. Don't add it back as a reworded duplicate.
    return null;
  })():null;

  const narengiNow = narengiState({ days, today, hour: new Date().getHours() });

  const titleLabel=view.kind==='hijri'?monthNames('hijri')[view.month-1]
    :view.kind==='gregorian'?`${monthNames('gregorian')[view.month-1]} ${view.year}`:monthNames('jalali')[view.month-1];
  const titleYear=view.kind==='hijri'?toLocaleDigits(view.year):view.kind==='gregorian'?null:toLocaleDigits(view.year);
  const weekLabels=toGridWeekdays(view.kind, weekdayNames(view.kind));

  return (
    <>
    {/* postpartumActive/pregnantActive (added 2026-07-30, extended 2026-08-01): replace the
        cycle-day/countdown headline entirely — both numbers below it are computed from
        a.cycleDay/a.daysToNext, which are anchored to a.lastStart and would just show a huge,
        meaningless day-count off stale pre-pregnancy data. Plain, honest status text instead; LAM
        status (if breastfeeding was disclosed) is genuinely factual and safe to show here, unlike
        a predicted date would be. NOT-YET-NATIVE-SPEAKER/CLINICIAN-REVIEWED copy — see AGENTS.md's
        clinical-copy list. */}
    {/* isDecoy check (added 2026-08-09, IA/coercion-model fix): pregnantActive/postpartumActive
        come from top-level profile fields (pregnantSince/postpartumSince) that applyDecoyStrip
        never touches — unlike sex/notes/drsp, they aren't per-day fields, so they were reaching
        this headline unfiltered even in decoy mode. Since this headline is the very first thing
        rendered on the default tab, showing "بارداری"/"دوران پس از زایمان" here defeated decoy
        mode's whole purpose. Under decoy, show the same boring, generic explanation regardless of
        which real state is active — the specific reason is exactly what must not surface.
        2026-12-23 (fix list P3): and that «generic» sentence was itself the tell. It appeared ONLY while she was
        pregnant or had recently given birth, so anyone who knew the app could read it. Under decoy: no headline. */}
    {a.hasData && isDecoy && (a.pregnantActive || a.postpartumActive) ? null
    : a.hasData && a.pregnantActive ? (
      <section className="card" style={{marginBottom:14}}>
        <div className="eyebrow" role="heading" aria-level="2">{t('calendar.pregnantActive.eyebrow')}</div>
        <p className="note" style={{marginTop:0,marginBottom:0,lineHeight:1.9}}>
          {t('calendar.pregnantActive.text')}
        </p>
        {/* Opens itself once she logs a danger sign (2026-10-04, survey case 21); `key` re-mounts it
            so a sign logged while the card is on screen opens it too. */}
        <PregnancyWarningCard key={a.pregnancyDangerSign ? 'open' : 'closed'} open={!!a.pregnancyDangerSign}
          onStartCheck={onStartDangerCheck ? () => onStartDangerCheck('pregnancy') : null}/>
      </section>
    ) : a.hasData && a.postpartumActive ? (
      <section className="card" style={{marginBottom:14}}>
        <div className="eyebrow" role="heading" aria-level="2">{t('calendar.postpartumActive.eyebrow')}</div>
        <p className="note" style={{marginTop:0,marginBottom:a.lamLikelyEffective!=null?8:0,lineHeight:1.9}}>
          {t('calendar.postpartumActive.text')}
        </p>
        {a.lamLikelyEffective!=null && (
          <p className="note" style={{margin:0,lineHeight:1.9,color:'var(--text-dim)',fontSize:13}}>
            {a.lamLikelyEffective
              ? t('calendar.postpartumActive.lamActive')
              : t('calendar.postpartumActive.lamInactive')}
          </p>
        )}
        <PostpartumWarningCard onStartCheck={onStartDangerCheck ? () => onStartDangerCheck('afterBirth') : null}/>
      </section>
    ) : a.hasData && (
      <section className="cycle-headline-block">
        {/* Narengi (2026-09-30): only in THIS branch. The pregnancy/postpartum cards and the decoy
            generic headline above stay character-free. Driven by `days` = displayDays, so under
            decoy it reflects exactly what the decoy view shows — hiding it there would itself be a
            tell. State rule and why it never reads a predicted phase: ../narengi.js. */}
        <div className="cycle-headline-row">
          <div className="cycle-headline-text">
            {shortName(profileName) && <p className="cycle-headline-greeting">{t(greetingKey(new Date().getHours()), {name: shortName(profileName)})}</p>}
            <OneLineHeadline className="cycle-headline"><T id="calendar.headline.cycleDay" values={{day: <span className="num cycle-headline-num">{toLocaleDigits(a.cycleDay)}</span>}}/></OneLineHeadline>
            {nextLabel && <p className="cycle-headline-sub">{softDue
              ? (a.unusuallyLongCycle && onOpenBell
                // The bell holds the advice for a long cycle, so this line leads there (2026-12-23).
                ? <button type="button" className="cycle-headline-link" onClick={onOpenBell}>{nextLabel}</button>
                : <span>{nextLabel}</span>)
              : <><span className="num">{nextLabel}</span> {overdue?t('calendar.headline.overdueSuffix'):t('calendar.headline.dueSuffix')}</>}</p>}
            {phaseRemaining && <p className="cycle-headline-phase-remaining">{phaseRemaining}</p>}
          </div>
          <NarengiMascot state={narengiNow} variant={narengiVariant({ state: narengiNow, dateIso: today, decoy: isDecoy })}
            occasionLook={narengiOccasionLook({ state: narengiNow, dateIso: today })} logged={loggedOn(days, today)}/>
        </div>
      </section>
    )}
    <section className="card cal-section">
      {/* The swipe area opens HERE, not at the grid. The 7xN grid is well under half of what
          reads as "the calendar" — the month title, the nav row, the legend and the weekday
          header are all inside the same card, and a swipe that starts on any of them was landing
          on dead space. The user reports that as "swiping doesn't work", correctly. It closes
          just below the grid: DayEditor is NOT inside it, because that panel has its own
          horizontally-draggable controls. */}
      <SwipeArea onPrev={prev} onNext={next} className="cal-swipe">
      {/* Prev and next sit at the two edges with the title centred between them (2026-10-11, design reference). DOM order is prev, title, next, so RTL puts "previous" on the right. */}
      <div className="cal-head">
        <button className="iconbtn cal-nav-btn cal-nav-prev" aria-label={t('calendar.nav.prevMonth')} onClick={prev}>{chev('r')}</button>
        <div className="cal-title">{titleLabel} {titleYear&&<span className="num">{titleYear}</span>}</div>
        <button className="iconbtn cal-nav-btn cal-nav-next" aria-label={t('calendar.nav.nextMonth')} onClick={next}>{chev('l')}</button>
      </div>

      <div className="cal-legend">
        <span className="cal-leg"><i className="leg-dot leg-period" aria-hidden="true"/>{t('calendar.legend.period')}</span>
        <span className="cal-leg"><i className="leg-dot leg-pred" aria-hidden="true"/>{t('calendar.legend.predicted')}</span>
        <span className="cal-leg"><i className="leg-dot leg-pms" aria-hidden="true"/>{t('calendar.legend.pms')}</span>
        {fertileTintApplies(a) && <span className="cal-leg"><i className="leg-dot leg-fertile" aria-hidden="true"/>{t('calendar.legend.fertile')}</span>}
      </div>
      {/* The conditional items get their own line, so the four above always stay in one row. Spotting
          is named only while the month on screen has a spotting day (2026-12-05). */}
      {(showUnconfirmedTail||monthHasSpotting) && <div className="cal-legend cal-legend-extra">
        {monthHasSpotting && <span className="cal-leg"><i className="leg-dot leg-spotting" aria-hidden="true"/>{t('calendar.legend.spotting')}</span>}
        {showUnconfirmedTail && <span className="cal-leg"><i className="leg-dot leg-fertile-open" aria-hidden="true"/>{t('calendar.legend.fertileOpen')}</span>}
      </div>}

      <div className="cal-weekdays">{weekLabels.map((w,i)=><div key={i}>{w}</div>)}</div>
      {/* Two independent grids stacked via .cal-grid-wrap, NOT one grid holding both cells
          and pills — see the long comment above `pills` for why mixing them in one grid
          doesn't work regardless of DOM order. `.cal-grid` keeps its normal auto-placed
          cells, untouched. `.cal-grid-overlay` is absolutely positioned over it with the
          identical column template/gap and holds ONLY the explicitly-placed pills, so
          there's no shared auto-placement cursor for the two sets of items to fight over. */}
      <div className="cal-grid-wrap" ref={snapCalendarRowHeight}>
        <div className="cal-grid">{cells}</div>
        <div className="cal-grid-overlay" style={{gridTemplateRows:`repeat(${totalRows},var(--cal-row,1fr))`}}>{pills}</div>
      </div>
      </SwipeArea>

      {/* Why the dashed days are there and how she closes them (2026-10-08). The action opens TODAY
          on the clinical tab, where the morning temperature is logged — the only input that can
          confirm ovulation. Never the sex tab (AGENTS.md: defaultTab is never 'sex'). */}
      {showUnconfirmedNote && (
        <div className="cal-fertile-note">
          <button type="button" className="cal-fertile-note-close" aria-label={t('app.banner.close')}
            onClick={()=>{ if(onDismissFertileNote) onDismissFertileNote(); }}>×</button>
          {/* Two causes, two sentences: no temperature shift yet (signs seen, or a calendar window
              held open while she takes temperatures), or nothing but the calendar to go on. */}
          <p className="cal-fertile-note-text">{fertWin.basis==='calendar'&&!fertWin.heldForShift?t('calendar.fertileOpen.noteCalendar'):t('calendar.fertileOpen.note')}</p>
          <button type="button" className="cal-fertile-note-action"
            onClick={()=>{ setSel(today); if(onRequestDayTab) onRequestDayTab('clinical'); }}>
            {t('calendar.fertileOpen.action')}
          </button>
        </div>
      )}

    </section>
    {/* MicroInsight — per the design draft (screen 2) the phase note is a soft gray card
        BELOW the calendar grid, under a hairline divider — not a card above it. Moved
        2026-07-12; styling lives in .micro-section (index.css design-system layer). */}
    <section className="micro-section">
      <MicroInsight phase={phaseCardKey(a,today)}/>
    </section>
    {/* Today's micro-habits, moved here 2026-09-22 when the Twin tab was retired. Under the phase
        note and above the share block: it is a suggestion, so it belongs below the facts. Renders
        nothing under decoy, or when the engine has nothing to offer — see DailyHabit.jsx. */}
    {/* recentPregnancyEnd (added 2026-09-24): engine.js computes it from the decoy-emptied history,
        so it is already null under decoy; the isDecoy check is belt-and-braces for a surface that
        must never appear in front of whoever is holding the phone. */}
    {a.recentPregnancyEnd && !isDecoy && <PregnancyEndCard onStartCheck={onStartDangerCheck ? () => onStartDangerCheck('pregnancyEnded') : null}/>}
    <DailyHabitCard a={a} days={days} today={today} isDecoy={isDecoy}/>
    {/* ShareMessage — moved here (2026-08-09) as a permanent inline section at the bottom of the
        Calendar tab, replacing the old Insights-page icon that opened it as a popup drawer. See
        ShareMessage's own comment in components.jsx for the full placement history. */}
    <ShareMessage phase={phase}/>
    {/* The day editor lives in a bottom sheet (2026-10-11, DaySheet.jsx) — it used to open inline
        below the grid. Tapping a date PEEKS it (no backdrop, the month stays tappable); a section tap,
        the handle or a deep link opens it FULL. On TODAY the fast log's controls sit at the top of
        the same sheet — the only place they live since the headline pill went (2026-10-11). The sheet
        is black with its own dark tokens in both themes (2026-10-12); the month above is back on the page. */}
    {sel&&(
      <DaySheet title={selJ} ariaLabel={selJ} full={!!sheetFull}
        expandRequest={!!openTab} onExpand={()=>setSheetFull(true)} onCollapse={()=>setSheetFull(false)}
        onClose={()=>{ setSheetFull(false); setSel(null); }}>
        {sel===today && (
          <FastLogPanel profile={profile} a={a} today={today} entry={days[today]} isDecoy={isDecoy}
            drspEnabled={drspEnabled} enabledSymptoms={enabledSymptoms}
            setupSeen={fastLogSetupSeen} onUsed={onFastLogUsed}
            onLog={onLog} onSymptom={onSymptom} onMissedDoseToggle={onMissedDoseToggle}
            onOpenTab={tab=>{ if(onRequestDayTab) onRequestDayTab(tab); }}
            onOpenProfile={onOpenProfile ? ()=>{ setSheetFull(false); setSel(null); onOpenProfile(); } : null}/>
        )}
        <DayEditor iso={sel} label={selJ} showDate={false} onSectionOpen={()=>setSheetFull(true)} data={selDay} entry={selEntry} episode={selEpisode} profile={profile} onLog={onLog} onSymptom={onSymptom} trackingGoal={trackingGoal} enabledSymptoms={enabledSymptoms} drspEnabled={drspEnabled} a={a} contraception={contraception} onEmergencyContraceptionLog={onEmergencyContraceptionLog} onMissedDoseToggle={onMissedDoseToggle} openTab={openTab} onTabOpened={onTabOpened}/>
      </DaySheet>
    )}
    {/* While the sheet only peeks, the page behind it must still be able to scroll its last section
        clear of it. */}
    {sel&&!sheetFull&&<div className="day-sheet-spacer" aria-hidden="true"/>}
    </>
  );
}

export { Calendar };
