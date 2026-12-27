import Testing
import Foundation
@testable import Dashtan

/// The calendar a start language brings with it (src/calendarDefault.js, 2026-12-26). Twin of CalendarDefaultTest.kt.
extension DashtanTests {
@Suite("Calendar default for a start language")
struct CalendarDefaultTests {
    private func src(_ path: String) throws -> String {
        try String(contentsOf: InsightsModelGoldenTests.repoRoot.appendingPathComponent("ios-native/Dashtan/\(path)"), encoding: .utf8)
    }

    @Test("each shipped language gets the web's calendar")
    func mapping() {
        let want = ["fa": "jalali", "ps": "jalali", "ar": "hijri", "ur": "gregorian",
                    "en": "gregorian", "es": "gregorian", "fr": "gregorian", "hy": "gregorian"]
        for (l, cal) in want { #expect(SettingsModel.defaultCalSystem(for: l, hasHijri: true) == cal, "\(l)") }
        #expect(SettingsModel.localeCalendars.keys.sorted() == I18n.shipped.sorted())
        #expect(SettingsModel.defaultCalSystem(for: "ar-SY", hasHijri: true) == "hijri")
        #expect(SettingsModel.defaultCalSystem(for: "de", hasHijri: true) == "jalali")
    }

    @Test("no Hijri table means Gregorian, and onboarding types Hijri in Gregorian")
    func fallback() {
        #expect(SettingsModel.defaultCalSystem(for: "ar", hasHijri: false) == "gregorian")
        #expect(SettingsModel.typingCal(for: "ar", hasHijri: true) == "gregorian")
        #expect(SettingsModel.typingCal(for: "ps", hasHijri: true) == "jalali")
        #expect(SettingsModel.typingCal(for: "en", hasHijri: true) == "gregorian")
    }

    @Test("the onboarding switch saves the calendar with the language, and Settings' row does not")
    func wiring() throws {
        #expect(try src("UI/ContentView.swift").contains("setDisplayPrefs(locale: l, calSystem: SettingsModel.defaultCalSystem(for: l))"))
        #expect(try !src("UI/SettingsScreen.swift").contains("defaultCalSystem"))
    }
}
}
