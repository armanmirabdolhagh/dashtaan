import { useEffect, useRef, useState } from 'react';
import { t } from './i18n.js';
import { useFocusTrap } from './lib.js';

// The app's own yes/no question (2026-11-15, product decision): native confirm() is banned the same
// way prompt() is. A system dialog is unstyled, ignores the app's language and theme, and on some
// phones names the site above the question — a tell to whoever is holding the phone.
//
// One <ConfirmHost/> is mounted inside App's UNLOCKED tree. `askConfirm()` resolves false whenever
// no host is mounted (the app locked, or a test that mounts a component alone) and when the host
// unmounts with a question open: a destructive action never runs without a visible yes, and never
// falls back to a native dialog. Guard: test/confirm-dialog.test.js.
let openQuestion = null;

// The buttons name the action, as Android's ConfirmDrawer does («حذف همه داده‌هام», not «بله»), and a
// destructive one is drawn as .btn-danger. The generic «بله» / «انصراف» are only the fallback.
export function askConfirm(message, { confirmLabel, cancelLabel, danger = false } = {}) {
  if (!openQuestion) return Promise.resolve(false);
  return new Promise(resolve => openQuestion({ message, confirmLabel, cancelLabel, danger, resolve }));
}

export function ConfirmHost() {
  const [question, setQuestion] = useState(null);
  const pending = useRef(null);
  useEffect(() => {
    openQuestion = next => {
      if (pending.current) pending.current.resolve(false);
      pending.current = next;
      setQuestion(next);
    };
    return () => {
      openQuestion = null;
      if (pending.current) pending.current.resolve(false);
      pending.current = null;
    };
  }, []);
  const answer = yes => {
    const q = pending.current;
    pending.current = null;
    setQuestion(null);
    if (q) q.resolve(yes);
  };
  const trap = useFocusTrap(!!question, () => answer(false));
  if (!question) return null;
  return (
    <div className="drawer-overlay confirm-overlay" role="alertdialog" aria-modal="true" aria-labelledby="confirm-dialog-text"
      onClick={e => { if (e.target === e.currentTarget) answer(false); }}>
      <div className="drawer" ref={trap}>
        <div className="drawer-handle"/>
        <div className="drawer-inner">
          <p id="confirm-dialog-text" className="confirm-dialog-text">{question.message}</p>
          <button type="button" className={'btn confirm-dialog-yes' + (question.danger ? ' btn-danger' : '')} onClick={() => answer(true)}>
            {question.confirmLabel || t('confirmDialog.button.confirm')}
          </button>
          <button type="button" className="btn btn-ghost confirm-dialog-no" onClick={() => answer(false)}>
            {question.cancelLabel || t('confirmDialog.button.cancel')}
          </button>
        </div>
      </div>
    </div>
  );
}
