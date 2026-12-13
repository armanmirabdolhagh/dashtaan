import Testing
import Foundation
@testable import Dashtan

/// Holds the iOS port of src/narengi.js (NotificationsAndWidgets, section 3) to the PWA: the state for
/// every hard-day trigger, gap and hour; the variant and look with and without decoy; the occasion look.
/// Every `expected` in test/fixtures/native-parity/narengi-golden.json comes from the real PWA code;
/// regenerate with `node scripts/native-parity-narengi-golden.mjs`. Twin of `NarengiGoldenTest.kt`,
/// minus the tap sequence and the log reaction, which iOS does not have (no motion).
extension DashtanTests {
@Suite("Narengi against the PWA", .serialized)
struct NarengiGoldenTests {
    typealias N = NotificationsAndWidgets

    static func golden() throws -> [String: JSONValue] {
        let url = InsightsModelGoldenTests.repoRoot.appendingPathComponent("test/fixtures/native-parity/narengi-golden.json")
        return try #require(JSONValue.parse(String(contentsOf: url, encoding: .utf8))?.object)
    }

    static func cases(_ key: String) throws -> [[String: JSONValue]] {
        let list = try #require(golden()[key]?.array, "narengi-golden.json has no \(key)")
        #expect(!list.isEmpty, "narengi-golden.json: \(key) is empty")
        return list.compactMap(\.object)
    }

    @Test("state: every hard-day trigger, gap and hour")
    func states() throws {
        for c in try Self.cases("states") {
            let name = c["name"]?.string ?? "?"
            let days = PwaBackupCodec.sanitizeDays(c["days"])
            let got = N.computeNarengiState(days, try #require(c["today"]?.string), Int(try #require(c["hour"]?.number)))
            #expect(got == c["state"]?.string, "\(name)")
        }
    }

    @Test("variant and look, with and without decoy")
    func variants() throws {
        for c in try Self.cases("variants") {
            let state = try #require(c["state"]?.string)
            let date = try #require(c["dateIso"]?.string)
            let decoy = try #require(c["decoy"]?.bool as Bool?)
            let variant = N.computeNarengiVariant(state, date, decoy: decoy)
            #expect(variant == Int(c["variant"]?.number ?? -1), "\(state) \(date) decoy=\(decoy)")
            #expect(N.narengiLook(state, variant) == c["look"]?.string, "\(state) \(date) decoy=\(decoy)")
        }
    }

    @Test("occasion and its look, by date and state")
    func occasions() throws {
        for c in try Self.cases("occasions") {
            let state = try #require(c["state"]?.string)
            let date = try #require(c["dateIso"]?.string)
            #expect(N.narengiOccasion(date) == c["occasion"]?.string, "\(date)")
            #expect(N.narengiOccasionLook(state, date) == c["look"]?.string, "\(state) \(date)")
        }
    }

    /// The tap sequence (batch A, 2026-12-04): what each tap of a run does, for every state and look.
    @Test("tap step: every tap of a run, state and look")
    func taps() throws {
        for c in try Self.cases("taps") {
            let state = try #require(c["state"]?.string), look = try #require(c["look"]?.string)
            let tap = Int(try #require(c["tapInRun"]?.number))
            let step = try #require(c["step"]?.object)
            let want: N.NarengiTapStep
            switch step["pose"]?.string {
            case "stand": want = .stand(reaction: try #require(step["reaction"]?.string))
            case "sit": want = .sit(look: try #require(step["look"]?.string))
            case "deadpan": want = .deadpan(look: try #require(step["look"]?.string))
            default: Issue.record("unknown pose in \(step)"); continue
            }
            #expect(N.narengiTapStep(state, look, tap) == want, "\(state) \(look) tap \(tap)")
        }
    }

    @Test("log reaction: today going from not logged to logged, by state")
    func reactions() throws {
        for c in try Self.cases("reactions") {
            let state = try #require(c["state"]?.string)
            let was = try #require(c["wasLogged"]?.bool as Bool?), now = try #require(c["isLogged"]?.bool as Bool?)
            #expect(N.narengiLogReaction(wasLogged: was, isLogged: now, state: state) == c["reaction"]?.string, "\(state) \(was)->\(now)")
        }
    }

    /// A look the mascot can draw with no asset draws nothing: the blank-mascot bug of 2026-11-23. Since
    /// batch A (2026-12-04) that is every drawing: the seated, deadpan and blink looks too.
    @Test("every look the mascot can draw has an asset in both themes")
    func everyLookHasAnAsset() {
        let looks = NarengiLooks.dailyLooks.values.flatMap { $0 }
            + NarengiLooks.occasions.values.flatMap { [$0.day, $0.evening] }
            + NarengiLooks.tapLooks.values.compactMap { $0 }.flatMap { [$0.sit] + ($0.deadpan.map { [$0] } ?? []) }
            + Array(NarengiLooks.blinkLooks.values) + NarengiLooks.allLooks
        for look in Set(looks) {
            for theme in ["light", "dark"] {
                #expect(NarengiAssets.name(theme: theme, look: look) != nil, "no \(theme) asset for \(look)")
            }
        }
    }
}
}
