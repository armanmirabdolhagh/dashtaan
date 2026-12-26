import React, { useState, useRef } from 'react';
import { TOAST_ERROR } from '../lib.js';
import { fmtDate, todayISO } from '../format.js';
import { SCHEMA_VERSION, mergeDays, migrateBackup, sanitizeDays, sanitizeDeleted, sanitizeVisits } from '../engine.js';
// Digital Twin backup (2026-09-21). The 'twin' IndexedDB key — up to 90 days each of
// actionHistory and supplementHistory — was in NEITHER payload, so a restore on
// a new phone silently dropped all of it: the same failure class as enabledTabs (2026-09-12) and
// the six profile fields before it. applyTwinDecoy gates the READ, because an export taken during
// a decoy session must not carry a habit history the decoy view is hiding on screen — exactly how
// `days` is already the decoy-stripped copy in both builders below.
import { getTwinState, setTwinState, sanitizeTwinState } from '../twin-storage.js';
import { applyTwinDecoy } from '../digital-twin.js';
import { IcoBriefcase, IcoTwoSquares, IcoCalendarPlus, IcoCalendarTick, IcoChevronDown, IcoChevronLeft, IcoClipboard, IcoDocFold, IcoDown, IcoEdit, IcoLock, IcoMicroscope, IcoRefreshDown, IcoRxPad, IcoSelfCheck, IcoTrashLines, IcoUp } from '../icons.jsx';
import { useFocusTrap } from '../lib.js';
import { JalaliPicker } from '../components.jsx';
import { decryptBackup, encryptBackup, generateMedicalBrief } from '../deferredPanels.jsx';
import { IMPORTERS } from '../importers.js';
import { loadAttachmentsForExport } from '../attachments.js';
import { extractProfileFields, mergeAttachmentsFromImport } from '../backupProfile.js';
import { t } from '../i18n.js';
import { askConfirm } from '../ConfirmDialog.jsx';


// ── Encrypted-backup passphrase strength (raised 2026-09-06, index task 23) ───────────────────
//
// Was `length < 6` with no complexity rule. This gates the ONE artifact that leaves the device: a
// complete cycle history, in a threat model where its contents could be used against her, sitting
// in Telegram or a cloud drive indefinitely.
//
// MEASURED, not assumed (research pass 10 of 2026-09-04): PBKDF2-HMAC-SHA256 at the app's own
// 600k iterations runs ~17 guesses/sec on one CPU thread. At a deliberately conservative ×1000 for
// a single GPU, exhaustive search of half the keyspace:
//
//     6 digits        ~29 seconds      <- what the old minimum permitted
//     8 digits        ~48 minutes
//     6 lowercase     ~2.5 hours
//     6 alphanumeric  ~17.5 hours
//     10 lowercase    ~130 years
//
// ⚠️ THE LENGTH IS NOT THE INTERESTING PART — the KEYSPACE is. 6 digits and 6 alphanumeric are the
// same length and four orders of magnitude apart, so raising the number alone would have left the
// commonest weak case (a PIN-shaped all-digit string, which is exactly what someone primed by this
// app's own 4-digit lock will type) barely improved. Hence two rules, not one: a longer minimum AND
// a rejection of all-digit passphrases.
//
// 600000 iterations is CORRECT and must not be touched — it matches OWASP's Password Storage Cheat
// Sheet exactly. It simply cannot compensate for a small keyspace, and reading "PBKDF2 at OWASP's
// number" as sufficient protection is the inference this comment exists to block.
//
// THE COST, stated because it is real and nobody else will state it: a passphrase she cannot
// remember is a backup she cannot restore, and this app has no recovery path by design. That is a
// genuine trade against a file whose whole purpose is surviving a lost phone. 10 was chosen over 12
// for that reason, and over 8 because 8 lowercase is ~4 months at the same ×1000 estimate — thin
// for a document that may sit somewhere for years.
const BACKUP_PASSPHRASE_MIN = 10;
const ALL_DIGITS = /^[0-9\u06F0-\u06F9\u0660-\u0669]+$/;   // Latin, Persian AND Arabic-Indic digits

// Returns a t() key naming the problem, or null when the passphrase is acceptable.
// Exported for test: the rule is security-relevant and must be assertable without driving a prompt.
export function backupPassphraseProblem(passphrase) {
  const s = typeof passphrase === 'string' ? passphrase : '';
  if (s.length < BACKUP_PASSPHRASE_MIN) return 'dataTab.encrypted.pingShort';
  // Persian/Arabic-Indic digits count as digits: a user typing ۱۲۳۴۵۶۷۸۹۰ has produced exactly the
  // 10-digit keyspace this rule exists to reject, and a Latin-only /^\d+$/ would wave it through.
  if (ALL_DIGITS.test(s)) return 'dataTab.encrypted.pingAllDigits';
  return null;
}

// PassphraseDialog — the masked replacement for the two native `prompt()` calls (2026-09-07).
//
// Built on the app's OWN `.drawer` bottom sheet, the same one the import preview and the fast log
// use, rather than a new overlay: this is a pattern the app already has, and a modal sheet is the
// right container for an input. Focus-trapped and Escape-closable via `useFocusTrap`, like every
// other dialog here.
//
// THREE DECISIONS, each of which could have gone the other way:
//
// 1. EXPORT ASKS TWICE, RESTORE ASKS ONCE. A typo in an EXPORT passphrase is unrecoverable and
//    SILENT — the file encrypts fine, and she finds out months later, on the day she needs it,
//    that nothing opens it. This app has no recovery path by design. The repeat field is the only
//    thing standing between her and that, and it is the same reason `LockSettings` asks for the PIN
//    twice. Restore is a different job: she either knows the passphrase or she does not, the file
//    tells her immediately, and a second field there would be friction with nothing behind it.
// 2. NO REVEAL TOGGLE ("show passphrase"), deliberately, though it is the standard affordance and
//    genuinely helps on a phone keyboard. It would re-create the exact cleartext exposure this
//    dialog exists to remove — a control that undoes the fix on tap, in front of whoever prompted
//    her to open the app. The repeat field solves the typo problem without ever putting the
//    characters on screen, which is why decision 1 is what makes decision 2 affordable.
// 3. STRENGTH IS VALIDATED ON EXPORT ONLY. `backupPassphraseProblem` is not consulted on restore,
//    and that asymmetry is load-bearing: backups written before 2026-09-06 have weak passphrases by
//    today's rule, and they must still open. Enforcing the rule on restore would lock her out of her
//    own file to no benefit — the strength of a passphrase that already encrypted a file is not
//    something a validator can change. A test pins that absence.
//
// `dir="ltr"` on the fields, same as the PIN inputs: a passphrase is typed in whatever script she
// chooses, but the caret behaviour of an LTR field is what people expect for a secret. No
// `inputMode="numeric"` here — unlike the PIN, an all-digit passphrase is the case being rejected.
function PassphraseDialog({mode, onSubmit, onCancel}){
  const [v1,setV1]=useState('');
  const [v2,setV2]=useState('');
  const [err,setErr]=useState(null);
  const trap=useFocusTrap(true, onCancel);
  const isExport = mode==='export';
  const submit=()=>{
    if(!v1) return;                       // an empty field is not an error, it is an unfinished form
    if(isExport){
      if(v1!==v2){ setErr('dataTab.passphrase.errMismatch'); return; }
      const problem=backupPassphraseProblem(v1);
      if(problem){ setErr(problem); return; }
    }
    onSubmit(v1);
  };
  return (
    <div className="drawer-overlay" role="dialog" aria-modal="true"
      onClick={e=>{if(e.target===e.currentTarget)onCancel();}}>
      <div className="drawer" ref={trap}>
        <div className="drawer-handle"/>
        <div className="drawer-inner">
          <div className="drawer-title">{t(isExport?'dataTab.passphrase.exportTitle':'dataTab.passphrase.restoreTitle')}</div>
          <div className="drawer-sub">{t(isExport?'dataTab.passphrase.exportDesc':'dataTab.passphrase.restoreDesc')}</div>
          <input type="password" dir="ltr" autoFocus className="field" style={{width:'100%',marginBottom:10}}
            aria-label={t('dataTab.passphrase.fieldAria')}
            placeholder={t('dataTab.passphrase.placeholder')}
            value={v1} onChange={e=>{setV1(e.target.value);setErr(null);}}
            onKeyDown={e=>{if(e.key==='Enter'&&!isExport)submit();}}/>
          {isExport && (
            <input type="password" dir="ltr" className="field" style={{width:'100%',marginBottom:10}}
              aria-label={t('dataTab.passphrase.repeatAria')}
              placeholder={t('dataTab.passphrase.repeatPlaceholder')}
              value={v2} onChange={e=>{setV2(e.target.value);setErr(null);}}
              onKeyDown={e=>{if(e.key==='Enter')submit();}}/>
          )}
          {/* The rule is stated UP FRONT, not only after she trips it — being told "at least 10
              characters and not only digits" while typing is a different experience from being
              rejected once she has finished. The error line replaces it rather than stacking. */}
          <div className="note" style={{marginTop:0,marginBottom:14,lineHeight:1.8,color:err?'var(--warning)':'var(--text-dim)'}}>
            {err ? t(err) : (isExport ? t('dataTab.passphrase.rule') : t('dataTab.passphrase.restoreHint'))}
          </div>
          <button className="btn" style={{width:'100%',marginBottom:10}} onClick={submit}>
            {t(isExport?'dataTab.passphrase.exportAction':'dataTab.encrypted.restoreButton')}
          </button>
          <button className="btn btn-ghost" style={{width:'100%'}} onClick={onCancel}>
            {t('dataTab.passphrase.cancel')}
          </button>
        </div>
      </div>
    </div>
  );
}

// A single accordion row — collapsed as a plain borderless pill (title + a small inline icon on
// one line, dim subtitle on the line below, both right-aligned), expands to a solid black card.
// Matches the actual the design mockup layout — NOT a chevron-affordance list row: no chevron, no
// circular icon badge, no border. Fixed 2026-08-07 (the maintainers flagged the first pass as not matching):
// title/subtitle were `<span>`s inside one inline wrapper, so they rendered on the SAME line
// (RTL text running straight into the subtitle with no space) instead of stacking — subtitle is
// now its own block-level line, same as `.notif-info > .notif-label/.notif-desc` elsewhere in this
// app. `onNavigate` (Doctor/Test rows) skips the inline-expand behavior entirely and just calls the
// handler — those two open a dedicated full-screen archive page instead of showing content inline.
//
// Chevron: EVERY row carries one since 2026-09-23, on the same contract as the Settings
// rows (src/settingsRows.jsx) — ‹ on Doctor/Tests, which navigate to a separate screen, and ⌄ on
// every accordion row, flipping when it is open. The 2026-08-13 pass gave only the two navigating
// rows a glyph, which fixed that half of the inconsistency but left the accordions with no sign
// that they open at all. The "no chevron" mockup rule above is superseded.
// badgeSubtitle (same date): opt-in per row, not automatic — only for subtitles that are
// genuinely a short status VALUE (فعاله/غیرفعاله, ثبت‌نشده, a last-backup date), not the
// longer descriptive taglines most rows use (see each call site below for which is which).
// The lock/page glyphs are drawn inside a 24-unit grid with ~4 units of empty
// margin, so at the shared 18px row size they looked a size smaller than the edge-to-edge
// download glyph beside them. Cropping 2 units off each side brings them to the same optical
// size (2026-10-10, Figma pass). Not applied to the mockup glyphs (IcoTrashLines, IcoCalendarTick, IcoSelfCheck…), which already fill their box.
const ROW_ICON_CROP = '2 2 20 20';

function DataRow({icon, title, subtitle, badgeSubtitle, id, openRow, setOpenRow, onNavigate, danger, children}){
  const expanded = !onNavigate && openRow===id;
  const onClick = onNavigate || (()=>setOpenRow(expanded?null:id));
  return (
    <div className={'data-row' + (id ? ` data-row-${id}` : '') + (expanded?' expanded':'')+(danger?' danger':'')} data-row-id={id}>
      <button type="button" className="data-row-head" onClick={onClick} aria-expanded={onNavigate?undefined:expanded}>
        <div className="data-row-title-line">
          <span className="data-row-icon" aria-hidden="true">{icon}</span>
          <span className="data-row-title">{title}</span>
          {onNavigate
            ? <IcoChevronLeft size={16} aria-hidden="true" className="data-row-chevron settings-link-chevron"/>
            : <IcoChevronDown size={16} aria-hidden="true" className="data-row-chevron data-row-chevron-expand"/>}
        </div>
        {subtitle && <div className={'data-row-subtitle'+(badgeSubtitle?' data-row-subtitle-badge':'')}>{subtitle}</div>}
      </button>
      {expanded && <div className="data-row-body">{children}</div>}
    </div>
  );
}

// The visit brief, shown in place (it used to sit behind a button and a drawer): the key facts,
// then up to three suggested questions, each with the evidence behind it. Its own component so
// generateMedicalBrief only runs while the section is open.
// Each question is a checklist item she can tick during the visit. The ticks live in App state only
// (see `visitTicks` there for why they are never saved).
function VisitQuestions({a, days, today, calSystem, includeSex, ticks, onToggle}){
  const brief = generateMedicalBrief(a, days, today, calSystem, {includeSex});
  const heading = <h2 id="visitprep-q-title" className="visitprep-q-title"><IcoClipboard aria-hidden="true"/>{t('visitBrief.panel.questionsHeading')}</h2>;
  if(!brief || !brief.questions.length){
    return (
      <section className="visitprep-questions" aria-labelledby="visitprep-q-title">
        {heading}
        <p className="note visitprep-q-empty">{t('dataTab.brief.pingNoData')}</p>
      </section>
    );
  }
  return (
    <>
      {brief.facts.length>0 && (
        <dl className="visitprep-facts">
          {brief.facts.map((f, i)=>(
            <div key={i} className="visitprep-fact"><dt>{f.label}</dt><dd>{f.value}</dd></div>
          ))}
        </dl>
      )}
      <section className="visitprep-questions" aria-labelledby="visitprep-q-title">
        {heading}
        <ul className="visitprep-q-list">
          {brief.questions.map(item=>{
            const asked = !!ticks[item.q];
            return (
              <li key={item.q}>
                <label className={'visitprep-q'+(asked?' is-asked':'')}>
                  <input type="checkbox" className="visitprep-q-input" checked={asked} onChange={()=>onToggle(item.q)}/>
                  <i className="visitprep-q-ring" aria-hidden="true"/>
                  <span className="visitprep-q-text">
                    <span>{item.q}</span>
                    {item.ev && <span className="visitprep-q-ev">{t('visitBrief.panel.evidence', {ev: item.ev})}</span>}
                  </span>
                </label>
              </li>
            );
          })}
        </ul>
        <p className="visitprep-q-note">{t('dataTab.visitPrep.ticksNote')}</p>
      </section>
    </>
  );
}

function DataTab({a, days, rawDays, isDecoy, lock, deleted, onImport, lastExport, setExport, ping, doctorVisits, setVisits, today, calSystem, reportInclude, visitTicks, onToggleVisitTick, onWipe, contraception, contraceptionHistory, emergencyContraception, missedContraceptionDose, postpartumSince, postpartumBreastfeeding, postpartumHistory, pregnantSince, pregnancyHistory, profile, profileName, setProfileName, tests, doctors, visitRecords, mrsAssessments, breastChecks, screeningResults, breastCheckReminder, enabledTabs, onOpenTestsPage, onOpenDoctorPage, onOpenBreastCheckPage, onOpenReportPreview, targetRow, onTargetRowOpened}) {
  const fileRef=useRef();
  const [openRow,setOpenRow]=useState(targetRow || null);

  React.useEffect(() => {
    if (targetRow) {
      setOpenRow(targetRow);
      setTimeout(() => {
        const el = document.querySelector(`.data-row-${targetRow}`) || document.querySelector(`[data-row-id="${targetRow}"]`);
        if (el) {
          el.scrollIntoView({ behavior: 'smooth', block: 'center' });
          // Say WHICH row the notification meant. Re-adding the class needs the removal to have
          // been committed first, or restarting an already-running animation is a no-op — hence
          // the reflow read between the two. Purely decorative: the row is already open and
          // scrolled into view, and `prefers-reduced-motion` disables the keyframes entirely.
          el.classList.remove('row-flash');
          void el.offsetWidth;
          el.classList.add('row-flash');
        }
      }, 80);
      onTargetRowOpened?.();
    }
  }, [targetRow, onTargetRowOpened]);
  const [editingName,setEditingName]=useState(false);
  const [nameDraft,setNameDraft]=useState(profileName||'');
  const [visitDate,setVisitDate]=useState(today);
  const visitsSorted=[...doctorVisits].sort().reverse(); // most recent first for display
  const lastBreastCheck=(breastChecks||[]).reduce((latest,r)=>(!latest||r.date>latest?r.date:latest),null);
  const addVisit=()=>{ if(!/^\d{4}-\d{2}-\d{2}$/.test(visitDate)) return; setVisits([...doctorVisits, visitDate]); ping(t('dataTab.visitReminder.pingAdded')); };
  const removeVisit=iso=>setVisits(doctorVisits.filter(d=>d!==iso));

  const saveName=()=>{ setProfileName(nameDraft); setEditingName(false); };

  const exportBackup=async()=>{
    // Plaintext export: the file lands unencrypted in Downloads/cloud. Warn explicitly
    // before producing it — coercion threat model means an unguarded plaintext dump is a leak.
    if(!(await askConfirm(t('dataTab.backup.confirmPlaintext')))) return;
    const attachmentsMap=isDecoy?{}:await loadAttachmentsForExport(); // decoy: tests/visits export empty, so their files must not ride along
    const twin=applyTwinDecoy(isDecoy, await getTwinState());
    const blob=new Blob([JSON.stringify({app:'dashtan',schemaVersion:SCHEMA_VERSION,v:2,exported:new Date().toISOString(),twin,days,deleted,doctorVisits,
      contraception,contraceptionHistory,emergencyContraception,missedContraceptionDose,
      postpartum:postpartumSince?{since:postpartumSince,breastfeeding:postpartumBreastfeeding}:null,
      postpartumHistory,
      pregnantSince,pregnancyHistory,profileName,tests,doctors,visitRecords,mrsAssessments,breastChecks,screeningResults,breastCheckReminder,profile,enabledTabs,attachments:attachmentsMap},null,2)],{type:'application/json'});
    const url=URL.createObjectURL(blob);
    const al=document.createElement('a');al.href=url;al.download=`dashtan-backup-${todayISO()}.json`;al.click();
    URL.revokeObjectURL(url);
    if(setExport)setExport();
    ping(t('dataTab.backup.pingReady'));
  };
  // PassphraseDialog state (added 2026-09-07) — closes the KNOWN VIOLATION recorded at the two call
  // sites below: the encrypted-backup passphrase was entered through a native `prompt()`, in
  // CLEARTEXT, at both export and restore. `LockSettings.jsx:42` states the rule in this codebase's
  // own words — "it must never be entered in cleartext through a native prompt()" — and the decoy
  // PIN was moved to a masked two-field flow for exactly that reason. Under this app's threat model
  // someone may be looking at the screen, and `prompt()` renders in an OS dialog the app can neither
  // mask nor position. A strong passphrase read over her shoulder is not a strong passphrase, which
  // is why this mattered more than the 2026-09-06 strength rule it was recorded beside.
  //
  // `{mode, onSubmit}`: 'export' asks twice and validates strength, 'restore' asks once and
  // validates nothing — see the dialog's own comment for why that asymmetry is deliberate.
  const [passphraseAsk,setPassphraseAsk]=React.useState(null);
  const [pendingImport,setPendingImport]=React.useState(null);
  const [pendingForeignReport,setPendingForeignReport]=React.useState(null); // set only when pendingImport came from a foreign-app converter, not a native Dashtan backup
  const closePendingImport=()=>{setPendingImport(null);setPendingForeignReport(null);};
  const importTrap=useFocusTrap(!!pendingImport, closePendingImport);
  const foreignFileRef=useRef();
  const [importSourceId,setImportSourceId]=useState(IMPORTERS[0]?.id||'');
  const importForeign=e=>{
    const f=e.target.files?.[0]; if(!f) return;
    const importer=IMPORTERS.find(i=>i.id===importSourceId);
    const r=new FileReader();
    r.onload=()=>{
      try{
        const {days:parsedDays, report}=importer.parse(r.result);
        if(!Object.keys(parsedDays).length){ ping(t('dataTab.foreign.pingUnrecognized'), TOAST_ERROR); e.target.value=''; return; }
        setPendingForeignReport({label:importer.label, ...report});
        setPendingImport({days:parsedDays});
      }catch(err){ ping(t('dataTab.foreign.pingUnreadable'), TOAST_ERROR); console.error(err); }
      e.target.value='';
    };
    r.readAsText(f);
  };
  // merge  : keep every day currently on the device, add only days from the file you don't already have
  //          (existing wins on a same-day conflict, so importing an old backup never clobbers newer entries)
  // replace: the file becomes the full dataset
  // `doneKey` lets the encrypted restore report in its own words while sharing everything else.
  //
  // ONE import path since 2026-09-25. The encrypted restore used to run a second, hand-copied
  // pipeline that had already drifted from this one: it kept tombstones for dates the file also
  // has entries for, and never stamped `_m` on entries that lack one. It now calls this function.
  //
  // UNDER DECOY a replace is REFUSED here, not only hidden in the drawer (2026-09-25): replacing
  // the device from a file destroys real data the decoy view cannot see, and would hand whoever
  // holds the phone an overwrite-everything control — the same reasoning as deleteDays. A merge is
  // kept: it only adds, and existing days win (see mergeDays / rawDays below). `isDecoy!==false`
  // so an absent prop refuses rather than allows, the same idiom as the twin restore.
  const applyImport=async(j,mode,doneKey=null)=>{
    if(mode==='replace' && isDecoy!==false) return false;
    // stamp a fresh last-modified on imported entries (so a stale tombstone or remote copy can't clobber them on sync)
    const now=Date.now();
    const mj=migrateBackup(j);
    const cleanDays=sanitizeDays(mj.days); const incoming={}; for(const k in cleanDays){ incoming[k]={...cleanDays[k], _m:cleanDays[k]._m||now}; }
    // Merge base must be the REAL on-device days, not the (possibly decoy-stripped) `days` prop
    // used for display — otherwise merging a backup during a decoy session would silently and
    // permanently drop sex/notes from every pre-existing day (they'd be overwritten by the
    // stripped copy). `rawDays` is the unfiltered vault; fall back to `days` only if a caller
    // somehow doesn't pass it, so this never throws.
    const existingDays = rawDays || days;
    const fileDel=sanitizeDeleted(mj.deleted||{});
    let nextDays, nextDel;
    if(mode==='replace'){
      // Replace has no local side to reconcile: the file becomes the device. Tombstones come from
      // the file, minus any date the file also carries an entry for (an internally inconsistent
      // backup — keep the entry).
      nextDays={...incoming};
      nextDel={...fileDel};
      Object.keys(nextDays).forEach(k=>{ if(nextDays[k]) delete nextDel[k]; });
    } else {
      // Merge now goes through engine.js's mergeDays — the tested implementation, which until
      // 2026-09-05 had no production caller while this function ran a second algorithm inline.
      // The two disagreed on deletions: the old code cleared the tombstone for EVERY imported
      // date, so merge-importing a 30-day-old backup resurrected a day she deleted yesterday.
      // mergeDays keeps it deleted (delete-wins-on-tie, compared against the entry's own `_m`).
      // Under this app's threat model that is not a tidiness preference — a deleted day is usually
      // something she removed on purpose, and silently restoring it is the wrong default.
      //
      // preferLocalOnConflict keeps this button's long-standing promise that merge is
      // non-destructive (see the file-header comment): an entry from a file with no `_m` of its own
      // is stamped `now` above and would otherwise clobber current data as the "newest" write.
      ({days:nextDays, deleted:nextDel}=mergeDays(incoming, existingDays, fileDel, deleted||{}, {preferLocalOnConflict:true}));
    }
    // Doctor visits: restore from the file too (replace => file's list; merge => union). If the
    // file predates this feature and has none, leave the current list untouched (pass undefined).
    const fileVisits=sanitizeVisits(j.doctorVisits);
    const nextVisits = Array.isArray(j.doctorVisits)
      ? (mode==='replace' ? fileVisits : sanitizeVisits([...doctorVisits, ...fileVisits]))
      : undefined;
    // Profile fields (contraception/postpartum/pregnancy state, tests/doctors/visitRecords/
    // profileName) only apply on a genuine REPLACE — see extractProfileFields's own comment.
    const profile = mode==='replace' ? extractProfileFields(j) : undefined;
    // Attachment blobs (added 2026-08-07) — separate storage key, so a separate async step; must
    // land before onImport so the referenced attachmentIds already resolve once the archive pages
    // next read them.
    await mergeAttachmentsFromImport(j.attachments, mode);
    // Twin state is profile-shaped — one object, not a per-day collection — so it is REPLACE-ONLY,
    // like every other profile field (see extractProfileFields). There is no sane merge of two
    // habit histories, and a merge that picked one would misreport her actual engagement, which is
    // the single thing every twin computation is derived from.
    //
    // Never under decoy: a coerced session must not be able to write a habit history onto the
    // device, and must not be handed one either. isDecoy===false rather than !isDecoy so an
    // undefined prop suppresses instead of allowing.
    if(mode==='replace' && j.twin && isDecoy===false) await setTwinState(sanitizeTwinState(j.twin));
    // Saved screening results are the one archive merge UNIONS (2026-12-16): the file's
    // list goes up raw and App.jsx joins it to the REAL on-device list (savedStateRef), never to
    // the decoy-blanked prop this tab renders — local wins, nothing here is lost. Absent in the file
    // (an older build's backup) means nothing to merge.
    const mergeArchives = mode!=='replace' && Array.isArray(j.screeningResults)
      ? {screeningResults:j.screeningResults} : undefined;
    onImport(nextDays, nextDel, nextVisits, profile, mergeArchives);
    // The tracking goal is NOT changed here any more (2026-09-25). It used to switch a «شناخت بدن»
    // user to «بارداری» whenever the file held BBT/LH/mucus — silently, and towards conceiving for a
    // woman who may be avoiding it. Profile drift PROPOSES and never silently adapts (AGENTS.md);
    // the goal also carries its own confirm in «پروفایل من». So she is told, and chooses there.
    const hasClinical=Object.values(cleanDays).some(d=>d&&(d.bbt!=null||d.lh!=null||(d.mucus&&d.mucus!=='dry')));
    ping(hasClinical && a.trackingGoal==='track'
      ? t('dataTab.importDrawer.pingClinicalHint')
      : t(doneKey || (mode==='merge'?'dataTab.importDrawer.pingMerged':'dataTab.importDrawer.pingReplaced')));
    closePendingImport();
    return true;
  };
  // Encrypted restore, shared by the encrypted row's button and the plain «بازیابی» button (which
  // now recognises an encrypted file instead of calling it unreadable — before 2026-09-25 a new
  // phone could not restore an encrypted backup at all until a PIN was set, because the only
  // button for it lived inside the PIN-gated row). Always a REPLACE, so absent under decoy.
  const restoreEncrypted=async(text,passphrase)=>{
    if(isDecoy!==false) return;
    let decrypted;
    try{ decrypted=await decryptBackup(text,passphrase); }
    catch { ping(t('dataTab.encrypted.pingWrongPassOrCorrupt'), TOAST_ERROR); return; }
    if(!decrypted||decrypted.app!=='dashtan'){ ping(t('dataTab.encrypted.pingNotDashtan'), TOAST_ERROR); return; }
    const src=decrypted.data||decrypted;
    if(!src.days||typeof src.days!=='object'){ ping(t('dataTab.encrypted.pingNotDashtan'), TOAST_ERROR); return; }
    const warning=decrypted.schemaVersion>SCHEMA_VERSION ? t('dataTab.importDrawer.newerVersion')+' ' : '';
    if(!(await askConfirm(warning+t('dataTab.encrypted.confirmReplace'),{confirmLabel:t('dataTab.importDrawer.replaceButton'), cancelLabel:t('dataTab.passphrase.cancel'), danger:true}))) return;
    await applyImport(src,'replace','dataTab.encrypted.pingRestored');
  };
  const askPassphraseThenRestore=text=>setPassphraseAsk({mode:'restore',onSubmit:passphrase=>{ setPassphraseAsk(null); restoreEncrypted(text,passphrase); }});
  const importBackup=e=>{
    const f=e.target.files?.[0];if(!f)return;
    const r=new FileReader();
    r.onload=()=>{
      let j;
      try{ j=JSON.parse(r.result); }
      catch {
        // Not JSON. An encrypted backup is base64 text; hand it to the passphrase flow instead of
        // calling it unreadable. Under decoy it stays "unreadable" — a restore is a replace.
        const text=String(r.result||'').trim();
        if(isDecoy===false && text.length>40 && /^[A-Za-z0-9+/=\s]+$/.test(text)) askPassphraseThenRestore(text);
        else ping(t('dataTab.backup.pingUnreadable'), TOAST_ERROR);
        e.target.value='';
        return;
      }
      if(j&&j.days&&typeof j.days==='object'){
        // Always her choice, even with nothing logged here (2026-11-15, product decision): a phone
        // with no days can still hold her profile, PIN and settings, which a replace overwrites.
        setPendingImport(j);
      } else {
        ping(t('dataTab.backup.pingNotDashtan'), TOAST_ERROR);
      }
      e.target.value='';
    };
    r.readAsText(f);
  };
  // Delegates to App's wipeAll — it owns savedStateRef, and clearing storage without also
  // resetting React state let the next save resurrect the PIN hash, doctor visits and settings.
  // Do NOT reintroduce a local store.clear() here; see the wipeAll comment in App.jsx.
  const wipe=async()=>{if(!(await askConfirm(t('dataTab.wipe.confirm'),{confirmLabel:t('dataTab.wipe.button'), cancelLabel:t('dataTab.passphrase.cancel'), danger:true})))return;onWipe();};

  return(
    <>
      {/* Rendered as a sibling of the rows, not inside the encrypted row, so collapsing the
          accordion underneath it cannot unmount the dialog mid-entry. */}
      {passphraseAsk && (
        <PassphraseDialog mode={passphraseAsk.mode} onSubmit={passphraseAsk.onSubmit}
          onCancel={()=>setPassphraseAsk(null)}/>
      )}

      {pendingImport && (() => {
        const fileKeys=Object.keys(pendingImport.days||{});
        const haveKeys=new Set(Object.keys(days));
        const newCount=fileKeys.filter(k=>!haveKeys.has(k)).length;
        const overlap=fileKeys.length-newCount;
        return (
          <div className="drawer-overlay" role="dialog" aria-modal="true" onClick={e=>{if(e.target===e.currentTarget)closePendingImport();}}>
            <div className="drawer" ref={importTrap}>
              <div className="drawer-handle"/>
              <div className="drawer-inner">
                <div className="drawer-title">{t('dataTab.importDrawer.title')}</div>
                <div className="drawer-sub">
                  {pendingForeignReport ? t('dataTab.importDrawer.fromForeign', {label: pendingForeignReport.label}) : ''}
                  {t('dataTab.importDrawer.fileContains', {count: fileKeys.length})}
                  {t('dataTab.importDrawer.currentlyHave', {count: haveKeys.size})}
                </div>
                {pendingImport.schemaVersion>SCHEMA_VERSION && (
                  <p className="import-newer-version" role="alert" style={{fontSize:12,lineHeight:1.9,color:'var(--oxide)',margin:'0 0 14px'}}>{t('dataTab.importDrawer.newerVersion')}</p>
                )}
                {pendingForeignReport && (
                  <div style={{marginBottom:14,padding:'10px 12px',borderRadius:8,background:'var(--surface-2)',border:'1px solid var(--line)',fontSize:12,lineHeight:1.9,color:'var(--text-dim)'}}>
                    <div>{t('dataTab.importDrawer.periodsDetected', {count: pendingForeignReport.periodsCount})}</div>
                    {pendingForeignReport.weightSkipped>0 && <div>{t('dataTab.importDrawer.weightSkipped', {count: pendingForeignReport.weightSkipped})}</div>}
                    {pendingForeignReport.malformedLines>0 && <div>{t('dataTab.importDrawer.malformedLines', {count: pendingForeignReport.malformedLines})}</div>}
                    {pendingForeignReport.unmapped?.length>0 && (
                      <div>
                        {t('dataTab.importDrawer.unmapped', {count: pendingForeignReport.unmapped.reduce((s,u)=>s+u.count,0), tokens: pendingForeignReport.unmapped.slice(0,4).map(u=>u.token).join(t('dataTab.importDrawer.tokenSeparator'))})}
                      </div>
                    )}
                  </div>
                )}
                <button className="btn" style={{width:'100%',marginBottom:10}} onClick={()=>applyImport(pendingImport,'merge')}>
                  {t('dataTab.importDrawer.mergeButton', {count: newCount})}
                </button>
                {overlap>0 && (
                  <div style={{fontSize:'12px',color:'var(--text-dim)',marginBottom:14,lineHeight:1.7,textAlign:'center'}}>
                    {t('dataTab.importDrawer.overlapNote', {count: overlap})}
                  </div>
                )}
                {isDecoy===false && (
                  <button className="btn btn-ghost" style={{width:'100%',marginBottom:10,color:'var(--warning)'}} onClick={async()=>{
                    if(await askConfirm(t('dataTab.importDrawer.replaceConfirm'),{confirmLabel:t('dataTab.importDrawer.replaceButton'), cancelLabel:t('dataTab.passphrase.cancel'), danger:true})) applyImport(pendingImport,'replace');
                  }}>
                    {t('dataTab.importDrawer.replaceButton')}
                  </button>
                )}
                <button className="btn btn-ghost" style={{width:'100%'}} onClick={closePendingImport}>{t('dataTab.importDrawer.cancelButton')}</button>
              </div>
            </div>
          </div>
        );
      })()}

      <div className="data-profile-head">
        {editingName ? (
          <>
            <input className="data-profile-name-input" autoFocus value={nameDraft}
              onChange={e=>setNameDraft(e.target.value)} onKeyDown={e=>{if(e.key==='Enter')saveName();}}
              placeholder={t('dataTab.profileName.placeholder')}/>
            <button className="btn-sm btn btn-ghost" style={{width:'auto'}} onClick={saveName}>{t('dataTab.profileName.save')}</button>
          </>
        ) : (
          <button type="button" className="data-profile-name-btn" onClick={()=>{setNameDraft(profileName||'');setEditingName(true);}}>
            <IcoEdit size={18} aria-hidden="true"/>
            <span>{profileName || t('dataTab.profileName.placeholderButton')}</span>
          </button>
        )}
      </div>

      <DataRow id="doctor" icon={<IcoBriefcase/>} title={t('dataTab.doctor.title')}
        subtitle={doctors.length||visitRecords.length ? t('dataTab.doctor.subtitleWithData', {doctors: doctors.length, visits: visitRecords.length}) : t('dataTab.doctor.subtitleEmpty')}
        onNavigate={onOpenDoctorPage}/>

      <DataRow id="test" icon={<IcoMicroscope/>} title={t('dataTab.test.title')}
        subtitle={tests.length ? t('dataTab.test.subtitleWithData', {count: tests.length}) : t('dataTab.test.subtitleEmpty')}
        onNavigate={onOpenTestsPage}/>

      {/* Breast self-check (2026-09-26). `breastChecks` is the DISPLAY archive, so under decoy the
          subtitle falls back to the generic line and no date of a past check is shown. */}
      <DataRow id="breastcheck" icon={<IcoSelfCheck/>} title={t('breastCheck.page.title')}
        subtitle={lastBreastCheck ? t('dataTab.breastCheck.subtitleLast', {date: fmtDate(lastBreastCheck, calSystem)}) : t('dataTab.breastCheck.subtitleEmpty')}
        onNavigate={onOpenBreastCheckPage}/>

      {/* «آماده‌سازی برای ویزیت»: «همراه ویزیت» and «گزارش پزشکی (PDF)» merged,
          then cut down to her mockup the same day — one link to the report and the suggested
          questions shown in place, instead of two descriptions, two buttons, a drawer and a
          checkbox box. The sensitive-content checkboxes moved to the report preview page, next to
          the document they change (ReportPreview.jsx). The Bayesian clinical-assistant launcher
          that lived here was removed 2026-08-30. */}
      <DataRow id="visitprep" openRow={openRow} setOpenRow={setOpenRow} icon={<IcoRxPad/>} title={t('dataTab.visitPrep.title')}
        subtitle={t('dataTab.visitPrep.subtitle')}>
        <button type="button" className="visitprep-link" onClick={onOpenReportPreview}>
          <IcoDocFold aria-hidden="true"/><span>{t('dataTab.pdf.previewButton')}</span>
        </button>
        <VisitQuestions a={a} days={days} today={today} calSystem={calSystem}
          includeSex={!!(reportInclude&&reportInclude.sex)} ticks={visitTicks||{}} onToggle={onToggleVisitTick}/>
      </DataRow>

      <DataRow id="visitreminder" openRow={openRow} setOpenRow={setOpenRow} icon={<IcoCalendarTick/>} title={t('dataTab.visitReminder.title')}
        subtitle={visitsSorted.length?t('dataTab.visitReminder.subtitleLast', {date: fmtDate(visitsSorted[0],calSystem)}):t('dataTab.visitReminder.subtitleEmpty')} badgeSubtitle>
        <p className="note" style={{marginTop:0,marginBottom:14}}>{t('dataTab.visitReminder.desc')}</p>
        <div style={{marginBottom:12}}>
          <JalaliPicker valueIso={visitDate} onChangeIso={setVisitDate} calSystem={calSystem}/>
        </div>
        <button className="btn btn-ghost" style={{width:'100%',marginBottom:visitsSorted.length?14:0}} onClick={addVisit}><IcoCalendarPlus size={16} aria-hidden="true"/>{t('dataTab.visitReminder.addButton')}</button>
        {visitsSorted.length>0 && visitsSorted.map(iso=>(
          <div key={iso} className="kv">
            <span className="k">{fmtDate(iso,calSystem)}</span>
            <button className="alert-dismiss" aria-label={t('dataTab.visitReminder.removeAriaLabel')} onClick={()=>removeVisit(iso)}>×</button>
          </div>
        ))}
      </DataRow>

      {/* Row header icon: IcoTwoSquares since 2026-10-12 (the design SVG — two overlapping squares,
          another app's data into this one); IcoCalendarPlus before that, a flipped IcoRefreshDown
          before 2026-10-11. Backup keeps IcoRefreshDown. */}
      <DataRow id="foreign" openRow={openRow} setOpenRow={setOpenRow} icon={<IcoTwoSquares/>} title={t('dataTab.foreign.title')}
        subtitle={t('dataTab.foreign.subtitle')}>
        <p className="note" style={{marginTop:0,marginBottom:14}}>{t('dataTab.foreign.desc')}</p>
        {IMPORTERS.length>0 ? (<>
          <select className="field" style={{width:'100%',marginBottom:10}} value={importSourceId} onChange={e=>setImportSourceId(e.target.value)} aria-label={t('dataTab.foreign.sourceAriaLabel')}>
            {IMPORTERS.map(i=>(<option key={i.id} value={i.id}>{i.label}</option>))}
          </select>
          <button className="btn btn-quiet" style={{width:'100%'}} onClick={()=>foreignFileRef.current.click()}><IcoUp size={16} aria-hidden="true"/>{t('dataTab.foreign.chooseFile')}</button>
          <input ref={foreignFileRef} type="file" accept=".txt,.csv,.json,text/plain" style={{display:'none'}} onChange={importForeign}/>
        </>) : (
          <p className="note" style={{margin:0}}>{t('dataTab.foreign.noneAvailable')}</p>
        )}
      </DataRow>

      <DataRow id="backup" openRow={openRow} setOpenRow={setOpenRow} icon={<IcoRefreshDown/>} title={t('dataTab.backup.title')}
        subtitle={lastExport?t('dataTab.backup.subtitleLast', {date: fmtDate(new Date(lastExport).toISOString().slice(0,10),calSystem)}):t('dataTab.backup.subtitleNever')} badgeSubtitle>
        <p className="note" style={{marginTop:0,marginBottom:14}}>{t('dataTab.backup.desc')}</p>
        {(() => {
          const dayMs=86400000;
          const ageDays = lastExport ? Math.floor((Date.now()-lastExport)/dayMs) : null;
          const stale = ageDays===null || ageDays>=14;
          return (
            <div style={{fontSize:12,lineHeight:1.8,marginBottom:12,color: stale?'var(--signal)':'rgba(255,255,255,.65)'}}>
              {ageDays===null
                ? t('dataTab.backup.neverWarning')
                : (ageDays===0 ? t('dataTab.backup.today') : t('dataTab.backup.daysAgo', {days: ageDays, count: ageDays}))}
              {stale && ageDays!==null && t('dataTab.backup.staleSuffix')}
            </div>
          );
        })()}
        <button className="btn btn-ghost" onClick={exportBackup}><IcoDown size={16} aria-hidden="true"/>{t('dataTab.backup.exportButton')}</button>
        <div style={{height:8}}/>
        <button className="btn btn-quiet" onClick={()=>fileRef.current.click()}><IcoRefreshDown size={16} aria-hidden="true"/>{t('dataTab.backup.restoreButton')}</button>
        <input ref={fileRef} type="file" accept="application/json,.json" style={{display:'none'}} onChange={importBackup}/>
      </DataRow>

      {lock?.enabled && (
        <DataRow id="encrypted" openRow={openRow} setOpenRow={setOpenRow} icon={<IcoLock viewBox={ROW_ICON_CROP}/>} title={t('dataTab.encrypted.title')}
          subtitle={t('dataTab.encrypted.subtitle')}>
          <p className="note" style={{marginTop:0,marginBottom:14}}>{t('dataTab.encrypted.desc')}</p>
          {/* ✅ The native prompt() is GONE from both call sites (2026-09-07) — see PassphraseDialog's
              own comment. The strength check moved INTO the dialog, where it can be stated before
              she types rather than only rejected after; `backupPassphraseProblem` is unchanged and
              is still the single definition of the rule. */}
          <button className="btn btn-ghost" onClick={()=>setPassphraseAsk({mode:'export',onSubmit:async(passphrase)=>{
            setPassphraseAsk(null);
            try{
              const attachmentsMap=isDecoy?{}:await loadAttachmentsForExport(); // decoy: tests/visits export empty, so their files must not ride along
              const twin=applyTwinDecoy(isDecoy, await getTwinState());
              const payload={app:'dashtan',schemaVersion:SCHEMA_VERSION,v:3,encrypted:true,exported:new Date().toISOString(),data:{twin,days,deleted,doctorVisits,
                contraception,contraceptionHistory,emergencyContraception,missedContraceptionDose,
                postpartum:postpartumSince?{since:postpartumSince,breastfeeding:postpartumBreastfeeding}:null,
                postpartumHistory,
                pregnantSince,pregnancyHistory,profileName,tests,doctors,visitRecords,mrsAssessments,breastChecks,screeningResults,breastCheckReminder,profile,enabledTabs,attachments:attachmentsMap}};
              const encrypted=await encryptBackup(payload,passphrase);
              const blob=new Blob([encrypted],{type:'text/plain'});
              const url=URL.createObjectURL(blob);
              const a=document.createElement('a');a.href=url;a.download=`dashtan-encrypted-${todayISO()}.txt`;a.click();
              URL.revokeObjectURL(url);ping(t('dataTab.encrypted.pingReady'));
            }catch(e){ping(t('dataTab.encrypted.pingEncryptError'), TOAST_ERROR);console.error(e);}
          }})}><IcoLock size={16} aria-hidden="true"/>{t('dataTab.encrypted.exportButton')}</button>
          <div style={{height:8}}/>
          {isDecoy===false && (
            // File first, then the passphrase — the same order and the same code as an encrypted
            // file chosen through the plain «بازیابی» button (askPassphraseThenRestore).
            <button className="btn btn-quiet" onClick={()=>{
              const input=document.createElement('input');input.type='file';
              input.onchange=async(e)=>{
                const f=e.target.files?.[0]; if(!f) return;
                try{ askPassphraseThenRestore(await f.text()); }
                catch { ping(t('dataTab.encrypted.pingWrongPassOrCorrupt'), TOAST_ERROR); }
              };input.click();
            }}><IcoRefreshDown size={16} aria-hidden="true"/>{t('dataTab.encrypted.restoreButton')}</button>
          )}
        </DataRow>
      )}

      {/* ABSENT under decoy (2026-09-25), and App.wipeAll refuses too: «حذف همه داده‌هام» from the
          decoy view destroys everything the decoy hides, and under coercion is a destroy-everything
          button for whoever holds the phone. Same rule and same trade-off as the per-year trashcan:
          a missing row is a smaller tell than her real history being erasable from the fake one.
          Her own wipe stays one PIN away, in the real view. */}
      {isDecoy===false && (
        <DataRow id="wipe" openRow={openRow} setOpenRow={setOpenRow} icon={<IcoTrashLines/>} title={t('dataTab.wipe.title')} danger
          subtitle={t('dataTab.wipe.subtitle')}>
          <button className="btn btn-danger" onClick={wipe}><IcoTrashLines size={16} aria-hidden="true"/>{t('dataTab.wipe.button')}</button>
          <p className="note" style={{color:'rgba(255,255,255,.65)'}}>{t('dataTab.wipe.desc')}</p>
        </DataRow>
      )}

      <div className="data-footer">
        <p className="data-footer-love">{t('dataTab.footer.builtWithLove')}</p>
        <div className="data-footer-links">
          <a href="https://dashtaan.com" target="_blank" rel="noopener noreferrer">{t('dataTab.footer.website')}</a>
          <a href="https://www.instagram.com/dashtaancom" target="_blank" rel="noopener noreferrer" aria-label="Instagram">Instagram</a>
          <a href="https://t.me/dashtaancom" target="_blank" rel="noopener noreferrer" aria-label="Telegram">Telegram</a>
          <a href="https://youtube.com/@dashtaan-1405" target="_blank" rel="noopener noreferrer" aria-label="YouTube">YouTube</a>
        </div>
      </div>
    </>
  );
}

export { DataTab };
