import SwiftUI

/// Text that may wrap between words but never inside one (S9–S11, S14, S15, S23, S24 of the iOS parity audit,
/// 2026-12-04).
///
/// SwiftUI breaks a word that is wider than its line wherever the line ends («خو/ب», «Mitte/lschm/erz»). CSS does not:
/// with `overflow-wrap:normal` a word is never split, it runs past its box. In a narrow cell (a glyph band's label, a
/// DRSP cell, a pill, a segment) that is what a big text size or a long English word gave on iOS. Here the type
/// shrinks, by just enough for the LONGEST word to fit the width it is given, and no further than `minScale`; past
/// that the word is split as before rather than drawn unreadably small. At ordinary sizes nothing changes: every word
/// fits, and the scale is 1.
///
/// The box takes the whole width it is offered (`maxWidth: .infinity`), so its measured width does not depend on the
/// type size chosen from it, and the longest word is measured at the full size; neither measurement moves when the
/// scale does, so the two writes cannot feed each other. Both go through `MeasuredWrite`.
struct WordSafeText: View {
    let text: String
    let size: CGFloat
    var weight: Font.Weight = .regular
    var alignment: TextAlignment = .center
    var minScale: CGFloat = 0.5
    @StateObject private var m = WordSafeMeasure()

    var body: some View {
        let scale = Self.scale(box: m.box, word: m.word, minScale: minScale)
        // A one-word label is held to one line, and SwiftUI's own shrink finishes what the measured scale starts: the
        // measured fit alone still left «متوس/ط» broken in the energy band on an SE (2026-12-04).
        let oneWord = Self.isOneWord(text)
        Text(text)
            .font(.dashtan(size, weight, scale: scale))
            .lineLimit(oneWord ? 1 : nil)
            .minimumScaleFactor(oneWord ? minScale : 1)
            .multilineTextAlignment(alignment)
            .fixedSize(horizontal: false, vertical: true)
            .frame(maxWidth: .infinity, alignment: frameAlignment)
            .onGeometryChange(for: CGFloat.self) { $0.size.width } action: { MeasuredWrite.store($0, m, \.box) }
            .background(alignment: .topLeading) {
                Text(Self.longestWord(text)).font(.dashtan(size, weight)).fixedSize().hidden()
                    .onGeometryChange(for: CGFloat.self) { $0.size.width } action: { MeasuredWrite.store($0, m, \.word) }
                    .accessibilityHidden(true)
            }
    }

    private var frameAlignment: Alignment {
        switch alignment {
        case .leading: return .leading
        case .trailing: return .trailing
        default: return .center
        }
    }

    /// The word, between spaces, that is widest in characters (a fair proxy within one script and one face).
    static func longestWord(_ text: String) -> String {
        let words: [Substring] = text.split(whereSeparator: { (ch: Character) in ch.isWhitespace })
        return words.max(by: { $0.count < $1.count }).map(String.init) ?? text
    }

    static func isOneWord(_ text: String) -> Bool {
        !text.contains(where: { (ch: Character) in ch.isWhitespace })
    }

    /// 1 while the longest word fits (or before anything is measured), else the share of it that fits, floored.
    static func scale(box: CGFloat, word: CGFloat, minScale: CGFloat) -> CGFloat {
        guard box > 0, word > 0, word > box else { return 1 }
        return max(minScale, box / word * 0.98)
    }
}

final class WordSafeMeasure: ObservableObject {
    @Published var box: CGFloat = 0
    @Published var word: CGFloat = 0
}
