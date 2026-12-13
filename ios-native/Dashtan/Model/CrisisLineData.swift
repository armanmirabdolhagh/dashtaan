import Foundation

/// The Iranian help lines (src/crisisLines.js, 2026-11-15): under the privacy page's safety note, and
/// (on the PWA and Android) under the «see a doctor» note of the low-mood and anxiety symptom cards,
/// which iOS does not have yet. A tap opens the dialler with the number filled in; nothing is called
/// until she presses call. The copy is unreviewed crisis copy. Twin of `CrisisLineData` in CrisisLines.kt.
public enum CrisisLineData {
    public struct Line: Equatable, Sendable { public let number: String; public let descKey: String }
    public static let lines: [Line] = [
        Line(number: "123", descKey: "crisisLines.desc.social"),
        Line(number: "1480", descKey: "crisisLines.desc.counsel"),
        Line(number: "115", descKey: "crisisLines.desc.medical"),
        Line(number: "110", descKey: "crisisLines.desc.police"),
    ]
    public static let symptoms: Set<String> = ["depression", "anxiety"]
    /// `crisisLinesShown` (crisisLines.js): Persian only. Every other locale gets one line,
    /// `crisisLines.generic.line`, pointing at her own country's emergency number (pre-review G2).
    public static let locales: Set<String> = ["fa"]
    public static func shown(_ locale: String) -> Bool { locales.contains(I18n.baseLanguage(locale)) }
    /// The dialler URL for a line: `tel:` only, so nothing is called without her pressing call.
    public static func dialURL(_ line: Line) -> URL? { URL(string: "tel:\(line.number)") }
}
