// The app icon choice (Settings › «آیکون برنامه», 2026-12-18): the mascot's face, the default,
// or the «د» mark. The native apps change the icon on the home screen (Android's LauncherIcon.kt, iOS's
// LauncherIconModel.swift, both with a third, disguised choice). A web app CANNOT change an icon that
// is already on the home screen: what this changes is the manifest, the apple-touch-icon and the
// favicon THIS page offers, i.e. the icon used the next time she adds Dashtan to the home screen
// (Chrome may also pick it up on its own when it next checks an installed app's manifest). The row's
// description says so; it must never promise more.
//
// Stored in localStorage OUTSIDE the vault, like the native apps' choice (which lives in the OS, not
// the vault): nothing to back up, and it survives a wipe (storage.js clear() removes only the mirror
// and revision keys), because a tab icon that changes in front of whoever prompted the wipe would
// announce it. It carries nothing about her. Leaf module: main.jsx applies it before first paint.

export const APP_ICONS = Object.freeze(['mascot', 'letter']);
export const APP_ICON_KEY = 'dashtan_app_icon';

// What each choice puts in the page's <head>. `mascot` is what index.html ships with.
export const APP_ICON_LINKS = Object.freeze({
  mascot: { manifest: '/manifest.json', appleTouch: '/icon-192x192.png', favicon: '/icon-any-192x192.png', faviconType: 'image/png' },
  letter: { manifest: '/manifest-letter.json', appleTouch: '/icon-letter-192x192.png', favicon: '/favicon.svg', faviconType: 'image/svg+xml' },
});

export function readAppIcon() {
  try { return localStorage.getItem(APP_ICON_KEY) === 'letter' ? 'letter' : 'mascot'; } catch { return 'mascot'; }
}

export function applyAppIcon(choice = readAppIcon(), doc = typeof document !== 'undefined' ? document : null) {
  if (!doc) return;
  const links = APP_ICON_LINKS[choice] || APP_ICON_LINKS.mascot;
  const set = (sel, attrs) => { const el = doc.querySelector(sel); if (el) for (const [k, v] of Object.entries(attrs)) if (el.getAttribute(k) !== v) el.setAttribute(k, v); };
  set('link[rel="manifest"]', { href: links.manifest });
  set('link[rel="apple-touch-icon"]', { href: links.appleTouch });
  set('link[rel="icon"]', { href: links.favicon, type: links.faviconType });
}

/** Store and apply. Unknown values fall back to the mascot. Returns the choice in effect. */
export function setAppIcon(choice) {
  const next = APP_ICONS.includes(choice) ? choice : 'mascot';
  try {
    if (next === 'mascot') localStorage.removeItem(APP_ICON_KEY); else localStorage.setItem(APP_ICON_KEY, next);
  } catch { /* private mode: the page still switches for this session */ }
  applyAppIcon(next);
  return next;
}
