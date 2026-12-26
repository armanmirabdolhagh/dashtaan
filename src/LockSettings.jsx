import React, { useState } from 'react';
import { hashPin, randSalt, useFocusTrap, TOAST_ERROR } from './lib.js';
import { toLatinDigits } from './format.js';
import { t } from './i18n.js';
import { T } from './T.jsx';
import { IcoLock } from './icons.jsx';
import { askConfirm } from './ConfirmDialog.jsx';

// `inline` (2026-09-23): rendered inside the Settings page's «قفل برنامه» disclosure row — no
// header, no dialog role, and no second «قفل برنامه» label in the status card, since the row above
// already says it. Everything that matters here (masked PIN fields, the decoy card, the decoy
// early-return below) is identical in both modes.
function LockSettings({ lock, setLock, ping, isDecoy, onClose, inline = false }) {
  const enabled = !!(lock && lock.enabled);
  const [mode, setMode] = useState(null); // null | 'set' | 'off' | 'decoySet'
  const [p1, setP1] = useState('');
  const [p2, setP2] = useState('');
  const [cur, setCur] = useState('');
  const [dp1, setDp1] = useState('');
  const [dp2, setDp2] = useState('');
  // True while a PIN is being hashed (2026-09-25). PBKDF2 at 600k iterations takes seconds on the
  // low-end phones this app is for, and saving a decoy now hashes TWICE (the equal-to-real check,
  // then the new hash). With nothing on screen changing, a second tap started a second run — and
  // for the decoy, a second save. The buttons are disabled for the duration instead.
  const [busy, setBusy] = useState(false);
  const guarded = fn => async () => {
    if (busy) return;
    setBusy(true);
    try { await fn(); } finally { setBusy(false); }
  };
  const reset = () => { setMode(null); setP1(''); setP2(''); setCur(''); setDp1(''); setDp2(''); };
  const trap = useFocusTrap(!!onClose, onClose || (() => {}));

  if (isDecoy) return null;

  // Persian/Arabic-Indic digits are CONVERTED, not dropped (2026-09-24). `\D` treats ۱۲۳۴ as
  // non-digits, so a keyboard typing Persian numerals produced an empty field. Hashing always sees
  // Latin digits, so a PIN set before this change unlocks exactly as before. LockScreen matches.
  const onlyDigits = setter => e => setter(toLatinDigits(e.target.value).replace(/\D/g, ''));

  const enable = async () => {
    if (p1.length < 4) { ping(t('lockSettings.ping.pinTooShort'), TOAST_ERROR); return; }
    if (p1 !== p2) { ping(t('lockSettings.ping.pinMismatch'), TOAST_ERROR); return; }
    if (!(await askConfirm(t('lockSettings.confirm.enable'), { confirmLabel: t('lockSettings.panel.saveButton'), cancelLabel: t('lockSettings.panel.cancelButton') }))) return;
    const salt = randSalt();
    const hash = await hashPin(p1, salt);
    setLock({ enabled: true, hash, salt });
    reset();
    ping(t('lockSettings.ping.enabled'));
  };

  const disable = async () => {
    const h = await hashPin(cur, lock.salt);
    if (h !== lock.hash) { ping(t('lockSettings.ping.wrongCurrentPin'), TOAST_ERROR); return; }
    setLock({ enabled: false });
    reset();
    ping(t('lockSettings.ping.disabled'));
  };

  const setDecoy = async () => {
    // Same masked, styled two-field flow as the main PIN — the decoy PIN is the anti-coercion
    // feature, so it must never be entered in cleartext through a native prompt().
    if (dp1.length < 4 || dp1.length > 12) { ping(t('lockSettings.ping.pinTooShort'), TOAST_ERROR); return; }
    if (dp1 !== dp2) { ping(t('lockSettings.ping.pinMismatch'), TOAST_ERROR); return; }
    // A decoy equal to the real PIN can never open decoy mode: LockScreen checks the real hash
    // first, so it always unlocks the REAL data — the opposite of what she set it up for, with
    // nothing telling her. Refused here (2026-09-24); only the main PIN's own salt is needed.
    if (lock?.hash && lock?.salt && await hashPin(dp1, lock.salt) === lock.hash) {
      ping(t('lockSettings.decoy.pingSameAsMain'), TOAST_ERROR);
      return;
    }
    const salt = randSalt();
    const decoyHash = await hashPin(dp1, salt);
    setLock({ ...(lock || {}), decoyHash, decoySalt: salt });
    reset();
    ping(t('lockSettings.decoy.pingSet'));
  };

  const shellProps = inline
    ? { className: 'lock-settings-inline' }
    : { className: 'notif-page lock-settings-page', role: 'dialog', 'aria-modal': 'true', 'aria-label': t('lockSettings.panel.eyebrow'), ref: trap };
  return (
    <div {...shellProps}>
      {!inline && (
        <header className="notif-page-head">
          {onClose && (
            <button type="button" className="iconbtn" aria-label={t('lockSettings.header.closeAriaLabel')} onClick={onClose}>
              <span aria-hidden="true" style={{ fontSize: 22, lineHeight: 1 }}>×</span>
            </button>
          )}
          <div className="notif-page-title">{t('lockSettings.panel.eyebrow')}</div>
        </header>
      )}

      <div className="notif-desc notif-page-intro">
        {t('lockSettings.panel.desc')} {t('lockSettings.panel.webLimit')}
      </div>

      {/* Primary status card: a scannable lock icon + on/off state, then the relevant action. */}
      <div className="card lock-card">
        <div className="lock-status">
          <span className={'lock-status-icon' + (enabled ? ' is-on' : '')} aria-hidden="true"><IcoLock /></span>
          <div className="notif-info">
            {!inline && <div className="notif-label">{t('lockSettings.panel.eyebrow')}</div>}
            <div className={'notif-desc' + (enabled ? ' lock-status-active' : '')}>
              {enabled ? t('lockSettings.panel.activeStatus') : t('settings.lockRow.inactive')}
            </div>
          </div>
          {!enabled && mode !== 'set' && (
            <button className="btn btn-signal lock-inline-btn" onClick={() => setMode('set')}>
              {t('lockSettings.panel.enableButton')}
            </button>
          )}
          {enabled && mode !== 'off' && (
            <button className="btn btn-ghost lock-inline-btn" onClick={() => setMode('off')}>
              {t('lockSettings.panel.turnOffButton')}
            </button>
          )}
        </div>

        {!enabled && mode === 'set' && (
          <div className="lock-fields">
            <div className="lock-warn">
              <T id="lockSettings.panel.warningBox" values={{ bold: <b>{t('lockSettings.panel.warningBox.bold')}</b> }} />
            </div>
            <input type="password" inputMode="numeric" dir="ltr" className="field" placeholder={t('lockSettings.panel.newPinPlaceholder')}
              value={p1} maxLength={12} onChange={onlyDigits(setP1)} />
            <input type="password" inputMode="numeric" dir="ltr" className="field" placeholder={t('lockSettings.panel.repeatPinPlaceholder')}
              value={p2} maxLength={12} onChange={onlyDigits(setP2)} />
            <div className="lock-actions">
              <button className="btn btn-signal" onClick={guarded(enable)} disabled={busy} aria-busy={busy}>{t('lockSettings.panel.saveButton')}</button>
              <button className="btn btn-ghost" onClick={reset}>{t('lockSettings.panel.cancelButton')}</button>
            </div>
          </div>
        )}

        {enabled && mode === 'off' && (
          <div className="lock-fields">
            <input type="password" inputMode="numeric" dir="ltr" className="field" placeholder={t('lockSettings.panel.currentPinPlaceholder')}
              value={cur} maxLength={12} onChange={onlyDigits(setCur)} />
            <div className="lock-actions">
              <button className="btn lock-danger-text" onClick={guarded(disable)} disabled={busy} aria-busy={busy}>{t('lockSettings.panel.confirmTurnOffButton')}</button>
              <button className="btn btn-ghost" onClick={reset}>{t('lockSettings.panel.cancelButton')}</button>
            </div>
          </div>
        )}
      </div>

      {/* Decoy: a distinct "advanced / safety" card, visually separated from the main lock control. */}
      {enabled && !isDecoy && (
        <div className="card lock-card lock-card-decoy">
          <div className="lock-decoy-head">{t('lockSettings.decoy.heading')}</div>
          <div className="notif-desc lock-decoy-desc">
            <T id="lockSettings.decoy.desc" values={{ bold: <b>{t('lockSettings.decoy.desc.bold')}</b> }} />
          </div>
          {!(lock && lock.decoyHash) ? (
            mode === 'decoySet' ? (
              <div className="lock-fields">
                <input type="password" inputMode="numeric" dir="ltr" className="field" placeholder={t('lockSettings.decoy.newPinPlaceholder')}
                  value={dp1} maxLength={12} onChange={onlyDigits(setDp1)} />
                <input type="password" inputMode="numeric" dir="ltr" className="field" placeholder={t('lockSettings.decoy.repeatPinPlaceholder')}
                  value={dp2} maxLength={12} onChange={onlyDigits(setDp2)} />
                <div className="lock-actions">
                  <button className="btn btn-signal" onClick={guarded(setDecoy)} disabled={busy} aria-busy={busy}>{t('lockSettings.panel.saveButton')}</button>
                  <button className="btn btn-ghost" onClick={reset}>{t('lockSettings.panel.cancelButton')}</button>
                </div>
              </div>
            ) : (
              <button className="btn btn-quiet btn-sm lock-inline-btn" onClick={() => setMode('decoySet')}>
                {t('lockSettings.decoy.setButton')}
              </button>
            )
          ) : (
            <div className="lock-decoy-active">
              <span className="lock-decoy-active-label">{t('lockSettings.decoy.activeLabel')}</span>
              <button className="btn btn-danger btn-sm lock-inline-btn" onClick={async () => {
                if (await askConfirm(t('lockSettings.decoy.confirmRemove'), { confirmLabel: t('lockSettings.decoy.removeButton'), cancelLabel: t('lockSettings.panel.cancelButton'), danger: true })) {
                  const { decoyHash: _decoyHash, decoySalt: _decoySalt, ...rest } = lock;
                  setLock(rest);
                  ping(t('lockSettings.decoy.pingRemoved'));
                }
              }}>
                {t('lockSettings.decoy.removeButton')}
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export { LockSettings };
