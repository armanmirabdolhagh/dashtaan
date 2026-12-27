// Asks before the browser does (2026-12-25). The push-relay effect in App.jsx used to call
// Notification.requestPermission() by itself the moment onboarding ended: a browser dialog over the
// tour, with no word on what it was for, and iPhone refuses a request that does not come from a tap.
// Browsers remember a refusal, so an unexplained first ask can cost her every reminder for good.
//
// Shown once ever: `seenTours.notifPermission` (device-only, reset by a wipe, the same key Android's
// NotifPermissionPrompt uses). «فعلاً نه» switches the relay setting off, so Settings never shows a
// switch that is on while the browser has given no permission.
import { t } from './i18n.js';
import { IcoNotification } from './icons.jsx';

export const NOTIF_PERMISSION_ASKED = 'notifPermission';

export function readNotifPermission() {
  return typeof window !== 'undefined' && 'Notification' in window ? window.Notification.permission : 'unsupported';
}

// What a reminder switch SHOWS in Settings (2026-12-26, the web twin of Android/iPhone NotifPermissionPrompt.shownOn):
// on only when she wants it AND the browser lets notifications through, so a refusal never leaves a switch showing on
// that delivers nothing. Her stored choice is kept: allowing later brings back what she had on. hideContent is not a
// reminder. A browser with no Notification API ('unsupported') is left as it was: there is nothing to allow there.
export function notifSwitchShownOn({ wanted, key, permission }) {
  return !!wanted && (permission === 'granted' || permission === 'unsupported' || key === 'hideContent');
}

// Fails closed: anything but an undecided browser, in her own vault, with reminders wanted, is «no».
export function notifPermissionAskDue({ permission, isDecoy, relayOn, seenTours, tab }) {
  return permission === 'default' && !isDecoy && !!relayOn && tab === 'calendar'
    && !(seenTours && seenTours[NOTIF_PERMISSION_ASKED]);
}

export function NotifPermissionCard({ onAllow, onLater }) {
  return (
    <section className="notif-ask" aria-label={t('notifAsk.card.title')}>
      <div className="notif-ask-title"><IcoNotification size={20} aria-hidden="true"/>{t('notifAsk.card.title')}</div>
      <p className="notif-ask-body">{t('notifAsk.card.body')}</p>
      <div className="notif-ask-actions">
        <button type="button" className="btn btn-signal btn-sm" onClick={onAllow}>{t('notifAsk.card.allow')}</button>
        <button type="button" className="btn btn-ghost btn-sm" onClick={onLater}>{t('notifAsk.card.later')}</button>
      </div>
    </section>
  );
}
