// MRS (Menopause Rating Scale) periodic self-assessment page — added 2026-08-09. Same `.notif-page`
// shell as NotificationSettings.jsx/SymptomSettings.jsx/PostpartumSettings.jsx, for the same reason
// those exist as their own files: a multi-item form + a history list is more than a single settings
// row. As of the 2026-08-16 ProfileSettings absorption, reached from ProfileSettings.jsx's
// «پرسشنامهٔ علائم یائسگی (MRS)» ChevronRow, not directly from tabs/Settings.jsx — App.jsx wires
// onOpenMrsSettings only into <ProfileSettings>. (IA review 2026-08-22 caught this comment still
// describing the pre-2026-08-16 routing.)
//
// Entry-point gate (fixed 2026-08-22, IA review): the ChevronRow shows while `perimenopauseFlag`
// is set OR she already has MRS history (`mrsAssessments.length>0`), not `perimenopauseFlag`
// alone — this instrument targets peri-/post-menopausal symptoms specifically, so the flag is
// still what makes it relevant to a NEW user, but ProfileSettings.jsx's own header states
// "DEMOTE, DON'T HIDE (§9)" as the page's governing rule, and a flag toggled off (e.g. she
// reconsiders her life-stage answer) used to make the row — and her own past assessments —
// unreachable outright. See ProfileSettings.jsx's ChevronRow call site for the actual condition.
//
// Data model: see engine.js's MRS_ITEMS/mrsScoreFor/sanitizeMrsAssessments comments for the full
// design. This file only collects the 11-item form and renders the history list + trend; all
// scoring math is the shared `mrsScoreFor` helper so the form, this history list, and Insights'
// trend card can never disagree on arithmetic.
//
// the screening questionnaires assessment: unlike the other 8 candidate questionnaires
// the maintainers researched, MRS has an existing validated Persian translation (Allahverdipour et al. 2020;
// Jahangiry et al. 2020) — but this pass could not retrieve that translation's verbatim item
// wording (see engine.js's MRS_ITEMS comment), so the labels below are Dashtan's own rendering, NOT
// yet checked against the published translation. NOT-YET-NATIVE-SPEAKER/CLINICIAN-REVIEWED, same
// bar as everything else on AGENTS.md's clinical-copy list.
//
// REVISED 2026-08-09 (same day): the first pass shipped two real problems the maintainers caught after
// seeing the form live, not style nitpicks — (1) each item was a single bare word/phrase with no
// elaboration of what it covers (engine.js's MRS_ITEMS now carries the instrument's own official
// `desc` for all 11, not just item 2), and (2) the severity picker rendered unlabeled numbers
// because the label data existed but the JSX never used it (see MrsSeverityPicker's own comment).
import React, { useState } from 'react';
import { useFocusTrap } from './lib.js';
import { fmtDate, toLocaleDigits, todayISO } from './format.js';
import { MRS_ITEMS, MRS_SEVERITY_SCALE, genRecordId, mrsScoreFor } from './engine.js';
import { t } from './i18n.js';

const MRS_DOMAIN_LABELS = {
  somatic: 'mrsSettings.domain.somatic',
  psychological: 'mrsSettings.domain.psychological',
  urogenital: 'mrsSettings.domain.urogenital'
};
const MRS_DOMAIN_ORDER = ['somatic', 'psychological', 'urogenital'];

function MrsSeverityPicker({ value, onChange, ariaLabel }) {
  return (
    <div className="drsp-seg" role="group" aria-label={ariaLabel} style={{ marginTop: 6 }}>
      {MRS_SEVERITY_SCALE.map(({ v, labelKey }) => {
        const active = value === v;
        return (
          <button key={v} type="button"
            className={'drsp-seg-btn' + (active ? ' drsp-seg-active' : '')}
            aria-pressed={active}
            onClick={() => onChange(v)}>
            <span className="drsp-seg-val">{toLocaleDigits(v)}</span>
            <span className="drsp-seg-label">{t(labelKey)}</span>
          </button>
        );
      })}
    </div>
  );
}

function MrsSettings({ mrsAssessments, saveAll, calSystem, onClose, isDecoy }) {
  const trap = useFocusTrap(true, onClose);
  const [draft, setDraft] = useState({});

  const visibleAssessments = isDecoy ? [] : (mrsAssessments || []);
  const [showForm, setShowForm] = useState(visibleAssessments.length === 0);

  const answeredCount = Object.keys(draft).length;
  const complete = MRS_ITEMS.every(({ n }) => draft[n] != null);

  const submit = () => {
    if (!complete) return;
    const items = {};
    MRS_ITEMS.forEach(({ n }) => { items[String(n)] = draft[n]; });
    const next = [...(mrsAssessments || []), { id: genRecordId(), date: todayISO(), items, createdAt: Date.now() }];
    saveAll({ mrsAssessments: next });
    setDraft({});
    setShowForm(false);
  };

  const removeAssessment = id => {
    saveAll({ mrsAssessments: (mrsAssessments || []).filter(a => a.id !== id) });
  };

  const sorted = [...visibleAssessments].sort((a, b) => a.date < b.date ? 1 : -1); // newest first

  return (
    <div className="notif-page" role="dialog" aria-modal="true" aria-label={t('mrsSettings.header.title')} ref={trap}>
      <header className="notif-page-head">
        <button type="button" className="iconbtn" aria-label={t('mrsSettings.header.closeAriaLabel')} onClick={onClose}>
          <span aria-hidden="true" style={{ fontSize: 22, lineHeight: 1 }}>×</span>
        </button>
        <div className="notif-page-title">{t('mrsSettings.header.title')}</div>
      </header>

      <div className="notif-desc notif-page-intro">
        {t('mrsSettings.header.intro')}
      </div>

      {!showForm && (
        <button type="button" className="btn btn-signal" style={{ width: '100%', marginBottom: 16 }} onClick={() => { setDraft({}); setShowForm(true); }}>
          {t('mrsSettings.form.newAssessment')}
        </button>
      )}

      {showForm && (
        <div className="card" style={{ marginBottom: 16 }}>
          {MRS_DOMAIN_ORDER.map(domain => (
            <div key={domain} style={{ marginBottom: 18 }}>
              <div className="editor-section-title" style={{ marginBottom: 8, color: 'var(--text)' }}>{t(MRS_DOMAIN_LABELS[domain])}</div>
              {MRS_ITEMS.filter(i => i.domain === domain).map(item => (
                <div key={item.n} style={{ marginBottom: 16 }}>
                  <div style={{ fontSize: 13, color: 'var(--text)', fontWeight: 500 }}>{t(item.labelKey)}</div>
                  {item.descKey && <div style={{ fontSize: 12, color: 'var(--text-dim)', marginTop: 2, lineHeight: 1.6 }}>{t(item.descKey)}</div>}
                  <MrsSeverityPicker value={draft[item.n]} onChange={v => setDraft({ ...draft, [item.n]: v })} ariaLabel={t(item.labelKey)}/>
                </div>
              ))}
            </div>
          ))}
          <div className="notif-desc" style={{ marginBottom: 10 }}>
            {t('mrsSettings.form.answeredCount', { answered: toLocaleDigits(answeredCount), total: toLocaleDigits(MRS_ITEMS.length) })}
          </div>
          <button type="button" className="btn btn-signal" style={{ width: '100%' }} disabled={!complete} onClick={submit}>
            {t('mrsSettings.form.submit')}
          </button>
        </div>
      )}

      {sorted.length > 0 && (
        <>
          <div className="editor-section-title" style={{ margin: '4px 2px 8px', color: 'var(--text)' }}>{t('mrsSettings.history.title')}</div>
          {sorted.map((assessment, idx) => {
            const score = mrsScoreFor(assessment.items);
            const prev = sorted[idx + 1]; // next in the newest-first array = chronologically previous
            const prevScore = prev ? mrsScoreFor(prev.items) : null;
            const delta = prevScore ? score.total - prevScore.total : null;
            return (
              <div key={assessment.id} className="notif-row">
                <div className="notif-info">
                  <div className="notif-label">{t('mrsSettings.history.totalScore', { date: fmtDate(assessment.date, calSystem, { withYear: true }), score: toLocaleDigits(score.total) })}</div>
                  <div className="notif-desc">
                    {t('mrsSettings.history.scoreBreakdown', { somatic: toLocaleDigits(score.somatic), psychological: toLocaleDigits(score.psychological), urogenital: toLocaleDigits(score.urogenital) })}
                    {delta != null && (delta === 0 ? t('mrsSettings.delta.noChange') : delta > 0 ? t('mrsSettings.delta.increase', { delta: toLocaleDigits(delta) }) : t('mrsSettings.delta.decrease', { delta: toLocaleDigits(delta) }))}
                  </div>
                </div>
                <button type="button" className="iconbtn" aria-label={t('mrsSettings.history.deleteAriaLabel')} onClick={() => removeAssessment(assessment.id)}>
                  <span aria-hidden="true" style={{ fontSize: 18, lineHeight: 1 }}>×</span>
                </button>
              </div>
            );
          })}
        </>
      )}

      <div style={{ height: 24 }} />
    </div>
  );
}

export { MrsSettings, MRS_DOMAIN_LABELS, MRS_DOMAIN_ORDER };
