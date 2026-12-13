import Testing
@testable import Dashtan

/// The report's `.med-table` auto layout (AutoTableColumns). Twin of the three autoTable vectors in
/// android-native's ReportControlsTest.kt, with the same numbers.
extension DashtanTests {
@Suite("Report table auto layout")
struct AutoTableLayoutTests {
    @Test("columns grow past their longest line when everything fits")
    func growWhenEverythingFits() {
        // Room to spare: each column keeps its longest line and shares the rest in proportion to it.
        #expect(AutoTableColumns(min: [10, 10, 10], max: [100, 50, 50]).widths(available: 400) == [200, 100, 100])
    }

    @Test("columns share the spare width by how much more they could use")
    func shareBySlack() {
        // The longest lines do not fit (sum 300 > 200): every column keeps its longest word (sum 60) and the
        // remaining 140 goes in proportion to (max - min) = 190, 20, 30.
        let w = AutoTableColumns(min: [20, 20, 20], max: [210, 40, 50]).widths(available: 200)
        #expect(w.reduce(0, +) == 200)
        #expect(w[0] > w[1] + w[2], "the wordy column gets most of it")
        #expect(zip(w, [20, 20, 20]).allSatisfy { $0 >= $1 }, "no column below its longest word")
    }

    @Test("a column is never squeezed below its longest word")
    func neverBelowLongestWord() {
        // Too narrow even for the words: the table keeps them (and overflows), as a browser does.
        #expect(AutoTableColumns(min: [80, 80], max: [200, 200]).widths(available: 100) == [80, 80])
    }
}
}
