// The «آزمایشی» pill and badge (moved out of PersonalAnswers.jsx 2026-12-21, unchanged). A leaf: it
// imports only React and i18n, so components.jsx can render it on the Urdu/Pashto guides
// (translationReview.js) without importing PersonalAnswers.jsx, which imports components.jsx.
import React from 'react';
import { t } from './i18n.js';

/** The «آزمایشی» pill: the app's neutral status badge (the Insights confidence pill's low tier),
 *  so it reads as a label, not as a new kind of control. */
export function ExperimentalPill() {
  return <span className="conf-badge conf-low experimental-badge">{t('experimental.badge.label')}</span>;
}

/** The pill plus its one-line meaning. Shared by every experimental surface. */
export function ExperimentalBadge() {
  return (
    <div className="experimental-flag">
      <ExperimentalPill/>
      <span className="experimental-note">{t('experimental.badge.note')}</span>
    </div>
  );
}
