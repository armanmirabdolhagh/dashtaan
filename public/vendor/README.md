# Vendored fonts

> **Note (fixed 2026-07-22):** this file previously contained the `test/` directory's README
> content (copy-paste error, unrelated to fonts) — it described `extract-engine.js` and the
> Node test suite, and cited an original engine spec that doesn't exist anywhere in this repo. That
> content had nothing to do with this directory. The real, current test documentation lives at
> `../../test/README.md`. This file now describes what `public/vendor/` actually contains.

Self-hosted webfonts for the offline-first PWA: **Vazirmatn** (Arabic/Persian + Latin, weights
400/500 — the app's primary UI font, RTL) and **Inter** (Latin, weights 400/500). Loaded via
`fonts.css`, referenced from `index.html` as `/vendor/fonts.css`.

## Why vendored instead of a CDN link

Dashtaan makes **no network calls** (see `AGENTS.md`'s threat model — this isn't a performance
preference, it's the privacy/coercion model: no accounts, no network, IndexedDB only). A
Google-Fonts-style `<link>` to an external font CDN would violate that outright, and would also
break the app offline. These `.woff2` files are the standard Google Fonts static exports,
downloaded once and committed here so the app works fully offline from first install.

## Files

| Path | What it is |
|---|---|
| `fonts.css` | `@font-face` declarations for both families, all weight/subset combinations, standard Google-Fonts `unicode-range` values so the correct file loads per script |
| `fonts/*.woff2` | The actual font binaries — `vazirmatn-{arabic,latin,latin-ext}-{400,500}-normal.woff2`, `inter-{latin,latin-ext}-{400,500}-normal.woff2` |

## If you need to update or add a weight/subset

1. Re-export the `.woff2` from Google Fonts' static/helper tooling (or an equivalent subsetter) —
   don't hand-edit the binaries.
2. Add the matching `@font-face` block to `fonts.css` with the correct `unicode-range` for that
   subset (copy the pattern of an existing block for the same subset).
3. Confirm `index.html`'s `<link href="/vendor/fonts.css" ...>` still resolves and the new file
   loads via `npm run dev` (check the Network tab, not just that the page renders — a missing
   subset silently falls back to a system font rather than erroring).

Do not add a CDN-hosted font link anywhere in this app, including for local development — see
"Why vendored instead of a CDN link" above.
