import React from 'react';
import { t } from './i18n.js';
import { getLocale, baseLanguage, getDirection } from './locale-core.js';

// Top-level crash net. Without this, any uncaught render error (a class of bug this app has
// hit twice before — the missing-import symptom crash, the DST addISO infinite-loop hang)
// blanks the entire screen to white with zero recovery path and zero explanation. For users
// tracking under coercion, an unexplained blank screen can look like tampering or data loss,
// which is worse than a normal app crash. This boundary can't fix the underlying bug, but it
// guarantees the user always sees *something* — a reassuring, on-brand message plus a reload
// button — instead of nothing.
// IMPORTANT: this only catches React render/lifecycle errors, not errors in event handlers,
// async code, or the service worker. That's a React limitation, not a gap to "fix" here.
class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false };
  }
  static getDerivedStateFromError(_error) {
    // _error intentionally unused — we only need to flip the flag; nothing to log here
    // (componentDidCatch below handles the console output with the full stack).
    return { hasError: true };
  }
  componentDidCatch(error, info) {
    // No network calls in this app (privacy requirement) — nothing to report to. Console only,
    // for anyone plugging in a device to debug locally.
    console.error('Dashtan crashed:', error, info.componentStack);
  }
  handleReload = () => {
    // A fresh reload re-runs App's normal load path (store.get() → sanitizeDays → migrateBackup
    // check), which is the same recovery path a schema-migration or transient error would use.
    window.location.reload();
  };
  render() {
    if (!this.state.hasError) return this.props.children;
    const loc = getLocale();
    const lang = baseLanguage(loc);
    const dir = getDirection(lang);
    return (
      <div
        dir={dir}
        lang={lang}
        style={{
          minHeight: '100dvh',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 16,
          padding: '32px 24px',
          textAlign: 'center',
          background: 'var(--ink-well, #111110)',
          color: 'var(--text, #F5F3EF)',
          fontFamily: 'inherit',
        }}
      >
        <div style={{ fontSize: 20, fontWeight: 700 }}>{t('errorBoundary.screen.title')}</div>
        <div style={{ fontSize: 15, lineHeight: 1.9, maxWidth: 340, opacity: 0.85 }}>
          {t('errorBoundary.screen.body')}
        </div>
        <button
          type="button"
          onClick={this.handleReload}
          style={{
            marginTop: 8,
            padding: '12px 28px',
            borderRadius: 12,
            border: 'none',
            background: 'var(--signal, #C45A38)',
            color: '#fff',
            fontSize: 15,
            fontWeight: 600,
            cursor: 'pointer',
          }}
        >
          {t('errorBoundary.action.reload')}
        </button>
      </div>
    );
  }
}

export { ErrorBoundary };
