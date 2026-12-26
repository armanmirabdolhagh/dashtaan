import Testing
import Foundation
@testable import Dashtan

/// «تحلیل کامل سیکل»'s cycle bars (CycleAnalysis.jsx CycleBars, index.css .cycle-bar-fill), external UI report
/// 2026-12-25. Twin of CycleBarsTest.kt.
extension DashtanTests {
@Suite("Cycle bars")
struct CycleBarsTests {
    static func shown(_ n: Int) -> [Int] { (0..<n).filter { AnalysisModel.barShowsMonth($0, count: n) } }

    @Test("every bar names its month while they fit")
    func fit() { for n in 1...4 { #expect(Self.shown(n) == Array(0..<n)) } }

    @Test("many bars name some, always the newest")
    func many() {
        #expect(Self.shown(12) == [2, 5, 8, 11])
        #expect(Self.shown(5) == [0, 2, 4])
        for n in 1...12 {
            #expect(Self.shown(n).contains(n - 1), "newest for \(n)")
            #expect(Self.shown(n).count <= AnalysisModel.cycleBarsMonthLabels, "\(n)")
        }
    }

    @Test("bars are at least 3:1 against the page in light, dark and black")
    func contrast() {
        // DashtanTheme.swift's page colours: light bg 0xFFFFFF, dark bg 0x141414, the black theme 0x000000.
        #expect(AnalysisModel.contrast(AnalysisModel.barFillLight, 0xFFFFFF) >= 3)
        #expect(AnalysisModel.contrast(AnalysisModel.barFillDark, 0x141414) >= 3)
        #expect(AnalysisModel.contrast(AnalysisModel.barFillDark, 0x000000) >= 3)
        // The old fills (--surface-2 #F5F5F5, #333) fail the same check.
        #expect(AnalysisModel.contrast(0xF5F5F5, 0xFFFFFF) < 3)
        #expect(AnalysisModel.contrast(0x333333, 0x141414) < 3)
    }
}
}
