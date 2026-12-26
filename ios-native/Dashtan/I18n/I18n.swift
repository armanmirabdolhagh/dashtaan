import Foundation

/// Port of `src/i18n.js`'s `t()`. Swift twin of `I18n.kt`.
///
/// The bundles are the PWA's own, copied into `Resources/i18n/` by `node scripts/native-i18n.mjs`
/// (never edit them here). `{name}` placeholders and nothing else; plural categories as KEY
/// SUFFIXES (`.zero` … `.other`) picked by `pluralCategory`; the same degradation as the PWA: a
/// missing key renders the key, an unfilled placeholder stays visible, a non-finite number counts
/// as missing. Numbers are rendered in the active locale's digits. `I18nGoldenTests` holds this to
/// what the PWA's real `t()` renders (`test/fixtures/native-parity/i18n-golden.json`).
public enum I18n {
    public static let fallback = "fa"
    public static let shipped = ["fa", "ar", "ur", "ps", "en", "es", "fr", "hy"]

    /// Supplies a bundle's JSON bytes for a locale.
    public typealias BundleSource = @Sendable (String) -> Data?

    private final class State: @unchecked Sendable {
        let lock = NSLock()
        var source: BundleSource = I18n.defaultSource
        var bundles: [String: [String: String]] = [:]
        var locale: String = I18n.fallback
    }
    private static let state = State()

    /// App bundle first (`i18n/<l>.json`, the Xcode app target), then the Swift package's resources.
    public static let defaultSource: BundleSource = { l in
        if let url = Bundle.main.url(forResource: l, withExtension: "json", subdirectory: "i18n"),
           let d = try? Data(contentsOf: url) { return d }
        #if SWIFT_PACKAGE
        if let url = Bundle.module.url(forResource: l, withExtension: "json", subdirectory: "Resources/i18n"),
           let d = try? Data(contentsOf: url) { return d }
        #endif
        return nil
    }

    public static func install(_ source: @escaping BundleSource) {
        state.lock.lock(); defer { state.lock.unlock() }
        state.source = source
        state.bundles = [:]
    }

    public static var locale: String {
        state.lock.lock(); defer { state.lock.unlock() }
        return state.locale
    }

    /// Changes the language for `t()` AND for digits (`LocaleDigits`); callers redraw afterwards.
    public static func setLocale(_ tag: String) {
        let base = baseLanguage(tag)
        let chosen = shipped.contains(base) ? base : fallback
        state.lock.lock(); state.locale = chosen; state.lock.unlock()
        LocaleDigits.setLocale(chosen)
    }

    public static func baseLanguage(_ tag: String) -> String {
        String(tag.split(whereSeparator: { $0 == "-" || $0 == "_" }).first ?? "").lowercased()
    }

    private static func bundle(_ l: String) -> [String: String] {
        state.lock.lock(); defer { state.lock.unlock() }
        if let b = state.bundles[l] { return b }
        var map: [String: String] = [:]
        if let data = state.source(l),
           let obj = try? JSONSerialization.jsonObject(with: data) as? [String: Any] {
            for (k, v) in obj { if let s = v as? String { map[k] = s } }
        }
        state.bundles[l] = map
        return map
    }

    /// CLDR cardinal categories for whole numbers, as `Intl.PluralRules` returns them.
    public static func pluralCategory(_ l: String, _ n: Int64) -> String {
        let a = n < 0 ? -n : n
        switch baseLanguage(l) {
        case "ar":
            if a == 0 { return "zero" }
            if a == 1 { return "one" }
            if a == 2 { return "two" }
            if (3...10).contains(a % 100) { return "few" }
            if (11...99).contains(a % 100) { return "many" }
            return "other"
        case "fa", "hy":
            return (a == 0 || a == 1) ? "one" : "other"
        case "fr":
            if a == 0 || a == 1 { return "one" }
            if a != 0 && a % 1_000_000 == 0 { return "many" }
            return "other"
        case "es":
            if a == 1 { return "one" }
            if a != 0 && a % 1_000_000 == 0 { return "many" }
            return "other"
        default: // en, ur, ps
            return a == 1 ? "one" : "other"
        }
    }

    private static func number(_ v: Any?) -> Double? {
        switch v {
        case let i as Int: return Double(i)
        case let i as Int64: return Double(i)
        case let d as Double: return d
        case let f as Float: return Double(f)
        default: return nil
        }
    }

    private static func countOf(_ values: [String: Any?]) -> Int64? {
        guard let d = number(values["count"] ?? nil), d.isFinite, d == d.rounded(.down) else { return nil }
        return Int64(d)
    }

    private static func template(for key: String, _ values: [String: Any?]) -> String? {
        let current = locale
        for l in (current == fallback ? [fallback] : [current, fallback]) {
            let b = bundle(l)
            if let n = countOf(values) {
                if let s = b["\(key).\(pluralCategory(l, n))"] { return s }
                if let s = b["\(key).other"] { return s }
            }
            if let s = b[key] { return s }
        }
        return nil
    }

    private static func render(_ v: Any) -> String {
        if let d = number(v) {
            let text = (d == d.rounded(.down) && abs(d) < 1e15) ? String(Int64(d)) : String(d)
            return LocaleDigits.toLocaleDigits(text, locale: locale)
        }
        return "\(v)"
    }

    public static func t(_ key: String, _ values: [String: Any?] = [:]) -> String {
        guard let tpl = template(for: key, values) else { return key }
        var out = ""
        var rest = Substring(tpl)
        while let open = rest.firstIndex(of: "{") {
            out += rest[..<open]
            let after = rest[rest.index(after: open)...]
            guard let close = after.firstIndex(of: "}") else { out += rest[open...]; rest = ""; break }
            let name = after[..<close]
            let isWord = !name.isEmpty && name.allSatisfy { $0.isASCII && ($0.isLetter || $0.isNumber || $0 == "_") } // JS \w
            let placeholder = String(rest[open...close])
            if isWord, let raw = values[String(name)], let v = raw, !(number(v).map { !$0.isFinite } ?? false) {
                out += render(v)
            } else {
                out += placeholder
            }
            rest = after[after.index(after: close)...]
        }
        out += rest
        return out
    }
}
