// The danger-sign check (2026-11-01, plan step 6). Rules: src/dangerCheck.js. Copy: messages.fa.js
// `dangerCheck.*`, plus the existing warning-card sign keys it reuses verbatim.
//
// One screen per step, no timers, no sounds, nothing stored: she ticks what she has now and reads
// one outcome. Nothing here is persisted, so there is nothing for decoy to strip and nothing for a
// wipe to reach; the entry points are what decoy removes (App.jsx / Calendar.jsx).
import React, { useState } from 'react';
import { t } from './i18n.js';
import { getLocale } from './locale-core.js';
import { DANGER_CHECK_PATHS, DANGER_SIGN_VALUES, dangerSigns, dangerOutcome, emergencyNumberFor } from './dangerCheck.js';
import { ExperimentalBadge } from './PersonalAnswers.jsx';

const PATH_LABEL_KEYS = {
  pregnancy: 'dangerCheck.path.pregnancy',
  heavyBleeding: 'dangerCheck.path.heavyBleeding',
  afterBirth: 'dangerCheck.path.afterBirth',
  pregnancyEnded: 'dangerCheck.path.pregnancyEnded',
};

const RESULT_KEYS = {
  emergency: ['dangerCheck.result.emergency.title', 'dangerCheck.result.emergency.text'],
  today: ['dangerCheck.result.today.title', 'dangerCheck.result.today.text'],
  watchSign: ['dangerCheck.result.watchSign.title', 'dangerCheck.result.watchSign.text'],
  none: ['dangerCheck.result.none.title', 'dangerCheck.result.none.text'],
};

// Outside Persian the two texts that name 115 are swapped for ones that name no number (G2).
const NO_NUMBER_TEXT_KEYS = {
  emergency: 'dangerCheck.result.emergency.textNoNumber',
  today: 'dangerCheck.result.today.textNoNumber',
};

function resultKind({ level, anySign }) {
  if (level === 'watch') return anySign ? 'watchSign' : 'none';
  return level;
}

/**
 * `initialPath`: start straight on one path (from a warning card); absent → she chooses first.
 */
export function DangerCheck({ initialPath = null }) {
  const valid = DANGER_CHECK_PATHS.includes(initialPath) ? initialPath : null;
  const [path, setPath] = useState(valid);
  const [ticked, setTicked] = useState([]);
  const [result, setResult] = useState(null);

  const choose = p => { setPath(p); setTicked([]); setResult(null); };
  const toggle = key => setTicked(cur => (cur.includes(key) ? cur.filter(k => k !== key) : [...cur, key]));

  // «آزمایشی» stays on the path chooser, the signs and the today/watch/none results, but never above
  // "go to the emergency department now": there it invites her to discount the one instruction that
  // must not be discounted (follow-up to clinical pre-review K/L, 2026-12-21). Mirrored as
  // WikiMoments.showsBadge on Android and iOS.
  const emergency = !!(path && result && resultKind(result) === 'emergency');

  return (
    <section className="card danger-check" aria-label={t('dangerCheck.page.title')}>
      {!emergency && <ExperimentalBadge/>}
      {!path && (
        <>
          <div className="danger-check-paths">
            {DANGER_CHECK_PATHS.map(p => (
              <button key={p} type="button" className="btn btn-ghost danger-check-path" onClick={() => choose(p)}>
                {t(PATH_LABEL_KEYS[p])}
              </button>
            ))}
          </div>
        </>
      )}
      {path && !result && (
        <>
          <p className="danger-check-question">{t('dangerCheck.signs.question')}</p>
          <div className="danger-check-signs" role="group" aria-label={t(PATH_LABEL_KEYS[path])}>
            {dangerSigns(path).map(key => {
              const on = ticked.includes(key);
              return (
                <label key={key} className={'danger-check-sign' + (on ? ' is-ticked' : '')}>
                  <input type="checkbox" checked={on} onChange={() => toggle(key)}/>
                  <i className="danger-check-ring" aria-hidden="true"/>
                  <span>{t(key, DANGER_SIGN_VALUES[key])}</span>
                </label>
              );
            })}
          </div>
          <div className="danger-check-actions">
            <button type="button" className="btn btn-signal" onClick={() => setResult(dangerOutcome(path, ticked))}>
              {t('dangerCheck.button.result')}
            </button>
            {!valid && (
              <button type="button" className="btn btn-ghost" onClick={() => choose(null)}>{t('dangerCheck.button.choose')}</button>
            )}
          </div>
        </>
      )}
      {path && result && (() => {
        const kind = resultKind(result);
        const [titleKey, numberTextKey] = RESULT_KEYS[kind];
        const number = emergencyNumberFor(getLocale());
        const textKey = number == null ? (NO_NUMBER_TEXT_KEYS[kind] || numberTextKey) : numberTextKey;
        return (
          <div className={'danger-check-result danger-check-result-' + kind} role="status">
            <div className="danger-check-result-title">{t(titleKey)}</div>
            <p className="danger-check-result-text">{number == null ? t(textKey) : t(textKey, { number })}</p>
            {/* One tap to the phone's dialler when it is an emergency; the number is not dialled for
                her. Persian only: 115 is Iran's number (emergencyNumberFor). */}
            {kind === 'emergency' && number != null && (
              <a className="btn btn-signal danger-check-call" href={'tel:' + number}>
                {t('dangerCheck.result.callButton', { number })}
              </a>
            )}
            <div className="danger-check-actions">
              <button type="button" className="btn btn-ghost" onClick={() => choose(path)}>{t('dangerCheck.button.again')}</button>
              {!valid && (
                <button type="button" className="btn btn-ghost" onClick={() => choose(null)}>{t('dangerCheck.button.choose')}</button>
              )}
            </div>
          </div>
        );
      })()}
    </section>
  );
}
