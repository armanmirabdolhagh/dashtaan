import Testing
import Foundation
@testable import Dashtan

/// MrsSettings.jsx + engine.js sanitizeMrsAssessments as MrsArchive ports them. Twin of `MrsArchiveTest.kt`.
extension DashtanTests {
@Suite("MRS archive")
struct MrsArchiveTests {
    static let all3: [Int: Int] = Dictionary(uniqueKeysWithValues: (1...11).map { ($0, 3) })
    static func new(_ day: String, _ items: [Int: Int]) -> MrsArchive.NewAssessment { .init(draft: items, today: day, id: day, now: 1) }

    @Test("a written archive reads back and keeps the other passthrough keys")
    func roundTrip() {
        let base = EnabledTabs.write(nil, ["screening"])
        let list = MrsArchive.added([], Self.new("2026-09-01", Self.all3))
        let json = MrsArchive.write(base, list)
        #expect(MrsArchive.read(json) == list)
        #expect(EnabledTabs.read(json) == ["screening"])
    }

    @Test("the sanitizer keeps partial records and drops bad ones")
    func sanitize() {
        let raw = #"{"mrsAssessments":[{"id":"a","date":"2026-01-01","items":{"1":2,"2":9,"3":1.5},"createdAt":5},{"id":"b","date":"x","items":{"1":2}},{"id":"c","date":"2026-02-01","items":{"2":"3"}},{"date":"2026-03-01","items":{"11":4}}]}"#
        let out = MrsArchive.read(raw)
        #expect(out.count == 2)
        #expect(out.first?.items == [1: 2])
        #expect(out.last?.score.total == 4)
        #expect(out.last?.id.isEmpty == false)
    }

    @Test("history is newest first with each change from the one before")
    func history() {
        var low = Self.all3; low[1] = 0
        var list = MrsArchive.added([], Self.new("2026-03-01", Self.all3))
        list = MrsArchive.added(list, Self.new("2026-01-01", low))
        list = MrsArchive.added(list, Self.new("2026-05-01", low))
        let rows = MrsArchive.history(list)
        #expect(rows.map(\.assessment.date) == ["2026-05-01", "2026-03-01", "2026-01-01"])
        #expect(rows.map(\.delta) == [-3, 3, nil])
        #expect(MrsArchive.removed(list, id: "2026-03-01").count == 2)
    }

    @Test("complete only when every item is answered; decoy shows nothing; the row is demoted, not hidden")
    func gates() {
        var partial = Self.all3; partial[11] = nil
        #expect(!MrsArchive.isComplete(partial))
        #expect(MrsArchive.isComplete(Self.all3))
        let json = MrsArchive.write(nil, MrsArchive.added([], Self.new("2026-01-01", Self.all3)))
        #expect(MrsArchive.visible(json, isDecoy: true).isEmpty)
        #expect(MrsArchive.visible(json, isDecoy: false).count == 1)
        #expect(!MrsArchive.rowVisible(perimenopauseFlag: false, []))
        #expect(MrsArchive.rowVisible(perimenopauseFlag: true, []))
        #expect(MrsArchive.rowVisible(perimenopauseFlag: false, MrsArchive.read(json)))
        #expect(MrsArchive.newId(now: 1_700_000_000_000).count == 16)
    }
}
}
