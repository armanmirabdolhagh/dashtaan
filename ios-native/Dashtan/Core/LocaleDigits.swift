import Foundation
import os

/// Swift 6 port of `src/locale-core.js` and `LocaleDigits` in `DateCore.kt`.
///
/// Supports all 8 Dashtan locales (`fa`, `ar`, `en`, `ur`, `ps`, `es`, `fr`, `hy`),
/// RTL directionality (`fa`, `ar`, `ur`, `ps`), arrow/swipe navigation stepping,
/// and digit conversions (`toLocaleDigits`, `toPersianDigits`, `toLatinDigits`).
///
/// Thread safety is guaranteed via `OSAllocatedUnfairLock` under Swift 6 strict concurrency.
public enum LocaleDigits: Sendable {
    public static let persianDigits = "۰۱۲۳۴۵۶۷۸۹"
    public static let arabicDigits = "٠١٢٣٤٥٦٧٨٩"
    public static let latinDigits = "0123456789"

    public static let digitSets: [String: String] = [
        "fa": persianDigits,
        "ar": arabicDigits,
        "en": latinDigits,
        "es": latinDigits,
        "fr": latinDigits,
        "hy": latinDigits,
        "ur": persianDigits,
        "ps": persianDigits
    ]

    public static let locales = ["fa", "ar", "en", "ur", "ps", "es", "fr", "hy"]
    public static let rtlLocales = ["fa", "ar", "ur", "ps"]

    private final class Locked<T>: @unchecked Sendable {
        private let lock = NSLock()
        private var value: T
        init(_ value: T) { self.value = value }
        func withLock<R>(_ body: (inout T) -> R) -> R {
            lock.lock()
            defer { lock.unlock() }
            return body(&value)
        }
    }

    private static let activeLocaleLock = Locked<String>("fa")

    public static func baseLanguage(_ locale: String?) -> String {
        guard let locale = locale, !locale.isEmpty else { return "" }
        return String(locale.split(separator: "-").first ?? "")
    }

    public static func setLocale(_ locale: String) {
        let base = baseLanguage(locale)
        precondition(
            locales.contains(base),
            "setLocale: unknown locale \"\(locale)\" (expected one of \(locales.joined(separator: ", ")), optionally with a region subtag)"
        )
        activeLocaleLock.withLock { $0 = locale }
    }

    public static func getLocale() -> String {
        activeLocaleLock.withLock { $0 }
    }

    public static func isRtl(_ locale: String? = nil) -> Bool {
        let lang = baseLanguage(locale ?? getLocale())
        return rtlLocales.contains(lang)
    }

    public static func getDirection(_ locale: String? = nil) -> String {
        isRtl(locale) ? "rtl" : "ltr"
    }

    public static func arrowKeyStep(key: String, locale: String? = nil) -> String? {
        guard key == "ArrowLeft" || key == "ArrowRight" else { return nil }
        let forwardKey = isRtl(locale) ? "ArrowLeft" : "ArrowRight"
        return (key == forwardKey) ? "next" : "prev"
    }

    public static func swipeStep(dx: Double, locale: String? = nil) -> String? {
        guard dx != 0.0 else { return nil }
        let forwardIsRight = isRtl(locale)
        return ((dx > 0.0) == forwardIsRight) ? "next" : "prev"
    }

    public static func toLocaleDigits(_ value: Any?, locale: String? = nil) -> String {
        guard let value = value else { return "" }
        let base = baseLanguage(locale ?? getLocale())
        let table = digitSets[base] ?? persianDigits
        let tableArray = Array(table)
        let str = String(describing: value)
        var out = ""
        out.reserveCapacity(str.count)
        for scalar in str.unicodeScalars {
            if scalar.value >= 0x0030 && scalar.value <= 0x0039 {
                out.append(tableArray[Int(scalar.value - 0x0030)])
            } else {
                out.append(Character(scalar))
            }
        }
        return out
    }

    public static func toPersianDigits(_ input: String) -> String {
        let pArray = Array(persianDigits)
        var out = ""
        out.reserveCapacity(input.count)
        for scalar in input.unicodeScalars {
            if scalar.value >= 0x0030 && scalar.value <= 0x0039 {
                out.append(pArray[Int(scalar.value - 0x0030)])
            } else if scalar.value >= 0x0660 && scalar.value <= 0x0669 {
                out.append(pArray[Int(scalar.value - 0x0660)])
            } else {
                out.append(Character(scalar))
            }
        }
        return out
    }

    public static func toLatinDigits(_ input: String?) -> String {
        guard let input = input else { return "" }
        var out = ""
        out.reserveCapacity(input.count)
        for scalar in input.unicodeScalars {
            if scalar.value >= 0x06F0 && scalar.value <= 0x06F9 { // Persian ۰..۹
                out.append(Character(UnicodeScalar(0x0030 + (scalar.value - 0x06F0))!))
            } else if scalar.value >= 0x0660 && scalar.value <= 0x0669 { // Arabic-Indic ٠..٩
                out.append(Character(UnicodeScalar(0x0030 + (scalar.value - 0x0660))!))
            } else {
                out.append(Character(scalar))
            }
        }
        return out
    }
}
