import Foundation

/// GamesHub.jsx useFitBoard (4e52c26): the open game's board gets the height left above the bottom nav once everything
/// that is not the board (close button, toggles, scores) is measured; each board sizes from it, capped at its old size
/// and floored at a tappable size. Pure, so the arithmetic is unit-tested. Twin of Android's LocalBoardFit.
public enum BoardFit {
    /// The height a board may take: the viewport, less the nav clearance, what sits above the open game, the game's own
    /// non-board parts and a 12pt breath. Infinite until all three heights have been measured.
    public static func maxHeight(viewport: Double, navClearance: Double, detailTop: Double, detailHeight: Double, boardHeight: Double) -> Double {
        guard detailHeight > 0, boardHeight > 0 else { return .infinity }
        return viewport - navClearance - detailTop - (detailHeight - boardHeight) - 12
    }

    /// `.breathe-circle`: 220, down to 150 on a short screen.
    public static func flower(_ maxH: Double) -> Double { min(max(maxH, 150), 220) }

    /// The tic-tac-toe board's width (square): iOS's 204 (three 64 cells, 6 apart) or less, never under three 44 cells.
    public static func ticTacToe(_ maxH: Double) -> Double { min(max(maxH, 3 * 44 + 2 * 6), 204) }

    /// A Simon pad's side: two pads and the 12 gap fill the height, 131 at most, 72 at least.
    public static func simonPad(_ maxH: Double) -> Double { min(max((maxH - 12) / 2, 72), 131) }

    /// The dots board's width: the column's, narrower when the screen is short (its height is width × (rows-1)/(cols-1)),
    /// never under 200.
    public static func dotsWidth(_ maxH: Double, columnWidth: Double, cols: Int, rows: Int) -> Double {
        guard maxH.isFinite else { return columnWidth }
        return min(max(maxH * Double(cols - 1) / Double(rows - 1), 200), columnWidth)
    }

    /// The memory grid's width: `columns` cards a row at 68:82, 11 apart across and 12 down, `rows` rows fitting the
    /// height; 320 at most (its old cap), never under 200.
    public static func memoryWidth(_ maxH: Double, columns: Int, rows: Int) -> Double {
        guard maxH.isFinite else { return 320 }
        let cardH = (maxH - Double(rows - 1) * 12) / Double(rows)
        let w = cardH * 68 / 82 * Double(columns) + Double(columns - 1) * 11
        return min(max(w, 200), 320)
    }
}
