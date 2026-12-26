import Testing
import Foundation
@testable import Dashtan

/// V6 (2026-12-26): a bare «⚠» (U+26A0) is drawn as the yellow colour emoji on iOS; the PWA and Android draw the text
/// glyph. `tr()` adds the text-presentation selector U+FE0E after it.
/// Negative control (run 2026-12-26, restored): `tr` returning `I18n.t(key, values)` without `textPresentation` fails 1.
extension DashtanTests {
@Suite("Warning sign drawn as text, not emoji")
struct TextPresentationTests {
    @Test("1 the lock panel's warning reaches the screen with U+FE0E after the sign")
    func lockWarning() {
        let s = tr("lockSettings.panel.warningBox")
        #expect(s.unicodeScalars.contains("\u{26A0}"))
        #expect(s.contains("\u{26A0}\u{FE0E}"))
    }

    @Test("2 a selector already there is kept, and text without the sign is unchanged")
    func leavesOthersAlone() {
        #expect(textPresentation("\u{26A0}\u{FE0F} a") == "\u{26A0}\u{FE0F} a")
        #expect(textPresentation("\u{26A0}\u{FE0E} a") == "\u{26A0}\u{FE0E} a")
        #expect(textPresentation("a \u{26A0}") == "a \u{26A0}\u{FE0E}")
        #expect(textPresentation("هیچ علامتی") == "هیچ علامتی")
    }
}
}
