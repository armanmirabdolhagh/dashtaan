// Doctor-report PREVIEW page (2026-09-21).
//
// WHY THIS EXISTS. `MedicalReport` has always rendered into `.print-only` — a `display:none`
// container that only the print stylesheet reveals. So the one document in this app that a user
// is meant to hand to a clinician was the one document she could never look at before committing
// to it. The feature's own copy already promised otherwise («…تا مستقیماً به دکترت نشون بدی» —
// so you can show it to your doctor), and the gap between that promise and `window.print()` is
// where the whole iOS export episode came from. This page closes it: see the report, then export.
//
// IT DOES NOT TOUCH PRINTING, deliberately. The `.print-only` copy in App.jsx stays exactly as it
// is and remains the thing that prints; this page is a second, on-screen instance of the same
// component fed the same props. `.app` carries `.no-print` (`display:none !important` at print
// time), so when the user exports from here the browser still paginates the `.print-only` copy —
// the path that was just verified working on a real iPhone. Nothing about the export changes.
//
// 🔴 PAPER COLOURS ON PURPOSE. `.med-report` is `color:#000` on `background:#fff`, so inside a
// dark-mode-first app this renders as a white sheet. That is the point: a preview whose job is to
// show what the exported PDF will look like must not restyle the document it is previewing. The
// page shell around it carries the app's own theme; only the sheet is paper.
//
// Decoy: this adds no exposure. It receives `displayDays`/`displayProfile` like every other
// consumer, so under a decoy PIN it previews the stripped report — the same content the print
// path has always produced under decoy.
import React from 'react';
import { useFocusTrap } from './lib.js';
import { MedicalReport } from './components.jsx';
import { t } from './i18n.js';

// What goes into the report beyond the defaults. Moved here from the Data tab 2026-10-11: on this
// page each tick changes the document right below it, so she sees exactly what she is adding.
// All OFF by default (sanitizeReportInclude) — sex and DRSP are the most sensitive pages a third
// party could be handed (coercion threat model), and the DRSP rows only exist once she tracks DRSP.
function ReportOptions({ reportInclude, setReportInclude, drspEnabled }) {
  const toggle = key => setReportInclude({ ...reportInclude, [key]: !reportInclude[key] });
  const options = [
    { key: 'sex', label: t('dataTab.pdf.sexLabel') },
    ...(drspEnabled ? [{ key: 'drsp', label: t('dataTab.pdf.drspLabel') }] : []),
    // The multi-page daily grid is its own opt-in (2026-10-02); `drsp` alone prints the summary.
    ...(drspEnabled && reportInclude.drsp ? [{ key: 'drspDetail', label: t('dataTab.pdf.drspDetailLabel') }] : []),
  ];
  return (
    <div className="report-options">
      <div className="report-options-title">{t('dataTab.pdf.sensitiveTitle')}</div>
      {options.map(({ key, label }) => (
        <label key={key} className="report-option">
          <input type="checkbox" checked={!!reportInclude[key]} onChange={() => toggle(key)} aria-label={label} />
          <span>{label}</span>
        </label>
      ))}
      <div className="report-options-note">{t('dataTab.pdf.defaultNote')}</div>
    </div>
  );
}

function ReportPreview({ a, days, calSystem, reportInclude, setReportInclude, drspEnabled, mrsAssessments, onExport, onClose }) {
  const trap = useFocusTrap(true, onClose);

  return (
    <div className="notif-page report-preview" role="dialog" aria-modal="true"
      aria-label={t('reportPreview.header.title')} ref={trap}>
      <header className="notif-page-head">
        <button type="button" className="iconbtn" aria-label={t('reportPreview.header.closeAriaLabel')} onClick={onClose}>
          <span aria-hidden="true" style={{ fontSize: 22, lineHeight: 1 }}>{t('reportPreview.header.closeGlyph')}</span>
        </button>
        <div className="notif-page-title">{t('reportPreview.header.title')}</div>
      </header>

      <div className="notif-desc notif-page-intro">{t('reportPreview.header.intro')}</div>

      <ReportOptions reportInclude={reportInclude} setReportInclude={setReportInclude} drspEnabled={drspEnabled} />

      {/* The sheet. Scrolls with the page rather than in its own box — a nested scroll container
          inside a document preview is the same class of thing that broke the print output, and a
          long report inside a short scroller is worse to read on a phone than a long page. */}
      <div className="report-sheet">
        <MedicalReport a={a} days={days} calSystem={calSystem}
          reportInclude={reportInclude} drspEnabled={drspEnabled} mrsAssessments={mrsAssessments} />
      </div>

      {/* Export sits at the BOTTOM, after the document. The order is the argument: she has now
          seen what she is about to hand over, which is the whole reason this page exists. */}
      <div className="report-preview-actions">
        <button className="btn btn-signal" onClick={onExport}>{t('reportPreview.action.export')}</button>
        <div className="note" style={{ marginTop: 10 }}>{t('reportPreview.action.hint')}</div>
      </div>
    </div>
  );
}

export { ReportPreview };
