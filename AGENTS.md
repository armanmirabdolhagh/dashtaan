# Dashtaan — guide for coding agents and contributors

Privacy-first, **on-device**, offline PWA period and cycle tracker. Persian and right-to-left first,
Jalali calendar first, dark mode first. Built for Iranian women, often with irregular cycles or PCOS,
on low-end Android phones, and sometimes tracking **under coercion**. Vite + React 19, plain CSS,
plus native ports in `android-native/` and `ios-native/` (each has its own `AGENTS.md`).

**No accounts, no analytics, no cloud sync: her data never leaves the device** (IndexedDB plus a
localStorage mirror). The one server is the content-free push relay in `push-relay/`, on by default.
That threat model is the reason for most rules below: many mistakes here fail silently and unsafely.

This file holds only the rules. The detail and the evidence are in `docs/`; `docs/README.md` maps it.

## Where to look

| Read | Before you touch |
|---|---|
| `docs/ARCHITECTURE.md` | Anything in `src/`: module map, tab model, design system. |
| `docs/PROFILE_ONBOARDING_SPEC.md` | Onboarding, «پروفایل من», the fast log, life-stage and intent gates. |
| `docs/ENGINE_SCIENCE_EXPLAINER.md` | Engine logic and **any constant in `engine.js`**: each mechanism, what is validated and what is not. Each constant's comment in `engine.js` gives its source. |
| `docs/MENSTRUAL_SCIENCE_REFERENCES.md` | Any clinical claim. Add to it; don't re-research. |
| `docs/SECURITY_AND_STORAGE.md` | Storage, PIN, decoy, crypto, wipe, backup, any new per-day field. |
| `docs/EXPORT_SCHEMA.md` | Backup, export, import, `sanitizeEntry`, `migrateBackup`. |
| `docs/NOTIFICATIONS_AND_PUSH.md` | `sw.js`, `notifications.js`, `feed.js`, `pushRelay.js`, `push-relay/`. |
| `docs/PLATFORM_PARITY.md` | Shared behaviour that the native apps must match. |
| `PRIVACY.md` | Any privacy claim. Tests compare it with the code. |

Large files (`engine.js`, `components.jsx`, `App.jsx`, each over 100 KB): grep to the function and
read a range. Docs can go stale; grep the code before reporting that something is absent.

## Verify every change

```bash
npm run lint    # 0 errors. The only check that sees undefined symbols and Rules-of-Hooks bugs.
npm test        # 0 failures. Keep --test-concurrency=1: at higher concurrency runs silently drop tests.
npm run build   # catches bad module paths the linter misses
npm run sweep   # required before changing any engine constant
```

- `0 failures` is the bar, not a test count. Never write a count into a doc; counts drift.
- Never add `--test-force-exit`; it hides real leaks.
- `test/ui-smoke.test.js` mounts `<App/>` and clicks through it. Renaming a nav label means updating it.
- Install `node_modules` on the OS that runs the tests: native binaries differ by platform.
- When a change has both a stored and a rendered result, test both. Storage can be right while the
  screen is wrong.

## Privacy and safety invariants

- **Nothing leaves the device.** No analytics, crash reporting, remote config, CDN fonts or other
  network calls. The push relay carries no cycle or health data. If you change the relay default,
  change `PRIVACY.md` in the same commit (`test/privacy-policy.test.js` checks the claim).
- **Every consumer reads `displayDays` and `displayProfile`, never raw `days` or `profile`.** Under
  decoy mode they are the stripped view; `analyze()` runs on `displayDays` too.
- **Decoy mode strips `sex`, `notes`, `drsp` and `pain.note`.** Period data stays visible, because a
  blank app is itself a tell. A new per-day field must be classified in `DECOY_FIELD_REVIEW`
  (`test/decoy-strip.test.js`) or the suite fails.
- **Nested hidden fields survive edits made under decoy.** `preserveDecoyHiddenNested` re-attaches
  them, so an edit made in the decoy view can't destroy data that view can't see.
- **`needsProfileSetup(profile)` is `profile == null`.** Testing `completedAt` instead would show
  "finish your profile" to every decoy user and lead her to her life stage and intents.
- **`wipeAll()` must clear IndexedDB, the localStorage mirror and OPFS attachment files.** A survivor
  is a security failure. `locale`, theme and calendar choice deliberately survive, so the screen
  doesn't change script in front of whoever prompted the wipe.
- **Screening saves a result only when she taps save**, and only `{toolId, date, totalScore, band}`,
  never her answers (`src/screening/screeningResults.js`). Under decoy there is no save, delete or
  history, and the actions refuse in `App.jsx` via `decoyRef`. Merge-import unions the lists.
- **The per-year delete is refused under decoy, inside `deleteDays`.** It writes tombstones for every
  date in one `saveAll`, so a later merge-import can't restore the year.
- **Merge-import goes through `engine.js`'s `mergeDays()` with `preferLocalOnConflict`.** Importing
  an old backup must never overwrite newer data on the device.
- **PBKDF2 stays at 600,000 iterations.** Changing it breaks every existing PIN and backup. Backup
  passphrases need at least 10 characters and must not be all digits in any script. That rule is
  checked on export only, so older backups still open.
- **Passphrases are entered only through `PassphraseDialog`**, never a native `prompt()`.
- **`mirrorDegraded` and `usingFallback` are different states** with different banners.
- **Notification content is hidden on the lock screen by default**; every notification goes through
  `notifEngine.wrap()`.
- **`defaultTab` is never the sex and contraception tab**, however highly it ranks.

## The engine (`src/engine.js`)

- **Pure and locale-free.** No React, no JSX, no display strings: it returns keys such as
  `'irregular'`, and the interface labels them. `test/engine-locale-free.test.js` enforces it.
- **Date helpers live once, in `src/date-core.js`.** A harness that copies `engine.js` elsewhere must
  copy `date-core.js` with it.
- **`src/sw.js` calls `analyze()` with exactly the arguments `App.jsx` passes.** Diff the two call
  sites after changing the signature, or background checks disagree with the open app.
- **`a.contraception` means hormonal only; `a.contraceptionActive` means any method is set.** They
  differ only for the copper IUD, whose user still ovulates. Folding it into the hormonal case would
  switch off her fertile window and BBT detection.
- **`hasMissableDose()` is an allowlist**, so a new fit-and-forget method is excluded by default.
- **`sanitizeContraceptionState` drops the whole state for an unknown method.** A new method needs a
  migration plan (`docs/EXPORT_SCHEMA.md`).
- **Never show `a.phase` directly; use `claimablePhase(a)` (`forecast.js`).** PMS pushes use
  `pmsClaimApplies(a)`. Everything that alerts about periods gates on `predictionsSuspended`.
- **`mucusCorroboratesShift` adjusts confidence only.** It never moves the ovulation date or the
  fertile window; that needs clinical review first.
- **`clinicalCoOccurrence` excludes the perimenopause signals.** Counting them would tell almost
  every woman in the transition to seek care for her age.
- **No note may name a condition from `discharge`.** Report recurrence and route to Screening or a
  clinician; history and appearance cannot diagnose.
- **IUD pregnancy copy must not say an IUD raises ectopic risk.** It doesn't; only the share of the
  rare pregnancies that do occur is higher.
- **`symptomPatterns` has four verdicts** (`premenstrual`, `midcycle`, `recurring`, `insufficient`).
  Testing `!== 'premenstrual'` confuses "not cycle-linked" with "can't tell".
- **`PBAC_WEIGHTS` and its threshold are a published citation**, not tuning; the sweep must not touch them.
- **Judge prediction changes by median error and fixed-width hit rate**, not by the engine's own
  window hit rate, which improves just by widening the window.
- **Automatic inference over her logs needs a "nothing is wrong" outcome.** A removed expert system
  could never conclude that, which is why it was removed.
- Engine behaviour is pinned by `test/analyze.test.js` and `test/detect-thermal-shift.test.js`.
  The sweep (`scripts/param-sweep.cjs`) patches a copy of `engine.js` by text, and
  `test/param-sweep-anchors.test.js` keeps its anchors valid. A flat sweep curve usually means no
  test cohort reaches that code, not that the constant doesn't matter.

## Profile, onboarding and the fast log

- `LIFE_STAGE_OPTIONS` and `INTENT_OPTIONS` are the one list each, shared by onboarding and the
  profile page. Their order is content: specific states, then «هیچ‌کدوم», then «ترجیح می‌دم نگم».
- The DRSP auto-start only ever writes `drspEnabled: true`, gated by a life-stage allowlist.
- `profile.effort` gates nothing. BBT and mucus tracking come from `trackingGoal`.
- Profile drift proposes a change; it never adapts silently. Every proposal action must be handled
  in `App.jsx` (`PROFILE_PROPOSAL_ACTIONS`). Under decoy there are no proposals at all
  (`profileProposalItems` is `[]`): each one opens the profile page, and `DECOY_PROFILE` would
  trigger them.
- A clean first run draws onboarding from `Root.jsx` before `App.jsx` loads. Nothing on first paint
  may import App, components, engine or icons (`guardFirstPaint`).
- The fast log renders nothing when it has nothing to offer. Don't pad it.
- The automatic tour runs once, after onboarding, and never under decoy or while locked.
- `enabledTabs` drops unknown tab ids when sanitised.

## Adding a persisted field to `App.jsx`

`saveAll()` needs five edits per field, and each omission fails silently in its own way:

| Omit | Result |
|---|---|
| the destructured parameter | the field is ignored |
| the `cur` fallback | a stale value overwrites |
| the `savedStateRef` write (both places) | saving another field resets this one |
| the `setState` call | it saves, but the screen doesn't update until reload |
| the `store.set` payload | nothing survives a reload |

Also add it to `wipeAll`'s fresh state. `test/save-all-wiring.test.js` checks all of these.

## Text, numbers and languages

- **All interface text goes through `t()` or `<T>` (`src/i18n.js`).** Add a key; don't add a
  literal. Templates use `{name}` placeholders only.
- **Never build a sentence from two keys**: word order differs between languages.
- **Write key names out literally.** A key built at run time is invisible to `test/i18n.test.js`.
- **Pass numbers as numbers**; `t()` localises their digits. `toLocaleDigits()` (`src/format.js`) is
  the only digit converter in `src/`.
- Plurals use `Intl.PluralRules` category keys; a pluralised key defines all six categories plus the base.
- `setLocale()` doesn't re-render. Change the language only through `App.jsx`'s `setAppLocale`.
- `calSystem` never decides the language. Hijri needs `hijri.isAvailable()`.
- Don't name a loop variable `t`; it shadows the message helper and fails silently.
- **Move copy verbatim.** Rewording during a move hides whether the move was safe.
- **Clinical copy is reviewed copy.** It must be non-diagnostic and needs clinician and native-speaker
  review; editing a reviewed string re-opens it. `PHASE_EXPLANATIONS` stays JSX, never raw HTML.
- Use logical CSS properties (`margin-inline`, `inset-inline`). Touch targets are at least 44 px.
- Hooks go before any early return.

## Repository rules

- **Never commit real user data.** A backup is a person's whole cycle history; `.gitignore` blocks
  `*backup*.json`. Pass real backups to scripts by absolute path from outside the repo.
- No secrets, personal details or real user data in source or comments.
- Generated data (`src/screening/screening.*.js`, `src/wiki/wiki.*.js`) carries DO-NOT-EDIT headers;
  app-side additions go in `screeningMeta.js` and `wikiMeta.js`.
- `tabs/` files import shared modules with `../`.
- The service worker takes over open tabs at once; `main.jsx` reloads once when a new worker replaces
  an old one, and stored data is migrated with `migrateBackup`.
