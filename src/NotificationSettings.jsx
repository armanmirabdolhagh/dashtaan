import React from 'react';
import { useFocusTrap, TOAST_ERROR } from './lib.js';
import { toLocaleDigits } from './format.js';
import { STALE_APP_WARNING_DAYS, reminderHours, formatReminderHour, REMINDER_FROM_OPTIONS, REMINDER_UNTIL_OPTIONS, DAILY_LOG_HOUR_OPTIONS } from './notifications.js';
import { subscribeToPushRelay, unsubscribeFromPushRelay } from './pushRelay.js';
import { t } from './i18n.js';
import { withBreastCheckReminder } from './breastCheck/breastCheck.js';
import { todayISO } from './format.js';
import { PageLinkRow } from './settingsRows.jsx';
import { notifSwitchShownOn, readNotifPermission } from './NotifPermissionCard.jsx';

// User-facing copy for subscribeToPushRelay()'s machine-readable failure reasons (see
// pushRelay.js's own comment on why it returns a tag rather than a message itself).
const PUSH_RELAY_ERROR_KEY_MAP = {
  unsupported: 'notifSettings.pushRelay.unsupported',
  'not-configured': 'notifSettings.pushRelay.notConfigured',
  'permission-denied': 'notifSettings.pushRelay.permissionDenied',
  'subscribe-failed': 'notifSettings.pushRelay.subscribeFailed',
  'relay-unreachable': 'notifSettings.pushRelay.relayUnreachable'
};

const TOGGLES = [
  { key: 'period', labelKey: 'notifSettings.toggles.period.label', descKey: 'notifSettings.toggles.period.desc' },
  { key: 'pms', labelKey: 'notifSettings.toggles.pms.label', descKey: 'notifSettings.toggles.pms.desc' },
  { key: 'ovulation', labelKey: 'notifSettings.toggles.ovulation.label', descKey: 'notifSettings.toggles.ovulation.desc' },
  { key: 'dailyLog', labelKey: 'notifSettings.toggles.dailyLog.label', descFn: s => t('notifSettings.toggles.dailyLog.desc', { time: formatReminderHour(reminderHours(s).dailyLog) }) },
  { key: 'doctorVisit', labelKey: 'notifSettings.toggles.doctorVisit.label', descKey: 'notifSettings.toggles.doctorVisit.desc' },
  { key: 'backupNudge', labelKey: 'notifSettings.toggles.backupNudge.label', descKey: 'notifSettings.toggles.backupNudge.desc' },
  { key: 'staleAppWarning', labelKey: 'notifSettings.toggles.staleAppWarning.label', descFn: () => t('notifSettings.toggles.staleAppWarning.desc', { days: toLocaleDigits(STALE_APP_WARNING_DAYS) }) },
  { key: 'dailyQuote', labelKey: 'notifSettings.toggles.dailyQuote.label', descKey: 'notifSettings.toggles.dailyQuote.desc' },
  // The only CLINICAL notification in this list — every other one is a date, a reminder or a
  // housekeeping warning. Its description says plainly that it repeats a fixed number of times and
  // then stops, because "will this nag me?" is the actual question someone weighs before leaving a
  // health alert switched on.
  { key: 'coOccurrence', labelKey: 'notifSettings.toggles.coOccurrence.label', descKey: 'notifSettings.toggles.coOccurrence.desc' },
  // Digital Twin plan Section 6 (2026-09-21). Opt-in (default off), same posture as dailyQuote
  // — a discretionary nudge, not an essential health alert.
  { key: 'habitNudge', labelKey: 'notifSettings.toggles.habitNudge.label', descKey: 'notifSettings.toggles.habitNudge.desc' },
];

// One hour picker (2026-10-29). 24 is reminderUntil's "no limit".
function HourRow({ settingKey, label, desc, value, options, onPick }) {
  return (
    <label className={'notif-row notif-hour-row notif-row-' + settingKey} data-notif-key={settingKey}>
      <div className="notif-info"><div className="notif-label">{label}</div>{desc && <div className="notif-desc">{desc}</div>}</div>
      <select className="field notif-hour-select" value={value} onChange={e => onPick(settingKey, Number(e.target.value))}>
        {options.map(h => <option key={h} value={h}>{h === 24 ? t('notifSettings.hours.until.none') : formatReminderHour(h)}</option>)}
      </select>
    </label>
  );
}

// `inline` (2026-09-23): rendered inside the Settings page's «تنظیم اعلان‌ها» disclosure row
// instead of as a full-screen dialog — no header, no focus trap, no dialog role; the row's own
// label and description stand in for the page title. The page shell remains the default.
function NotificationSettings({ notifSettings, setNotifSettings, saveAll, ping, onClose, onOpenBreastCheck, inline = false }) {
  const trap = useFocusTrap(!inline, onClose || (() => {}));
  // The browser's answer, re-read after each request so a switch she just allowed shows on at once.
  const [permission, setPermission] = React.useState(readNotifPermission);
  const ask = async () => { const perm = await window.Notification.requestPermission(); setPermission(perm); return perm; };

  const update = (key, value) => {
    const next = { ...notifSettings, [key]: value };
    setNotifSettings(next);
    saveAll({ notifSettings: next });
  };

  const hours = reminderHours(notifSettings);
  const shellProps = inline
    ? { className: 'notification-settings-inline' }
    : { className: 'notif-page notification-settings-page', role: 'dialog', 'aria-modal': 'true', 'aria-label': t('notifSettings.header.title'), ref: trap };
  return (
    <div {...shellProps}>
      {!inline && (
        <header className="notif-page-head">
          <button type="button" className="iconbtn" aria-label={t('notifSettings.header.closeAriaLabel')} onClick={onClose}>
            <span aria-hidden="true" style={{ fontSize: 22, lineHeight: 1 }}>×</span>
          </button>
          <div className="notif-page-title">{t('notifSettings.header.title')}</div>
        </header>
      )}

      <div className="notif-desc notif-page-intro">
        {t('notifSettings.header.intro')}
      </div>

      {/* The whole row is a <label> (not just the switch) so tapping the title/description also
          toggles the setting — a native <label>+<input> association forwards the click/tap to
          the nested checkbox from anywhere inside it, no extra JS handler needed, and it keeps
          the existing async permission-check logic on the input's own onChange untouched. */}
      <label className="notif-row notif-row-hide-content" data-notif-key="hideContent" style={{ borderBottom: '1px solid var(--line)', paddingBottom: 12, marginBottom: 4, cursor: 'pointer' }}>
        <div className="notif-info">
          <div className="notif-label">{t('notifSettings.hideContent.label')}</div>
          <div className="notif-desc">{t('notifSettings.hideContent.desc')}</div>
        </div>
        <span className="toggle">
          <input type="checkbox" checked={notifSettings.hideContent} onChange={e => update('hideContent', e.target.checked)}/>
          <div className="toggle-track"/><div className="toggle-thumb"/>
        </span>
      </label>

      {/* While the browser refuses, every reminder below shows off; this says why and where to change it. */}
      {permission === 'denied' && <div className="notif-desc notif-permission-denied" role="note">{t('notifSettings.pushRelay.permissionDenied')}</div>}

      {TOGGLES.map(({ key, labelKey, descKey, descFn }) => (
        <label key={key} className={'notif-row notif-row-' + key} data-notif-key={key} style={{ cursor: 'pointer' }}>
          <div className="notif-info"><div className="notif-label">{t(labelKey)}</div><div className="notif-desc">{descFn ? descFn(notifSettings) : t(descKey)}</div></div>
          <span className="toggle">
            <input type="checkbox" checked={notifSwitchShownOn({ wanted: notifSettings[key], key, permission })} onChange={async e => {
              const checked = e.target.checked;
              if (checked && 'Notification' in window) {
                if (Notification.permission !== 'granted') {
                  const perm = await ask();
                  if (perm !== 'granted') {
                    ping(t('notifSettings.pushRelay.permissionDenied'), TOAST_ERROR);
                    return;
                  }
                }
              }
              update(key, checked);
            }}/>
            <div className="toggle-track"/><div className="toggle-thumb"/>
          </span>
        </label>
      ))}

      {/* Her hours (2026-10-29): when the day's reminders start, when they stop, and, while the
          daily-log reminder is on, its own time, offered only inside the window. */}
      <div className="notif-hours">
        <div className="notif-label notif-hours-title">{t('notifSettings.hours.title')}</div>
        <HourRow settingKey="reminderFrom" label={t('notifSettings.hours.from.label')} desc={t('notifSettings.hours.from.desc')}
          value={hours.from} options={REMINDER_FROM_OPTIONS} onPick={update} />
        {notifSettings.dailyLog && (
          <HourRow settingKey="dailyLogHour" label={t('notifSettings.hours.dailyLog.label')}
            value={hours.dailyLog} options={DAILY_LOG_HOUR_OPTIONS.filter(h => h < hours.until)} onPick={update} />
        )}
        <HourRow settingKey="reminderUntil" label={t('notifSettings.hours.until.label')} desc={t('notifSettings.hours.until.desc')}
          value={hours.until} options={REMINDER_UNTIL_OPTIONS} onPick={update} />
      </div>

      {/* Breast self-check reminder (2026-09-26). It is switched ON only from the breast-check page,
          where its eligibility (life stage, not an adolescent) and what it does are explained. Here:
          while it is on, a switch to turn it off (the one place people look to silence a
          notification); while it is off, a link to that page, so someone looking for it here is
          not left thinking it does not exist. Same helper as the page, so `breastCheckSince` is
          cleared identically from either side. */}
      {!notifSettings.breastCheck && onOpenBreastCheck && (
        <PageLinkRow className="notif-row-breastCheck-link" label={t('notifSettings.toggles.breastCheck.label')}
          desc={t('notifSettings.toggles.breastCheck.offDesc')} onClick={onOpenBreastCheck} />
      )}
      {notifSettings.breastCheck && (
        <label className="notif-row notif-row-breastCheck" data-notif-key="breastCheck" style={{ cursor: 'pointer' }}>
          <div className="notif-info">
            <div className="notif-label">{t('notifSettings.toggles.breastCheck.label')}</div>
            <div className="notif-desc">{t('notifSettings.toggles.breastCheck.desc')}</div>
          </div>
          <span className="toggle">
            <input type="checkbox" checked={notifSwitchShownOn({ wanted: true, key: 'breastCheck', permission })} onChange={async e => {
              if (e.target.checked && 'Notification' in window && Notification.permission !== 'granted') {
                if (await ask() !== 'granted') { ping(t('notifSettings.pushRelay.permissionDenied'), TOAST_ERROR); return; }
                return; // still on in storage; allowing is what she asked for
              }
              const next = withBreastCheckReminder(notifSettings, e.target.checked, todayISO());
              setNotifSettings(next);
              saveAll({ notifSettings: next });
            }}/>
            <div className="toggle-track"/><div className="toggle-thumb"/>
          </span>
        </label>
      )}

      {/* Push relay (added 2026-08-06) — a bespoke row, not folded into the generic TOGGLES.map
          above, because turning it on/off has a real async side effect (subscribing/unsubscribing
          with the Cloudflare Worker in push-relay/) that can fail in ways worth telling the user
          about, unlike the other toggles which just flip a local preference. Off by default. See
          pushRelay.js's own comment for the full design
          — only an anonymous device token ever leaves the phone, never cycle/health data. */}
      <label className="notif-row notif-row-push-relay" data-notif-key="pushRelay" style={{ cursor: 'pointer', borderTop: '1px solid var(--line)', paddingTop: 12, marginTop: 4 }}>
        <div className="notif-info">
          <div className="notif-label">{t('notifSettings.pushRelay.label')}</div>
          <div className="notif-desc">
            {t('notifSettings.pushRelay.desc')}
          </div>
        </div>
        <span className="toggle">
          <input type="checkbox" checked={notifSwitchShownOn({ wanted: notifSettings.pushRelay, key: 'pushRelay', permission })} onChange={async e => {
            const checked = e.target.checked;
            if (checked) {
              const result = await subscribeToPushRelay();
              setPermission(readNotifPermission());
              if (!result.ok) {
                const errKey = PUSH_RELAY_ERROR_KEY_MAP[result.reason];
                ping(errKey ? t(errKey) : t('notifSettings.pushRelay.genericFail'), TOAST_ERROR);
                return; // don't flip the toggle on if the subscribe attempt failed
              }
            } else {
              await unsubscribeFromPushRelay();
            }
            update('pushRelay', checked);
          }}/>
          <div className="toggle-track"/><div className="toggle-thumb"/>
        </span>
      </label>

      <div style={{ fontSize: 12, color: 'var(--text-dim)', lineHeight: 1.8, margin: '14px 2px 4px' }}>
        {t('notifSettings.body.pwaNote')}
      </div>

      {!inline && <div style={{ height: 24 }}/>}
    </div>
  );
}

export { NotificationSettings };
