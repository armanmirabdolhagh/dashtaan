// The wiki as a full-screen sub-page (2026-11-01, plan step 3: options C + a search box).
//
// WHY A SUB-PAGE. The wiki TAB is off by default (DEFAULT_ENABLED_TABS), on purpose: a visible
// sexual-health tab is a tell under the coercion threat model. So most women never found the
// answers. a deliberate product decision: keep the tab off, and open the wiki from the moment the question comes up
// (a late period, a missed dose, a danger-sign card) and from one search box at the top of
// Insights. This page is what those open. It is history-backed like every other `.notif-page`
// (App.jsx openWiki → pushState; × and the hardware back button both go through history.back()).
//
// DECOY. Every entry point is absent under decoy (App.jsx passes no opener), so this page is never
// reached in front of whoever is holding the phone. If decoy is switched on while it is open,
// `isDecoy` still switches the illustrations off, exactly as on the tab.
import React from 'react';
import { t } from './i18n.js';
import { useFocusTrap } from './lib.js';
import { Wiki } from './tabs/Wiki.jsx';
import { DangerCheck } from './DangerCheck.jsx';

export function WikiPage({ target, isDecoy, lifeStage, personal, onClose }) {
  const trap = useFocusTrap(true, onClose);
  const check = target && target.check;
  return (
    <div className="notif-page wiki-page" role="dialog" aria-modal="true" aria-label={t('wiki.page.title')} ref={trap}>
      <header className="notif-page-head">
        <button type="button" className="iconbtn" aria-label={t('wikiPage.header.closeAriaLabel')} onClick={onClose}>
          <span aria-hidden="true" style={{ fontSize: 22, lineHeight: 1 }}>×</span>
        </button>
        <div className="notif-page-title">{check ? t('dangerCheck.page.title') : t('wiki.page.title')}</div>
      </header>
      {/* The page already names the check, so the card inside it drops its own heading and intro. */}
      <div className="notif-desc notif-page-intro">{check ? t('dangerCheck.chooser.intro') : t('wiki.page.intro')}</div>
      {check
        ? <DangerCheck key={check} initialPath={check === 'choose' ? null : check}/>
        : (
          <Wiki isDecoy={isDecoy} lifeStage={lifeStage} personal={personal}
            initialArticleId={target && target.articleId} autoFocusSearch={!!(target && target.search)}/>
        )}
    </div>
  );
}
