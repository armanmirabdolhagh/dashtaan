// A growing wait after wrong PINs (2026-12-23, fix list P11). Before it, whoever held the phone could try every
// 4-digit PIN by hand or by script. The first tries are free: she may mistype, and under pressure she must be able to
// reach the decoy at once. Android and iPhone follow the same steps (PinDelay.kt, PinDelay.swift).
//
// In localStorage, not in the vault: the count must survive a reload, and it must not touch her data while locked.
// Someone who can clear localStorage can already read the unencrypted vault, so this slows a person, not a debugger.
const KEY = 'dashtan_pin_tries';
export const FREE_TRIES = 4;
export const WAIT_SECONDS = Object.freeze([30, 60, 300, 900]); // the 5th wrong try, 6th, 7th, then every one after

/** The wait that follows the `count`-th wrong try in a row, in milliseconds. */
export function waitAfter(count) {
  if (count <= FREE_TRIES) return 0;
  return WAIT_SECONDS[Math.min(count - FREE_TRIES, WAIT_SECONDS.length) - 1] * 1000;
}

function read() {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY));
    return { count: Math.max(0, saved?.count | 0), until: Number(saved?.until) || 0 };
  } catch { return { count: 0, until: 0 }; }
}

/** How long the lock screen must still refuse a try. Never longer than that try's own wait, whatever the clock did. */
export function pinWaitLeft(now = Date.now()) {
  const { count, until } = read();
  return Math.min(Math.max(0, until - now), waitAfter(count));
}

export function recordWrongPin(now = Date.now()) {
  const count = read().count + 1;
  try { localStorage.setItem(KEY, JSON.stringify({ count, until: now + waitAfter(count) })); } catch { /* storage blocked: no delay, the PIN still guards */ }
}

export function clearPinTries() {
  try { localStorage.removeItem(KEY); } catch { /* nothing was stored */ }
}

/** «4:05» for the lock screen. */
export function formatWait(ms) {
  const seconds = Math.ceil(ms / 1000);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}
