// Breast self-check page («خودآزمایی سینه», added 2026-09-26) — reached from the Data tab's row and
// from the notification-center item. A real tab (`tab==='breastcheck'`), like DoctorPage and
// TestsPage, so the header and bottom nav stay visible and the back button behaves like theirs.
//
// What it is for, in the order the page is laid out:
//   1. WHERE SHE IS this month (status card): the timing comes from breastCheck.js's schedule,
//      which follows her real periods and falls back to a fixed monthly rhythm without them.
//   2. RECORD IT in one tap — "as usual" — or say what changed. A change gets calm, concrete next
//      steps and a way into the doctor archive, never a verdict.
//   3. THE GUIDE: how to look and feel, what is normal, when to see a doctor, and the honest limit
//      of self-checks. It is a document, not t() keys: breastCheck/breastGuide.<locale>.js, loaded
//      for her locale only when this page opens (the Wiki's pattern).
//
// Threat model, decided per element:
//   · Under decoy the HISTORY is hidden (App passes the archive through applyArchiveDecoy, the
//     same "hide the history, not the section" call as DoctorPage/TestsPage) and the ILLUSTRATIONS
//     are not rendered (the Wiki precedent: a drawing of a body is the loudest tell on a screen).
//     The page and the guide text stay, because a missing section is its own tell.
//   · The reminder switch says outright that the notification never names the body part. That
//     promise is kept by notif.breastCheck.* being neutral in every locale — see
//     test/breast-check.test.js, which fails if any of them names it.
import React, { useEffect, useMemo, useState } from 'react';
import { TOAST_ERROR } from '../lib.js';
import { BREAST_CHECK_SIGNS, BREAST_CHECK_SIDES, BREAST_CHECK_NOTE_MAX } from '../breastCheck/breastCheck.js';
import { MirrorPosesIllustration, CoverageIllustration, PressureIllustration } from '../breastCheck/illustrations.jsx';
import { IcoSelfCheck, IcoTrash, IcoCheck } from '../icons.jsx';
import { fmtDate, toLocaleDigits, diff, todayISO, getLocale, baseLanguage } from '../format.js';
import { statusCopy } from '../breastCheck/statusCopy.js';
import { t } from '../i18n.js';

// One literal import() per locale, so Vite emits one chunk each and she downloads only hers.
// vite.config.js keeps the non-Persian chunks out of the precache (the Persian one stays, so the
// majority user has the guide offline from install); sw.js's runtime rule caches a chunk after
// its first use.
function loadGuide(lang) {
  switch (lang) {
    case 'en': return import('../breastCheck/breastGuide.en.js');
    case 'ar': return import('../breastCheck/breastGuide.ar.js');
    case 'ur': return import('../breastCheck/breastGuide.ur.js');
    case 'ps': return import('../breastCheck/breastGuide.ps.js');
    case 'es': return import('../breastCheck/breastGuide.es.js');
    case 'fr': return import('../breastCheck/breastGuide.fr.js');
    case 'hy': return import('../breastCheck/breastGuide.hy.js');
    default: return import('../breastCheck/breastGuide.fa.js');
  }
}

/**
 * The guide for the active locale. A failed fetch (offline, never opened in this language before)
 * falls back to the precached Persian guide — the same fallback t() gives a missing key — and only
 * reports failure if that fails too.
 */
function useGuide() {
  const lang = baseLanguage(getLocale());
  const [state, setState] = useState({ lang: null, guide: null, failed: false });
  useEffect(() => {
    let alive = true;
    loadGuide(lang)
      .catch(() => loadGuide('fa'))
      .then(m => { if (alive) setState({ lang, guide: m.BREAST_GUIDE, failed: false }); })
      .catch(() => { if (alive) setState({ lang, guide: null, failed: true }); });
    return () => { alive = false; };
  }, [lang]);
  return state.lang === lang ? state : { lang, guide: null, failed: false };
}

// Labels as static literals so test/i18n.test.js's scanner can see every key (a template key is
// invisible to it). Order follows BREAST_CHECK_SIGNS / BREAST_CHECK_SIDES.
const SIGN_LABEL_KEYS = {
  lump: 'breastCheck.sign.lump', armpit: 'breastCheck.sign.armpit', shape: 'breastCheck.sign.shape',
  skin: 'breastCheck.sign.skin', redness: 'breastCheck.sign.redness', nipple: 'breastCheck.sign.nipple',
  discharge: 'breastCheck.sign.discharge', pain: 'breastCheck.sign.pain',
  // `.other` would collide with the reserved plural category of the same name (test/i18n.test.js).
  other: 'breastCheck.sign.somethingElse',
};
const SIDE_LABEL_KEYS = { right: 'breastCheck.side.right', left: 'breastCheck.side.left', both: 'breastCheck.side.both' };

// How long the "next step" card stays after she records a change. Long enough to still be there
// when she comes back to book the appointment; it goes as soon as a later check is recorded.
const NEXT_STEP_DAYS = 30;

function latestRecord(records) {
  let latest = null;
  for (const r of records) {
    if (!latest || r.date > latest.date || (r.date === latest.date && r.createdAt > latest.createdAt)) latest = r;
  }
  return latest;
}

function ChangeForm({ onSave, onCancel, ping }) {
  const [side, setSide] = useState(null);
  const [signs, setSigns] = useState([]);
  const [note, setNote] = useState('');
  const toggleSign = id => setSigns(cur => (cur.includes(id) ? cur.filter(s => s !== id) : [...cur, id]));
  const save = () => {
    if (!signs.length) { ping(t('breastCheck.form.needSign'), TOAST_ERROR); return; }
    onSave({ result: 'changed', side, signs, note });
  };
  return (
    <div className="bc-form">
      <div className="bc-form-title">{t('breastCheck.form.title')}</div>
      <div className="bc-form-label" id="bc-signs-label">{t('breastCheck.form.signsLabel')}</div>
      <div className="bc-sign-grid" role="group" aria-labelledby="bc-signs-label">
        {BREAST_CHECK_SIGNS.map(id => (
          <button key={id} type="button" className={'symp-chip' + (signs.includes(id) ? ' active' : '')}
            aria-pressed={signs.includes(id)} onClick={() => toggleSign(id)}>
            {t(SIGN_LABEL_KEYS[id])}
          </button>
        ))}
      </div>
      <div className="bc-form-label" id="bc-side-label">{t('breastCheck.form.sideLabel')}</div>
      <div className="seg-toggle bc-side" role="group" aria-labelledby="bc-side-label">
        {BREAST_CHECK_SIDES.map(id => (
          <button key={id} type="button" className={side === id ? 'on' : ''} aria-pressed={side === id}
            onClick={() => setSide(cur => (cur === id ? null : id))}>
            {t(SIDE_LABEL_KEYS[id])}
          </button>
        ))}
      </div>
      <label className="bc-form-label" htmlFor="bc-note">{t('breastCheck.form.noteLabel')}</label>
      <textarea id="bc-note" className="field bc-note" rows={2} maxLength={BREAST_CHECK_NOTE_MAX} value={note}
        placeholder={t('breastCheck.form.notePlaceholder')} onChange={e => setNote(e.target.value)} />
      <div className="bc-form-actions">
        <button type="button" className="btn btn-signal" onClick={save}>{t('breastCheck.form.save')}</button>
        <button type="button" className="btn btn-ghost" onClick={onCancel}>{t('breastCheck.form.cancel')}</button>
      </div>
    </div>
  );
}

// Web notification permission, read at render. A restored backup or a new phone can bring the
// reminder back ON while this browser has never been asked; without this she would see a switch
// that is on and a reminder that never arrives. The native APK asks through its own plugin, where
// `Notification` is absent, so nothing shows there.
function notificationsBlocked() {
  return typeof Notification !== 'undefined' && Notification.permission !== 'granted';
}

function ReminderRow({ reminder, onOpenProfile }) {
  const [, setAsked] = useState(0);
  if (reminder.needsProfile) {
    return (
      <div className="bc-reminder bc-reminder-profile">
        <div className="notif-desc">{t('breastCheck.reminder.profileNeeded')}</div>
        <button type="button" className="btn btn-sm btn-quiet" onClick={onOpenProfile}>{t('breastCheck.reminder.openProfile')}</button>
      </div>
    );
  }
  if (!reminder.offered) return null;
  const row = (
    <label className="notif-row bc-reminder" style={{ cursor: 'pointer' }}>
      <div className="notif-info">
        <div className="notif-label">{t('breastCheck.reminder.label')}</div>
        <div className="notif-desc">{t('breastCheck.reminder.desc')}</div>
      </div>
      <span className="toggle">
        <input type="checkbox" checked={reminder.enabled} onChange={e => reminder.onToggle(e.target.checked)} />
        <div className="toggle-track" /><div className="toggle-thumb" />
      </span>
    </label>
  );
  if (!reminder.enabled || !notificationsBlocked()) return row;
  return (
    <>
      {row}
      <div className="bc-permission" role="note">
        <div className="notif-desc">{t('breastCheck.reminder.permissionNeeded')}</div>
        <button type="button" className="btn btn-sm btn-quiet" onClick={async () => {
          const result = await Notification.requestPermission();
          if (result !== 'granted') reminder.onPermissionDenied();
          setAsked(n => n + 1);
        }}>{t('breastCheck.reminder.allow')}</button>
      </div>
    </>
  );
}

function HistoryList({ records, calSystem, onDelete }) {
  if (!records.length) return null;
  const sorted = [...records].sort((x, y) => (x.date === y.date ? y.createdAt - x.createdAt : (x.date < y.date ? 1 : -1)));
  return (
    <section className="bc-section">
      <h3 className="bc-h">{t('breastCheck.history.title')}</h3>
      <ul className="bc-history">
        {sorted.map(r => {
          const date = fmtDate(r.date, calSystem);
          const changed = r.result === 'changed';
          return (
            <li key={r.id} className={'bc-history-item' + (changed ? ' changed' : '')}>
              <div className="bc-history-main">
                <div className="bc-history-head">
                  <span className="bc-history-date">{date}</span>
                  <span className="bc-history-result">
                    {changed ? t('breastCheck.history.changed') : <><IcoCheck size={14} aria-hidden="true" />{t('breastCheck.history.usual')}</>}
                  </span>
                </div>
                {changed && (
                  <div className="bc-history-tags">
                    {r.side && <span className="bc-tag">{t(SIDE_LABEL_KEYS[r.side])}</span>}
                    {r.signs.map(s => <span key={s} className="bc-tag">{t(SIGN_LABEL_KEYS[s])}</span>)}
                  </div>
                )}
                {changed && r.note && <div className="bc-history-note">{r.note}</div>}
              </div>
              <button type="button" className="alert-dismiss" aria-label={t('breastCheck.history.deleteAria', { date })}
                onClick={() => onDelete(r.id)}>
                <IcoTrash size={16} aria-hidden="true" />
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function Guide({ guide, isDecoy }) {
  const figures = [
    [<MirrorPosesIllustration key="poses" labels={guide.labels} caption={guide.figures.poses} />],
    [<CoverageIllustration key="coverage" labels={guide.labels} caption={guide.figures.coverage} />,
      <PressureIllustration key="pressure" labels={guide.labels} caption={guide.figures.pressure} />],
    [],
  ];
  return (
    <>
      <section className="bc-section">
        <h3 className="bc-h">{guide.when.title}</h3>
        <p className="bc-p">{guide.when.cycle}</p>
        <p className="bc-p">{guide.when.noCycle}</p>
      </section>

      <ol className="bc-steps">
        {guide.steps.map((step, i) => (
          <li key={step.title} className="bc-step">
            <div className="bc-step-head">
              <span className="bc-step-num" aria-hidden="true">{toLocaleDigits(i + 1)}</span>
              <h3 className="bc-h bc-step-title">{step.title}</h3>
            </div>
            <p className="bc-p">{step.text}</p>
            {!isDecoy && figures[i]}
          </li>
        ))}
      </ol>
      <p className="bc-tip">{guide.shower}</p>

      <section className="bc-section">
        <h3 className="bc-h">{guide.normal.title}</h3>
        <ul className="bc-list">{guide.normal.points.map(p => <li key={p}>{p}</li>)}</ul>
        <p className="bc-rule">{guide.normal.rule}</p>
      </section>

      <section className="bc-section bc-section-doctor">
        <h3 className="bc-h">{guide.doctor.title}</h3>
        <ul className="bc-list bc-list-signs">{guide.doctor.points.map(p => <li key={p}>{p}</li>)}</ul>
        <p className="bc-p">{guide.doctor.note}</p>
        <p className="bc-p bc-p-dim">{guide.doctor.wait}</p>
      </section>

      <section className="bc-section">
        <h3 className="bc-h">{guide.screening.title}</h3>
        <p className="bc-p">{guide.screening.text}</p>
      </section>

      <section className="bc-section">
        <h3 className="bc-h">{guide.pregnancy.title}</h3>
        <p className="bc-p">{guide.pregnancy.text}</p>
      </section>
    </>
  );
}

/**
 * @param {object}   props
 * @param {Array}    props.records    breast-check records, ALREADY decoy-filtered by App
 * @param {object}   props.schedule   breastCheckSchedule() for today
 * @param {object}   props.reminder   { offered, needsProfile, enabled, onToggle(checked), onPermissionDenied() }
 * @param {boolean}  props.adolescent show the adolescent framing instead of the reminder
 * @param {Function} props.onSave     ({result, side?, signs?, note?}) — App stamps date/id
 * @param {Function} props.onDelete   (id)
 * @param {Function} props.onFollowedUp (id) — she raised the change with a doctor; hides the card
 */
function BreastCheckPage({ records, schedule, reminder, adolescent, calSystem, isDecoy, ping, onSave, onDelete, onFollowedUp, onOpenDoctor, onOpenProfile }) {
  const { guide, failed } = useGuide();
  const [formOpen, setFormOpen] = useState(false);
  // An adolescent is told she does not need to check monthly, so the card must not then say
  // "now is a good time" — it offers logging without a rhythm, and never takes the due highlight.
  const status = adolescent ? { line: t('breastCheck.status.adolescent') } : statusCopy(schedule, calSystem);
  const cardState = adolescent ? 'anytime' : schedule.state;
  const today = todayISO();

  const nextStepRecord = useMemo(() => {
    const latest = latestRecord(records);
    return latest && latest.result === 'changed' && !latest.followedUp && diff(latest.date, today) <= NEXT_STEP_DAYS ? latest : null;
  }, [records, today]);

  const record = entry => {
    onSave(entry);
    setFormOpen(false);
    ping(t('breastCheck.record.saved'));
  };

  return (
    <div className="notif-tab bc-page">
      <div className="notif-page-title">
        <IcoSelfCheck size={18} style={{ verticalAlign: '-3px', marginInlineEnd: 6, color: 'var(--tangerine)' }} aria-hidden="true" />
        {t('breastCheck.page.title')}
      </div>
      {/* The intro's "once a month" is the adult framing; an adolescent reads her own section instead. */}
      {guide && !adolescent && <p className="bc-intro">{guide.intro}</p>}

      {adolescent && guide && (
        <section className="bc-card bc-card-soft">
          <h3 className="bc-h">{guide.adolescent.title}</h3>
          <p className="bc-p">{guide.adolescent.text}</p>
        </section>
      )}

      <section className="bc-card bc-status" data-state={cardState} aria-live="polite">
        <div className="bc-status-line">{status.line}</div>
        {status.sub && <div className="bc-status-sub">{status.sub}</div>}
        {formOpen
          ? <ChangeForm onSave={record} onCancel={() => setFormOpen(false)} ping={ping} />
          : (
            <div className="bc-actions">
              <button type="button" className="btn btn-signal" onClick={() => record({ result: 'usual' })}>
                <IcoCheck size={16} aria-hidden="true" />{t('breastCheck.record.usual')}
              </button>
              <button type="button" className="btn btn-quiet" onClick={() => setFormOpen(true)}>{t('breastCheck.record.changed')}</button>
            </div>
          )}
        {!adolescent && <ReminderRow reminder={reminder} onOpenProfile={onOpenProfile} />}
      </section>

      {nextStepRecord && (
        <section className="bc-card bc-next" role="note">
          <h3 className="bc-h">{t('breastCheck.next.title')}</h3>
          <p className="bc-p">{t('breastCheck.next.text')}</p>
          {guide && <p className="bc-p bc-p-dim">{guide.doctor.wait}</p>}
          <div className="bc-next-actions">
            <button type="button" className="btn btn-quiet" onClick={onOpenDoctor}>{t('breastCheck.next.doctorButton')}</button>
            <button type="button" className="btn btn-ghost" onClick={() => onFollowedUp(nextStepRecord.id)}>{t('breastCheck.next.followedUp')}</button>
          </div>
        </section>
      )}

      {guide
        ? <Guide guide={guide} isDecoy={isDecoy} />
        : <p className="note">{t(failed ? 'breastCheck.page.loadError' : 'breastCheck.page.loading')}</p>}

      <HistoryList records={records} calSystem={calSystem} onDelete={onDelete} />
      <div style={{ height: 24 }} />
    </div>
  );
}

export { BreastCheckPage };
