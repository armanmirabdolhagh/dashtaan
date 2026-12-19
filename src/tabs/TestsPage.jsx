// Test-records archive (added 2026-08-07) — reached from the Data tab's "آزمایش" row (see
// tabs/DataTab.jsx). Pure archive data: `tests` has no analyze()/engine consumer at all (see
// engine.js's sanitizeTests comment) — this file just collects and displays it.
//
// Attachments (photo/PDF of a lab result) are stored separately via src/attachments.js, keyed by
// the record's own `attachmentId` — see that file's header comment for why they don't live inline
// in the `tests` array itself.
//
// v2 (2026-08-08) — rebuilt against the design mockup for this page, same pass as DoctorPage.jsx
// and for the same two reasons the maintainers gave there:
//   1. Promoted from a fixed `.notif-page` overlay (X-close, focus trap, role=dialog) to a real tab
//      (`tab==='tests'` in App.jsx, via goTab('tests')) so the header/bottom nav stay visible
//      underneath instead of being covered — no more onClose/useFocusTrap/role="dialog". Root
//      wrapper is now `.notif-tab`, same plain-flow class NotifCenter/DoctorPage use.
//   2. The inline "+" button that used to sit in the dialog header is now a circular FAB
//      (`.archive-add-fab`, same component DoctorPage already uses) in its own toolbar row —
//      this page only has one list (no Doctors/Visits-style subtabs), so the toolbar here is just
//      the FAB, right-aligned via `justifyContent:'flex-end'` rather than DoctorPage's
//      space-between-with-subtabs layout.
// Row layout changed too, matching the mockup's literal structure rather than reusing DoctorPage's
// row shape verbatim — the two mockups genuinely differ, not an oversight:
//   - Leading cluster (`.archive-record-lead`): a download button (only rendered when the record
//     has an attachment — nothing to download otherwise) + the delete button, followed by the
//     plain-weight date. Grouped together because in the mockup both read as "controls", not
//     content, unlike DoctorPage's row where the date IS the content.
//   - Trailing `.archive-record-title` (the actual test name/category, bold) plus an inline
//     tangerine paperclip badge when there's an attachment — `text-align:'end'` here (not
//     DoctorPage's default) so the text sits flush at its own outer edge instead of hugging the
//     lead cluster, since this row no longer has DoctorPage's 2-child flex:1-fills-the-rest shape.
// The old third `.archive-record-body` line (date · category) is gone — date moved into the lead
// cluster, and category was only ever a fallback label (`rec.label || categoryLabel(...)`,
// unchanged) so it's not lost, just no longer shown twice.
// IcoFolder's paths were redrawn from the mockup's own reference SVG (see icons.jsx's own comment
// on that icon) for the "تاریخچه‌ی آزمایش‌ها" section head, now using the shared `.archive-list-head`
// class DoctorPage already uses instead of this page's old one-off `.notif-section-label` div.
// IcoPaperclip's path already matched the mockup's reference SVG exactly (no redraw needed) — only
// its color changed here, to the mockup's tangerine, via inline style rather than touching the
// shared currentColor icon (DoctorPage's own paperclip usage stays the neutral text-dim color).
// At the time (v2), the add-form's fields (date/category/label/attachment) were left unchanged —
// the mockup screenshot only showed a collapsed category-preview row ("˅ hormons") with no visible
// date field, label field, or submit button, read as a cropped/partial mockup frame rather than a
// literal spec. The category field specifically was removed in v4 below, once the maintainers confirmed
// directly (not inferred from the mockup) that it should go.
//
// v3 (2026-08-08, same day) — same "+FAB is already the add action" call the maintainers made on
// DoctorPage.jsx: no more separate "ثبت آزمایش" button, no more `showForm` toggle hiding the
// fields. The fields live inside a real `<form id="test-add-form">`, always visible; the FAB
// (still in its own toolbar row above the fields, not moved inside the form) submits it via the
// HTML `form="test-add-form"` attribute + `type="submit"`, same mechanism DoctorPage now uses.
//
// v4 (2026-08-08, same day) — the category `<select>` (pregnancy/hormone/sti/other) is gone from
// the form per a deliberate product decision. New records now save with a fixed `category:'other'`
// instead of a user-picked one. `TEST_CATEGORIES`/`categoryLabel` stay — they're still what
// renders the fallback title when `rec.label` is empty (now always "سایر" for new records), and
// still correctly label any pre-existing record saved before this change with a real category.
//
// v5 (2026-08-08, same day) — attach-button copy changed to "ضمیمه کردن نتیجه (اختیاری)" (was
// "…فایل…") and its style from `.btn-quiet` to `.btn-signal` (the design BLACK `--cta` pill,
// despite the "signal" name — see index.css's design-system override) to match the design reference
// screenshot. Scoped to this file only, per her explicit "توی سکشن تست" — DoctorPage's identical
// attach button (same old copy/style) is untouched.
//
// v6 (2026-08-08, same day) — two corrections against the original English mockup, not new
// requests: (1) `.archive-form` fields were still full-width with the base `.field-text`/`.field`
// gray fill — index.css's own `.archive-form` comment covers the fix (narrower via
// `padding-inline-end`, fill back to `--surface`); shared CSS, so DoctorPage's forms get the same
// correction, not just this file's. (2) The subtitle paragraph was stacked full-width above the
// FAB's own toolbar row; moved into that same `.archive-toolbar` row, beside the FAB, matching
// where it sits in the reference mockup — this half is TestsPage-only since DoctorPage's toolbar
// never had a subtitle to begin with.
// isDecoy (added 2026-08-22, IA review — "hide the history, not the section"): this page had ZERO
// decoy-mode awareness until now — `tests` was passed raw, and TEST_CATEGORIES below includes
// `pregnancy`/`sti`, exactly the categories a coerced user would most need hidden. The fix hides
// only the RENDERED history list; `tests` itself stays real for addTest's `[...tests, rec]` write
// basis, so adding a test under decoy can never silently replace her real history with an emptied
// array — same split DoctorPage.jsx uses, see its own header comment.
import React, { useEffect, useMemo, useState } from 'react';
import { TOAST_ERROR } from '../lib.js';
import { genRecordId, sanitizeTests } from '../engine.js';
import { fmtDate, todayISO } from '../format.js';
import { IcoDown, IcoFolder, IcoMicroscope, IcoPaperclip, IcoPlus, IcoTrash } from '../icons.jsx';
import { JalaliPicker } from '../components.jsx';
import { addAttachment, loadAttachments, removeAttachment, triggerDownload } from '../attachments.js';
import { t } from '../i18n.js';
import { IcoHeart, IcoTwin } from '../icons.jsx';
import { getTwinState, setTwinState } from '../twin-storage.js';
import { applyTwinDecoy, computeOvarianHorizon } from '../digital-twin.js';

const TEST_CATEGORIES = [
  { id: 'pregnancy', labelKey: 'testsPage.category.pregnancy' },
  { id: 'hormone', labelKey: 'testsPage.category.hormone' },
  { id: 'sti', labelKey: 'testsPage.category.sti' },
  { id: 'other', labelKey: 'testsPage.category.misc' },
];
const categoryLabel = id => {
  const cat = TEST_CATEGORIES.find(c => c.id === id);
  return cat ? t(cat.labelKey) : t('testsPage.category.misc');
};


// ---------------------------------------------------------------------------
// Clinical labs + ovarian horizon — MOVED here from TwinTab.jsx on 2026-09-21
// ---------------------------------------------------------------------------
// These two belong together and they belong on a clinical surface. computeOvarianHorizon is the
// highest-stakes output this app produces — a suggestion about ovarian reserve, partly from
// self-entered AMH and FSH — and in the Twin tab it sat between a breathing exercise and a
// suggestion to drink saffron tea. The mismatch cut both ways: it made the tea look clinical and
// the fertility signal look casual. Here the surrounding content already reads as clinical and the
// natural next action is printing it for an appointment.
//
// The function itself was NOT rewritten: it counts corroborating signals instead of applying
// cutoffs, refuses to let one self-reported value drive the output, and says to discuss any
// pattern with a clinician. That was careful code in the wrong room.
//
// Decoy: the twin state is read through applyTwinDecoy, so under decoy there are no lab values and
// no horizon — matching how `visibleTests` already empties the archive on this page.
//
// UNREVIEWED: this copy has never had a clinician read it. See the clinical-copy review list.

function ClinicalLabsPanel({ twinState, onUpdate }) {
  const labs = twinState?.clinicalLabs || {};
  const updateLab = (key, val) => {
    const num = val === '' ? null : Number(val);
    if (isNaN(num)) return;
    onUpdate({
      ...twinState,
      clinicalLabs: { ...labs, [key]: num }
    });
  };

  // EVERY ROW HERE MUST HAVE A READER. apoB, hbA1c and hsCrp were removed 2026-09-22 (the maintainers'
  // call) because they had none: the app stored the number, could not interpret it, and showed it
  // back. That is a notes field wearing clinical framing, and under this app's threat model it is
  // sensitive health data persisted on a device that may be examined in exchange for no output.
  // The two that remain are the two computeOvarianHorizon actually counts as signals.
  //
  // FSH added 2026-09-21. It had a message key, a clinicalLabs slot, a sanitiser branch and a
  // reader in computeOvarianHorizon — and no input anywhere, so hasElevatedFsh was permanently
  // false and half of that function's corroboration could never fire. Same dead-wiring class as
  // targetSymptoms, from the opposite end. Do not remove this row without removing the reader too.
  const labFields = [
    { key: 'amh', label: 'twin.labs.amh', unit: 'twin.labs.unit.ngml' },
    { key: 'fsh', label: 'twin.labs.fsh', unit: 'twin.labs.unit.iul' },
  ];

  return (
    <section className="card">
      <div className="eyebrow"><IcoTwin size={14} /><span>{t('twin.labs.title')}</span></div>
      <p style={{ fontSize: 11, color: 'var(--text-dim)', fontFamily: 'var(--fa)', marginTop: 4, lineHeight: 1.4 }}>
        {t('twin.labs.disclaimer')}
      </p>
      <div style={{ marginTop: 12, display: 'flex', flexDirection: 'column', gap: 12 }}>
        {labFields.map(field => (
          <div key={field.key} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <label htmlFor={`tests-lab-${field.key}`} style={{ fontSize: 13, fontFamily: 'var(--fa)', color: 'var(--text)' }}>
              {t(field.label)}
            </label>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <input
                id={`tests-lab-${field.key}`}
                type="number"
                step="any"
                value={labs[field.key] === null ? '' : labs[field.key]}
                onChange={e => updateLab(field.key, e.target.value)}
                style={{
                  width: 60, padding: '4px 8px', borderRadius: 4, border: '1px solid var(--line)',
                  background: 'transparent', color: 'var(--text)', fontFamily: 'var(--fa)',
                  fontSize: 13, textAlign: 'center'
                }}
              />
              <div style={{ fontSize: 11, color: 'var(--text-dim)', width: 32 }}>
                {t(field.unit)}
              </div>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

function OvarianHorizonCard({ twinState, analyzeResult }) {
  const horizon = useMemo(() => {
    return computeOvarianHorizon({ twinState, analyzeResult });
  }, [twinState, analyzeResult]);

  return (
    <section className="card" style={{ marginTop: 24, background: horizon.isTransition ? 'var(--signal-soft)' : undefined }}>
      <div className="eyebrow"><IcoHeart size={14} /><span>{t('twin.horizon.title')}</span></div>
      <div style={{ marginTop: 12, fontSize: 15, fontWeight: 700, fontFamily: 'var(--fa)', color: 'var(--text)' }}>
        {t(horizon.statusKey)}
      </div>
      <div style={{ marginTop: 4, fontSize: 13, lineHeight: 1.5, fontFamily: 'var(--fa)', color: 'var(--text-dim)' }}>
        {t(horizon.descKey)}
      </div>
    </section>
  );
}

function TestsPage({ tests, setTests, calSystem, ping, isDecoy, analyzeResult }) {
  const [date, setDate] = useState(todayISO());
  const [label, setLabel] = useState('');
  const [file, setFile] = useState(null);
  const [saving, setSaving] = useState(false);
  const [attMap, setAttMap] = useState({});
  // Twin state lives in its own IndexedDB key, not App.jsx's state — loaded here only while this
  // page is open, same posture as attachments above. applyTwinDecoy fails closed, so a decoy
  // session gets null and the two panels below render nothing.
  const [twinState, setLocalTwinState] = useState(null);
  useEffect(() => { getTwinState().then(s => setLocalTwinState(applyTwinDecoy(isDecoy, s))); }, [isDecoy]);
  const saveTwin = next => { setLocalTwinState(next); setTwinState(next); };

  // Attachments live in their own IndexedDB key, not in App.jsx's main state — load once here,
  // only while this page is actually open. See attachments.js's header comment.
  useEffect(() => { loadAttachments().then(setAttMap); }, []);

  const visibleTests = isDecoy ? [] : tests;
  const sorted = [...visibleTests].sort((a, b) => (a.date < b.date ? 1 : -1));

  const addTest = async e => {
    e.preventDefault();
    // Re-entrancy guard — the FAB submits this form from outside it (`form="test-add-form"`), so
    // there's no disabled-while-saving button inside the form itself to stop a second tap firing a
    // second submit mid-upload. Same guard DoctorPage's addVisit has, same reason.
    if (saving) return;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) { ping(t('testsPage.alert.invalidDate'), TOAST_ERROR); return; }
    setSaving(true);
    try {
      let attachmentId = null;
      if (file) attachmentId = await addAttachment(file);
      // No category picker in the form anymore (a deliberate product decision — see this file's v4 header
      // comment) — every new record gets the generic 'other' category. `categoryLabel` still
      // covers it (falls back to "سایر") and still correctly labels any pre-existing record that
      // has a real category from before this change, via the untouched TEST_CATEGORIES list.
      const rec = { id: genRecordId(), date, category: 'other', label: label.trim(), attachmentId, createdAt: Date.now() };
      setTests(sanitizeTests([...tests, rec]));
      if (attachmentId) setAttMap(await loadAttachments());
      setDate(todayISO()); setLabel(''); setFile(null);
      ping(t('testsPage.alert.saved'));
    } catch {
      ping(t('testsPage.alert.fileTooLarge'), TOAST_ERROR);
    } finally { setSaving(false); }
  };

  const removeTest = async rec => {
    if (rec.attachmentId) { await removeAttachment(rec.attachmentId); setAttMap(await loadAttachments()); }
    setTests(tests.filter(t => t.id !== rec.id));
  };

  return (
    <div className="notif-tab">
      <div className="notif-page-title"><IcoMicroscope size={18} style={{ verticalAlign: '-3px', marginInlineEnd: 6, color: 'var(--tangerine)' }} aria-hidden="true" />{t('testsPage.header.title')}</div>

      {/* Subtitle sits beside the FAB (the maintainers' explicit correction), not stacked full-width above
          it — reuses .archive-toolbar's flex row same as DoctorPage's subtabs+FAB row, just with
          the description text as the other side instead of subtabs. Text first in DOM (flex:1) so
          it renders flush against the true right margin same as the title above it; FAB stays last
          (far left/end), matching every other toolbar row in this file. */}
      <div className="archive-toolbar">
        <div className="notif-desc" style={{ margin: '2px 2px 0', flex: 1 }}>
          {t('testsPage.header.intro')}
        </div>
        <button type="submit" form="test-add-form" className="archive-add-fab" aria-label={t('testsPage.fab.addAriaLabel')}>
          <IcoPlus size={22} aria-hidden="true" />
        </button>
      </div>

      <form id="test-add-form" className="archive-form" onSubmit={addTest}>
        <div className="archive-form-title">{t('testsPage.form.title')}</div>
        <div style={{ marginBottom: 10 }}>
          <JalaliPicker valueIso={date} onChangeIso={setDate} calSystem={calSystem} bordered />
        </div>
        <input className="field-text" style={{ width: '100%', marginBottom: 10 }} placeholder={t('testsPage.form.labelPlaceholder')} value={label} onChange={e => setLabel(e.target.value)} />
        {/* btn-signal here maps to the design black --cta pill (see index.css), not tangerine —
            same "signal" class name, different token, per a deliberate product decision to match the
            black attach-button in her reference screenshot. DoctorPage's own attach button is
            untouched — this is scoped to the Test section only. */}
        <label className="btn btn-signal" style={{ width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, cursor: 'pointer' }}>
          <IcoPaperclip size={16} aria-hidden="true" />{file ? file.name : t('testsPage.form.attachButton')}
          <input type="file" accept="image/*,.pdf" style={{ display: 'none' }} onChange={e => setFile(e.target.files?.[0] || null)} />
        </label>
        {saving && <div className="archive-form-label" style={{ margin: '10px 2px 0' }}>{t('testsPage.form.saving')}</div>}
      </form>

      <div className="archive-list-head"><IcoFolder size={16} aria-hidden="true" />{t('testsPage.history.title')}</div>
      {sorted.length === 0 ? (
        <div className="archive-empty">{t('testsPage.history.empty')}</div>
      ) : sorted.map(rec => {
        const att = rec.attachmentId ? attMap[rec.attachmentId] : null;
        return (
          <div key={rec.id} className="archive-record">
            <div className="archive-record-top">
              <span className="archive-record-lead">
                <span className="archive-record-icons">
                  {att && (
                    <button type="button" className="archive-icon-btn" aria-label={t('testsPage.record.downloadAriaLabel', { name: att.name || t('testsPage.record.defaultFileName') })} title={att.name || t('testsPage.record.defaultFileName')} onClick={() => triggerDownload(rec.attachmentId, att)}>
                      <IcoDown size={16} aria-hidden="true" />
                    </button>
                  )}
                  <button type="button" className="archive-icon-btn" aria-label={t('testsPage.record.deleteAriaLabel')} onClick={() => removeTest(rec)}><IcoTrash size={15} aria-hidden="true" /></button>
                </span>
                <span className="archive-record-date">{fmtDate(rec.date, calSystem, { withYear: true })}</span>
              </span>
              <span className="archive-record-title" style={{ textAlign: 'end' }}>
                {rec.label || categoryLabel(rec.category)}
                {att && <IcoPaperclip size={14} aria-hidden="true" style={{ color: 'var(--tangerine)', marginInlineStart: 4, verticalAlign: '-2px' }} />}
              </span>
            </div>
          </div>
        );
      })}
      {twinState && (
        <>
          <ClinicalLabsPanel twinState={twinState} onUpdate={saveTwin} />
          <OvarianHorizonCard twinState={twinState} analyzeResult={analyzeResult} />
        </>
      )}
      <div style={{ height: 24 }} />
    </div>
  );
}

export { TestsPage };
