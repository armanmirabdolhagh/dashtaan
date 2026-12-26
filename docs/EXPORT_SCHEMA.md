# Dashtaan export schema

> **Scope:** the on-disk shape of a Dashtaan backup file — the only route by which user data ever
> leaves a device. It must stay consistent with the export payloads in `src/tabs/DataTab.jsx`,
> `extractProfileFields` in `src/backupProfile.js`, and `sanitizeEntry` / `sanitizeDays` /
> `sanitizeDeleted` / `migrateBackup` in `src/engine.js`. **If you change a field there, update this
> file in the same commit**: it has drifted behind the code before, each time with every test green.
>
> **Reconciled against the code on 2026-10-10; `screeningResults` added 2026-12-16.** The example payloads below are the real key lists
> of both exports, in their order. `AGENTS.md` keeps the tripwires; this file is the contract.

## Two standing hazards

- **An unknown contraception method nulls the WHOLE contraception record.**
  `sanitizeContraceptionState` returns `null` for the entire state object on a method it doesn't
  know, not just the method string. So a backup written by this build for a `copperIud` user
  (added 2026-08-16), restored on an older build, silently loses her method, `since` and
  `stoppedAt`. `SCHEMA_VERSION` can't help: `migrateBackup` never touches profile fields. Any new
  method bucket or enum value in a replace-only field carries the same cross-version risk; say so
  when you add one. The fix, if it ever bites, is a tolerant sanitizer that keeps the dates.
- **An export taken under decoy is the decoy view.** `DataTab` receives `displayDays`, the
  decoy profile and decoy-emptied archives; the twin state is withheld (`applyTwinDecoy`) and
  `breastCheckReminder` is written as `null`. A decoy export never reveals what decoy hides.

---

## Two backup formats

**Plaintext JSON** (Data tab → backup, behind a confirmation because the file lands unencrypted) —
`dashtan-backup-<date>.json`:

```json
{
  "app": "dashtan",
  "schemaVersion": 4,
  "v": 2,
  "exported": "2026-10-10T08:00:00.000Z",
  "twin": { "actionHistory": [ { "date": "YYYY-MM-DD", "actions": [ { "id": "…", "completed": true, "hour": 21 } ] } ],
            "priorities": { "sleep": 4, "movement": null, "nutrition": null, "stress": 5, "cycle": null },
            "clinicalLabs": { "amh": null, "fsh": null, "estradiol": null },
            "graceModeActive": false, "advancedPoolEnabled": false, "_v": 1 },
  "days": { "YYYY-MM-DD": { /* day entry, see below */ } },
  "deleted": { "YYYY-MM-DD": 1718784000000 },
  "doctorVisits": ["YYYY-MM-DD"],
  "contraception": { "method": "shortActing", "since": "YYYY-MM-DD", "stoppedAt": null },
  "contraceptionHistory": [ { "method": "larc", "since": "YYYY-MM-DD", "stoppedAt": "YYYY-MM-DD" } ],
  "emergencyContraception": { "takenOn": "YYYY-MM-DD", "type": "lng" },
  "missedContraceptionDose": { "loggedOn": "YYYY-MM-DD" },
  "postpartum": { "since": "YYYY-MM-DD", "breastfeeding": true },
  "postpartumHistory": [ { "since": "YYYY-MM-DD" } ],
  "pregnantSince": "YYYY-MM-DD",
  "pregnancyHistory": [ { "since": "YYYY-MM-DD", "endedOn": "YYYY-MM-DD" } ],
  "profileName": "Sara",
  "tests": [ { "id": "…", "date": "YYYY-MM-DD", "category": "other", "label": "HPV", "attachmentId": "…", "createdAt": 1718784000000 } ],
  "doctors": [ { "id": "…", "name": "Dr. Sara", "phone": "+98…", "address": "…", "createdAt": 1718784000000 } ],
  "visitRecords": [ { "id": "…", "date": "YYYY-MM-DD", "doctorId": "…", "notes": "…", "attachmentId": null, "createdAt": 1718784000000 } ],
  "mrsAssessments": [ { "id": "…", "date": "YYYY-MM-DD", "items": { "1": 2, "2": 1, "...": "...", "11": 3 }, "createdAt": 1718784000000 } ],
  "breastChecks": [ { "id": "…", "date": "YYYY-MM-DD", "result": "usual", "signs": [], "side": null, "note": "", "followedUp": false, "createdAt": 1718784000000 } ],
  "screeningResults": [ { "id": "…", "toolId": "gad7", "date": "YYYY-MM-DD", "totalScore": 12, "band": "moderate" } ],
  "breastCheckReminder": { "enabled": true, "since": "YYYY-MM-DD" },
  "profile": { "lifeStage": "reproductive", "menarcheApprox": null, "intents": ["patterns"], "effort": null, "conceiveSince": null, "drspPromptSince": null, "version": 1, "completedAt": "…", "lastReviewedAt": null },
  "enabledTabs": ["games"],
  "attachments": {
    "attId1": { "name": "result.pdf", "mime": "application/pdf", "size": 234000, "dataUrl": "data:application/pdf;base64,…", "addedAt": 1718784000000 }
  }
}
```

**Encrypted** (offered only when a PIN lock is set) — `dashtan-encrypted-<date>.txt`. The **same
keys**, nested one level under `data`, AES-GCM encrypted with a PBKDF2-derived key (600k iterations)
and written as chunked base64. The passphrase is checked for strength on export only, and is entered
only through the masked `PassphraseDialog`:

```json
{
  "app": "dashtan", "schemaVersion": 4, "v": 3, "encrypted": true,
  "exported": "...",
  "data": { "twin": {…}, "days": {…}, "deleted": {…}, …every key of the plaintext payload…, "attachments": {…} }
}
```

`v` differs between the two (`2` plaintext, `3` encrypted). It is a legacy marker — read
`schemaVersion`, never `v`. Values are written as the device holds them: a field never set may be
`null` or an empty array rather than absent.

### Field notes

- `app` — always `"dashtan"`. Import rejects a file with no `days` object regardless of this
  field; it's a hint, not a gate.
- `schemaVersion` — integer describing the shape of `days`/`deleted` entries only, not the app
  version. **This is the field migration and tooling should read.**
- `v` — legacy version marker. Kept for backward identification; do not add new meaning to it.
- `exported` — ISO 8601 timestamp. Informational, not validated on import.
- `doctorVisits` — ISO dates the user logged a clinic visit on. Optional; absent in older
  backups. On import: **replace** takes the file's list, **merge** unions it with the device's
  (deduped, sorted). Drives the annual visit reminder only.
- `contraception` — the current contraception episode, `{method: 'shortActing'|'larc'|'injectable'|
  'copperIud', since: 'YYYY-MM-DD', stoppedAt: 'YYYY-MM-DD'|null}` (see "Two standing hazards" for
  `copperIud`). Sanitized by `sanitizeContraceptionState`.
  Optional; absent in backups from before 2026-08-06 or if never set.
- `contraceptionHistory` — array of **past, already-closed** contraception episodes (same shape as
  `contraception`, but `stoppedAt` is required/non-null — an entry without one is dropped).
  Sanitized by `sanitizeContraceptionHistory`, capped at the most recent 24 entries. Feeds
  `rawIntervals`' contraception-transition exclusion (see the `contraceptionState` param comment on
  `analyze()`) so a restored device doesn't re-treat an old, already-excluded transition gap as a raw
  cycle-length data point. Optional; absent in backups from before 2026-08-06.
- `emergencyContraception` — `{takenOn: 'YYYY-MM-DD', type: 'lng'|'upa'}`. Sanitized by
  `sanitizeEmergencyContraception`. In the engine it stays active for at least `EC_EFFECT_WINDOW_DAYS` (7) and until her next period starts (2026-12-23) —
  exported regardless of age; the engine, not the export, decides whether it's still active.
  Optional.
- `missedContraceptionDose` — `{loggedOn: 'YYYY-MM-DD'}`. Sanitized by
  `sanitizeMissedContraceptionDose`. Same age-out-in-the-engine note as above
  (`MISSED_DOSE_WINDOW_DAYS`, 7). Optional.
- `postpartum` — `{since: 'YYYY-MM-DD', breastfeeding: boolean}`. Sanitized by `sanitizePostpartum`.
  Optional; `null`/absent means not postpartum.
- `pregnantSince` — `'YYYY-MM-DD'` or `null`. Sanitized by `sanitizePregnantSince`. Optional.
- `profileName` — free-text display name shown at the top of the Data tab. Sanitized by
  `sanitizeProfileName` (cut to 60 chars, then trimmed; a non-string becomes `''`). Android applies
  the same rule on import, read and save since 2026-11-27 (`PwaBackupCodec.sanitizeProfileName`);
  iOS does not yet (`PLATFORM_PARITY.md` gap 16). Cosmetic only — never read by `analyze()`.
  Optional; added 2026-08-07.
- `tests` — array of lab/test-result archive records: `{id, date: 'YYYY-MM-DD', category, label,
  attachmentId: string|null, createdAt: epoch-ms}`. Sanitized by `sanitizeTests`, capped at
  `MAX_ARCHIVE_RECORDS` (1000). Pure archive data — no `analyze()` consumer at all. `attachmentId`
  is a foreign key into `attachments` (below); the file/photo itself never lives inline here.
  Optional; added 2026-08-07.
- `doctors` — array of address-book records: `{id, name, phone, address, createdAt: epoch-ms}`.
  Sanitized by `sanitizeDoctors` (an entry with no non-empty `name` is dropped), capped at
  `MAX_ARCHIVE_RECORDS`. Purely informational — no engine consumer. Optional; added 2026-08-07.
- `visitRecords` — array of doctor-visit journal entries: `{id, date: 'YYYY-MM-DD', doctorId:
  string|null, notes, attachmentId: string|null, createdAt: epoch-ms}`. Sanitized by
  `sanitizeVisitRecords`, capped at `MAX_ARCHIVE_RECORDS`. Deliberately separate from the older,
  plain-ISO-date `doctorVisits` list above — that one only drives the annual-checkup reminder;
  this one is a richer per-visit journal with no engine consumer. Optional; added 2026-08-07.
- `mrsAssessments` — array of MRS (Menopause Rating Scale) periodic self-assessments:
  `{id, date: 'YYYY-MM-DD', items: {"1"-"11": 0-4}, createdAt: epoch-ms}`. Sanitized by
  `sanitizeMrsAssessments`, capped at `MAX_ARCHIVE_RECORDS`. `items` may be partial (a respondent
  who skips an item shouldn't lose the whole record on import) — missing items score 0 via the
  shared `mrsScoreFor()` helper, same "absent means unrated" caveat as `drsp`. Pure archive data
  like `tests`/`doctors`/`visitRecords` — `analyze()` never reads it; the trend shown in
  `tabs/Insights.jsx` is computed directly off this array at render time. Optional; added
  2026-08-09.
- `breastChecks` — array of breast self-check records: `{id, date: 'YYYY-MM-DD', result:
  'usual'|'changed', signs: string[], side: 'right'|'left'|'both'|null, note: string (≤280),
  followedUp: boolean, createdAt: epoch-ms}` (`followedUp`: she said she raised this change with a
  doctor; clears the page's next-step card, nothing else reads it). Sanitized by `sanitizeBreastChecks` (`src/breastCheck/breastCheck.js`),
  capped at `MAX_ARCHIVE_RECORDS`. Only a `changed` record carries signs/side/note. An unknown
  `result` or sign id is dropped PER RECORD / PER SIGN, never the whole array, so a backup from a
  later build that adds a value loses one record, not her history. Replace-only like the other
  archives. No `analyze()` consumer; the reminder's timing reads it. Optional; added 2026-09-26.
- `screeningResults` — screening results she CHOSE to save, by tapping «ذخیره» under a result in
  the Screening tab: `{id, toolId, date: 'YYYY-MM-DD', totalScore: integer|null, band: string|null}`
  and nothing else — **never her answers, never PHQ-9 item 9**. `toolId` is one of
  `SCREENING_RESULT_TOOL_IDS`; `totalScore` is the number the result screen showed (null for breast,
  endo, hmb, threeiq and psst, which show a category instead, and for breast, thyroid, uterine,
  perinatal and cervical, which the app no longer lets her save at all: their screens show neither
  a score nor a titled category); `band` is a key from `SCREENING_BAND_KEYS[toolId]` or null
  (cervical never has one: its steps encode pregnancy and sexual activity). Sanitized by `sanitizeScreeningResults`
  (`src/screening/screeningResults.js`), which is TOTAL: it builds each record field by field (so
  any extra key, `items` included, is dropped), drops a record with an unknown `toolId`, a bad date,
  id or score ALONE, keeps a record whose `band` it does not know with `band: null`, dedupes by `id`
  and caps at `MAX_ARCHIVE_RECORDS`. So a file from a later build that adds a tool or a band loses
  that record or that band, never the list. **Replace** takes the file's list. **Merge UNIONS — the
  one archive that does (2026-12-16):** `mergeScreeningResults(local, file)` keeps every
  on-device record as is and in order, adds a file record only when no record already has the same
  `{toolId, date, totalScore, band}` (ids are not compared), keeps a same-id/different-content file
  record under a fresh id, and at the cap leaves out file records, never local ones. The union is
  taken against the REAL on-device list, also under decoy. A file without the key (every backup
  before 2026-12-16) changes nothing on either path. An OLDER build restoring a newer backup ignores
  the key (it names its fields), so her other data restores normally and only these results are
  not restored there. Exported as `[]` from the decoy view. No `analyze()` consumer, no
  notification reads it. Optional; added 2026-12-16.
- `breastCheckReminder` — `{enabled: boolean, since: 'YYYY-MM-DD'|null}`, the breast self-check
  reminder switch. **The one notification setting that is in the backup** (all others are still
  excluded as cheap to redo): the archive travels, and a restored history whose reminder silently
  stayed off on the new phone is exactly the failure a reminder exists to prevent. Sanitized by
  `sanitizeBreastCheckReminder` (anything unusable → `undefined`, device untouched); restored on
  REPLACE only, folded into `notifSettings` by App.jsx's `onImport`. Written as `null` from the decoy
  view, so an export taken there does not say she uses the feature. Added 2026-09-26.
- `twin` — the Digital Twin key (`src/twin-storage.js`): `actionHistory` (up to 90 days of which
  suggested micro-habits she ticked, with the HOUR but never the minute), `priorities` (1–5 or
  null), `clinicalLabs` (`amh`, `fsh`, `estradiol`, numbers or null), `graceModeActive`,
  `advancedPoolEnabled`, `_v`. Sanitised by `sanitizeTwinState`, which BUILDS its result, so a
  removed field needs no migration (a backup holding it simply loses it on import). Restored on
  **replace only, and never under decoy** — DataTab writes it only when `mode==='replace' &&
  isDecoy===false`. Pinned by `test/twin-backup.test.js`. Added 2026-09-21; `docs/SECURITY_AND_STORAGE.md`
  § `'twin'` has its history.
- `postpartumHistory` — past, superseded `{since}` episodes, a sibling of `postpartum` like
  `contraceptionHistory` is of `contraception`. Sanitised by `sanitizePostpartumHistory`. Added
  2026-08-09.
- `pregnancyHistory` — `[{since, endedOn}]`, past pregnancies that ended without a delivery date.
  Dates only: `sanitizePregnancyHistory` drops every other key, so no outcome or cause can ever be
  written into a backup. Added 2026-09-24.
- `profile` — the onboarding profile `{lifeStage, menarcheApprox, intents[], effort, conceiveSince,
  drspPromptSince, version, completedAt, lastReviewedAt}` (`PROFILE_ONBOARDING_SPEC.md` §6; ids in
  `PROFILE_LIFE_STAGES`/`PROFILE_INTENTS`; `effort` gates nothing). Carries its own `version` so an
  older profile migrates through `sanitizeProfile` on restore rather than being dropped. Under decoy
  the export carries `DECOY_PROFILE`, not her answers. Added 2026-08-16.
- `enabledTabs` — which optional tabs (`games`/`wiki`/`screening`) she turned on. Sanitised by
  `sanitizeEnabledTabs`, which is TOTAL: an id this build doesn't have is dropped, so a backup from a
  build with an extra tab cannot enable it here. Added 2026-09-12.
- `attachments` — map of `attachmentId -> {name, mime, size, dataUrl, addedAt}`, the file/photo
  blobs referenced by `tests[].attachmentId`/`visitRecords[].attachmentId`. **This EXTERNAL shape
  (the JSON that lands in the backup file) is UNCHANGED by the 2026-09-06 OPFS move below** —
  every entry still carries a real base64 `dataUrl` in the exported file, for backward compatibility
  with every existing backup and with the encrypted-restore/plaintext-import code that reads this
  shape. What changed is only where the binary sits ON-DEVICE between exports, per
  `src/attachments.js`'s own header comment: `storage.js`'s `'attachments'` IndexedDB key now holds
  **metadata only** (`{name, mime, size, addedAt, opfs:true}`, no `dataUrl`) for an attachment whose
  binary lives in the Origin Private File System (OPFS) instead, when the browser supports it
  (feature-detected; falls back to the original base64-in-IndexedDB shape — `opfs:false`, `dataUrl`
  present — everywhere OPFS is unavailable). `loadAttachmentsForExport()` reads each OPFS file back
  into a real `dataUrl` **at export time only**, never persists it that way; `saveAttachmentsMap()`'s
  import path (`materializeImportedAttachments()`) writes an incoming `dataUrl` straight into OPFS
  when available, so a restored backup ends up OPFS-resident on a build that supports it, and
  falls back to the original base64-resident shape otherwise. **Migration:** attachments added
  before 2026-09-06 are left exactly as they were (base64-resident) — never bulk-migrated into OPFS
  on load; only a NEW upload or a fresh import goes to OPFS. See `SECURITY_AND_STORAGE.md`'s "Storage durability"
  section for the design/migration trade-off.
  **How a binary file ends up as valid JSON:** it never is binary in the first place —
  `src/attachments.js`'s `addAttachment()` runs the uploaded file through a data-URL conversion at
  upload time (FileReader in a real browser), so what's actually exported is already a base64
  **data-URL string**. Cost: the usual ~33% base64 size inflation for anything not OPFS-resident,
  and an 8MB raw-file ceiling (`MAX_ATTACHMENT_BYTES` in `attachments.js`) so one huge photo can't
  balloon a backup file silently. Optional; added 2026-08-07, moved to OPFS 2026-09-06.

**Import semantics.** `days`/`deleted` follow the merge or replace the user picked; `doctorVisits`
replaces on replace and unions on merge. **Every other field above is applied on replace only, never
on merge** (the encrypted restore is always a replace). A merge is a casual action — importing a
second device's logs — and silently overwriting her current contraception method, pregnancy status
or archives as a side effect would be a surprising, high-stakes change. The replace-only set is
exactly what `extractProfileFields()` returns plus `twin` and `attachments`; count from that function,
not from prose. `attachments` has its own step (`mergeAttachmentsFromImport()`): replace overwrites the map and
deletes the OPFS files of the attachments it replaced; **merge imports none** (2026-11-14; until then it
unioned them, which stored files whose tests and visit records the merge never imported, invisible to
her and carried into every later backup). Android matches: its merge never touched attachments, and its
replace now deletes the files it orphans (`AttachmentModel.filesOrphanedBy`). Both functions live in `src/backupProfile.js` so they have direct unit tests
(`test/backup-profile.test.js`). `breastCheckReminder` is not a `saveAll` field: App.jsx's `onImport`
folds it into `notifSettings`.

### What a backup does NOT contain

Everything else in the vault stays on the device and is **lost on a restore to a new phone**:
`notifSettings` (except the breast-check reminder above), `games`, `notifRead`, `enabledSymptoms`,
`reportInclude`, `trackingGoal`, `cycleStage`, `perimenopauseFlag`, `drspEnabled`, `theme`,
`calSystem`, `locale`, `lastExport`, `lastOpenedAt`, `seenTours` (deliberately; `ARCHITECTURE.md`
§7), `fertileNoteDismissedFor`, `noteDismissedFor`, `defaultDoctorsSeeded`, and the `lock`
object (PIN hash, salt, decoy hash — exporting those would be a liability).

So "restore my backup" gives back **history, clinical/life-stage state and archives, not app
setup** — worth saying plainly in user-facing copy. Note that "two taps to redo" describes the
effort, not the consequence: `trackingGoal`, `cycleStage` and `perimenopauseFlag` are authoritative
engine inputs, and until she re-picks them the engine runs on defaults that change predictions,
suppression and confidence.

---

## Day entry fields

All fields are optional; an entry may contain any subset. Fields not in this table are **dropped
silently** on import by `sanitizeEntry` — intentional forward compatibility, so a newer file
opened by an older build degrades instead of erroring.

| Field | Type | Validation | Notes |
|---|---|---|---|
| `flow` | string | one of `spotting`, `light`, `medium`, `heavy` (`_FLOW_SET`) | |
| `isPeriod` | boolean | only `true` is kept | she said this bleed is her period (2026-12-23). Additive and optional; an older build drops it and classifies the bleed itself. Kept under decoy: it is period data |
| `energy` | number | `1`–`5` inclusive | |
| `symptoms` | string[] | strings only; **truncated** to 60 | period-phase symptom ids |
| `pmsSymptoms` | string[] | same as `symptoms` | PMS-phase symptom ids (legacy; canonical writes go to `symptoms`) |
| `postSymptoms` | string[] | same as `symptoms` | post-period symptom ids (legacy, same) |
| `sympLevels` | object<string, number> | each value `1`–`3` inclusive; others dropped per key | per-symptom severity, keyed by symptom id |
| `bbt` | number | `30`–`45` (°C) | basal body temperature |
| `lh` | string | one of `negative`, `positive`, `peak` (`_LH_SET`) | LH test strip result |
| `mucus` | string | one of `dry`, `moist`, `sticky`, `creamy`, `eggwhite` (`_MUCUS_SET`, mirrors `MUCUS_TYPES`) | the FERTILITY ladder. `moist` added 2026-12-05 (Sensiplan's `f`, felt not seen): a build without it — the PWA, Android or iOS before that date — DROPS the value on import, so those days come back with no mucus reading and the window falls back to the calendar start (data loss, not a safety risk). Both native codecs gained it in the same release |
| `discharge` | object | `{consistency?, odor?}`, each an id in `DISCHARGE_CONSISTENCY_IDS` / `DISCHARGE_ODOR_IDS`; unknown values are dropped per key, and an object left empty is dropped entirely | added 2026-08-30. **A PATHOLOGY axis, deliberately separate from `mucus`.** Merging them would destroy the `eggwhite` fertile-window signal — see `sanitizeEntry`'s own comment. No note may name a condition from it (`AGENTS.md`) |
| `disturbances` | string[] | each a known id in `_DISTURB_SET` (`DISTURBANCES`); others dropped | excludes the reading from the coverline/rise calculation |
| `pain` | object | structured pain record (side / location / severity / duration / relief / impact / note). `relief` ∈ not_taken/helped/not_helped and `impact` ∈ none/limited/stopped added 2026-09-24 — an older build drops just those two keys. `radiatesToLeg` (only ever `true`) added 2026-11-18, same rule | written by `PainCard`. **`pain.note` is stripped from `displayDays` in decoy mode** |
| `sex` | object | `{happened: boolean, protected: boolean\|null}` — kept only if `sex` is an object **and** `happened` is a strict boolean. `protected` survives only when `happened===true` and it is a strict boolean; otherwise forced to `null` | **stripped from `displayDays` in decoy mode** |
| `drsp` | object | keys `"1"`–`"24"` (DRSP item numbers), values integers `1`–`6`; invalid pairs dropped; at most 24; dropped entirely if none survive | the item-level DRSP form (`DRSP_ITEM_LEVEL_SPEC.md`); the reason for schema v4. **Stripped from `displayDays` in decoy mode** |
| `pbac` | object | `{pads:{light,moderate,soaked}, tampons:{light,moderate,soaked}, clots:{small,large}, flooding}`, each a non-negative integer ≤20 | PBAC/Higham chart tally (added 2026-08-09). Whole field dropped (not partially clamped) if any present group is malformed, or if every count is zero. Summed per bleed episode by `analyze()` into `pbacTotal`/`pbacPossibleMenorrhagia` |
| `hormonalContraception` | boolean | stored only when exactly `true` | legacy per-day flag; the persisted `contraception` state replaced it |
| `notPeriod` | boolean | stored only when exactly `true` | reversible override: "this bleed wasn't a real period" |
| `noMissedPeriod` | boolean | stored only when exactly `true`, on a cycle's start day | added 2026-10-28: her answer "no period was missed in this cycle" to the skipped-cycle question; returns a ~2x/3x interval to the statistics. An older build drops it and asks again |
| `notes` | string | **truncated** to 2000 characters | free text. **Stripped from `displayDays` in decoy mode** |
| `_m` | number | finite epoch-ms | **last-modified timestamp — drives `mergeDays` conflict resolution. Treated as `0` if absent.** |

### The single most important behaviour: sanitize drops, it does not clamp

A `bbt` of `29.9` or `45.1` is **not** clamped to `30`/`45` — the whole `bbt` field is silently
dropped, as if never set. Same for every other ranged or enumerated field. (The exceptions are
lengths: the symptom arrays and `notes` are truncated, not dropped.) The semantics are **whitelist
admission**, not clamping:

```js
if(typeof e.bbt==='number' && e.bbt>=30 && e.bbt<=45) o.bbt=e.bbt;
```

A naive `coerceIn(30.0, 45.0)` in a port would silently change behaviour — accepting and clamping
garbage where the original rejects it outright. If every field is invalid, `sanitizeEntry` returns
`null`, not `{}`.

**Date keys:** `sanitizeDays` only processes keys matching `^\d{4}-\d{2}-\d{2}$`; anything else is
dropped before `sanitizeEntry` ever runs.

---

## `deleted` (tombstone map)

```json
{ "2026-03-01": 1718784000000 }
```

- Key: `YYYY-MM-DD`. Value: finite epoch-ms timestamp of the deletion.
- A tombstone with timestamp `T` beats a day entry with `_m < T`. An entry with `_m >= T`
  (a re-add after the delete) wins and clears the tombstone.
- Implemented in `mergeDays`; must not change without a major version bump.

**Known untested edge case:** the day-vs-day comparison uses `>=` (exact tie → local wins, covered
by a test), but the tombstone-vs-edit check uses strict `>` (`if((deleted[k]||0) > bestM)`) — so on
an *exact* timestamp tie between a delete and an edit, **the edit wins and the day is
resurrected**. That specific tie has no vector. Flagged as an open item.

---

## Stability contract

**MAY change without a schema-version bump:**

- Adding a new optional day-entry field.
- Widening a numeric range or adding a new enum member.
- Adding new top-level keys to the backup object. Every top-level addition since 2026-08-06 is
  this case; `schemaVersion` has stayed at `4` through all of them. **But a new enum value in a
  replace-only field is NOT free across versions** — see "Two standing hazards".

**MUST NOT change without bumping `SCHEMA_VERSION` and adding a migration step:**

- Renaming or removing a day-entry field.
- Narrowing a numeric range or removing an enum member.
- Changing what `_m` means or how it's compared.
- Changing the `YYYY-MM-DD` date-key format.
- Changing what a `deleted` value means (currently: epoch-ms of deletion).

**Forward compatibility:** unknown fields are dropped by `sanitizeEntry` — not preserved, not
erroring. A file from a newer schema opened in an older build loses the fields the old build
doesn't understand, but imports the ones it does.

**Backward compatibility:** an older file (lower `schemaVersion`, or none) is run through
`migrateBackup()` before `sanitizeDays()` on **every** import path — plaintext import, encrypted
restore, and the app's own load effect against the live stored profile.
**A newer file (2026-12-23):** when `schemaVersion` is higher than this build's `SCHEMA_VERSION`, all three platforms warn in the
import preview (`dataTab.importDrawer.newerVersion`), for plain and encrypted files. The import is still allowed. It cannot see an
additive field that never bumped the version, so it is a warning, not a guarantee.

`migrateBackup` is pure: `{app, schemaVersion?, v?, days, deleted} → {days, deleted, schemaVersion}`.

> **Encrypted restore must call `migrateBackup` + `sanitizeDeleted` too.** It's a separate code
> path from plaintext import and it is easy to omit one of them there. See `DataTab.jsx`.
>
> **This category of bug already happened once, silently:** the encrypted-restore handler read
> `doctorVisits` off `migrateBackup`'s return value (`mig.doctorVisits`), but `migrateBackup` only
> ever returns `{days, deleted, schemaVersion}` — so `mig.doctorVisits` was always `undefined`, and
> every encrypted restore silently wiped doctor-visit history back to empty. Found and fixed
> 2026-08-06 while adding the profile-field restore (not part of that ask). Fixed by reading `doctorVisits` (and now the profile fields) off the
> decrypted payload directly (`src = decrypted.data||decrypted`), not off `migrateBackup`'s return
> value — `migrateBackup` only ever transforms `days`/`deleted`/`schemaVersion`, nothing else
> should be read through it.

---

## Version history

| `schemaVersion` | Marker in old files | Change |
|---|---|---|
| 1 | no `v`, no `schemaVersion` | earliest format; `cramp` (numeric 0–2) was seeded on new entries but never validated by the sanitizer, so it was silently dropped on any re-import |
| 2 | `v: 2`, no `schemaVersion` | format shipped before `schemaVersion` was introduced |
| 3 | `schemaVersion: 3` | adds the explicit `schemaVersion` field and the `migrateBackup` step; folds any legacy `cramp > 0` into `symptoms: ['cramps']` instead of dropping it |
| 4 | `schemaVersion: 4` | adds optional `drsp` field on day entries (object, keys = canonical DRSP item number strings "1"–"24", values = integers 1–6); purely additive, no v3 field is renamed or removed |

Current: `SCHEMA_VERSION = 4` (`src/engine.js`). The `sv<4` branch in `migrateBackup` is a
version-stamp no-op — `drsp` is additive and no existing field changes shape.

## Adding a new migration step

In `migrateBackup` (`src/engine.js`):

```js
if(sv<NEW_VERSION){
  // transform `days` here
  sv=NEW_VERSION;
}
```

Bump `SCHEMA_VERSION`, add a row to the table above, and add a vector to
`test/migrate-backup.test.js` exercising the old shape.
