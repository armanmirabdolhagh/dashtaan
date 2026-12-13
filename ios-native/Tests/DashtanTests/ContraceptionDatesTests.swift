import Testing
import Foundation
@testable import Dashtan

/// ContraceptionDates against the PWA's src/contraceptionDates.js, through the shared case file
/// test/contraception-since.test.js also checks. Twin of `ContraceptionDatesTest.kt`.
extension DashtanTests {
@Suite("Contraception start date", .serialized)
struct ContraceptionDatesTests {
    private static func epochs(_ v: Any?) -> [ContraceptionEpoch] {
        (v as? [[String: Any]] ?? []).map { ContraceptionEpoch(method: $0["method"] as? String ?? "", since: $0["since"] as? String ?? "",
                                                               stoppedAt: $0["stoppedAt"] as? String ?? "") }
    }

    @Test("matches the PWA on every case")
    func everyCase() throws {
        let cases = try InsightsModelGoldenTests.load("contraception-since-cases.json")["cases"] as? [[String: Any]] ?? []
        #expect(!cases.isEmpty)
        for c in cases {
            let name = c["name"] as? String ?? ""
            let today = try #require(c["today"] as? String)
            let history = Self.epochs(c["history"])
            let cur = (c["contraception"] as? [String: Any]).map {
                ContraceptionState(method: $0["method"] as? String, since: $0["since"] as? String, stoppedAt: $0["stoppedAt"] as? String, history: history)
            }
            let b = c["bounds"] as? [String: Any] ?? [:]
            #expect(ContraceptionDates.bounds(history, today: today) == .init(min: b["min"] as? String, max: b["max"] as? String ?? ""), "\(name) bounds")
            let got = ContraceptionDates.withSince(cur, c["iso"] as? String ?? "", today: today)
            if let want = c["expected"] as? [String: Any] {
                #expect(got?.since == want["since"] as? String, "\(name) since")
                #expect(got?.history == Self.epochs(want["history"]), "\(name) history")
            } else {
                #expect(got == nil, "\(name): refused")
            }
        }
    }

    @Test("the profile edit refuses under decoy")
    func refusedUnderDecoy() {
        var v = CoercionSafeStore.VaultState()
        v.contraceptionState = ContraceptionState(method: "shortActing", since: "2026-03-10")
        #expect(ProfileEditModel.setContraceptionSince(v, "2026-03-01", today: "2026-03-20", isDecoy: true) == nil)
        #expect(ProfileEditModel.setContraceptionSince(v, "2026-03-01", today: "2026-03-20", isDecoy: false)?.contraceptionState?.since == "2026-03-01")
    }
}
}
