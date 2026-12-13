import Testing
import Foundation
import CoreGraphics
@testable import Dashtan

/// `Dashtan/UI/WordSafeText.swift`: text that wraps between words but never inside one (S9–S11, S14, S15, S23, S24
/// of the iOS parity audit, 2026-12-04). What decides the fit, without a screen.
extension DashtanTests {
@Suite("Word-safe text")
@MainActor
struct WordSafeTextTests {
    @Test func aOneWordLabelIsHeldToOneLine() {
        // «متوسط» broke as «متوس/ط» in the energy band on an SE until one-word labels were held to one line.
        #expect(WordSafeText.isOneWord("متوسط"))
        #expect(WordSafeText.isOneWord("لکه‌بینی"), "a ZWNJ joins one word, it does not split it")
        #expect(!WordSafeText.isOneWord("خیلی کم"))
        #expect(!WordSafeText.isOneWord("Ovulation Pain (Mittelschmerz)"))
    }

    @Test func theLongestWordIsMeasured() {
        #expect(WordSafeText.longestWord("Ovulation Pain (Mittelschmerz)") == "(Mittelschmerz)")
        #expect(WordSafeText.longestWord("خیلی کم") == "خیلی")
        #expect(WordSafeText.longestWord("") == "")
    }

    @Test func theScaleIsOneUntilTheWordIsWiderThanItsBox() {
        #expect(WordSafeText.scale(box: 0, word: 80, minScale: 0.5) == 1, "nothing measured yet")
        #expect(WordSafeText.scale(box: 100, word: 80, minScale: 0.5) == 1)
        #expect(abs(WordSafeText.scale(box: 60, word: 80, minScale: 0.5) - 0.735) < 0.001)
        #expect(WordSafeText.scale(box: 20, word: 80, minScale: 0.5) == 0.5, "floored")
    }
}
}
