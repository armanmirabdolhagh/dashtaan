import Testing
import Foundation
@testable import Dashtan

/// Notification settings, the privacy page and the restart row. Swift twin of SettingsPagesModelTest.kt.
extension DashtanTests {
@Suite("Settings pages models", .serialized)
struct SettingsPagesModelTests {
    typealias N = NotificationsAndWidgets

    @Test("the toggles are NotificationSettings.jsx's, in its order, and every key exists")
    func toggles() throws {
        #expect(NotifSettingsModel.toggles.map(\.key) == ["period", "pms", "ovulation", "dailyLog", "doctorVisit", "backupNudge", "dailyQuote", "coOccurrence", "habitNudge"])
        let url = InsightsModelGoldenTests.repoRoot.appendingPathComponent("ios-native/Dashtan/Resources/i18n/fa.json")
        let fa = try JSONSerialization.jsonObject(with: Data(contentsOf: url)) as? [String: Any] ?? [:]
        let keys = NotifSettingsModel.toggles.flatMap { [$0.labelKey, $0.descKey] }
            + PrivacyModel.items(hidesAppInSwitcher: true).flatMap { [$0.labelKey, $0.textKey] } + PrivacyModel.paragraphs
        for k in keys { #expect(fa[k] != nil, "missing \(k)") }
    }

    @Test("every toggle reads and writes its own field and nothing else")
    func ownField() {
        let base = N.NotificationSettings()
        let all = NotifSettingsModel.toggles.map(\.key) + ["hideContent"]
        for k in all {
            let flipped = NotifSettingsModel.with(base, k, !NotifSettingsModel.isOn(base, k))
            #expect(NotifSettingsModel.isOn(flipped, k) == !NotifSettingsModel.isOn(base, k))
            for o in all where o != k { #expect(NotifSettingsModel.isOn(flipped, o) == NotifSettingsModel.isOn(base, o), "\(k) touched \(o)") }
        }
    }

    @Test("the breast-check reminder keeps its anchor while on and clears it when off")
    func breastCheck() {
        let on = NotifSettingsModel.withBreastCheckReminder(N.NotificationSettings(), true, today: "2026-10-01")
        #expect(on.breastCheckSince == "2026-10-01")
        #expect(NotifSettingsModel.withBreastCheckReminder(on, true, today: "2026-11-01").breastCheckSince == "2026-10-01")
        let off = NotifSettingsModel.withBreastCheckReminder(on, false, today: "2026-11-01")
        #expect(!off.breastCheck && off.breastCheckSince == nil)
    }

    @Test("the privacy page never promises what the native app does not do; restart is refused under decoy")
    func privacyAndRestart() {
        let all = PrivacyModel.items(hidesAppInSwitcher: true).map(\.labelKey)
        #expect(all.allSatisfy { !$0.contains("deviceOnly") && !$0.contains("pushRelay") })
        #expect(!PrivacyModel.items(hidesAppInSwitcher: false).map(\.labelKey).contains("privacyPolicy.item.lockScreenHiding.label"))
        #expect(!PrivacyModel.canRestartOnboarding(isDecoy: true))
        #expect(PrivacyModel.showsOnboarding(needsProfileSetup: false, onboardingPending: true, isDecoy: false))
        #expect(!PrivacyModel.showsOnboarding(needsProfileSetup: false, onboardingPending: true, isDecoy: true))
        var s = VaultState(); s.onboardingPending = true
        #expect(PwaBackupCodec.fromVaultDocument(PwaBackupCodec.toDocument(s, PwaBackupCodec.DocumentOptions(includeNativeSection: true))).onboardingPending)
    }


    @Test("the tour: every HELP_SCREENS key exists, the header maps tabs as App.jsx, and the Calendar tour opens by itself once")
    func tour() throws {
        let cat = try Catalog.parse(Data(contentsOf: InsightsModelGoldenTests.repoRoot.appendingPathComponent("ios-native/Dashtan/Resources/catalogs.json")))
        let fa = try JSONSerialization.jsonObject(with: Data(contentsOf: InsightsModelGoldenTests.repoRoot.appendingPathComponent("ios-native/Dashtan/Resources/i18n/fa.json"))) as? [String: Any] ?? [:]
        let screens = try #require(cat.helpScreens)
        #expect(screens.first?.id == "calendar")
        for sc in screens { for st in sc.steps { for k in [st.titleKey, st.descKey] + (st.tipKey.map { [$0] } ?? []) { #expect(fa[k] != nil, "missing \(k)") } } }
        #expect(TourModel.tabToScreen("insights") == "insights")
        #expect(TourModel.tabToScreen("wiki") == "calendar")
        let base = TourModel.AutoOpen(firstTourPending: true, isDecoy: false, isLocked: false, tab: "calendar", seenTours: [])
        #expect(TourModel.shouldAutoOpenCalendar(base))
        #expect(!TourModel.shouldAutoOpenCalendar(.init(firstTourPending: true, isDecoy: true, isLocked: false, tab: "calendar", seenTours: [])))
        #expect(!TourModel.shouldAutoOpenCalendar(.init(firstTourPending: true, isDecoy: false, isLocked: true, tab: "calendar", seenTours: [])))
        #expect(!TourModel.shouldAutoOpenCalendar(.init(firstTourPending: true, isDecoy: false, isLocked: false, tab: "calendar", seenTours: ["calendar"])))
        #expect(!TourModel.shouldAutoOpenCalendar(.init(firstTourPending: false, isDecoy: false, isLocked: false, tab: "calendar", seenTours: [])))
        #expect(TourModel.next(2, total: 3) == nil && TourModel.next(0, total: 3) == 1)
        // The guides drawer opens on the tour's screen, else the Calendar's; every guide names a drawn icon.
        #expect(TourModel.drawerScreen("insights", screens)?.id == "insights")
        #expect(TourModel.drawerScreen("nope", screens)?.id == "calendar")
        #expect(TourModel.drawerScreen(nil, screens)?.id == "calendar")
        let icons = InsightsModelGoldenTests.repoRoot.appendingPathComponent("ios-native/Dashtan/Resources/Icons.xcassets")
        for sc in screens {
            let icon = try #require(sc.icon, "\(sc.id) names no icon")
            if FileManager.default.fileExists(atPath: icons.path) {
                #expect(FileManager.default.fileExists(atPath: icons.appendingPathComponent("\(icon).imageset").path), "\(sc.id): no \(icon).imageset")
            }
        }
        var v = VaultState(); v.seenTours = ["calendar"]
        #expect(PwaBackupCodec.fromVaultDocument(PwaBackupCodec.toDocument(v, PwaBackupCodec.DocumentOptions(includeNativeSection: true))).seenTours == ["calendar"])
    }

    @Test("symptom settings: nil is all, a full list folds back to nil, and the vault keeps it")
    func symptomSettings() {
        let all = ["a", "b", "c"]
        #expect(SymptomSettingsModel.isOn(nil, "a"))
        #expect(SymptomSettingsModel.toggled(nil, "a", allIds: all) == ["b", "c"])
        #expect(SymptomSettingsModel.toggled(["b", "c"], "a", allIds: all) == nil)
        var v = VaultState(); v.enabledSymptoms = ["cramps"]
        #expect(PwaBackupCodec.fromVaultDocument(PwaBackupCodec.toDocument(v, PwaBackupCodec.DocumentOptions(includeNativeSection: true))).enabledSymptoms == ["cramps"])
        #expect(PwaBackupCodec.fromVaultDocument(PwaBackupCodec.toDocument(VaultState(), PwaBackupCodec.DocumentOptions(includeNativeSection: true))).enabledSymptoms == nil)
    }
}
}
