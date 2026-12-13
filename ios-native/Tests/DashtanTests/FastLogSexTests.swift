import Testing
import Foundation
@testable import Dashtan

/// The fast log's sex control (components.jsx SexControl): the «happened» toggle, and protection that SETS.
/// Twin of `FastLogSexTest.kt`.
extension DashtanTests {
@Suite("Fast log sex control")
struct FastLogSexTests {
    @Test("happened toggles, and turning it off clears protection")
    func happened() {
        let on = DayLog.toggleHappened(DayEntry())
        #expect(on.sex == SexEntry(happened: true, protection: nil))
        let protectedOn = DayLog.setProtection(on, "unprotected")
        #expect(DayLog.toggleHappened(protectedOn).sex == SexEntry(happened: false, protection: nil))
    }

    @Test("SexControl's protection sets rather than toggles; the day sheet's toggles")
    func protection() {
        let e = DayLog.setProtection(DayEntry(), "protected")
        #expect(DayLog.setProtection(e, "protected").sex == SexEntry(happened: true, protection: "protected"))
        #expect(DayLog.toggleProtection(e, "protected").sex == SexEntry(happened: true, protection: nil))
    }
}
}
