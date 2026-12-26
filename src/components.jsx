// LOCALIZATION STATUS (2026-08-23): the original 8-row components.jsx table in
// the i18n migration plan is now COMPLETE, across nine passes in one day:
//   1. Option/tab LABEL catalogs — DAY_TAB_META, FlowPicker's `opts`, GranularSymptomGrid's
//      `levelLabels`, PainCard's four option arrays.
//   2. BleedClassificationCard.
//   3. DrspCard / DrspCoreDomainChart / DrspLegend / DrspReportGrid.
//   4. PbacScoreBar / PbacCounterRow / PbacCard.
//   5. MucusPicker / LhPicker / ContraceptionControl.
//   6. DayEditor's own JSX literals.
//   7. MedicalReport.
//   8. buildDoctorQuestions (CLINICAL — extra care; DRSP copy stayed byte-identical to the
//      2026-08-02 review).
//   9. PrivacyPolicy — done LAST, since this text is load-bearing for the app's
//      privacy CLAIMS, not merely their accuracy. Moved verbatim; PRIVACY.md (root) needed no
//      edit, since nothing here changed except where the string lives.
// Every pass moved copy VERBATIM (never reworded) and most added a render test where none
// existed — see each key block's own header comment in messages.fa.js for review status,
// dedup notes, and the specific test file. What's genuinely left in this file: nothing from the
// original table. See the i18n migration plan for what's next elsewhere in the app,
// and its §3 for the rules (verbatim moves, three-segment keys, no dynamic keys, no `t` shadowing)
// that every one of these passes had to re-learn the hard way at least once.

import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { addISO, diff, fmtDate, getLocale, toLatinDigits, toLocaleDigits, todayISO } from './format.js';
import { ADOLESCENT_CYCLE_MAX_DAYS, ADOLESCENT_CYCLE_MIN_DAYS, canonSym, cycleRowsFromStarts, detectThermalShift, hasMissableDose, mrsScoreFor, pbacDayScore, PBAC_MENORRHAGIA_THRESHOLD, VAGINAL_SYMPTOM_IDS, DISCHARGE_CONSISTENCY_IDS, DISCHARGE_ODOR_IDS } from './engine.js';
import { DAY_TAB_IDS, daySectionLogged, orderDayTabs } from './profileControls.js';
import { dayForecast, measuredIrregularity } from './forecast.js';
import { PREGNANCY_WARNING_KEYS, POSTPARTUM_WARNING_KEYS, PREGNANCY_END_RED_FLAG_KEYS } from './dangerCheck.js';
import { I, IcoHintMark, IcoInfoMark, IcoContextQuestion, IcoEcPill, IcoWarning, IcoChevronDown, IcoArrowCircleLeft, IcoArrowCircleRight, IcoCheck, IcoLock, IcoPill, IcoSecPeriod, IcoSecFluid, IcoSecSex, IcoSecSymptoms, IcoSecEnergy, IcoSecTemp, IcoSendTilted, IcoChatBubbles } from './icons.jsx';
import { ENERGY_LEVELS, MUCUS_TYPES, SYMPTOM_SHEET_GROUPS, SYMPTOMS, SYMPTOMS_PERIOD, SYMPTOMS_PMS, SYMPTOMS_POSTPERIOD, poolSymptoms, sortByUsage } from './symptoms.jsx';
import { DRSP_ITEMS, DRSP_SCALE, DRSP_BY_SCREEN, DRSP_ID_TO_N, DRSP_DOMAIN_LABEL_KEYS, DRSP_DOMAIN_ORDER, DRSP_CORE_IDS, summarizeDrspItems, drspDoctorTier } from './drsp.jsx';
import { haptic, hashPin, scrollIntoViewSafe, useFocusTrap } from './lib.js';
import { clearPinTries, formatWait, pinWaitLeft, recordWrongPin } from './pinDelay.js';
import { t } from './i18n.js';
import { bbtFieldState, bbtNextStored, bbtNormalize } from './bbtEntry.js';
import { CRISIS_LINES, CRISIS_LINE_SYMPTOMS, crisisLinesShown } from './crisisLines.js';
import { isAdolescent } from './wiki/wikiAudience.js';
import { T } from './T.jsx';
import { ExperimentalBadge } from './ExperimentalBadge.jsx';
import { showsTranslationBadge } from './translationReview.js';
import { isolateLatinDeep } from './bidi.js';
// JalaliPicker and SelectableCard live in pickers.jsx since 2026-11-17 (the first-run onboarding
// screen needs them without this file); still exported from here, so no importer had to change.
import { JalaliPicker, SelectableCard } from './pickers.jsx';
import { contraceptionSinceBounds } from './contraceptionDates.js';
// useInstallPrompt and InstallBanner live in installPrompt.jsx since 2026-11-17 (the first-run
// onboarding screen shows the banner before this file has loaded); still exported from here.
import { InstallBanner, useInstallPrompt } from './installPrompt.jsx';
import { DISTURBANCES, PHASE_LABELS, regularityLabel, PHASE_EXPLANATIONS, MICRO_INSIGHTS, microInsight, SYMPTOM_CONTEXT, dischargeSelfCheck, painSelfCheck, bleedSelfCheck, bbtGuide, feverTssGuide, painReliefGuide, emergencyContraceptionGuide, birthControlComparisonGuide, safetyNote, SHARE_MESSAGES } from './content.jsx';
import { notifEngine } from './notifications.js';
import { generateDailyFeed } from './feed.js';

// Calendar month-nav glyph — redrawn as the design-style circled arrow (arrow-circle-left/
// right.svg) instead of a bare chevron, so the prev/next buttons match the Figma frames' round
// nav controls. `dir` keeps its original 'l'/'r' contract; only the rendered icon changed.
const chev=dir=>(dir==='r'?<IcoArrowCircleRight size={26}/>:<IcoArrowCircleLeft size={26}/>);


// Onboarding + its OnboardCard/IllustC/IllustL helpers moved to src/Onboarding.jsx on 2026-08-16
// (PROFILE_ONBOARDING_SPEC.md §7). The rewrite turned a fixed 6-step wizard into a branching flow
// driven by shouldAsk() predicates in src/profileControls.js, which is a large enough surface to
// deserve its own file — and this one was already ~3,700 lines. Nothing else here referenced those
// helpers (checked by grep before the move); `Onboarding` is no longer re-exported from this file,
// App.jsx imports it from its new home directly.


// The flow drops, drawn from the design 2026-10-13 frame: the frame's own 16×20 drop outline, and a
// fill whose top is a rounded DOME (the frame's liquid shape), not a flat cut. Each drop always
// shows its own level — about a third for spotting, half, two thirds, full for heavy — so the
// four read as a scale before anything is chosen. currentColor: text colour at rest, the signal
// colour once selected (.glyph-btn.on).
const DROP_OUTLINE = 'M8.7 .21C8.34-.07 7.84-.07 7.48.21C5.58 1.66-.03 6.39 0 11.9C0 16.36 3.63 20 8.1 20C12.57 20 16.2 16.37 16.2 11.91C16.21 6.48 10.59 1.67 8.7.21Z';
const DROP_DOME = 'M8.593 7.137C8.237 6.955 7.743 6.955 7.388 7.137C5.511 8.079-.03 11.153 0 14.735C0 17.634 3.585 20 8 20C12.415 20 16 17.64 16 14.741C16.01 11.212 10.459 8.086 8.593 7.137Z';
const DROP_DOME_HEIGHT = 13;              // the frame's dome rises 13 of the drop's 20 units
const FLOW_FILL_HEIGHT = [7, 10, 13];     // spotting, light, medium; heavy is the whole drop
function FlowDroplet({level}){
  const id=`dc${level}`;
  const h=FLOW_FILL_HEIGHT[level-1];
  return(
    <svg width="18" height="22" viewBox="-.9 -.9 18 21.8" aria-hidden="true">
      <defs><clipPath id={id}><path d={DROP_OUTLINE}/></clipPath></defs>
      {level===4
        ? <path d={DROP_OUTLINE} fill="currentColor"/>
        : <path d={DROP_DOME} fill="currentColor" clipPath={`url(#${id})`}
            transform={`translate(0 20) scale(1 ${h/DROP_DOME_HEIGHT}) translate(0 -20)`}/>}
      <path d={DROP_OUTLINE} fill="none" stroke="currentColor" strokeWidth="1.5" strokeMiterlimit="10"/>
    </svg>
  );
}

// An explanatory line under a control in the day sheet: the frame's 16px mark at the line's start
// (a circle with a short bar over a dot — drawn from the design 2026-10-14 frame, not IcoInfo's
// "i"), then short dim text. One shape for every panel, so a hint never reads as one more control.
function SheetHint({children}){
  return (
    <p className="sheet-hint">
      <IcoHintMark/>
      <span>{children}</span>
    </p>
  );
}

function FlowPicker({value,onChange}){
  const opts=[{v:'spotting',labelKey:'flow.label.spotting',level:1},{v:'light',labelKey:'flow.label.light',level:2},{v:'medium',labelKey:'flow.label.medium',level:3},{v:'heavy',labelKey:'flow.label.heavy',level:4}];
  return(
    <div className="editor-section">
      {/* No visible title: the row above already reads «خونریزی»; the group's aria-label names it. */}
      <div className="glyph-row" role="group" aria-label={t('flowPicker.group.ariaLabel')}>
        {opts.map(({v,labelKey,level})=>(
          <button key={v} type="button" className={'glyph-btn'+(value===v?' on':'')} onClick={()=>onChange(v)} aria-pressed={value===v} aria-label={t(labelKey)}>
            <FlowDroplet level={level}/>
            <span className="glyph-label">{t(labelKey)}</span>
          </button>
        ))}
      </div>
      <SheetHint>{t('flowPicker.hint.text')}</SheetHint>
    </div>
  );
}

// The energy (day quality) faces, very low at the RTL start to great, the level word under each face.
// ONE picker for the day sheet's energy row and the fast log (2026-11-08: the fast log had drifted to
// coloured-dot pills; the maintainers chose the faces). The caller decides what a tap does (both clear on a re-tap).
function EnergyPicker({value,onChange}){
  return(
    <div className="glyph-row" role="group" aria-label={t('dayTab.label.energy')}>
      {ENERGY_LEVELS.map(({v,labelKey})=>(
        <button key={v} type="button" className={'glyph-btn'+(value===v?' on':'')} aria-pressed={value===v} onClick={()=>onChange(v)}>
          <EnergyFace level={v}/>
          <span className="glyph-label">{t(labelKey)}</span>
        </button>
      ))}
    </div>
  );
}

function LockScreen({lock,onUnlock,onDecoy}){
  const[pin,setPin]=useState('');
  const[err,setErr]=useState(false);
  const trap=useFocusTrap(true);
  const[waitLeft,setWaitLeft]=useState(pinWaitLeft);
  useEffect(()=>{
    if(!waitLeft) return undefined;
    const timer=setTimeout(()=>setWaitLeft(pinWaitLeft()),Math.min(1000,waitLeft));
    return ()=>clearTimeout(timer);
  },[waitLeft]);
  const matches=async(hash,salt)=>!!hash && await hashPin(pin,salt)===hash;
  const submit=async()=>{
    if(!pin||pinWaitLeft()) return;
    if(await matches(lock.hash,lock.salt)){ clearPinTries(); setErr(false); onUnlock(); return; }
    if(await matches(lock.decoyHash,lock.decoySalt||lock.salt)){ clearPinTries(); setErr(false); (onDecoy||onUnlock)(); return; }
    recordWrongPin();
    setErr(true); setPin(''); setWaitLeft(pinWaitLeft());
  };
  return (
    <div ref={trap} role="dialog" aria-modal="true" aria-label={t('lockScreen.dialog.ariaLabel')} style={{position:'fixed',inset:0,background:'var(--bg)',display:'flex',flexDirection:'column',
      alignItems:'center',justifyContent:'center',gap:18,zIndex:200,padding:24}}>
      <div style={{width:56,height:56,borderRadius:'50%',background:'var(--surface)',display:'flex',
        alignItems:'center',justifyContent:'center',color:'var(--signal)'}}><IcoLock size={26}/></div>
      <div style={{fontSize:18,color:'var(--text)'}}>{t('lockScreen.dialog.title')}</div>
      {/* The PIN field is named by this visible line (axe 2026-11-15: it had no name at all). */}
      <div id="lock-screen-hint" style={{fontSize:12,color:'var(--text-dim)'}}>{t('lockScreen.dialog.subtitle')}</div>
      <input type="password" inputMode="numeric" autoFocus dir="ltr" aria-labelledby="lock-screen-hint"
        className="field" style={{width:180,textAlign:'center',letterSpacing:'8px',fontSize:22,padding:'12px'}}
        value={pin} maxLength={12}
        onChange={e=>{setErr(false);setPin(toLatinDigits(e.target.value).replace(/\D/g,''));}}
        onKeyDown={e=>{if(e.key==='Enter')submit();}}/>
      {err && !waitLeft && <div style={{fontSize:12,color:'var(--warning)'}}>{t('lockScreen.dialog.errorText')}</div>}
      {waitLeft>0 && <div className="lock-wait" role="status" style={{fontSize:12,color:'var(--warning)',textAlign:'center'}}>{t('lockScreen.dialog.waitText',{time:toLocaleDigits(formatWait(waitLeft))})}</div>}
      <button className="btn" style={{width:180}} onClick={submit} disabled={waitLeft>0}>{t('lockScreen.dialog.unlockButton')}</button>
    </div>
  );
}


function GranularSymptomGrid({ items: catalogItems, selected, levels, onChange, isPms, disclosureIds, usage, pills = false, groups = null, fromDrsp = null, tapped = null, onOpenDrsp = null }) {
  const [editingItem, setEditingItem] = useState(null);
  const editTrap = useFocusTrap(!!editingItem, () => setEditingItem(null));
  // Track the last chip the user physically tapped so the context card follows their
  // finger instead of being pinned to selected[0] (insertion-order first).
  const [lastTapped, setLastTapped] = useState(null);
  // Progressive disclosure: present a small, high-prevalence default set first so a
  // first-time / casual user isn't met with all 19 chips at once (logging-friction win).
  // The rest stay one tap away under «بیشتر». A symptom that is already logged is ALWAYS
  // rendered even while collapsed, so the toggle can never hide an entry the user needs
  // to see or switch off.
  const [showAll, setShowAll] = useState(false);
  const DEFAULT_SYMPTOMS = ['cramps','bloating','fatigue','headache','breast_tender','mood_swings','acne','food_craving'];
  // `disclosureIds` overrides which chips are shown before «بیشتر» is tapped (added 2026-08-17 for
  // the discharge-tab vaginal mirror). Without it a 3-item grid whose ids are all absent from
  // DEFAULT_SYMPTOMS would render EMPTY with a "3 more" expander — a grid that shows nothing is a
  // grid that reads as broken. Defaults to DEFAULT_SYMPTOMS, so every existing call site is
  // byte-identical in behaviour.
  // `usage` (symptom id -> logged-day count, users' report 2026-10-05): her own most-logged symptoms
  // come first and take the collapsed slots ahead of the generic defaults, so the grid follows what
  // she actually taps rather than a fixed catalogue order.
  const items = usage ? sortByUsage(catalogItems, usage) : catalogItems;
  const usedIds = usage ? items.filter(s => usage[s.id]).map(s => s.id) : [];
  const disclosureSet = disclosureIds
    || [...new Set([...usedIds, ...DEFAULT_SYMPTOMS])].slice(0, DEFAULT_SYMPTOMS.length);
  const visibleItems = showAll
    ? items
    : items.filter(s => disclosureSet.includes(s.id) || selected.includes(s.id));
  const hiddenCount = items.length - visibleItems.length;

  const handleChipClick = (s) => {
    setLastTapped(s.id);
    const isActive = selected.includes(s.id);
    if (!isActive) {
      // Step 1: Instantly log with default moderate level (2) to guarantee 0ms layout shift
      onChange(s.id, 2);
    } else {
      // Step 2: Second click surfaces a bottom context sheet for precise adjustment
      setEditingItem(s);
    }
  };

  // Resolve which id to show context for:
  // 1. Last-tapped id if it has context AND is still selected. The selected check was missing
  //    until 2026-09-23: tapping a chip and then deleting it left its card up, so a day with only
  //    cramps logged could show the headache card — health copy about a symptom she never logged.
  // 2. Fallback: most recently selected id that has a context entry
  // 3. Nothing if no selected symptom has context
  const contextSid = (() => {
    if(lastTapped && SYMPTOM_CONTEXT[lastTapped] && selected.includes(lastTapped))
      return lastTapped;
    // Walk selected in reverse insertion order (last element = most recently added)
    for(let i = selected.length - 1; i >= 0; i--){
      if(SYMPTOM_CONTEXT[selected[i]]) return selected[i];
    }
    return null;
  })();
  // `selected` can hold ids this grid doesn't render, so the name is optional; the card falls
  // back to its generic question rather than rendering a raw key.
  const contextLabelKey = items.find(s => s.id === contextSid)?.labelKey;
  const contextName = contextLabelKey ? t(contextLabelKey) : undefined;

  const levelLabels = { 1: t('symptom.severity.1'), 2: t('symptom.severity.2'), 3: t('symptom.severity.3') };

  // DRSP-lit chips (poolSymptoms' `fromDrsp`, 2026-12-16). A chip lit ONLY by her DRSP rating is not
  // in `symptoms[]`, so the sheet's «حذف این علامت» used to remove nothing and the chip stayed on —
  // reported as anxiety that "could not be turned off". Such a chip now opens a sheet that names the
  // source and links to the rating. It must NOT edit `drsp` itself: the sync is one-way (spec §7.3).
  const drspLit = id => !!fromDrsp && fromDrsp.includes(id);
  const drspOnly = id => drspLit(id) && !(tapped || []).includes(id);

  // One chip. A plain helper returning JSX, not a nested component (a component declared in a
  // render function is a new type every render, so React would remount every chip on each tap).
  const renderChip = s => {
          const isActive = selected.includes(s.id);
          const currentLevel = levels[s.id] || 2;

          return (
            <button
              key={s.id}
              type="button"
              className={`symp-chip ${isActive ? (isPms ? 'active-pms' : 'active') : ''}${isActive && drspOnly(s.id) ? ' is-drsp' : ''}`}
              onClick={() => handleChipClick(s)}
              aria-label={isActive && drspOnly(s.id) ? t('granularSymptomGrid.chip.drspAria', { name: t(s.labelKey) })
                : pills && isActive ? `${t(s.labelKey)} (${levelLabels[currentLevel]})` : undefined}
              style={pills ? undefined : {
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                padding: '9px 13px',
                // Border now tracks the active state too (2026-08-12, UI-audit follow-up,
                // the maintainers' "strengthen contrast, stay flat" call): this inline style block was
                // fully shadowing .symp-chip.active's own border-color:var(--signal) rule in
                // index.css, so the only selected-state cue here used to be the background tint —
                // exactly the "chips blend together" complaint. Still no shadow/scale/bold-fill,
                // matching the flat wash pattern used everywhere else (.flow-btn, .drsp-seg, the
                // daytab strip) — just a real border-color change on top of the existing tint.
                border: `1px ${isActive && drspOnly(s.id) ? 'dashed' : 'solid'} ${isActive ? (isPms ? 'var(--pms-color)' : 'var(--signal)') : 'var(--line)'}`,
                borderRadius: '8px',
                fontSize: '13px',
                cursor: 'pointer',
                userSelect: 'none',
                background: isActive ? (isPms ? 'var(--pms-soft)' : 'var(--signal-soft)') : 'var(--surface-2)',
                color: isActive ? 'var(--text)' : 'var(--text-dim)',
                fontWeight: isActive ? 500 : 400,
                transition: 'all 0.12s'
              }}
            >
              <span aria-hidden="true" style={{display:'inline-flex',alignItems:'center',
                color: isActive ? (isPms ? 'var(--pms-color)' : 'var(--signal)') : undefined}}><I d={s.icon} size={15}/></span>
              <span>
                {t(s.labelKey)}
                {isActive && !pills && !drspOnly(s.id) && (
                  <span style={{ fontSize: '12px', opacity: 0.7, marginInlineStart: '5px' }}>
                    ({levelLabels[currentLevel]})
                  </span>
                )}
              </span>
            </button>
          );
        };

  return (
    <>
      {/* `pills` (the design 2026-10-14 frame, the discharge panel's mirror): outlined 33px pills in
          one row, styled by .symptom-grid.is-pills instead of the inline chip style below. The
          severity word moves out of the label into the aria-label — a 90px pill has no room for it,
          and the second tap still opens the level sheet. */}
      {/* `groups` (the design 2026-10-16 Symptoms frame): every chip on screen, in the frame's fixed
          order, as separate pill blocks with a gap between them — no «بیشتر» collapse and no usage
          re-sort, because both would break the groups. Ids the groups do not name (a symptom added
          to the catalog later) are appended as one last block rather than dropped, so a new chip can
          never be unreachable here. */}
      {groups ? (() => {
        const named = new Set(groups.flat());
        const blocks = [...groups.map(ids => ids.map(id => items.find(s => s.id === id)).filter(Boolean)),
          items.filter(s => !named.has(s.id))].filter(b => b.length);
        return blocks.map((b, i) => <div key={i} className="symptom-grid is-pills symptom-group">{b.map(renderChip)}</div>);
      })() : (
      <div className={'symptom-grid' + (pills ? ' is-pills' : '')}>
        {visibleItems.map(renderChip)}
        {(hiddenCount > 0 || showAll) && (
          <button
            type="button"
            onClick={() => setShowAll(v => !v)}
            aria-expanded={showAll}
            className="symp-chip"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              padding: '9px 13px',
              border: '1px dashed var(--line)',
              borderRadius: '8px',
              fontSize: '13px',
              cursor: 'pointer',
              userSelect: 'none',
              background: 'transparent',
              color: 'var(--text-dim)',
              fontWeight: 400,
              transition: 'all 0.12s'
            }}
          >
            {showAll ? t('granularSymptomGrid.expand.less') : t('granularSymptomGrid.expand.more', { count: hiddenCount })}
          </button>
        )}
      </div>
      )}

      {/* Contextual Modifier Drawer Layer — follows the last-tapped chip, falls back to
          the most recent selected chip that has a context entry. Never renders empty. */}
      {/* Named title ties the card to its chip without moving it next to that chip: inserting it
          between grid rows was considered and rejected (2026-09-23) — it shifts every chip below
          on each tap of a multi-select grid, so the next tap lands on the wrong chip. `key`
          resets the see-doctor expansion when the card switches to another symptom. */}
      {contextSid&&<SymptomContextCard key={contextSid} sid={contextSid} name={contextName}/>}
      {editingItem && (
        <div 
          className="drawer-overlay" 
          role="dialog" 
          aria-modal="true" 
          onClick={e => { if (e.target === e.currentTarget) setEditingItem(null); }}
        >
          <div className="drawer" ref={editTrap}>
            <div className="drawer-handle" />
            {drspOnly(editingItem.id) ? (
            <div className="drawer-inner" style={{ textAlign: 'start' }} data-drsp-sheet="">
              <div className="drawer-title" style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px' }}>
                <span aria-hidden="true" style={{display:'inline-flex',alignItems:'center'}}><I d={editingItem.icon} size={18}/></span>
                <span>{t('granularSymptomGrid.drawer.drspTitle', { name: t(editingItem.labelKey) })}</span>
              </div>
              <div className="drawer-sub" style={{ marginBottom: '20px' }}>
                {onOpenDrsp ? t('granularSymptomGrid.drawer.drspBody') : t('granularSymptomGrid.drawer.drspBodyOff')}
              </div>
              <div style={{ display: 'flex', gap: '10px' }}>
                {onOpenDrsp && (
                  <button type="button" className="btn btn-signal" style={{ flex: 1 }}
                    onClick={() => { const id = editingItem.id; setEditingItem(null); onOpenDrsp(id); }}>
                    {t('granularSymptomGrid.drawer.openDrspButton')}
                  </button>
                )}
                <button type="button" className="btn btn-quiet" style={{ flex: 1 }} onClick={() => setEditingItem(null)}>
                  {t('granularSymptomGrid.drawer.closeButton')}
                </button>
              </div>
            </div>
            ) : (
            <div className="drawer-inner" style={{ textAlign: 'start' }}>
              <div className="drawer-title" style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px' }}>
                <span aria-hidden="true" style={{display:'inline-flex',alignItems:'center'}}><I d={editingItem.icon} size={18}/></span>
                <span>{t('granularSymptomGrid.drawer.title', { name: t(editingItem.labelKey) })}</span>
              </div>
              <div className="drawer-sub" style={{ marginBottom: '20px' }}>
                {t('granularSymptomGrid.drawer.subtitle')}
              </div>
              {/* Tap-logged AND DRSP-rated: deleting here clears her tap, and the chip stays lit from
                  the rating. Say so before she presses it, rather than after it appears to fail. */}
              {drspLit(editingItem.id) && (
                <div className="drawer-sub" style={{ marginTop: '-12px', marginBottom: '20px' }}>
                  {t('granularSymptomGrid.drawer.drspAlsoNote')}
                </div>
              )}

              {/* Semantic Segment Picker */}
              <div className="seg-toggle" style={{ display: 'flex', width: '100%', marginBottom: '24px' }}>
                <button 
                  type="button"
                  className={(levels[editingItem.id] || 2) === 1 ? (isPms ? 'on-pms' : 'on') : ''} 
                  onClick={() => { onChange(editingItem.id, 1); setEditingItem(null); }}
                >
                  {t('granularSymptomGrid.level.mild')}
                </button>
                <button 
                  type="button"
                  className={(levels[editingItem.id] || 2) === 2 ? (isPms ? 'on-pms' : 'on') : ''} 
                  onClick={() => { onChange(editingItem.id, 2); setEditingItem(null); }}
                >
                  {t('granularSymptomGrid.level.moderate')}
                </button>
                <button 
                  type="button"
                  className={(levels[editingItem.id] || 2) === 3 ? (isPms ? 'on-pms' : 'on') : ''} 
                  onClick={() => { onChange(editingItem.id, 3); setEditingItem(null); }}
                >
                  {t('granularSymptomGrid.level.severe')}
                </button>
              </div>

              {/* Action Streams */}
              <div style={{ display: 'flex', gap: '10px' }}>
                <button 
                  type="button"
                  className="btn btn-danger" 
                  style={{ flex: 1 }}
                  onClick={() => { onChange(editingItem.id, 0); setEditingItem(null); }}
                >
                  {t('granularSymptomGrid.drawer.deleteButton')}
                </button>
                <button
                  type="button"
                  className="btn btn-quiet"
                  style={{ flex: 1 }}
                  onClick={() => setEditingItem(null)}
                >
                  {t('granularSymptomGrid.drawer.closeButton')}
                </button>
              </div>
            </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}

function SymptomContextCard({sid,name}){
  const [expanded,setExpanded]=useState(false); // must be before any early return (Rules of Hooks)
  const ctx=SYMPTOM_CONTEXT[sid];if(!ctx)return null;
  return(
    <div style={{marginTop:10,padding:'10px 12px',borderRadius:8,background:'var(--surface-2)',border:'1px solid var(--line)',fontSize:12,lineHeight:1.7,color:'var(--text-dim)'}}>
      <div style={{display:'flex',alignItems:'center',gap:8}}>
        <IcoContextQuestion/>
        <span style={{fontWeight:500,color:'var(--text)'}}>{name?t('symptomContextCard.header.namedQuestion',{name}):t('symptomContextCard.header.question')}</span>
        <button onClick={()=>setExpanded(!expanded)} style={{marginInlineStart:'auto',fontSize:11,color:'var(--signal)',background:'none',border:'none',cursor:'pointer',fontFamily:'var(--fa)'}}>
          {expanded?t('symptomContextCard.toggle.less'):t('symptomContextCard.toggle.more')}
        </button>
      </div>
      <div style={{marginTop:6}}>{t(ctx.normalKey)}</div>
      {expanded&&<div style={{marginTop:8,paddingTop:8,borderTop:'1px solid var(--line)',color:'var(--warning)'}}><b>{t('symptomContextCard.seeDoctor.label')}</b> {t(ctx.seeDoctorKey)}</div>}
      {expanded&&CRISIS_LINE_SYMPTOMS.includes(sid)&&<CrisisLines/>}
    </div>
  );
}

// The Iranian help lines (crisisLines.js). Each number is a tel: link, so one tap opens the dialer
// with it filled in and nothing is called until she presses call. Persian only (2026-12-10, pre-review
// G2): they are Iranian numbers under a heading only a Persian reader can read, so every other locale
// gets one line pointing at her own country's emergency number instead (crisisLinesShown).
function CrisisLines(){
  if(!crisisLinesShown(getLocale()))return(
    <div className="crisis-lines">
      <div className="crisis-lines-title">{t('crisisLines.generic.line')}</div>
    </div>
  );
  return(
    <div className="crisis-lines">
      <div className="crisis-lines-title">{t('crisisLines.header.title')}</div>
      <ul>
        {CRISIS_LINES.map(l=>(
          <li key={l.number}><a href={'tel:'+l.number} className="crisis-line-number num">{toLocaleDigits(l.number)}</a> {t(l.descKey)}</li>
        ))}
      </ul>
    </div>
  );
}



function buildDoctorQuestions({days, cycleHistory, intervals, bleedEpisodes, isHighlyIrregular, irregularityReasons, cycleLengthBand, developmentallyNormal, minCycle, maxCycle, ovulationPatternNote, hotFlashNote, spottingPatternNote, vaginalSymptomNote, painPatternNote, avgLuteal, drspItems, perimenopauseEarlySignal, perimenopauseLateSignal, ovulatoryCycles, contraception, pbacMenorrhagiaNearMenarche, noPeriodNote, postcoitalBleedNote, includeSex, offPeriodPainNote, heavyFlowNote}){
  const candidates=[];
  const locLabels={upper_abdomen:t('pain.location.upper_abdomen'),lower_abdomen:t('pain.location.lower_abdomen'),pelvic:t('pain.location.pelvic'),lower_back:t('doctorQuestions.painLocation.lowerBack')};

  // Priority 0 — was the Bayesian expert system's own high-risk/emergency assessments, reading the
  // persisted `expertAssessments` archive. REMOVED 2026-08-30 with that archive: the assessment is
  // stateless now, so there is no stored record to promote into this list, and a priority that can
  // never fire is worse than an absent one — it reads as coverage that does not exist. The
  // assessment still tells her its own doctor questions in the moment; it simply no longer seeds
  // this generator. Priorities are deliberately NOT renumbered — the numbers are referenced from
  // AGENTS.md, docs/ENGINE_SCIENCE_EXPLAINER.md and several test names.

  // Priority 1 — severe recurring pain
  const painDays=Object.keys(days).filter(d=>days[d]?.pain&&Object.keys(days[d].pain).length>0);
  const severeDays=painDays.filter(d=>days[d].pain.severity===3);
  if(severeDays.length>=2){
    const locCounts={};
    severeDays.forEach(d=>{ const loc=days[d].pain.location; if(loc) locCounts[loc]=(locCounts[loc]||0)+1; });
    const domLoc=Object.entries(locCounts).sort((x,y)=>y[1]-x[1])[0];
    const overlap=severeDays.filter(d=>days[d].flow).length;
    let ev=t('doctorQuestions.severePain.evBase',{days:severeDays.length, count:severeDays.length});
    if(domLoc) ev+=t('doctorQuestions.severePain.evLocation',{location:locLabels[domLoc[0]]||domLoc[0]});
    if(overlap>0) ev+=t('doctorQuestions.severePain.evOverlap',{days:overlap, count:overlap});
    candidates.push({
      q:t('doctorQuestions.severePain.question'),
      ev
    });
  }

  // Priority 1b — no period for 3 months (6 if already irregular) while she kept logging (added
  // 2026-09-24; engine.js's noPeriodNoteFor). Whole-history only: the year brief passes nothing.
  // Names the first-line tests (NICE CKS amenorrhoea: pregnancy test, TSH, prolactin, FSH/LH),
  // never a cause.
  if(noPeriodNote){
    candidates.push({
      q:t('doctorQuestions.noPeriod.question'),
      ev:t('doctorQuestions.noPeriod.ev',{days:noPeriodNote.daysSince, count:noPeriodNote.daysSince})
    });
  }

  // Priority 1c — pelvic pain away from periods (added 2026-09-24; engine.js offPeriodPainNoteFor).
  if(offPeriodPainNote){
    candidates.push({
      q:t('doctorQuestions.offPeriodPain.question'),
      ev:offPeriodPainNote.allMonths?t('doctorQuestions.offPeriodPain.evAll'):t('doctorQuestions.offPeriodPain.ev',{months:offPeriodPainNote.months, count:offPeriodPainNote.months})
    });
  }

  // Priority 2 — prolonged bleeding (FIGO)
  const prolongedCount=(cycleHistory||[]).filter(c=>c.periodLen>=8).length;
  if(prolongedCount>=1){
    candidates.push({
      q:t('doctorQuestions.prolongedBleeding.question'),
      ev:t('doctorQuestions.prolongedBleeding.ev',{count:prolongedCount})
    });
  }

  // Priority 2c — bleeding after sex (added 2026-09-24; engine.js's postcoitalBleedNoteFor). The
  // question itself says she has sex, so it follows the report's «فعالیت جنسی» switch (includeSex):
  // off by default, and off means this question does not exist in what she shows a doctor.
  if(postcoitalBleedNote && includeSex){
    candidates.push({
      q:t('doctorQuestions.postcoital.question'),
      ev:t('doctorQuestions.postcoital.ev',{count:postcoitalBleedNote.episodes})
    });
  }

  // Priority 2b — PBAC/Higham menorrhagia score (added 2026-08-09). Reuses the same `bleedEpisodes`
  // param Priority 5 (below) already receives, so this works correctly for both the whole-history
  // brief and generateYearMedicalBrief's year-scoped call with no new param needed — each episode's
  // own pbacTotal/pbacPossibleMenorrhagia was already computed by analyze() over the full history,
  // filtering by year here just scopes WHICH episodes are eligible to fire it, same as every other
  // bleedEpisodes-driven priority. Distinct from Priority 2 above: FIGO's prolonged-bleeding
  // criterion is DURATION (>=8 days), PBAC's is measured VOLUME (>=100 points) — a period can be
  // short but heavy, or long but light; each is its own independent reason to flag. Deliberately
  // NOT gated on isHighlyIrregular/developmentallyNormal the way Priority 3 is — a single episode's
  // directly-measured score is its own evidence, not a pattern needing a confounder check. See
  // engine.js's pbacMenorrhagiaSignal comment for why no recurrence requirement is applied either.
  // NOT-YET-CLINICIAN/NATIVE-SPEAKER-REVIEWED, same bar as everything else on this list.
  //
  // Variant branch added 2026-09-06 : when `pbacMenorrhagiaNearMenarche` is true, the headline menorrhagia episode also
  // fell within MENARCHE_HMB_WINDOW_DAYS of her reported menarche (engine.js) — heavy bleeding AT
  // MENARCHE is the strongest calendar-observable predictor of an underlying bleeding disorder in
  // adolescents (~13% of women with HMB have von Willebrand disease specifically, and screening is
  // performed in only ~8% of girls with HMB despite an ACOG/AAP recommendation standing since
  // 2006). This is the one fact the research doc found a 14-year-old will not think to volunteer
  // unprompted, so this branch names the specific ask rather than the generic "is this worth
  // mentioning" question the else-branch below still asks everyone else. Per AGENTS.md's standing
  // rule (see the `discharge` field's diagnostic-ladder note): this NEVER names a specific
  // condition (no "von Willebrand" in user-facing copy) — it reports the pattern (heavy bleeding
  // since menarche) and routes to a clinician for blood tests, exactly the register the research
  // doc itself recommends. `pbacMenorrhagiaNearMenarche` is false whenever there is no menorrhagia
  // signal at all or menarcheApprox is unknown (the overwhelming majority of users, and every
  // profile from before 2026-08-16) — the else-branch is therefore CURRENT, unchanged behaviour,
  // not a fallback invented for this task. NOT-YET-CLINICIAN/NATIVE-SPEAKER-REVIEWED.
  const menorrhagiaEpisodes=(bleedEpisodes||[]).filter(e=>e.classification==='period'&&e.pbacPossibleMenorrhagia);
  if(menorrhagiaEpisodes.length>=1){
    const worst=menorrhagiaEpisodes.reduce((m,e)=>e.pbacTotal>m.pbacTotal?e:m, menorrhagiaEpisodes[0]);
    // evNoChart appended 2026-09-07 (decision D2). The evidence line names Higham/PBAC and its
    // >80 mL equivalence, so a clinician reading it will reasonably assume the PICTORIAL chart was
    // used. It was not — Dashtan has no reference images (engine.js's PBAC_WEIGHTS comment) — and
    // letting a doctor over-read a number is the one failure a doctor-facing artifact must not
    // have. A complete separate key appended after the base sentence, never glued mid-sentence,
    // same rule evCount already follows.
    const evBase=t('doctorQuestions.pbacMenorrhagia.evBase',{score:worst.pbacTotal})+(menorrhagiaEpisodes.length>1?t('doctorQuestions.pbacMenorrhagia.evCount',{count:menorrhagiaEpisodes.length}):'')+t('doctorQuestions.pbacMenorrhagia.evNoChart');
    if(pbacMenorrhagiaNearMenarche){
      candidates.push({
        q:t('doctorQuestions.pbacMenorrhagiaNearMenarche.question'),
        ev:evBase+t('doctorQuestions.pbacMenorrhagiaNearMenarche.evSuffix')
      });
    } else {
      candidates.push({
        q:t('doctorQuestions.pbacMenorrhagia.question'),
        ev:evBase
      });
    }
  }

  // Priority 2d — heavy flow from the flow level alone (added 2026-09-30; engine.js heavyFlowNoteFor).
  // Skipped when Priority 2b already asked about heavy bleeding from PBAC counts: one finding, one
  // question. The evidence line says it is her own rating, so a clinician does not read a volume.
  if(heavyFlowNote && menorrhagiaEpisodes.length===0){
    candidates.push({
      q:t('doctorQuestions.heavyFlow.question'),
      ev:t('doctorQuestions.heavyFlow.ev',{periods:heavyFlowNote.periods, evaluated:heavyFlowNote.evaluated, count:heavyFlowNote.evaluated})
    });
  }

  // A detected menopausal-transition signal explains both the irregularity and the non-cyclic hot
  // flushes, and Priority 9 asks about exactly that. Asking Priority 3 (whose question names FSH/LH —
  // NICE NG23 advises against FSH testing over 45 with typical symptoms) and Priority 6 as well spent
  // three slots on one finding (2026-09-29, simulated-gynecologist review).
  const perimenopauseSignal=!!(perimenopauseEarlySignal||perimenopauseLateSignal);

  // Priority 3 — high irregularity
  // Not for her onboarding answer alone (2026-12-16): the question claims her cycles "fluctuate a
  // lot" and its evidence line printed one in-range cycle beside it. See measuredIrregularity.
  if(measuredIrregularity({isHighlyIrregular, irregularityReasons})&&!developmentallyNormal&&!perimenopauseSignal){
    candidates.push({
      // Short or long but steady cycles get their own question (2026-10-04, survey cases 23-24).
      q:t(cycleLengthBand==='short' ? 'doctorQuestions.frequentCycles.question' : cycleLengthBand==='long' ? 'doctorQuestions.infrequentCycles.question' : 'doctorQuestions.highIrregularity.question'),
      // min/max come from the SAME intervals the count describes (and the brief's facts row
      // shows). maxCycle is skip-filtered, so this line once read «۲۲ تا ۴۲ روز در ۹ سیکل» under a
      // facts row reading ۲۲–۵۲ on the same screen (2026-09-29).
      ev:t('doctorQuestions.highIrregularity.ev',(intervals&&intervals.length)
        ?{min:Math.min(...intervals),max:Math.max(...intervals),count:intervals.length}
        :{min:minCycle,max:maxCycle,count:0})
    });
  }

  // Priority 4 — thermal-shift/luteal-phase pattern notes (already coverage-gated in engine.js).
  // ovulationPatternNote carries two distinct signals as of 2026-07-23 — no confirmed shift across
  // several well-covered cycles ('possible-anovulatory-pattern') vs. a confirmed-but-persistently-
  // short measured luteal phase ('possible-short-luteal-pattern', added alongside the
  // classificationLuteal clamp split in engine.js). Different underlying pattern, different
  // question/evidence copy. BOTH branches' evidence lines gained a mid-luteal progesterone
  // blood-test off-ramp 2026-07-24 (competitive comparison Recommendation 2 — see the matching
  // Insights.jsx cards). ALL of this copy — both branches — is NOT-YET-CLINICIAN/NATIVE-SPEAKER-
  // REVIEWED (editing the previously-reviewed anovulatory line re-opens its review too); see
  // AGENTS.md's clinical-copy review requirement before this ships to real users.
  if(ovulationPatternNote==='possible-anovulatory-pattern'){
    candidates.push({
      q:t('doctorQuestions.anovulatory.question'),
      ev:t('doctorQuestions.anovulatory.ev')
    });
  } else if(ovulationPatternNote==='possible-short-luteal-pattern'){
    candidates.push({
      q:t('doctorQuestions.shortLuteal.question'),
      ev:t('doctorQuestions.shortLuteal.ev',{avgLuteal, count: avgLuteal})
    });
  } else if(ovulationPatternNote==='possible-very-short-highphase'){
    candidates.push({
      q:t('doctorQuestions.veryShortHighPhase.question'),
      ev:t('doctorQuestions.veryShortHighPhase.ev')
    });
  }

  // Priority 5 — unexplained spotting (not explained by the classifier as benign).
  // Exclude all reason strings the classifier already uses to explain spotting:
  //   ovulation-anchored / fertile-signal   → mid-cycle, classifier explained it
  //   personal-baseline                      → lighter than user's own baseline, classifier explained it
  //   personal-baseline-coldstart            → too little history, classifier treated conservatively
  //   manual                                 → user explicitly excluded the episode
  //   spotting-only                          → no real flow day at all, definitionally explained
  //   premenstrual-precursor (added 2026-07-29) → real flow followed within days, classifier
  //     understands the timing mechanism. Deliberately excluded from THIS "unexplained, might be
  //     worth a doctor visit" flag even though Heitmann et al. 2014 found recurring ≥2-day
  //     premenstrual spotting itself clinically notable (associated with confirmed endometriosis in
  //     an infertility cohort) — that's a different, NOT-yet-built question ("is this pattern
  //     recurring across cycles") from this one ("can the classifier explain why THIS episode
  //     happened"). Surfacing the Heitmann pattern properly needs its own dedicated note (parallel
  //     to possible-short-luteal-pattern below), not a side effect of this catch-all. It was
  //     flagged as a real, deliberately-deferred idea, not
  //     an oversight.
  // FIXED 2026-08-17 — THIS PRIORITY WAS DEAD CODE AND HAD NEVER FIRED FOR ANY USER. The set below
  // used to also contain 'spotting-only', which — together with the seven other entries —
  // enumerated EVERY reason `classifyRuns` can attach to a spotting episode. The filter was
  // therefore always empty and the question unreachable, from whenever the last reason string was
  // added to it. Found while investigating an unrelated feature (2026-08-17).
  //
  // Deleting 'spotting-only' from the set was NOT on its own a sufficient fix — measured, not
  // assumed. At that point engine.js short-circuited every pure-spotting-tier run to 'spotting-only'
  // before any anchoring logic could run, so benign day-14 ovulation spotting and erratic
  // intermenstrual bleeding landed in the SAME bucket and this question fired on both equally. The
  // engine fix (classifyRuns' !hasReal branch, same day) had to land FIRST so ovulation spotting is
  // labelled 'ovulation-anchored'/'fertile-signal' and can be excluded here on its merits.
  //
  // WHAT STAYS EXCLUDED, and why each is a real attribution rather than a shrug:
  //   ovulation-anchored / fertile-signal  -> ovulation explains it (confirmed shift, or mucus/LH)
  //   premenstrual-precursor               -> impending flow explains it; the cross-cycle pattern
  //                                           has its own dedicated Priority 7 (Heitmann 2014)
  //   manual                               -> the user's own «this is not my period» override
  //   postpartum-lochia                    -> a dated window, not a pattern-guess
  //   personal-baseline / -coldstart       -> kept excluded DELIBERATELY, even though they attribute
  //     only DURATION ("shorter than her own period baseline"), not a cause. Including them would
  //     widen this question's blast radius to every short light-tier bleed with no demonstrated
  //     need. Revisit with evidence, not for symmetry.
  const ATTRIBUTED_SPOTTING_REASONS = new Set([
    'ovulation-anchored','fertile-signal',
    'personal-baseline','personal-baseline-coldstart',
    'manual','premenstrual-precursor',
    'postpartum-lochia' // added 2026-07-30 — engine.js's postpartum reclassification post-pass;
    // definitionally explained (it's a dated window, not a pattern-guess), same as manual
  ]);
  // COVERAGE GATE (added with the fix). "Unexplained" is only a meaningful word when the classifier
  // had a real chance to explain the episode. A user who logs no BBT, no mucus and no LH gives the
  // engine no ovulation evidence at all, so her ordinary mid-cycle spotting stays 'spotting-only'
  // not because anything is unusual but because nothing was measured — firing here would report the
  // app's own blind spot back to her as a clinical finding. Gated on at least one confirmed thermal
  // shift, the same honest-silence posture ovulationPatternNote's coverage gates already use.
  // KNOWN, DELIBERATE UNDER-CAPTURE: a no-BBT user with genuinely erratic intermenstrual bleeding
  // gets nothing here. Recorded as a trade, not an oversight — the measured alternative was a false
  // alarm for the majority of users, who log no ovulation signal at all.
  //
  // SUPPRESSIONS (added with the fix). Hormonal contraception (breakthrough bleeding is an expected
  // effect of the method) and developmentallyNormal (anovulatory cycles are expected post-menarche)
  // — the same two populations spottingPatternNote and ovulationPatternNote already suppress, for
  // the same reason: the pattern is mechanistically explained there, so flagging it misleads.
  const hasOvulationEvidence = (ovulatoryCycles||0) >= 1;
  // 2026-10-02: while Priority 2c is asking about bleeding after sex (report switch ON), the same
  // episodes are not counted again as "unexplained" — the case review found one finding filling
  // two of the three slots. With the switch OFF they stay counted: the doctor still hears about
  // the spotting, and the brief still says nothing about sex.
  const postcoitalShown=new Set(postcoitalBleedNote && includeSex ? (postcoitalBleedNote.adjacentStarts||[]) : []);
  const unexplained=(bleedEpisodes||[]).filter(e=>
    e.classification==='spotting'&&
    !ATTRIBUTED_SPOTTING_REASONS.has(e.reason)&&
    !postcoitalShown.has(e.start)
  );
  if(unexplained.length>=2 && hasOvulationEvidence && !contraception && !developmentallyNormal){
    candidates.push({
      q:t('doctorQuestions.unexplainedSpotting.question'),
      ev:t('doctorQuestions.unexplainedSpotting.ev',{count:unexplained.length})
    });
  }

  // Priority 6 — hot flashes outside menses (folded into Priority 9 when the transition is detected)
  if(hotFlashNote&&!perimenopauseSignal){
    candidates.push({
      q:t('doctorQuestions.hotFlashes.question'),
      ev:t('doctorQuestions.hotFlashes.ev')
    });
  }

  // Priority 7 — recurring premenstrual spotting (added 2026-07-29). Heitmann et al. 2014 (Am J
  // Obstet Gynecol): premenstrual spotting of ≥2 days strongly associated with histologically
  // confirmed endometriosis in an infertility cohort (89% of n=80 with ≥2 days had confirmed
  // endometriosis). engine.js's spottingPatternNote already requires ≥2 qualifying cycles before
  // firing — see its own comment for the full reasoning and the suppression conditions
  // (contraception, developmentallyNormal). NOT-YET-CLINICIAN/NATIVE-SPEAKER-REVIEWED, same bar
  // as everything else on AGENTS.md's clinical-copy list.
  if(spottingPatternNote==='recurring-premenstrual-spotting'){
    candidates.push({
      q:t('doctorQuestions.premenstrualSpotting.question'),
      ev:t('doctorQuestions.premenstrualSpotting.ev')
    });
  }

  // Priority 7b — recurring vulvovaginal symptoms (added 2026-08-17). Same shape and weight as
  // Priority 7: a cross-cycle recurrence tally that is worth raising precisely BECAUSE the thing a
  // clinician needs is the timing, which the user cannot reconstruct from memory and which is the
  // one input a swab taken on the wrong day cannot recover. engine.js's vaginalSymptomNote already
  // requires >=3 cycles (or >=3 calendar months when predictions are suspended) before it exists —
  // see its own comment and constant provenance.
  //
  // The `ev` line carries the WINDOW, not a candidate condition, and that restraint is the point:
  // the differential these windows separate (candidiasis / bacterial vaginosis / atrophic change /
  // contact dermatitis / cytolytic vaginosis) is exactly what a clinician is for. The CDC's 2021
  // STI Treatment Guidelines note that prior clinician-diagnosed VVC does NOT make a woman better
  // at diagnosing herself, and that unnecessary OTC use delays treatment of other causes — a
  // tracker that named the condition here would be feeding that failure mode, not reducing it.
  // NOT-YET-CLINICIAN/NATIVE-SPEAKER-REVIEWED — on AGENTS.md's clinical-copy list.
  if(vaginalSymptomNote){
    const VAGINAL_Q={
      'post-menstrual':{
        q:t('doctorQuestions.vaginal.postMenstrual.question'),
        evKey:'doctorQuestions.vaginal.postMenstrual.ev',
      },
      premenstrual:{
        q:t('doctorQuestions.vaginal.premenstrual.question'),
        evKey:'doctorQuestions.vaginal.premenstrual.ev',
      },
      persistent:{
        q:t('doctorQuestions.vaginal.persistent.question'),
        evKey:'doctorQuestions.vaginal.persistent.ev',
      },
      'no-cycle-anchor':{
        q:t('doctorQuestions.vaginal.noCycleAnchor.question'),
        evKey:'doctorQuestions.vaginal.noCycleAnchor.ev',
      },
    }[vaginalSymptomNote.pattern];
    if(VAGINAL_Q) candidates.push({
      q:VAGINAL_Q.q,
      ev:t(VAGINAL_Q.evKey,{n:vaginalSymptomNote.count, count:vaginalSymptomNote.count}),
    });
  }

  // Priority 8 — DRSP/C-PASS pattern (DRSP_ITEM_LEVEL_SPEC.md §7.5, phase 5). Placed LAST by
  // design, per the spec's own instruction that this must not crowd out priorities 1-2 (severe
  // pain / prolonged bleeding) — `candidates.slice(0,3)` below already caps the whole list at 3,
  // so a priority-8 entry only ever survives when fewer than 3 higher-priority findings exist.
  // Trigger: which SCORED items met all four C-PASS dimensions in >=1 evaluated span (state
  // 'pattern' from summarizeDrspItems — there is no C-PASS score/ranking to sort candidates by,
  // per §2/§4c item 5). At most ONE DRSP question ever, chosen by domain precedence
  // (drspDoctorTier — core emotional > functional/behavioral > physical, see its own comment for
  // why this departs from the spec's literal "interference" wording), tie-broken by canonical item
  // number for determinism (not a severity ranking — none exists). Copy is the §4c-accepted string
  // verbatim, unedited register and all — per AGENTS.md, reviewed copy is not ours to "fix" for
  // consistency with sibling entries without re-review.
  //
  // 'persistent' candidates (2026-07-28 fix) — severe (C-PASS dim 1) but never fully clearing after
  // menses (dim 4 fails). Clinically this is a different signature from 'pattern' (full four-
  // dimension confirmation, at least once) — the two imply different treatment approaches (full-
  // cycle vs. luteal-phase-only), which is exactly why the question copy must differ and must ask
  // about full-cycle-appropriate options rather than the pattern copy's premenstrual framing.
  // Neither this comment nor the copy below may name a diagnosis (§2) — it describes the record
  // (doesn't clear after menses) and lets the clinician draw the clinical conclusion.
  // Precedence when both a 'pattern' and a 'persistent' item exist: 'pattern' wins, because it is
  // the strictly stronger finding (full C-PASS confirmation beats a partial three-dimension
  // signature) — still at most ONE DRSP question total, never both in the same brief.
  //
  // REVIEWED AND ADOPTED 2026-08-02 (native-speaker + clinician pass, three rounds): سیکل/چرخه
  // unified to سیکل (چرخه) throughout; بعد از پریود glossed to بعد از پریود (پایان خونریزی) since
  // this window is anchored from onset, not from when bleeding actually stops; پیش از پریود
  // glossed to پیش از پریود (خونریزی), mirroring the same disambiguation to the "before" side.
  // Per AGENTS.md, any future edit to this string re-opens review.
  if(drspItems){
    const drspSummaries=summarizeDrspItems(drspItems);
    const drspPattern=drspSummaries.filter(s=>s.state==='pattern');
    const drspPersistent=drspSummaries.filter(s=>s.state==='persistent');
    if(drspPattern.length){
      drspPattern.sort((x,y)=>(drspDoctorTier(x.domain)-drspDoctorTier(y.domain))||(x.n-y.n));
      const best=drspPattern[0];
      const domainLabel=(DRSP_DOMAIN_LABEL_KEYS[best.domain]?t(DRSP_DOMAIN_LABEL_KEYS[best.domain]):null)||t(best.labelKey);
      candidates.push({
        q:t('doctorQuestions.drspPattern.question',{domain:domainLabel}),
        ev:t('doctorQuestions.drspPattern.ev',{passed:best.passed,evaluated:best.evaluated, count:best.evaluated})
      });
    } else if(drspPersistent.length){
      drspPersistent.sort((x,y)=>(drspDoctorTier(x.domain)-drspDoctorTier(y.domain))||(x.n-y.n));
      const best=drspPersistent[0];
      const domainLabel=(DRSP_DOMAIN_LABEL_KEYS[best.domain]?t(DRSP_DOMAIN_LABEL_KEYS[best.domain]):null)||t(best.labelKey);
      candidates.push({
        q:t('doctorQuestions.drspPersistent.question',{domain:domainLabel}),
        ev:t('doctorQuestions.drspPersistent.ev',{persistent:best.persistent,evaluated:best.evaluated, count:best.evaluated})
      });
    }
  }

  // Priority 9 — perimenopauseEarlySignal/perimenopauseLateSignal (added 2026-08-04). Placed LAST,
  // after DRSP, deliberately: this is the automatic STRAW+10-inspired detection deferred on
  // 2026-07-30 (see engine.js's perimenopauseFlag comment) and, like every note on this list, an
  // unvalidated single-user heuristic (⚠️, see docs/ENGINE_SCIENCE_EXPLAINER.md) rather than a
  // stronger finding than the pain/bleeding/DRSP priorities above it — it should never crowd those
  // out of the 3-slot cap. At most one question fires even if both signals are true (early wins,
  // since it's the compound cycle-length+symptom finding rather than the single-axis amenorrhea
  // one) — mirrors drspItems' own "pattern beats persistent, never both" precedence just above.
  // NOT-YET-CLINICIAN/NATIVE-SPEAKER-REVIEWED, same bar as everything else on this list.
  if(perimenopauseEarlySignal){
    candidates.push({
      q:t('doctorQuestions.perimenopauseEarly.question'),
      ev:t('doctorQuestions.perimenopauseEarly.ev')
    });
  } else if(perimenopauseLateSignal){
    candidates.push({
      q:t('doctorQuestions.perimenopauseLate.question'),
      ev:t('doctorQuestions.perimenopauseLate.ev')
    });
  }

  // Priority 10 — painPatternNote (added 2026-08-30; discriminator-based redesign 2026-09-06, task
  // 11). Placed LAST, below the perimenopause signals, for a reason specific to this note rather
  // than the generic "it's a heuristic" one: the single most likely value here is
  // 'cyclic-with-menses', i.e. period pain, which is the most COMMON finding this whole function
  // can produce. A question that fires for most menstruating users must never displace the
  // pain/bleeding/DRSP priorities above it in the 3-slot cap.
  //
  // 2026-09-06: the note can now fire WITHOUT a moderate-or-worse severity read (see engine.js's
  // painPatternNote comment) — `flags.intensity` says which path fired. The `ev` line must not
  // claim "moderate or worse" when that isn't what happened, so it branches on the flag; and any
  // discriminator that fired beyond intensity (worsening/lingering) is appended as its own clause
  // so the doctor sees exactly what the pattern showed, not just that "a pattern" showed.
  //
  // The laterality half is deliberately NOT a separate question. It is a weaker observation
  // (pain.side proxies the pelvic-pain network's unilateral_sharp node, which is laterality AND
  // character), and a second slot spent on it would push a stronger finding off the list. It is
  // still load-bearing for FIRING (`flags.unilateral`) even though it isn't its own question.
  // NOT-YET-CLINICIAN/NATIVE-SPEAKER-REVIEWED, same bar as everything else on this list.
  if(painPatternNote){
    const cyclic=painPatternNote.timing==='cyclic-with-menses';
    const flags=painPatternNote.flags||{};
    let ev = flags.intensity
      ? (cyclic ? t('doctorQuestions.painCyclic.ev',{cycles:painPatternNote.cycles, count:painPatternNote.cycles})
                : t('doctorQuestions.painNonCyclic.ev',{cycles:painPatternNote.cycles, count:painPatternNote.cycles}))
      : (cyclic ? t('doctorQuestions.painCyclic.evLowIntensity',{cycles:painPatternNote.cycles, count:painPatternNote.cycles})
                : t('doctorQuestions.painNonCyclic.evLowIntensity',{cycles:painPatternNote.cycles, count:painPatternNote.cycles}));
    if(flags.worsening) ev += t('doctorQuestions.painPattern.worseningSuffix');
    if(flags.lingering) ev += t('doctorQuestions.painPattern.lingeringSuffix');
    if(flags.reliefFailed) ev += t('doctorQuestions.painPattern.reliefFailedSuffix');
    if(flags.dailyLifeImpact) ev += t('doctorQuestions.painPattern.dailyLifeImpactSuffix');
    candidates.push({
      q: cyclic ? t('doctorQuestions.painCyclic.question') : t('doctorQuestions.painNonCyclic.question'),
      ev
    });
  }

  const questions=candidates.slice(0,3);
  if(questions.length===0){
    questions.push({q:t('doctorQuestions.fallback.question'), ev:''});
  }
  return questions;
}


function MicroInsight({phase}){
  const mi=microInsight(phase);
  if(!mi)return null;
  return(
    <div className={`micro-tip phase-${phase}`} style={{marginBottom:'var(--md)'}}>
      <span className="micro-tip-dot"/>
      <span><b>{mi.title}:</b> {mi.text}</span>
    </div>
  );
}

function ShareMessage({ phase }) {
  const [audience, setAudience] = useState('partner');
  const messages = SHARE_MESSAGES[phase];
  if (!messages) return null;
  // `audience` is 'partner' | 'friend'; the catalog holds partnerKey / friendKey.
  const text = t(messages[audience + 'Key']);

  const copyFallback = () => {
    try {
      const ta = document.createElement('textarea');
      ta.value = text; document.body.appendChild(ta); ta.select();
      document.execCommand('copy'); document.body.removeChild(ta);
      haptic();
    } catch {}
  };
  const copyText = () => {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(haptic).catch(copyFallback);
    } else {
      copyFallback();
    }
  };
  const sendMessage = () => {
    if (navigator.share) {
      navigator.share({ text }).then(haptic).catch(() => {});
    } else {
      copyText();
    }
  };

  // 2026-10-11 reference layout: one soft card — icon + title, the lead, a hairline, the audience
  // as two text tabs, then the message in an outlined box with a round send button inside it.
  // DOM order is the reading order; under dir=rtl the first child sits at the right edge, which is
  // where the reference puts the icon and the «پارتنر» tab.
  return (
    <section className="share-section">
      <div className="share-card">
        <div className="share-card-head">
          <IcoChatBubbles size={26} className="share-card-icon"/>
          <div className="share-card-title">{t('shareMessage.card.title')}</div>
        </div>
        <p className="share-lead">{t('shareMessage.card.lead')}</p>
        <div className="share-tabs" role="group" aria-label={t('shareMessage.toggle.ariaLabel')}>
          <button type="button" className={`share-tab${audience==='partner'?' is-active':''}`}
            aria-pressed={audience==='partner'} onClick={() => setAudience('partner')}>{t('shareMessage.audience.partner')}</button>
          <button type="button" className={`share-tab${audience==='friend'?' is-active':''}`}
            aria-pressed={audience==='friend'} onClick={() => setAudience('friend')}>{t('shareMessage.audience.friend')}</button>
        </div>
        <div className="share-compose" role="group" aria-label={t('shareMessage.preview.label')}>
          <p className="share-msgbox">{text}</p>
          <button type="button" className="share-send" aria-label={t('shareMessage.actions.send')} onClick={sendMessage}>
            <IcoSendTilted size={22}/>
          </button>
        </div>
        {/* Not in the reference, kept on purpose: navigator.share opens a system sheet, and copying
            is the quieter route when she'd rather paste into a chat herself. */}
        <button type="button" className="share-copy" onClick={copyText}>{t('shareMessage.actions.copy')}</button>
      </div>
    </section>
  );
}

function BBTField({ value, onChange }){
  const [txt,setTxt]=useState(value!=null?String(value):'');
  const [warn,setWarn]=useState('');
  // The value stored when she began this edit (the field gaining focus): what a text the field does not
  // save puts back. Until 2026-12-03 every accepted prefix was saved and stayed: «364» kept 36.
  const baseline=useRef(value ?? null);
  const editing=useRef(false);
  // Follow the stored value only while she is not editing: mid-edit, a put-back baseline must not
  // overwrite the text she is still typing.
  useEffect(()=>{
    if(editing.current) return;
    baseline.current=value ?? null;
    setTxt(value!=null?String(value):'');
  },[value]);
  // The rule lives in bbtEntry.js so the native ports are held to it (2026-11-24; the field rule 2026-12-03).
  // Her text stays as she typed it (۳۶٫۴۵ stays Persian); the rule reads every digit set.
  const handle=raw=>{
    setTxt(raw);
    const field=bbtFieldState(raw);
    setWarn(field.warnKey ? t(field.warnKey) : '');
    const next=bbtNextStored(raw,baseline.current);
    if(next!==(value ?? null)) onChange(next);
  };
  const onFocus=()=>{ editing.current=true; baseline.current=value ?? null; };
  const onBlur=()=>{ editing.current=false; };
  const handleKey=e=>{
    if(e.key!=='ArrowUp'&&e.key!=='ArrowDown') return;
    e.preventDefault();
    const base=parseFloat(bbtNormalize(txt));
    const current=isNaN(base)?36.45:base;
    // 0.01 step (not 0.1) — see docs/MENSTRUAL_SCIENCE_REFERENCES.md / BBT_GUIDE (content.jsx): the
    // post-ovulation shift this app detects is only ~0.2°C, so a thermometer/input that only
    // resolves to one decimal place (0.1°C) has almost no margin below the signal it's supposed
    // to catch. Fixed 2026-07-18 — this field previously nudged users toward one-decimal input
    // (step="0.1", placeholder "36.5", 0.1 arrow-key increment) despite the app's own BBT guide
    // correctly telling users to buy a two-decimal thermometer; the input widget contradicted its
    // own guide. Storage/detectThermalShift were never rounded — this was a UI-only gap.
    const next=Math.round((current+(e.key==='ArrowUp'?0.01:-0.01))*100)/100;
    handle(String(next));
  };
  return (
    <div style={{display:'flex',flexDirection:'column',alignItems:'flex-end',gap:4}}>
      {/* type="text" + inputMode="decimal", not type="number" (2026-12-04): a number input reports a Persian
          keyboard's ۳۶٫۴۵ as '' and never exposes it, so it could not be read. The keyboard is still numeric. */}
      <input type="text" inputMode="decimal" autoComplete="off" className="field bbt-input" dir="ltr"
        value={txt} placeholder="36.45" onChange={e=>handle(e.target.value)}
        onFocus={onFocus} onBlur={onBlur} onKeyDown={handleKey}/>
      {warn && <div style={{fontSize:'12px',color:'var(--warning)',maxWidth:150,textAlign:'right',lineHeight:1.6}}>{warn}</div>}
    </div>
  );
}

// Discharge character (added 2026-08-30, audit item C3). Two independent single-select rows,
// each with a tap-again-to-clear affordance, because a wrong tap on a health field she cannot
// unset is worse than no field.
//
// The state ids come from engine.js (DISCHARGE_CONSISTENCY_IDS/DISCHARGE_ODOR_IDS), which in turn
// mirror the vaginitis network's own node states — one vocabulary, so the picker and any future
// assessment cannot drift apart.
//
// THE COPY MUST NOT NAME A CONDITION. Every option here is a strong pointer to a specific
// diagnosis (a fishy odour to bacterial vaginosis, thick curd-like discharge to candidiasis) and
// naming them is exactly what the CDC's own guidance says users cannot reliably self-assess —
// prior clinician-diagnosed VVC does not improve self-diagnosis accuracy, and acting on a guess
// delays treatment of other causes. So the labels describe APPEARANCE AND SMELL only, and the
// footnote says where the information is useful (an appointment) rather than what it might mean.
function DischargeCharacterCard({ iso, value, onLog }) {
  const cur = value || {};
  const set = (field, id) => onLog(iso, { discharge: { ...cur, [field]: cur[field] === id ? undefined : id } });
  // LITERAL keys, never t(prefix + id): a template key is invisible to i18n.test.js's static
  // scanner, which would blind both the missing-key and the orphan guard. Same rule as
  // symptoms.jsx's labelKey catalogs and the co-occurrence card's axis map.
  const LABELS = {
    thick_curd_white: t('discharge.consistency.thick_curd_white'),
    thin_gray: t('discharge.consistency.thin_gray'),
    frothy_yellow_green: t('discharge.consistency.frothy_yellow_green'),
    normal: t('discharge.consistency.normal'),
    fishy: t('discharge.odor.fishy'),
    yeasty_sweet: t('discharge.odor.yeasty_sweet'),
    none: t('discharge.odor.none'),
  };
  // A plain helper returning JSX, NOT a nested <Row/> component: a component declared inside a
  // render function is a fresh type on every render, so React unmounts and remounts the whole
  // subtree each time. (It also trips scripts/check-imports.cjs, which only sees top-level
  // declarations — a useful nudge toward the right shape here.)
  const row = (field, ids, ariaLabel) => (
    <div className="glyph-row" role="group" aria-label={ariaLabel}>
      {ids.map(id => (
        <button key={id} type="button"
          // `on` is the selected-state class .glyph-row styles (index.css). This once read
          // `seg-btn`/`active`, two classes defined nowhere, so a tap saved and changed nothing on
          // screen — test/discharge-character-card.test.js V1 reads index.css to keep it honest.
          className={'glyph-btn' + (cur[field] === id ? ' on' : '')}
          aria-pressed={cur[field] === id}
          onClick={() => set(field, id)}>
          {DISCHARGE_GLYPHS[id]}
          <span className="glyph-label">{LABELS[id]}</span>
        </button>
      ))}
    </div>
  );
  // the design day-sheet frame (2026-10-13): «ظاهر» over colour swatches, «بو» over faces, each with a
  // hint line under it. The card's own title went — the row above already says «ترشحات».
  return (
    <div className="editor-section">
      <div className="glyph-group-title">{t('discharge.label.consistency')}</div>
      {row('consistency', DISCHARGE_CONSISTENCY_IDS, t('discharge.aria.consistency'))}
      <SheetHint>{t('discharge.card.subtitle')}</SheetHint>
      <div className="glyph-group-title">{t('discharge.label.odor')}</div>
      {row('odor', DISCHARGE_ODOR_IDS, t('discharge.aria.odor'))}
      <SheetHint>{t('discharge.card.footnote')}</SheetHint>
    </div>
  );
}

// One icon per smell option, drawn from the design 2026-10-14 frame, each in its own 24px box
// (the frame's coordinates are kept; the viewBox picks the icon out): a fish, a wedge of cheese,
// and a circle with a bar for "none". Pictures of the smell itself, never of a condition — the
// rule for this field (see DischargeCharacterCard).
const SMELL_ICONS = {
  fishy: { box: '228.5 78 24 24', body: <><path d="M242.676 97.5471C244.621 96.8655 246.267 95.5265 247.329 93.761C247.884 94.5479 248.651 95.1613 249.541 95.5302C249.81 95.6441 250.103 95.6896 250.393 95.6628C250.684 95.636 250.964 95.5376 251.207 95.3764C251.451 95.2152 251.651 94.9963 251.789 94.7391C251.927 94.4819 252 94.1945 252 93.9025V89.2848C252 88.9928 251.927 88.7054 251.789 88.4482C251.651 88.191 251.451 87.9721 251.207 87.8109C250.964 87.6497 250.684 87.5513 250.393 87.5245C250.103 87.4977 249.81 87.5432 249.541 87.6571C248.649 88.0217 247.881 88.6361 247.329 89.4264C245.56 86.6664 240.748 84.5256 235.918 84.5256C234.069 84.5672 232.309 85.3311 231.016 86.6538C229.723 87.9765 229 89.7529 229 91.6025C229.114 93.4517 229.949 95.1824 231.325 96.4229C232.701 97.6634 234.509 98.3148 236.36 98.2371C236.891 98.2371 237.74 98.2371 238.271 98.2371"/><circle cx="235" cy="90" r="1" fill="currentColor" stroke="none"/><path d="M233.83 84.8264C235.192 82.721 238.394 80.3502 245.489 81.1641C244.738 83.2024 244.738 85.4419 245.489 87.4802"/><path d="M236.324 94.8402C236.642 96.4121 237.557 97.7994 238.877 98.7102C240.197 99.621 241.819 99.9842 243.401 99.7233L241.614 93.9025"/></> },
  yeasty_sweet: { box: '137 78 24 24', body: <><path d="M138.803 88.0692H158.545"/><path d="M152.325 80.1472L152.181 80.1154L139.058 87.8306C138.944 87.8957 138.848 87.9879 138.779 88.0989C138.71 88.2099 138.669 88.3363 138.66 88.4669V91.2508C140.251 91.2508 142.637 91.2508 142.637 94.0346C142.637 96.8185 140.203 96.8185 138.66 96.8185V99.2046C138.66 99.4156 138.744 99.6179 138.893 99.767C139.042 99.9162 139.244 100 139.455 100H158.545C158.756 100 158.958 99.9162 159.107 99.767C159.256 99.6179 159.34 99.4156 159.34 99.2046V88.0692C159.107 86.1948 158.312 84.4349 157.06 83.0208C155.808 81.6068 154.157 80.605 152.325 80.1472Z"/><circle cx="154" cy="92" r="1" fill="currentColor" stroke="none"/><circle cx="148" cy="95" r="1" fill="currentColor" stroke="none"/></> },
  none: { box: '45 78 24 24', body: <><circle cx="57" cy="90" r="11.5"/><path d="M52 90H62" strokeWidth="2"/></> },
};
function SmellIcon({ id }) {
  const icon = SMELL_ICONS[id];
  if (!icon) return null;
  return (
    <svg width="24" height="24" viewBox={icon.box} fill="none" stroke="currentColor" strokeWidth="1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{icon.body}</svg>
  );
}

// One glyph per discharge option, keyed by id. The swatch colours depict the appearance the label
// beside them already names; they add no meaning of their own. An id with no glyph shows its label.
const DISCHARGE_GLYPHS = {
  thick_curd_white: <span className="dc-swatch dc-white" aria-hidden="true"/>,
  thin_gray: <span className="dc-swatch dc-gray" aria-hidden="true"/>,
  frothy_yellow_green: <span className="dc-swatch dc-yellowgreen" aria-hidden="true"/>,
  normal: <span className="dc-swatch dc-clear" aria-hidden="true"/>,
  fishy: <SmellIcon id="fishy"/>,
  yeasty_sweet: <SmellIcon id="yeasty_sweet"/>,
  none: <SmellIcon id="none"/>,
};

// The mucus ladder as pill glyphs, from the design 2026-10-16 frame (replacing the 2026-10-13 one):
// a 15×28 pill with a 1px line and marks inside it. None for dry, one horizontal wave for moist (added
// 2026-12-05, worklist item 9; the maintainers' wave, which replaced a first-try drop that read as the Persian
// digit ۵), three dots for sticky, four short
// diagonal strokes for creamy and two wavy strands for egg-white. The paths are hers, shifted back by
// each pill's offset in the frame, with white swapped for currentColor. Keyed by MUCUS_TYPES' ids; an
// unknown id renders the empty pill rather than borrowing another rung's marks.
const MUCUS_PILL = 'M8 0.5C12.1421 0.5 15.5 3.85786 15.5 8V21C15.5 25.1421 12.1421 28.5 8 28.5C3.85786 28.5 0.5 25.1421 0.5 21V8C0.5 3.85786 3.85786 0.5 8 0.5Z';
const MUCUS_MARKS = {
  moist: <path d="M4.5 14.5C5.6 13.4 6.9 13.4 8 14.5C9.1 15.6 10.4 15.6 11.5 14.5"/>,
  sticky: <g strokeWidth="2"><path d="M9.495 13.5H9.504"/><path d="M5.495 13.5H5.504"/><path d="M7.495 16.5H7.504"/></g>,
  creamy: <><path d="M7 16L5 18"/><path d="M11 16L9 18"/><path d="M11 12L9 14"/><path d="M7 12L5 14"/></>,
  eggwhite: <><path d="M10 18L9.31507 17C8.89498 16.384 8.89498 15.616 9.31507 15C9.73516 14.384 9.73516 13.616 9.31507 13C8.89498 12.384 8.89498 11.616 9.31507 11L10 10"/><path d="M6 18L6.68493 17C7.10502 16.384 7.10502 15.616 6.68493 15C6.26484 14.384 6.26484 13.616 6.68493 13C7.10502 12.384 7.10502 11.616 6.68493 11L6 10"/></>,
};
function MucusGlyph({ id }) {
  return (
    <svg width="16" height="29" viewBox="0 0 16 29" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={MUCUS_PILL} strokeWidth="1"/>
      {MUCUS_MARKS[id]}
    </svg>
  );
}

function MucusPicker({ value, onChange, collapsedDefault=false, iso, showTitle=true }) {
  const [open, setOpen] = useState(!collapsedDefault || !!value);
  // Component instance is reused across day switches (not remounted), so `open` must be
  // re-derived whenever the selected day changes — otherwise expanding it once on any day
  // leaves it permanently expanded for every day visited afterward. Also re-derive when
  // collapsedDefault itself flips WITHOUT the day changing (e.g. user opens a day with no
  // flow yet — starts expanded by design — then logs flow on that same day, which should
  // collapse it, since it's now a bleeding day). Deliberately excludes `value` from the
  // deps: clearing an already-open picker's selection shouldn't yank it shut mid-interaction.
  useEffect(() => { setOpen(!collapsedDefault || !!value); }, [iso, collapsedDefault]);
  // The confounders hint starts folded on every day (worklist 2026-12-05 item 8); same reuse reason as above.
  const [confoundersOpen, setConfoundersOpen] = useState(false);
  useEffect(() => { setConfoundersOpen(false); }, [iso]);

  if (!open) {
    return (
      <CollapsedCardRow onOpen={() => setOpen(true)} marginTop={24}>{t('mucusPicker.card.collapsedLabel')}</CollapsedCardRow>
    );
  }

  // the design day-sheet frame (2026-10-13): one pill glyph per MUCUS_TYPES rung, least to most fertile, with the hint
  // line under them. The hint is the chosen type's own description once one is picked (so the
  // description is never lost by dropping the old text tiles) and the general prompt before that.
  const chosen = MUCUS_TYPES.find(m => m.id === value);
  return (
    <div className="editor-section">
      {/* In the day sheet the row above already names the section; the fast log has no such row. */}
      {showTitle && <div className="editor-section-title" style={{ color: 'var(--text)' }}>{t('mucusPicker.card.title')}</div>}
      <div className="glyph-row" role="group" aria-label={t('mucusPicker.card.title')}>
        {MUCUS_TYPES.map(m => {
          const active = value === m.id;
          return (
            <button key={m.id} type="button" className={'glyph-btn' + (active ? ' on' : '')}
              onClick={() => onChange(m.id === value ? null : m.id)} // Allows toggling off
              aria-pressed={active}>
              <MucusGlyph id={m.id}/>
              <span className="glyph-label">{t(m.labelKey)}</span>
            </button>
          );
        })}
      </div>
      <SheetHint>{chosen ? t(chosen.descKey) : t('mucusPicker.card.subtitle')}</SheetHint>

      {/* Charting-error note (added 2026-09-24): semen, arousal fluid and lubricant read as fertile
          mucus the day after sex (Sensiplan / Billings teaching). Guidance only — the engine does
          not discount the reading, because decoy strips `sex` and the two views would then disagree.
          2026-12-05 (worklist item 8, the maintainers approved): folded behind a neutral line, so «منی» and
          «رابطه» are not in plain view every day for a 15-year-old or on a screen someone else sees. */}
      {confoundersOpen
        ? <SheetHint>{t('mucusPicker.card.confounders')}</SheetHint>
        : <CollapsedCardRow onOpen={() => setConfoundersOpen(true)} marginTop={22}>{t('mucusPicker.card.confoundersToggle')}</CollapsedCardRow>}
      {/* 2026-09-20: the «حریم خصوصی آهنین» reassurance box that sat here was REMOVED (test-user
          report: "it's redundant"). It restated, on one picker, a promise the app makes globally —
          in the privacy screen, in onboarding, and in the fact that there is no account to make.
          Repeating it beside the mucus chips implied this one field was a special case, which is
          both untrue and, on a screen about cervical fluid, faintly alarming. The keys
          mucusPicker.privacy.title/body were deleted from both bundles in the same commit; the
          orphan guard in test/i18n.test.js fails if a key is left behind. */}
    </div>
  );
}


// Header row of an expanded explanation card. The WHOLE row is the close control (the maintainers
// 2026-09-26): the 18px × used to be the only target. The negative margin stretches it over the
// card's 14px top padding, so tapping the card's top edge closes it too.
function ExplainCardHead({ title, onClose, closeLabel, tight = false }) {
  return (
    <button type="button" className={'explain-card-head' + (tight ? ' is-tight' : '')} onClick={onClose}
      aria-expanded="true" aria-label={closeLabel || t('selfCheck.common.closeAriaLabel')}>
      <span className="editor-section-title">{title}</span>
      <IcoChevronDown size={18} className="explain-card-chev" aria-hidden="true"/>
    </button>
  );
}

// The closed state of every fold-away card (self-checks, guides, PBAC, mucus): the «i» mark drawn
// like SheetHint's «!» (IcoInfoMark), its label, and a down chevron — the same "this opens" mark as
// the day sheet's rows. The open card's head (ExplainCardHead) shows the same chevron turned up.
// Inside a day-sheet panel it is drawn as a hint line, with no box (index.css `.day-row-panel`).
function CollapsedCardRow({ onOpen, marginTop, children }) {
  return (
    <div className="editor-section collapsed-card" style={marginTop == null ? undefined : { marginTop }}>
      <button type="button" className="collapsed-card-row" aria-expanded="false" onClick={onOpen}>
        <IcoInfoMark className="collapsed-card-mark"/>
        <span className="collapsed-card-label">{children}</span>
        <IcoChevronDown size={18} aria-hidden="true"/>
      </button>
    </div>
  );
}

function DischargeSelfCheck() {
  const [open, setOpen] = useState(false);

  if (!open) {
    return (
      <CollapsedCardRow onOpen={() => setOpen(true)}>{t('dischargeSelfCheck.trigger.label')}</CollapsedCardRow>
    );
  }

  return (
    <div className="editor-section" style={{ marginTop: 12, padding: '14px', background: 'var(--surface-2)', border: '1px solid var(--line)', borderRadius: '8px' }}>
      <ExplainCardHead title={t('dischargeSelfCheck.panel.title')} onClose={() => setOpen(false)} />
      <div style={{ fontSize: '12px', color: 'var(--text-dim)', marginBottom: 12, lineHeight: 1.7 }}>
        {t('dischargeSelfCheck.panel.intro')}
      </div>
      {isolateLatinDeep(dischargeSelfCheck()).map(tier => (
        <div key={tier.key} style={{ marginBottom: 10, paddingRight: 12, borderRight: `2px solid ${tier.color}` }}>
          <div style={{ fontSize: 13, fontWeight: 500, color: 'var(--text)', marginBottom: 2 }}>{tier.label}</div>
          <div style={{ fontSize: 12, color: 'var(--text-dim)', lineHeight: 1.7 }}>{tier.text}</div>
        </div>
      ))}
    </div>
  );
}

// Generic tier-list renderer shared by PainSelfCheck/BleedSelfCheck — same visual language as
// DISCHARGE_SELF_CHECK's rendering above (colored right-border rows), pulled out once a second
// consumer needed the exact same layout rather than duplicating the JSX a third time.
function SelfCheckTiers({tiers}){
  return tiers.map(tier => (
    <div key={tier.key} style={{ marginBottom: 10, paddingRight: 12, borderRight: `2px solid ${tier.color}` }}>
      <div style={{ fontSize: 13, fontWeight: 500, color: 'var(--text)', marginBottom: 2 }}>{tier.label}</div>
      <div style={{ fontSize: 12, color: 'var(--text-dim)', lineHeight: 1.7 }}>{tier.text}</div>
    </div>
  ));
}

// Same collapsed-by-default, un-keyed pattern as DischargeSelfCheck above — deliberately not
// merged into one parametrized component; each guide has its own title/intro copy and this app's
// convention (see DischargeSelfCheck's own comment) is small explicit components over a config-
// driven abstraction for content that's this copy-heavy and independently editable.
function PainSelfCheck() {
  const [open, setOpen] = useState(false);

  if (!open) {
    return (
      <CollapsedCardRow onOpen={() => setOpen(true)}>{t('painSelfCheck.trigger.label')}</CollapsedCardRow>
    );
  }
  return (
    <div className="editor-section" style={{ marginTop: 12, padding: '14px', background: 'var(--surface-2)', border: '1px solid var(--line)', borderRadius: '8px' }}>
      <ExplainCardHead title={t('painSelfCheck.panel.title')} onClose={() => setOpen(false)} />
      <div style={{ fontSize: '12px', color: 'var(--text-dim)', marginBottom: 12, lineHeight: 1.7 }}>
        {t('painSelfCheck.panel.intro')}
      </div>
      <SelfCheckTiers tiers={isolateLatinDeep(painSelfCheck())}/>
    </div>
  );
}

// PBAC/Higham chart (added 2026-08-09) — see engine.js's PBAC_WEIGHTS comment for the citation and
// the screening questionnaires assessment for why this lives in DayEditor's bleed tab
// rather than as a standalone tool: it's a per-day tally that only means anything summed across a
// bleed episode, which is exactly what `episode` (passed down from Calendar.jsx's
// `a.bleedEpisodes.find(...)`) already carries via `pbacTotal`/`pbacPossibleMenorrhagia`.
// Collapsed-by-default like BleedSelfCheck/BBTGuideCard above (a detailed optional tool, not the
// primary flow-intensity control this supplements), but auto-expanded once she's already logged
// something today so she isn't hunting for her own numbers.
// NOT-YET-NATIVE-SPEAKER/CLINICIAN-REVIEWED copy throughout — see AGENTS.md's clinical-copy list.
// Shared score visual for PBAC/Higham totals — a horizontal bar filled toward the ≥100 menorrhagia
// threshold, with the threshold itself always labeled on the track. Exported so both the entry
// card below (this period's running total, updated as she taps counters) and Insights.jsx's trend
// card (the latest completed period's total) render the exact same visual for the same number —
// one component, one source of truth, instead of two hand-drawn bars that could drift apart.
// Deliberately does NOT invent intermediate severity bands (e.g. labeling 40 "moderate") the way
// periodIntensity's FLOW_LABEL does for flow tiers elsewhere — Higham/PBAC only validates the one
// ≥100 cutoff (see engine.js's PBAC_WEIGHTS comment), so anything under it is shown as a raw
// number against that single reference point, not sorted into a made-up label.
function PbacScoreBar({total}){
  const score=Math.max(0,total||0);
  const pct=Math.min(100,(score/PBAC_MENORRHAGIA_THRESHOLD)*100);
  const over=score>=PBAC_MENORRHAGIA_THRESHOLD;
  return (
    <div>
      <div className="pbac-score-track">
        <div className="pbac-score-fill" style={{width:pct+'%',background:over?'var(--signal)':'var(--line-strong)'}}/>
      </div>
      <div style={{display:'flex',justifyContent:'space-between',fontSize:11,color:'var(--text-dim)',marginTop:3}}>
        <span>{t('pbac.scoreBar.zeroLabel')}</span>
        <span>{t('pbac.scoreBar.thresholdLabel', { threshold: PBAC_MENORRHAGIA_THRESHOLD })}</span>
      </div>
    </div>
  );
}
// Pulled the 8x-repeated counter row into real CSS classes instead of a duplicated inline-style
// object (2026-08-12, UI-audit follow-up — DRY, and a more compact row height directly
// answers the "raw admin table" complaint: see .pbac-row/.pbac-stepper-btn in index.css).
// haptic() calls added 2026-08-13 (UI-audit follow-up) — symptom chips already had a light
// tick on tap (App.jsx); the PBAC steppers were the one other frequent-tap logging control that
// didn't, purely an omission (no reason found not to), not a deliberate choice.
// `hint` added 2026-09-07 (decision D2) — the textual staining anchor that stands in for the
// pictorial chart Dashtan does not ship. See engine.js's PBAC_WEIGHTS comment: the pictures ARE the
// calibration that makes "متوسط" mean the same thing for every user, and their absence is one of
// the two review-named causes of PBAC's 7.5–97% pooled specificity. Text rather than images on
// purpose (bundle cost; and soaked-pad diagrams are a much louder tell under this app's coercion
// threat model than a number is) — an honest partial restoration, never claimed as the instrument.
// Optional so the clot/flooding rows, which already carry their own size anchor or need none, stay
// unchanged.
function PbacCounterRow({label, hint, value, onChange, max=20}){
  return (
    <div className="pbac-row">
      <span className="pbac-row-label">{label}{hint && <small className="pbac-row-hint">{hint}</small>}</span>
      <div className="pbac-stepper">
        <button type="button" aria-label={t('pbac.counterRow.decreaseAriaLabel', { label })} className="pbac-stepper-btn" onClick={()=>{haptic(6);onChange(Math.max(0,value-1));}}>−</button>
        <span className="pbac-stepper-value">{toLocaleDigits(value)}</span>
        <button type="button" aria-label={t('pbac.counterRow.increaseAriaLabel', { label })} className="pbac-stepper-btn" onClick={()=>{haptic(6);onChange(Math.min(max,value+1));}}>+</button>
      </div>
    </div>
  );
}
// LhPicker (extracted 2026-08-16) — was inline JSX in DayEditor's clinical tab. Pulled out so the
// Calendar fast log can offer the same control without a second copy of the strip and, more to the
// point, without a second copy of the interpretation captions, which are the part that would drift.
// `compact` drops the section header/eyebrow for the fast-log card, where the surrounding card
// already says what it is. onChange receives null when she taps the active option (clear).
function LhPicker({value, onChange, compact=false}){
  return (
    <div className="editor-section" style={compact?{marginTop:0}:{marginTop:18}}>
      {!compact && (
        <div style={{display:'flex', justifyContent:'space-between', alignItems:'baseline', marginBottom:8}}>
          <div className="editor-section-title" style={{margin:0, color:'var(--text)'}}>{t('lhPicker.card.title')}</div>
          <div style={{fontSize:'12px', color:'var(--text-dim)'}}>{t('lhPicker.card.subtitle')}</div>
        </div>
      )}
      <div className="seg-toggle" role="group" aria-label={t('lhPicker.card.groupAriaLabel')}>
        {[['negative','lhPicker.result.negative'],['positive','lhPicker.result.positive'],['peak','lhPicker.result.peak']].map(([v,labelKey])=>(
          <button key={v} className={value===v?'on':''} aria-pressed={value===v}
            onClick={()=>onChange(value===v?null:v)}>{t(labelKey)}</button>
        ))}
      </div>
      <div style={{fontSize:'12px', color:'var(--text-dim)', marginTop:8, textAlign:'center', minHeight:'16px'}}>
        {!value && t('lhPicker.status.empty')}
        {value==='negative' && t('lhPicker.status.negative')}
        {value==='positive' && <span style={{color:'var(--signal)'}}>{t('lhPicker.status.positive')}</span>}
        {value==='peak' && <span style={{color:'var(--signal)'}}>{t('lhPicker.status.peak')}</span>}
      </div>
    </div>
  );
}

function PbacCard({pbac, onSave, episode}){
  // Auto-opens not just when TODAY already has pbac data, but whenever this period already has a
  // running total from an earlier day — otherwise a user who's been diligently using the checklist
  // all period would see it collapse back to a blind "+" pill every time she opens a fresh day.
  const [open,setOpen]=useState(!!pbac || episode?.pbacTotal!=null);
  const pads=pbac?.pads||{}, tampons=pbac?.tampons||{}, clots=pbac?.clots||{}, flooding=pbac?.flooding||0;
  const update=(group,key,val)=>{
    const next={
      pads:{light:0,moderate:0,soaked:0,...pads},
      tampons:{light:0,moderate:0,soaked:0,...tampons},
      clots:{small:0,large:0,...clots},
      flooding,
    };
    if(group==='flooding') next.flooding=val; else next[group]={...next[group],[key]:val};
    onSave({pbac:next});
  };
  const todayScore=pbacDayScore(pbac);
  const periodTotal=episode?.pbacTotal ?? (todayScore||null);
  if(!open){
    return (
      <CollapsedCardRow onOpen={() => setOpen(true)}>{t('pbac.card.collapsedLabel')}{periodTotal!=null && t('pbac.card.periodTotalSuffix', { total: periodTotal })}</CollapsedCardRow>
    );
  }
  return (
    <div className="editor-section" style={{marginTop:12,padding:'14px',background:'var(--surface-2)',border:'1px solid var(--line)',borderRadius:'8px'}}>
      <ExplainCardHead title={t('pbac.card.title')} onClose={() => setOpen(false)} closeLabel={t('pbac.card.closeAriaLabel')} tight />
      <div style={{fontSize:12,color:'var(--text-dim)',marginBottom:10,lineHeight:1.7}}>
        {t('pbac.card.intro')}
      </div>
      {/* Urgent red-flag guidance (added 2026-08-30, audit item B3). THIS EXISTS BECAUSE THE APP
          CANNOT DETECT THE CRITERION IT DESCRIBES, not despite that.

          `safetyGate.js`'s heavyBleedingSoakingPadsTwoHours is a RATE — a pad or tampon soaked
          every hour for more than two consecutive hours. PBAC counts are per-DAY cumulative and
          days[iso] carries no timestamps, so no amount of tallying here can distinguish six pads
          over twelve hours from six pads over three. That gap is not fixable by a cleverer
          threshold; it is missing data.

          Which makes this card actively hazardous without this block: a surface that counts her
          bleeding, scores it, and compares it against a medical threshold reads as "the app is
          watching this for me". If the one pattern that means GO NOW is the one thing it cannot
          see, the card's implied promise is false. So the criterion is stated plainly, the
          blood-loss symptoms alongside it, and — the part that must never be edited out — the
          sentence saying Dashtan cannot detect this and she should not wait for it to tell her.

          Placed directly under the intro rather than beside the score: a red flag she has to
          scroll past eight counters to reach is not a red flag. Deliberately NOT a permanent
          banner on the bleed tab — an emergency notice shown to every user every cycle is how
          people learn to stop reading emergency notices.

          REDESIGNED 2026-08-30, same day, on the maintainers' report that it "looks like an information
          section". It did, and that defeated the point: the first version was 12px --text-dim in a
          plain --line box, i.e. visually identical to the intro paragraph directly above it and to
          every other explanatory note in this card. An emergency criterion styled as a footnote IS
          a footnote. It now uses `.alert-banner .alert-warning` — soft warning fill, 3px accent
          stripe, icon, title at base size and full contrast — which was already defined in
          index.css and, on checking, used NOWHERE in the JSX. The design system had anticipated
          this need and nothing had ever claimed it.

          The prominence is proportionate specifically because this card is OPT-IN: she taps
          «ثبت دقیق‌تر شدت خونریزی» to open it, so this is not shown to every user every cycle, and
          the habituation objection above (which stands, and is why there is still no bleed-tab
          banner) does not apply to a surface she deliberately opened. COPY IS UNCHANGED — only
          hierarchy and styling moved, so the three vectors pinning the rate, the disclosure and the
          urgency keep meaning what they meant. */}
      <div className="alert-banner alert-warning pbac-redflag" role="note">
        <IcoWarning size={18} className="alert-icon"/>
        <div className="alert-body">
          <div className="alert-title">{t('pbac.card.redFlagTitle')}</div>
          {/* A LIST, not a paragraph. This is the half of the redesign the alert styling alone did
              not fix: three triggers welded into one long sentence is guide prose whatever colour
              the box is, and nobody parses a run-on sentence while bleeding heavily. Each trigger
              is now independently scannable, which is the only form in which a criterion like this
              is usable at the moment it applies. */}
          <ul className="pbac-redflag-list">
            <li>{t('pbac.card.redFlagRate')}</li>
            <li>{t('pbac.card.redFlagClots')}</li>
            <li>{t('pbac.card.redFlagSymptoms')}</li>
          </ul>
          {/* The instruction is the loudest thing in the block, deliberately: the triggers are only
              worth reading because of what they tell her to DO. */}
          <div className="pbac-redflag-action">{t('pbac.card.redFlagAction')}</div>
          {/* Subordinate on purpose — it is a caveat about the app, not a trigger about her body,
              and giving it equal weight was part of what made the block read as an explainer. */}
          <div className="alert-sub">{t('pbac.card.redFlagCannotDetect')}</div>
        </div>
      </div>
      {/* Score/threshold feedback moved up front (was buried below all 8 counters, and only shown
          once today's tally was >0) — she should see what she's building toward before she starts
          tapping, and see it update live as she goes, not scroll down after the fact. */}
      <div style={{marginBottom:12,paddingBottom:12,borderBottom:'1px solid var(--line)'}}>
        <div style={{display:'flex',justifyContent:'space-between',fontSize:12,color:'var(--text)',marginBottom:6}}>
          <span>{t('pbac.card.todayScoreLabel', { score: todayScore })}</span>
          <span>{t('pbac.card.periodTotalLabel', { total: periodTotal!=null ? periodTotal : '—' })}</span>
        </div>
        <PbacScoreBar total={periodTotal}/>
      </div>
      <div className="editor-section-title pbac-group-title">{t('pbac.card.groupTitle.pads')}</div>
      <PbacCounterRow label={t('pbac.label.light')} hint={t('pbac.hint.light')} value={pads.light||0} onChange={v=>update('pads','light',v)}/>
      <PbacCounterRow label={t('pbac.label.moderate')} hint={t('pbac.hint.moderate')} value={pads.moderate||0} onChange={v=>update('pads','moderate',v)}/>
      <PbacCounterRow label={t('pbac.label.soaked')} hint={t('pbac.hint.soaked')} value={pads.soaked||0} onChange={v=>update('pads','soaked',v)}/>
      <div className="editor-section-title pbac-group-title">{t('pbac.card.groupTitle.tampons')}</div>
      <PbacCounterRow label={t('pbac.label.light')} hint={t('pbac.hint.light')} value={tampons.light||0} onChange={v=>update('tampons','light',v)}/>
      <PbacCounterRow label={t('pbac.label.moderate')} hint={t('pbac.hint.moderate')} value={tampons.moderate||0} onChange={v=>update('tampons','moderate',v)}/>
      <PbacCounterRow label={t('pbac.label.soaked')} hint={t('pbac.hint.soaked')} value={tampons.soaked||0} onChange={v=>update('tampons','soaked',v)}/>
      <div className="editor-section-title pbac-group-title">{t('pbac.card.groupTitle.clots')}</div>
      <PbacCounterRow label={t('pbac.label.clotSmall')} value={clots.small||0} onChange={v=>update('clots','small',v)}/>
      <PbacCounterRow label={t('pbac.label.clotLarge')} value={clots.large||0} onChange={v=>update('clots','large',v)}/>
      <div className="editor-section-title pbac-group-title">{t('pbac.card.groupTitle.flooding')}</div>
      <PbacCounterRow label={t('pbac.label.floodingToday')} value={flooding} onChange={v=>update('flooding',null,v)}/>
      {episode?.pbacPossibleMenorrhagia && (
        <div style={{marginTop:10,paddingTop:10,borderTop:'1px solid var(--line)',fontSize:12,color:'var(--signal)',lineHeight:1.7}}>
          {t('pbac.card.menorrhagiaNote')}
        </div>
      )}
    </div>
  );
}

// Bleed-classification explainer card — was an inline collapsed-by-construction IIFE inside
// DayEditor's bleed tab until 2026-08-09, when the maintainers asked for it to be foldable: the full
// reason/color-education/"کنار بگذارش" text was always fully expanded, taking real vertical space
// on every bleed day even when she already knew why a given day was classified the way it was.
// Pulled out into its own component (rather than kept inline) specifically so it can hold its own
// `open` state — an inline IIFE has nowhere to put a `useState`. Collapsed by default; the whole
// card (not just a chevron icon) is the toggle target, per the maintainers' "click anywhere of it" ask —
// implemented as a clickable `div` (role="button", keyboard-operable), not a real `<button>`,
// because the expanded body contains its own nested `<button>`s (the notPeriod toggle below) and
// HTML forbids nesting interactive controls; those inner buttons stopPropagation so tapping them
// fires the action without also toggling the card shut.
function BleedClassificationCard({iso, episode, onLog}){
  const [open, setOpen] = useState(false);
  const isPeriod=episode.classification==='period';
  const manual=episode.reason==='manual'||episode.manual;
  // NOTE: the ovulation-anchored / luteal-anchored / fertile-signal / personal-baseline(-coldstart)
  // strings below were reviewed and approved by a clinician on 2026-07-04. Do not revert to
  // the pre-review wording, or edit these strings, without going through review again.
  // (The review used a separate working document, deliberately deleted once it was done —
  // it was a pre-review draft, not a record. This comment is the record. See AGENTS.md.)
  // premenstrual-precursor (added 2026-07-29): DRAFT wording, NOT yet reviewed — see
  // AGENTS.md's clinical-copy-review list, same gate as the DRSP strings. Do not ship to
  // real users before native-speaker + clinician review.
  // postpartum-lochia (added 2026-07-30): same DRAFT/unreviewed status.
  const isLochia = episode.reason==='postpartum-lochia';
  const confirmed = episode.reason==='confirmed'; // she said so (days[start].isPeriod, 2026-12-23)
  const reasonText = manual ? t('bleed.classification.reason.manual')
    : confirmed ? t('bleed.classification.reason.confirmed')
    : episode.reason==='spotting-only' ? t('bleed.classification.reason.spotting_only')
    : episode.reason==='ovulation-anchored' ? t('bleed.classification.reason.ovulation_anchored')
    : episode.reason==='fertile-signal' ? t('bleed.classification.reason.fertile_signal')
    : episode.reason==='personal-baseline' ? t('bleed.classification.reason.personal_baseline')
    : episode.reason==='personal-baseline-coldstart' ? t('bleed.classification.reason.personal_baseline_coldstart')
    : episode.reason==='luteal-anchored' ? t('bleed.classification.reason.luteal_anchored')
    : episode.reason==='premenstrual-precursor' ? t('bleed.classification.reason.premenstrual_precursor')
    : isLochia ? t('bleed.classification.reason.postpartum_lochia')
    : t('bleed.classification.reason.default');
  // BUG FIX (2026-08-17): headerText used to be ONE flat string — 'به‌عنوان لکه‌بینی وسط سیکل در
  // نظر گرفته شده' (treated as MID-CYCLE spotting) — for every non-period, non-lochia
  // classification, regardless of `episode.reason`. That's wrong for most reasons: premenstrual-
  // precursor is explicitly the OPPOSITE end of the cycle (spotting immediately before a heavier
  // flow, not mid-cycle — see reasonText's own premenstrual-precursor string two lines up, and the
  // Heitmann 2014 citation in docs/MENSTRUAL_SCIENCE_REFERENCES.md); personal-baseline/-coldstart
  // and spotting-only are about DURATION/volume relative to her own history, not cycle timing, and
  // can fire on any cycle day; manual is an explicit user override, not a clinical claim at all.
  // Only ovulation-anchored and fertile-signal are genuinely mid-cycle/periovulatory — see
  // MENSTRUAL_SCIENCE_REFERENCES.md's "Ovulation/mid-cycle spotting" section: benign, ~8% of
  // cycles, ~cycle day 14, usually 1-2 days. The always-visible header was silently contradicting
  // the correct, per-reason `reasonText` shown on expand — a user could report "mid-cycle
  // spotting" to a doctor when the engine had actually flagged premenstrual spotting, a different
  // symptom with a different differential. Now branches the same way reasonText does. Same
  // DRAFT/unreviewed status as the premenstrual-precursor reasonText string above — needs
  // native-speaker + clinician review before shipping to real users; see AGENTS.md's
  // clinical-copy-review list.
  const headerText = isPeriod
    ? (iso===episode.start ? t('bleed.classification.header.period_start') : t('bleed.classification.header.period_continuation'))
    : isLochia ? t('bleed.classification.header.lochia')
    : manual ? t('bleed.classification.header.manual')
    : episode.reason==='premenstrual-precursor' ? t('bleed.classification.header.premenstrual_precursor')
    : (episode.reason==='ovulation-anchored' || episode.reason==='fertile-signal') ? t('bleed.classification.header.mid_cycle')
    : (episode.reason==='personal-baseline' || episode.reason==='personal-baseline-coldstart') ? t('bleed.classification.header.shorter_than_pattern')
    : t('bleed.classification.header.default');
  const toggle=()=>setOpen(o=>!o);
  return (
    <div
      role="button" tabIndex={0} aria-expanded={open}
      onClick={toggle}
      onKeyDown={e=>{ if(e.key==='Enter'||e.key===' '){ e.preventDefault(); toggle(); } }}
      style={{marginTop:16,padding:'10px 12px',borderRadius:8,background:'var(--surface-2)',border:'1px solid var(--line)',lineHeight:1.7,cursor:'pointer'}}>
      <div style={{display:'flex',alignItems:'center',gap:8,marginBottom:open?4:0}}>
        <span style={{width:8,height:8,borderRadius:2,background:isPeriod?'var(--signal)':'var(--line-strong)',display:'inline-block',flexShrink:0}} aria-hidden="true"/>
        <span style={{fontSize:13,fontWeight:500,color:'var(--text)',flex:1}}>{headerText}</span>
        <span aria-hidden="true" style={{fontSize:11,color:'var(--text-dim)',display:'inline-block',transform:open?'rotate(180deg)':'none',transition:'transform .15s'}}>⌄</span>
      </div>
      {open && <>
        <div style={{fontSize:12,color:'var(--text-dim)'}}>{reasonText}{confirmed ? '' : ` ${t('bleed.classification.reason_suffix')}`}</div>
        {/* Color-education aside — reuses the classification already computed above, no new
            field/state. Copy reviewed and approved by a clinician 2026-07-04 — this comment
            is the record; edits need re-review. See AGENTS.md's clinical-copy rule. */}
        <div style={{fontSize:12,color:'var(--text-dim)',marginTop:6}}>
          {isPeriod
            ? t('bleed.classification.colorNote.period')
            : t('bleed.classification.colorNote.spotting')}
        </div>

        {(confirmed || (!isPeriod && !manual && !isLochia)) && (
          <div style={{marginTop:10,paddingTop:10,borderTop:'1px solid var(--line)'}}>
            <button className="bleed-confirm-btn" onClick={e=>{e.stopPropagation();onLog(episode.start,{isPeriod:!confirmed});}}
              style={{fontSize:12,color:'var(--oxide)',background:'none',border:'none',cursor:'pointer',fontFamily:'var(--fa)',textDecoration:'underline',padding:0}}>
              {confirmed ? t('bleed.classification.unconfirmButton') : t('bleed.classification.confirmButton')}
            </button>
          </div>
        )}
        {isPeriod && !manual && !confirmed && (
          <div style={{marginTop:10,paddingTop:10,borderTop:'1px solid var(--line)'}}>
            <button onClick={e=>{e.stopPropagation();onLog(episode.start,{notPeriod:true});}}
              style={{fontSize:12,color:'var(--text-dim)',background:'none',border:'none',cursor:'pointer',fontFamily:'var(--fa)',textDecoration:'underline',padding:0}}>
              {t('bleed.classification.excludeButton')}
            </button>
            <div style={{fontSize:12,color:'var(--text-dim)',marginTop:6}}>{t('bleed.classification.excludeNote')}</div>
          </div>
        )}
        {manual && (
          <div style={{marginTop:10,paddingTop:10,borderTop:'1px solid var(--line)'}}>
            <button onClick={e=>{e.stopPropagation();onLog(episode.start,{notPeriod:false});}}
              style={{fontSize:12,color:'var(--oxide)',background:'none',border:'none',cursor:'pointer',fontFamily:'var(--fa)',textDecoration:'underline',padding:0}}>
              {t('bleed.classification.restoreButton')}
            </button>
          </div>
        )}
      </>}
    </div>
  );
}

function BleedSelfCheck() {
  const [open, setOpen] = useState(false);
  if (!open) {
    return (
      <CollapsedCardRow onOpen={() => setOpen(true)}>{t('bleedSelfCheck.trigger.label')}</CollapsedCardRow>
    );
  }
  return (
    <div className="editor-section" style={{ marginTop: 12, padding: '14px', background: 'var(--surface-2)', border: '1px solid var(--line)', borderRadius: '8px' }}>
      <ExplainCardHead title={t('bleedSelfCheck.panel.title')} onClose={() => setOpen(false)} />
      <div style={{ fontSize: '12px', color: 'var(--text-dim)', marginBottom: 12, lineHeight: 1.7 }}>
        {t('bleedSelfCheck.panel.intro')}
      </div>
      <SelfCheckTiers tiers={isolateLatinDeep(bleedSelfCheck())}/>
    </div>
  );
}

// BBT how-to guide — different shape from the tiered self-checks above (no normal/monitor/
// see-doctor tiers; it's a measurement technique explainer), so rendered with its own layout
// (numbered steps) rather than reusing SelfCheckTiers.
function BBTGuideCard() {
  const [open, setOpen] = useState(false);
  const g = isolateLatinDeep(bbtGuide());   // Latin runs drawn as one LTR unit in RTL (bidi.js)
  if (!open) {
    return (
      <CollapsedCardRow onOpen={() => setOpen(true)}>{g.title} {t('bbtGuideCard.trigger.suffix')}</CollapsedCardRow>
    );
  }
  return (
    <div className="editor-section" style={{ marginTop: 12, padding: '14px', background: 'var(--surface-2)', border: '1px solid var(--line)', borderRadius: '8px' }}>
      <ExplainCardHead title={g.title} onClose={() => setOpen(false)} />
      {showsTranslationBadge() && <ExperimentalBadge/>}
      <div style={{ fontSize: '12px', color: 'var(--text-dim)', marginBottom: 12, lineHeight: 1.7 }}>{g.why}</div>
      <div style={{ fontSize: 13, fontWeight: 500, color: 'var(--text)', marginBottom: 6 }}>{t('bbtGuideCard.panel.howToLabel')}</div>
      <ol style={{ margin: '0 0 12px', paddingRight: 18, display: 'flex', flexDirection: 'column', gap: 6 }}>
        {g.howTo.map((step, i) => (
          <li key={i} style={{ fontSize: 12, color: 'var(--text-dim)', lineHeight: 1.7 }}>{step}</li>
        ))}
      </ol>
      <div style={{ fontSize: 12, color: 'var(--text-dim)', lineHeight: 1.7, marginBottom: 8 }}>{g.whatShiftMeans}</div>
      <div style={{ fontSize: 12, color: 'var(--warning)', lineHeight: 1.7 }}>{g.caveat}</div>
    </div>
  );
}

// Generic collapsed-by-default guide card — same visual/interaction pattern as DischargeSelfCheck/
// PainSelfCheck/BleedSelfCheck/BBTGuideCard above, pulled into one reusable shell once a 4th and
// 5th consumer (IrregularCycleGuide, FeverTSSGuide, PainReliefGuide) needed the identical
// collapsed-button / header-with-close-button / padded-body chrome. Content-specific consumers
// pass their own `header` (the collapsed-state label) and `children` (the expanded body) —
// content stays in content.jsx, this only owns the show/hide chrome.
// `experimental`: set ONLY by the reference guides built from CONTENT (BBT, irregular cycle, pain
// relief, EC, birth-control comparison). In Urdu and Pashto those show the «آزمایشی» badge at their top
// (translationReview.js). Never set it on the pregnancy / postpartum / pregnancy-end warning cards or the
// fever/TSS guide (red flags plus "seek care"; removed 2026-12-21): "experimental" above a list of signs
// to act on invites her to discount them.
function GuideCard({header, title, children, defaultOpen = false, experimental = false}){
  const [open, setOpen] = useState(defaultOpen);
  if (!open) {
    return (
      <CollapsedCardRow onOpen={() => setOpen(true)}>{header}</CollapsedCardRow>
    );
  }
  return (
    <div className="editor-section" style={{ marginTop: 12, padding: '14px', background: 'var(--surface-2)', border: '1px solid var(--line)', borderRadius: '8px' }}>
      <ExplainCardHead title={title} onClose={() => setOpen(false)} />
      {experimental && showsTranslationBadge() && <ExperimentalBadge/>}
      {children}
    </div>
  );
}

// Pregnancy safety cards (added 2026-09-24). Both are static, collapsed-by-default guides built
// on GuideCard — deliberately NOT inferred alerts. Dashtan does not know how far along a pregnancy
// is (pregnantSince is the day she ticked the box, not her last period), so an alert that fired on
// logged pain or bleeding would misfire later in pregnancy; stating the signs once, where she will
// look, carries none of that risk. Neither renders under decoy (Calendar gates both).
//
// PregnancyEndCard's wording must stay true after a miscarriage AND after an abortion: it never
// names either, never asks, and every warning sign listed applies to both (NICE NG126; WHO 2022
// abortion care guideline, post-abortion warning signs). Semantic constraints in
// the clinical-copy review list.
const guideTextStyle = { fontSize: 12, color: 'var(--text-dim)', lineHeight: 1.7 };
function GuideList({ keys }) {
  return (
    <ul style={{ margin: '0 0 10px', paddingRight: 18, display: 'flex', flexDirection: 'column', gap: 6 }}>
      {keys.map(k => <li key={k} style={guideTextStyle}>{t(k)}</li>)}
    </ul>
  );
}
// The «do I have one of these now?» button under each danger-sign card (2026-11-01). It opens the
// danger-sign check (src/DangerCheck.jsx) on the same signs; absent when the caller passes nothing,
// which is how Calendar keeps it off under decoy.
function DangerCheckLauncher({ onStart }) {
  if (!onStart) return null;
  return (
    <button type="button" className="btn btn-ghost danger-check-launch" onClick={onStart}>
      {t('dangerCheck.launch.button')}
    </button>
  );
}
function PregnancyEndCard({ onStartCheck }) {
  return (
    <GuideCard header={t('pregnancyEnd.card.header')} title={t('pregnancyEnd.card.title')}>
      <div className="pregnancy-end-card" style={{ ...guideTextStyle, marginBottom: 10 }}>{t('pregnancyEnd.card.expect')}</div>
      <div style={{ fontSize: 13, fontWeight: 500, color: 'var(--text)', marginBottom: 6 }}>{t('pregnancyEnd.card.redFlagsLabel')}</div>
      <GuideList keys={PREGNANCY_END_RED_FLAG_KEYS}/>
      <div style={{ ...guideTextStyle, marginBottom: 8 }}>{t('pregnancyEnd.card.test')}</div>
      <div style={guideTextStyle}>{t('pregnancyEnd.card.feelings')}</div>
      <DangerCheckLauncher onStart={onStartCheck}/>
    </GuideCard>
  );
}
// VisitPrepCard (added 2026-09-24) — how to be taken seriously at a gynaecology visit, from the
// "pain is dismissed" literature (Jackson, *Pain and Prejudice*; Calgary–Cambridge ideas/concerns/
// expectations). Practical and non-clinical; on the Doctor page's visits sub-tab.
const VISIT_PREP_KEYS = [
  'visitPrep.card.tips.report', 'visitPrep.card.tips.impact', 'visitPrep.card.tips.goal',
  'visitPrep.card.tips.examine', 'visitPrep.card.tips.next', 'visitPrep.card.tips.second',
];
function VisitPrepCard() {
  return (
    <GuideCard header={t('visitPrep.card.header')} title={t('visitPrep.card.title')}>
      <div className="visit-prep-card"><GuideList keys={VISIT_PREP_KEYS}/></div>
    </GuideCard>
  );
}
// PostpartumWarningCard (added 2026-09-30) — the postpartum twin of PregnancyWarningCard. Until it
// existed the postpartum Calendar card told her every bleed in the first weeks "is treated as normal"
// and offered nothing else, in exactly the window where late postpartum haemorrhage, infection,
// postpartum pre-eclampsia and blood clots present. Signs follow the NHS "your body after the birth"
// red flags and WHO's 2022 postnatal danger signs; no condition is named (same rule as the pregnancy
// card). Semantic constraints in the clinical-copy review list.
function PostpartumWarningCard({ onStartCheck }) {
  return (
    <GuideCard header={t('postpartumWarning.card.header')} title={t('postpartumWarning.card.header')}>
      <div className="postpartum-warning-card" style={{ fontSize: 13, fontWeight: 500, color: 'var(--text)', marginBottom: 6 }}>{t('postpartumWarning.card.intro')}</div>
      <GuideList keys={POSTPARTUM_WARNING_KEYS}/>
      <div style={guideTextStyle}>{t('postpartumWarning.card.note')}</div>
      <DangerCheckLauncher onStart={onStartCheck}/>
    </GuideCard>
  );
}
function PregnancyWarningCard({ open = false, onStartCheck }) {
  return (
    <GuideCard header={t('pregnancyWarning.card.header')} title={t('pregnancyWarning.card.title')} defaultOpen={open}>
      <div className="pregnancy-warning-card" style={{ fontSize: 13, fontWeight: 500, color: 'var(--text)', marginBottom: 6 }}>{t('pregnancyWarning.card.intro')}</div>
      <GuideList keys={PREGNANCY_WARNING_KEYS}/>
      <div style={guideTextStyle}>{t('pregnancyWarning.card.note')}</div>
      <DangerCheckLauncher onStart={onStartCheck}/>
    </GuideCard>
  );
}

function FeverTSSGuide(){
  const g = isolateLatinDeep(feverTssGuide());
  return (
    <GuideCard header={g.title} title={g.title}>
      <div style={{ fontSize: 12, color: 'var(--text-dim)', lineHeight: 1.7, marginBottom: 10 }}>{g.reassurance}</div>
      <div style={{ fontSize: 13, fontWeight: 500, color: 'var(--text)', marginBottom: 6 }}>{t('feverTssGuide.panel.redFlagsLabel')}</div>
      <ul style={{ margin: '0 0 10px', paddingRight: 18, display: 'flex', flexDirection: 'column', gap: 6 }}>
        {g.redFlags.map((p, i) => <li key={i} style={{ fontSize: 12, color: 'var(--text-dim)', lineHeight: 1.7 }}>{p}</li>)}
      </ul>
      <div style={{ fontSize: 12, color: 'var(--signal)', lineHeight: 1.7, marginBottom: 8, fontWeight: 500 }}>{g.action}</div>
      <div style={{ fontSize: 12, color: 'var(--text-dim)', lineHeight: 1.7 }}>{g.prevention}</div>
    </GuideCard>
  );
}

// OTC pain-relief guide — see content.jsx PAIN_RELIEF_GUIDE for sourcing/rationale. Renders
// `disclaimer` and `contraindications` unconditionally, never behind a collapsed sub-toggle —
// those two fields are load-bearing (see the comment on PAIN_RELIEF_GUIDE), not decorative.
// `adolescent` (2026-12-10, clinical pre-review H1.1): the doses are ADULT doses (paracetamol
// 500–1000 mg; naproxen OTC is not for under-15s), and the «اولین پریودم» stage is often 10–14, so
// her guide drops every dose line for one "depends on age and weight; ask a pharmacist" line.
// The caller hides the whole guide while she is pregnant (NSAIDs are avoided in pregnancy).
function PainReliefGuide({adolescent=false}={}){
  const g = isolateLatinDeep(painReliefGuide());
  return (
    <GuideCard header={`${g.title} ${t('painReliefGuide.trigger.suffix')}`} title={g.title} experimental>
      <div style={{ fontSize: 12, color: 'var(--text)', background: 'var(--surface)', border: '1px solid var(--line)', borderRadius: 6, padding: '8px 10px', lineHeight: 1.7, marginBottom: 12 }}>{g.disclaimer}</div>
      {adolescent && <div className="pain-relief-adolescent-dose" style={{ fontSize: 12, color: 'var(--warning)', lineHeight: 1.7, marginBottom: 12, fontWeight: 500 }}>{t('painReliefGuide.adolescent.doseLine')}</div>}
      {g.options.map((o, i) => (
        <div key={i} style={{ marginBottom: 10, paddingRight: 12, borderRight: '2px solid var(--line-strong)' }}>
          <div style={{ fontSize: 13, fontWeight: 500, color: 'var(--text)' }}>{adolescent ? o.name : <>{o.name} — <span style={{fontWeight:400,color:'var(--text-dim)'}}>{o.dose}</span></>}</div>
          <div style={{ fontSize: 12, color: 'var(--text-dim)', lineHeight: 1.7 }}>{o.note}</div>
        </div>
      ))}
      <div style={{ fontSize: 12, color: 'var(--text-dim)', lineHeight: 1.7, marginTop: 10, marginBottom: 10 }}>{g.timingTip}</div>
      <div style={{ fontSize: 12, color: 'var(--warning)', lineHeight: 1.7 }}>{g.contraindications}</div>
    </GuideCard>
  );
}

// Emergency contraception guide — see content.jsx EMERGENCY_CONTRACEPTION_GUIDE for sourcing/
// rationale. `disclaimer` is load-bearing, not decorative, same reasoning as PainReliefGuide's own.
function EmergencyContraceptionGuide(){
  const g = isolateLatinDeep(emergencyContraceptionGuide());
  return (
    <GuideCard header={`${g.title} ${t('emergencyContraceptionGuide.trigger.suffix')}`} title={g.title} experimental>
      <div style={{ fontSize: 12, color: 'var(--text)', background: 'var(--surface)', border: '1px solid var(--line)', borderRadius: 6, padding: '8px 10px', lineHeight: 1.7, marginBottom: 12 }}>{g.disclaimer}</div>
      {g.options.map((o, i) => (
        <div key={i} style={{ marginBottom: 10, paddingRight: 12, borderRight: '2px solid var(--line-strong)' }}>
          <div style={{ fontSize: 13, fontWeight: 500, color: 'var(--text)' }}>{o.name} — <span style={{fontWeight:400,color:'var(--text-dim)'}}>{o.dose}</span></div>
          <div style={{ fontSize: 12, color: 'var(--text-dim)', lineHeight: 1.7 }}>{o.note}</div>
        </div>
      ))}
      <div style={{ fontSize: 12, color: 'var(--text-dim)', lineHeight: 1.7, marginTop: 10, marginBottom: 10 }}>{g.timingTip}</div>
      <div style={{ fontSize: 13, fontWeight: 500, color: 'var(--text)', marginBottom: 6 }}>{t('emergencyContraceptionGuide.panel.dosLabel')}</div>
      <ul style={{ margin: '0 0 10px', paddingRight: 18, display: 'flex', flexDirection: 'column', gap: 6 }}>
        {g.dos.map((p, i) => <li key={i} style={{ fontSize: 12, color: 'var(--text-dim)', lineHeight: 1.7 }}>{p}</li>)}
      </ul>
      <div style={{ fontSize: 13, fontWeight: 500, color: 'var(--text)', marginBottom: 6 }}>{t('emergencyContraceptionGuide.panel.dontsLabel')}</div>
      <ul style={{ margin: 0, paddingRight: 18, display: 'flex', flexDirection: 'column', gap: 6 }}>
        {g.donts.map((p, i) => <li key={i} style={{ fontSize: 12, color: 'var(--warning)', lineHeight: 1.7 }}>{p}</li>)}
      </ul>
    </GuideCard>
  );
}

// Birth-control method comparison — see content.jsx BIRTH_CONTROL_COMPARISON_GUIDE for sourcing/
// rationale. `dashtanDisclaimer` is load-bearing, not decorative (same reasoning as the other
// guides' disclaimers) — rendered unconditionally right under the intro, before the table itself,
// so it's read before the numbers, not after. Tiers render as plain rows (name + two right-aligned
// figures) rather than PainReliefGuide's dose-card layout, since a comparison table reads better as
// a table than as stacked cards.
function BirthControlComparisonGuide(){
  const g = isolateLatinDeep(birthControlComparisonGuide());
  return (
    <GuideCard header={`${g.title} ${t('birthControlComparisonGuide.trigger.suffix')}`} title={g.title} experimental>
      <div style={{ fontSize: 12, color: 'var(--text-dim)', lineHeight: 1.7, marginBottom: 10 }}>{g.intro}</div>
      <div style={{ fontSize: 12, color: 'var(--text)', background: 'var(--surface)', border: '1px solid var(--line)', borderRadius: 6, padding: '8px 10px', lineHeight: 1.7, marginBottom: 14 }}>{g.dashtanDisclaimer}</div>
      {g.tiers.map((tier, ti) => (
        <div key={ti} style={{ marginBottom: 14 }}>
          <div style={{ fontSize: 12.5, fontWeight: 500, color: 'var(--text)', marginBottom: 6 }}>{tier.label}</div>
          {tier.methods.map((m, i) => (
            <div key={i} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, padding: '7px 0', borderTop: i>0 ? '1px solid var(--line)' : 'none' }}>
              <div style={{ fontSize: 12.5, color: 'var(--text)' }}>{m.name}</div>
              <div style={{ display: 'flex', gap: 12, fontSize: 11, color: 'var(--text-dim)', flexShrink: 0, whiteSpace: 'nowrap' }}>
                <span>{t('birthControlComparisonGuide.method.typicalLabel')} <b style={{ color: 'var(--text)' }}>{m.typical}</b></span>
                <span>{t('birthControlComparisonGuide.method.perfectLabel')} <b style={{ color: 'var(--text)' }}>{m.perfect}</b></span>
              </div>
            </div>
          ))}
        </div>
      ))}
      <div style={{ fontSize: 11, color: 'var(--text-dim)', lineHeight: 1.6 }}>{g.sourceNote}</div>
    </GuideCard>
  );
}

function SexControl({data, iso, onLog, onScrollToEc}){
  const sex=(data&&data.sex)||null;
  const happened=!!(sex&&sex.happened);
  const prot=happened?(sex.protected===true?true:sex.protected===false?false:null):null;
  const toggleHappened=()=> onLog(iso, happened?{sex:{happened:false,protected:null}}:{sex:{happened:true,protected:prot}});
  const setProt=v=> onLog(iso,{sex:{happened:true,protected:v}});
  // Section title dropped (2026-07-11) — the day-editor tab itself is already labeled "رابطه
  // جنسی" with the heart icon, so a second "فعالیت جنسی" heading directly under it was
  // redundant. The main toggle button is now centered instead of start-aligned, matching the
  // shorter always-visible single-control layout this tab has now.
  return (
    <div className="editor-section" style={{marginTop:14,display:'flex',flexDirection:'column',alignItems:'center'}}>
      <button type="button" className={'symp-chip'+(happened?' active':'')} onClick={toggleHappened}
        style={{display:'inline-flex',alignItems:'center',justifyContent:'center',gap:'6px',padding:'9px 13px',border:'1px solid var(--line)',borderRadius:'8px',fontSize:'13px',cursor:'pointer',userSelect:'none',background:happened?'var(--signal-soft)':'var(--surface-2)',color:happened?'var(--text)':'var(--text-dim)',fontWeight:happened?500:400}}>
        {t('sexControl.toggle.happened')}
      </button>
      {happened && (
        <div className="seg-toggle" style={{maxWidth:260,marginTop:12}}>
          <button type="button" className={prot===true?'on':''} onClick={()=>setProt(true)}>{t('sexControl.protection.protected')}</button>
          <button type="button" className={prot===false?'on':''} onClick={()=>setProt(false)}>{t('sexControl.protection.unprotected')}</button>
        </div>
      )}
      {/* Contextual nudge to the EC control (added 2026-08-02) — unprotected sex is exactly the
          moment she'd think of emergency contraception. Until 2026-08-16 this jumped to the
          clinical tab, where the control lived; both are on this tab now, so it is a scroll. The
          callback is still optional so SexControl works standalone — but note that "optional" is
          how the fast-log sheet silently shipped WITHOUT this nudge for two weeks. If you render
          SexControl anywhere new, pass it something. */}
      {prot===false && onScrollToEc && (
        <button type="button" onClick={onScrollToEc}
          style={{marginTop:12,fontSize:12.5,fontFamily:'var(--fa)',lineHeight:1.8,color:'var(--text-dim)',background:'none',border:'none',textDecoration:'underline',cursor:'pointer',padding:0}}>
          {t('sexControl.ecNudge.label')}
        </button>
      )}
    </div>
  );
}

// Structured pain entry card — replaces the flat chip model for pelvic/abdominal pain.
// One tap to open from either the Today log or the DayEditor; cycle day is auto-derived.
// All fields are optional; the card saves on every change (no explicit submit).
function PainCard({ iso, data, onLog }){
  const pain=(data||{}).pain||{};

  const setPain=(patch)=>{
    const next={...pain};
    Object.entries(patch).forEach(([k,v])=>{ if(v===undefined||v===null) delete next[k]; else next[k]=v; });
    onLog(iso,{pain:Object.keys(next).length?next:null});
  };

  const sideOpts=[['right',t('pain.side.right')],['left',t('pain.side.left')],['center',t('pain.side.center')],['unsure',t('pain.side.unsure')]];
  const locOpts=[['upper_abdomen',t('pain.location.upper_abdomen')],['lower_abdomen',t('pain.location.lower_abdomen')],['pelvic',t('pain.location.pelvic')],['lower_back',t('pain.location.lower_back')]];
  const sevOpts=[[1,t('pain.severity.1')],[2,t('pain.severity.2')],[3,t('pain.severity.3')]];
  const durOpts=[['brief',t('pain.duration.brief')],['hours',t('pain.duration.hours')],['all_day',t('pain.duration.all_day')]];
  // relief/impact (added 2026-09-24): the two discriminators painPatternNote could not compute
  // before because nothing asked — see engine.js's PAIN_RELIEF_VALUES comment.
  const reliefOpts=[['not_taken',t('pain.relief.not_taken')],['helped',t('pain.relief.helped')],['not_helped',t('pain.relief.not_helped')]];
  const impactOpts=[['none',t('pain.impact.none')],['limited',t('pain.impact.limited')],['stopped',t('pain.impact.stopped')]];

  return (
    <div style={{marginTop:16,padding:'14px',background:'var(--surface-2)',borderRadius:'10px',border:'1px solid var(--line)'}}>
      <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',marginBottom:12}}>
        <div className="editor-section-title" style={{marginBottom:0}}>{t('painCard.card.title')}</div>
        {Object.keys(pain).length>0&&(
          <button type="button" onClick={()=>onLog(iso,{pain:null})}
            style={{fontSize:11,color:'var(--text-dim)',background:'none',border:'none',cursor:'pointer',fontFamily:'var(--fa)'}}>{t('painCard.actions.clear')}</button>
        )}
      </div>

      <div style={{marginBottom:10}}>
        <div style={{fontSize:12,color:'var(--text-dim)',marginBottom:5}}>{t('painCard.side.label')}</div>
        <div className="seg-toggle" style={{flexWrap:'wrap'}}>
          {sideOpts.map(([v,t])=>(
            <button key={v} type="button" className={pain.side===v?'on':''} onClick={()=>setPain({side:pain.side===v?null:v})}>{t}</button>
          ))}
        </div>
      </div>

      <div style={{marginBottom:10}}>
        <div style={{fontSize:12,color:'var(--text-dim)',marginBottom:5}}>{t('painCard.location.label')}</div>
        <div className="seg-toggle" style={{flexWrap:'wrap'}}>
          {locOpts.map(([v,t])=>(
            <button key={v} type="button" className={pain.location===v?'on':''} onClick={()=>setPain({location:pain.location===v?null:v})}>{t}</button>
          ))}
        </div>
      </div>

      {/* radiatesToLeg (added 2026-11-18, user report «درد … که تیر می‌کشه کل پا رو»): one on/off
          button rather than a fifth location, so pelvic pain that also runs down the leg is one
          entry. The note appears only once she has marked it. */}
      <div style={{marginBottom:10}}>
        <div className="seg-toggle">
          <button type="button" className={pain.radiatesToLeg?'on':''} aria-pressed={!!pain.radiatesToLeg}
            onClick={()=>setPain({radiatesToLeg:pain.radiatesToLeg?null:true})}>{t('painCard.radiatesToLeg.label')}</button>
        </div>
        {pain.radiatesToLeg&&(
          <div className="notif-desc" style={{marginTop:6,lineHeight:1.8}}>{t('painCard.radiatesToLeg.note')}</div>
        )}
      </div>

      <div style={{marginBottom:10}}>
        <div style={{fontSize:12,color:'var(--text-dim)',marginBottom:5}}>{t('painCard.severity.label')}</div>
        <div className="seg-toggle">
          {sevOpts.map(([v,t])=>(
            <button key={v} type="button" className={pain.severity===v?'on':''} onClick={()=>setPain({severity:pain.severity===v?null:v})}>{t}</button>
          ))}
        </div>
      </div>

      <div style={{marginBottom:10}}>
        <div style={{fontSize:12,color:'var(--text-dim)',marginBottom:5}}>{t('painCard.duration.label')}</div>
        <div className="seg-toggle">
          {durOpts.map(([v,t])=>(
            <button key={v} type="button" className={pain.duration===v?'on':''} onClick={()=>setPain({duration:pain.duration===v?null:v})}>{t}</button>
          ))}
        </div>
      </div>

      <div style={{marginBottom:10}}>
        <div style={{fontSize:12,color:'var(--text-dim)',marginBottom:5}}>{t('painCard.relief.label')}</div>
        <div className="seg-toggle" style={{flexWrap:'wrap'}}>
          {reliefOpts.map(([v,label])=>(
            <button key={v} type="button" className={pain.relief===v?'on':''} onClick={()=>setPain({relief:pain.relief===v?null:v})}>{label}</button>
          ))}
        </div>
      </div>

      <div style={{marginBottom:10}}>
        <div style={{fontSize:12,color:'var(--text-dim)',marginBottom:5}}>{t('painCard.impact.label')}</div>
        <div className="seg-toggle" style={{flexWrap:'wrap'}}>
          {impactOpts.map(([v,label])=>(
            <button key={v} type="button" className={pain.impact===v?'on':''} onClick={()=>setPain({impact:pain.impact===v?null:v})}>{label}</button>
          ))}
        </div>
      </div>

      <div>
        <div style={{fontSize:12,color:'var(--text-dim)',marginBottom:5}}>{t('painCard.note.label')}</div>
        <input type="text" className="field-text" maxLength={80}
          placeholder={t('painCard.note.placeholder')}
          value={pain.note||''}
          onChange={e=>setPain({note:e.target.value||null})}
          style={{fontSize:13,padding:'8px 12px'}}/>
      </div>
    </div>
  );
}

// DrspCard — daily DRSP severity entry, rendered inside the energy day-tab (§7.2).
//
// Layout: hybrid 4+17 (§7.2a).
//   Screen 1 = 4 core items (DRSP 1·4·5·7), «ادامه» to see more.
//   Screens 2–5 = remaining items by section, with back/forward navigation.
//
// Props:
//   drspData  — e.drsp object for the current day (may be undefined)
//   onSave    — (patch: {drsp: {...}}) => void  — calls onLog with the merged drsp object
//   isDecoy   — when true the card is absent (caller suppresses it via prop check)
//
// INVARIANTS (must not be violated by future edits):
//   - Never calls setSymptomLevel or writes to symptoms[]/sympLevels. Chip sync is derived. §7.3.
//   - Every tap saves immediately; absent items stay absent (not written as 1). §6.1.
//   - Storage keys are canonical DRSP n values (String(item.n)), never display order. §4a box.
//
// ⚠️ DATA-LOSS BUG FIXED 2026-07-28: this card used to keep ratings in local `draft` state and
// only flush to `onSave` from a «ثبت و خروج» button. But the card lives inside
// `{activeTab==='energy' && …}` (DayEditor above) — switching day-tabs, closing the editor, or the
// 60s re-lock all unmount it with NO unmount flush, so any ratings entered since the last tap of
// that button were silently lost. Every OTHER control in DayEditor auto-saves per tap
// (`setSymptomLevel`, the energy buttons, `FlowPicker`, …), and this exact class of bug was already
// fixed once in this component — see `commitNote`'s debounce-save comment above ("a fast
// tab-switch / unmount before onBlur can't lose the note"). DRSP reintroduced precisely the pattern
// that fix removed. Fixed by calling `onSave` synchronously from `setRating`, same as every other
// day-tab control; there is no longer a save button to forget to tap, and no unmount can lose data.
function DrspCard({ drspData, onSave, focusN = null }) {
  // Local draft — starts from the persisted drsp for today; kept only so DrspItemRow can render
  // the current selection without re-deriving it from onSave's caller on every keystroke. It is
  // NOT the source of truth for persistence — onSave (called synchronously from setRating, below)
  // is, exactly like every sibling control in DayEditor.
  const [draft, setDraft] = useState(() => ({ ...(drspData || {}) }));
  // Which multi-screen page we're on (1–5). Screen 1 = core 4; screens 2–5 = detail sections.
  // `focusN` (2026-12-16): opened from a DRSP-lit symptom chip — start on that item's screen and
  // scroll to it. The card mounts fresh when the energy row opens, so an initializer is enough.
  const focusItem = focusN != null ? DRSP_ITEMS.find(it => it.n === focusN) : null;
  const [screen, setScreen] = useState(() => focusItem ? focusItem.screen : 1);
  // Whether the user has opened the full 17 on screen 1 (the «همهٔ موارد» toggle).
  // Not used when navigating into screens 2+, which always show their full item list.
  const [showAll, setShowAll] = useState(false);
  const cardRef = useRef(null);
  useEffect(() => {
    if (focusN == null) return;
    requestAnimationFrame(() => {
      const row = cardRef.current && cardRef.current.querySelector(`[data-drsp-n="${focusN}"]`);
      scrollIntoViewSafe(row || cardRef.current);
    });
  }, [focusN]);

  // Keep draft in sync if the persisted data changes externally (e.g. another tab).
  useEffect(() => { setDraft({ ...(drspData || {}) }); }, [drspData]);

  const setRating = (n, v) => {
    const next = { ...draft };
    if (v === (draft[String(n)] || null)) {
      // Tapping the same segment again clears the rating (leaves the item unrated). §6.1.
      delete next[String(n)];
    } else {
      next[String(n)] = v;
    }
    setDraft(next);
    // Save immediately — not on a later "done" tap. Missing keys stay absent (≠ 1). §6.1.
    onSave({ drsp: Object.keys(next).length > 0 ? next : undefined });
  };

  const totalScreens = 5;
  const coreItems = DRSP_BY_SCREEN[1]; // always the 4 core items

  return (
    <div className="drsp-card" ref={cardRef}>
      {/* §7.2 placement notice — tells the user chips appear in the علائم و درد section. */}
      {/* Copy clinician-reviewed 2026-07-27 (§4c). «نمایش داده می‌شن» not «ثبت می‌شن» — invariant. */}
      <div className="drsp-placement-notice">
        <strong>{t('drsp.card.placementTitle')}</strong>
        <br/>
        <T id="drsp.card.placementBody" values={{ emphasis: <strong>{t('drsp.card.placementEmphasis')}</strong> }} />
      </div>

      {screen === 1 ? (
        <>
          <div className="drsp-screen-title">{t('drsp.card.screenTitle.core')}</div>
          {coreItems.map(item => (
            <DrspItemRow key={item.n} item={item} draft={draft} setRating={setRating} />
          ))}

          {!showAll ? (
            <button className="drsp-more-btn" onClick={() => setShowAll(true)}>
              {t('drsp.card.moreDetailsButton')}
            </button>
          ) : (
            // When expanded on screen 1, show the screen-2 items inline as a preview
            // rather than navigating — keeps the fast exit available without paging.
            <>
              <div className="drsp-screen-title" style={{ marginTop: 20 }}>{t('drsp.card.screenTitle.screen2')}</div>
              {(DRSP_BY_SCREEN[2] || []).map(item => (
                <DrspItemRow key={item.n} item={item} draft={draft} setRating={setRating} />
              ))}
            </>
          )}

          <div className="drsp-footer">
            <button className="btn btn-signal" onClick={() => { setScreen(2); setShowAll(false); }}>
              {t('drsp.card.continueButton')}
            </button>
          </div>
        </>
      ) : (
        <>
          {/* Screens 2–5: full item lists for each section */}
          {screen === 2 && <>
            <div className="drsp-screen-title">{t('drsp.card.screenTitle.screen2')}</div>
            {(DRSP_BY_SCREEN[2] || []).map(item => (
              <DrspItemRow key={item.n} item={item} draft={draft} setRating={setRating} />
            ))}
          </>}
          {screen === 3 && <>
            <div className="drsp-screen-title">{t('drsp.card.screenTitle.screen3')}</div>
            {(DRSP_BY_SCREEN[3] || []).map(item => (
              <DrspItemRow key={item.n} item={item} draft={draft} setRating={setRating} />
            ))}
          </>}
          {screen === 4 && <>
            <div className="drsp-screen-title">{t('drsp.card.screenTitle.screen4')}</div>
            {(DRSP_BY_SCREEN[4] || []).map(item => (
              <DrspItemRow key={item.n} item={item} draft={draft} setRating={setRating} />
            ))}
          </>}
          {screen === 5 && <>
            <div className="drsp-screen-title">{t('drsp.card.screenTitle.screen5')}</div>
            {(DRSP_BY_SCREEN[5] || []).map(item => (
              <DrspItemRow key={item.n} item={item} draft={draft} setRating={setRating} />
            ))}
          </>}

          <div className="drsp-footer">
            <button className="btn btn-ghost" onClick={() => setScreen(s => s - 1)}>{t('drsp.card.prevButton')}</button>
            {screen < totalScreens && (
              <button className="btn btn-signal" onClick={() => setScreen(s => s + 1)}>{t('drsp.card.nextButton')}</button>
            )}
          </div>
        </>
      )}
    </div>
  );
}

// Single DRSP item row: prompt + 6-segment horizontal control.
// The 6 segments correspond to DRSP_SCALE values 1–6.
// Selected state uses both colour and a different border/weight for colour-blind users. §7.2.
function DrspItemRow({ item, draft, setRating }) {
  const current = draft[String(item.n)] || null;
  return (
    <div className="drsp-item" data-drsp-n={item.n}>
      <div className="drsp-item-prompt">{t(item.promptKey)}</div>
      <div className="drsp-seg" role="group" aria-label={t(item.labelKey)}>
        {DRSP_SCALE.map(({ v, labelKey, glossKey }) => {
          const active = current === v;
          const label = t(labelKey);
          return (
            <button key={v} type="button"
              className={'drsp-seg-btn' + (active ? ' drsp-seg-active' : '')}
              aria-pressed={active}
              aria-label={`${label} — ${t(glossKey)}`}
              onClick={() => setRating(item.n, v)}>
              <span className="drsp-seg-val">{toLocaleDigits(v)}</span>
              <span className="drsp-seg-label">{label}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

// Day-editor tab strip — six quick-entry sections grouped behind one icon pill instead of a
// long vertical stack (per an early UX request 2026-07-11: "زیر کلندر، شش بخش با یک نوار
// آیکون افقی، کلیک روی هرکدوم محتوای زیرش عوض بشه"). Defined at module scope so the array
// isn't recreated every render; icons/labels only, no logic here.
// clinical tab label (changed 2026-08-09, IA fix): was 'دما و کیت تخمک‌گذاری' (temperature &
// ovulation-kit only) — said nothing about the contraception/EC/missed-dose controls that also
// live in this tab (see engine.js's contraceptionState/contraceptionEvents comments), so neither
// a first-time user nor DataTab's own pointing copy ("برگه‌ی بالینی") could match a real tab name
// to what they were looking for. 'بالینی' (clinical) is a category label, not a content list — it
// now matches the term already used elsewhere (DataTab.jsx's contraception summary), at the cost
// of no longer naming BBT/the ovulation kit explicitly. NOT yet native-speaker/clinician reviewed
// per AGENTS.md's copy bar — flagging same as every other string on that list.
// ContraceptionControl (extracted 2026-08-16 from DayEditor's clinical tab, PROFILE_ONBOARDING_SPEC
// §9; the DayEditor copy moved from the clinical tab to the sex tab later the same day) — the method picker, the stop action, the recalibration note and the missed-dose toggle, as
// one reusable block.
//
// §9 asks for contraception to MOVE from DayEditor to the new «پروفایل من» page. Extracting and
// rendering it in BOTH places instead is a deliberate departure. Moving it outright would be the
// same "hide it and strand anyone who goes looking where it used to be" mistake §9's own
// "demote, don't hide" rule forbids two paragraphs later — and worse here than for a tab, because
// the emergency-contraception and missed-dose controls sit directly beneath it in the day editor
// and read the state it sets. Extraction gets the real goal (findable from Settings, not buried
// behind a day tap) at the cost of one shared component rather than two drifting copies.
// ContraceptionSinceEditor (added 2026-11-18): the method buttons always mean "as of today", so
// a user who records her method late needs a way to say when she really started — the date drives
// engine.js's withdrawal-bleed and post-stop logic. Collapsed to one line until she asks to change
// it, so nobody who started today is shown a date picker she has no use for.
function ContraceptionSinceEditor({since, history, calSystem, onChange}){
  const [editing,setEditing]=useState(false);
  const [pending,setPending]=useState(since);
  const {min,max}=contraceptionSinceBounds(history,todayISO());
  const tooLate=!!pending&&pending>max;
  const tooEarly=!!pending&&!!min&&pending<min;
  if(!editing){
    return (
      <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',gap:8,marginTop:8,fontSize:12.5,color:'var(--text-dim)'}}>
        <span>{t('contraception.since.label',{date:fmtDate(since,calSystem,{withYear:true})})}</span>
        <button type="button" className="btn btn-ghost" style={{minHeight:44}}
          onClick={()=>{ setPending(since); setEditing(true); }}>{t('contraception.since.editButton')}</button>
      </div>
    );
  }
  return (
    <div style={{marginTop:10}}>
      <div className="notif-desc" style={{marginBottom:8}}>{t('contraception.since.editHint')}</div>
      <JalaliPicker valueIso={pending} onChangeIso={setPending} calSystem={calSystem}/>
      {tooLate&&<div className="notif-desc" role="alert" style={{marginTop:6}}>{t('contraception.since.errorFuture')}</div>}
      {tooEarly&&<div className="notif-desc" role="alert" style={{marginTop:6}}>{t('contraception.since.errorBeforePrevious')}</div>}
      <div style={{display:'flex',gap:8,marginTop:10}}>
        <button type="button" className="btn" style={{flex:1}} disabled={!pending||tooLate||tooEarly}
          onClick={()=>{ if(onChange(pending)) setEditing(false); }}>{t('contraception.since.saveButton')}</button>
        <button type="button" className="btn btn-ghost" style={{flex:1}}
          onClick={()=>setEditing(false)}>{t('contraception.since.cancelButton')}</button>
      </div>
    </div>
  );
}

function ContraceptionControl({contraception, a, onContraceptionSet, onContraceptionStop, onMissedDoseToggle, onOpenArticle, contraceptionHistory, onContraceptionSinceChange, calSystem}){
  return (
    <>
          {/* Step 7 (redesigned 2026-08-02): hormonal contraception — was a per-day boolean she'd
              have had to re-tap EVERY day to keep accurate (the maintainers caught this: she taps this
              when she STARTS a method, not every day she's still on it). Now a persisted state
              (`contraception`/`onContraceptionSet`/`onContraceptionStop` props, threaded from
              App.jsx — NOT part of the day's own record, so it does not go through `onLog`).
              Tapping a method button always means "using/renewing this as of today" — for
              injectable specifically, tapping the already-active button IS how she logs a
              renewed dose, resetting the recalibration-lapse clock; it never clears by re-tap,
              since an accidental clear here has real downstream effects (irregularity/confidence
              suppression turning back off). Stopping is a separate, explicit action below. See
              engine.js's `contraceptionState` param comment for what each method/state drives. */}
          <div className="editor-section" style={{marginTop: 18}}>
            <div style={{display:'flex',justifyContent:'space-between',alignItems:'baseline',marginBottom:8}}>
              {/* Title was «پیشگیری هورمونی» until 2026-08-16; the copperIud bucket below is
                  non-hormonal, so the old title now contradicts one of its own options.
                  NOT-YET-NATIVE-SPEAKER-REVIEWED — see ../AGENTS.md's clinical-copy list. */}
              <div className="editor-section-title" style={{margin:0,color:'var(--text)'}}>{t('contraception.card.sectionTitle')}</div>
              <span aria-hidden="true" style={{display:'inline-flex',alignItems:'center'}}><IcoPill size={15}/></span>
            </div>
            {/* seg-grid, not the default four-across row: see the rule's comment in index.css. */}
            <div className="seg-toggle seg-grid" role="group" aria-label={t('contraception.card.groupAriaLabel')}>
              {CONTRACEPTION_METHODS.map(([v,labelKey])=>{
                const isCurrent=contraception?.method===v && !contraception?.stoppedAt;
                return (
                  <button key={v} className={isCurrent?'on':''} aria-pressed={isCurrent}
                    onClick={()=>onContraceptionSet(v)}>{t(labelKey)}</button>
                );
              })}
            </div>
            <div style={{fontSize:12,color:'var(--text-dim)',marginTop:8,textAlign:'center',minHeight:16}}>
              {/* copperIud branch added 2026-08-16: the other three all mean "your cycle is
                  being suppressed, predictions are calendar-only"; this one means the opposite,
                  and saying so is the only way she learns her BBT/LH logging still counts.
                  NOT-YET-NATIVE-SPEAKER-REVIEWED — see ../AGENTS.md's clinical-copy list. */}
              {contraception?.method && !contraception?.stoppedAt
                ? (contraception.method==='injectable'
                    ? t('contraception.status.injectableActive')
                    : contraception.method==='copperIud'
                      ? t('contraception.status.copperIudActive')
                      : t('contraception.status.otherActive'))
                : t('contraception.status.inactive')}
            </div>
            {contraception?.method && !contraception?.stoppedAt && contraception.since && onContraceptionSinceChange && (
              <ContraceptionSinceEditor key={contraception.method+contraception.since} since={contraception.since}
                history={contraceptionHistory} calSystem={calSystem} onChange={onContraceptionSinceChange}/>
            )}
            {contraception?.method && !contraception?.stoppedAt && (
              <button type="button" className="btn btn-ghost" style={{width:'100%',marginTop:10}}
                onClick={onContraceptionStop}>{t('contraception.card.stopButton')}</button>
            )}
            {/* justStoppedContraception (recalibration window): a factual status note, never a
                suspend-predictions state like postpartum/pregnancy — she could ovulate again any
                time, so predictions stay live, just honestly wider/lower-confidence for a while. */}
            {a?.justStoppedContraception && (
              <div className="note" style={{marginTop:10,fontSize:12.5,lineHeight:1.8}}>
                {t('contraception.card.justStoppedNote')}
              </div>
            )}
            {/* Missed dose (added 2026-08-02) — NOT a stop, just a temporary asterisk on the
                existing active state; see engine.js's `contraceptionEvents.missedDose` comment.
                Toggle-style (unlike the method buttons above): clearing this only ever moves the
                engine back toward its stricter default, never the risky direction, so an easy
                undo-by-retap is safe here. Only shown while contraceptionActive AND method is
                a DOSED method (fixed 2026-08-02, same day — the maintainers caught it showing for all
                three methods): an IUD/implant has nothing to "miss" day-to-day, unlike the daily
                pill or the injectable's own recurring re-dose schedule. Generalized 2026-08-16
                from a literal `!=='larc'` test to engine.js's hasMissableDose() whitelist, so
                copperIud (also fit-and-forget) is excluded without anyone having to remember to
                add it here. See the matching engine.js guard on `missedDoseActive` itself, which
                is the real source of truth — this is just keeping the control from ever being
                shown somewhere it'd be a no-op anyway.

                2026-08-06: the BUTTON's pressed-state/label deliberately key off
                `missedDoseManuallyActive`, not `missedDoseActive` — engine.js now also activates
                `missedDoseActive` automatically for injectable once she's past
                INJECTABLE_LATE_THRESHOLD_DAYS(105d), with no tap required. If the button keyed off
                the combined flag, it would render as "active"/pressed from a date alone, and
                tapping "cancel" would look like a no-op — it only clears the manual `missedDose`
                field (already unset), so the auto-derived state would still be active right after.
                The explanatory note below still keys off the combined `missedDoseActive` (the
                advice is the same either way); a second note, shown only for the auto-only case
                (`missedDoseActive && !missedDoseManuallyActive`), explains why the note appeared
                with nothing tapped. That second note is new, unreviewed copy — see ../AGENTS.md. */}
            {contraception?.method && hasMissableDose(contraception.method) && !contraception?.stoppedAt && (
              <div style={{marginTop:14,paddingTop:14,borderTop:'1px solid var(--line)'}}>
                <button type="button" className={'symp-chip'+(a?.missedDoseManuallyActive?' active':'')}
                  style={{width:'100%',justifyContent:'center'}}
                  aria-pressed={!!a?.missedDoseManuallyActive}
                  onClick={onMissedDoseToggle}>
                  {a?.missedDoseManuallyActive ? t('contraception.missedDose.cancelButton') : t('contraception.missedDose.toggleButton')}
                </button>
                {a?.missedDoseActive && (
                  <div className="note" style={{marginTop:10,fontSize:12.5,lineHeight:1.8}}>
                    {t('contraception.missedDose.activeNote')}
                  </div>
                )}
                {/* The moment the question comes up (2026-11-01, plan step 3 option C): which rule
                    applies depends on WHICH pill, which the app does not know, so the answer is the
                    article that asks — not a sentence here that would be wrong for some women. */}
                {a?.missedDoseActive && onOpenArticle && (
                  <button type="button" className="btn btn-ghost wiki-moment-link"
                    onClick={()=>onOpenArticle('missed-pill')}>
                    {t('wikiMoment.missedPill.link')}
                  </button>
                )}
                {a?.missedDoseActive && !a?.missedDoseManuallyActive && (
                  <div className="note" style={{marginTop:6,fontSize:12.5,lineHeight:1.8}}>
                    {t('contraception.missedDose.autoOnlyNote')}
                  </div>
                )}
              </div>
            )}
          </div>
    </>
  );
}

// Labels/icons only. The ORDER is no longer fixed here — orderDayTabs(profile) in
// profileControls.js decides it (2026-08-16, PROFILE_ONBOARDING_SPEC.md §9), and DAY_TAB_IDS in
// that same module is the canonical id list, so a tab can't exist in one place and not the other.
const DAY_TAB_META={
  // Icons from the design day-sheet frame (2026-10-11, icons.jsx IcoSec*): drop, two drops, heart,
  // face, battery, thermometer — clinical is the temperature section, so it gets the thermometer.
  clinical: {labelKey:'dayTab.label.clinical', icon:IcoSecTemp},
  bleed: {labelKey:'dayTab.label.bleed', icon:IcoSecPeriod},
  discharge: {labelKey:'dayTab.label.discharge', icon:IcoSecFluid},
  energy: {labelKey:'dayTab.label.energy', icon:IcoSecEnergy},
  symptoms: {labelKey:'dayTab.label.symptoms', icon:IcoSecSymptoms},
  sex: {labelKey:'dayTab.label.sex', icon:IcoSecSex},   // renamed 2026-08-16 when contraception + EC moved in.
};
// Fails loudly at module load if the two ever diverge, rather than rendering a blank tab button.
for(const id of DAY_TAB_IDS){ if(!DAY_TAB_META[id]) throw new Error(`DAY_TAB_META missing "${id}"`); }

// Contraception method categories (added 2026-08-02) — see engine.js's `contraceptionState` param
// comment. Still not every real-world brand/formulation: the first three buckets exist because
// only the RECOVERY TIMELINE differs enough between them to matter for CONTRACEPTION_RECAL's
// windows (weeks vs months vs 6-7 months) — see docs/MENSTRUAL_SCIENCE_REFERENCES.md's
// post-contraceptive addendum.
//
// copperIud (added 2026-08-16) is the first bucket that is NOT on that axis: it has no recovery
// window at all, because it suppressed nothing to recover from. It earns its own bucket on a
// different axis entirely — hormonal vs not. Folding it into 'larc' (where a copper IUD would
// otherwise land, since it is literally an IUD) told the engine to switch off thermal-shift
// detection, the fertile window and LH reading for a user whose ovulation is completely intact.
// See engine.js's suppressesOvulation()/HORMONAL_CONTRACEPTION_METHODS for the split this drives.
// The label spells out «بدون هورمون» because «آی‌یو‌دی» alone is exactly the ambiguity that caused
// the bug. NOT-YET-NATIVE-SPEAKER-REVIEWED — see ../AGENTS.md's clinical-copy list.
const CONTRACEPTION_METHODS=[
  ['shortActing','contraception.method.shortActing'],
  ['larc','contraception.method.larc'],
  ['injectable','contraception.method.injectable'],
  ['copperIud','contraception.method.copperIud'],
];

// Emergency contraception types (added 2026-08-02) — see engine.js's `contraceptionEvents.
// emergencyContraception` comment. Only two, not every brand: LNG and UPA are the only two with
// clinically distinct ovulation-delay mechanisms/windows (UPA still works after the LH surge
// starts, LNG doesn't) — see docs/MENSTRUAL_SCIENCE_REFERENCES.md's EC addendum. The "(۲ قرص)"/
// "(تک قرص)" suffixes (added same day, the maintainers' ask) are the distinction Iranian users actually
// recognize the two by day-to-day (پوستینور's classic 2×0.75mg kit vs a single-tablet product),
// not the generic/brand names alone — both LNG regimens (2×0.75mg 12h apart, or an equivalent
// single 1.5mg tablet) are equally effective per the cited systematic review; UPA has no
// split-dose form at all.
// [id, name key, dose key]: the dose sits on its own line under the name.
const EMERGENCY_CONTRACEPTION_TYPES=[
  ['lng','dayEditor.ec.type.lng','dayEditor.ec.dose.lng'],
  ['upa','dayEditor.ec.type.upa','dayEditor.ec.dose.upa'],
];

// The frame's heart (vuesax linear heart), in the frame's own coordinates.
const SEX_HEART = 'M264.242 90.8829C263.916 90.9979 263.379 90.9979 263.054 90.8829C260.274 89.9342 254.064 85.9762 254.064 79.2679C254.064 76.3067 256.451 73.9108 259.393 73.9108C261.137 73.9108 262.68 74.7542 263.648 76.0575C264.616 74.7542 266.168 73.9108 267.903 73.9108C270.845 73.9108 273.231 76.3067 273.231 79.2679C273.231 85.9762 267.021 89.9342 264.242 90.8829Z';
// Emergency-pill discs: colour per type, as drawn (blue levonorgestrel, purple ulipristal). The
// colour only tells the two apart; the label beside it names the drug.
// The «چطور بود؟» heart (21×19 as drawn); filled when that option is chosen.
function SexHeart({ filled }) {
  return (
    <svg width="21" height="19" viewBox="253.3 73.2 20.7 18.5" aria-hidden="true">
      <path d={SEX_HEART} fill={filled ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
    </svg>
  );
}
const EC_DISC_COLOR = { lng: '#2F68FA', upa: '#9832DC' };

// The Sex panel of the day sheet (the design 2026-10-14 frame; her call on the data, same day).
//
// «چطور بود؟» REUSES existing fields rather than adding one: درد = the `dyspareunia` symptom,
// خشکی = `vaginal_dryness`, خوب = `sex.happened` with neither. Pain or dryness also marks the day
// as one she had sex, so a tap never leaves a pain-during-sex entry on a day with no sex logged.
// خوب is lit only when sex is logged and neither symptom is; tapping it clears both (that is what
// "it was good" means), and tapping it again un-logs the sex itself.
//
// Decoy: `sex` and `dyspareunia` are both stripped from what this panel is handed, so under decoy
// it renders exactly as a day with nothing logged — the same posture as the symptoms tab. Do NOT
// read the raw day here. `vaginal_dryness` is not stripped, and is the same chip the discharge
// panel mirrors, so it can show as selected from either surface.
//
// Protection stays (keep it, small) because it drives the emergency-pill nudge.
function SexPanel({ iso, entry, onLog, onSymptom, symSelected, enabledSymptoms, a, contraception,
  onEmergencyContraceptionLog, onMissedDoseToggle, ecSectionRef, onScrollToEc }) {
  const sex = (entry && entry.sex) || null;
  const happened = !!(sex && sex.happened);
  const prot = happened ? (sex.protected === true ? true : sex.protected === false ? false : null) : null;
  const shown = id => !enabledSymptoms || enabledSymptoms.includes(id) || symSelected.includes(id);
  const painOn = symSelected.includes('dyspareunia');
  const dryOn = symSelected.includes('vaginal_dryness');
  const goodOn = happened && !painOn && !dryOn;
  const markHappened = () => { if (!happened) onLog(iso, { sex: { happened: true, protected: null } }); };
  const toggleSymptom = (id, on) => {
    if (on) { onSymptom(iso, id, 0); return; }
    onSymptom(iso, id, 2);
    markHappened();
  };
  const tapGood = () => {
    if (goodOn) { onLog(iso, { sex: { happened: false, protected: null } }); return; }
    if (painOn) onSymptom(iso, 'dyspareunia', 0);
    if (dryOn) onSymptom(iso, 'vaginal_dryness', 0);
    markHappened();
  };
  const feel = [
    shown('dyspareunia') && { id: 'pain', on: painOn, labelKey: 'dayEditor.sex.feel.pain', aria: t('symptom.label.dyspareunia'), tap: () => toggleSymptom('dyspareunia', painOn) },
    shown('vaginal_dryness') && { id: 'dry', on: dryOn, labelKey: 'dayEditor.sex.feel.dry', aria: t('symptom.label.vaginal_dryness'), tap: () => toggleSymptom('vaginal_dryness', dryOn) },
    { id: 'good', on: goodOn, labelKey: 'dayEditor.sex.feel.good', aria: undefined, tap: tapGood },
  ].filter(Boolean);
  const missable = contraception?.method && hasMissableDose(contraception.method) && !contraception?.stoppedAt;
  return (
    <div className="sex-panel">
      <div className="glyph-group-title">{t('dayEditor.sex.feelTitle')}</div>
      <div className="sex-grid" role="group" aria-label={t('dayEditor.sex.feelTitle')}>
        {feel.map(f => (
          <button key={f.id} type="button" className={'sex-opt' + (f.on ? ' on' : '')} aria-pressed={f.on}
            aria-label={f.aria} onClick={f.tap}>
            <SexHeart filled={f.on}/>
            <span>{t(f.labelKey)}</span>
          </button>
        ))}
      </div>
      {happened && (
        <div className="sex-protection" role="group" aria-label={t('sexControl.toggle.happened')}>
          <button type="button" className={'sheet-pill' + (prot === true ? ' on' : '')} aria-pressed={prot === true}
            onClick={() => onLog(iso, { sex: { happened: true, protected: prot === true ? null : true } })}>{t('sexControl.protection.protected')}</button>
          <button type="button" className={'sheet-pill' + (prot === false ? ' on' : '')} aria-pressed={prot === false}
            onClick={() => onLog(iso, { sex: { happened: true, protected: prot === false ? null : false } })}>{t('sexControl.protection.unprotected')}</button>
        </div>
      )}
      {prot === false && onScrollToEc && (
        <button type="button" className="sex-ec-nudge" onClick={onScrollToEc}>{t('sexControl.ecNudge.label')}</button>
      )}

      {/* Emergency contraception — a single-dose EVENT, independent of any ongoing method (see
          engine.js's `contraceptionEvents.emergencyContraception`). Tapping a type logs "took it
          today"; the same type again clears it (mis-tap correction); the other type switches. */}
      <div className="glyph-group-title sex-pill-title" ref={ecSectionRef}>
        <IcoEcPill/>
        <span>{t('dayEditor.ec.sectionTitle')}</span>
      </div>
      <div className="sex-grid" role="group" aria-label={t('dayEditor.ec.groupAriaLabel')}>
        {EMERGENCY_CONTRACEPTION_TYPES.map(([v,labelKey,doseKey])=>{
          const isCurrent=a?.emergencyContraceptionActive && a?.emergencyContraceptionType===v;
          return (
            <button key={v} type="button" className={'sex-opt' + (isCurrent ? ' on' : '')} aria-pressed={isCurrent}
              onClick={()=>onEmergencyContraceptionLog(isCurrent?null:v)}>
              <svg className="ec-disc" width="23" height="22" viewBox="250 195.4 23.3 22" aria-hidden="true">
                <circle cx="261.648" cy="206.44" r="10.5" fill={EC_DISC_COLOR[v] || 'currentColor'}/>
                <path d="M272.148 197.94L251.148 214.94" stroke="#000" strokeWidth="2" strokeLinecap="round"/>
              </svg>
              <span className="sex-opt-lines"><span>{t(labelKey)}</span><span>{t(doseKey)}</span></span>
            </button>
          );
        })}
      </div>
      {missable && (
        <div className="sex-protection">
          <button type="button" className={'sheet-pill' + (a?.missedDoseManuallyActive ? ' on' : '')}
            aria-pressed={!!a?.missedDoseManuallyActive} onClick={onMissedDoseToggle}>
            {a?.missedDoseManuallyActive ? t('contraception.missedDose.cancelButton') : t('contraception.missedDose.toggleButton')}
          </button>
        </div>
      )}
      {missable && a?.missedDoseActive && <SheetHint>{t('contraception.missedDose.activeNote')}</SheetHint>}
      {missable && a?.missedDoseActive && !a?.missedDoseManuallyActive && <SheetHint>{t('contraception.missedDose.autoOnlyNote')}</SheetHint>}
      <SheetHint>{a?.emergencyContraceptionActive ? t('dayEditor.ec.activeNote') : t('dayEditor.ec.inactiveNote')}</SheetHint>
      <EmergencyContraceptionGuide/>
      <BirthControlComparisonGuide/>
    </div>
  );
}

// The Energy faces, from the design 2026-10-16 frame in its own coordinates (each 21px face picked out
// by its viewBox): 1 = brows and a frown … 5 = a wink and a wide smile.
const ENERGY_FACES = {
  1: { x: 226.5, body: <><circle cx="223" cy="62.1" r="1" fill="currentColor" stroke="none"/><circle cx="230" cy="62.1" r="1" fill="currentColor" stroke="none"/><path d="M224 68.1C224.694 67.3453 227 66.6 228.5 68.1"/><path d="M222.53 59.6656C222.342 59.9874 221.667 60.6118 220.47 60.5344"/><path d="M232.057 60.6239C231.695 60.7128 230.777 60.662 230 59.7476"/></> },
  2: { x: 172.5, body: <><circle cx="169" cy="62.1" r="1" fill="currentColor" stroke="none"/><circle cx="176" cy="62.1" r="1" fill="currentColor" stroke="none"/><path d="M171.23 69.6149C171.669 68.6883 173.65 67.2931 175.528 68.2811"/></> },
  3: { x: 118.5, body: <><circle cx="115" cy="62.1" r="1" fill="currentColor" stroke="none"/><circle cx="122" cy="62.1" r="1" fill="currentColor" stroke="none"/><path d="M115.5 68.1H121.5"/></> },
  4: { x: 64.5, body: <><circle cx="61" cy="62.1" r="1" fill="currentColor" stroke="none"/><circle cx="68" cy="62.1" r="1" fill="currentColor" stroke="none"/><path d="M61 67.1C62.8529 69.2176 66.1471 69.2176 68 67.1"/></> },
  5: { x: 10.5, body: <><circle cx="7" cy="62.1" r="1" fill="currentColor" stroke="none"/><path d="M13 62.1H15.5"/><path d="M7 66.1C7.53158 70.2008 13.4684 70.2008 14 66.1"/></> },
};
function EnergyFace({ level }) {
  const f = ENERGY_FACES[level];
  if (!f) return null;
  return (
    <svg width="22" height="22" viewBox={`${f.x - 11} 53.6 22 22`} fill="none" stroke="currentColor" strokeWidth="1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx={f.x} cy="64.6" r="10"/>
      {f.body}
    </svg>
  );
}

function DayEditor({iso,label,showDate=true,onSectionOpen,data,entry,episode,profile,onLog,onSymptom,trackingGoal,enabledSymptoms,drspEnabled,a,contraception,onEmergencyContraceptionLog,onMissedDoseToggle,openTab,onTabOpened}){
  const {selected:symSelected, levels:symLevels, fromDrsp:symFromDrsp, tapped:symTapped}=poolSymptoms(entry||data);
  const currentEnergy=(entry||data)?.energy;
  const[noteVal,setNoteVal]=useState((entry||data)?.notes||'');
  // Tab selection deliberately does NOT reset on iso change (unlike noteVal above) —
  // if a user is logging BBT for several days in a row, staying on the same tab while they
  // page through days is friendlier than snapping back to "خونریزی" every time.
  // Tab order and default now come from the profile (2026-08-16, §9). With no profile this returns
  // the app's long-standing layout and 'bleed' default, so nothing moves for an existing user.
  // hasContraception, not just the profile: the sex tab now owns the method picker and the EC
  // control, so a woman actively on a method needs it in the primary strip even when her stated
  // intent is «علائم» — see orderDayTabs' own comment for the cohort this protects.
  const hasContraception=!!(contraception?.method && !contraception?.stoppedAt);
  // Forecast pin (2026-09-14): what THIS day is, not what she said months ago. On a predicted (or
  // actually logged) bleeding day «خونریزی» is pinned into the first two tabs; on a predicted
  // fertile day «ترشحات» is. Reads the same forecast.js projection the calendar grid paints from,
  // so the tab that comes forward is the one whose colour she just tapped.
  const forecast=useMemo(()=>dayForecast(a,iso,entry||data),[a,iso,entry,data]);
  const{order:tabOrder}=useMemo(
    ()=>orderDayTabs(profile,{hasContraception,forecast}),[profile,hasContraception,forecast]);
  // Every section starts CLOSED (2026-10-11, Figma frame: the sheet is a list of rows,
  // none open). orderDayTabs still decides the ORDER, so the likeliest section is the first row;
  // only an explicit request (openTab, below) opens one on arrival. Its `defaultTab` is therefore
  // unused here — and the rule that it is never 'sex' is now moot for this surface, since nothing
  // opens by itself at all.
  const[activeTab,setActiveTab]=useState(null);
  // DRSP item to land on when a DRSP-lit symptom chip's sheet sends her to the rating (2026-12-16).
  // Cleared whenever the energy row is not the open one, so opening that row by hand later starts the
  // form at its first screen as it always has.
  const[drspFocusN,setDrspFocusN]=useState(null);
  useEffect(()=>{ if(activeTab!=='energy') setDrspFocusN(null); },[activeTab]);
  const openDrspFor=useCallback(sid=>{ setDrspFocusN(DRSP_ID_TO_N[sid]??null); setActiveTab('energy'); },[]);
  // Every row is shown (2026-11-18): in the list layout the rows are closed and short, so
  // the «بیشتر» expander that hid the profile-demoted ones only cost a tap. The profile still
  // decides the ORDER (orderDayTabs); its primaryCount is unused here (the iOS port still reads it).
  const shownTabs=tabOrder;

  // Scroll-to-EC-section (added 2026-08-02, simplified 2026-08-16). It used to be a cross-tab jump:
  // the nudge set a pending flag, switched to the clinical tab, and an effect fired the scroll once
  // the EC section had mounted there. Now that EC lives on the sex tab alongside the nudge, the
  // section is already in the DOM when the nudge is tappable, so the flag, the effect and the
  // setActiveTab all go away and this is a plain scroll. rAF is kept: the nudge itself only renders
  // once `protected===false`, so the tap can coincide with a layout change.
  const ecSectionRef=useRef(null);
  const scrollToEc=useCallback(()=>{
    requestAnimationFrame(()=>{ scrollIntoViewSafe(ecSectionRef.current); });
  },[]);

  // openTab (was the boolean `openClinical`, added 2026-08-09 for DataTab's "برو به تب تقویم"
  // button; generalized to a tab id 2026-08-16 for the fast log). Whoever selects the date can also
  // say WHICH tab to land on, so a control tapped elsewhere opens where its full version lives
  // instead of on the default tab, leaving her to hunt for what she was already looking at (§8).
  // An effect, not a useState initializer, because it also has to fire when openTab changes while a
  // DayEditor for the same iso is already mounted — not only on first mount.
  // DayEditor renders BELOW the month grid, so opening it from anywhere else — the fast-log sheet,
  // DataTab's "برو به تب تقویم" — put it off the bottom of the screen and nothing appeared to
  // happen ("it works but you still need to scroll and the user didn't see it"). Navigating
  // without bringing the destination into view is the same failure as not navigating at all.
  const editorRef=useRef(null);
  useEffect(()=>{
    if(!openTab)return;
    setActiveTab(openTab);
    if(onTabOpened)onTabOpened();
    // rAF: the requested tab's panel mounts in this same render, and scrolling needs layout to
    // have happened first — same reason the EC scroll above uses one.
    // Scroll to the ROW that just opened (2026-10-11 list layout), not the editor's top: with the
    // fast-log panel above it in the day sheet, the editor's top is often already on screen while
    // the section she asked for is below the fold.
    requestAnimationFrame(()=>{
      const row=editorRef.current&&editorRef.current.querySelector('.day-row.is-open');
      scrollIntoViewSafe(row||editorRef.current);
    });
  },[openTab,onTabOpened]);

  // Opening a row lower down: bring it to the top of the sheet so its panel is not below the fold.
  // Only when the row sits in the lower part of the screen — a row near the top already shows its
  // panel, and moving it would just jump. rect is all zeros in jsdom, so tests never scroll here.
  useEffect(()=>{
    if(!activeTab||openTab)return;
    const row=editorRef.current&&editorRef.current.querySelector('.day-row.is-open');
    if(row&&typeof row.getBoundingClientRect==='function'&&row.getBoundingClientRect().top>window.innerHeight*0.55)
      scrollIntoViewSafe(row);
  },[activeTab,openTab]);

  // A plain day TAP no longer scrolls anything (removed 2026-10-11). It used to nudge the editor
  // into view because the editor opened inline below the grid, often below the fold. It now opens
  // in the day sheet (DaySheet.jsx), already in view — and on today a `block:'start'` scroll would
  // push the fast-log panel above it out of the sheet.

  useEffect(()=>{const e=entry||data;setNoteVal(e?.notes||'');},[iso,data,entry]);

  // Note persistence (Bug 1 fix): debounce-save on every keystroke so a fast tab-switch /
  // unmount before onBlur can't lose the note; onBlur stays as a final flush, and any pending
  // timer is flushed on unmount. Mirrors the same fix in Today. Captures iso/val at edit time,
  // so a note commits to the day it was typed on even if the user navigates away.
  //
  // ⚠️ DATA-LOSS BUG FIXED 2026-08-22: the unmount cleanup below only ever called clearTimeout —
  // it CANCELLED the pending debounced save instead of flushing it, despite this very comment
  // claiming "any pending timer is flushed on unmount". Type a note and unmount within 600ms
  // (switch day-tabs, close the editor, or the 60s-hidden re-lock — all real, common ways this
  // component unmounts with no blur guaranteed to fire first, since removing a focused node from
  // the DOM doesn't reliably dispatch blur across browsers/WebViews) and the note vanished
  // silently, with no error and no toast — exactly the DRSP bug this comment describes DrspCard as
  // having reintroduced, except this was the ORIGINAL bug, not fixed at all. `pendingNoteRef`
  // tracks the latest {iso,val} so the mount-time cleanup closure (deps=[], so it can't see later
  // renders' `noteVal`/`iso` directly) can still flush the CURRENT pending edit instead of a stale
  // or absent one. `onLog` is a stable callback (App.jsx's `toggleDay`, useCallback([])), so
  // closing over it from mount is safe.
  const noteTimer=useRef(null);
  const pendingNoteRef=useRef(null);
  const commitNote=val=>{const v=val!==undefined?val:noteVal; pendingNoteRef.current=null; if(data||entry)onLog(iso,{notes:v});};
  const onNoteChange=val=>{
    setNoteVal(val);
    pendingNoteRef.current=(data||entry)?{iso,val}:null;
    if(noteTimer.current) clearTimeout(noteTimer.current);
    noteTimer.current=setTimeout(()=>{noteTimer.current=null;commitNote(val);},600);
  };
  const saveNote=()=>{
    if(noteTimer.current){clearTimeout(noteTimer.current);noteTimer.current=null;}
    commitNote();
  };
  useEffect(()=>()=>{
    if(noteTimer.current){
      clearTimeout(noteTimer.current);
      noteTimer.current=null;
      const pending=pendingNoteRef.current;
      if(pending) onLog(pending.iso,{notes:pending.val});
    }
  },[]);
  
  // The open section's controls. Rendered under its own row by the list below.
  const activePanel=(<>
      {activeTab==='energy' && (
      <div className="editor-section" style={{marginBottom: 24}}>
        {/* the design 2026-10-16 Energy frame: five faces, very low (right, RTL start) to great. The
            level word stays under each face, as on the other glyph rows. Re-tapping clears. */}
        <EnergyPicker value={currentEnergy} onChange={v=>{haptic(8);onLog(iso,{energy:currentEnergy===v?null:v});}}/>
        {/* DRSP card — lazy-mounted inside this tab so the 126 segment buttons only exist
            when the tab is open. Only shown when the user has opted in (drspEnabled). §7.2. */}
        {drspEnabled && (
          <DrspCard
            drspData={(entry||data)?.drsp}
            onSave={patch => onLog(iso, patch)}
            focusN={drspFocusN}
          />
        )}
      </div>
      )}

      {activeTab==='bleed' && (()=>{
        // Two changes here, 2026-09-20, both from test-user reports and both about the app not
        // talking over the person using it.
        //
        // 1. The «خونریزی نداشتم / پاک کردن» button is GONE. FlowPicker's onChange below has
        //    toggled the active level off on a second tap since it was written, so that button was
        //    a second control for something the first control already did — and the control people
        //    actually reached for was the chip they had just tapped. Clearing is still one tap. It
        //    is the same tap. (Key dayEditor.bleed.clearButton deleted from both bundles.)
        //
        // 2. When SHE said spotting, Dashtan stops explaining spotting back to her.
        //    BleedClassificationCard's entire content is "this was treated as spotting, here is
        //    why" — an answer to a question she did not ask, because she is the one who
        //    classified it. PBAC is a pad/tampon/clot COUNT, i.e. a volume measurement for a
        //    volume she has already reported as a smear.
        //
        //    The narrowing to `classification!=='period'` is the point, not caution for its own
        //    sake: if the engine DISAGREES and folds her spotting into a period episode, that is
        //    new information she has no other way to see, and it still shows. Only the case where
        //    the app is agreeing with her is silent.
        //
        //    `hasPbacData` is an escape hatch, not a second opinion: counts already logged for
        //    this day must stay reachable, or switching the level to spotting would strand data
        //    behind a card that no longer renders.
        const flow=entry?.flow;
        const selfDeclaredSpotting = flow==='spotting' && episode?.classification!=='period';
        const hasPbacData = !!(entry?.pbac && Object.values(entry.pbac).some(v=>v));
        return (
        <div style={{marginTop:14}}>
        <FlowPicker value={flow} onChange={v=>onLog(iso,{flow: flow===v ? null : v})}/>
        {flow!=null && !selfDeclaredSpotting && episode && (
          <BleedClassificationCard iso={iso} episode={episode} onLog={onLog}/>
        )}
        {flow!=null && (!selfDeclaredSpotting || hasPbacData) && (
          <PbacCard pbac={entry?.pbac} episode={episode} onSave={patch=>onLog(iso,patch)}/>
        )}
        <BleedSelfCheck/>
        </div>);
      })()}

      {/* Clinical fields (BBT / LH / temperature confounds) — always available on any day, period
          or not. Read from `entry` (the raw day record), not `data` (which is null on non-period
          days), so logging these never depends on a period being logged. Contraception and EC used
          to be here too; they moved to the sex tab 2026-08-16. What is left is one coherent thing:
          the measurements that locate ovulation. Do not put an intervention back in here. */}
      {activeTab==='clinical' && (()=>{
        const clin = entry || {};
        // the design 2026-10-14 frame: the BBT row (thermometer, its line of text, the input pill at
        // the far end), a divider, the temperature disturbances as outlined pills, and one hint line
        // under them. The BBT guide, LH strip and fever guide follow, as on the other panels.
        return (
          <div className="clin-panel">
            <div className="clin-bbt">
              <IcoSecTemp size={26} aria-hidden="true"/>
              <div className="clin-bbt-text">
                <span className="clin-bbt-label">{t('dayEditor.clinical.bbtLabel')}</span>
                <span>{t('dayEditor.clinical.bbtHint')}</span>
              </div>
              <BBTField value={clin.bbt} onChange={v => onLog(iso, { bbt: v })}/>
            </div>
            <hr className="clin-divider"/>
            <div className="sheet-pills" role="group" aria-label={t('dayEditor.clinical.disturbancesTitle')}>
              {DISTURBANCES.map(({id,labelKey,icon})=>{
                const on=(clin.disturbances||[]).includes(id);
                return (
                  <button key={id} type="button" className={'sheet-pill'+(on?' on':'')} aria-pressed={on}
                    onClick={()=>{
                      const cur=clin.disturbances||[];
                      const nextArr=cur.includes(id)?cur.filter(x=>x!==id):[...cur,id];
                      onLog(iso,{disturbances:nextArr});
                    }}>
                    <I d={icon} size={15} aria-hidden="true"/>
                    <span>{t(labelKey)}</span>
                  </button>
                );
              })}
            </div>
            <SheetHint>{t('dayEditor.clinical.disturbancesHint')}</SheetHint>
            <BBTGuideCard/>
            <LhPicker value={clin.lh} onChange={v => onLog(iso, { lh: v })} compact={false}/>
            <FeverTSSGuide/>
          </div>
        );
      })()}

      {activeTab==='discharge' && (()=>{
        const clin = entry || {};
        return (
          <div style={{marginTop:14}}>
            {/* Not collapsed on bleeding days anymore (2026-07-11): that collapse existed to
                de-emphasize mucus entry when it was buried in the same long scroll as flow —
                now that discharge has its own tab, always showing it open is simpler and there's
                no longer a shared-scroll reason to hide it. */}
            <MucusPicker
              key={iso}
              value={clin.mucus}
              onChange={v => onLog(iso, { mucus: v })}
              collapsedDefault={false}
              iso={iso}
              showTitle={false}
            />
            {/* Discharge CHARACTER (added 2026-08-30, audit item C3) — sits directly beneath the
                mucus picker and writes a completely SEPARATE field. That adjacency is a deliberate
                risk: the two look like the same question ("what is discharge like today?") and a
                future edit will be tempted to merge them. It must not happen. `mucus` is the
                FERTILITY ladder — `eggwhite` is the fertile-window signal that rankLogControls,
                thermal-shift corroboration and every prevent/conceive user depend on. This is a
                PATHOLOGY axis. Merging them would destroy the fertile-window signal for the users
                who most depend on it. See sanitizeEntry's `discharge` comment.

                Optional, no default, and both rows independent — she may notice an odour and have
                nothing to say about consistency. Ungated on purpose, unlike the symptom mirror
                below: the mirror is a second copy of chips that live elsewhere, whereas this is the
                only place this field can be entered at all, so a profile-shaped gate would make it
                unreachable rather than merely demoted. */}
            <DischargeCharacterCard iso={iso} value={clin.discharge} onLog={onLog} />
            {/* Vaginal-symptom MIRROR (added 2026-08-17, a deliberate product decision) — a second render surface
                for three chips whose canonical home is the «علائم و درد» tab, placed here because
                burning/itching/dryness are cognitively adjacent to discharge: this is where a user
                is already thinking about the category.

                It is a mirror, NOT a move. The chips always render on the symptoms tab for every
                cohort, so nothing here can make them unreachable — which is the only reason gating
                this surface is safe at all. It matters most for postpartum users: orderDayTabs
                scores `discharge` at -10 for them (behind «بیشتر») while promoting `symptoms` to
                20, and they are the highest-prior cohort for atrophic dryness. Had this been the
                ONLY home, that scoring would have buried the feature for exactly the people it was
                built for.

                Writes through the SAME onSymptom handler and honours the SAME enabledSymptoms
                filter as the canonical grid — otherwise disabling a chip in «مدیریت علائم نمایشی»
                would silently do nothing on this surface, which is precisely the stale-gate bug
                class this codebase has a dedicated skill for chasing.

                Gate (a deliberate product decision, 2026-08-17): discharge-context users only — a fertility
                tracking goal, or mucus already logged for THIS day. The second clause is what keeps
                the gate from being a profile-shaped wall: anyone who actually uses the tab gets the
                mirror the moment she records something, whatever her stated goal. */}
            {(trackingGoal === 'conceive' || trackingGoal === 'prevent' || clin.mucus != null) && (() => {
              const mirrorItems = SYMPTOMS.filter(sym => VAGINAL_SYMPTOM_IDS.includes(sym.id) &&
                (!enabledSymptoms || enabledSymptoms.includes(sym.id) || symSelected.includes(sym.id)));
              if (!mirrorItems.length) return null; // every chip disabled in settings -> render nothing
              return (
                <div className="editor-section">
                  <div className="glyph-group-title">{t('dayEditor.discharge.mirrorTitle')}</div>
                  <GranularSymptomGrid pills
                    items={mirrorItems}
                    selected={symSelected} levels={symLevels}
                    onChange={(sid, lvl) => onSymptom(iso, sid, lvl)} isPms={false}
                    disclosureIds={VAGINAL_SYMPTOM_IDS} />
                </div>
              );
            })()}
            <DischargeSelfCheck/>
          </div>
        );
      })()}

      {activeTab==='symptoms' && (
      <div style={{marginTop:14}}>
      {/* the design 2026-10-16 frame: every symptom as an outlined pill, in three blocks, no title (the
          row above names the section), the old subtitle as the hint line under them. `usage` is no
          longer passed: a usage re-sort would scatter the frame's groups. */}
      <div className="editor-section">
        <GranularSymptomGrid pills groups={SYMPTOM_SHEET_GROUPS}
          items={enabledSymptoms ? SYMPTOMS.filter(s=>enabledSymptoms.includes(s.id)||symSelected.includes(s.id)) : SYMPTOMS}
          selected={symSelected} levels={symLevels}
          fromDrsp={symFromDrsp} tapped={symTapped} onOpenDrsp={drspEnabled ? openDrspFor : null}
          onChange={(sid, lvl) => onSymptom(iso, sid, lvl)} isPms={false} />
        <SheetHint>{t('dayEditor.symptoms.subtitle')}</SheetHint>
      </div>

      {/* Structured pain card — one tap off the main log. Always shown now that symptoms/pain
          has its own tab (2026-07-11); a toggle-to-reveal wrapper (DayEditorPainToggle) existed
          to save scroll space when this sat in a long shared list — removed 2026-07-18 (confirmed
          dead: exported but never imported anywhere once tabs made the toggle unnecessary). */}
      <PainCard iso={iso} data={entry||data} onLog={onLog}/>
      <PainSelfCheck/>
      {/* Hidden while pregnant: its NSAIDs are avoided in pregnancy and its doses assume she is not
          (pre-review H1.1). Adolescents get the guide without its adult doses. */}
      {!a?.pregnantActive && <PainReliefGuide adolescent={isAdolescent(profile?.lifeStage)}/>}
      </div>
      )}

      {/* Sex, contraception and emergency contraception, together (moved here from the clinical
          tab 2026-08-16, a deliberate product decision). The old split had three tells that it was wrong:
          BirthControlComparisonGuide — the explainer for the method picker — was already on THIS
          tab while the picker itself was two tabs away; SexControl's unprotected-sex nudge had to
          switch tabs and then scroll to reach the EC control it points at; and `clinical` was left
          holding BBT + LH + temperature confounds, which is one coherent thing (fertility-signal
          MEASUREMENT) plus two that are not (contraceptive INTERVENTIONS). Sex is the exposure,
          contraception is what she does about it, EC is the after-the-fact correction — one tab.
          Note the ordering: SexControl first, because the day-log action comes before the
          persistent state and the emergency case. */}
      {/* Sex panel, to the design 2026-10-14 frame: «چطور بود؟» (pain · dryness · good, three hearts), then
          «قرص اورژانسی» (the two emergency-pill types as coloured discs) and one hint line. The
          ongoing METHOD picker (IUD, pill pack, implant, injection) is no longer here — it lives on
          «پروفایل من» only (the maintainers, same day): a method is a standing fact about her, not something
          logged on a day. Missed dose stays here, because it IS a day's event. See SexPanel. */}
      {activeTab==='sex' && <SexPanel iso={iso} entry={entry||data} onLog={onLog} onSymptom={onSymptom}
        symSelected={symSelected} enabledSymptoms={enabledSymptoms} a={a} contraception={contraception}
        onEmergencyContraceptionLog={onEmergencyContraceptionLog} onMissedDoseToggle={onMissedDoseToggle}
        ecSectionRef={ecSectionRef} onScrollToEc={scrollToEc}/>}
  </>);

  return(
    <div className="editor" ref={editorRef}>
      {/* The day sheet shows the date in its own header, beside its close button. */}
      {showDate && <div className="editor-date">{label}</div>}

      {/* Day sections as a vertical LIST of rows (2026-10-11, Figma frame: chevron + icon +
          label per row; the chevron came back with the 2026-10-12 frames). Each row opens its panel right under it, accordion-style, and tapping the open row
          closes it. Same order, same default and the same «بیشتر» demotion as the old icon strip —
          orderDayTabs still decides, so the sex row is never the one open on arrival. Buttons with
          aria-expanded, not role="tab": a panel sitting between the tabs is not a tablist. */}
      <div className="day-rows" role="group" aria-label={t('dayEditor.tablist.ariaLabel')}>
        {shownTabs.map(id=>{
          const {labelKey:rowLabelKey, icon:RowIcon}=DAY_TAB_META[id];
          const open=activeTab===id;
          // A small mark when this day already has something in the section — logged and
          // untouched rows looked identical, so she had to open each one to find out.
          const logged=daySectionLogged(id,entry||data);
          return (
            <React.Fragment key={id}>
              <button type="button" className={'day-row'+(open?' is-open':'')} aria-expanded={open}
                aria-controls={`day-panel-${id}`}
                onClick={()=>{ if(!open&&onSectionOpen) onSectionOpen(); setActiveTab(open?null:id); }}>
                <IcoChevronDown size={22} className="day-row-chev" aria-hidden="true"/>
                {/* The open row drops its glyph (the design frames, 2026-10-13): the panel under it now
                    shows the glyphs that matter, and the label takes the glyph's place. */}
                {!open && <RowIcon size={24} aria-hidden="true"/>}
                <span className="day-row-label">{t(rowLabelKey)}</span>
                {logged && <span className="day-row-logged" role="img" aria-label={t('dayEditor.rows.loggedAriaLabel')}/>}
              </button>
              {open && <div id={`day-panel-${id}`} className="day-row-panel">{activePanel}</div>}
            </React.Fragment>
          );
        })}
      </div>


      {/* Daily note (the design frame, 2026-10-13): always open, a rounded box with the save mark at
          its end. Typing already saves on a 600ms debounce and on blur; the check is the explicit
          "done" a person reaches for, and it flushes the pending save straight away. */}
      <div className="editor-section day-note">
        <label className="day-note-title" htmlFor={`day-note-${iso}`}>{t('dayEditor.notes.title')}</label>
        <div className="day-note-box">
          <textarea id={`day-note-${iso}`} className="day-note-input" rows={3} placeholder={t('dayEditor.notes.placeholder')} value={noteVal} onChange={e=>onNoteChange(e.target.value)} onBlur={saveNote} aria-label={t('dayEditor.notes.ariaLabel')}/>
          <button type="button" className="day-note-save" aria-label={t('dayEditor.notes.saveAriaLabel')} onClick={saveNote}>
            <IcoCheck size={18} aria-hidden="true"/>
          </button>
        </div>
      </div>
    </div>
  );
}


// The Billings/Sensiplan mucus ladder is MUCUS_TYPES' own order (symptoms.jsx): dry -> moist -> sticky
// -> creamy -> eggwhite, least to most fertile. Deriving the rung from that array rather than
// re-listing the ids here means a rung added there cannot silently render at the wrong height.
const mucusRung = id => MUCUS_TYPES.findIndex(m => m.id === id);
const MUCUS_LANE_H = 22;
const MUCUS_LANE_INSET = 6;
// Radius and opacity both climb with the rung, so the lane survives greyscale printing (`mono`)
// where an opacity ramp alone can flatten. Peak mucus additionally gets an outer ring — it is the
// one rung that carries a Sensiplan meaning of its own (the peak-day rule the coverline is
// cross-checked against), so it must be findable at a glance, not merely darkest.
// One entry per MUCUS_TYPES rung. moist (2026-12-05) slots between dry and sticky; the others keep their values.
const MUCUS_MARK = [
  { r: 2,   opacity: 0.30 },
  { r: 2.3, opacity: 0.40 },
  { r: 2.6, opacity: 0.50 },
  { r: 3.2, opacity: 0.72 },
  { r: 3.8, opacity: 1 },
];

function BBTChart({days, start, end, mono=false}){
  const reads=[];
  const mucusReads=[];
  let d=start;
  while(d<end){
    const dd=days[d];
    const dayNum=diff(start,d)+1;
    if(dd&&dd.bbt!=null){
      const disturbed=!!((dd.disturbances&&dd.disturbances.length)||dd.hormonalContraception);
      reads.push({date:d, day:dayNum, temp:dd.bbt, disturbed});
    }
    // The mucus lane is INDEPENDENT of the temperature series on purpose: Sensiplan is
    // symptothermal, and a day she observed mucus but took no temperature is still an observation
    // the chart should show. Gating it on `dd.bbt!=null` would hide exactly the days a user who
    // forgot the thermometer most wants back.
    const rung=dd&&typeof dd.mucus==='string' ? mucusRung(dd.mucus) : -1;
    if(rung>=0) mucusReads.push({day:dayNum, rung});
    d=addISO(d,1);
  }
  if(reads.length<3){
    return <div style={{fontSize:12,color:mono?'#555':'var(--text-dim)',padding:'12px 0',textAlign:'center'}}>
      {t('bbtChart.empty.text')}
    </div>;
  }
  const shift=detectThermalShift(days,start,end);
  const cover=shift?shift.coverline:null;
  // The six (or fewer) clean readings the coverline was taken as the MAXIMUM of. Drawing them is
  // what makes the coverline self-explanatory: before this, a dashed line appeared at a height
  // nothing on screen accounted for. `baselineDates` comes from detectThermalShift itself rather
  // than being re-derived here, so the band can never disagree with the rule that set the line.
  const baselineDays=shift&&shift.baselineDates ? shift.baselineDates.map(iso=>diff(start,iso)+1) : [];
  const temps=reads.map(r=>r.temp);
  let lo=Math.min(...temps, cover??99), hi=Math.max(...temps, cover??-99);
  lo=Math.floor((lo-0.1)*10)/10; hi=Math.ceil((hi+0.1)*10)/10;
  if(hi-lo<0.6){const mid=(hi+lo)/2;lo=mid-0.3;hi=mid+0.3;}
  const maxDay=Math.max(...reads.map(r=>r.day), ...mucusReads.map(r=>r.day), 14);
  const laneH=mucusReads.length?MUCUS_LANE_H:0;
  const W=340,H=190+laneH,padL=34,padR=10,padT=14,padB=22;
  // Everything below the plot — the mucus lane, then the day labels — lives inside `plotB`, so the
  // temperature geometry is unchanged when no mucus is logged.
  const plotB=padB+laneH;
  const x=day=>padL+(day-1)/(maxDay-1)*(W-padL-padR);
  const y=t=>padT+(hi-t)/(hi-lo)*(H-padT-plotB);
  // Lane geometry: MUCUS_LANE_INSET keeps the largest mark (peak, radius + its ring) inside the
  // lane at both ends, so a rung can never overlap the day labels below or the plot above.
  const laneBottom=H-padB;
  const laneY=laneBottom-MUCUS_LANE_H/2;
  const mucusY=rung=>laneBottom-MUCUS_LANE_INSET-(rung/(MUCUS_MARK.length-1))*(MUCUS_LANE_H-2*MUCUS_LANE_INSET);
  const cLine = mono?'#000':'var(--signal)';
  const cBase = mono?'#888':'var(--text-dim)';
  const cGrid = mono?'#ddd':'var(--line)';
  const cWarn = mono?'#000':'var(--warning)';
  const cBand = mono?'#f0f0f0':'var(--line)';
  const txt   = mono?'#555':'var(--text-dim)';
  const yticks=[]; for(let tv=lo; tv<=hi+1e-9; tv+=0.2) yticks.push(Math.round(tv*10)/10);
  // connect consecutive logged readings
  const pts=reads.map(r=>`${x(r.day)},${y(r.temp)}`).join(' ');
  const firstHighDay = shift ? diff(start, shift.firstHigh)+1 : null;
  const peakMucusDay = mucusReads.filter(r=>r.rung===MUCUS_MARK.length-1).map(r=>r.day).pop() ?? null;
  const ariaSummary = t('bbtChart.aria.summary', { count: reads.length }) +
    (shift ? t('bbtChart.aria.shiftConfirmed', { day: firstHighDay, cover: toLocaleDigits(cover.toFixed(1)) }) : t('bbtChart.aria.shiftPending')) +
    (mucusReads.length ? t('bbtChart.aria.mucusTrack', { count: mucusReads.length }) : '') +
    (peakMucusDay!=null ? t('bbtChart.aria.mucusPeak', { day: peakMucusDay }) : '');
  return (
    // direction:ltr: the coordinates and text-anchors are written left to right; in an RTL page Chromium
    // resolves start/end by direction, which clipped «خط پوشش» and «روز N» at the right edge.
    <svg viewBox={`0 0 ${W} ${H}`} width="100%" style={{display:'block', direction:'ltr'}} role="img" aria-label={ariaSummary}>
      <title>{ariaSummary}</title>
      {/* baseline band — drawn FIRST so gridlines, the coverline and every point sit on top of it */}
      {baselineDays.length>0 && (
        <g>
          <rect x={x(Math.min(...baselineDays))} y={padT}
                width={Math.max(x(Math.max(...baselineDays))-x(Math.min(...baselineDays)), 1)}
                height={H-padT-plotB} fill={cBand} opacity={mono?1:0.5}/>
          <text x={x(Math.min(...baselineDays))} y={padT-4} fontSize="7.5" fill={txt}>
            {t('bbtChart.chart.baselineLabel', { count: baselineDays.length })}
          </text>
        </g>
      )}
      {yticks.map((tv,i)=>(
        <g key={i}>
          <line x1={padL} y1={y(tv)} x2={W-padR} y2={y(tv)} stroke={cGrid} strokeWidth="1"/>
          <text x={padL-4} y={y(tv)+3} textAnchor="end" fontSize="8" fill={txt} className="num">{toLocaleDigits(tv.toFixed(1))}</text>
        </g>
      ))}
      {/* coverline */}
      {cover!=null && (
        <g>
          <line x1={padL} y1={y(cover)} x2={W-padR} y2={y(cover)} stroke={cLine} strokeWidth="1.4" strokeDasharray="5 4" opacity="0.9"/>
          <text x={W-padR} y={y(cover)-4} textAnchor="end" fontSize="8" fill={cLine}>{t('bbtChart.chart.coverLabel')}</text>
        </g>
      )}
      {/* ovulation marker (day before first high reading) */}
      {firstHighDay!=null && (
        <line x1={x(firstHighDay)} y1={padT} x2={x(firstHighDay)} y2={H-plotB} stroke={cWarn} strokeWidth="1" strokeDasharray="2 3" opacity="0.7"/>
      )}
      {/* temperature line */}
      <polyline points={pts} fill="none" stroke={cBase} strokeWidth="1.6"/>
      {/* points */}
      {reads.map((r,i)=>{
        const elevated = cover!=null && firstHighDay!=null && r.day>=firstHighDay && r.temp>cover && !r.disturbed;
        return r.disturbed
          ? <g key={i}><circle cx={x(r.day)} cy={y(r.temp)} r="3.4" fill={mono?'#fff':'var(--bg)'} stroke={cBase} strokeWidth="1.3"/>
              <text x={x(r.day)} y={y(r.temp)-6} textAnchor="middle" fontSize="8" fill={txt}>{t('bbtChart.chart.disturbedMark')}</text></g>
          : <circle key={i} cx={x(r.day)} cy={y(r.temp)} r={elevated?'4':'3'} fill={elevated?cLine:cBase}/>;
      })}
      {/* mucus lane — the symptothermal half of the method. Height within the lane IS the rung. */}
      {mucusReads.length>0 && (
        <g>
          <text x={padL-4} y={laneY+3} textAnchor="end" fontSize="7.5" fill={txt}>{t('bbtChart.legend.mucus')}</text>
          {mucusReads.map((r,i)=>{
            const mark=MUCUS_MARK[r.rung];
            const cy=mucusY(r.rung);
            return (
              <g key={i}>
                <circle cx={x(r.day)} cy={cy} r={mark.r} fill={cLine} opacity={mark.opacity}/>
                {r.rung===MUCUS_MARK.length-1 && (
                  <circle cx={x(r.day)} cy={cy} r={mark.r+2} fill="none" stroke={cLine} strokeWidth="1"/>
                )}
              </g>
            );
          })}
        </g>
      )}
      <text x={padL} y={H-6} fontSize="8" fill={txt}>{t('bbtChart.axis.dayOne')}</text>
      <text x={W-padR} y={H-6} textAnchor="end" fontSize="8" fill={txt}>{t('bbtChart.axis.dayN', { day: maxDay })}</text>
    </svg>
  );
}

function pickChartCycle(a, days){
  const starts=a.starts||[];
  if(!starts.length) return null;
  const bounds=starts.map((s,i)=>({start:s, end: i<starts.length-1?starts[i+1]:addISO(todayISO(),1)}));
  for(let i=bounds.length-1;i>=0;i--){ if(detectThermalShift(days,bounds[i].start,bounds[i].end)) return bounds[i]; }
  for(let i=bounds.length-1;i>=0;i--){
    let has=false,d=bounds[i].start; while(d<bounds[i].end){ if(days[d]&&days[d].bbt!=null){has=true;break;} d=addISO(d,1);} if(has) return bounds[i];
  }
  return null;
}

// buildDrspSpanLayout / drspDayPhase / drspDayLabel / drspChartReads — 2026-07-28 fix
// (DRSP_ITEM_LEVEL_SPEC.md §12.4, superseding the same day's earlier "sampled mid-cycle block"
// fix; §12.5 for the trend charts these also feed). The report used to show ONLY the two C-PASS
// windows (onset−7…−1, onset+4…+10) as one row of 14 day-columns, which forced a choice between
// hiding the rest of the cycle or exceeding the print page width once cycles run past ~26 days.
//
// The fix is structural, not a bigger sample: keep items as ROWS (matching the actual DRSP paper
// form a clinician would recognise) and days as COLUMNS (as before), but stop trying to fit an
// entire cycle's days into ONE row of columns. Instead, chunk the full, unsampled day range into
// fixed-width blocks (14 columns each — the same width the old pre+post row already used) and
// stack them vertically. Column count per block never changes; block COUNT grows with the cycle,
// and vertical growth is exactly what print pagination already handles — unlike column growth,
// which has nowhere to go on a fixed-width page. A 60-day cycle prints as more blocks, not smaller
// text or hidden days.
//
// This also removes the days-1–3 gap the sampled version left out of scope, and the not-in-window
// vs. not-logged ambiguity is resolved even more directly than before: every calendar day between
// one onset and the next is in exactly one block, so a blank cell always means "not logged."

// buildDrspSpanLayout — pure. Computes the full day range for one perimenstrual interval
// [onset, nextOnset) — or [onset, today] when nextOnset is unknown (the most recent span, still
// open) — as 1-indexed day numbers (day 1 = onset), and chunks them into `blockSize`-wide groups.
// `L` (this interval's total length) is null while the interval is open: we don't yet know where
// its last 7 days (the premenstrual window) will fall, so drspDayPhase never returns 'pre' for an
// open interval — correctly reflecting "hasn't happened yet", not a fabricated guess.
function buildDrspSpanLayout(onset, nextOnset, today, blockSize = 14) {
  const lastDayNum = nextOnset ? diff(onset, nextOnset) - 1 : diff(onset, today) + 1;
  const dayNums = Array.from({ length: Math.max(0, lastDayNum) }, (_, i) => i + 1);
  const blocks = [];
  for (let i = 0; i < dayNums.length; i += blockSize) blocks.push(dayNums.slice(i, i + blockSize));
  const L = nextOnset ? diff(onset, nextOnset) : null;
  return { onset, nextOnset, L, dayNums, blocks };
}

// drspDayPhase — which of the report's three visual treatments a given day number gets.
// 'post' (days 4–10) and 'pre' (the interval's own last 7 days, when its length L is known) are
// the two scored C-PASS windows; everything else — days 1–3 (the bleed itself) AND day 11 through
// L−8 (the mid-cycle stretch) — is 'mid': shown, but never styled as though it contributes to a
// C-PASS pass/fail dimension, since it isn't part of the scoring, only supplementary evidence.
function drspDayPhase(dayNum, L) {
  if (dayNum >= 4 && dayNum <= 10) return 'post';
  if (L != null && dayNum > 10 && dayNum >= L - 7) return 'pre';
  return 'mid';
}

// drspDayLabel — column header text. 'post'/'pre' keep the pre-existing relative-to-onset offsets
// (+4…+10 / −7…−1) a clinician has already seen in earlier report versions; 'mid' (which now also
// covers days 1–3) uses an absolute "day N" label, since the point of showing it at all is
// orienting a clinician to a specific calendar day, not a window boundary.
function drspDayLabel(dayNum, phase, L) {
  if (phase === 'post') return '+' + toLocaleDigits(dayNum);
  if (phase === 'pre') return toLocaleDigits(dayNum - L);
  return t('drsp.coreChart.dayAxisLabel', { day: dayNum });
}

// drspChartReads — pure. The {day, rating} pairs for one item across one span's full day range,
// skipping unrated days entirely (rather than plotting a false zero) — same convention as
// BBTChart's own `reads` array, which this chart's rendering deliberately mirrors (§12.5).
function drspChartReads(days, onset, dayNums, itemN) {
  return dayNums.map(n => {
    const date = addISO(onset, n - 1);
    const rating = days[date]?.drsp?.[String(itemN)];
    return typeof rating === 'number' ? { day: n, rating } : null;
  }).filter(Boolean);
}

// DrspCoreDomainChart — full-cycle trend line for ONE core DRSP item (§12.5, added 2026-07-28;
// axis labels + threshold caption added in the 2026-07-28 polish pass — see the comment above
// DrspLegend below for why the first version shipped without them). The "آستانه C-PASS" caption
// and the "{itemLabel} — برای رسم این نمودار حداقل ۲ ثبت لازم است." fallback string — REVIEWED AND
// ADOPTED 2026-08-02, unchanged from draft (no سیکل/چرخه/پریود terminology in either).
// Reuses BBTChart's exact SVG idiom (fixed viewBox, coordinate-mapping functions, print-safe
// colours, y-axis gridlines+labels, x-axis endpoint labels, an inline label on the reference
// line) for visual AND informational parity with the report's other chart — a chart with no
// axis is not readable on its own, whatever it plots. Print-only by construction (colours are
// hardcoded, not CSS-variable-driven) since its one call site (DrspReportGrid, inside
// MedicalReport) is always the printed/exported report — same reasoning BBTChart uses its `mono`
// flag for at that call site.
//
// Why a chart at all, alongside the still-complete data grid below: the grid answers "what was
// logged," but the actual clinical question this whole feature exists to help with — does severity
// clear after the shaded postmenstrual band, or does it persist through the unshaded middle and
// into the next shaded premenstrual band — is a SHAPE question. A clinician reading a chart answers
// that in seconds; the same read from a table means mentally reconstructing a trend line from rows
// of numbers, possibly across several stacked blocks. The chart draws only the raw line and the two
// window bands — no verdict, no name for the shape, per §2.
function DrspCoreDomainChart({ days, onset, dayNums, L, itemN, itemLabel }) {
  const reads = drspChartReads(days, onset, dayNums, itemN);
  if (reads.length < 2) {
    return (
      <div style={{ fontSize: 11, color: '#888', padding: '14px 6px', textAlign: 'center' }}>
        {t('drsp.coreChart.insufficientData', { item: itemLabel })}
      </div>
    );
  }
  const maxDay = Math.max(...dayNums, 14);
  const W = 300, H = 130, padL = 22, padR = 8, padT = 10, padB = 22;
  const x = day => padL + (day - 1) / (maxDay - 1) * (W - padL - padR);
  const y = v => padT + (6 - v) / (6 - 1) * (H - padT - padB); // fixed 1–6 DRSP scale, not data-relative
  const preStart = L != null ? Math.max(1, L - 7) : null;
  const preEnd = L != null ? Math.max(1, L - 1) : null;
  const pts = reads.map(r => `${x(r.day)},${y(r.rating)}`).join(' ');
  const ariaSummary = t('drsp.coreChart.ariaSummary', { item: itemLabel, count: reads.length });
  return (
    <div>
      <div style={{ fontSize: 10, fontWeight: 600, color: '#333', marginBottom: 2 }}>{itemLabel}</div>
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" style={{ display: 'block' }} role="img" aria-label={ariaSummary}>
        <title>{ariaSummary}</title>
        {/* Postmenstrual band (days 4–10) — always shown; this window's location never depends on
            whether the next onset is known. */}
        <rect x={x(4)} y={padT} width={x(10) - x(4)} height={H - padT - padB} fill="#F0F4FF" data-band="post" data-from="4" data-to="10" />
        {/* Premenstrual band (the interval's own last 7 days) — only once L is known (closed interval). */}
        {L != null && (
          <rect x={x(preStart)} y={padT} width={x(preEnd) - x(preStart)} height={H - padT - padB} fill="#FFF7F0" data-band="pre" data-from={preStart} data-to={preEnd} />
        )}
        {/* Y-axis: fixed 1–6 DRSP scale, gridlines + numeric labels — without these the line has no
            readable value, only a shape. */}
        {[1, 2, 3, 4, 5, 6].map(v => (
          <g key={v}>
            <line x1={padL} y1={y(v)} x2={W - padR} y2={y(v)} stroke="#e8e8e8" strokeWidth="1" />
            <text x={padL - 4} y={y(v) + 3} textAnchor="end" fontSize="7.5" fill="#888" className="num">{toLocaleDigits(v)}</text>
          </g>
        ))}
        {/* C-PASS threshold reference, between ratings 3 and 4 — the same ≥4/≤3 boundary the report's
            own heading text already names; drawing and labelling it here is not a new diagnostic
            claim, just making the already-named threshold visible on the line itself. */}
        <line x1={padL} y1={y(3.5)} x2={W - padR} y2={y(3.5)} stroke="#999" strokeWidth="1" strokeDasharray="3 3" opacity="0.8" />
        <text className="drsp-chart-threshold" x={W - padR} y={y(3.5) - 3} textAnchor="end" fontSize="7" fill="#777">{t('drsp.coreChart.cpassThreshold')}</text>
        {/* X-axis: start/end day numbers, so the plotted shape is anchored to real calendar days. */}
        <text x={padL} y={H - 6} fontSize="7.5" fill="#888">{t('drsp.coreChart.dayAxisLabel', { day: dayNums[0] })}</text>
        <text x={W - padR} y={H - 6} textAnchor="end" fontSize="7.5" fill="#888">{t('drsp.coreChart.dayAxisLabel', { day: dayNums[dayNums.length - 1] })}</text>
        <polyline points={pts} fill="none" stroke="#000" strokeWidth="1.6" />
        {reads.map((r, i) => (<circle key={i} cx={x(r.day)} cy={y(r.rating)} r="2" fill="#000" />))}
      </svg>
    </div>
  );
}

// DrspLegend — a compact colour-and-scale key, rendered ONCE PER SPAN (§12.5 polish pass,
// 2026-07-28), immediately above that span's charts and grid. REVIEWED AND ADOPTED 2026-08-02
// (native-speaker + clinician pass, three rounds): چرخه -> سیکل (چرخه) for consistency; «میان‌سیکل»
// split to «میان سیکل (چرخه)». Per AGENTS.md, any future edit to these strings re-opens review.
// The first version of this feature
// explained the pre/post/mid colours and the 1–6 scale only once, in a paragraph at the very top
// of a report that can run several pages once a span needs multiple 14-day blocks — by the time a
// clinician is looking at the second or third span's charts, that explanation is pages behind.
// Repeating a small legend on every span costs little space and means each span's section is
// self-sufficient on whatever page it lands on. Swatches use the EXACT same colours as the table
// (index.css) and chart bands above, so the two visuals read as one system, not two.
function DrspLegend() {
  const swatch = color => <span style={{ display: 'inline-block', width: 10, height: 10, borderRadius: 2, background: color, marginInlineEnd: 4, verticalAlign: 'middle' }} />;
  return (
    // `drsp-legend` and `data-phase` are read by scripts/native-parity-report-golden.mjs (2026-11-24);
    // no CSS uses them.
    <div className="drsp-legend" style={{ display: 'flex', flexWrap: 'wrap', gap: '4px 16px', fontSize: 10, color: '#555', margin: '4px 0 10px', alignItems: 'center' }}>
      <span data-phase="pre">{swatch('#FFF7F0')}{t('drsp.reportGrid.legend.pre')}</span>
      <span data-phase="post">{swatch('#F0F4FF')}{t('drsp.reportGrid.legend.post')}</span>
      <span data-phase="mid">{swatch('#F2F2F0')}{t('drsp.reportGrid.legend.mid')}</span>
      <span>{t('drsp.reportGrid.legend.scale')}</span>
    </div>
  );
}

// DrspReportGrid — per-span DRSP data grid for the clinician-facing PDF report (§7.6, phase 3;
// rebuilt 2026-07-28, §12.4/§12.5, to show the complete cycle rather than the two C-PASS windows
// alone, plus the four core-domain trend charts above it).
//
// Layout per span: the four DrspCoreDomainChart trend charts (core domains only — the same four
// canonical items DRSP_CORE_IDS already treats as load-bearing for C-PASS criterion A elsewhere in
// this feature), then one table per 14-day block of buildDrspSpanLayout's full day range. Rows =
// all 24 DRSP items (including unscored), columns = that block's day numbers, cells = 1–6 rating or
// «—». No day is ever left out of the DOM and no day is ever sampled away.
//
// C-PASS deviation note (§10a / ENGINE_SCIENCE_EXPLAINER.md §13): this grid uses fixed −7 / +4…+10
// windows as C-PASS defines them, NOT Dashtan's luteal-anchored premA — the grid must match the
// instrument a clinician will look up. The 'mid' phase (days 1–3 and 11…L−8) is NOT part of C-PASS
// and is not scored — supplementary evidence only, never styled or worded as contributing to the
// pass/fail dimensions.
//
// Decision 4 (§10): the report may name C-PASS and show raw dimension data.
//
// This section's intro paragraph — REVIEWED AND ADOPTED 2026-08-02: چرخه -> سیکل (چرخه),
// matching the terminology fix applied across the rest of the reviewed set. Per AGENTS.md, any
// future edit re-opens review.
function DrspReportGrid({ a, days, calSystem }) {
  const starts = (a.starts || []);
  if (!starts.length) return null;
  const today = todayISO();

  const CORE_CHART_ITEMS = DRSP_ITEMS.filter(i => DRSP_CORE_IDS.has(i.n));

  // Build spans: for each onset, the full day-range layout (see buildDrspSpanLayout above).
  // Only include spans where at least one day in the range has a drsp rating.
  const spans = starts.map((onset, idx) => {
    const nextOnset = starts[idx + 1] || null;
    const layout = buildDrspSpanLayout(onset, nextOnset, today);
    const hasDrsp = layout.dayNums.some(n => {
      const d = addISO(onset, n - 1);
      return days[d]?.drsp && Object.keys(days[d].drsp).length > 0;
    });
    return { onset, nextOnset, ...layout, hasDrsp, idx };
  }).filter(s => s.hasDrsp);

  if (!spans.length) return (
    <div className="med-table-heading" style={{ marginTop: 24 }}>
      {t('drsp.reportGrid.emptyHeading')}
      <div style={{ fontWeight: 400, fontSize: 11, marginTop: 4, color: '#555' }}>
        {t('drsp.reportGrid.emptyBody')}
      </div>
    </div>
  );

  // Domain ordering for row grouping: core domains first, then others. Sourced from drsp.jsx's
  // DRSP_DOMAIN_ORDER (single source of truth — this file used to keep its own identical copy;
  // deduped when groupDrspSummariesByDomain was added there for §12.3 groundwork).
  const DOMAIN_ORDER = DRSP_DOMAIN_ORDER;

  // Group items by domain for visual separation. Unscored items (domain=null) go last.
  const itemsByDomain = {};
  for (const item of DRSP_ITEMS) {
    const key = item.domain || '_unscored';
    if (!itemsByDomain[key]) itemsByDomain[key] = [];
    itemsByDomain[key].push(item);
  }
  const domainGroups = [
    ...DOMAIN_ORDER.filter(d => itemsByDomain[d]).map(d => ({ key: d, items: itemsByDomain[d] })),
    ...(itemsByDomain['_unscored'] ? [{ key: '_unscored', items: itemsByDomain['_unscored'] }] : []),
  ];

  return (
    <>
      <div className="med-table-heading" style={{ marginTop: 24 }}>
        {t('drsp.reportGrid.introHeading')}
      </div>
      <div style={{ fontSize: 11, color: '#555', lineHeight: 1.7, marginBottom: 12 }}>
        {t('drsp.reportGrid.introBody')}
      </div>

      {spans.slice(-4).reverse().map(({ onset, nextOnset, L, dayNums, blocks }) => {
        const inProgress = nextOnset === null;
        return (
        <div key={onset} className="drsp-report-span" style={{ marginBottom: 28 }}>
          <div className="drsp-report-span-title">
            {t('drsp.reportGrid.spanTitle', { date: fmtDate(onset, calSystem, { withYear: true }) })}
            {inProgress && (
              <span className="drsp-report-inprogress-badge">{t('drsp.reportGrid.inProgressBadge')}</span>
            )}
          </div>

          <DrspLegend/>

          {/* Four core-domain trend charts (§12.5) — the headline visual, above the detailed grid. */}
          <div className="drsp-chart-grid">
            {CORE_CHART_ITEMS.map(item => (
              <div key={item.n} className="med-card">
                <DrspCoreDomainChart days={days} onset={onset} dayNums={dayNums} L={L} itemN={item.n} itemLabel={t(item.labelKey)} />
              </div>
            ))}
          </div>

          {/* The complete, unsampled data grid, stacked in fixed-width 14-day blocks. Each block is
              wrapped in the same bordered/rounded card style as the chart boxes above (§12.5 polish
              pass) so the two visuals read as one document instead of a chart bolted onto a table. */}
          {/* NOTE (2026-09-20): the block below carries NO `overflowX:'auto'`, and must not get
              one back. This grid renders only inside `.print-only`, i.e. only ever onto paper,
              where a scroll container shows just its scrolled-visible part and can stop the
              document paginating — it was the inline half of the "iPhone prints one page" bug,
              and an inline style beats any print rule that lacks `!important`. index.css carries
              a matching guard, and test/print-pagination.test.js (P3) fails if it returns. The
              blocks are already capped at 14 day-columns, so each table fits A4 portrait without
              needing to scroll. */}
          {blocks.map((block, blockIdx) => (
            <div key={blockIdx} className="med-card drsp-report-block">
              <div className="drsp-report-block-title">
                {t('drsp.reportGrid.blockTitle', { from: block[0], to: block[block.length - 1] })}
              </div>
              <table className="med-table drsp-report-table">
                <thead>
                  <tr>
                    <th className="drsp-report-item-col">{t('drsp.reportGrid.itemColHeader')}</th>
                    <th className="drsp-report-domain-col">{t('drsp.reportGrid.domainColHeader')}</th>
                    {block.map(n => {
                      const phase = drspDayPhase(n, L);
                      return (
                        <th key={n} className={'drsp-report-day-col drsp-report-' + phase}>
                          {drspDayLabel(n, phase, L)}
                        </th>
                      );
                    })}
                  </tr>
                </thead>
                <tbody>
                  {domainGroups.map(({ key, items }) => (
                    items.map((item, itemIdx) => {
                      const isFirstInDomain = itemIdx === 0;
                      const domainLabel = key === '_unscored'
                        ? t('drsp.reportGrid.unscoredDomainLabel')
                        : (DRSP_DOMAIN_LABEL_KEYS[key] ? t(DRSP_DOMAIN_LABEL_KEYS[key]) : key);
                      return (
                        <tr key={item.n}
                          className={'drsp-report-row'
                            + (!item.scored ? ' drsp-report-unscored' : '')
                            + (isFirstInDomain ? ' drsp-report-domain-start' : '')}>
                          <td className="drsp-report-item-col">
                            <span className="drsp-report-item-label">{t(item.labelKey)}</span>
                            {!item.scored && <span className="drsp-report-unscored-note">{t('drsp.reportGrid.unscoredNote')}</span>}
                          </td>
                          <td className="drsp-report-domain-col">
                            {isFirstInDomain ? domainLabel : ''}
                          </td>
                          {block.map(n => {
                            const phase = drspDayPhase(n, L);
                            const date = addISO(onset, n - 1);
                            const rating = days[date]?.drsp?.[String(item.n)];
                            const hasRating = typeof rating === 'number';
                            // Highlight semantics differ by phase: 'pre' flags severity (≥4, dim 1/2
                            // threshold); 'post' flags clearance (≤3, muted) vs. no-clearance (≥4,
                            // flagged); 'mid' (incl. the old bleed days) uses its OWN elevated class,
                            // deliberately never drsp-report-threshold, since this phase is not part
                            // of C-PASS scoring and must never look like it is.
                            let extra = '';
                            if (phase === 'pre') extra = hasRating && rating >= 4 ? ' drsp-report-threshold' : '';
                            else if (phase === 'post') extra = hasRating ? (rating <= 3 ? ' drsp-report-clear' : (rating >= 4 ? ' drsp-report-threshold' : '')) : '';
                            else extra = hasRating && rating >= 4 ? ' drsp-report-mid-elevated' : '';
                            return (
                              <td key={n} className={'drsp-report-day-col drsp-report-' + phase + extra}>
                                {hasRating ? toLocaleDigits(rating) : '—'}
                              </td>
                            );
                          })}
                        </tr>
                      );
                    })
                  ))}
                </tbody>
              </table>
            </div>
          ))}
        </div>
        );
      })}
    </>
  );
}

// 2026-10-02 — PBAC and MRS lived only on the patient's phone; the doctor's PDF said nothing about
// either (gynecologist case review, cases 3, 5 and 6). Both read data the report already receives
// in decoy-safe form: PBAC from `a` (analyze() runs on displayDays), MRS from App.jsx's
// displayMrsAssessments. Subscale sums only — never item scores, so MRS item 8 (sexual problems)
// is not readable from the printout.
const REPORT_NOTE_STYLE = { fontSize: 11, color: '#555', lineHeight: 1.7, margin: '4px 0 10px' };
const PBAC_REPORT_PERIODS = 6;
const MRS_REPORT_ROWS = 4;
const LOG_WINDOW_CYCLES = 2;
const LOG_ROW_CAP = 45;
const PAIN_WINDOW_CYCLES = 3;

function PbacReportTable({ a, calSystem }) {
  const periods = (a.bleedEpisodes || [])
    .filter(e => e.classification === 'period' && e.pbacTotal != null)
    .slice(-PBAC_REPORT_PERIODS).reverse();
  if (!periods.length) return null;
  return (
    <>
      <div className="med-table-heading">{t('medicalReport.pbac.heading')}</div>
      <div className="med-card">
      <table className="med-table med-table-pbac">
        <thead>
          <tr>
            <th>{t('medicalReport.pbac.periodStart')}</th>
            <th>{t('medicalReport.pbac.score')}</th>
            <th>{t('medicalReport.pbac.reached')}</th>
          </tr>
        </thead>
        <tbody>
          {periods.map(e => (
            <tr key={e.start}>
              <td className="num">{fmtDate(e.start, calSystem, { withYear: true })}</td>
              <td className="num">{toLocaleDigits(e.pbacTotal)}</td>
              <td>{e.pbacTotal >= PBAC_MENORRHAGIA_THRESHOLD ? t('medicalReport.pbac.yes') : t('medicalReport.pbac.no')}</td>
            </tr>
          ))}
        </tbody>
      </table>
      </div>
      <div style={REPORT_NOTE_STYLE}>{t('medicalReport.pbac.note')}</div>
    </>
  );
}

function MrsReportTable({ assessments, calSystem }) {
  const rows = [...(assessments || [])]
    .filter(x => x && x.date)
    .sort((x, y) => (x.date < y.date ? 1 : x.date > y.date ? -1 : 0))
    .slice(0, MRS_REPORT_ROWS);
  if (!rows.length) return null;
  return (
    <>
      <div className="med-table-heading">{t('insights.mrs.title')}</div>
      <div className="med-card">
      <table className="med-table med-table-mrs">
        <thead>
          <tr>
            <th>{t('medicalReport.mrs.date')}</th>
            <th>{t('medicalReport.mrs.somatic')}</th>
            <th>{t('medicalReport.mrs.psychological')}</th>
            <th>{t('medicalReport.mrs.urogenital')}</th>
            <th>{t('medicalReport.mrs.total')}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(r => {
            const s = mrsScoreFor(r.items);
            return (
              <tr key={r.id || r.date}>
                <td className="num">{fmtDate(r.date, calSystem, { withYear: true })}</td>
                <td className="num">{toLocaleDigits(s.somatic)}</td>
                <td className="num">{toLocaleDigits(s.psychological)}</td>
                <td className="num">{toLocaleDigits(s.urogenital)}</td>
                <td className="num">{toLocaleDigits(s.total)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      </div>
    </>
  );
}

// 2026-10-02 (shorter report): the DRSP section was the daily grid only — nine pages for four
// cycles, with no C-PASS result anywhere in it. This one table is now what `drsp` prints; the grid
// needs the separate `drspDetail` opt-in. Silent when no item has been evaluated yet (which is also
// the decoy view, where drsp is stripped), so it never prints a page of "not enough data".
function DrspSummaryTable({ drspItems }) {
  const rows = summarizeDrspItems(drspItems).filter(s => s.domain);
  if (!rows.some(s => s.state !== 'insufficient')) return null;
  const resultText = s => (
    s.state === 'pattern' ? t('medicalReport.drspSummary.pattern', { passed: s.passed, evaluated: s.evaluated, count: s.evaluated })
      : s.state === 'persistent' ? t('medicalReport.drspSummary.persistent', { persistent: s.persistent, evaluated: s.evaluated, count: s.evaluated })
        : s.state === 'no-pattern' ? t('medicalReport.drspSummary.noPattern', { evaluated: s.evaluated, count: s.evaluated })
          : t('medicalReport.drspSummary.insufficient')
  );
  return (
    <>
      <div className="med-table-heading">{t('medicalReport.drspSummary.heading')}</div>
      <div className="med-card">
      <table className="med-table med-table-drsp-summary">
        <thead>
          <tr>
            <th>{t('drsp.reportGrid.itemColHeader')}</th>
            <th>{t('drsp.reportGrid.domainColHeader')}</th>
            <th>{t('medicalReport.drspSummary.result')}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(s => (
            <tr key={s.n}>
              <td>{t(s.labelKey)}</td>
              <td>{t(DRSP_DOMAIN_LABEL_KEYS[s.domain])}</td>
              <td>{resultText(s)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      </div>
      <div style={REPORT_NOTE_STYLE}>{t('medicalReport.drspSummary.note')}</div>
    </>
  );
}

function MedicalReport({a, days, calSystem, reportInclude, drspEnabled, mrsAssessments}){
  const todayDate = fmtDate(todayISO(), calSystem, { withYear: true });
  // Sexual-activity is excluded from the report unless the user explicitly opted it in (privacy).
  const includeSex = !!(reportInclude && reportInclude.sex);
  // Get the 45 most recently logged days with clinical data. A sex-only day is included only when
  // the sex column is on (otherwise it would render an all-dashes row for hidden data).
  // 2026-10-02 (shorter report — the gynecologist review said one to two pages): the log covers the
  // last two cycles, and when the BBT chart is printed a temperature-only day is left out, because
  // the chart already draws it. Both omissions are stated under the table.
  const chartCycle = pickChartCycle(a, days);
  const hasNonBbtEntry = e => !!(e.flow || e.lh || e.symptoms?.length || e.pmsSymptoms?.length || e.postSymptoms?.length || (includeSex && e.sex?.happened));
  const reportStarts = a.starts || [];
  const logFrom = reportStarts.length >= LOG_WINDOW_CYCLES ? reportStarts[reportStarts.length - LOG_WINDOW_CYCLES] : '';
  const allDates = Object.keys(days).sort().reverse();
  const loggedDates = allDates.filter(d => days[d] && (hasNonBbtEntry(days[d]) || days[d].bbt));
  const windowDates = loggedDates.filter(d => d >= logFrom);
  const recentLogs = windowDates.filter(d => hasNonBbtEntry(days[d]) || !chartCycle).slice(0, LOG_ROW_CAP);
  const omittedBbtOnly = !!chartCycle && windowDates.some(d => !hasNonBbtEntry(days[d]));
  const olderLogsOmitted = windowDates.length < loggedDates.length;
  
  const getSympLabelKey = id => [...SYMPTOMS, ...SYMPTOMS_PERIOD, ...SYMPTOMS_PMS, ...SYMPTOMS_POSTPERIOD].find(s => s.id === id)?.labelKey;
  const getSympLabel = id => { const k = getSympLabelKey(id); return k ? t(k) : ''; };

  return (
    <div className="med-report">
      <div className="med-header">
        <div className="med-title">{t('medicalReport.header.title')}</div>
        <div className="med-meta">{t('medicalReport.header.meta', { date: todayDate })}</div>
        {/* Verbatim reuse of the already-reviewed DRSP-section disclaimer (line ~3210, shipped
            2026-08-02) — not new copy, so it doesn't reopen the clinical-copy review question.
            Added here because the report-wide header had no non-diagnostic disclaimer at all,
            only the DRSP sub-section did. */}
        <div className="med-meta">{t('medicalReport.header.disclaimer')}</div>
      </div>

      <div className="med-grid">
        {/* «—» when the engine is still on its 28/5 starting defaults: a clinician reads the tile as
            her own average (2026-10-03, case 17 — seven months postpartum, no cycle yet). */}
        <div className="med-stat"><div className="med-stat-v num">{a.cycleLengthMeasured===false?'—':toLocaleDigits(a.cycleLength)}</div><div className="med-stat-l">{t('medicalReport.stat.avgCycleLength')}</div></div>
        <div className="med-stat"><div className="med-stat-v num">{a.periodLengthMeasured===false?'—':toLocaleDigits(a.periodLength)}</div><div className="med-stat-l">{t('medicalReport.stat.avgPeriodLength')}</div></div>
        <div className="med-stat"><div className="med-stat-v">{regularityLabel(a.regularity)}</div><div className="med-stat-l">{t('medicalReport.stat.regularityStatus')}</div></div>
        <div className="med-stat"><div className="med-stat-v num">{toLocaleDigits((a.cycleHistory||[]).filter(c=>c.cycleLen).length)}</div><div className="med-stat-l">{t('medicalReport.stat.recordedCycles')}</div></div>
      </div>

      {(() => {
        // Ovulation tile: confirmed shifts over cycles with ENOUGH temperature data (engine's
        // ovulationEvaluation). It used to divide by every cycle, so a user who never logged a
        // temperature read «۰ / ۶» — an anovulation-shaped number built from no data (2026-09-29).
        const ovEval=a.ovulationEvaluation||{evaluated:0,confirmed:0};
        const hasBbtEvidence=ovEval.evaluated>0;
        const intervals=(a.cycleHistory||[]).map(c=>c.cycleLen).filter(Boolean);
        const range=intervals.length?`${toLocaleDigits(Math.min(...intervals))}–${toLocaleDigits(Math.max(...intervals))}`:'-';
        return (
          <>
            <div className="med-grid">
              <div className="med-stat"><div className="med-stat-v num">{hasBbtEvidence?`${toLocaleDigits(ovEval.confirmed)} / ${toLocaleDigits(ovEval.evaluated)}`:'—'}</div><div className="med-stat-l">{t('medicalReport.stat.confirmedOvulations')}</div></div>
              {/* Measured luteal length only. This tile used to print the population default
                  (12) under «طول فاز لوتئال محاسباتی» when nothing had been measured, which a
                  clinician reads as her own value. No luteal observation => «—» (2026-09-29). */}
              <div className="med-stat"><div className="med-stat-v num">{a.reportLuteal?.samples>0?<>{toLocaleDigits(a.reportLuteal.avg)}<span style={{fontSize:'0.55em',fontWeight:400}}>{t('medicalReport.stat.samplesSuffix', {n: a.reportLuteal.samples, count: a.reportLuteal.samples})}</span></>:'—'}</div><div className="med-stat-l">{t('medicalReport.stat.lutealPhaseLength')}</div></div>
              <div className="med-stat"><div className="med-stat-v num">{range}</div><div className="med-stat-l">{t('medicalReport.stat.cycleLengthRange')}</div></div>
              <div className="med-stat"><div className="med-stat-v">{measuredIrregularity(a)?t(a.cycleLengthBand==='short'?'medicalReport.stat.frequent':a.cycleLengthBand==='long'?'medicalReport.stat.infrequent':'medicalReport.stat.irregular'):t('medicalReport.stat.normalRange')}</div><div className="med-stat-l">{t('medicalReport.stat.regularityPattern')}</div></div>
            </div>
            {/* measuredIrregularity, not the raw flag (2026-12-16): the alert below states the cycles had
                "high variance", which her onboarding answer alone never measured. */}
            {(measuredIrregularity(a) || a.perimenopauseEarlySignal || a.perimenopauseLateSignal) && (() => {
              // 2026-09-29: the developmental note used to reassure about irregularity while the
              // girl's actual complaint was heavy bleeding, and to call a 54-day cycle normal
              // (ACOG: 21-45). For a woman in the menopausal transition the generic irregularity
              // text said nothing a clinician could use; the transition signal now names itself.
              if(a.isHighlyIrregular && a.developmentallyNormal){
                const outOfRange=intervals.some(l=>l<ADOLESCENT_CYCLE_MIN_DAYS||l>ADOLESCENT_CYCLE_MAX_DAYS);
                return (
                  <div className="med-alert">
                    <b>{t('medicalReport.alert.developmentalLabel')}</b>
                    {/* Heavy bleeding leads when present: it is the finding to act on, and the
                        reassurance about irregularity must not bury it (2026-09-30). */}
                    {a.pbacMenorrhagiaSignal ? <> {t('medicalReport.alert.developmentalHeavyBleeding')}</> : null}
                    {' '}{t('medicalReport.alert.developmentalText')}
                    {outOfRange ? <> {t('medicalReport.alert.developmentalOutOfRange', {min: ADOLESCENT_CYCLE_MIN_DAYS, max: ADOLESCENT_CYCLE_MAX_DAYS})}</> : null}
                  </div>
                );
              }
              const body = a.perimenopauseEarlySignal ? t('medicalReport.alert.perimenopauseEarlyText')
                : a.perimenopauseLateSignal ? t('medicalReport.alert.perimenopauseLateText')
                : a.cycleLengthBand==='short' ? t('medicalReport.alert.frequentText')
                : a.cycleLengthBand==='long' ? t('medicalReport.alert.infrequentText')
                : hasBbtEvidence ? t('medicalReport.alert.irregularText') : t('medicalReport.alert.irregularTextNoBbt');
              return <div className="med-alert"><b>{t('medicalReport.alert.irregularLabel')}</b> {body}</div>;
            })()}
            {/* 2026-10-02: the engine's no-period finding reached the patient and her Visit Brief
                but not this report, where 118 days showed only as a «در جریان» row to subtract by
                hand (gynecologist case review, case 7). */}
            {a.noPeriodNote && (
              <div className="med-alert"><b>{t('medicalReport.alert.irregularLabel')}</b> {t('medicalReport.alert.noPeriodText', { days: a.noPeriodNote.daysSince, count: a.noPeriodNote.daysSince })}</div>
            )}
            {(() => {
              const cyc=pickChartCycle(a,days);
              if(!cyc) return null;
              return (
                <>
                  <div className="med-table-heading">{t('medicalReport.chart.heading')}</div>
                  <div className="med-card">
                    <BBTChart days={days} start={cyc.start} end={cyc.end} mono={true}/>
                  </div>
                </>
              );
            })()}
          </>
        );
      })()}

      <div className="med-table-heading">{t('medicalReport.history.heading')}</div>
      <div className="med-card">
      <table className="med-table">
        <thead>
          <tr>
            <th>{t('medicalReport.history.startDate')}</th>
            <th>{t('medicalReport.history.cycleLength')}</th>
            <th>{t('medicalReport.history.periodLength')}</th>
          </tr>
        </thead>
        <tbody>
          {cycleRowsFromStarts(a.starts, a.lens).map((c, idx, rows) => ({ ...c, next: rows[idx + 1]?.start })).slice(-6).reverse().map((c, i) => {
            // Bleeding after birth is not a period: the row says so instead of «در جریان» (2026-10-03, case 17).
            const postpartumBleed = (a.bleedEpisodes||[]).some(e => e.start === c.start && e.reason === 'postpartum-lochia');
            // The bleed that ended a pregnancy, and the interval that WAS the pregnancy, are named rather
            // than printed as a period and a cycle (2026-10-04, survey case 22).
            const endBleeds = a.pregnancyEndBleedStarts || [];
            const cycleCell = postpartumBleed ? t('medicalReport.history.postpartumBleed')
              : endBleeds.includes(c.start) ? t('medicalReport.history.pregnancyEndBleed')
              : endBleeds.includes(c.next) ? t('medicalReport.history.pregnancy')
              : c.cycleLen!=null ? toLocaleDigits(c.cycleLen) : t('medicalReport.history.inProgress');
            return (
              <tr key={i}>
                <td className="num">{fmtDate(c.start,calSystem,{withYear:true})}</td>
                <td className="num">{cycleCell}</td>
                <td className="num">{c.periodLen!=null ? toLocaleDigits(c.periodLen) : '-'}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      </div>

      <PbacReportTable a={a} calSystem={calSystem} />
      <MrsReportTable assessments={mrsAssessments} calSystem={calSystem} />

      <div className="med-table-heading">{t('medicalReport.dailyLog.heading')}</div>
      <div className="med-card">
      <table className="med-table">
        <thead>
          <tr>
            <th>{t('medicalReport.dailyLog.date')}</th>
            <th>{t('medicalReport.dailyLog.cycleDay')}</th>
            <th>{t('medicalReport.dailyLog.bleedStatus')}</th>
            <th>{t('medicalReport.dailyLog.bbt')}</th>
            <th>{t('medicalReport.dailyLog.lh')}</th>
            <th>{t('medicalReport.dailyLog.symptoms')}</th>
            {includeSex && <th>{t('medicalReport.dailyLog.sexActivity')}</th>}
          </tr>
        </thead>
        <tbody>
          {recentLogs.map(iso => {
            const d = days[iso];
            let cycleDay = '-';
            for (let i = a.starts.length - 1; i >= 0; i--) {
              if (iso >= a.starts[i]) { cycleDay = diff(a.starts[i], iso) + 1; break; }
            }
            const flowMap = { spotting: t('flow.label.spotting'), light: t('flow.label.light'), medium: t('flow.label.medium'), heavy: t('flow.label.heavy') };
            const lhMap = { negative: t('lhPicker.result.negative'), positive: t('lhPicker.result.positive'), peak: t('medicalReport.lhLabel.peak') };
            // Pool every symptom field, canonicalize + dedupe, no phase tag (the report lists
            // what was felt; cycle-day is its own column — "after period" is not a category).
            const lvlOf = id => { const s=d.sympLevels||{}; if(s[id]!=null) return s[id]; for(const k in s){ if(canonSym(k)===id) return s[k]; } return null; };
            const seenSymp = new Set();
            const sympString = [...(d.symptoms||[]), ...(d.pmsSymptoms||[]), ...(d.postSymptoms||[])]
              .map(id => canonSym(id))
              .filter(id => { if(seenSymp.has(id)) return false; seenSymp.add(id); return true; })
              .map(id => { const label = getSympLabel(id); if(!label) return '';
                const level = lvlOf(id); const levelText = level === 1 ? t('medicalReport.symptomSeverity.mild') : level === 3 ? t('medicalReport.symptomSeverity.severe') : '';
                return label + levelText; })
              .filter(Boolean).join(t('medicalReport.symptomList.separator'));
            
            return (
              <tr key={iso}>
                <td className="num">{fmtDate(iso,calSystem)}</td>
                <td className="num">{toLocaleDigits(cycleDay)}</td>
                <td>{d.flow ? flowMap[d.flow] : '-'}</td>
                <td className="num" style={{direction: 'ltr'}}>{d.bbt ? toLocaleDigits(d.bbt) : '-'}</td>
                <td>{d.lh ? lhMap[d.lh] : '-'}</td>
                <td>{sympString || '-'}</td>
                {includeSex && <td>{d.sex?.happened ? (t('medicalReport.sex.logged')+(d.sex.protected===true?t('medicalReport.sex.protected'):d.sex.protected===false?t('medicalReport.sex.unprotected'):'')) : '-'}</td>}
              </tr>
            );
          })}
        </tbody>
      </table>
      </div>
      {olderLogsOmitted && <div style={REPORT_NOTE_STYLE}>{t('medicalReport.dailyLog.windowNote')}</div>}
      {omittedBbtOnly && <div style={REPORT_NOTE_STYLE}>{t('medicalReport.dailyLog.bbtOnlyNote')}</div>}

      {/* DRSP perimenstrual grid — phase 3. Rendered when drspEnabled AND user opted the
          field into the report (reportInclude.drsp). Addressed to the clinician; may name
          C-PASS and show raw dimension data (decision 4, §10). Phase 4 adds dimension columns;
          this phase ships the raw 1–6 day grid first as the spec requires. */}
      {drspEnabled && !!(reportInclude && reportInclude.drsp) && (
        <>
          <DrspSummaryTable drspItems={a.drspItems} />
          {!!reportInclude.drspDetail && <DrspReportGrid a={a} days={days} calSystem={calSystem} />}
        </>
      )}

      {/* Structured pain log — only rendered when there is at least one pain entry */}
      {(()=>{
        const painDays=Object.keys(days).sort().filter(iso=>days[iso]?.pain&&Object.keys(days[iso].pain).length>0);
        // 2026-10-02 (shorter report): the last three cycles of pain entries; older ones are stated.
        const painFrom=(a.starts||[]).length>=PAIN_WINDOW_CYCLES ? a.starts[a.starts.length-PAIN_WINDOW_CYCLES] : '';
        const recentPain=painDays.filter(iso=>iso>=painFrom);
        const olderPainOmitted=recentPain.length<painDays.length;
        if(!recentPain.length) return null;
        const sideLabel={'left':t('pain.side.left'),'right':t('pain.side.right'),'center':t('pain.side.center'),'unsure':t('pain.side.unsure')};
        const locLabel={'upper_abdomen':t('pain.location.upper_abdomen'),'lower_abdomen':t('pain.location.lower_abdomen'),'pelvic':t('pain.location.pelvic'),'lower_back':t('medicalReport.painLocation.lowerBack')};
        const sevLabel={1:t('pain.severity.1'),2:t('pain.severity.2'),3:t('pain.severity.3')};
        const durLabel={'brief':t('pain.duration.brief'),'hours':t('pain.duration.hours'),'all_day':t('pain.duration.all_day')};
        const reliefLabel={'not_taken':t('pain.relief.not_taken'),'helped':t('pain.relief.helped'),'not_helped':t('pain.relief.not_helped')};
        const impactLabel={'none':t('pain.impact.none'),'limited':t('pain.impact.limited'),'stopped':t('pain.impact.stopped')};
        return (
          <>
            <div className="med-table-heading">{t('medicalReport.pain.heading')}</div>
            <div className="med-card">
            <table className="med-table">
              <thead>
                <tr>
                  <th>{t('medicalReport.dailyLog.date')}</th>
                  <th>{t('medicalReport.dailyLog.cycleDay')}</th>
                  <th>{t('painCard.side.label')}</th>
                  <th>{t('medicalReport.pain.location')}</th>
                  <th>{t('medicalReport.pain.severity')}</th>
                  <th>{t('medicalReport.pain.duration')}</th>
                  <th>{t('medicalReport.pain.relief')}</th>
                  <th>{t('medicalReport.pain.impact')}</th>
                  <th>{t('medicalReport.pain.note')}</th>
                </tr>
              </thead>
              <tbody>
                {recentPain.slice(-30).reverse().map(iso=>{
                  const p=days[iso].pain;
                  let cycleDay='-';
                  for(let i=(a.starts||[]).length-1;i>=0;i--){
                    if(iso>=a.starts[i]){cycleDay=diff(a.starts[i],iso)+1;break;}
                  }
                  return (
                    <tr key={iso}>
                      <td className="num">{fmtDate(iso,calSystem)}</td>
                      <td className="num">{toLocaleDigits(cycleDay)}</td>
                      <td>{p.side?sideLabel[p.side]||p.side:'-'}</td>
                      <td>{p.location?locLabel[p.location]||p.location:'-'}{p.radiatesToLeg&&<div style={{fontSize:11}}>{t('painCard.radiatesToLeg.label')}</div>}</td>
                      <td>{p.severity?sevLabel[p.severity]||p.severity:'-'}</td>
                      <td>{p.duration?durLabel[p.duration]||p.duration:'-'}</td>
                      <td>{p.relief?reliefLabel[p.relief]||p.relief:'-'}</td>
                      <td>{p.impact?impactLabel[p.impact]||p.impact:'-'}</td>
                      <td style={{fontSize:11,maxWidth:120,wordBreak:'break-word'}}>{p.note||'-'}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            </div>
            {olderPainOmitted && <div style={REPORT_NOTE_STYLE}>{t('medicalReport.pain.windowNote')}</div>}
          </>
        );
      })()}

      {/* The Bayesian expert-assessment table lived here until 2026-08-30. Removed with the
          expertAssessments archive: the assessment is stateless now, so the report has no
          stored records to tabulate. Nothing else in this report depended on it. */}
    </div>
  );
}

function SafetyNoteCard(){
  const n = safetyNote();
  return (
    <div style={{ marginTop: 4, marginBottom: 14, padding: '12px 14px', background: 'var(--surface-2)', border: '1px solid var(--line)', borderRadius: 8 }}>
      <div style={{ fontSize: 13, fontWeight: 500, color: 'var(--text)', marginBottom: 6 }}>{n.title}</div>
      <div style={{ fontSize: 12, color: 'var(--text-dim)', lineHeight: 1.7, marginBottom: 8 }}>{n.text}</div>
      <div style={{ fontSize: 12, color: 'var(--text-dim)', lineHeight: 1.7, marginBottom: 8 }}>{n.appFeatures}</div>
      <div style={{ fontSize: 12, color: 'var(--text)', lineHeight: 1.7 }}>{n.closing}</div>
    </div>
  );
}

// Plain-language, in-app privacy statement — mirrors PRIVACY.md at the repo root (kept in sync
// manually; that file is the canonical/external-facing copy for app-store reviewers/partners,
// this is the same content surfaced inside the app itself). Static, non-reactive: nothing here
// reads app state, since the whole point is describing what the app does NOT do with your data.
function PrivacyPolicy({ onClose }) {
  const trap = useFocusTrap(true, onClose);
  return (
    <div className="drawer-overlay" role="dialog" aria-modal="true" aria-label={t('privacyPolicy.dialog.title')} onClick={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="drawer" ref={trap}>
        <div className="drawer-handle" />
        <div className="drawer-inner">
          <div className="drawer-title">{t('privacyPolicy.dialog.title')}</div>
          <div style={{ fontSize: 13, lineHeight: 2, color: 'var(--text)' }}>
            <p style={{ fontWeight: 600, marginBottom: 10 }}>
              {t('privacyPolicy.dialog.intro')}
            </p>
            <ul style={{ paddingInlineStart: 18, margin: '0 0 14px', display: 'flex', flexDirection: 'column', gap: 8 }}>
              <li><b>{t('privacyPolicy.item.noAccount.label')}</b> — {t('privacyPolicy.item.noAccount.text')}</li>
              <li><b>{t('privacyPolicy.item.offline.label')}</b> — {t('privacyPolicy.item.offline.text')}</li>
              <li><b>{t('privacyPolicy.item.deviceOnly.label')}</b> — {t('privacyPolicy.item.deviceOnly.text')}</li>
              <li><b>{t('privacyPolicy.item.noTracking.label')}</b> — {t('privacyPolicy.item.noTracking.text')}</li>
              <li><b>{t('privacyPolicy.item.localErrors.label')}</b> — {t('privacyPolicy.item.localErrors.text')}</li>
              <li><b>{t('privacyPolicy.item.lockScreenHiding.label')}</b> — {t('privacyPolicy.item.lockScreenHiding.text')}</li>
            </ul>
            <p style={{ marginBottom: 10 }}>
              {t('privacyPolicy.dialog.backupParagraph')}
            </p>
            <p style={{ marginBottom: 10 }}>
              {t('privacyPolicy.dialog.pinParagraph')}
            </p>
            {/* 2026-12-16: the Screening tab can now keep a result, but only on her tap. The claim
                is pinned against the real behaviour by test/screening-results.test.js. */}
            <p style={{ marginBottom: 10 }}>
              {t('privacyPolicy.dialog.screeningParagraph')}
            </p>
            <div style={{ marginTop: 4, marginBottom: 14, padding: '12px 14px', background: 'var(--surface-2)', border: '1px solid var(--line)', borderRadius: 8 }}>
              <div style={{ fontSize: 13, fontWeight: 500, color: 'var(--text)', marginBottom: 6 }}>{t('privacyPolicy.pushRelay.title')}</div>
              <div style={{ fontSize: 12.5, color: 'var(--text-dim)', lineHeight: 1.9 }}>
                {t('privacyPolicy.pushRelay.body')}
              </div>
              {/* Its own paragraph and its own key, not appended to .body: this is a separate
                  disclosure (the admin-only diagnostic path, which is the ONE notification that
                  does not go through notifEngine.wrap() and so ignores hideContent), and a clause
                  that moves position between languages must be a complete key of its own. */}
              <div style={{ fontSize: 12.5, color: 'var(--text-dim)', lineHeight: 1.9, marginTop: 8 }}>
                {t('privacyPolicy.pushRelay.diagnostic')}
              </div>
            </div>
            <SafetyNoteCard/>
            <CrisisLines/>
            <p style={{ color: 'var(--text-dim)', fontSize: 12 }}>
              {t('privacyPolicy.dialog.footer')}
            </p>
          </div>
          <div style={{ height: 16 }} />
          <button className="btn btn-quiet" onClick={onClose}>{t('privacyPolicy.dialog.closeButton')}</button>
        </div>
      </div>
    </div>
  );
}

export { SmellIcon, SexHeart, CONTRACEPTION_METHODS, EMERGENCY_CONTRACEPTION_TYPES, DAY_TAB_META, EnergyFace, EnergyPicker, MucusGlyph, VisitPrepCard, PregnancyEndCard, PregnancyWarningCard, PostpartumWarningCard, DangerCheckLauncher, DISTURBANCES, chev, PHASE_LABELS, JalaliPicker, SelectableCard, ContraceptionControl, FlowDroplet, FlowPicker, notifEngine, LockScreen, useInstallPrompt, InstallBanner, generateDailyFeed, GranularSymptomGrid, PHASE_EXPLANATIONS, MICRO_INSIGHTS, microInsight, SYMPTOM_CONTEXT, SymptomContextCard, buildDoctorQuestions, MicroInsight, BBTField, MucusPicker, LhPicker, PbacCard, DischargeSelfCheck, PainSelfCheck, BleedSelfCheck, BBTGuideCard, FeverTSSGuide, PainReliefGuide, EmergencyContraceptionGuide, BirthControlComparisonGuide, SafetyNoteCard, SexControl, DayEditor, DrspCard, PainCard, BBTChart, pickChartCycle, MedicalReport, PrivacyPolicy, ShareMessage, buildDrspSpanLayout, drspDayPhase, drspDayLabel, drspChartReads, PbacScoreBar, BleedClassificationCard, GuideCard, DischargeCharacterCard };
