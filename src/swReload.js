// When a service-worker controller change should reload the page. Used by main.jsx.
//
// sw.js does skipWaiting() + clients.claim(), so `controllerchange` fires in two situations that
// need opposite answers:
//
//   1. FIRST-EVER VISIT. The page came from the network with no worker; the new worker then claims
//      it. That worker serves the build the page is already running, so a reload buys nothing. It
//      is a visible jump — a "tell" under the threat model — and it can drop whatever she typed in
//      the first seconds of onboarding. Measured 2026-09-25: every first visit loaded twice.
//   2. UPDATE. A new build's worker replaces the one that served this page, which is now old JS
//      against a possibly-new schema. Reload, but only after in-flight IndexedDB writes commit
//      (storage.js waitForPendingWrites — the 2026-07-22 mid-write race), and only once, because
//      some browsers fire the event twice.
//
// A page that starts uncontrolled treats its FIRST change as case 1 and every later one as case 2,
// so an update that lands during a first-ever session still reloads.
export function createControllerChangeHandler({ hadController, waitForPendingWrites, reload }) {
  if (typeof waitForPendingWrites !== 'function' || typeof reload !== 'function') {
    throw new TypeError('createControllerChangeHandler: waitForPendingWrites and reload must be functions');
  }
  let controlled = Boolean(hadController);
  let reloading = false;

  return function onControllerChange() {
    if (!controlled) {
      controlled = true;
      return;
    }
    if (reloading) return;
    reloading = true;
    Promise.resolve()
      .then(() => waitForPendingWrites())
      .catch(() => {})            // a failed wait must never block the update
      .finally(() => reload());
  };
}
