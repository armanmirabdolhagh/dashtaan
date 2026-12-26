import Foundation
import Testing
@testable import Dashtan

/// NotifCenter.jsx's iconFor: the subject by id first, then the feed's icon, then `insight`.
@Suite struct NotifSubjectIconTests {
    @Test func aCardShowsItsSubjectNotTheFeedsBarChart() {
        #expect(NotifSubjectIcon.iconFor(id: "periodAlert", feedIcon: "insight") == "drop")
        #expect(NotifSubjectIcon.iconFor(id: "pmsAlert", feedIcon: "insight") == "pms")
        #expect(NotifSubjectIcon.iconFor(id: "fertileAlert", feedIcon: "insight") == "ovulation")
        #expect(NotifSubjectIcon.iconFor(id: "contraception", feedIcon: "insight") == "pill")
        #expect(NotifSubjectIcon.iconFor(id: "bbt_action", feedIcon: "insight") == "thermo")
        #expect(NotifSubjectIcon.iconFor(id: "doctorVisit", feedIcon: "bell") == "briefcase")
        #expect(NotifSubjectIcon.iconFor(id: "phase", feedIcon: "moon") == "cal")
    }

    @Test func anUnlistedIdKeepsTheFeedsIconAndAnUnknownOneFallsBack() {
        #expect(NotifSubjectIcon.iconFor(id: "dailyQuote", feedIcon: "moon") == "moon")
        #expect(NotifSubjectIcon.iconFor(id: "somethingNew", feedIcon: "note") == "note")
        #expect(NotifSubjectIcon.iconFor(id: "somethingNew", feedIcon: "nope") == "insight")
    }

    /// The web's table, letter for letter; a new web row fails here until it is ported.
    @Test func theTableMatchesTheWeb() throws {
        let url = URL(fileURLWithPath: #filePath).deletingLastPathComponent().appendingPathComponent("../../../src/NotifCenter.jsx").standardized
        let src = try String(contentsOf: url, encoding: .utf8)
        let start = try #require(src.range(of: "const SUBJECT_ICONS = {"))
        let end = try #require(src.range(of: "};", range: start.upperBound..<src.endIndex))
        let body = String(src[start.upperBound..<end.lowerBound])
        var web: [String: String] = [:]
        for m in body.matches(of: /(\w+): Ico(\w+)/) { web[String(m.1)] = String(m.2).lowercased() }
        #expect(web == NotifSubjectIcon.subjectIcons)
    }
}
