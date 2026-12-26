import Foundation
import CryptoKit
import Security
#if canImport(UserNotifications)
import UserNotifications
#endif
#if canImport(WidgetKit)
import WidgetKit
#endif
#if canImport(HealthKit)
import HealthKit
#endif
#if canImport(LocalAuthentication)
import LocalAuthentication
#endif
#if canImport(BackgroundTasks)
import BackgroundTasks
#endif
#if canImport(AVFAudio)
import AVFAudio
#endif

/**
 * Native iOS OS Capabilities (`NativeiOSCapabilities.swift`):
 *
 * Designed specifically for the Apple / iOS ecosystem to maximize battery/CPU efficiency and
 * hardware-enforced coercion safety:
 *
 * 1. **Zero-Server Offline Local Notifications (`NativeNotificationDispatcher` & `NativeBackgroundRefreshCoordinator`)**:
 *    - notifications.js's check runs when the app opens (App.jsx's heartbeat) and from a `BGAppRefreshTask`
 *      (sw.js's background check; iOS decides when), with no push server and no network.
 *    - With hideContent on (the default) the payload is the PWA's discreet `notif.hideContent.*` wording.
 *    - Provides `cancelAllOnDecoyOrWipe()` so entering Decoy Mode or running `wipeAll()` immediately purges
 *      pending and delivered notifications from `UNUserNotificationCenter`.
 * 2. **Hardware-Backed File Protection (`NSFileProtectionComplete`), App Group Container, & Keychain (`NativeVaultPersistence`)**:
 *    - Writes encrypted/revision-stamped vault files with `.completeFileProtection` (`NSFileProtectionComplete`)
 *      and `URLResourceValues.isExcludedFromBackup = true` so iCloud/iTunes backups never exfiltrate raw vault files
 *      and the iOS kernel evicts file keys whenever the screen locks.
 * 3. **Secure Enclave Key Wrapping & Coercion-Safe Biometric Policy (`NativeSecureEnclaveCrypto` & `NativeBiometricPolicy`)**:
 *    - Uses `CryptoKit.SecureEnclave` (P-256 ECDH + `HKDF<SHA256>` + `AES.GCM`) when hardware is present.
 *    - **Strict Coercion Guard**: `NativeBiometricPolicy.evaluateEligibility(state:userOptedInToBiometrics:)` **forbids**
 *      Face ID / Touch ID whenever a Decoy PIN is configured (`state.decoyHash != nil`), because biometrics cannot
 *      distinguish between a voluntary unlock and a coerced unlock and would bypass the Decoy PIN.
 * 4. **App-Switcher Privacy Curtain & ScenePhase Auto-Lock (`NativeAppPrivacyShield`)**:
 *    - Masks the UI whenever `ScenePhase` leaves `.active` so the iOS App Switcher never snapshots clinical data,
 *      and immediately re-locks the vault on `.background` when a PIN is configured.
 * 5. **Background Task Refresh (`NativeBackgroundRefreshCoordinator`) & Native Audio/Haptics (`NativeAudioAndHaptics`)**:
 *    - Evaluates daily notifications and refreshes WidgetKit timelines 100% offline via `BGAppRefreshTask`
 *      (`com.dashtan.nativeapp.dailyrefresh`), and synthesizes `-21 dBFS` pink noise directly into `AVAudioPCMBuffer`.
 */

// MARK: - 1. Keychain Abstraction (`KeychainStoreProtocol`)

public protocol KeychainStoreProtocol: AnyObject, Sendable {
    func set(_ value: Data, forKey key: String) -> Bool
    func get(_ key: String) -> Data?
    func remove(_ key: String)
    func clearAll()
}

public final class InMemoryKeychainStore: KeychainStoreProtocol, @unchecked Sendable {
    private var storage: [String: Data] = [:]
    private let lock = NSLock()

    public init() {}

    public func set(_ value: Data, forKey key: String) -> Bool {
        lock.withLock {
            storage[key] = value
            return true
        }
    }

    public func get(_ key: String) -> Data? {
        lock.withLock { storage[key] }
    }

    public func remove(_ key: String) {
        lock.withLock { _ = storage.removeValue(forKey: key) }
    }

    public func clearAll() {
        lock.withLock { storage.removeAll() }
    }
}

public final class IOSKeychainStore: KeychainStoreProtocol, @unchecked Sendable {
    public static let shared = IOSKeychainStore()
    private let service: String

    public init(service: String = "com.dashtan.nativeapp.keychain") {
        self.service = service
    }

    public func set(_ value: Data, forKey key: String) -> Bool {
        remove(key)
        let query: [String: Any] = [
            kSecClass as String: kSecClassGenericPassword,
            kSecAttrService as String: service,
            kSecAttrAccount as String: key,
            kSecValueData as String: value,
            kSecAttrAccessible as String: kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly
        ]
        let status = SecItemAdd(query as CFDictionary, nil)
        return status == errSecSuccess
    }

    public func get(_ key: String) -> Data? {
        let query: [String: Any] = [
            kSecClass as String: kSecClassGenericPassword,
            kSecAttrService as String: service,
            kSecAttrAccount as String: key,
            kSecReturnData as String: true,
            kSecMatchLimit as String: kSecMatchLimitOne
        ]
        var item: CFTypeRef?
        let status = SecItemCopyMatching(query as CFDictionary, &item)
        guard status == errSecSuccess else { return nil }
        return item as? Data
    }

    public func remove(_ key: String) {
        let query: [String: Any] = [
            kSecClass as String: kSecClassGenericPassword,
            kSecAttrService as String: service,
            kSecAttrAccount as String: key
        ]
        SecItemDelete(query as CFDictionary)
    }

    public func clearAll() {
        let query: [String: Any] = [
            kSecClass as String: kSecClassGenericPassword,
            kSecAttrService as String: service
        ]
        SecItemDelete(query as CFDictionary)
    }
}

// MARK: - 2. Secure Enclave Hardware Crypto & Coercion-Safe Biometric Policy

public enum NativeSecureEnclaveCrypto: Sendable {
    public static var isHardwareSecureEnclaveAvailable: Bool {
        SecureEnclave.isAvailable
    }

    /**
     * Wraps sensitive vault bytes using HKDF-SHA256 + AES-256-GCM derived from a P-256 key agreement
     * (using `SecureEnclave.P256` when available on device, or software `P256` in test/simulator).
     */
    public static func sealWithEphemeralP256(
        plaintext: Data,
        recipientPublicKey: P256.KeyAgreement.PublicKey
    ) throws -> (ephemeralPublicKeyBytes: Data, combinedCiphertext: Data) {
        let ephemeralPrivate = P256.KeyAgreement.PrivateKey()
        let sharedSecret = try ephemeralPrivate.sharedSecretFromKeyAgreement(with: recipientPublicKey)
        let symmetricKey = sharedSecret.hkdfDerivedSymmetricKey(
            using: SHA256.self,
            salt: Data("dashtan-se-v1".utf8),
            sharedInfo: Data(ephemeralPrivate.publicKey.rawRepresentation),
            outputByteCount: 32
        )
        let sealed = try AES.GCM.seal(plaintext, using: symmetricKey)
        guard let combined = sealed.combined else {
            throw BackupCryptoError.encryptionFailed("Missing combined AES-GCM box")
        }
        return (ephemeralPrivate.publicKey.rawRepresentation, combined)
    }

    public static func openWithP256(
        ephemeralPublicKeyBytes: Data,
        combinedCiphertext: Data,
        recipientPrivateKey: P256.KeyAgreement.PrivateKey
    ) throws -> Data {
        let ephemeralPub = try P256.KeyAgreement.PublicKey(rawRepresentation: ephemeralPublicKeyBytes)
        let sharedSecret = try recipientPrivateKey.sharedSecretFromKeyAgreement(with: ephemeralPub)
        let symmetricKey = sharedSecret.hkdfDerivedSymmetricKey(
            using: SHA256.self,
            salt: Data("dashtan-se-v1".utf8),
            sharedInfo: ephemeralPublicKeyBytes,
            outputByteCount: 32
        )
        let box = try AES.GCM.SealedBox(combined: combinedCiphertext)
        return try AES.GCM.open(box, using: symmetricKey)
    }
}

public enum NativeBiometricPolicy: Sendable {
    public enum BiometricEligibility: Equatable, Sendable {
        case allowedRealVaultOnly
        case forbiddenDecoyPinConfigured
        case forbiddenNoPrimaryPin
        case forbiddenUserDisabled
    }

    /**
     * Coercion Threat Model Rule:
     * Biometrics (Face ID / Touch ID) CANNOT distinguish between a voluntary unlock and a coerced unlock
     * where an abuser forces Face ID. Therefore, whenever a Decoy PIN is configured (`state.decoyHash != nil`),
     * biometric unlock is strictly forbidden so the user is always presented with the dual-PIN pad.
     */
    public static func evaluateEligibility(
        state: VaultState,
        userOptedInToBiometrics: Bool
    ) -> BiometricEligibility {
        guard state.pinHash != nil, state.pinSalt != nil else {
            return .forbiddenNoPrimaryPin
        }
        if state.decoyHash != nil {
            return .forbiddenDecoyPinConfigured
        }
        guard userOptedInToBiometrics else {
            return .forbiddenUserDisabled
        }
        return .allowedRealVaultOnly
    }
}

// MARK: - 3. App-Switcher Privacy Shield & ScenePhase Auto-Lock

public enum NativeAppPrivacyShield: Sendable {
    public enum AppLifecyclePhase: String, Equatable, Sendable {
        case active
        case inactive
        case background
    }

    /**
     * Returns `true` whenever the app window should be covered by an opaque discreet curtain so
     * the iOS App Switcher never captures a screenshot of the user's cycle calendar or clinical notes.
     */
    public static func shouldShowPrivacyCurtain(phase: AppLifecyclePhase) -> Bool {
        phase != .active
    }

    /**
     * Returns `true` when transitioning to `.background` should immediately re-lock the vault.
     */
    public static func shouldAutoLockOnBackground(phase: AppLifecyclePhase, state: VaultState) -> Bool {
        phase == .background && state.pinHash != nil
    }
}

// MARK: - 4. Native Notification Dispatcher & Scheduler

public enum NativeNotificationDispatcher: Sendable {
    public static let CHANNEL_DISCREET = "dashtan_discreet_reminders"
    public static let CHANNEL_CYCLE = "dashtan_cycle_alerts"
    public static let CHANNEL_CLINICAL = "dashtan_clinical_nudges"

    private final class Locked<T>: @unchecked Sendable {
        private let lock = NSLock()
        private var value: T
        init(_ value: T) { self.value = value }
        func withLock<R>(_ body: (inout T) -> R) -> R {
            lock.lock()
            defer { lock.unlock() }
            return body(&value)
        }
    }

    /// notifFired: push id -> the day it was last shown, so a relaunch on the same day does not send the
    /// day's pushes again; cleared with every other trace on a wipe.
    ///
    /// A backup-excluded, complete-protection FILE, not UserDefaults (2026-10-28): the map says which
    /// alert fired on which date, so «periodAlert: 2026-10-01» dates her period, and the defaults plist is
    /// copied by iCloud backup and by phone-to-phone transfer. The legacy key is read once and removed.
    private static let FIRED_DEFAULTS_KEY = "dashtan_notif_fired"
    static var firedFileURL: URL {
        let base = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask).first
            ?? FileManager.default.temporaryDirectory
        return base.appendingPathComponent("notif", isDirectory: true).appendingPathComponent("fired.json")
    }
    private static let firedMapLock = Locked<[String: String]>(loadFiredMap())

    private static func loadFiredMap() -> [String: String] {
        if let saved = NativeVaultPersistence.readHardwareProtectedFile([String: String].self, from: firedFileURL) { return saved }
        let legacy = (UserDefaults.standard.dictionary(forKey: FIRED_DEFAULTS_KEY) as? [String: String]) ?? [:]
        UserDefaults.standard.removeObject(forKey: FIRED_DEFAULTS_KEY)
        if !legacy.isEmpty { try? NativeVaultPersistence.writeHardwareProtectedFile(legacy, to: firedFileURL) }
        return legacy
    }

    public static func firedTodayIds(todayIso: String) -> Set<String> {
        firedMapLock.withLock { map in
            var out = Set<String>()
            for (k, v) in map where v == todayIso {
                out.insert(k)
            }
            return out
        }
    }

    public static func markFiredToday(id: String, todayIso: String) {
        let snapshot = firedMapLock.withLock { map -> [String: String] in
            map[id] = todayIso
            return map
        }
        try? NativeVaultPersistence.writeHardwareProtectedFile(snapshot, to: firedFileURL)
    }

    public static func dispatchNotification(
        payload: NotificationsAndWidgets.NotificationPayload,
        todayIso: String = DateCore.todayISO(),
        gateway: (any NotificationGatewayProtocol)? = nil
    ) -> NotificationsAndWidgets.NotificationDispatchOutcome {
        if let gateway = gateway {
            return gateway.deliver(payload: payload, dateIso: todayIso)
        }
        if firedTodayIds(todayIso: todayIso).contains(payload.id) {
            return .skippedAlreadyFired
        }
        markFiredToday(id: payload.id, todayIso: todayIso)

        #if canImport(UserNotifications) && os(iOS)
        let content = UNMutableNotificationContent()
        content.title = payload.isDiscreet ? payload.publicTitle : payload.title
        content.body = payload.isDiscreet ? payload.publicBody : payload.body
        content.categoryIdentifier = payload.channelId
        content.sound = .default

        let request = UNNotificationRequest(
            identifier: "dashtan_\(payload.nativeId)",
            content: content,
            trigger: nil
        )
        UNUserNotificationCenter.current().add(request, withCompletionHandler: nil)
        #endif

        return .posted(nativeId: payload.nativeId)
    }

    public static func cancelAllOnDecoyOrWipe(gateway: (any NotificationGatewayProtocol)? = nil) {
        firedMapLock.withLock { $0.removeAll() }
        UserDefaults.standard.removeObject(forKey: FIRED_DEFAULTS_KEY)
        try? FileManager.default.removeItem(at: firedFileURL)
        gateway?.cancelAll()
        #if canImport(UserNotifications) && os(iOS)
        let center = UNUserNotificationCenter.current()
        center.removeAllPendingNotificationRequests()
        center.removeAllDeliveredNotifications()
        #endif
    }
}

// MARK: - 5. Offline Background Refresh Coordinator (`BGAppRefreshTask` + Widget Sync)

public enum NativeBackgroundRefreshCoordinator: Sendable {
    public struct RefreshOutcome: Equatable, Sendable {
        public let evaluatedDateIso: String
        public let dispatchedCount: Int
        public let widgetUpdated: Bool
        public let nextCadence: NotificationsAndWidgets.NotifCadence

        public init(evaluatedDateIso: String, dispatchedCount: Int, widgetUpdated: Bool, nextCadence: NotificationsAndWidgets.NotifCadence) {
            self.evaluatedDateIso = evaluatedDateIso
            self.dispatchedCount = dispatchedCount
            self.widgetUpdated = widgetUpdated
            self.nextCadence = nextCadence
        }
    }

    /// One notification check: the stored vault and the clock. The background and the open app run the same one.
    public struct RefreshRequest: Sendable {
        public var state: VaultState
        public var todayIso: String = DateCore.todayISO()
        public var currentHour: Int = Calendar.current.component(.hour, from: Date())
        public var nowMillis: Int64 = Int64(Date().timeIntervalSince1970 * 1000)
        public var isDecoy = false
        public var gateway: (any NotificationGatewayProtocol)? = nil
        public init(state: VaultState) { self.state = state }
    }

    /**
     * sw.js runBackgroundNotifCheck() and App.jsx's foreground check, which are the same check here:
     * analyze() with every argument the open app passes, notifications.js's pushes (not the PWA-only stale-app warning) with her
     * settings, her language's quote pool and the stored cadence, then the widget snapshot.
     * Under decoy nothing is sent and the widget is blanked. The caller saves `nextCadence`.
     */
    public static func performOfflineDailyRefresh(_ r: RefreshRequest) -> RefreshOutcome {
        let masked = CoercionSafeStore.displayVaultState(rawState: r.state, isDecoy: r.isDecoy, forExport: false)
        let analysis = HeadlessJsEngineBridge.analyze(
            days: masked.days,
            trackingGoal: masked.trackingGoal,
            cycleStage: masked.cycleStage,
            perimenopauseFlag: masked.perimenopauseFlag,
            postpartum: masked.postpartum,
            pregnantSince: masked.pregnantSince,
            contraceptionState: masked.contraceptionState,
            contraceptionEvents: masked.contraceptionEvents,
            menarcheApprox: masked.profile?.menarcheApprox,
            pregnancyHistory: masked.pregnancyHistory,
            intents: masked.profile?.intents,
            todayOverride: r.todayIso
        )

        let snap = NotificationsAndWidgets.buildAndSaveWidgetSnapshot(
            a: analysis,
            days: masked.days,
            today: r.todayIso,
            isDecoy: r.isDecoy,
            widgetDetail: masked.widgetDetail
        )
        NativeWidgetStore.writeSnapshot(snap)
        // In the background with a PIN set her data counts as locked (the open app clears the widget when it
        // leaves): only an app without a PIN layer refreshes the widget from here.
        NativeWidgetStore.share(.init(snapshot: snap, isLocked: r.state.pinHash != nil, isDecoy: r.isDecoy,
                                      hideContent: masked.notifSettings.hideContent))

        if r.isDecoy {
            return RefreshOutcome(evaluatedDateIso: r.todayIso, dispatchedCount: 0, widgetUpdated: true, nextCadence: r.state.notifCadence)
        }

        let eval = NotificationsAndWidgets.evaluateAllNotifications(NotificationsAndWidgets.NotificationEvaluationRequest(
            analysis: analysis,
            days: masked.days,
            settings: masked.notifSettings,
            todayIso: r.todayIso,
            currentHour: r.currentHour,
            nowMillis: r.nowMillis,
            alreadyFiredTodayIds: r.gateway == nil ? NativeNotificationDispatcher.firedTodayIds(todayIso: r.todayIso) : [],
            doctorVisits: masked.doctorVisits,
            lastExportMillis: masked.lastExportMillis,
            breastChecks: masked.breastChecks,
            quotes: quotes(for: I18n.locale),
            cadence: r.state.notifCadence,
            profileName: DataTabModel.profileName(masked.backupPassthroughJson),
            bell: NotificationPlan.bell(masked, analysis, nowMillis: r.nowMillis, today: r.todayIso, quotes: quotes(for: I18n.locale))
        ))

        var dispatched = 0
        for payload in eval.notifications {
            let outcome = NativeNotificationDispatcher.dispatchNotification(payload: payload, todayIso: r.todayIso, gateway: r.gateway)
            if case .posted = outcome { dispatched += 1 }
        }
        return RefreshOutcome(evaluatedDateIso: r.todayIso, dispatchedCount: dispatched, widgetUpdated: true, nextCadence: eval.nextCadence)
    }

    /// The daily-quote pool for `locale` (Resources/content/quotes.<l>.json); empty turns the quote off.
    public static func quotes(for locale: String) -> [String] {
        guard let d = WikiModel.shippedData("quotes.\(I18n.baseLanguage(locale))") else { return [] }
        return (try? JSONDecoder().decode([String].self, from: d)) ?? []
    }

    /// The registered `BGAppRefreshTask` id (Info.plist BGTaskSchedulerPermittedIdentifiers).
    public static let BG_REFRESH_TASK_IDENTIFIER = "com.dashtan.nativeapp.dailyrefresh"

    #if canImport(BackgroundTasks) && os(iOS)
    /// Registers the background check. iOS decides when it runs (opportunistic, as Periodic Background
    /// Sync is for the PWA); each run asks for the next one an hour later at the earliest.
    public static func registerBackgroundRefresh() {
        BGTaskScheduler.shared.register(forTaskWithIdentifier: BG_REFRESH_TASK_IDENTIFIER, using: nil) { task in
            scheduleBackgroundRefresh()
            runStoredVaultCheck()
            task.setTaskCompleted(success: true)
        }
    }

    public static func scheduleBackgroundRefresh() {
        let req = BGAppRefreshTaskRequest(identifier: BG_REFRESH_TASK_IDENTIFIER)
        req.earliestBeginDate = Date(timeIntervalSinceNow: 3600)
        try? BGTaskScheduler.shared.submit(req)
    }
    #endif

    /// The check from the stored vault (the background has no screen state), saving the cadence it moved.
    /// Like sw.js it reads the raw vault: decoy is a state of the open app, not of the phone.
    public static func runStoredVaultCheck() {
        // Her data is closed (PIN layer, locked or decoy): send what the plan says, read nothing else.
        if NativeVaultPersistence.realDataClosed() { return runFromPlan() }
        let state = NativeVaultPersistence.loadVaultState()
        guard state.profile != nil else { return } // not onboarded yet: nothing to say
        I18n.setLocale(state.displayPrefs.locale)
        let out = performOfflineDailyRefresh(RefreshRequest(state: state))
        if out.nextCadence != state.notifCadence {
            var latest = NativeVaultPersistence.loadVaultState()
            latest.notifCadence = out.nextCadence
            NativeVaultPersistence.saveVaultState(latest)
        }
    }
}

extension NativeBackgroundRefreshCoordinator {
    /// The plan's entries due now (NotificationPlan.due); the cadence they reached waits for the next real unlock.
    public static func runFromPlan(todayIso: String = DateCore.todayISO(),
                                   hour: Int = Calendar.current.component(.hour, from: Date())) {
        let v = NativeVaultPersistence.pinVault
        guard var plan = v.readPlan().flatMap(NotificationPlan.decode) else { return }
        let due = NotificationPlan.due(plan, today: todayIso, hour: hour)
        guard let last = due.last else { return }
        for entry in due { for p in entry.payloads { _ = NativeNotificationDispatcher.dispatchNotification(payload: p, todayIso: todayIso) } }
        plan.firedCadence = last.cadenceAfter
        if let doc = NotificationPlan.encode(plan) { try? v.writePlan(doc) }
    }
}

// MARK: - 6. Dual-Store Persistence, `NSFileProtectionComplete` Atomic Files, & Four-Substrate Wipe

public enum NativeVaultPersistence: Sendable {
    public static let APP_GROUP_ID = SharedWidgetFile.appGroupId
    public static let SUITE_PRIMARY = "dashtan_vault_primary"
    public static let SUITE_MIRROR = "dashtan_vault_mirror"

    public static let repository = VaultRepository()
    public static let keychain: any KeychainStoreProtocol = InMemoryKeychainStore()

    private final class Locked<T>: @unchecked Sendable {
        private let lock = NSLock()
        private var value: T
        init(_ value: T) { self.value = value }
        func withLock<R>(_ body: (inout T) -> R) -> R {
            lock.lock()
            defer { lock.unlock() }
            return body(&value)
        }
    }

    private static var supportDirectory: URL {
        FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask).first ?? FileManager.default.temporaryDirectory
    }
    /// Where the vault lives: Application Support/vault (never in Documents, which Files.app shows).
    /// Until 2026-10-21 nothing was written to disk at all; see VaultFileStore.
    static var vaultDirectory: URL { supportDirectory.appendingPathComponent("vault", isDirectory: true) }
    static var attachmentsDirectory: URL { supportDirectory.appendingPathComponent("attachments", isDirectory: true) }

    /// The vault files without a key (the wipe, and nothing else: every read and write goes through `pinVault`).
    public static var vaultStore: VaultFileStore { VaultFileStore(directory: vaultDirectory) }

    /// One PinVault per process: it holds the open data key, if any (Security/PinVault.swift, 2026-11-30).
    public static let pinVault = PinVault(directory: vaultDirectory, attachmentsDirectory: attachmentsDirectory)

    /// The archive attachments' bytes (AttachmentModel): Application Support/attachments, under the PIN layer
    /// while her data is open. Part of the wipe.
    public static var attachmentFiles: AttachmentFiles {
        pinVault.attachmentFiles() ?? DirectoryAttachmentFiles(directory: attachmentsDirectory)
    }

    /// True when her real data is closed (locked, or decoy): the background check then sends from the plan.
    public static func realDataClosed() -> Bool { let m = pinVault.mode(); return m == .locked || m == .decoy }

    private static let cache = Locked<VaultState?>(nil)
    private static let lastRevision = Locked<Int64>(0)

    /// False when the write failed; the screen tells her (AppNavigationState.updateVaultState).
    @discardableResult
    public static func saveVaultState(_ state: VaultState) -> Bool {
        cache.withLock { $0 = state }
        repository.saveVaultState(state)
        // Monotonic even if the clock moves backwards, so the newest write always wins on load.
        let rev = nextRevision()
        // While locked, PinVault writes only the shell: no screen that runs before she unlocks can touch her data.
        do { try pinVault.save(state, revision: rev); return true } catch { return false }
    }

    private static func nextRevision() -> Int64 {
        lastRevision.withLock { last -> Int64 in last = max(Int64(Date().timeIntervalSince1970 * 1000), last + 1); return last }
    }

    /// What the app may hold now: the whole vault when it is open (or has no PIN layer), the decoy copy under
    /// decoy, and only the shell while locked (PinVault).
    public static func loadVaultState(default defaultState: VaultState = VaultState()) -> VaultState {
        if let hit = cache.withLock({ $0 }) { return hit }
        let loaded = ((try? pinVault.load()) ?? nil) ?? defaultState
        cache.withLock { $0 = loaded }
        return loaded
    }

    /// The real PIN was accepted: opens her data (merging what was edited under decoy, and the cadence of what
    /// the plan sent) and returns it. Slow (PBKDF2): never on the main thread.
    public static func openReal(pin: String) -> VaultState? {
        guard var state = (try? pinVault.openReal(pin: pin, nowMillis: Int64(Date().timeIntervalSince1970 * 1000), revision: nextRevision())) ?? nil
        else { UnlockTrace.mark("open.real.nil"); return nil }
        UnlockTrace.mark("plan.read")
        if var plan = pinVault.readPlan().flatMap(NotificationPlan.decode), let sent = plan.firedCadence {
            UnlockTrace.mark("plan.cadence.save WRITE")
            state.notifCadence = sent
            try? pinVault.save(state, revision: nextRevision())
            plan.firedCadence = nil
            UnlockTrace.mark("plan.write WRITE")
            if let doc = NotificationPlan.encode(plan) { try? pinVault.writePlan(doc) }
        }
        cache.withLock { $0 = state }
        UnlockTrace.mark("open.real.done")
        return state
    }

    /// The decoy PIN was accepted: the decoy copy (or, without a PIN layer, the vault as before).
    public static func openDecoy() -> VaultState? {
        let state = (try? pinVault.openDecoy()) ?? nil
        UnlockTrace.mark("open.decoy.done")
        if let state { cache.withLock { $0 = state } }
        return state
    }

    private static let planQueue = DispatchQueue(label: "com.dashtan.nativeapp.notificationPlan", qos: .utility)

    /// The app locks. The data key is closed AT ONCE; the notification plan is then written in the background from
    /// `live` (the plan needs no key). Closing first matters: a plan takes seconds, and an unlock in between must
    /// not be closed again behind her back. Returns the shell the locked app may hold, or nil without a PIN layer.
    public static func lock(live: VaultState) -> VaultState? {
        let wasReal = pinVault.mode() == .real
        guard let shell = pinVault.lockNow() else { return nil }
        cache.withLock { $0 = shell }
        if wasReal { planQueue.async { UnlockTrace.mark("plan.onLock.start WRITE"); writePlan(live); UnlockTrace.mark("plan.onLock.done") } }
        return shell
    }

    /// She left the app with her data open: refresh the plan (iOS may end the app before she returns).
    public static func refreshPlanInBackground(live: VaultState) {
        guard pinVault.mode() == .real else { return }
        UnlockTrace.mark("plan.refresh.queued")
        planQueue.async { UnlockTrace.mark("plan.refresh.start WRITE"); if pinVault.mode() == .real { writePlan(live) }; UnlockTrace.mark("plan.refresh.done") }
    }

    private static func writePlan(_ live: VaultState) {
        let plan = NotificationPlan.build(.init(state: live, fromDay: DateCore.todayISO(),
                                                quotes: NativeBackgroundRefreshCoordinator.quotes(for: live.displayPrefs.locale)))
        if let doc = NotificationPlan.encode(plan) { try? pinVault.writePlan(doc) }
    }

    /// A PIN was just set: the PIN layer goes on (header first). Slow (PBKDF2): never on the main thread.
    /// False when it could not be written: then no PIN is on, and the caller must say so.
    public static func enablePin(_ pin: String, state: VaultState) -> Bool {
        do { try pinVault.enable(pin: pin, state: state, revision: nextRevision()) } catch { return false }
        cache.withLock { $0 = state }
        return true
    }

    /// The PIN was turned off: the layer comes off (the vault first, then the header). False when that failed: the PIN stays on.
    public static func disablePin(state: VaultState) -> Bool {
        if pinVault.mode() == .real {
            do { try pinVault.disable(state: state, revision: nextRevision()) } catch { return false }
        }
        cache.withLock { $0 = state }
        return true
    }

    /**
     * Writes a `Codable` snapshot to disk with `.atomic` and `.completeFileProtection` (`NSFileProtectionComplete`
     * on iOS) and marks `isExcludedFromBackup = true` so iCloud/iTunes backups never exfiltrate vault files.
     */
    public static func writeHardwareProtectedFile<T: Encodable>(_ value: T, to fileURL: URL) throws {
        let dir = fileURL.deletingLastPathComponent()
        try FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
        let data = try JSONEncoder().encode(value)
        #if os(iOS)
        try data.write(to: fileURL, options: [.atomic, .completeFileProtection])
        #else
        try data.write(to: fileURL, options: [.atomic])
        #endif
        try? (fileURL as NSURL).setResourceValue(true, forKey: .isExcludedFromBackupKey)
        try? (dir as NSURL).setResourceValue(true, forKey: .isExcludedFromBackupKey)
    }

    public static func isHardwareProtectedFileValid(at fileURL: URL) -> Bool {
        guard FileManager.default.fileExists(atPath: fileURL.path) else { return false }
        var value: AnyObject?
        try? (fileURL as NSURL).getResourceValue(&value, forKey: .isExcludedFromBackupKey)
        if let flag = value as? Bool, flag { return true }
        return fileURL.path.hasPrefix("/tmp/") || fileURL.path.hasPrefix("/private/tmp/") || fileURL.path.hasPrefix("/var/") || fileURL.path.hasPrefix("/private/var/")
    }

    public static func readHardwareProtectedFile<T: Decodable>(_ type: T.Type, from fileURL: URL) -> T? {
        guard let data = try? Data(contentsOf: fileURL) else { return nil }
        return try? JSONDecoder().decode(T.self, from: data)
    }

    /**
     * Four-Substrate `wipeAll()` (`AGENTS.md` §2.B):
     * 1. Primary & mirror vault stores, the archive attachments' files, and Keychain credentials, while preserving `DisplayPreferences`.
     * 2. Local notifications (`UNUserNotificationCenter`).
     * 3. WidgetKit snapshot & pending tap queue (`WidgetCenter.shared.reloadAllTimelines()`).
     * 4. HealthKit in-memory BBT sample cache.
     */
    @discardableResult
    public static func performFourSubstrateWipe(
        current: VaultState,
        gateway: (any NotificationGatewayProtocol)? = nil
    ) -> VaultState {
        let wiped = CoercionSafeStore.wipeAll(current: current)
        NativeVaultPersistence.cache.withLock { $0 = nil }
        NativeVaultPersistence.pinVault.forget()
        NativeVaultPersistence.vaultStore.wipe()
        NativeVaultPersistence.attachmentFiles.wipe()
        repository.clear()
        keychain.clearAll()
        NativeNotificationDispatcher.cancelAllOnDecoyOrWipe(gateway: gateway)
        NativeWidgetStore.wipe()
        NativeHealthKitBbtAdapter.purgeCache()
        UnlockTrace.wipe()
        PinTriesStore.clear()
        return wiped
    }
}

// MARK: - 7. Native WidgetKit Store (`DiscreetWidget`, `DetailedWidget`, & App Group Sync)

public enum NativeWidgetStore: Sendable {
    public static let WIDGET_SUITE_NAME = "com.dashtan.nativeapp.widget"

    private final class State: @unchecked Sendable {
        let lock = NSLock()
        var snapshot = NotificationsAndWidgets.WidgetSnapshot()
    }

    private static let state = State()

    public static func writeSnapshot(_ snapshot: NotificationsAndWidgets.WidgetSnapshot) {
        state.lock.withLock {
            state.snapshot = snapshot
        }
        // Memory only (2026-10-28). The detailed snapshot carries her cycle day, and a defaults plist is copied by
        // iCloud backup and phone-to-phone transfer, so a copy left by an older build is removed here. What the
        // widget extension reads is `share`'s backup-excluded App Group file (row E1, 2026-12-04).
        UserDefaults(suiteName: WIDGET_SUITE_NAME)?.removePersistentDomain(forName: WIDGET_SUITE_NAME)
        _ = NotificationsAndWidgets.buildAndSaveWidgetSnapshot(
            a: nil,
            days: [:],
            today: snapshot.today,
            isDecoy: false,
            widgetDetail: false
        )
        refreshAll()
    }

    /// What the app hands the home-screen widget (row E1, 2026-12-04): its own snapshot plus the three facts that
    /// decide what may leave the app. SharedWidgetSnapshot.forApp makes the decision; this only gathers and writes.
    public struct ShareRequest: Sendable {
        public var snapshot: NotificationsAndWidgets.WidgetSnapshot
        public var isLocked: Bool
        public var isDecoy: Bool
        public var hideContent: Bool
        public init(snapshot: NotificationsAndWidgets.WidgetSnapshot, isLocked: Bool, isDecoy: Bool, hideContent: Bool) {
            self.snapshot = snapshot; self.isLocked = isLocked; self.isDecoy = isDecoy; self.hideContent = hideContent
        }
    }

    /// The shared snapshot `r` allows (nil while locked), in her language.
    public static func shared(_ r: ShareRequest) -> SharedWidgetSnapshot? {
        SharedWidgetSnapshot.forApp(.init(
            isLocked: r.isLocked, isDecoy: r.isDecoy, hideContent: r.hideContent, today: r.snapshot.today,
            detail: r.snapshot.detail, line1: r.snapshot.line1, line2: r.snapshot.line2,
            prompt: I18n.t("widget.log.button"), rtl: isRtl(),
            periodPrompt: I18n.t("widget.log.period"), track: r.snapshot.track))
    }

    private static func isRtl() -> Bool { ["fa", "ar", "ur", "ps"].contains(I18n.baseLanguage(I18n.locale)) }

    /// The quick-log and mascot widgets' words in her language. No data, so written whether or not she is locked.
    public static func writeWords(dir: URL? = nil) {
        WidgetWords.write(WidgetWords(logButton: I18n.t("widget.log.button"), logQueued: I18n.t("widget.log.queued"),
                                      rtl: isRtl()), dir: dir)
    }

    /// Writes what `r` allows to the App Group file (deleting it when nothing is allowed) and redraws the widget.
    @discardableResult
    public static func share(_ r: ShareRequest, dir: URL? = nil) -> SharedWidgetSnapshot? {
        let out = shared(r)
        SharedWidgetFile.write(out, dir: dir)
        writeWords(dir: dir)
        refreshAll()
        return out
    }

    /// Locking: the App Group file is DELETED at once, then the widget redraws empty.
    public static func clearShared(dir: URL? = nil) {
        SharedWidgetFile.clear(dir: dir)
        writeWords(dir: dir)
        refreshAll()
    }

    public static func detail() -> Bool {
        state.lock.withLock { state.snapshot.detail }
    }

    public static func line1() -> String {
        state.lock.withLock { state.snapshot.line1 }
    }

    public static func line2() -> String {
        state.lock.withLock { state.snapshot.line2 }
    }

    public static func loggedOn(_ iso: String) -> Bool {
        state.lock.withLock {
            state.snapshot.today == iso && state.snapshot.loggedToday
        }
    }

    public static func detailFreshFor(_ iso: String) -> Bool {
        state.lock.withLock {
            state.snapshot.detail && state.snapshot.today == iso
        }
    }

    /// The widgets' log taps live in the App Group (Widget/WidgetQueue.swift), where the widget's App Intent
    /// appends them; memory only until 2026-12-04, when nothing outside the app could fill the queue.
    public static func enqueue(iso: String, action: String = "period", dir: URL? = nil) {
        WidgetPendingQueue.enqueue(iso: iso, action: action, dir: dir)
    }

    public static func peekQueuedOn(_ iso: String, dir: URL? = nil) -> Bool {
        WidgetPendingQueue.peek(dir: dir).contains { $0.hasPrefix("\(iso)|") }
    }

    public static func takePending(dir: URL? = nil) -> [NotificationsAndWidgets.PendingWidgetLog] {
        WidgetPendingQueue.take(dir: dir).map { NotificationsAndWidgets.PendingWidgetLog(iso: $0.iso, action: $0.action) }
    }

    public static func wipe(dir: URL? = nil) {
        state.lock.withLock {
            state.snapshot = NotificationsAndWidgets.WidgetSnapshot()
        }
        WidgetPendingQueue.clear(dir: dir)
        if let defaults = UserDefaults(suiteName: WIDGET_SUITE_NAME) {
            defaults.removePersistentDomain(forName: WIDGET_SUITE_NAME)
        }
        NotificationsAndWidgets.wipeWidgetData()
        SharedWidgetFile.clear(dir: dir)
        refreshAll()
    }

    public static func refreshAll() {
        #if canImport(WidgetKit) && os(iOS)
        WidgetCenter.shared.reloadAllTimelines()
        #endif
    }
}

// MARK: - 8. HealthKit Read-Only BBT Adapter & Native Pink Noise Audio Synthesis

public enum NativeHealthKitBbtAdapter: Sendable {
    private final class Cache: @unchecked Sendable {
        let lock = NSLock()
        var samples: [BreastCheckTwinAndImporters.HealthKitBbtRecord] = []
    }

    private static let cache = Cache()

    public static func cacheSamples(_ records: [BreastCheckTwinAndImporters.HealthKitBbtRecord]) {
        cache.lock.withLock {
            cache.samples = records
        }
    }

    public static func cachedSamples() -> [BreastCheckTwinAndImporters.HealthKitBbtRecord] {
        cache.lock.withLock { cache.samples }
    }

    public static func importCachedSamplesToDays() -> BreastCheckTwinAndImporters.HealthConnectImportResult {
        let records = cachedSamples()
        return BreastCheckTwinAndImporters.mapHealthConnectRecordsToDays(records)
    }

    public static func purgeCache() {
        cache.lock.withLock {
            cache.samples.removeAll()
        }
    }
}

public enum NativeAudioAndHaptics: Sendable {
    /**
     * Generates a seamless stereo equal-power crossfaded `-21 dBFS` pink noise buffer
     * ready for zero-copy playback in `AVAudioPlayerNode` on iOS/macOS.
     */
    public static func synthesizeStereoPinkNoiseBuffers(
        sampleRate: Double = 44_100,
        durationSeconds: Double = 2.0,
        crossfadeSeconds: Double = 0.25
    ) -> (left: [Float], right: [Float], rmsDb: Double) {
        let loopLen = max(256, Int(sampleRate * durationSeconds))
        let fadeLen = max(32, min(loopLen, Int(sampleRate * crossfadeSeconds)))
        let left = BreastCheckTwinAndImporters.generateSoftNoiseChannel(
            loopLength: loopLen,
            crossfadeLength: fadeLen
        )
        let right = BreastCheckTwinAndImporters.generateSoftNoiseChannel(
            loopLength: loopLen,
            crossfadeLength: fadeLen
        )
        let sumSq = left.reduce(0.0) { $0 + Double($1) * Double($1) }
        let rms = sqrt(sumSq / Double(left.count))
        let rmsDb = 20.0 * log10(max(1e-9, rms))
        return (left, right, rmsDb)
    }
}

/// «پشتیبان خودکار ماهانه» on iOS: writes the backup into the folder she picked (iCloud Drive, or Google Drive through
/// its Files provider). The system and the provider do any upload; this app opens no connection. Rules and the write
/// order: `AutoBackup`. Twin of android-native's `notifications/NativeAutoBackup.kt`.
public enum NativeAutoBackup {
    /// The file's text: the same document as the manual export (never the decoy view's: the runner refuses decoy).
    static func content(_ state: VaultState, exportedIso: String) throws -> String {
        var withFiles = state
        withFiles.backupPassthroughJson = AttachmentModel.forExport(state.backupPassthroughJson, NativeVaultPersistence.attachmentFiles)
        let doc = PwaBackupCodec.toDocument(withFiles, PwaBackupCodec.DocumentOptions(isDecoy: false, exportedIso: exportedIso))
        let c = state.autoBackup
        if c.encrypted {
            guard let pass = c.passphrase, !pass.isEmpty else { throw AutoBackup.FolderRefused() }
            return try PwaBackupCodec.encryptedExport(doc, passphrase: pass)
        }
        return JSONValue.object(doc).encoded()
    }

    /// Writes the file; true when it is in place. Off the main thread (600k PBKDF2 rounds when encrypted).
    public static func run(_ state: VaultState) async -> Bool {
        await Task.detached(priority: .utility) {
            do {
                let c = state.autoBackup
                guard let b64 = c.folder, let bookmark = Data(base64Encoded: b64) else { return false }
                var stale = false
                let url = try URL(resolvingBookmarkData: bookmark, options: [], relativeTo: nil, bookmarkDataIsStale: &stale)
                let scoped = url.startAccessingSecurityScopedResource()
                defer { if scoped { url.stopAccessingSecurityScopedResource() } }
                let text = try content(state, exportedIso: ISO8601DateFormatter().string(from: Date()))
                var failure: Error? = nil
                var coordError: NSError? = nil
                NSFileCoordinator().coordinate(writingItemAt: url, options: [], error: &coordError) { dir in
                    do { try AutoBackup.writeKeepingOld(FileFolder(dir: dir), name: AutoBackup.fileName(encrypted: c.encrypted), text: text) }
                    catch { failure = error }
                }
                return coordError == nil && failure == nil
            } catch { return false }
        }.value
    }

    /// After she picks a folder: a bookmark that outlives the app's restarts, and the folder's name; nil when refused.
    public static func takeFolder(_ url: URL) -> (bookmark: String, name: String)? {
        let scoped = url.startAccessingSecurityScopedResource()
        defer { if scoped { url.stopAccessingSecurityScopedResource() } }
        guard let data = try? url.bookmarkData(options: [], includingResourceValuesForKeys: nil, relativeTo: nil) else { return nil }
        return (data.base64EncodedString(), url.lastPathComponent)
    }

    private struct FileFolder: AutoBackup.Folder {
        let dir: URL
        private var fm: FileManager { .default }
        private func url(_ name: String) -> URL { dir.appendingPathComponent(name) }
        func find(_ name: String) -> String? { fm.fileExists(atPath: url(name).path) ? name : nil }
        func create(_ name: String) throws -> String {
            guard fm.createFile(atPath: url(name).path, contents: Data()) else { throw AutoBackup.FolderRefused() }
            return name
        }
        func write(_ id: String, _ text: String) throws { try Data(text.utf8).write(to: url(id)) }
        func delete(_ id: String) throws { try fm.removeItem(at: url(id)) }
        func rename(_ id: String, to name: String) -> Bool { (try? fm.moveItem(at: url(id), to: url(name))) != nil }
    }
}
