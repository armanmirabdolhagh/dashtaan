import Testing
import Foundation
@testable import Dashtan

/// A symptom chip lit ONLY by the day's DRSP rating could not be switched off (PWA 072111db, 2026-12-16; twin of
/// test/drsp-derived-chip.test.js and DrspDerivedChipTest.kt). poolSymptoms names the chips the rating lights and
/// the ones she tapped; symptomSheet sends a DRSP-only chip to a sheet that names the form instead of the dead delete.
/// Negative control run 2026-12-16: dropping `fromDrsp.append(sid)` fails the first three tests.
extension DashtanTests {
@Suite("DRSP-derived symptom chips")
struct DrspDerivedChipTests {
    private static func catalog() throws -> Catalog {
        try Catalog.parse(Data(contentsOf: InsightsModelGoldenTests.repoRoot.appendingPathComponent("ios-native/Dashtan/Resources/catalogs.json")))
    }

    @Test("poolSymptoms names which chips come from the DRSP rating and which she tapped")
    func poolNamesTheSources() throws {
        let cat = try Self.catalog()
        // The reporter's 23 Azar shape: DRSP only, no symptoms at all.
        let r = DayLog.poolSymptoms(DayEntry(flow: "spotting", drsp: [4: 3, 10: 2, 1: 4]), cat)
        #expect(r.fromDrsp.contains("anxiety") && r.fromDrsp.contains("brainfog"))
        #expect(r.tapped.isEmpty, "nothing was tapped")
        let both = DayLog.poolSymptoms(DayEntry(symptoms: ["anxiety"], drsp: [4: 3]), cat)
        #expect(both.tapped == ["anxiety"])
        #expect(both.fromDrsp.contains("anxiety"))
        let none = DayLog.poolSymptoms(nil, cat)
        #expect(none.selected.isEmpty && none.fromDrsp.isEmpty && none.tapped.isEmpty)
        #expect(DayLog.poolSymptoms(DayEntry(drsp: [4: 1]), cat).fromDrsp.isEmpty, "a rating of 1 lights nothing")
    }

    @Test("a chip lit only by DRSP opens the sheet that names the form, with or without the button")
    func drspOnly() throws {
        let pool = DayLog.poolSymptoms(DayEntry(flow: "spotting", drsp: [4: 3]), try Self.catalog())
        #expect(DayLog.drspOnly(pool, "anxiety"))
        #expect(DayLog.symptomSheet(pool, "anxiety", drspEnabled: true) == .drspLink)
        #expect(DayLog.symptomSheet(pool, "anxiety", drspEnabled: false) == .drspOff)
    }

    @Test("a chip both tapped and rated keeps the level sheet, with the note; an ordinary chip has neither")
    func tappedChips() throws {
        let cat = try Self.catalog()
        let both = DayLog.poolSymptoms(DayEntry(symptoms: ["anxiety"], sympLevels: ["anxiety": 2], drsp: [4: 3]), cat)
        #expect(!DayLog.drspOnly(both, "anxiety"))
        #expect(DayLog.symptomSheet(both, "anxiety", drspEnabled: true) == .levelsDrspNote)
        let plain = DayLog.poolSymptoms(DayEntry(symptoms: ["anxiety"], sympLevels: ["anxiety": 2]), cat)
        #expect(!DayLog.drspOnly(plain, "anxiety"))
        #expect(DayLog.symptomSheet(plain, "anxiety", drspEnabled: true) == .levels)
    }

    @Test("deleting her tap never edits the rating (§7.3 one-way)")
    func deleteLeavesDrsp() throws {
        let cat = try Self.catalog()
        let e = DayEntry(symptoms: ["anxiety"], sympLevels: ["anxiety": 2], drsp: [4: 3])
        let after = DayLog.setSymptomLevel(e, "anxiety", 0, cat)
        #expect(after.drsp == e.drsp)
        #expect(DayLog.poolSymptoms(after, cat).selected.contains("anxiety"), "the rating keeps it lit, as the note says")
    }

    @Test("the form opens on the item's screen")
    func focusScreen() throws {
        let cat = try Self.catalog()
        #expect(DayLog.drspFocusScreen(cat, cat.symptoms.drspIdToN["anxiety"]) == 1)
        #expect(DayLog.drspFocusScreen(cat, cat.symptoms.drspIdToN["brainfog"]) == 2)
        #expect(DayLog.drspFocusScreen(cat, cat.symptoms.drspIdToN["bloating"]) == 4)
        #expect(DayLog.drspFocusScreen(cat, nil) == 1)
    }
}
}
