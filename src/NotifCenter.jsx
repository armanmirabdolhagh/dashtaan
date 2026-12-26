// Notification center (2026-07-11, promoted to a real tab 2026-08-06+3) — the notifications feed,
// per the design Figma notification screen (cream feed, colored speech-bubble cards, checkmark
// to mark read, greyed "Old Notify" section below). Replaces BOTH the old bell drawer (whose
// notification-settings toggles moved to the Settings drawer, later the Settings tab, in App.jsx)
// and the Today tab's inline alert banners + DailyFeed (user decision: move everything here).
// Originally a fixed-overlay dialog opened from the header bell icon; now App.jsx renders it as
// tab content (goTab('notifications')) instead, same treatment as the Settings tab — see
// tabs/Settings.jsx's header comment for the reasoning that applies here too. No more onClose/
// focus trap/role=dialog: leaving this "page" now means switching tabs, like any other tab.
//
// Data flow: App derives today's items via notifItemsForToday (feed.js) — needed there anyway
// for the unread bell badge — and passes them in. Read state is the persisted `notifRead` map
// ({key: {t,title,text,icon,tone}}, sanitized/pruned to 7 days by sanitizeNotifRead in engine.js).
// Marking an item read snapshots its content into notifRead so it can still be shown under
// «دیده‌شده‌ها» after the underlying data changes and the item can no longer be re-derived.
import React from 'react';
import { fmtDate } from './format.js';
import { IcoBell, IcoBriefcase, IcoCal, IcoCheck, IcoDrop, IcoInsight, IcoMoon, IcoNote, IcoOvulation, IcoPill, IcoPms, IcoSun, IcoThermo } from './icons.jsx';
import { t } from './i18n.js';
import { isNotifRead } from './feed.js';

const ICONS = { insight: IcoInsight, moon: IcoMoon, sun: IcoSun, bell: IcoBell, note: IcoNote };

// What a card is ABOUT, by its id (2026-12-25). feed.js marks most of them `insight`, so nearly every
// card wore the Insights tab's bar chart. Kept here, not in feed.js: it is only a picture, and that
// field is pinned to the native apps' feed. An id that is not listed keeps feed.js's icon.
const SUBJECT_ICONS = {
  phase: IcoCal, missingData: IcoCal, predictionPending: IcoCal, unusuallyLongCycle: IcoCal, noPeriodAsk: IcoCal, noPeriodLong: IcoCal,
  periodAlert: IcoDrop, blood_color_period: IcoDrop, blood_color_spotting: IcoDrop, bleedAfterLongGap: IcoDrop,
  pmsAlert: IcoPms, fertileAlert: IcoOvulation, fertileUnconfirmed: IcoOvulation,
  contraception: IcoPill, injectableLate: IcoPill, missedDoseNoBleed: IcoPill, emergencyPillLate: IcoPill,
  bbt_action: IcoThermo, lowAdherence: IcoThermo, doctorVisit: IcoBriefcase,
};
const iconFor = it => SUBJECT_ICONS[it.key.split(':')[1]] || ICONS[it.icon] || IcoInsight;

// The read list keeps each alert's title and text for a week, as she saw them. Under decoy those words can name her
// pregnancy or her method (2026-12-23, fix list P5), so there it holds only today's decoy items, in their own words.
function readHistory(items, notifRead, isDecoy) {
  if (isDecoy) return items.filter(it => notifRead[it.key]);
  return Object.entries(notifRead).map(([key, e]) => ({ key, ...e })).sort((x, y) => y.t - x.t);
}

// `onOpenArticle` is null under decoy; `adolescent` swaps the pregnancy-test article for the one about the first years.
function NotifCenter({ items, notifRead, onMarkRead, calSystem, onAction, isDecoy, onOpenArticle, adolescent }) {
  const unread = items.filter(it => !isNotifRead(it, notifRead));
  // Read history, newest first. Includes items read earlier today plus up to 7 prior days
  // (older entries are pruned by sanitizeNotifRead on every save/load).
  const old = readHistory(items, notifRead, isDecoy);

  const card = (it, isOld) => {
    const Ic = iconFor(it);
    return (
      <article key={it.key} className={'ncard ncard-' + (isOld ? 'old' : it.tone)}>
        {!isOld && <span className="ncard-bubble" aria-hidden="true"><Ic size={18}/></span>}
        <div className="ncard-title">{it.title}</div>
        <div className="ncard-text">{it.text}</div>
        {!isOld && it.action && onAction && (
          <button type="button" className="btn-sm btn btn-ghost ncard-action" onClick={() => onAction(it.action)}>
            {it.actionLabel || t('notifCenter.action.view')}
          </button>
        )}
        {!isOld && it.lateArticle && onOpenArticle && (
          <button type="button" className="btn-sm btn btn-ghost ncard-action"
            onClick={() => onOpenArticle(adolescent ? 'puberty-menarche' : 'pregnancy-tests')}>
            {adolescent ? t('wikiMoment.late.pubertyLink') : t('wikiMoment.late.pregnancyLink')}
          </button>
        )}
        {/* A tick alone looked like a status, not a button (2026-12-25): it says what it does. */}
        {!isOld && (
          <button type="button" className="ncard-check" onClick={() => onMarkRead(it)}>
            <IcoCheck size={16} aria-hidden="true"/>{t('notifCenter.action.markReadAriaLabel')}
          </button>
        )}
        {isOld && <div className="ncard-date">{fmtDate(it.key.slice(0, 10), calSystem)}</div>}
      </article>
    );
  };

  return (
    <div className="notif-tab">
      <div className="notif-page-title">{t('notifCenter.header.title')}</div>

      <div className="notif-section-label">{t('notifCenter.section.new')}</div>
      {unread.length === 0
        ? <div className="notif-empty">{t('notifCenter.section.empty')}</div>
        : unread.map(it => card(it, false))}

      {old.length > 0 && (
        <>
          <hr className="notif-divider"/>
          <div className="notif-section-label">{t('notifCenter.section.old')}</div>
          {old.map(it => card(it, true))}
        </>
      )}
      <div style={{ height: 24 }}/>
    </div>
  );
}

export { NotifCenter };
