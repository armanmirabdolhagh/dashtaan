// Pregnancy/postpartum-settings page (added 2026-07-30, extended 2026-08-01) — same `.notif-page`
// shell as NotificationSettings.jsx / SymptomSettings.jsx, for the same reason those two exist as
// their own files rather than being inlined in App.jsx's Settings drawer: a date picker + toggles +
// a status readout is more than a single quick-pref row, and the drawer is deliberately kept a
// bounded, scrollable-in-one-glance sheet (see App.jsx's own comment on that split). As of the
// 2026-08-16 ProfileSettings absorption, reached from ProfileSettings.jsx's «بارداری و دوران پس از
// زایمان» ChevronRow, not directly from tabs/Settings.jsx — App.jsx wires
// onOpenPostpartumSettings only into <ProfileSettings>. (IA review 2026-08-22 caught this comment
// still describing the pre-2026-08-16 routing.)
//
// One page, two life stages in sequence: "در حال حاضر باردارم" (pregnantSince, undated-by-the-user —
// the app stamps todayISO() at toggle time) comes first and needs no date from her; once she
// actually delivers, she comes back to this SAME page and enters the real date below, which
// transitions her into the postpartum flow and clears the pregnancy flag automatically. See the
// `pregnantSince`/`postpartum` param comments on analyze() in engine.js for what each one drives
// (prediction suspension, confidence cap, lochia reclassification, LAM status) — this file only
// collects the inputs and displays the engine's own status fields back; it contains no clinical
// logic of its own.
import React, { useState } from 'react';
import { useFocusTrap } from './lib.js';
import { JalaliPicker } from './components.jsx';
import { fmtDate, todayISO } from './format.js';
import { t } from './i18n.js';

// `inline` (2026-09-23): rendered inside «پروفایل من»'s «بارداری و پس از زایمان» disclosure row —
// no header, no dialog role, no focus trap. The page shell remains the default.
function PostpartumSettings({ postpartumSince, postpartumBreastfeeding, pregnantSince, a, saveAll, onPostpartumClear, onPregnancyEnd, calSystem, onClose, inline = false }) {
  const trap = useFocusTrap(!inline, onClose || (() => {}));
  const [pendingDate, setPendingDate] = useState(postpartumSince);
  // Two-step, in place (2026-09-24): no native confirm() — an unstyled system dialog is a tell.
  const [confirmEnd, setConfirmEnd] = useState(false);

  const applyDate = () => {
    if (!pendingDate) return;
    saveAll({ postpartumSince: pendingDate, pregnantSince: null });
  };
  const clearDate = () => {
    setPendingDate(null);
    onPostpartumClear();
  };
  // Unticking is an implicit end of pregnancy (archived only past the mis-tap tolerance); the
  // button below is the explicit one. Both go through App.jsx's onPregnancyEnd.
  const togglePregnant = checked => {
    if (checked) saveAll({ pregnantSince: todayISO(), postpartumSince: null, postpartumBreastfeeding: false });
    else if (onPregnancyEnd) onPregnancyEnd(false);
    else saveAll({ pregnantSince: null });
  };

  return (
    <div {...(inline
      ? { className: 'postpartum-settings-inline' }
      : { className: 'notif-page', role: 'dialog', 'aria-modal': 'true', 'aria-label': t('postpartumSettings.header.title'), ref: trap })}>
      {!inline && (
        <header className="notif-page-head">
          <button type="button" className="iconbtn" aria-label={t('postpartumSettings.header.closeAriaLabel')} onClick={onClose}>
            <span aria-hidden="true" style={{ fontSize: 22, lineHeight: 1 }}>×</span>
          </button>
          <div className="notif-page-title">{t('postpartumSettings.header.title')}</div>
        </header>
      )}

      {!postpartumSince && (
        <>
          <label className="notif-row" style={{ cursor: 'pointer' }}>
            <div className="notif-info">
              <div className="notif-label">{t('postpartumSettings.currentlyPregnant.label')}</div>
              <div className="notif-desc">
                {t('postpartumSettings.currentlyPregnant.desc')}
              </div>
            </div>
            <span className="toggle">
              <input type="checkbox" checked={!!pregnantSince} onChange={e => togglePregnant(e.target.checked)} />
              <div className="toggle-track" /><div className="toggle-thumb" />
            </span>
          </label>
          {pregnantSince && (
            <div className="notif-row" style={{ border: 0 }}>
              <div className="notif-info">
                <div className="notif-label">{t('postpartumSettings.fromDate.label')}</div>
                <div className="notif-desc">{fmtDate(pregnantSince, calSystem, { withYear: true })}</div>
              </div>
            </div>
          )}
          {/* «بارداری‌ام تمام شد» (added 2026-09-24): neutral on purpose — it never asks how or why.
              Distinct from entering a delivery date below, which is the birth path. */}
          {pregnantSince && onPregnancyEnd && (
            <div className="notif-row pregnancy-end-row" style={{ border: 0, flexDirection: 'column', alignItems: 'stretch' }}>
              <div className="notif-desc">{t('postpartumSettings.pregnancyEnd.desc')}</div>
              {!confirmEnd ? (
                <button type="button" className="btn btn-ghost pregnancy-end-btn" style={{ width: '100%', marginTop: 8 }}
                  onClick={() => setConfirmEnd(true)}>{t('postpartumSettings.pregnancyEnd.button')}</button>
              ) : (
                <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
                  <button type="button" className="btn pregnancy-end-confirm" style={{ flex: 1 }}
                    onClick={() => { setConfirmEnd(false); onPregnancyEnd(true); }}>{t('postpartumSettings.pregnancyEnd.confirm')}</button>
                  <button type="button" className="btn btn-ghost" style={{ flex: 1 }}
                    onClick={() => setConfirmEnd(false)}>{t('postpartumSettings.pregnancyEnd.cancel')}</button>
                </div>
              )}
            </div>
          )}
        </>
      )}

      <div className="notif-desc notif-page-intro">
        {t('postpartumSettings.delivery.intro')}
      </div>

      {!postpartumSince ? (
        <>
          <JalaliPicker valueIso={pendingDate} onChangeIso={setPendingDate} calSystem={calSystem} />
          <button className="btn btn-ghost" style={{ width: '100%', marginTop: 10 }} onClick={applyDate}>
            {t('postpartumSettings.delivery.saveDate')}
          </button>
        </>
      ) : (
        <>
          <div className="notif-row" style={{ borderBottom: '1px solid var(--line)', paddingBottom: 12, marginBottom: 4 }}>
            <div className="notif-info">
              <div className="notif-label">{t('postpartumSettings.delivery.recordedDate')}</div>
              <div className="notif-desc">{fmtDate(postpartumSince, calSystem, { withYear: true })}</div>
            </div>
          </div>

          <label className="notif-row" style={{ cursor: 'pointer' }}>
            <div className="notif-info">
              <div className="notif-label">{t('postpartumSettings.breastfeeding.label')}</div>
              <div className="notif-desc">{t('postpartumSettings.breastfeeding.desc')}</div>
            </div>
            <span className="toggle">
              <input type="checkbox" checked={postpartumBreastfeeding}
                onChange={e => saveAll({ postpartumBreastfeeding: e.target.checked })} />
              <div className="toggle-track" /><div className="toggle-thumb" />
            </span>
          </label>

          {/* Factual echo of analyze()'s own lamLikelyEffective — never a recommendation, never
              phrased as "you're protected." LAM's three published conditions, stated plainly. */}
          {a && a.lamLikelyEffective != null && (
            <div className="notif-row" style={{ border: 0 }}>
              <div className="notif-info">
                <div className="notif-label">{t('postpartumSettings.lam.label')}</div>
                <div className="notif-desc">
                  {a.lamLikelyEffective
                    ? t('postpartumSettings.lam.active')
                    : t('postpartumSettings.lam.inactive')}
                </div>
              </div>
            </div>
          )}

          <button className="btn btn-ghost" style={{ width: '100%', marginTop: 10 }} onClick={clearDate}>
            {t('postpartumSettings.delivery.clearDate')}
          </button>
        </>
      )}

      {!inline && <div style={{ height: 24 }} />}
    </div>
  );
}

export { PostpartumSettings };
