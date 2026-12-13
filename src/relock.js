// The 60-second re-lock (App.jsx's visibilitychange handler), as one pure rule.
//
// Until 2026-11-12 it compared Date.now() stamps. Date.now() follows the phone's date and time setting,
// so whoever holds the phone could set the clock back and the gap would never pass a minute: the app never
// re-locked. performance.now() is monotonic and cannot be set, but on Android, Chrome's monotonic clock most
// likely stops while the phone is asleep (CLOCK_MONOTONIC), so on its own a phone left asleep for ten minutes
// could read as seconds. Hence both, failing CLOSED: lock when EITHER clock says more than a minute passed,
// or when the wall clock ran backwards. This locks every time the old rule did, and more.
// The Android app uses SystemClock.elapsedRealtime(), which counts sleep (RelockPolicy.kt).
export const RELOCK_HIDDEN_MS = 60000;

/** The moment the app was hidden (or now): both clocks. */
export function hideStamp() {
  return { wall: Date.now(), mono: performance.now() };
}

/** `hidden` is null/0 when no hide has been recorded since the last unlock or quick-lock. */
export function shouldRelock(hidden, now = hideStamp()) {
  if (!hidden) return false;
  const wallGap = now.wall - hidden.wall;
  const monoGap = now.mono - hidden.mono;
  return wallGap < 0 || wallGap > RELOCK_HIDDEN_MS || monoGap > RELOCK_HIDDEN_MS;
}
