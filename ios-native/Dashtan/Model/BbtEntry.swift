import Foundation

/// What a typed BBT value does: whether it is stored, and which warning (if any) she sees. A port of
/// the PWA's src/bbtEntry.js (2026-11-24), held to it by BbtEntryTests against
/// test/fixtures/native-parity/bbt-entry-cases.json. Celsius only. Twin of `BbtEntry.kt`.
///
/// Before this, iOS stored anything from 30 to 45 silently: no "looks like Fahrenheit", no
/// "are you sure?", and 45.0 itself was stored where the PWA refuses it.
public enum BbtEntry {
    public struct Verdict: Equatable, Sendable {
        public let store: Bool; public let value: Double?; public let warnKey: String?
        public init(store: Bool, value: Double?, warnKey: String?) { self.store = store; self.value = value; self.warnKey = warnKey }
    }

    private static let fahrenheitFrom = 45.0 // >=45 can only be °F (or a typo); never stored
    private static let typingBelow = 10.0    // a single digit is most likely mid-typing
    private static let humanFloor = 30.0     // below this is not a body temperature
    private static let usualMin = 35.0       // outside 35–38: stored, with a warning
    private static let usualMax = 38.0

    /// A temperature as she reads it (the field's placeholder and a stored value put back in the field): her digits,
    /// and the Arabic decimal separator «٫» wherever those digits are not Latin (۳۶٫۴۵, ٣٦٫٤٥). Until 2026-12-03 the
    /// placeholder was a Latin «36.45» in Persian (row S18 of the iOS parity audit). `verdict` reads it back.
    public static func display(_ latin: String, locale: String) -> String {
        let shown = LocaleDigits.toLocaleDigits(latin, locale: locale)
        let base = LocaleDigits.baseLanguage(locale)
        return (LocaleDigits.digitSets[base] ?? LocaleDigits.persianDigits) == LocaleDigits.latinDigits ? shown : shown.replacingOccurrences(of: ".", with: "٫")
    }

    /// What the day sheet's field does with the whole text she has typed (2026-12-03). The field saves as she types,
    /// and until then it saved every prefix `verdict` accepted, so a final text it refused left an earlier prefix
    /// stored: «364» (a slip for 36.4) kept 36, and deleting 36.45 back to «3» kept 36, in the readings thermal-shift
    /// detection runs on. Now only a COMPLETE number is saved (digits, optionally one separator followed by digits),
    /// and only where `verdict` stores it, which is inside the engine's sanitizer range (30–45). Anything else is not
    /// saved and shows a warning: `verdict`'s own, or «incomplete» where it has none («3», «36.», «36.4x»).
    public struct FieldState: Equatable, Sendable {
        /// Whether this text is saved; `value` is what (nil = cleared).
        public let saves: Bool; public let value: Double?; public let warnKey: String?
        public init(saves: Bool, value: Double?, warnKey: String?) { self.saves = saves; self.value = value; self.warnKey = warnKey }
    }
    public static let incompleteKey = "bbtField.warning.incomplete"

    public static func fieldState(_ text: String) -> FieldState {
        let s = normalized(text)
        if s.isEmpty { return FieldState(saves: true, value: nil, warnKey: nil) } // cleared: the value goes
        guard s.range(of: #"^[0-9]+(\.[0-9]+)?$"#, options: .regularExpression) != nil else {
            return FieldState(saves: false, value: nil, warnKey: incompleteKey)
        }
        let v = verdict(s)
        return v.store ? FieldState(saves: true, value: v.value, warnKey: v.warnKey)
                       : FieldState(saves: false, value: nil, warnKey: v.warnKey ?? incompleteKey)
    }

    /// What is stored after she changes the text to `text`: the number she typed when the field saves it, otherwise
    /// `baseline`, the value stored when she began this edit. Never a prefix of what she is typing that the final
    /// text no longer says.
    public static func nextStored(_ text: String, baseline: Double?) -> Double? {
        let f = fieldState(text)
        return f.saves ? f.value : baseline
    }

    private static func normalized(_ text: String) -> String {
        LocaleDigits.toLatinDigits(text).replacingOccurrences(of: "٫", with: ".").replacingOccurrences(of: ",", with: ".")
            .trimmingCharacters(in: .whitespacesAndNewlines)
    }

    /// `text` as typed, in any of the app's digit sets.
    public static func verdict(_ text: String) -> Verdict {
        let s = normalized(text)
        if s.isEmpty { return Verdict(store: true, value: nil, warnKey: nil) } // cleared
        guard let v = Double(s) else { return Verdict(store: false, value: nil, warnKey: nil) }
        if v >= fahrenheitFrom { return Verdict(store: false, value: nil, warnKey: "bbtField.warning.fahrenheit") }
        if v < typingBelow { return Verdict(store: false, value: nil, warnKey: nil) }
        if v < humanFloor { return Verdict(store: false, value: nil, warnKey: "bbtField.warning.tooLow") }
        if v < usualMin || v > usualMax { return Verdict(store: true, value: v, warnKey: "bbtField.warning.outOfRange") }
        return Verdict(store: true, value: v, warnKey: nil)
    }
}
