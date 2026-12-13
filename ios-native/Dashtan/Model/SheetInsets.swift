import Foundation

/// index.css `.day-sheet`'s inset custom properties for one screen width: every one a CSS `clamp()` on the
/// viewport width, with the body's 22pt side padding already taken off where the CSS does. Twin of Android's
/// SheetControls.kt `sheetInsetsFor` (7ad338e). Pure, so the clamps are unit-tested.
public struct SheetInsets: Equatable, Sendable {
    /// `.day-row`'s start inset inside the body (the frame's ~57 less the body padding).
    public let rowStart: Double
    /// `.day-sheet-head`'s start and end insets.
    public let headStart: Double, headEnd: Double
    /// `.glyph-row`'s side insets, and the glyph group title's start inset.
    public let glyph: Double, glyphTitle: Double
    /// `.sheet-hint`'s start and end insets.
    public let hintStart: Double, hintEnd: Double
    /// `.sheet-pills` / `.sex-grid` / `.clin-bbt` start and end insets.
    public let pillStart: Double, pillEnd: Double
    /// `.day-note`'s side inset.
    public let note: Double

    /// `.day-sheet-body{padding:0 22px}`.
    public static let bodyPadding = 22.0

    public static func forWidth(_ width: Double) -> SheetInsets {
        let vw = width / 100
        func clamp(_ lo: Double, _ v: Double, _ hi: Double) -> Double { min(max(v, lo), hi) }
        return SheetInsets(
            rowStart: max(clamp(24, 14 * vw, 57) - bodyPadding, 0),
            headStart: clamp(24, 14 * vw, 57), headEnd: clamp(10, 5 * vw, 22),
            glyph: clamp(0, 15 * vw - 22, 38), glyphTitle: clamp(0, 23 * vw - 22, 70),
            hintStart: clamp(0, 13 * vw - 22, 31), hintEnd: clamp(0, 20 * vw - 22, 59),
            pillStart: clamp(0, 14 * vw - 22, 35), pillEnd: clamp(0, 15 * vw - 22, 39),
            note: clamp(0, 12.5 * vw - 22, 28))
    }
}
