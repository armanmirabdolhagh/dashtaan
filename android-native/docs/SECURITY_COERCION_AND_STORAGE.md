# Security, Coercion Threat Model, & Storage Durability (`android-native/`)

Dashtan is designed for users who may be forced to unlock their phone or hand it over to a partner, family member, or authority figure. Every storage, UI, widget, and notification surface in `android-native/` enforces the coercion threat model documented in `../docs/SECURITY_AND_STORAGE.md`.

---

## 1. Dual-PIN Authentication & Decoy Mode (`CoercionSafeStore.kt`)

1. **PBKDF2-HMAC-SHA256 at 600,000 Iterations & Constant-Time Verification (`verifyPin`)**:
   - Both the primary PIN (`pinHash`, `pinSalt`) and the decoy PIN (`decoyHash`, `decoySalt`) are configured via `CoercionSafeStore.withConfiguredPins` and derived using `CoercionSafeStore.derivePbkdf2KeyBytes` (`PBKDF2WithHmacSHA256`, `600_000` iterations, `256`-bit output).
   - `CoercionSafeStore.verifyPin(candidatePin, state)` compares derived hashes using constant-time `MessageDigest.isEqual` and returns a sealed `PinVerifyOutcome` (`RealUnlock`, `DecoyUnlock`, `InvalidPin`, or `NoPinConfigured`), wired directly into `PinUnlockScreen` in `MainActivity.kt`.
2. **Plausible Deniability (Never Blank Under Decoy)**:
   - Entering the Decoy PIN sets `isDecoyMode = true` and immediately calls `NativeNotificationDispatcher.cancelAllOnDecoyOrWipe(context)` plus writes a neutral widget snapshot (`isDecoy = true`).
   - Unlike naive panic modes that show an empty app (which immediately signals a hidden vault if the coercer knows she uses the app), Decoy mode **keeps menstrual flow dates, BBT, LH, mucus, and structured pain severity visible**, while stripping sensitive personal/intimate records via `CoercionSafeStore.applyDecoyStrip`:
     - Strips `sex`, `notes`, `drsp`, and `pain.note`.
     - Strips `DECOY_STRIPPED_SYMPTOM_IDS` (`dyspareunia`, `libido_high`, `libido_low`, `vaginal_burning`, `vaginal_itching`, `vaginal_dryness`, `pelvic_pain`) from `symptoms`, `pmsSymptoms`, `postSymptoms`, and `sympLevels`.
   - `CoercionSafeStore.displayVaultState(rawState, isDecoy, forExport)` masks `trackingGoal` (`"track"`), `perimenopauseFlag` (`false`), `contraceptionState` (`null`), `contraceptionEvents` (`null`), `pregnancyHistory` (`emptyList()`), `postpartum.history` (`emptyList()`), `breastChecks` (`emptyList()`), `screeningResults` (`emptyList()`), and `attachments` (`emptyMap()`) before reaching `CycleEngine.analyze()`, the UI, or backup exports (`1aad419`, `0434cfa`).
   - `CycleEngine.analyze()` always runs on `displayVault` (never raw state), and `NotificationsAndWidgets.notifItemsForToday` suppresses `pregnancyDangerSign`, `pregnancySignalWithIud`, `injectableLate`, and `recentPregnancyEnd` under decoy mode (`1aad419`).
3. **Profile Setup Invariant (`needsProfileSetup`)**:
   - `CoercionSafeStore.displayProfile(rawProfile, isDecoy = true)` returns `DECOY_PROFILE` (`lifeStage = "undisclosed"`, `completedAt = null`).
   - `needsProfileSetup(profile)` checks `profile == null`, **never** `profile?.completedAt == null`, so unlocking into Decoy mode never triggers the first-run onboarding wizard.
4. **Editing Under Decoy (`preserveDecoyHiddenNested`)**:
   - If the user logs or edits a day while in Decoy mode, `preserveDecoyHiddenNested(rawExisting, editedFromDisplay, isDecoy = true)` merges her visible edit back onto `rawExisting` without losing her hidden `sex`, `notes`, `drsp`, `pain.note`, or stripped symptoms.
   - **Deliberate "Clear Means Clear" Exception**: If `editedFromDisplay.pain == null` (she explicitly cleared pain on that day), `pain` becomes `null` rather than letting `pain.note` survive invisibly.

---

## 2. Dual-Store Revision Mirror & AES-256-GCM Backups (`VaultRepository.kt` & `NativeVaultPersistence`)

1. **Revision-Stamped Primary + Mirror Recovery (`saveVaultState` / `loadVaultState`)**:
   - `VaultRepository` writes every state key (except `MIRROR_EXCLUDED_KEYS = setOf("attachments")`) to both `primaryStore` and `mirrorStore` with a monotonically increasing revision stamp (`rev`) and sets a `seenBreadcrumb`.
   - `VaultRepository.saveVaultState(state)` and `loadVaultState(defaultState)` persist and restore the full `VaultState`. If `primaryStore` is wiped while `seenBreadcrumb` is true and `mirrorStore` is non-empty, `wasWiped = true` and `recovered = true` as all entries are restored from `mirrorStore`. If any key in `mirrorStore` has a newer `rev` than `primaryStore`, the newer revision wins.
   - On Android, `NativeVaultPersistence` (`NativeAndroidCapabilities.kt`) mirrors state across two separate `SharedPreferences` files (`dashtan_vault_primary` and `dashtan_vault_mirror`) stamped with `_rev`, shared between `MainActivity` and `DashtanNotificationReceiver`.
2. **AES-256-GCM Encrypted Backups (`encryptBackup` / `decryptBackup`)**:
   - Uses a random 16-byte salt, 12-byte GCM IV, 128-bit authentication tag, and a 256-bit AES key derived via 600,000-iteration PBKDF2-HMAC-SHA256.
3. **Replace vs. Merge Backup Import (`applyBackupImport`)**:
   - **`replace` mode**: Replaces `days` (after running `DrspAndMrsEngine.sanitizeEntry`), `deleted`, and profile fields.
   - **`merge` mode**: Calls `CycleEngine.mergeDays` with `preferLocalOnConflict = true` so an older backup never overwrites current local entries or resurrects tombstoned days, and **never** overwrites profile-level fields (`profile`, `trackingGoal`, `cycleStage`, `perimenopauseFlag`, `drspEnabled`).

---

## 3. Complete `wipeAll()` Across All Substrates

When the user triggers "Delete All Data" in `MainActivity.kt`, the app executes:
1. `NativeVaultPersistence.wipe(context)` — purges `VaultRepository` (`primaryStore`, `mirrorStore`, and `seenBreadcrumb`) and commits empty `dashtan_vault_primary` and `dashtan_vault_mirror` `SharedPreferences`, deletes the vault files and anything moved to `vault/unreadable/`, and **deletes the Keystore key** (§4).
2. `NativeNotificationDispatcher.cancelAllOnDecoyOrWipe(context)` — cancels all active notifications from the Android status bar and clears fired-notification state.
3. `NativeWidgetStore.wipe(context)` — synchronously `.commit()`s an empty `SharedPreferences` file, resets in-memory widget state, and broadcasts an immediate `ACTION_APPWIDGET_UPDATE` to both home-screen widgets.
4. `CoercionSafeStore.wipeAll(vaultState)` — resets all health data while retaining `DisplayPreferences` (`theme`, `calSystem`, `locale`).

---

## 4. Encryption at Rest (`VaultCipher`, `KeystoreVaultCipher`)

A capability the PWA does not have: a browser has no hardware-backed key store, so IndexedDB is plain on disk.

1. **What is sealed.** `filesDir/vault/primary.json` and `mirror.json` (`VaultFileStore`), every archive attachment (`DirectoryAttachmentFiles`), and the push de-dupe (`firedSealed`). Layout: `DVE1` · 12-byte IV · AES-256-GCM ciphertext and tag, with `DVE1` as the AAD.
2. **The key** is generated inside the Android Keystore (alias `dashtan_vault_v1`) and never leaves it. **No user authentication on the key, on purpose**: the notification receiver must read the vault with the phone locked.
3. **What it protects against, and what not.** It protects a copy of the files taken OFF the phone (a forensic image, a rooted file browser, a backup tool). It does not protect against code running as this app on the phone, and it does not replace the PIN, which still guards only the screen. With a PIN set, the PIN now guards the data too: see §7.
4. 🔴 **A Keystore alias that exists but will not read throws; it is never replaced.** A new key under the same alias would make every existing file unreadable for good. A key is created only when the alias is absent.
5. 🔴 **Never let a first-run save overwrite unreadable copies.** When copies exist but none opens (a lost key, damage), `VaultFileStore.load()` moves them to `vault/unreadable/<stamp>/` before returning null, and restores the newest readable set on a later launch when there is no live copy (a Keystore error that cleared).
6. **Migration.** A plain-JSON vault or attachment from an older build is still read, and sealed on that first read (`sealLegacyPlaintext`, the attachment's `read`).
7. **Crypto-shredding.** `wipe` deletes the key, so whatever of the old files survives on flash is unreadable; the next save makes a new key.
8. 🔴 **`NativeVaultCipher.testOverride` is for Robolectric only** (it has no Android Keystore). `VaultFileStoreTest` fails if app source assigns it.
9. Not sealed: the widget's snapshot (it is what the widget shows on the home screen) and notification channel settings. Tests: `VaultFileStoreTest`, `NativeVaultPersistenceTest`. **Not run on a device**: the Keystore cipher has no JVM test.

## 4a. Recent Apps (`MainActivity`)

Android 13+ shows no picture of her screen in recent apps (`setRecentsScreenshotEnabled(false)`). Older phones get `FLAG_SECURE` only while the app is in the background (set in `onPause` before `super`, cleared in `onResume`), so her own screenshots still work while she uses it. Guard: `RecentsShieldTest` (API 32 and 34). Not checked on a pre-13 device: some launchers take the picture at a different moment.

## 5. Re-lock Clock (`RelockPolicy`)

The 60-second re-lock compares `SystemClock.elapsedRealtime()` stamps (monotonic, cannot be set), never `System.currentTimeMillis()`. With the wall clock, setting the phone's time back kept the gap under a minute, so the app never re-locked. A clock reading earlier than the hide stamp fails closed and locks. The "days since she last opened" stamp keeps the wall clock: it is a calendar fact. Guard: `RelockPolicyTest` (including a source check of `MainActivity`).

## 6. Disguised Launcher Icon (`LauncherIcon`)

Settings › «آیکون برنامه» switches the launcher entry between two `<activity-alias>`es of `MainActivity`: «دشتان» with the brand icon, or «یادداشت» with a plain grey note page. Exactly one is enabled; the new one is enabled before the old is disabled. The recent-apps title follows it.

- **The PackageManager's component state is the setting.** There is no vault field, so it is not in backups.
- **Absent under decoy**: the row itself would tell whoever holds the phone that she hid the app.
- **Survives a wipe**, like the theme and the language: a home screen that changes in front of whoever prompted the wipe would announce it.
- **What it does not hide**, and the setting says so: Android's own app settings and the notification header show the application label, and widgets carry the app's name. The launcher may drop the home-screen shortcut when the alias switches.
- Copy: `settings.launcherIcon.*` in all seven bundles and the `launcher_disguised_label` resource. Behaviour varies by launcher. Guard: `LauncherIconTest`.

## 7. The PIN as the Key to Her Data (`PinVault`, `PinKeyring`, `DecoyCopy`, `NotificationPlan`)

Design decisions: notifications from a precomputed plan; decoy edits merged at the next real unlock; PIN rules unchanged (4–12 digits), with a hint recommending 6 or more.

1. **Layers.** A random AES-256 **data key** seals the vault and attachments (`DataKeyCipher`, `DVP1`) inside the device-key layer (`LayeredCipher`). The data key exists on disk only wrapped by a key derived from the PIN (PBKDF2-SHA256, 600k rounds, its own salt; `DVK1`), in the **lock header** `vault/lock.json`, which the device key seals.
2. **States** (`PinVault.Mode`): NO_PIN_LAYER (no header: §4 as before), REAL (data key open), DECOY (the decoy copy), LOCKED (the header's **shell** only: screen settings, notification settings and hours, the lock's hashes, the widget choice, the last open; nothing about her cycle).
3. 🔴 **A save while LOCKED writes only the shell.** Every screen effect that runs before she unlocks (the open stamp, the suggested-doctors seeding) goes to the header and can never overwrite her data.
4. 🔴 **Locking closes the data key at once** (`NativeVaultPersistence.lock`); the plan is written afterwards in the background. Closing after the plan (seconds) would let a fast unlock be closed again behind her back, turning her edits into shell-only saves.
5. 🔴 **Order of every change is crash-safe.** Enable: header first, then the vault under the layer (a vault without the layer still opens: `LayeredCipher` passes it through). Disable: the vault without the layer first, then the header. Tests simulate both crash points.
6. **Migration.** A PIN set before this change has no header; the first real unlock (the one moment the PIN is at hand) puts the layer on, attachments included.
7. **Decoy** opens `vault/decoy.json` (device key): `base` = the decoy view of the real vault at its last real save, `current` = the same after edits under decoy. The real unlock merges the difference through `preserveDecoyHiddenNested` (days and tombstones, screen and notification settings, the widget choice; nothing else) and starts the copy again. The decoy PIN derives nothing; the copy holds nothing the decoy view does not show.
8. **Notifications** (see `NOTIFICATIONS_WIDGETS_AND_ANDROID_OS.md` §1): while the real data is closed the background check sends from `vault/plan.json`, never reading the vault.
9. **Limits, stated plainly.** A forgotten PIN loses the data (it effectively did before: there is no reset; backups are the way back). A 4-digit PIN can be tried exhaustively by someone running code as the app on her phone, each try costing the 600k rounds; the files alone, copied off the phone, also need the device key. While the app is in the background but not yet re-locked, the data key is still in memory.
10. `VaultFileStore` treats a body that still carries the PIN layer as LOCKED (`VaultLockedException`), never as unreadable: a locked vault is never moved aside.
11. Tests: `PinVaultTest` (every state, both crash points, migration, decoy isolation and merge, attachments, header contents), `NotificationPlanTest`, `NativeVaultPersistenceTest`, and `ScreensCaptureTest.settingsLockFlowFa` (PIN set in Settings → locked holds no days → the real PIN brings every day back). **Not run on a device** (until item 12's reproduction, on the audit emulator).
12. 🔴 **The lock screen opens the vault on the main thread, and only while it is still on screen** (2026-12-26, reproduced on AVD `dashtan36-audit`). The whole of `openReal` used to run on a background thread. A rotation during the PIN check rebuilds the activity: the new screen holds only the shell, the old check carries on and opens the data key, and the new screen's next save (the open stamp when she comes back to the app) writes the shell, with no days and no profile, as her vault. With an artificial 3 s delay standing in for a slow phone's PBKDF2, the steps PIN → rotate → leave → return → unlock ended at onboarding, her day and profile gone; the log showed `save mode=REAL days=0`. Now `PinVault.unwrapReal` (the slow half) changes nothing and `installReal` puts the key in place; `NativeVaultPersistence.prepareReal` returns the step that opens, and `PinUnlockScreen` runs it after `withContext` returns, which throws instead when the screen has left the composition. The decoy open is deferred the same way. A rotation now costs her the unlock (she types the PIN again), never the data: the same steps left every save `LOCKED`. Tests: `PinVaultTest` (a shell saved between unwrap and install cannot reach her data; a key unwrapped before the PIN changed is refused) and `PinUnlockRotationTest` (the screen leaves during the check → nothing opens). Both negative-controlled. iOS has no counterpart: SwiftUI keeps the screen's state across a rotation.
