// Symptom-catalog settings page (2026-07-18) — originally split out of the Settings bottom-sheet
// drawer in App.jsx for the same reason as NotificationSettings.jsx: a 22-chip catalog picker is
// its own bounded config task, not a few rows in an already-overloaded quick-prefs sheet. Reuses
// the `.notif-page` full-screen shell so it matches NotifCenter/NotificationSettings rather than
// introducing a third page pattern. As of the 2026-08-16 ProfileSettings absorption, this page is
// reached from ProfileSettings.jsx's «مدیریت علائم نمایشی» row. Since 2026-09-23 that row opens it
// IN PLACE (`inline`), so App.jsx no longer mounts it as a page at all.
import React from 'react';
import { useFocusTrap } from './lib.js';
import { DEFAULT_ENABLED_SYMPTOMS, SYMPTOMS } from './symptoms.jsx';
import { t } from './i18n.js';


// `inline` (2026-09-23): rendered inside «پروفایل من»'s «مدیریت علائم نمایشی» disclosure row —
// no header, no dialog role, no focus trap. The page shell remains the default.
function SymptomSettings({ enabledSymptoms, saveAll, onClose, inline = false }) {
  const trap = useFocusTrap(!inline, onClose || (() => {}));
  const shellProps = inline
    ? { className: 'symptom-settings-inline' }
    : { className: 'notif-page', role: 'dialog', 'aria-modal': 'true', 'aria-label': t('symptomSettings.header.title'), ref: trap };

  return (
    <div {...shellProps}>
      {!inline && (
        <header className="notif-page-head">
          <button type="button" className="iconbtn" aria-label={t('symptomSettings.header.closeAriaLabel')} onClick={onClose}>
            <span aria-hidden="true" style={{ fontSize: 22, lineHeight: 1 }}>×</span>
          </button>
          <div className="notif-page-title">{t('symptomSettings.header.title')}</div>
        </header>
      )}

      <div className="notif-desc notif-page-intro">
        {t('symptomSettings.header.intro')}
      </div>

      <div style={{ display: 'flex', gap: 8, marginBottom: 12, flexWrap: 'wrap' }}>
        <button className="btn-sm btn btn-ghost" style={{ width: 'auto', fontSize: 12 }} onClick={() => saveAll({ enabledSymptoms: DEFAULT_ENABLED_SYMPTOMS })}>{t('symptomSettings.action.defaultBtn')}</button>
        <button className="btn-sm btn btn-ghost" style={{ width: 'auto', fontSize: 12 }} onClick={() => saveAll({ enabledSymptoms: null })}>{t('symptomSettings.action.allBtn')}</button>
      </div>

      <div className="symptom-grid" style={{ gap: 6 }}>
        {SYMPTOMS.map(s => {
          const active = enabledSymptoms == null || enabledSymptoms.includes(s.id);
          return (
            <button key={s.id} type="button"
              className={'symp-chip' + (active ? ' active' : '')}
              aria-pressed={active}
              style={{ fontSize: 12, padding: '6px 10px' }}
              onClick={() => {
                const cur = enabledSymptoms ?? SYMPTOMS.map(x => x.id);
                const next = cur.includes(s.id) ? cur.filter(x => x !== s.id) : [...cur, s.id];
                saveAll({ enabledSymptoms: next.length === SYMPTOMS.length ? null : next });
              }}>
              {t(s.labelKey)}
            </button>
          );
        })}
      </div>
      {!inline && <div style={{ height: 24 }}/>}
    </div>
  );
}

export { SymptomSettings };
