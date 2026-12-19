# Security, Coercion Threat Model, & Storage Durability (`ios-native/`)

Dashtan is designed for users who may be compelled to unlock their phone or surrender it under coercive pressure. Every storage, UI, biometric, widget, and notification subsystem in `ios-native/` strictly adheres to this threat model.

---

## 1. Dual-PIN Architecture & Full Decoy Mode (`CoercionSafeStore.swift`)

1. **PBKDF2-HMAC-SHA256 at 600,000 Iterations**:
   - Both the Primary PIN (`pinHash`, `pinSalt`) and Decoy PIN (`decoyHash`, `decoySalt`) are derived using `CommonCrypto`'s `CCKeyDerivationPBKDF` (`kCCPBKDF2`, `kCCPRFHmacAlgSHA256`, 600,000 iterations, 32-byte key length).
   - Candidate PIN verification executes constant-time byte comparisons (`timingsafe_bcmp`) to prevent timing side-channel attacks and returns a typed `PinVerifyOutcome` (`realUnlock`, `decoyUnlock`, `invalidPin`, `noPinConfigured`).
2. **Plausible Deniability (`displayVaultState` & `applyDecoyStrip`)**:
   - Entering the Decoy PIN activates Decoy mode (`isDecoyMode = true`).
   - Rather than displaying an empty app (which immediately alerts an abuser to a hidden vault), Decoy mode **preserves menstrual flow dates, BBT, LH, and cervical mucus**, while masking sensitive state via `CoercionSafeStore.displayVaultState(rawState:isDecoy:forExport:)`:
     - Strips per-day `sex`, `notes`, `drsp`, `pain.note`, and `DECOY_STRIPPED_SYMPTOM_IDS` (`dyspareunia`, `libido_high`, `libido_low`, `vaginal_burning`, `vaginal_itching`, `vaginal_dryness`, `pelvic_pain`).
     - Masks `trackingGoal` to `"track"` (never `"prevent"` or `"conceive"`), `perimenopauseFlag` to `false`, `contraceptionState` to `nil`, `contraceptionEvents` to `nil`, `pregnancyHistory` to `[]`, `postpartum.history` to `[]`, `breastChecks` to `[]`, `screeningResults` to `[]`, and export `attachments` to `[:]`.
     - Suppresses `pregnancyDangerSign`, `pregnancySignalWithIud`, `injectableLate`, and `recentPregnancyEnd` from the notification center (`NotificationsAndWidgets.notifItemsForToday`).
3. **Profile Setup Invariant (`needsProfileSetup`)**:
   - In Decoy mode, `displayProfile` returns `DECOY_PROFILE` with `completedAt = nil`.
   - `needsProfileSetup(profile)` checks `profile == nil`, **never** `profile?.completedAt == nil`, ensuring that unlocking in Decoy mode never triggers the first-run onboarding screen.
4. **Editing Under Decoy (`preserveDecoyHiddenNested`)**:
   - Editing a day in Decoy mode merges the visible edits back into the primary record without losing hidden fields (`sex`, `notes`, `drsp`, `pain.note`, stripped symptoms).
   - **Deliberate Exception**: If `editedFromDisplay.pain == nil` (the user explicitly cleared pain for that day), `pain` is cleared entirely—"clear means clear".

---

## 2. iOS Hardware Security, Biometric Coercion Guard, & Privacy Shield (`NativeiOSCapabilities.swift`)

1. **Coercion-Safe Biometric Policy (`NativeBiometricPolicy`)**:
   - On iOS, Face ID and Touch ID (`LocalAuthentication`) cannot distinguish between a voluntary unlock and a coerced unlock where an abuser holds the phone up to the user's face.
   - Therefore, `NativeBiometricPolicy.evaluateEligibility(state:userOptedInToBiometrics:)` **strictly forbids biometric unlock (`forbiddenDecoyPinConfigured`) whenever a Decoy PIN is configured** (`state.decoyHash != nil`). Biometrics can only be used when the user has a single Real PIN and explicitly opts in.
2. **Secure Enclave Key Wrapping (`NativeSecureEnclaveCrypto`)**:
   - Supports P-256 elliptic-curve Diffie-Hellman key agreement (`CryptoKit.SecureEnclave` on device, `CryptoKit.P256` in simulator/tests) with `HKDF<SHA256>` key derivation and `AES.GCM` authenticated encryption.
3. **Kernel-Enforced `NSFileProtectionComplete` & Backup Exclusion (`NativeVaultPersistence.writeHardwareProtectedFile`)**:
   - Writes atomic vault snapshots with `.completeFileProtection` (`NSFileProtectionComplete`) so the iOS kernel evicts file decryption keys from memory the instant the screen locks.
   - Marks vault files and directories with `NSURLIsExcludedFromBackupKey = true` so iCloud and Finder/iTunes backups never exfiltrate raw vault files off the device.
4. **App-Switcher Snapshot Curtain & Auto-Lock (`NativeAppPrivacyShield` & `DashtanApp.swift`)**:
   - Applies SwiftUI's `.privacySensitive()` modifier and overlays an opaque discreet curtain whenever `ScenePhase != .active` so the iOS App Switcher never captures a screenshot of the user's cycle calendar or clinical notes.
   - Automatically re-locks the vault when transitioning to `.background` if a PIN is configured.

---

## 3. Four-Substrate `wipeAll()`

When a user initiates "Delete All Data" or an emergency purge is triggered (`NativeVaultPersistence.performFourSubstrateWipe`):
1. **Primary & Mirror Persistence**: Purges `dashtan_vault_primary`, `dashtan_vault_mirror`, and Keychain secrets while preserving non-sensitive display preferences (`theme`, `calSystem`, `locale`) so the UI language or theme does not visibly switch during coercion.
2. **Local Notifications**: Calls `UNUserNotificationCenter.current().removeAllPendingNotificationRequests()` and `removeAllDeliveredNotifications()`.
3. **WidgetKit**: Clears `NativeWidgetStore` (`com.dashtan.nativeapp.widget`) and calls `WidgetCenter.shared.reloadAllTimelines()` to overwrite any cached widget views with clean states.
4. **HealthKit In-Memory Cache**: Purges any buffered HealthKit BBT samples in memory (`NativeHealthKitBbtAdapter.purgeCache()`).

---

## 4. The PIN as the Key to Her Data (`PinVault`, `PinKeyring`, `DecoyCopy`, `NotificationPlan`)

Port of Android's §7 (`../../android-native/docs/SECURITY_COERCION_AND_STORAGE.md`), gap 17 in `../../docs/PLATFORM_PARITY.md`.

1. **Layers.** A random AES-256 **data key** seals the vault and the attachments (`DVP1`, `DataKeyCipher`). It exists on disk only wrapped by a key derived from the PIN (PBKDF2-SHA256, 600k rounds, its own salt; `DVK1`), in the **lock header** `vault/lock.json`. Android puts a Keystore device key outside this layer; iOS's device layer is file protection (`NSFileProtectionComplete`; the plan alone uses `…UntilFirstUserAuthentication` so the background check can read it on a locked phone). Byte layout is Android's: magic · nonce · ciphertext · tag, magic as AAD.
2. **States** (`PinVault.Mode`): `noPinLayer` (no header: plain JSON as before), `real` (data key open), `decoy` (the decoy copy), `locked` (the header's **shell** only: screen and notification settings, the lock's hashes, the widget choice, the last open).
3. 🔴 **A save while locked writes only the shell.** Every screen effect that runs before she unlocks goes to the header and can never overwrite her data.
4. 🔴 **Locking closes the data key at once** (`AppNavigationState.isLocked`'s `didSet` → `NativeVaultPersistence.lock`); the plan is written afterwards on a utility queue from the state she left.
5. 🔴 **Order of every change is crash-safe.** Enable: header first, then the vault under the layer (a plain vault still opens). Disable: the plain vault first, then the header. `PinVaultTests` simulates both crash points. A sealed vault whose header is gone is never overwritten by a first-run save (`sealedVaultWithoutHeader`).
6. **Migration.** A PIN set before this port has no header; the first real unlock puts the layer on, attachments included.
7. **Decoy** opens `vault/decoy.json`: `base` = the decoy view at the last real save, `current` = the same after edits under decoy. The real unlock merges the difference through `preserveDecoyHiddenNested` (days and tombstones, screen and notification settings, the widget choice). The decoy PIN derives nothing.
8. **Notifications.** While her data is closed, `runStoredVaultCheck` sends from `vault/plan.json` (`runFromPlan`), never reading the vault. The plan's cadence returns to the vault at the next real unlock. Building it moves "today" on its own thread only (`DateCore.withToday`).
9. **Limits.** A forgotten PIN loses the data (backups are the way back). A 4-digit PIN can be tried exhaustively by code running as the app, each try costing the 600k rounds; the Settings hint recommends 6 or more digits. While the app is in the background but not yet re-locked, the data key is in memory.
10. Tests: `PinVaultTests` (Android's `PinVaultTest` vector for vector, plus the orphaned-vault guard), `NotificationPlanTests`. The Keychain, file-protection and background-refresh parts need a real device to confirm.

## 5. Disguised App Icon (`LauncherIconModel`)

Settings › «آیکون برنامه» switches between the brand icon and a plain grey note page (Android's picture), through `UIApplication.setAlternateIconName`. iOS's own icon state is the setting: no vault field, not in backups, survives a wipe. **Absent under decoy.** What iOS does not let it hide, and the row says so (`settings.launcherIcon.descIos`): the name «دشتان» stays under the icon (iOS cannot rename an app at run time), iOS shows a one-time alert naming the app when the icon changes, and Settings and notifications show the name. Icons are generated by `design/brand/tools/make_assets.py` (`build_ios`). Guard: `LauncherIconModelTests`.
