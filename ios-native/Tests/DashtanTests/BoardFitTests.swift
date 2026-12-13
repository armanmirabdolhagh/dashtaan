import Testing
@testable import Dashtan

/// GamesHub.jsx useFitBoard's sizes on iOS (4e52c26): capped at the old size, floored at a tappable one.
extension DashtanTests {
@Suite("Rest boards fit the screen")
struct BoardFitTests {
    @Test("unmeasured, a board keeps its old size")
    func unmeasured() {
        let h = BoardFit.maxHeight(viewport: 700, navClearance: 100, detailTop: 8, detailHeight: 0, boardHeight: 200)
        #expect(h == .infinity)
        #expect(BoardFit.flower(h) == 220 && BoardFit.ticTacToe(h) == 204 && BoardFit.simonPad(h) == 131)
        #expect(BoardFit.dotsWidth(h, columnWidth: 330, cols: 8, rows: 10) == 330 && BoardFit.memoryWidth(h, columns: 4, rows: 4) == 320)
    }

    @Test("the height left is the viewport less the nav, what is above and the game's other parts")
    func height() {
        #expect(BoardFit.maxHeight(viewport: 700, navClearance: 100, detailTop: 8, detailHeight: 500, boardHeight: 300) == 380)
    }

    @Test("a short screen shrinks each board, never under its floor")
    func short() {
        #expect(BoardFit.flower(180) == 180 && BoardFit.flower(100) == 150)
        #expect(BoardFit.ticTacToe(170) == 170 && BoardFit.ticTacToe(50) == 144)
        #expect(BoardFit.simonPad(212) == 100 && BoardFit.simonPad(50) == 72)
        #expect(abs(BoardFit.dotsWidth(270, columnWidth: 330, cols: 8, rows: 10) - 210) < 0.001)
        #expect(BoardFit.dotsWidth(100, columnWidth: 330, cols: 8, rows: 10) == 200)
        #expect(BoardFit.memoryWidth(100, columns: 4, rows: 4) == 200)
    }
}
}
