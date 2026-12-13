import Testing
import Foundation
@testable import Dashtan

/// The help lines are src/crisisLines.js's, in its order, every key exists, and a tap only dials.
extension DashtanTests {
@Suite("Crisis lines")
struct CrisisLineDataTests {
    @Test("the numbers, order and keys are crisisLines.js's; the URL only opens the dialler")
    func lines() throws {
        let js = try String(contentsOf: InsightsModelGoldenTests.repoRoot.appendingPathComponent("src/crisisLines.js"), encoding: .utf8)
        let numbers = js.matches(of: #/number: '(\d+)', descKey: '([\w.]+)'/#).map { "\($0.1)|\($0.2)" }
        #expect(!numbers.isEmpty)
        #expect(CrisisLineData.lines.map { "\($0.number)|\($0.descKey)" } == numbers)
        let fa = try JSONSerialization.jsonObject(with: Data(contentsOf: InsightsModelGoldenTests.repoRoot
            .appendingPathComponent("ios-native/Dashtan/Resources/i18n/fa.json"))) as? [String: String] ?? [:]
        for key in CrisisLineData.lines.map(\.descKey) + ["crisisLines.header.title"] { #expect(fa[key] != nil, "\(key)") }
        #expect(CrisisLineData.lines.allSatisfy { CrisisLineData.dialURL($0)?.scheme == "tel" })
    }
}
}
