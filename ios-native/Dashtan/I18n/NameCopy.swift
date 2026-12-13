import Foundation

/// src/nameCopy.js: her display name (the Data tab's «اسمت رو وارد کن», `profileName`) in a few warm
/// places: the Calendar greeting, the gentle notification bodies, and the Rest tab's results and turns.
/// Never in clinical copy, the doctor report, or share messages. Twin of `NameCopy.kt`.
///
/// A named string is its own whole key, `<plain key>.named`, never a name glued onto another key;
/// `tName` uses it when there is a name and the plain key when there is none.
public enum NameCopy {
    private static let maxNameChars = 20
    /// JS `\s` (what `trim()` and `split(/\s+/)` use): ASCII spaces plus the Unicode spaces and the BOM.
    private static let jsSpace: Set<Unicode.Scalar> = {
        var s: Set<Unicode.Scalar> = ["\t", "\n", "\u{0B}", "\u{0C}", "\r", " ", "\u{A0}", "\u{1680}",
                                      "\u{2028}", "\u{2029}", "\u{202F}", "\u{205F}", "\u{3000}", "\u{FEFF}"]
        for v in 0x2000...0x200A { if let u = Unicode.Scalar(v) { s.insert(u) } }
        return s
    }()

    /// First word, capped at 20 code points: a full name must not wreck a notification line.
    public static func shortName(_ profileName: String?) -> String {
        guard let name = profileName else { return "" }
        var first = String.UnicodeScalarView()
        for u in name.unicodeScalars {
            if jsSpace.contains(u) {
                if first.isEmpty { continue } else { break }
            }
            first.append(u)
        }
        return String(String.UnicodeScalarView(first.prefix(maxNameChars)))
    }

    public static func tName(_ namedKey: String, _ plainKey: String, _ profileName: String?, _ values: [String: Any?] = [:]) -> String {
        let name = shortName(profileName)
        guard !name.isEmpty else { return I18n.t(plainKey, values) }
        var v = values
        v["name"] = name
        return I18n.t(namedKey, v)
    }

    /// The Calendar greeting has no plain version: with no name there is no greeting at all.
    public static func greetingKey(_ hour: Int) -> String {
        switch hour {
        case 5..<12: return "calendar.greeting.morning"
        case 12..<17: return "calendar.greeting.afternoon"
        case 17..<21: return "calendar.greeting.evening"
        default: return "calendar.greeting.night"
        }
    }
}
