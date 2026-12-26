# Security model and storage durability

**Read this file when:** touching `src/storage.js`, `src/attachments.js`, `src/lib.js`'s crypto,
`src/LockSettings.jsx`, `App.jsx`'s `wipeAll`/`applyDecoyStrip`/`displayDays`, the backup
export/import paths in `tabs/DataTab.jsx`, the per-year delete, or anything that adds a persisted
per-day field. Also before changing PBKDF2 iterations, the passphrase rules, or any decoy behaviour.

`../AGENTS.md` lists the rules in short. This file is the long form, with the reason for each.

**Threat model.** Her data never leaves the device. The people the app defends against are mostly
not remote attackers but someone holding her phone: a partner or relative who may demand it be
unlocked, read it over her shoulder, or make her delete things. Every control below is judged
against that, and "a visible difference between the real and the decoy view" counts as a leak.

---

## 1. Storage

### 1.1 The vault and the mirror

Data lives in IndexedDB (`storage.js`). Every write is mirrored to **localStorage**, with a
`dashtan_seen` breadcrumb. The mirror exists because Chromium **deletes** an IndexedDB store it
finds corrupt at open and treats the app as a first run; LevelDB corrupts on unclean shutdown, and
some Android vendors force-stop apps nightly. `navigator.storage.persist()` does not prevent this:
it guards against eviction, not corruption recovery.

- `get()` restores from the mirror when IndexedDB comes up empty, and sets `recovered` (whose banner
  says the browser wiped the vault).
- **Revisions.** Each `set()` stamps `dashtan_rev_mirror_<key>` once the mirror holds the value and
  `dashtan_rev_idb_<key>` once IndexedDB has **committed** it. `get()` prefers the mirror when its
  stamp is higher and writes it back, so a write that reached only the mirror (a force-stop
  mid-commit, a full disk) is not lost to an older vault copy. This silent recovery does **not** set
  `recovered`. `clear()` sweeps the stamps with the mirror.
- **A full disk fails the commit with an `abort` event and no `error`.** `set()` and `clear()`
  listen for `onabort`; without it the promise never settles and the not-saved banner never shows.
- **`clear()` empties IndexedDB even in the memory fallback.** The fallback can start while the last
  good copy is still in the vault; returning early would let the next launch read a wiped profile
  back.
- Vectors: `test/storage-mirror.test.js` (including a fake-IndexedDB block).

### 1.2 Two failure states, two messages

- **`usingFallback`**: writes are not reaching durable storage. Banner: *your entries aren't being
  saved*.
- **`mirrorDegraded`**: only the localStorage mirror failed. A different, milder banner.

They must never be merged: telling her entries aren't saved when they are is false. A test pins
this and is negative-controlled by making the tempting change (`markFallback()` on a mirror failure).
`lsSet` returns `false` on `QuotaExceededError`; a failed mirror write evicts stale keys and retries
once before reporting. `storagePressure()` wraps `navigator.storage.estimate()` at boot and returns
**null for "couldn't tell"**; never read null as healthy.

### 1.3 Attachments

- **Content goes to OPFS** (`navigator.storage.getDirectory()`) when available: real binary, no
  base64 overhead, and not competing with her cycle history for the mirror's ~5 MB quota. The
  `'attachments'` key then holds metadata only (`{name, mime, size, addedAt, opfs: true}`).
- **Feature-detected, not required.** Without `getDirectory`, or on a mid-write OPFS failure, that
  file falls back to base64 in IndexedDB rather than being lost.
- **Older base64 attachments are read as they are**, never bulk-migrated on load: rewriting every
  file on a low-end phone at boot is riskier than the overhead, and a botched migration could
  corrupt a lab-result photo.
- **`attachments` is in `MIRROR_EXCLUDED_KEYS`**, and a mirror copy an older build wrote is deleted
  on load.
- **Backup shape is unchanged** (`EXPORT_SCHEMA.md`): export reads OPFS files back into a `dataUrl`
  (`loadAttachmentsForExport()`); import writes incoming `dataUrl`s into OPFS
  (`materializeImportedAttachments()`).
- Vectors: `test/attachments-opfs.test.js` (round trip, both fallbacks, export/import, wipe), using a
  minimal in-memory OPFS mock.

### 1.4 The `'twin'` key (daily micro-habits)

Holds `actionHistory` (at most 90 entries: which suggested habits she ticked and the hour, 0–23,
never minutes), `priorities`, `clinicalLabs` (`amh`, `fsh`, `estradiol`), `graceModeActive`,
`advancedPoolEnabled` and `_v`. Habit weights, anticipated symptoms and nudge candidates are
recomputed on read and never stored: three months of habit ticks is real behavioural data, so the
store is kept as small as its features need.

- `sanitizeTwinState` **builds a new object**, so a field it no longer names disappears on the next
  read; items in the array are validated too. A missing `hour` means "not known", never hour 0.
- Under decoy, `applyTwinDecoy` (`digital-twin.js`) suppresses the whole state, fails closed on
  anything but an explicit `false`, and reads `decoyRef.current`. The habit card
  (`src/DailyHabit.jsx`) then renders nothing, not even an empty state.
- `daily-actions.js`'s `SAFETY_WITHHELD_FROM` withholds herbal, supplement and high-exertion
  suggestions from pregnant, postpartum, breastfeeding and adolescent users, failing closed.
- Backup: in both payloads and both import paths, **replace-only**, and never under decoy in either
  direction.
- Vectors: `test/twin-decoy.test.js`, `test/daily-habit-decoy.test.js`, `test/twin-backup.test.js`.

### 1.5 `breastChecks` (breast self-check archive)

A top-level archive array like `mrsAssessments`: `{id, date, result: 'usual'|'changed', signs[],
side, note, followedUp, createdAt}`, sanitized **per record** by `sanitizeBreastChecks` (an unknown
result drops that record, never the list). Wired through all five `saveAll` places, `wipeAll`, both
backup payloads and `extractProfileFields` (replace-only). Under decoy, `applyArchiveDecoy` empties
it for the page, the Data-tab subtitle and the export ("hide the history, not the section"); the page
shows no illustrations; a check recorded in the decoy view is **added** and never replaces a same-day
record she cannot see (`addBreastCheck`'s `replaceSameDay`, read from `decoyRef`); delete and the
follow-up mark are refused inside `deleteBreastCheck`/`followUpBreastCheck`. It is mirrored and wiped
like every archive and never reaches a widget or the relay. `test/ui-smoke.test.js` drives both
views.

### `screeningResults` — screening results saved on her tap (2026-12-16)

Until this date the Screening tab stored nothing. A user took the anxiety test, came back days later
to compare and found nothing; she had never read the banner. The decision: a result MAY be
saved, **only when she taps «ذخیره»**, never automatically. A record is `{id, toolId, date,
totalScore, band}` (`src/screening/screeningResults.js`), built field by field so her answers (and
PHQ-9 item 9 above all) cannot reach storage even if a caller passes them; the answers themselves
remain component state, gone when the quiz closes. Same archive treatment as `breastChecks`: all five
`saveAll` places, `wipeAll`'s `fresh` object and setter run, both backup payloads,
`extractProfileFields` for replace; merge is a UNION against the raw on-device list
(`mergeScreeningResults`: local wins, nothing on the device is lost, also under decoy), a TOTAL sanitizer (one bad
record is dropped alone; an unknown band drops the band, not the record). In the localStorage mirror
like every archive, wiped by the same `clear()`; never read by `sw.js`, the feed, notifications or
the relay (a source test pins that).

**Under decoy it is invisible and inert, stricter than `breastChecks`:** `applyArchiveDecoy` empties
the display copy, so there is no card line, no history, no count, and the export carries `[]`; the
tab receives `onSaveResult`/`onDeleteResult`/`onRestoreResult` as `null`, so there is no save button, no delete
and no undo; and all three actions in `App.jsx` refuse first thing via `decoyRef.current`, so nothing from the decoy view
can add to or destroy her real archive. (Breast checks may be ADDED from the decoy view; a screening
save may not, per the decision for this feature.) The banner under decoy keeps the old
"nothing is saved" sentence, which is the true one there. `test/ui-smoke.test.js` drives both views
through the real decoy unlock; `test/screening-results.test.js` holds the source guards.

### 1.6 Platform backup and device transfer

Neither cloud backup nor a device-to-device transfer may copy her data.

- **Android:** `allowBackup="false"` is not enough on Android 12+, so `android-native/` declares
  `dataExtractionRules` excluding root, file, database, sharedpref and external storage from both
  cloud backup and device transfer (`test/android-backup-rules.test.js`).
- **iOS:** vault and attachment files are backup-excluded with complete file protection. Anything
  else that would date her cycle (such as the notification log) is a file under the same rules,
  never `UserDefaults`, which iCloud backup and Quick Start copy. A widget extension needs a
  backup-excluded file in the app-group container, not a defaults suite.

---

## 2. Lock, decoy and concealment

### 2.1 Overview

PIN lock (PBKDF2-SHA256, 600,000 iterations) · decoy mode (a separate `decoyHash`/`decoySalt`) ·
encrypted backup (AES-GCM, PBKDF2 600,000) · lock-screen notification content hidden by default ·
re-lock after 60 s hidden · a manual quick-conceal button · a masked passphrase dialog · the
storage banners above.

**Changing the PBKDF2 iteration count invalidates every existing PIN and backup.**

### 2.2 Re-lock and quick-conceal

- **60 s hidden re-lock** (`src/relock.js`) measures with both `Date.now()` and `performance.now()`
  and fails closed, so setting the phone's clock back cannot keep the app open.
- **Quick-conceal** (`.head-quicklock-btn`, `App.jsx`) covers the moment the phone is handed over
  or grabbed, which the timer cannot. It is a small icon in the header beside the bell and gear: not
  a "panic" control, which would itself announce that the app hides things.
  - It performs **exactly** the timer's transition (`hiddenAt.current=0; setUnlocked(false)`): one
    lock mechanism, not two.
  - **No `confirm()`**: an instant-conceal control that pauses to ask is useless.
  - It never reads `isDecoy`, so it looks and behaves the same in both views by construction.
  - Shown only when `lock?.enabled`.

### 2.3 Decoy mode

Unlocking with the decoy PIN shows a stripped view of the same data.

- **`displayDays` strips `sex`, `notes`, `drsp` and `pain.note`.** Period data stays visible, because
  a blank app is itself a tell. `analyze()` runs on `displayDays`, so the engine cannot derive a
  hidden field. Every consumer reads `displayDays` and `displayProfile`, never raw `days`/`profile`;
  under decoy `displayProfile` is the frozen `DECOY_PROFILE`.
- **Every per-day field is classified.** `DECOY_FIELD_REVIEW` in `test/decoy-strip.test.js` records
  a strip-or-keep decision, with a reason, for every field `sanitizeEntry` outputs. A new field fails
  `npm test` until it is classified. The guard is an allowlist because the only risk is
  *under*-stripping; a test asserting that unlisted fields survive would block the fix.
- **What the decoy view cannot see, it cannot destroy.** Top-level hidden fields survive an edit
  because `toggleDay` merges `{...stored, ...patch}`. Nested ones need help: `PainCard` rebuilds the
  whole `pain` object from what it can see, so `preserveDecoyHiddenNested` re-attaches hidden nested
  values to any patch that replaces their parent.
- **Destructive actions are refused under decoy, inside the action, not only in the render:**
  - the per-year delete (§3.1);
  - «حذف همه داده‌هام» (`App.wipeAll`, via `decoyRef`);
  - every **replace** restore and the encrypted restore (`DataTab.applyImport` / `restoreEncrypted`,
    via `isDecoy !== false`).

  Their rows are absent from the decoy view. A missing row is a small tell; her real history being
  erasable from the fake view is a far larger harm. A **merge** import stays available: it only adds,
  existing days win, and it runs on `rawDays`. `ui-smoke` drives the real decoy unlock
  (`data tab (decoy): …`).
- **Use `decoyRef.current`, never a captured `isDecoy`,** in callbacks and effects that may run after
  the mode changes.

### 2.4 Wipe

`App.wipeAll()` must reach every substrate: IndexedDB, the localStorage mirror (`store.clear()`), and
OPFS attachment files (`wipeAttachmentFiles()`). A survivor in any of them is a security failure.
Delete-all lives in `App.wipeAll()`, not `DataTab`, because clearing storage without resetting React
state lets `saveAll` re-persist everything. `locale`, theme and calendar system deliberately survive,
so the screen does not visibly change in front of whoever prompted the wipe. Covered by
`test/storage-mirror.test.js`, `test/attachments-opfs.test.js` and a `ui-smoke` guard.

---

## 3. Data operations

### 3.1 Per-year delete (the trashcan on Insights' year cards)

`datesInYear(days, year, yearOf)` (`date-core.js`) collects the keys; `App.jsx`'s `deleteDays`
removes them.

- **The range comes from the same `yearOf` Insights uses to label the card.** A Jalali year is not
  an ISO prefix; injecting `yearOf` guarantees the delete removes exactly the days the card shows.
- **Absent and refused under decoy** (§2.3): from the decoy view it would destroy fields she cannot
  see, and under coercion it is a bulk-destroy control.
- **No forced export first.** She may be deleting a year precisely so it is gone, and an unexpected
  backup file is its own exposure. The confirm names the exact day count instead.
- **A tombstone for every date, written outside the existence check, in one `saveAll`.** Without
  tombstones a merge-import restores the year; with one save per day the batch races itself, since
  `saveAll` reads `savedStateRef`.
- `deleteDays` returns the number actually removed and the toast reports it; 0 is a real answer and
  must never read as success.
- Vectors: `test/year-delete.test.js`.

### 3.2 Import

- **One path.** The encrypted restore goes through `applyImport(src, 'replace')`. The plain
  «بازیابی» button recognises an encrypted file and opens the passphrase dialog, so a backup can be
  restored on a new phone before any PIN is set.
- **Merge goes through `engine.js`'s `mergeDays()` with `preferLocalOnConflict`.** `applyImport`
  stamps a timestamp-less file entry `_m: now`, so plain last-writer-wins would let an old backup
  overwrite current data. "Merge never destroys what is here" is the button's promise. Replace does
  not use `mergeDays`.
- **No tombstone is not a tombstone at 0.** `mergeDays` tests `k in deleted`; a day with no `_m`
  (every onboarding-seeded day) must survive a merge.
- **Test the real path.** A unit test of `mergeDays` cannot detect that nothing calls it.
  `test/data-tab-import-merge.test.js` drives the user path; both native ports are held to the PWA by
  `merge-decoy-golden.json`.

### 3.3 Backup passphrases

- **Strength:** at least 10 characters and **not all digits**, where digits include Persian and
  Arabic-Indic (`۱۲۳`, `١٢٣`); a Latin-only `/^\d+$/` would accept those. 600,000 PBKDF2 iterations
  cannot rescue a small keyspace: at a conservative GPU estimate a 6-digit passphrase falls in about
  29 seconds, and length alone does not help (6 digits and 6 alphanumerics differ by four orders of
  magnitude).
- **Validated on export only.** `backupPassphraseProblem` has one call site, inside `if (isExport)`.
  Backups made under an older, weaker rule must still open; a validator cannot strengthen a key that
  already encrypted a file. `test/backup-passphrase.test.js` pins the absence by anchoring on the
  `isExport` branch, not on a particular UI mechanism.
- **Entered only through `PassphraseDialog`** (`tabs/DataTab.jsx`), never a native `prompt()`, which
  renders in an OS dialog the app can neither mask nor position. The dialog is a focus-trapped
  `.drawer` sheet with a `type="password"` field.
  - **Export asks twice, restore asks once.** A typo in an export passphrase is unrecoverable and
    silent until the day she needs the file. A restore either works or fails at once.
  - **No reveal toggle.** It would recreate the cleartext exposure on a tap; the repeat field is
    what makes doing without it affordable.
- Vectors: `test/passphrase-dialog.test.js`, whose first vector reads the source, because "no
  `prompt(` survives" is a claim no rendered test can make.

### Decoy and lock changes (2026-12-23, fix list P2–P16)

- **Decoy no longer gives itself away in five places:** the Calendar sentence that appeared only in pregnancy or after birth; an article left
  open when the web app locks; the read-alert history; the help page about the second PIN; «شروع دوباره», which is absent under decoy and refused
  inside the action. Tests: `test/decoy-and-lock-regressions.test.js`, `test/quick-lock.test.js`.
- ⚠️ **Still open, for the coercion specialist:** the lock section is absent from Settings under decoy, and that absence is a clue. **Do not describe
  decoy as protection from a controlling partner** until a specialist has tested it.
- **Wrong PINs wait:** four free tries, then 30 s, 1 min, 5 min, then 15 min each. Same steps in `src/pinDelay.js`, `core/PinDelay.kt` and
  `Model/PinDelay.swift`; the count is cleared by the right PIN, the decoy PIN and a wipe. The first tries are free on purpose: under pressure she must
  reach decoy at once. On the web it slows a person, not someone who can edit browser storage.
- **What the lock does not do is now said on screen:** the web lock does not encrypt; on Android and iPhone the decoy copy is protected by the
  phone's key, not her PIN.
- **Android backup:** the text waits in `PendingExport`, outside the screen, so a rotation no longer leaves an empty file; a failed write says so.
- **iPhone:** a failed save now shows `app.alert.saveFailed`.
- **"Delete everything" does not delete backup files.** The confirmation already says so; whether the button's name misleads is open.
