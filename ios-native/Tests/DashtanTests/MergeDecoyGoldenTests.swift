import Testing
import Foundation
@testable import Dashtan

/// Holds the two hand-ported data-safety functions to the PWA: CycleEngine.mergeDays against
/// src/engine.js mergeDays (merge-import must never destroy what is on the device) and
/// CoercionSafeStore.applyDecoyStrip against src/App.jsx applyDecoyStrip (what the decoy view may show).
/// Every `expected` in test/fixtures/native-parity/merge-decoy-golden.json comes from the real PWA code;
/// regenerate with `node scripts/native-parity-merge-decoy-golden.mjs`. Twin of `MergeDecoyGoldenTest.kt`.
extension DashtanTests {
@Suite("Merge and decoy strip against the PWA", .serialized)
struct MergeDecoyGoldenTests {

    static func golden() throws -> [String: JSONValue] {
        let url = InsightsModelGoldenTests.repoRoot.appendingPathComponent("test/fixtures/native-parity/merge-decoy-golden.json")
        return try #require(JSONValue.parse(String(contentsOf: url, encoding: .utf8))?.object)
    }

    /// Comparable form, as the Kotlin twin: inside the days an empty array or object is dropped
    /// (JS keeps `[]`, the typed port cannot tell empty from absent).
    static func canon(_ v: JSONValue?, inDay: Bool = false) -> JSONValue {
        guard let v else { return .null }
        switch v {
        case .array(let a): return .array(a.map { canon($0) })
        case .object(let o):
            var out: [String: JSONValue] = [:]
            for (k, x) in o {
                if inDay, (x.array?.isEmpty == true) || (x.object?.isEmpty == true) { continue }
                out[k] = canon(x, inDay: inDay)
            }
            return .object(out)
        default: return v
        }
    }

    static func tombstones(_ v: JSONValue?) -> [String: Int64] {
        (v?.object ?? [:]).mapValues { Int64($0.number ?? 0) }
    }

    static func canonDays(_ d: [String: CycleEngine.DayEntry]) -> JSONValue {
        canon(PwaBackupCodec.daysToJSON(d), inDay: true)
    }

    @Test("every merge vector gives exactly what the PWA's mergeDays gives")
    func merge() throws {
        let cases = try #require(Self.golden()["merge"]?.array)
        #expect(!cases.isEmpty)
        var failures: [String] = []
        for c in cases {
            let merged = CycleEngine.mergeDays(
                remoteDays: PwaBackupCodec.sanitizeDays(c["remoteDays"]),
                localDays: PwaBackupCodec.sanitizeDays(c["localDays"]),
                remoteDel: Self.tombstones(c["remoteDel"]),
                localDel: Self.tombstones(c["localDel"]),
                preferLocalOnConflict: c["preferLocalOnConflict"]?.isTrue == true
            )
            let want = c["expected"]
            let name = c["name"]?.string ?? "?"
            let wantDays = Self.canon(want?["days"], inDay: true)
            if Self.canonDays(merged.days) != wantDays {
                failures.append("\(name) days:\n  pwa=\(wantDays.encoded())\n  swift=\(Self.canonDays(merged.days).encoded())")
            }
            if merged.deleted != Self.tombstones(want?["deleted"]) {
                failures.append("\(name) deleted:\n  pwa=\(Self.tombstones(want?["deleted"]))\n  swift=\(merged.deleted)")
            }
        }
        #expect(failures.isEmpty, "\(failures.prefix(10).joined(separator: "\n"))")
    }

    @Test("the decoy strip hides exactly what the PWA's applyDecoyStrip hides")
    func decoy() throws {
        let cases = try #require(Self.golden()["decoy"]?.array)
        #expect(!cases.isEmpty)
        var failures: [String] = []
        for c in cases {
            let stripped = CoercionSafeStore.applyDecoyStrip(
                days: PwaBackupCodec.sanitizeDays(c["days"]), isDecoy: c["isDecoy"]?.isTrue == true)
            let want = Self.canon(c["expected"], inDay: true)
            if Self.canonDays(stripped) != want {
                failures.append("\(c["name"]?.string ?? "?"):\n  pwa=\(want.encoded())\n  swift=\(Self.canonDays(stripped).encoded())")
            }
        }
        #expect(failures.isEmpty, "\(failures.joined(separator: "\n"))")
    }
}
}
