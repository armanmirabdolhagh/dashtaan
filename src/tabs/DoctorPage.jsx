// Doctor archive (added 2026-08-07) — reached from the Data tab's "پزشک" row (see
// tabs/DataTab.jsx). Two sub-views behind one segmented toggle, per the design mockup:
//   - "پزشکان" (Doctors): a small address-book — name/phone/address per doctor. No engine
//     consumer; purely informational, so she can look a number up without leaving the app.
//   - "ویزیت‌ها" (Visits): a richer per-visit JOURNAL (date + free-text notes + optional
//     attachment + optional linked doctor) — deliberately separate from the pre-existing
//     `doctorVisits` (plain ISO date list) that drives the annual-checkup reminder
//     (`doctorVisitDue` in engine.js) elsewhere in the Data tab. That reminder only needs to know
//     THAT a visit happened; this page is for remembering WHAT happened. See engine.js's
//     sanitizeVisitRecords/sanitizeDoctors comment for the full reasoning.
//
// Reskinned 2026-08-07 (v2) to match the design mockup screenshots directly: the two subtabs
// are now independently-filled pills (inactive=`--cta` black/smoke, active=`--signal` tangerine —
// following the app's own light/dark invert convention rather than the mockup's fixed hex, same
// reasoning as every other adaptive color in this app) sitting in one toolbar row next to a
// circular "+" FAB, instead of the old single-outline pill container + full-width text button.
// `showForm` moved from each subpage's own local state up to the parent, since the FAB that
// toggles it now lives in the shared toolbar row above both subpages, not inside either one.
// `switchTab` closes any open form on tab-change so it can't stay open against the wrong list.
//
// v3 (2026-08-07, same day) — v2 got the toolbar/colors right but the maintainers flagged the actual
// record rows as still off-mockup. Three concrete gaps closed, not a restyle-everything pass:
//   1. Visit-record title bumped to a small headline (.archive-record-title, index.css) — the
//      mockup treats each entry's date as a card headline, not a body-weight label.
//   2. The attachment indicator moved from a full chip below the note text into a small paperclip
//      icon-button inline with the date/delete row (.archive-record-icons/.archive-icon-btn) —
//      matches the mockup's inline badge; clicking it still downloads, filename now lives in the
//      title/aria-label instead of visible chip text.
//   3. The doctor-phone field now starts pre-filled with `+98` (DEFAULT_PHONE_PREFIX below) —
//      mockup shows the country code as the field's starting content, not blank. Still a plain
//      editable text field, not a locked prefix — a doctor's landline may need a different code.
// Delete stays as a visible icon on both subpages (a deliberate product decision) — restyled to sit
// quietly next to the paperclip rather than removed, not hidden behind swipe/long-press.
//
// v4 (2026-08-08) — promoted from a fixed `.notif-page` overlay (X-close, focus trap, role=dialog)
// to a real tab, same move App.jsx already made for Notifications and Settings (see this file's
// header comment there): a deliberate product decision that the header and bottom nav should stay visible
// on this page too, not be covered by a full-screen dialog. This is a deliberate DEPARTURE from
// TestsPage.jsx and the other `.notif-page` sub-pages (NotificationSettings/SymptomSettings/
// PostpartumSettings/PrivacyPolicy), which Settings.jsx's own header comment says explicitly keep
// the dialog treatment — that decision stands for those; this one page is the exception, per this
// session's instruction, not a silent reversal of it. App.jsx now renders this via
// `tab==='doctor'` (goTab('doctor') from the Data tab's "پزشک" row) instead of a showDoctorPage
// overlay flag. Concretely: no more `onClose`/useFocusTrap/role="dialog"/X button — the "پزشک"
// title is now a plain in-flow heading (`.notif-page-title` reused just for its type styling, not
// as part of a dialog header), and the root wrapper is `.notif-tab` (the same plain-flow class
// NotifCenter uses) instead of `.notif-page plain-bg`. TestsPage was NOT converted — flagged to
// the maintainers as a likely follow-up for the same reason, not done here since it wasn't asked for.
//
// v5 (2026-08-08, same day) — a deliberate product decision: the "+" FAB already means "add", so a
// second "ثبت پزشک"/"ثبت ویزیت" submit button underneath the fields was redundant, and the fields
// shouldn't be hidden behind the FAB in the first place — they're always visible now, no more
// `showForm` toggle state. The FAB itself is the submit action: each subpage's fields live inside
// a real `<form>` (`id="doctor-add-form"`/`id="visit-add-form"`), and the FAB — which stays in the
// shared toolbar row above both subpages, not duplicated inside each one — targets whichever
// form is currently active via the HTML `form="…"` attribute (a real `<button form="x">` doesn't
// need to be a DOM descendant of the `<form>` it submits) and `type="submit"`. This also means
// Enter inside a text field now submits, same as any other form. `addDoctor`/`addVisit` no longer
// reset a `showForm` flag on success — there's nothing to close — they just clear their own fields
// for the next entry, same as before.
// isDecoy (added 2026-08-22, IA review — "hide the history, not the section"): this page had ZERO
// decoy-mode awareness until now — `doctors`/`visitRecords` were passed raw into it, and visit
// notes here are unrestricted free text ("چی گفت، چی تجویز کرد"). The fix hides only the RENDERED
// lists/select-options — the arrays used as the write basis for addDoctor/addVisit's
// `[...doctors, rec]` stay real, so adding an entry under decoy can never silently replace her real
// history with a decoy-emptied array. See each subpage's own `visible*` comment.
import React, { useEffect, useState } from 'react';
import { TOAST_ERROR } from '../lib.js';
import { genRecordId, sanitizeDoctors, sanitizeVisitRecords } from '../engine.js';
import { fmtDate, todayISO } from '../format.js';
import { IcoBriefcase, IcoCall, IcoChatBubbles, IcoClose, IcoLocationPin, IcoPaperclip, IcoPlus, IcoSearch, IcoTrash, IcoUserCircle } from '../icons.jsx';
import { JalaliPicker, VisitPrepCard } from '../components.jsx';
import { addAttachment, loadAttachments, removeAttachment, triggerDownload } from '../attachments.js';
import { t } from '../i18n.js';
import { toLatinDigits } from '../format.js';
import { isSuggestedDoctor, shouldShowSuggestedDoctors } from '../defaultDoctors.js';

// Migrated 2026-08-24 (§4B eighth row) — every literal below resolved via t(). Non-clinical
// archive/UI chrome, moved verbatim; NOT-YET-NATIVE-SPEAKER-REVIEWED, same bar as the rest of
// AGENTS.md's clinical-copy list (this page was already flagged there as one batch on 2026-08-07/08).

// Doctors' clinics are dialed with Iran's country code — prefilling it saves a retype on every
// entry and matches the mockup's "+98" pill. Still fully editable/removable, not a locked prefix:
// a doctor's office landline may already be listed with a different code, or the user may just
// want the local number.
const DEFAULT_PHONE_PREFIX = '+98';

/**
 * The one definition of "which doctors this screen may render", shared by both subpages so the
 * address book and the visit form's doctor picker can never disagree about what exists.
 *
 * Two independent reasons to hide an entry, and they hide DIFFERENT things:
 *   - decoy mode hides the whole history (see each subpage's own `visible*` comment below);
 *   - a non-Persian interface hides only the SUGGESTED entries (2026-09-13, product decision —
 *     `shouldShowSuggestedDoctors` in defaultDoctors.js carries the reasoning). Her own doctors
 *     are her own text and stay visible in every language.
 *
 * Filtering the RENDER rather than the stored array is deliberate, exactly as decoy does it: the
 * real `doctors` array stays the write basis for addDoctor's `[...doctors, rec]`, so switching the
 * interface to Arabic can never spread a filtered list and silently delete the suggested records off her
 * device. Switching back to Persian brings them straight back, because nothing was ever removed.
 */
function visibleDoctorList(doctors, isDecoy, locale) {
  if (isDecoy) return [];
  if (shouldShowSuggestedDoctors(locale)) return doctors;
  return doctors.filter(d => !isSuggestedDoctor(d));
}

// A `phone` field can carry TWO numbers separated by " / " (defaultDoctors.js's seeded entries —
// e.g. a clinic's landline plus a direct mobile). One `tel:` href can only dial one number, so a
// naive `tel:${both}` either fails outright or silently dials only the first half depending on the
// OS. Split on the same " / " the data uses and render each half as its own link, with the literal
// " / " kept between them as plain (non-clickable) text so the visible string is unchanged from
// before this was clickable at all. A single-number entry (the common case) takes the same path
// with a one-element split, so there is only one rendering rule, not two.
function renderPhoneLinks(phone) {
  const parts = phone.split(' / ');
  return parts.map((part, i) => (
    <React.Fragment key={i}>
      {i > 0 && t('doctorPage.doctors.phoneSeparator')}
      <a
        href={`tel:${toLatinDigits(part).replace(/[^\d+]/g, '')}`}
        dir="ltr"
        className="archive-doctor-phone-link"
        onClick={e => e.stopPropagation()}
      >
        {part}
      </a>
    </React.Fragment>
  ));
}

function DoctorsSubPage({ doctors, setDoctors, ping, isDecoy, locale }) {
  const [name, setName] = useState('');
  const [phone, setPhone] = useState(DEFAULT_PHONE_PREFIX);
  const [address, setAddress] = useState('');
  const [searchQuery, setSearchQuery] = useState('');

  const addDoctor = e => {
    e.preventDefault();
    if (!name.trim()) { ping(t('doctorPage.doctors.validation.nameRequired'), TOAST_ERROR); return; }
    const rec = { id: genRecordId(), name: name.trim(), phone: phone.trim(), address: address.trim(), createdAt: Date.now() };
    setDoctors(sanitizeDoctors([...doctors, rec]));
    setName(''); setPhone(DEFAULT_PHONE_PREFIX); setAddress('');
    ping(t('doctorPage.doctors.added'));
  };
  const removeDoctor = id => setDoctors(doctors.filter(d => d.id !== id));

  // isDecoy hides the RENDERED list only — `doctors` itself stays the real array so addDoctor's
  // `[...doctors, rec]` above never spreads a decoy-emptied list and silently discards her real
  // history (IA review, 2026-08-22 — "hide the history, not the section": the page and its add
  // form both stay usable under decoy, only what she already has on file disappears from view).
  const visibleDoctors = visibleDoctorList(doctors, isDecoy, locale);
  // Search compares DIGIT-NORMALISED text on both sides (2026-09-12). Without it the search could
  // not match the numbers it was rendering: every seeded phone number is stored in Persian digits
  // («۰۲۱-۵۵۵۵۰۱۰۱»), so `021` typed on a Latin keyboard matched nothing, and so did «۰۲۱» typed
  // against an Arabic-script entry. Searching for a number she is looking straight at and being
  // told it does not exist reads as her data having been lost.
  //
  // Applied to name and address too, not just phone: Persian addresses carry plate and floor
  // numbers in Persian digits, and a user typing «۲۸» or `28` should reach the same card either way.
  // toLatinDigits is a comparison key only — nothing here is rendered through it.
  const q = toLatinDigits(searchQuery.trim().toLowerCase());
  const matches = (field) => !!field && toLatinDigits(String(field).toLowerCase()).includes(q);
  const displayedDoctors = q
    ? visibleDoctors.filter(d => matches(d.name) || matches(d.address) || matches(d.phone))
    : visibleDoctors;

  return (
    <>
      <form id="doctor-add-form" className="archive-form" onSubmit={addDoctor}>
        <div className="archive-form-title">{t('doctorPage.doctors.form.title')}</div>
        <input className="field-text" style={{ width: '100%', marginBottom: 10 }} placeholder={t('doctorPage.doctors.form.namePlaceholder')} aria-label={t('doctorPage.doctors.form.namePlaceholder')} value={name} onChange={e => setName(e.target.value)} />
        <input className="field-text" type="tel" dir={phone ? 'ltr' : 'auto'} style={{ width: '100%', marginBottom: 10, textAlign: phone ? 'start' : 'inherit' }} placeholder={t('doctorPage.doctors.form.phonePlaceholder')} aria-label={t('doctorPage.doctors.form.phonePlaceholder')} value={phone} onChange={e => setPhone(e.target.value)} />
        <input className="field-text" style={{ width: '100%', marginBottom: 10 }} placeholder={t('doctorPage.doctors.form.addressPlaceholder')} aria-label={t('doctorPage.doctors.form.addressPlaceholder')} value={address} onChange={e => setAddress(e.target.value)} />
      </form>
      <div className="archive-list-head">
        <IcoUserCircle size={16} aria-hidden="true" />
        {t('doctorPage.doctors.listHead')}
        {visibleDoctors.length > 0 && <span style={{ fontSize: 'var(--fs-xs)', color: 'var(--text-dim)', marginInlineStart: 6 }}>{t('doctorPage.doctors.listCount', { count: visibleDoctors.length })}</span>}
      </div>
      {visibleDoctors.length > 0 && (
        <DoctorSearchField value={searchQuery} onChange={setSearchQuery} />
      )}
      {visibleDoctors.length === 0 ? (
        <div className="archive-empty">{t('doctorPage.doctors.empty')}</div>
      ) : displayedDoctors.length === 0 ? (
        <div className="archive-empty">{t('doctorPage.doctors.searchEmpty')}</div>
      ) : displayedDoctors.map(d => (
        <div key={d.id} className="archive-doctor-card">
          <div className="archive-doctor-avatar" aria-hidden="true" />
          <div style={{ flex: 1 }}>
            <div className="archive-doctor-name">
              {d.name}
              {/* SUGGESTED, never "safe" — see defaultDoctors.js's header for why that distinction
                  is the whole point of this badge. The pre-seeded entries are someone else's
                  recommendation passed on, not a vetting result, and a woman deciding whether to
                  call one of these numbers is entitled to know which of the two she is looking at.
                  Derived from the id (isSuggestedDoctor) rather than a stored field, because
                  sanitizeDoctors drops anything outside id/name/phone/address/createdAt. */}
              {isSuggestedDoctor(d) && <span className="archive-doctor-badge">{t('doctorPage.doctors.suggestedBadge')}</span>}
            </div>
            <div className="archive-doctor-meta">
              {d.phone && <div><IcoCall size={12} aria-hidden="true" style={{ verticalAlign: '-1px', marginInlineEnd: 4 }} />{renderPhoneLinks(d.phone)}</div>}
              {d.address && <div><IcoLocationPin size={12} aria-hidden="true" style={{ verticalAlign: '-1px', marginInlineEnd: 4 }} />{d.address}</div>}
            </div>
          </div>
          <button className="archive-remove-btn" aria-label={t('doctorPage.doctors.removeAriaLabel', { name: d.name })} onClick={() => removeDoctor(d.id)}><IcoTrash size={16} /></button>
        </div>
      ))}
    </>
  );
}

// Search field (redesigned 2026-09-23): leading icon, pill shape, a real 36px clear button in place
// of WebKit's native one (which is tiny, unstyled and absent on some Android WebViews), and Escape
// to clear. Styles: .archive-search* in index.css.
function DoctorSearchField({ value, onChange }) {
  const clear = () => onChange('');
  return (
    <div className="archive-search" role="search">
      <IcoSearch size={18} aria-hidden="true" className="archive-search-icon" />
      <input
        type="search"
        className="archive-search-input"
        enterKeyHint="search"
        autoComplete="off"
        spellCheck={false}
        aria-label={t('doctorPage.doctors.searchPlaceholder')}
        placeholder={t('doctorPage.doctors.searchPlaceholder')}
        value={value}
        onChange={e => onChange(e.target.value)}
        onKeyDown={e => { if (e.key === 'Escape' && value) { e.preventDefault(); clear(); } }}
      />
      {value && (
        <button type="button" className="archive-search-clear" aria-label={t('doctorPage.doctors.searchClearAriaLabel')} onClick={clear}>
          <IcoClose size={16} aria-hidden="true" />
        </button>
      )}
    </div>
  );
}

function VisitsSubPage({ visitRecords, setVisitRecords, doctors, calSystem, ping, isDecoy, locale }) {
  const [date, setDate] = useState(todayISO());
  const [doctorId, setDoctorId] = useState('');
  const [notes, setNotes] = useState('');
  const [file, setFile] = useState(null);
  const [saving, setSaving] = useState(false);
  const [attMap, setAttMap] = useState({});
  const [expanded, setExpanded] = useState({});

  useEffect(() => { loadAttachments().then(setAttMap); }, []);

  // Same split as DoctorsSubPage: `visitRecords`/`doctors` stay real for addVisit's write basis
  // below; only what gets RENDERED — the history list and the doctor picker's options — is hidden
  // under decoy.
  const visibleVisits = isDecoy ? [] : visitRecords;
  const visibleDoctors = visibleDoctorList(doctors, isDecoy, locale);
  const sorted = [...visibleVisits].sort((a, b) => (a.date < b.date ? 1 : -1));

  const addVisit = async e => {
    e.preventDefault();
    // Re-entrancy guard: the FAB submits this form (via the HTML `form=` attribute) instead of a
    // disabled-while-saving button living inside the form itself, so nothing stops a second tap
    // from firing a second submit while the attachment upload is still in flight — this is that
    // guard, functionally equivalent to the old inline button's `disabled={saving}`.
    if (saving) return;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) { ping(t('doctorPage.visits.validation.invalidDate'), TOAST_ERROR); return; }
    setSaving(true);
    try {
      let attachmentId = null;
      if (file) attachmentId = await addAttachment(file);
      const rec = { id: genRecordId(), date, doctorId: doctorId || null, notes: notes.trim(), attachmentId, createdAt: Date.now() };
      setVisitRecords(sanitizeVisitRecords([...visitRecords, rec]));
      if (attachmentId) setAttMap(await loadAttachments());
      setDate(todayISO()); setNotes(''); setFile(null); setDoctorId('');
      ping(t('doctorPage.visits.added'));
    } catch {
      ping(t('doctorPage.visits.attachmentTooLarge'), TOAST_ERROR);
    } finally { setSaving(false); }
  };
  const removeVisit = async rec => {
    if (rec.attachmentId) { await removeAttachment(rec.attachmentId); setAttMap(await loadAttachments()); }
    setVisitRecords(visitRecords.filter(v => v.id !== rec.id));
  };
  const doctorName = id => visibleDoctors.find(d => d.id === id)?.name;

  return (
    <>
      <form id="visit-add-form" className="archive-form" onSubmit={addVisit}>
        <div className="archive-form-title">{t('doctorPage.visits.form.title')}</div>
        <div style={{ marginBottom: 10 }}>
          <JalaliPicker valueIso={date} onChangeIso={setDate} calSystem={calSystem} bordered />
        </div>
        {visibleDoctors.length > 0 && (
          <select className="field" style={{ width: '100%', marginBottom: 10 }} value={doctorId} onChange={e => setDoctorId(e.target.value)} aria-label={t('doctorPage.visits.form.doctorAriaLabel')}>
            <option value="">{t('doctorPage.visits.form.noDoctorOption')}</option>
            {visibleDoctors.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}
          </select>
        )}
        <label className="archive-form-label" htmlFor="doctor-visit-notes">{t('doctorPage.visits.form.notesLabel')}</label>
        <textarea id="doctor-visit-notes" className="field-text" rows={4} style={{ width: '100%', marginBottom: 10 }} placeholder={t('doctorPage.visits.form.notesPlaceholder')} value={notes} onChange={e => setNotes(e.target.value)} />
        <label className="btn btn-quiet" style={{ width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, cursor: 'pointer' }}>
          <IcoPaperclip size={16} aria-hidden="true" />{file ? file.name : t('doctorPage.visits.form.attachButton')}
          <input type="file" accept="image/*,.pdf" style={{ display: 'none' }} onChange={e => setFile(e.target.files?.[0] || null)} />
        </label>
        {saving && <div className="archive-form-label" style={{ margin: '10px 2px 0' }}>{t('doctorPage.visits.form.saving')}</div>}
      </form>
      <div className="archive-list-head"><IcoChatBubbles size={16} aria-hidden="true" />{t('doctorPage.visits.listHead')}</div>
      {sorted.length === 0 ? (
        <div className="archive-empty">{t('doctorPage.visits.empty')}</div>
      ) : sorted.map(rec => {
        const att = rec.attachmentId ? attMap[rec.attachmentId] : null;
        const isLong = rec.notes.length > 140;
        const isOpen = !!expanded[rec.id];
        return (
          <div key={rec.id} className="archive-record">
            <div className="archive-record-top">
              <span className="archive-record-title">{fmtDate(rec.date, calSystem, { withYear: true })}{doctorName(rec.doctorId) ? ` · ${doctorName(rec.doctorId)}` : ''}</span>
              <span className="archive-record-icons">
                {att && (
                  <button type="button" className="archive-icon-btn" aria-label={t('doctorPage.visits.record.downloadAriaLabel', { name: att.name || t('doctorPage.visits.record.attachmentFallbackName') })} title={att.name || t('doctorPage.visits.record.attachmentFallbackName')} onClick={() => triggerDownload(rec.attachmentId, att)}>
                    <IcoPaperclip size={16} aria-hidden="true" />
                  </button>
                )}
                <button type="button" className="archive-icon-btn" aria-label={t('doctorPage.visits.record.removeAriaLabel')} onClick={() => removeVisit(rec)}><IcoTrash size={15} aria-hidden="true" /></button>
              </span>
            </div>
            {rec.notes && (
              <div className="archive-record-body">
                {isLong && !isOpen ? rec.notes.slice(0, 140) + '… ' : rec.notes + ' '}
                {isLong && (
                  <button className="btn-link-inline" style={{ background: 'none', border: 0, color: 'var(--signal)', cursor: 'pointer', font: 'inherit', padding: 0 }} onClick={() => setExpanded(e => ({ ...e, [rec.id]: !isOpen }))}>
                    {isOpen ? t('doctorPage.visits.record.less') : t('doctorPage.visits.record.more')}
                  </button>
                )}
              </div>
            )}
          </div>
        );
      })}
    </>
  );
}

function DoctorPage({ doctors, setDoctors, visitRecords, setVisitRecords, calSystem, ping, isDecoy, locale }) {
  const [subTab, setSubTab] = useState('doctors');

  return (
    <div className="notif-tab">
      <div className="notif-page-title"><IcoBriefcase size={18} style={{ verticalAlign: '-3px', marginInlineEnd: 6 }} aria-hidden="true" />{t('doctorPage.page.title')}</div>

      <div className="archive-toolbar">
        <div className="archive-subtabs">
          <button className={subTab === 'doctors' ? 'on' : ''} onClick={() => setSubTab('doctors')}>{t('doctorPage.subtab.doctors')}</button>
          <button className={subTab === 'visits' ? 'on' : ''} onClick={() => setSubTab('visits')}>{t('doctorPage.subtab.visits')}</button>
        </div>
        {/* Fields are always visible now (v5, see header comment) — the FAB no longer toggles a
            form open/closed, it submits whichever subpage's <form> is currently active, via the
            HTML `form="…"` attribute rather than living inside that form itself. */}
        <button type="submit" form={subTab === 'doctors' ? 'doctor-add-form' : 'visit-add-form'} className="archive-add-fab" aria-label={subTab === 'doctors' ? t('doctorPage.fab.addDoctor') : t('doctorPage.fab.addVisit')}>
          <IcoPlus size={22} aria-hidden="true" />
        </button>
      </div>
      {subTab === 'doctors'
        ? <DoctorsSubPage doctors={doctors} setDoctors={setDoctors} ping={ping} isDecoy={isDecoy} locale={locale} />
        : <><VisitPrepCard/><VisitsSubPage visitRecords={visitRecords} setVisitRecords={setVisitRecords} doctors={doctors} calSystem={calSystem} ping={ping} isDecoy={isDecoy} locale={locale} /></>}
      <div style={{ height: 24 }} />
    </div>
  );
}

export { DoctorPage };
