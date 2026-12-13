import XCTest

/// S19–S22 of the iOS parity audit (2026-12-04): what kept its right-to-left direction in English. Neither rule can
/// be seen in the accessibility tree (a mirrored glyph and a placeholder's edge leave no trace there), so these read
/// the app's sources, as QuickLockCoverageTests does, and fail naming the file and line.
final class DirectionScanTests: XCTestCase {
    private static let appSources: URL = URL(fileURLWithPath: #filePath)
        .deletingLastPathComponent().deletingLastPathComponent().appendingPathComponent("Dashtan")

    /// Every code line (not a comment) of Dashtan/UI, as "File.swift:n: text".
    private static func codeLines() -> [(where: String, text: String)] {
        let ui = appSources.appendingPathComponent("UI")
        guard let walk = FileManager.default.enumerator(at: ui, includingPropertiesForKeys: nil) else { return [] }
        var out: [(String, String)] = []
        for case let url as URL in walk where url.pathExtension == "swift" {
            guard let text = try? String(contentsOf: url, encoding: .utf8) else { continue }
            for (i, line) in text.components(separatedBy: "\n").enumerated() {
                let t = line.trimmingCharacters(in: .whitespaces)
                if t.hasPrefix("//") || t.hasPrefix("*") || t.hasPrefix("/*") { continue }
                out.append(("\(url.lastPathComponent):\(i + 1)", line))
            }
        }
        return out
    }

    /// S21: a glyph drawn pointing one way (`chevron_left`, an `arrow_circle_*`) must be turned for her direction:
    /// through `.pointing(.start/.end)`, or by picking the glyph by direction (`rtl ? … : …`). A row that never flipped
    /// pointed the RTL way in English.
    func testEveryDirectionalGlyphFollowsTheLayoutDirection() {
        let glyph = try! NSRegularExpression(pattern: #""(chevron_left|chevron_right|arrow_circle_left|arrow_circle_right)""#)
        let bad = Self.codeLines().filter { l in
            let ns = l.text as NSString
            guard glyph.firstMatch(in: l.text, range: NSRange(location: 0, length: ns.length)) != nil else { return false }
            return !l.text.contains(".pointing(") && !l.text.contains("rtl ?")
        }
        XCTAssertFalse(Self.codeLines().isEmpty, "read no sources from \(Self.appSources.path)")
        XCTAssertTrue(bad.isEmpty, "directional glyphs that do not turn with the language:\n" +
                      bad.map { "\($0.where): \($0.text.trimmingCharacters(in: .whitespaces))" }.joined(separator: "\n"))
    }

    /// S20, S22: a text field's placeholder is drawn by SwiftUI (`fieldPlaceholder`), never by UIKit (a `TextField`
    /// title or `prompt:`), which put every English placeholder on the right. An empty title is allowed.
    func testNoTextFieldLetsUIKitPlaceItsPlaceholder() {
        let titled = try! NSRegularExpression(pattern: #"TextField\(\s*(?!"")[^,)]+,\s*text:"#)
        let bad = Self.codeLines().filter { l in
            let ns = l.text as NSString
            let r = NSRange(location: 0, length: ns.length)
            return titled.firstMatch(in: l.text, range: r) != nil || (l.text.contains("TextField(") && l.text.contains("prompt:"))
        }
        // The BBT field is the one exception: its placeholder is a centred number in a left-to-right field.
        let flagged = bad.filter { !$0.text.contains("bbtText") }
        XCTAssertTrue(flagged.isEmpty, "text fields whose placeholder UIKit places:\n" +
                      flagged.map { "\($0.where): \($0.text.trimmingCharacters(in: .whitespaces))" }.joined(separator: "\n"))
    }
}
