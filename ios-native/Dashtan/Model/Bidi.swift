import Foundation

/// Bidi isolation of Latin runs inside right-to-left text: the twin of src/bidi.js and Bidi.kt (2026-12-21).
///
/// In an RTL paragraph a Latin run with neutrals in it («(Levonorgestrel / Plan B / NorLevo)») is reordered
/// when a line wraps inside it: on the iPhone SE at the largest text size the Urdu EC guide drew
/// "Levonorgestrel)" / "/ Plan B /" / "(NorLevo". Each run, with the neutrals between its Latin tokens and the
/// brackets that enclose it, is wrapped in FIRST STRONG ISOLATE … POP DIRECTIONAL ISOLATE so it is laid out as
/// one LTR unit. Applied to the copy a screen draws (the shipped JSON is isolated before it is decoded), never
/// to the content files: their bytes carry the review record. RTL locales only.
public enum Bidi {
    public static let FSI: Unicode.Scalar = "\u{2068}"
    public static let PDI: Unicode.Scalar = "\u{2069}"

    /// Data, not drawn text: a link target, an id, a self-check tier's key and its CSS colour token.
    static let notText: Set<String> = ["href", "id", "key", "color"]
    private static let pairs: [(Unicode.Scalar, Unicode.Scalar)] = [("(", ")"), ("[", "]")]

    private static func isLatin(_ c: Unicode.Scalar) -> Bool {
        ("A"..."Z").contains(c) || ("a"..."z").contains(c) || (0xC0...0x24F).contains(c.value)
    }
    private static func isDigit(_ c: Unicode.Scalar) -> Bool { ("0"..."9").contains(c) }
    private static func isNeutral(_ c: Unicode.Scalar) -> Bool {
        if isDigit(c) { return true }
        switch c.properties.generalCategory {
        case .spaceSeparator, .connectorPunctuation, .dashPunctuation, .openPunctuation, .closePunctuation,
             .initialPunctuation, .finalPunctuation, .otherPunctuation,
             .mathSymbol, .currencySymbol, .modifierSymbol, .otherSymbol: return true
        default: return false
        }
    }

    /// `text` with every Latin run isolated when `rtl`; otherwise `text` itself. Idempotent.
    public static func isolateLatin(_ text: String, rtl: Bool) -> String {
        guard rtl else { return text }
        let u = Array(text.unicodeScalars)
        if u.contains(FSI) || !u.contains(where: isLatin) { return text }
        var out = String.UnicodeScalarView()
        var at = 0, i = 0
        while i < u.count {
            if !isLatin(u[i]) { i += 1; continue }
            var last = i, k = i + 1
            while k < u.count {
                let c = u[k]
                if isLatin(c) || isDigit(c) { last = k } else if c == "\n" || !isNeutral(c) { break }
                k += 1
            }
            var s = i, e = last
            let core = u[s...e]
            for (o, cl) in pairs {
                let open = core.filter { $0 == o }.count, close = core.filter { $0 == cl }.count
                let before: Unicode.Scalar? = s > 0 ? u[s - 1] : nil
                let after: Unicode.Scalar? = e + 1 < u.count ? u[e + 1] : nil
                if open > close && after == cl { e += 1 }
                else if close > open && before == o { s -= 1 }
                else if open == close && before == o && after == cl { s -= 1; e += 1 }
            }
            out.append(contentsOf: u[at..<s]); out.append(FSI); out.append(contentsOf: u[s...e]); out.append(PDI)
            at = e + 1; i = e + 1
        }
        out.append(contentsOf: u[at...].prefix(u.count - at))
        return String(out)
    }

    private static func walk(_ v: Any) -> Any {
        switch v {
        case let d as [String: Any]: return d.reduce(into: [String: Any]()) { $0[$1.key] = notText.contains($1.key) ? $1.value : walk($1.value) }
        case let a as [Any]: return a.map(walk)
        case let s as String: return isolateLatin(s, rtl: true)
        default: return v
        }
    }

    /// Shipped content JSON with every drawn string isolated, when `rtl`; otherwise `data` itself.
    public static func isolateJSON(_ data: Data, rtl: Bool) -> Data {
        guard rtl, let root = try? JSONSerialization.jsonObject(with: data, options: [.fragmentsAllowed]),
              let out = try? JSONSerialization.data(withJSONObject: walk(root), options: [.fragmentsAllowed]) else { return data }
        return out
    }
}
