import Testing
@testable import Dashtan

/// The day sheet's CSS clamps (index.css `.day-sheet`), as Android's sheetInsetsFor computes them (7ad338e).
extension DashtanTests {
@Suite("Day sheet insets")
struct SheetInsetsTests {
    @Test("a 393pt iPhone: every clamp in its middle band")
    func phone() {
        let i = SheetInsets.forWidth(393)
        #expect(abs(i.headStart - 55.02) < 0.001)
        #expect(abs(i.rowStart - 33.02) < 0.001)
        #expect(abs(i.headEnd - 19.65) < 0.001)
        #expect(abs(i.glyph - 36.95) < 0.001)
        #expect(abs(i.pillStart - 33.02) < 0.001)
        #expect(abs(i.note - 27.125) < 0.001)
    }

    @Test("a wide screen hits every upper bound")
    func wide() {
        let i = SheetInsets.forWidth(1024)
        #expect(i == SheetInsets(rowStart: 35, headStart: 57, headEnd: 22, glyph: 38, glyphTitle: 70, hintStart: 31, hintEnd: 59,
                                 pillStart: 35, pillEnd: 39, note: 28))
    }

    @Test("a narrow screen hits the lower bounds, and the row inset never goes negative")
    func narrow() {
        let i = SheetInsets.forWidth(150)
        #expect(i.headStart == 24 && i.headEnd == 10 && i.rowStart == 2)
        #expect(i.glyph == 0.5 && i.hintStart == 0 && i.note == 0)
    }
}
}
