import Testing
import Foundation
@testable import Dashtan

/// Saved screening results (gap 19 of docs/PLATFORM_PARITY.md, ported 2026-12-16). Twin of `ScreeningResultsTest.kt`.
/// The PWA's own vectors are in test/screening-results.test.js; the sanitizer and the summary are also held to
/// the PWA's real code by PwaBackupCodecTests and NativeContentModelsTests (pwa-codec-golden / screening-golden).
extension DashtanTests {
@Suite("Saved screening results", .serialized)
struct ScreeningResultsTests {
    typealias Record = ScreeningResults.Record
    typealias VaultState = CoercionSafeStore.VaultState
    static let phq9Saved = Record(id: "r1", toolId: "phq9", date: "2026-12-01", totalScore: 14, band: "moderate")

    static func fa() throws -> ScreeningModel {
        try #require(ScreeningModel(data: Data(contentsOf: NativeContentModelsTests.resources.appendingPathComponent("content/screening.fa.json"))))
    }

    static func save(_ state: VaultState, _ toolId: String, _ summary: ScreeningResults.Summary, isDecoy: Bool = false, id: String? = nil) -> (state: VaultState, id: String)? {
        ScreeningArchive.save(state, .init(toolId: toolId, summary: summary, today: "2026-12-16", id: id ?? "id-\(state.screeningResults.count)", isDecoy: isDecoy))
    }

    static func json(_ s: String) -> JSONValue { JSONValue.parse(s)! }

    @Test("a saved PHQ-9 result holds the total and the band and no per-item data")
    func noItems() throws {
        let fa = try Self.fa()
        let tool = try #require(fa.readyTools().first { $0.id == "phq9" })
        // Two answer sets with the same total that differ only at item 9 (self-harm): the summary, so what is
        // stored, cannot tell them apart.
        let a: [Int?] = [2, 2, 2, 2, 2, 1, 1, 1, 0], b: [Int?] = [2, 2, 2, 2, 2, 1, 1, 0, 1]
        #expect(fa.summarize(tool, a) == fa.summarize(tool, b))
        let saved = try #require(Self.save(VaultState(), "phq9", fa.summarize(tool, b)))
        #expect(saved.state.screeningResults == [Record(id: saved.id, toolId: "phq9", date: "2026-12-16", totalScore: 13, band: "moderate")])
        // The record type has exactly these five fields: there is nowhere for an answer to go.
        #expect(Set(Mirror(reflecting: saved.state.screeningResults[0]).children.compactMap(\.label)) == ["id", "toolId", "date", "totalScore", "band"])
        // And in both written forms (the backup and the on-device vault document) each record is those five keys.
        for doc in [PwaBackupCodec.toDocument(saved.state), PwaBackupCodec.toDocument(saved.state, .init(includeNativeSection: true))] {
            let r = try #require(doc["screeningResults"]?.array?.first?.object)
            #expect(doc["screeningResults"]?.array?.count == 1)
            #expect(Set(r.keys) == ["id", "toolId", "date", "totalScore", "band"])
            #expect(r.values.allSatisfy { $0.array == nil && $0.object == nil })
        }
    }

    @Test("the sanitizer strips smuggled answers, keeps an unknown band as nil and drops bad records alone")
    func sanitizer() {
        let raw = Self.json("""
            [{"id":"a","toolId":"phq9","date":"2026-09-01","totalScore":14,"band":"moderate","items":[0,1,2,3,2,1,2,2,1]},
             {"id":"b","toolId":"gad7","date":"2026-09-02","totalScore":3,"band":"newBand"},
             {"id":"c","toolId":"nope","date":"2026-09-03","totalScore":1,"band":null},
             {"id":"d","toolId":"phq9","date":"2026-09-04","totalScore":2.5,"band":"mild"},
             {"id":"e","toolId":"phq9","date":"2026-09-05","totalScore":"3","band":"mild"},
             {"id":"a","toolId":"gad7","date":"2026-09-06","totalScore":1,"band":"minimal"},
             {"id":"f","toolId":"findrisc","date":"2026-09-07","totalScore":12.0,"band":"low"},
             7, null, "x"]
            """)
        #expect(ScreeningResults.sanitize(raw) == [
            Record(id: "a", toolId: "phq9", date: "2026-09-01", totalScore: 14, band: "moderate"),
            Record(id: "b", toolId: "gad7", date: "2026-09-02", totalScore: 3, band: nil),
            Record(id: "f", toolId: "findrisc", date: "2026-09-07", totalScore: 12, band: "low"),
        ])
        #expect(ScreeningResults.sanitize(Self.json(#"{"a":1}"#)) == [])
    }

    @Test("save and undo add and remove exactly that record, newest first per tool")
    func saveUndo() throws {
        let one = try #require(Self.save(VaultState(screeningResults: [Self.phq9Saved]), "phq9", .init(totalScore: 5, band: "mild")))
        #expect(one.state.screeningResults.count == 2)
        #expect(ScreeningResults.forTool(one.state.screeningResults, "phq9").first?.id == one.id)
        let undone = try #require(ScreeningArchive.delete(one.state, id: one.id, isDecoy: false)).state
        #expect(undone.screeningResults == [Self.phq9Saved])
        #expect(ScreeningArchive.delete(undone, id: "missing", isDecoy: false) == nil)
        #expect(Self.save(VaultState(), "phq9", .init(totalScore: -1, band: nil)) == nil)
        // Neither a score nor a band: nothing she could compare, never saved (2026-12-16).
        #expect(Self.save(VaultState(), "breast", .init(totalScore: nil, band: nil)) == nil)
        // A category-only tool saves its band key with no score.
        #expect(Self.save(VaultState(), "endo", .init(totalScore: nil, band: "low"), id: "e1")?.state.screeningResults
            == [Record(id: "e1", toolId: "endo", date: "2026-12-16", totalScore: nil, band: "low")])
    }

    @Test("delete undo puts back exactly that record at its old index, once")
    func deleteUndo() throws {
        let list = [Self.phq9Saved, Record(id: "r2", toolId: "gad7", date: "2026-12-02", totalScore: 3, band: "minimal"),
                    Record(id: "r3", toolId: "phq9", date: "2026-12-03", totalScore: 9, band: "mild")]
        let d = try #require(ScreeningArchive.delete(VaultState(screeningResults: list), id: "r2", isDecoy: false))
        #expect(d.removed == ScreeningArchive.Removed(record: list[1], index: 1))
        func req(_ id: String = "r2", isDecoy: Bool = false) -> ScreeningArchive.RestoreRequest { .init(last: d.removed, id: id, isDecoy: isDecoy) }
        #expect(ScreeningArchive.restore(d.state, req())?.screeningResults == list)
        // Refused under decoy, for any id but the last deleted, and when it is already back.
        #expect(ScreeningArchive.restore(d.state, req(isDecoy: true)) == nil)
        #expect(ScreeningArchive.restore(d.state, req("r3")) == nil)
        #expect(ScreeningArchive.restore(VaultState(screeningResults: list), req()) == nil)
        #expect(ScreeningArchive.restore(d.state, .init(last: nil, id: "r2", isDecoy: false)) == nil)
        // A list that got shorter in between: the record goes to the end.
        #expect(ScreeningArchive.restore(VaultState(), req())?.screeningResults == [list[1]])
    }

    @Test("merge is a union deduped on content, local records kept as is, a clashing id renamed, the cap never drops a local one")
    func mergeUnion() {
        let b = Record(id: "b", toolId: "phq9", date: "2026-12-02", totalScore: 9, band: "mild")
        let local = [Self.phq9Saved, b]
        let file = Self.json(#"""
            [{"id":"other-phone","toolId":"phq9","date":"2026-12-01","totalScore":14,"band":"moderate"},
             {"id":"n1","toolId":"gad7","date":"2026-12-03","totalScore":4,"band":"minimal"},
             {"id":"b","toolId":"phq9","date":"2026-12-04","totalScore":20,"band":"severe"},
             {"id":"n2","toolId":"gad7","date":"2026-12-03","totalScore":4,"band":"minimal"}]
            """#)
        func merge(_ l: [Record], _ f: JSONValue?) -> [Record] {
            var n = 0
            return ScreeningResults.merge(.init(local: l, incoming: f) { defer { n += 1 }; return "fresh\(n)" })
        }
        #expect(merge(local, file) == local + [Record(id: "n1", toolId: "gad7", date: "2026-12-03", totalScore: 4, band: "minimal"),
                                               Record(id: "fresh0", toolId: "phq9", date: "2026-12-04", totalScore: 20, band: "severe")])
        #expect(merge(local, nil) == local)
        let full = (0..<BreastCheckTwinAndImporters.MAX_ARCHIVE_RECORDS).map { Record(id: "l\($0)", toolId: "phq9", date: "2026-12-01", totalScore: $0 % 999, band: nil) }
        #expect(merge(full, Self.json(#"[{"id":"f","toolId":"phq9","date":"2026-12-09","totalScore":1,"band":null}]"#)) == full)
    }

    @Test("under decoy saving and deleting are refused and the results are invisible")
    func decoy() {
        let real = VaultState(screeningResults: [Self.phq9Saved])
        #expect(Self.save(real, "gad7", .init(totalScore: 3, band: "minimal"), isDecoy: true) == nil)
        #expect(ScreeningArchive.delete(real, id: "r1", isDecoy: true) == nil)
        #expect(CoercionSafeStore.displayVaultState(rawState: real, isDecoy: true).screeningResults.isEmpty)
        #expect(DecoyCopy.projection(real).screeningResults.isEmpty)
        // The decoy export carries [], the real one carries hers.
        #expect(PwaBackupCodec.toDocument(real, .init(isDecoy: true))["screeningResults"] == .array([]))
        #expect(PwaBackupCodec.toDocument(real)["screeningResults"]?.array?.count == 1)
        // A decoy session's edits merged back at the next real unlock leave hers as they were.
        var copy = DecoyCopy.fresh(real)
        copy.current.widgetDetail = true
        #expect(DecoyCopy.merge(real, copy, nowMillis: 1).screeningResults == [Self.phq9Saved])
    }

    @Test("wipe clears them and the vault document keeps them")
    func wipeAndStore() {
        let real = VaultState(screeningResults: [Self.phq9Saved])
        #expect(CoercionSafeStore.wipeAll(current: real).screeningResults.isEmpty)
        let back = PwaBackupCodec.fromVaultDocument(PwaBackupCodec.toDocument(real, .init(includeNativeSection: true)))
        #expect(back.screeningResults == [Self.phq9Saved])
    }

    @Test("merge-import unions results with local winning, replace takes the file, an older file leaves hers")
    func importModes() {
        let mine = VaultState(screeningResults: [Self.phq9Saved])
        let withKey = Self.json(#"{"days":{},"screeningResults":[{"id":"z","toolId":"gad7","date":"2026-10-01","totalScore":9,"band":"mild"},{"id":"other-phone","toolId":"phq9","date":"2026-12-01","totalScore":14,"band":"moderate"}]}"#).object!
        let older = Self.json(#"{"days":{}}"#).object!
        func run(_ file: [String: JSONValue], _ mode: PwaBackupCodec.ImportMode, isDecoy: Bool = false) -> VaultState? {
            if case .applied(let s) = PwaBackupCodec.applyImport(.init(state: mine, backup: file, mode: mode, isDecoy: isDecoy, nowMillis: 1)) { return s }
            return nil
        }
        let z = Record(id: "z", toolId: "gad7", date: "2026-10-01", totalScore: 9, band: "mild")
        #expect(run(withKey, .merge)?.screeningResults == [Self.phq9Saved, z])
        // Under decoy the merge runs against the raw vault, so hers are kept.
        #expect(run(withKey, .merge, isDecoy: true)?.screeningResults == [Self.phq9Saved, z])
        #expect(run(older, .merge)?.screeningResults == [Self.phq9Saved])
        #expect(run(withKey, .replace)?.screeningResults == [z, Record(id: "other-phone", toolId: "phq9", date: "2026-12-01", totalScore: 14, band: "moderate")])
        #expect(run(older, .replace)?.screeningResults == [Self.phq9Saved])
    }

    @Test("every band key resolves to a title in every locale's tool data")
    func bandLadders() throws {
        let dir = NativeContentModelsTests.resources.appendingPathComponent("content")
        let files = try FileManager.default.contentsOfDirectory(atPath: dir.path).filter { $0.range(of: #"^screening\.[a-z]{2}\.json$"#, options: .regularExpression) != nil }
        #expect(!files.isEmpty)
        for f in files {
            let m = try #require(ScreeningModel(data: Data(contentsOf: dir.appendingPathComponent(f))))
            for t in m.readyTools() {
                for k in ScreeningResults.BAND_KEYS[t.id] ?? [] { #expect(m.bandTitle(t, k) != nil, "\(f) \(t.id) \(k)") }
            }
        }
    }
}
}
