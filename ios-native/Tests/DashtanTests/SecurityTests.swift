import Testing
import Foundation
@testable import Dashtan

extension DashtanTests {
@Suite("Dashtan Security & Storage Tests", .serialized)
struct SecurityTests {

    // MARK: - Coercion Threat Model Tests

    @Test("needsProfileSetup checks profile == nil, NEVER completedAt == nil")
    func needsProfileSetupTripwire() {
        #expect(CoercionSafeStore.needsProfileSetup(profile: nil) == true)

        let incompleteProfile = CoercionSafeStore.UserProfile(
            lifeStage: "reproductive",
            intents: ["track"],
            completedAt: nil
        )
        // Critical tripwire: incomplete profile is NOT nil, so needsProfileSetup is false!
        #expect(CoercionSafeStore.needsProfileSetup(profile: incompleteProfile) == false)

        // Decoy profile has completedAt == nil, but profile != nil, so needsProfileSetup must be FALSE
        #expect(CoercionSafeStore.needsProfileSetup(profile: CoercionSafeStore.DECOY_PROFILE) == false)
    }

    @Test("the fast log setup footer retires after her first fast log entry (FastLog.jsx setupNeeded)")
    func fastLogSetupFooterRetires() {
        #expect(CoercionSafeStore.fastLogSetupFooterShows(profile: nil, seenTours: []))
        #expect(CoercionSafeStore.fastLogSetupFooterShows(profile: nil, seenTours: ["calendar"]))
        #expect(!CoercionSafeStore.fastLogSetupFooterShows(profile: nil, seenTours: [CoercionSafeStore.FAST_LOG_SETUP_SEEN]))
        #expect(!CoercionSafeStore.fastLogSetupFooterShows(profile: CoercionSafeStore.DECOY_PROFILE, seenTours: []))
        #expect(CoercionSafeStore.FAST_LOG_SETUP_SEEN == "fastLogSetup")
    }

    @Test("displayProfile returns DECOY_PROFILE under decoy mode")
    func displayProfileDecoy() {
        let realProfile = CoercionSafeStore.UserProfile(
            lifeStage: "reproductive",
            intents: ["ttc"],
            trackingGoal: "ttc",
            completedAt: "2026-01-01T00:00:00Z"
        )

        let shownReal = CoercionSafeStore.displayProfile(rawProfile: realProfile, isDecoy: false)
        #expect(shownReal?.lifeStage == "reproductive")
        #expect(shownReal?.intents == ["ttc"])

        let shownDecoy = CoercionSafeStore.displayProfile(rawProfile: realProfile, isDecoy: true)
        #expect(shownDecoy == CoercionSafeStore.DECOY_PROFILE)
        #expect(shownDecoy?.lifeStage == "undisclosed")
        #expect(shownDecoy?.completedAt == nil)
    }

    @Test("applyDecoyStrip strips sensitive fields")
    func applyDecoyStrip() {
        let sensitiveDay = DayEntry(
            flow: "heavy",
            bbt: 36.6,
            symptoms: ["cramps", "dyspareunia", "headache", "libido_high"],
            pmsSymptoms: ["mood_swings", "vaginal_burning"],
            postSymptoms: ["pelvic_pain"],
            sympLevels: ["cramps": 2, "dyspareunia": 3],
            pain: PainEntry(severity: 2, location: "pelvic", note: "very sensitive secret note"),
            sex: SexEntry(happened: true, protection: "none"),
            drsp: [1: 5, 2: 4],
            notes: "private thoughts"
        )

        let stripped = CoercionSafeStore.applyDecoyStripToDay(sensitiveDay)

        // Non-sensitive fields preserved
        #expect(stripped.flow == "heavy")
        #expect(stripped.bbt == 36.6)
        #expect(stripped.pain?.severity == 2)
        #expect(stripped.pain?.location == "pelvic")

        // Sensitive fields stripped
        #expect(stripped.sex == nil)
        #expect(stripped.notes == nil)
        #expect(stripped.drsp.isEmpty)
        #expect(stripped.pain?.note == nil)
        #expect(stripped.symptoms == ["cramps", "headache"])
        #expect(stripped.pmsSymptoms == ["mood_swings"])
        #expect(stripped.postSymptoms.isEmpty)
        #expect(stripped.sympLevels == ["cramps": 2])
    }

    @Test("preserveDecoyHiddenNested preserves hidden fields unless explicitly cleared")
    func preserveDecoyHiddenNested() {
        let rawExisting = DayEntry(
            flow: "medium",
            symptoms: ["cramps", "dyspareunia"],
            sympLevels: ["cramps": 1, "dyspareunia": 3],
            pain: PainEntry(severity: 1, note: "secret note"),
            sex: SexEntry(happened: true),
            drsp: [1: 3],
            notes: "hidden diary"
        )

        // User in decoy mode modifies flow to heavy, pain severity to 2 (without note)
        let editedInDecoy = DayEntry(
            flow: "heavy",
            symptoms: ["cramps"],
            sympLevels: ["cramps": 2],
            pain: PainEntry(severity: 2)
        )

        let merged = CoercionSafeStore.preserveDecoyHiddenNested(
            rawExisting: rawExisting,
            editedFromDisplay: editedInDecoy,
            isDecoy: true
        )

        #expect(merged.flow == "heavy")
        #expect(merged.symptoms.contains("dyspareunia"))
        #expect(merged.sympLevels["dyspareunia"] == 3)
        #expect(merged.pain?.severity == 2)
        #expect(merged.pain?.note == "secret note")
        #expect(merged.sex?.happened == true)
        #expect(merged.notes == "hidden diary")
        #expect(merged.drsp[1] == 3)

        // Special tripwire: when editedFromDisplay.pain == nil (user explicitly cleared pain),
        // pain stays nil ("clear means clear")
        let clearedPainEdit = DayEntry(flow: "light", pain: nil)
        let mergedCleared = CoercionSafeStore.preserveDecoyHiddenNested(
            rawExisting: rawExisting,
            editedFromDisplay: clearedPainEdit,
            isDecoy: true
        )
        #expect(mergedCleared.pain == nil)
    }

    @Test("wipeAll resets vault and preserves display preferences")
    func wipeAllPreservesDisplayPrefs() {
        let prefs = CoercionSafeStore.DisplayPreferences(
            theme: "solarized",
            calSystem: "hijri",
            locale: "ar"
        )
        let fullState = CoercionSafeStore.VaultState(
            days: ["2026-01-01": DayEntry(flow: "heavy")],
            profile: CoercionSafeStore.UserProfile(lifeStage: "reproductive"),
            displayPrefs: prefs,
            pinHash: "hash123"
        )

        let wiped = CoercionSafeStore.wipeAll(current: fullState)
        #expect(wiped.days.isEmpty)
        #expect(wiped.profile == nil)
        #expect(wiped.pinHash == nil)
        #expect(wiped.displayPrefs.theme == "solarized")
        #expect(wiped.displayPrefs.calSystem == "hijri")
        #expect(wiped.displayPrefs.locale == "ar")
    }

    @Test("Dual-PIN configuration and verification (Real vs Decoy vs Invalid)")
    func pinVerificationFlow() {
        var state = CoercionSafeStore.VaultState()
        #expect(CoercionSafeStore.verifyPin(candidatePin: "1234", state: state) == .noPinConfigured)

        // Configure PIN with lower iterations for fast unit test
        state = CoercionSafeStore.withConfiguredPins(
            state: state,
            realPin: "1234",
            decoyPin: "9999",
            iterations: 1000
        )

        #expect(CoercionSafeStore.verifyPin(candidatePin: "1234", state: state, iterations: 1000) == .realUnlock)
        #expect(CoercionSafeStore.verifyPin(candidatePin: "9999", state: state, iterations: 1000) == .decoyUnlock)
        #expect(CoercionSafeStore.verifyPin(candidatePin: "0000", state: state, iterations: 1000) == .invalidPin)
        #expect(CoercionSafeStore.verifyPin(candidatePin: "", state: state, iterations: 1000) == .invalidPin)
    }

    // MARK: - VaultRepository & Dual-Store Tests

    @Test("VaultRepository primary + mirror recovery")
    func vaultRepositoryMirrorRecovery() {
        let repo = VaultRepository()
        repo.set("test_key", value: "test_value")

        let initial: String? = repo.get("test_key")
        #expect(initial == "test_value")
        #expect(repo.wasWiped == false)

        // Simulate catastrophic primary store loss (e.g., storage corruption)
        repo.simulatePrimaryStoreLoss()

        // get() must auto-recover from mirror
        let recovered: String? = repo.get("test_key")
        #expect(recovered == "test_value")
        #expect(repo.wasWiped == true)
        #expect(repo.recovered == true)

        // clear() wipes everything including mirror
        repo.clear()
        let afterClear: String? = repo.get("test_key")
        #expect(afterClear == nil)
    }

    @Test("VaultRepository AES-256-GCM backup encrypt/decrypt round-trip")
    func backupEncryptionRoundTrip() throws {
        let sampleJson = "{\"days\":{\"2026-03-21\":{\"flow\":\"heavy\"}}}"
        let passphrase = "my-super-secret-passphrase"

        let envelope = try VaultRepository.encryptBackup(
            plaintextJson: sampleJson,
            passphrase: passphrase,
            iterations: 1000
        )

        #expect(envelope.version == CycleEngine.SCHEMA_VERSION)
        #expect(!envelope.ciphertextBase64.isEmpty)
        #expect(!envelope.ivBase64.isEmpty)
        #expect(!envelope.saltBase64.isEmpty)

        let decrypted = try VaultRepository.decryptBackup(
            envelope: envelope,
            passphrase: passphrase
        )
        #expect(decrypted == sampleJson)
    }
}
}
